import { createHmac, randomInt } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { Clock } from '../common/clock.js';
import { DomainError } from '../common/errors.js';
import { uuidv7 } from '../common/ids.js';
import { ENV, type Env } from '../config/env.js';
import { DATABASE, one, rows, type Database, type Exec } from '../db/database.js';
import { OutboxService } from '../core/outbox.service.js';
import { SMS, type OmbalaSms } from '../core/sms.js';
import { SocialService } from './social.service.js';
import { hashToken, newRefreshToken, signAccess } from './tokens.js';

/** Regras do código por SMS (A2/A3, RN-T01). */
export const OTP = { digits: 6, ttlMin: 10, resendS: 60, maxPerHour: 5, maxAttempts: 5 } as const;

@Injectable()
export class AuthService {
  constructor(
    @Inject(DATABASE) private readonly database: Database,
    @Inject(ENV) private readonly env: Env,
    private readonly clock: Clock,
    private readonly outbox: OutboxService,
    @Inject(SMS) private readonly sms: OmbalaSms | null,
    private readonly social: SocialService,
  ) {}

  private codeHash(phone: string, code: string) {
    return createHmac('sha256', this.env.JWT_SECRET).update(`${phone}:${code}`).digest('hex');
  }

  /**
   * Envia um código de 6 números por SMS. Reenviar só depois de 60 s; no máximo 5 por hora.
   * Com a Ombala configurada (OMBALA_TOKEN) o SMS sai logo e o código não volta na resposta,
   * excepto para as contas de exemplo (923 100 001 a 923 100 099), que nunca recebem SMS.
   */
  async requestCode(phone: string) {
    const now = this.clock.now();
    const demo = /^9231000\d\d$/.test(phone);
    const sendNow = !!this.sms && !demo;
    const r = await this.database.tx(async (tx) => {
      const recent = await rows<{ created_at: Date | string }>(tx, sql`SELECT created_at FROM otp_codes WHERE phone = ${phone} AND created_at > ${new Date(now.getTime() - 3600_000).toISOString()} ORDER BY created_at DESC`);
      if (recent.length) {
        const ago = (now.getTime() - new Date(recent[0]!.created_at).getTime()) / 1000;
        if (ago < OTP.resendS) throw new DomainError('AGUARDA', `Podes pedir outro código daqui a ${Math.ceil(OTP.resendS - ago)} s.`, 429, { segundos: Math.ceil(OTP.resendS - ago) });
      }
      if (recent.length >= OTP.maxPerHour) throw new DomainError('DEMASIADOS_CODIGOS', 'Pediste muitos códigos. Tenta daqui a uma hora.', 429);
      const code = String(randomInt(0, 10 ** OTP.digits)).padStart(OTP.digits, '0');
      const id = uuidv7();
      await tx.execute(sql`INSERT INTO otp_codes (id, phone, code_hash, expires_at, created_at) VALUES (${id}, ${phone}, ${this.codeHash(phone, code)}, ${new Date(now.getTime() + OTP.ttlMin * 60_000).toISOString()}, ${now.toISOString()})`);
      if (!sendNow) await this.outbox.enqueue(tx, 'sms', phone, 'codigo_entrada', { code }, { dedupeKey: `otp:${id}` });
      return { id, code };
    });
    if (sendNow) {
      try {
        await this.sms!.send(phone, `MUNTU RUN: o teu codigo e ${r.code}. Valido ${OTP.ttlMin} min. Nao o partilhes com ninguem.`);
      } catch (e) {
        // Não gasta o limite de códigos quando o SMS não saiu.
        await this.database.db.execute(sql`DELETE FROM otp_codes WHERE id = ${r.id}`);
        throw e;
      }
    }
    const showCode = !sendNow && (this.env.NODE_ENV !== 'production' || demo);
    return { reenviarEm: OTP.resendS, validoMinutos: OTP.ttlMin, enviadoPorSms: sendNow, ...(showCode ? { codigoDev: r.code } : {}) };
  }

