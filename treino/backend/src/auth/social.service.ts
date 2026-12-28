import { createHmac, createPrivateKey, randomBytes, sign, timingSafeEqual } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { Clock } from '../common/clock.js';
import { DomainError } from '../common/errors.js';
import { ENV, type Env } from '../config/env.js';
import { DATABASE, one, type Database, type Exec } from '../db/database.js';
import { hashToken } from './tokens.js';

export type Provider = 'google' | 'apple';
/** O que o Google ou a Apple disseram de quem entrou (vem dentro do token "ligar" até o número estar confirmado). */
export type SocialProfile = { provedor: Provider; sub: string; email: string | null; nome: string | null; foto: string | null };

const b64 = (b: Buffer | string) => Buffer.from(b).toString('base64url');

/**
 * "Continuar com Google / Apple" (A2, A2b) sem bibliotecas na app: o navegador abre o Google ou a Apple,
 * que devolvem um código a esta API; trocamo-lo pelo id_token (canal TLS directo, com o segredo do cliente)
 * e voltamos à app com:
 *  - entrada=<código de uso único> quando a identidade já está ligada a uma conta (vai directo ao N1);
 *  - ligar=<token assinado, 15 min> quando é a primeira vez: a app pede o número e o código SMS (A3)
 *    e o /auth/verificar liga a identidade à conta desse número.
 */
@Injectable()
export class SocialService {
  constructor(
    @Inject(DATABASE) private readonly database: Database,
    @Inject(ENV) private readonly env: Env,
    private readonly clock: Clock,
  ) {}

  enabled(p: Provider) {
    return p === 'google' ? !!(this.env.GOOGLE_CLIENT_ID && this.env.GOOGLE_CLIENT_SECRET) : !!(this.env.APPLE_CLIENT_ID && this.env.APPLE_TEAM_ID && this.env.APPLE_KEY_ID && this.env.APPLE_PRIVATE_KEY);
  }

  private seal(data: object, minutes: number) {
    const body = b64(JSON.stringify({ ...data, exp: this.clock.now().getTime() + minutes * 60_000 }));
    return `${body}.${createHmac('sha256', this.env.JWT_SECRET).update(`social:${body}`).digest('base64url')}`;
  }
  private open<T>(token: string): T | null {
    const [body, sig] = token.split('.');
    if (!body || !sig) return null;
    const want = createHmac('sha256', this.env.JWT_SECRET).update(`social:${body}`).digest();
    const got = Buffer.from(sig, 'base64url');
    if (got.length !== want.length || !timingSafeEqual(got, want)) return null;
    const v = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as T & { exp: number };
    return v.exp > this.clock.now().getTime() ? v : null;
  }

  private callback(p: Provider, base: string) {
    return `${(this.env.API_PUBLIC_URL || base).replace(/\/$/, '')}/auth/social/${p}/retorno`;
  }
  private checkReturn(volta: string) {
    const ok = this.env.SOCIAL_VOLTAS.split(',').map((x) => x.trim()).filter(Boolean).some((x) => volta.startsWith(x));
    if (!ok) throw new DomainError('PEDIDO_INVALIDO', 'Endereço de volta não permitido.');
  }

  /** Endereço do Google ou da Apple para onde o navegador vai. */
  start(p: Provider, volta: string, base: string) {
    if (!this.enabled(p)) throw new DomainError('SOCIAL_DESLIGADO', p === 'google' ? 'Entrar com Google ainda não está disponível. Usa o teu número.' : 'Entrar com a Apple ainda não está disponível. Usa o teu número.', 503);
    this.checkReturn(volta);
    const state = this.seal({ p, volta, n: b64(randomBytes(9)) }, 10);
    const q = (o: Record<string, string>) => new URLSearchParams(o).toString();
    if (p === 'google')
      return `https://accounts.google.com/o/oauth2/v2/auth?${q({ client_id: this.env.GOOGLE_CLIENT_ID, redirect_uri: this.callback(p, base), response_type: 'code', scope: 'openid email profile', prompt: 'select_account', state })}`;
    return `https://appleid.apple.com/auth/authorize?${q({ client_id: this.env.APPLE_CLIENT_ID, redirect_uri: this.callback(p, base), response_type: 'code', scope: 'name email', response_mode: 'form_post', state })}`;
  }

  /** Segredo do cliente da Apple: JWT ES256 assinado com a chave .p8 (válido 5 min). */
  private appleSecret() {
    const now = Math.floor(this.clock.now().getTime() / 1000);
    const head = b64(JSON.stringify({ alg: 'ES256', kid: this.env.APPLE_KEY_ID }));
    const body = b64(JSON.stringify({ iss: this.env.APPLE_TEAM_ID, iat: now, exp: now + 300, aud: 'https://appleid.apple.com', sub: this.env.APPLE_CLIENT_ID }));
    const key = createPrivateKey(this.env.APPLE_PRIVATE_KEY.replace(/\\n/g, '\n'));
    const sig = sign('sha256', Buffer.from(`${head}.${body}`), { key, dsaEncoding: 'ieee-p1363' });
    return `${head}.${body}.${b64(sig)}`;
  }

  /** Volta do Google ou da Apple: devolve o endereço da app com entrada= ou ligar= (ou erro=). */
  async finish(p: Provider, q: { code?: string; state?: string; user?: string; error?: string }, base: string) {
    const st = q.state ? this.open<{ p: Provider; volta: string }>(q.state) : null;
    if (!st || st.p !== p) throw new DomainError('PEDIDO_INVALIDO', 'O pedido expirou. Tenta outra vez.');
    const back = (o: Record<string, string>) => `${st.volta}${st.volta.includes('?') ? '&' : '?'}${new URLSearchParams(o).toString()}`;
    if (q.error || !q.code) return back({ erro: q.error === 'access_denied' || q.error === 'user_cancelled_authorize' ? 'cancelado' : 'falhou' });
    const form = p === 'google'
      ? { code: q.code, client_id: this.env.GOOGLE_CLIENT_ID, client_secret: this.env.GOOGLE_CLIENT_SECRET, redirect_uri: this.callback(p, base), grant_type: 'authorization_code' }
      : { code: q.code, client_id: this.env.APPLE_CLIENT_ID, client_secret: this.appleSecret(), redirect_uri: this.callback(p, base), grant_type: 'authorization_code' };
    const r = await fetch(p === 'google' ? 'https://oauth2.googleapis.com/token' : 'https://appleid.apple.com/auth/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(form).toString() }).catch(() => null);
    if (!r?.ok) return back({ erro: 'falhou' });
    const tok = (await r.json()) as { id_token?: string };
    const claims = tok.id_token ? (JSON.parse(Buffer.from(tok.id_token.split('.')[1] ?? '', 'base64url').toString('utf8')) as Record<string, any>) : null;
    const aud = p === 'google' ? this.env.GOOGLE_CLIENT_ID : this.env.APPLE_CLIENT_ID;
    if (!claims?.sub || (Array.isArray(claims.aud) ? !claims.aud.includes(aud) : claims.aud !== aud)) return back({ erro: 'falhou' });
    // A Apple só manda o nome na primeira vez, no campo "user" do formulário.
    let nome: string | null = claims.name ?? null;
    if (!nome && q.user) {
      try {
        const u = JSON.parse(q.user) as { name?: { firstName?: string; lastName?: string } };
        nome = [u.name?.firstName, u.name?.lastName].filter(Boolean).join(' ') || null;
      } catch {
        nome = null;
      }
    }
    const profile: SocialProfile = { provedor: p, sub: String(claims.sub), email: claims.email ?? null, nome, foto: claims.picture ?? null };
    const linked = await one<{ user_id: string }>(this.database.db, sql`
      SELECT s.user_id FROM social_identities s JOIN users u ON u.id = s.user_id
      WHERE s.provider = ${p} AND s.subject = ${profile.sub} AND u.deleted_at IS NULL`);
    if (linked) {
      const code = b64(randomBytes(24));
      await this.database.db.execute(sql`INSERT INTO social_logins (code_hash, user_id, expires_at) VALUES (${hashToken(code)}, ${linked.user_id}, ${new Date(this.clock.now().getTime() + 120_000).toISOString()})`);
      return back({ entrada: code });
    }
    return back({ ligar: this.seal(profile, 15), ...(profile.nome ? { nome: profile.nome } : {}) });
  }

  /** Troca o código de uso único (entrada=) pelo utilizador. */
  async redeem(code: string) {
    const now = this.clock.now().toISOString();
    const r = await one<{ user_id: string }>(this.database.db, sql`
      UPDATE social_logins SET used_at = ${now} WHERE code_hash = ${hashToken(code)} AND used_at IS NULL AND expires_at > ${now} RETURNING user_id`);
    if (!r) throw new DomainError('CODIGO_EXPIRADO', 'A entrada expirou. Tenta outra vez.', 400);
    return r.user_id;
  }

  /** Depois do código SMS: liga a identidade à conta do número e completa o nome e a foto se faltarem. */
  async link(ex: Exec, userId: string, token: string) {
    const p = this.open<SocialProfile>(token);
    if (!p) throw new DomainError('PEDIDO_INVALIDO', 'A ligação ao Google ou à Apple expirou. Tenta outra vez.');
    await ex.execute(sql`
      INSERT INTO social_identities (provider, subject, user_id, email) VALUES (${p.provedor}, ${p.sub}, ${userId}, ${p.email})
      ON CONFLICT (provider, subject) DO UPDATE SET user_id = excluded.user_id, email = excluded.email`);
    if (p.nome) await ex.execute(sql`UPDATE users SET name = ${p.nome} WHERE id = ${userId} AND coalesce(name, '') = ''`);
    if (p.foto) await ex.execute(sql`UPDATE users SET photo = ${p.foto} WHERE id = ${userId} AND photo IS NULL`);
    return { provedor: p.provedor };
  }
}