  /** Confirma o código e cria a conta se o número for novo. */
  async verify(phone: string, code: string, device?: string, ligar?: string) {
    const now = this.clock.now();
    const result = await this.database.tx(async (tx) => {
      const otp = await one<{ id: string; code_hash: string; attempts: number }>(tx, sql`
        SELECT id, code_hash, attempts FROM otp_codes
        WHERE phone = ${phone} AND used_at IS NULL AND expires_at > ${now.toISOString()}
        ORDER BY created_at DESC LIMIT 1 FOR UPDATE`);
      if (!otp) return { error: new DomainError('CODIGO_EXPIRADO', 'O código expirou. Pede outro.', 400) };
      if (otp.attempts >= OTP.maxAttempts) return { error: new DomainError('CODIGO_BLOQUEADO', 'Erraste o código demasiadas vezes. Pede outro.', 429) };
      if (otp.code_hash !== this.codeHash(phone, code)) {
        await tx.execute(sql`UPDATE otp_codes SET attempts = attempts + 1 WHERE id = ${otp.id}`);
        return { error: new DomainError('CODIGO_ERRADO', 'O código não está certo.', 400, { tentativasRestantes: OTP.maxAttempts - otp.attempts - 1 }) };
      }
      await tx.execute(sql`UPDATE otp_codes SET used_at = ${now.toISOString()} WHERE id = ${otp.id}`);
      let user = await one<{ id: string; onboarded_at: unknown; deleted_at: Date | string | null; purge_at: Date | string | null }>(tx, sql`SELECT id, onboarded_at, deleted_at, purge_at FROM users WHERE phone = ${phone}`);
      let reactivada = false;
      // Conta apagada (AC2): entrar antes da data reactiva; depois disso os dados já não são dela e o número fica livre.
      if (user?.deleted_at) {
        if (user.purge_at && new Date(user.purge_at) > now) {
          await tx.execute(sql`UPDATE users SET deleted_at = NULL, purge_at = NULL WHERE id = ${user.id}`);
          reactivada = true;
        } else {
          await tx.execute(sql`
            UPDATE users SET phone = ${'apagado:' + user.id}, name = '', username = NULL, photo = NULL, city = NULL, birth_date = NULL,
              emergency = NULL, media_kit = NULL, payout = NULL, bio = '' WHERE id = ${user.id}`);
          user = undefined;
        }
      }
      const novo = !user;
      if (!user) {
        user = { id: uuidv7(now.getTime()), onboarded_at: null, deleted_at: null, purge_at: null };
        await tx.execute(sql`INSERT INTO users (id, phone, created_at) VALUES (${user.id}, ${phone}, ${now.toISOString()})`);
      }
      // "Continuar com Google / Apple" pela primeira vez: o número fica confirmado e a identidade ligada.
      const ligada = ligar ? await this.social.link(tx, user.id, ligar) : null;
      const tokens = await this.issue(tx, user.id, uuidv7(), device);
      return { ...tokens, novo, reactivada, perfilCompleto: !!user.onboarded_at, userId: user.id, ...(ligada ? { ligada: ligada.provedor } : {}) };
    });
    if ('error' in result) throw result.error;
    return result;
  }

  /** Entrada directa com Google ou Apple já ligados (A2b → N1). */
  async socialLogin(code: string, device?: string) {
    const userId = await this.social.redeem(code);
    const u = await one<{ phone: string; onboarded_at: unknown }>(this.database.db, sql`SELECT phone, onboarded_at FROM users WHERE id = ${userId}`);
    const tokens = await this.database.tx((tx) => this.issue(tx, userId, uuidv7(), device));
    return { ...tokens, novo: false, reactivada: false, perfilCompleto: !!u?.onboarded_at, userId, telefone: u?.phone ?? null };
  }

  /** Roda o token de renovação. Reutilizar um token já usado revoga a família toda. */
  async refresh(refreshToken: string) {
    const now = this.clock.now();
    const r = await this.database.tx(async (tx) => {
      const t = await one<{ id: string; user_id: string; family_id: string; revoked_at: unknown; expires_at: Date | string; device: string | null }>(tx, sql`
        SELECT id, user_id, family_id, revoked_at, expires_at, device FROM refresh_tokens WHERE token_hash = ${hashToken(refreshToken)} FOR UPDATE`);
      if (!t || new Date(t.expires_at) <= now) return null;
      if (t.revoked_at) {
        await tx.execute(sql`UPDATE refresh_tokens SET revoked_at = ${now.toISOString()} WHERE family_id = ${t.family_id} AND revoked_at IS NULL`);
        return null;
      }
      await tx.execute(sql`UPDATE refresh_tokens SET revoked_at = ${now.toISOString()} WHERE id = ${t.id}`);
      return this.issue(tx, t.user_id, t.family_id, t.device ?? undefined);
    });
    if (!r) throw new DomainError('SESSAO_INVALIDA', 'Sessão inválida ou expirada. Entra de novo.', 401);
    return r;
  }

  async logout(refreshToken: string) {
    await this.database.db.execute(sql`UPDATE refresh_tokens SET revoked_at = ${this.clock.now().toISOString()} WHERE token_hash = ${hashToken(refreshToken)} AND revoked_at IS NULL`);
    return { ok: true };
  }

  private async issue(ex: Exec, userId: string, familyId: string, device?: string) {
    const now = this.clock.now();
    const refreshToken = newRefreshToken();
    await ex.execute(sql`
      INSERT INTO refresh_tokens (id, user_id, family_id, token_hash, device, expires_at, created_at)
      VALUES (${uuidv7()}, ${userId}, ${familyId}, ${hashToken(refreshToken)}, ${device ?? null}, ${new Date(now.getTime() + this.env.REFRESH_TOKEN_DAYS * 86_400_000).toISOString()}, ${now.toISOString()})`);
    return { accessToken: signAccess({ sub: userId }, this.env.JWT_SECRET, this.env.ACCESS_TOKEN_MINUTES, now.getTime()), refreshToken };
  }
}
