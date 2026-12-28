import { randomBytes } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { run } from '../db/running.js';
import { Clock } from '../common/clock.js';
import { conflict, DomainError, forbidden, notFound } from '../common/errors.js';
import { uuidv7 } from '../common/ids.js';
import { ENV, type Env } from '../config/env.js';
import { NotifyService } from '../core/notify.service.js';
import { OutboxService } from '../core/outbox.service.js';
import { DATABASE, one, rows, type Database, type Exec } from '../db/database.js';
import { analyseTrack, haversine, timeAtDistance, type Pt } from '../domain/geo.js';
import { mmss, raceMoments } from '../domain/rules.js';
import { STAFF } from '../groups/roles.js';
import { RoomsService } from '../rooms/rooms.service.js';
import { kzs, MONEY, WalletService } from '../wallet/wallet.service.js';

type RoomRow = { id: string; kind: string; owner_id: string; group_id: string | null; title: string; data: Record<string, any>; status: string; visibility: string; starts_at: Date | string | null; created_at: Date | string };
type ResultRow = { user_id: string; name: string; color: string; photo: string | null; time_s: number | null; distance_m: number; team: string | null; penalty_s: number; status: string; data: Record<string, any> };

/** Jogo escolhido no passo Jogo → tipo de sala (os jogos com ecrã próprio mantêm o seu). */
/** Um ponto de encontro definido no desafio, não a posição de um atleta. */
function meetingPoint(data:Record<string,unknown>){
  if(data.onde==='distancia')return null;
  const p=data.local as {lat?:unknown;lng?:unknown}|undefined;
  return p&&typeof p.lat==='number'&&typeof p.lng==='number'&&Number.isFinite(p.lat)&&Number.isFinite(p.lng)&&Math.abs(p.lat)<=90&&Math.abs(p.lng)<=180?{latitude:p.lat,longitude:p.lng}:null;
}
export const GAME_KIND: Record<string, string> = { corrida: 'desafio', percurso: 'desafio', sombra: 'desafio', foge: 'foge', revezamento: 'despique-vivo', gvg: 'gvg' };
const PAYABLE = ['convidado', 'aceite', 'inscrito'];
const IN_GAME = ['aceite', 'inscrito', 'pago', 'pronto'];
const iso = (d: Date | string | null | undefined) => (d ? new Date(d).toISOString() : null);
const n = (v: unknown) => Number(v ?? 0);

/** Bolsa: taxa do MUNTU e o que vai para cada lugar (CP5, OR3). */
export function purse(pot: number, pcts: number[] = [100]) {
  const fee = Math.round(pot * MONEY.feePot);
  const dist = pot - fee;
  const places = pcts.map((p) => Math.floor((dist * p) / 100));
  return { bolsa: pot, taxa: fee, aDistribuir: dist, lugares: places };
}

/** Código curto do link (muntu.ao/d/7KQ2): sem letras que se confundem. */
function token() {
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return Array.from(randomBytes(4), (x) => abc[x % abc.length]).join('');
}

/**
 * Motor comum dos desafios (CP1–CP17, LS1, DS5O) e tudo o que o organizador faz (OR0–OR10):
 * pagamentos com cativo, convites por link e SMS, pedidos para entrar, contrapropostas,
 * resultados com ocorrências, contestações (CT4, OR6), publicação e prémios na carteira.
 */
@Injectable()
export class ChallengesService {
  constructor(
    @Inject(DATABASE) private readonly database: Database,
    @Inject(ENV) private readonly env: Env,
    private readonly clock: Clock,
    private readonly rooms: RoomsService,
    private readonly wallet: WalletService,
    private readonly notify: NotifyService,
    private readonly outbox: OutboxService,
  ) {
    wallet.register('sala', { quote: (u, t, b) => this.quote(u, t, b), confirmed: (ex, p) => this.paid(ex, p) });
  }

  private get db() {
    return this.database.db;
  }
  private async name(ex: Exec, id: string) {
    return (await one<{ name: string }>(ex, sql`SELECT name FROM users WHERE id = ${id}`))?.name ?? 'Alguém';
  }
  private async manageable(userId: string, id: string) {
    const r = (await this.rooms.room(this.db, id)) as RoomRow;
    if (!(await this.rooms.canManage(this.db, userId, r as never))) throw forbidden('Só quem organiza pode fazer isto.');
    return r;
  }
  private member(ex: Exec, roomId: string, userId: string) {
    return one<{ status: string; role: string; team: string | null; data: Record<string, any> }>(ex, sql`SELECT status, role, team, data FROM ${run.participants} room_members WHERE room_id = ${roomId} AND user_id = ${userId}`);
  }

  /* ───────────────────── criar e enviar (CP1–CP6) ───────────────────── */

  /**
   * Cria o desafio como rascunho com tudo o que o assistente juntou. Os convites só saem ao enviar
   * (depois de quem organiza pagar a sua entrada, se houver): até lá cancela-se sem custo.
   */
  async create(userId: string, b: { jogo: string; titulo: string; dados: Record<string, unknown>; visibilidade: 'publica' | 'convite' | 'grupo'; grupoId?: string; comeca?: string; convidados: string[] }) {
    const tipo = GAME_KIND[b.jogo] ?? 'desafio';
    const dados = { ...b.dados, jogo: b.jogo, convidar: [...new Set(b.convidados)].filter((x) => x !== userId), enviarAoPagar: true };
    const room = await this.rooms.create(userId, { tipo: tipo as never, titulo: b.titulo, dados, visibilidade: b.visibilidade, grupoId: b.grupoId, comeca: b.comeca, convidados: [], estado: 'rascunho' });
    await this.link(userId, room.id);
    return this.rooms.get(userId, room.id);
  }

  /** "Pagar e enviar": abre o desafio e convida. Com entrada, só depois de quem organiza pagar. */
  async send(userId: string, id: string) {
    const r = await this.manageable(userId, id);
    if (r.status !== 'rascunho') return this.rooms.get(userId, id);
    const me = await this.member(this.db, id, userId);
    const fee = n(r.data.entradaKz);
    if (fee > 0 && !['pago', 'pronto'].includes(me?.status ?? '') && r.data.organizadorJoga !== false) throw new DomainError('PAGA_PRIMEIRO', `Paga a tua entrada de ${kzs(fee)} para enviar os convites.`, 402);
    await this.database.tx((tx) => this.openRoom(tx, r));
    return this.rooms.get(userId, id);
  }

  private async openRoom(ex: Exec, r: RoomRow) {
    await ex.execute(sql`UPDATE rooms SET status = 'aberta', updated_at = now() WHERE id = ${r.id} AND status = 'rascunho'`);
    await this.rooms.inviteIn(ex, r.owner_id, r.id, r.title, (r.data.convidar as string[]) ?? []);
  }

  /* ───────────────────────── pagar a entrada ───────────────────────── */

  /** Quanto custa entrar (e por quem). Na GvG, o admin do grupo pode pagar pela equipa com a caixa. */
  private async quote(userId: string, roomId: string | null, b: Record<string, any>) {
    if (!roomId) throw new DomainError('PEDIDO_INVALIDO', 'Falta a sala.');
    const r = (await this.rooms.room(this.db, roomId)) as RoomRow;
    if (['terminada', 'cancelada'].includes(r.status)) throw conflict('SALA_FECHADA', 'Este desafio já fechou.');
    const fee = n(r.data.entradaKz ?? r.data.bolsaKz ?? r.data.valorKz);
    if (fee <= 0) throw new DomainError('SEM_ENTRADA', 'Este desafio é grátis.');
    const who: string[] = Array.isArray(b.por) && b.por.length ? [...new Set<string>(b.por)] : [userId];
    for (const id of who) {
      const m = await this.member(this.db, roomId, id);
      if (m && ['pago', 'pronto'].includes(m.status)) throw conflict('JA_PAGO', `${id === userId ? 'Já pagaste' : `${await this.name(this.db, id)} já está pago`}.`);
      const self = id === userId;
      const openToAll = r.visibility === 'publica' && !r.data.aprovacao && !m;
      if (!(m && PAYABLE.includes(m.status)) && !(self && (openToAll || r.owner_id === userId))) {
        if (m?.status === 'pedido') throw forbidden('Espera que quem organiza aceite o teu pedido.');
        throw forbidden(self ? 'Não estás convidado para este desafio.' : `${await this.name(this.db, id)} não está neste desafio.`);
      }
    }
    // Caixa do grupo: GvG, quando quem paga gere a caixa do grupo da equipa.
    let caixa: string | undefined;
    const team = b.grupoId ?? (await this.member(this.db, roomId, who[0]!))?.team;
    if (team && /^[0-9a-f-]{36}$/.test(team)) {
      const g = await one<{ role: string; permissions: Record<string, string[]> }>(this.db, sql`SELECT m.role, g.permissions FROM group_members m JOIN ${run.groups} g ON g.id = m.group_id WHERE m.group_id = ${team} AND m.user_id = ${userId} AND m.status = 'activo'`);
      if (g && (['dono', 'admin', 'tesoureiro'].includes(g.role) || (g.permissions?.[g.role] ?? []).includes('caixa'))) caixa = team;
    }
    return { amount: fee * who.length, label: r.title, beneficiaries: who, data: { porCabeca: fee, cobrarDepois: !!b.cobrarDepois }, caixa };
  }

  private async paid(ex: Exec, p: { id: string; payerId: string; targetId: string | null; beneficiaries: string[]; amount: number; method: string; data: Record<string, any> }) {
    const r = (await this.rooms.room(ex, p.targetId!)) as RoomRow;
    const each = Math.round(p.amount / Math.max(1, p.beneficiaries.length));
    const payerOwner = p.method === 'caixa' ? (`g:${p.data.grupoId}` as const) : (`u:${p.payerId}` as const);
    const payer = await this.name(ex, p.payerId);
    for (const who of p.beneficiaries) {
      await this.wallet.hold(ex, { paymentId: p.id, payerOwner, beneficiaryId: who, scope: 'sala', scopeId: r.id, amount: each });
      await ex.execute(sql`
        INSERT INTO room_members (room_id, user_id, status, updated_at) VALUES (${r.id}, ${who}, 'pago', now())
        ON CONFLICT (room_id, user_id) DO UPDATE SET status = CASE WHEN room_members.status = 'pronto' THEN 'pronto' ELSE 'pago' END,
          data = room_members.data || ${JSON.stringify({ pagoEm: this.clock.now().toISOString(), pagoPor: p.payerId, metodo: p.method })}::jsonb, updated_at = now()`);
      if (who !== p.payerId) await this.notify.send(ex, who, { kind: 'dinheiro', title: `${payer} pagou a tua entrada`, body: `${r.title} · ${kzs(each)}`, link: `/desafio/sala?id=${r.id}` });
    }
    if (r.owner_id !== p.payerId) await this.notify.send(ex, r.owner_id, { kind: 'sala', title: `${payer} pagou`, body: `${r.title} · ${kzs(p.amount)}`, link: `/organizar/painel?id=${r.id}` });
    // GvG "cobrar depois a cada um": fica uma cobrança do grupo para quem a caixa pagou.
    if (p.method === 'caixa' && p.data.cobrarDepois) {
      await ex.execute(sql`
        INSERT INTO rooms (id, kind, owner_id, group_id, title, data, status, visibility)
        VALUES (${uuidv7()}, 'cobranca', ${p.payerId}, ${p.data.grupoId}, ${`Reembolso · ${r.title}`}, ${JSON.stringify({ tipo: 'inscricao', valorKz: each, para: p.beneficiaries, prova: r.title, aceitar: ['carteira', 'express', 'referencia'] })}::jsonb, 'aberta', 'grupo')`);
    }
    if (r.status === 'rascunho' && r.owner_id === p.payerId && r.data.enviarAoPagar) await this.openRoom(ex, r);
  }

  /* ───────────────────── convites: link, SMS, pedidos ───────────────────── */

  /** CP7L · O link do convite (um por desafio). */
  async link(userId: string, id: string) {
    const r = await this.manageable(userId, id);
    let l = await one<{ token: string; expires_at: string | null }>(this.db, sql`SELECT token, expires_at FROM room_links WHERE room_id = ${id}`);
    if (!l) {
      for (let i = 0; i < 5 && !l; i++) {
        const t = token();
        const until = r.data.respostasAte ?? r.starts_at;
        const ok = await this.db.execute(sql`INSERT INTO room_links (token, room_id, created_by, expires_at) VALUES (${t}, ${id}, ${userId}, ${iso(until)}) ON CONFLICT DO NOTHING RETURNING token`);
        if ((Array.isArray(ok) ? ok.length : (ok as { rows: unknown[] }).rows.length) > 0) l = { token: t, expires_at: iso(until) };
      }
    }
    const base = this.env.PUBLIC_URL.replace(/\/$/, '');
    return { codigo: l!.token, link: `${base}/d/${l!.token}`, validoAte: iso(l!.expires_at), lugaresLivres: await this.freePlaces(this.db, r) };
  }

  private async freePlaces(ex: Exec, r: RoomRow) {
    const places = n(r.data.vagas ?? r.data.lugares);
    if (!places) return null;
    const c = await one<{ n: number }>(ex, sql`SELECT count(*)::int AS n FROM ${run.participants} room_members WHERE room_id = ${r.id} AND status IN ('aceite', 'inscrito', 'pago', 'pronto')`);
    return Math.max(0, places - (c?.n ?? 0));
  }

  private async byToken(t: string) {
    const l = await one<{ room_id: string; expires_at: string | null }>(this.db, sql`SELECT room_id, expires_at FROM room_links WHERE token = ${t.toUpperCase()}`);
    if (!l) throw notFound('Convite');
    return { room: (await this.rooms.room(this.db, l.room_id)) as RoomRow, expires: l.expires_at };
  }

  /** CP9 · O que quem abre o link vê, mesmo sem conta. */
  async publicInvite(t: string) {
    const { room: r, expires } = await this.byToken(t);
    const ms = await this.rooms.members(this.db, r.id);
    const owner = await this.name(this.db, r.owner_id);
    return {
      codigo: t.toUpperCase(),
      titulo: r.title,
      organizador: owner.split(' ')[0],
      jogo: r.data.jogo ?? r.kind,
      onde: r.data.onde ?? null,
      formato: r.data.formato ?? null,
      local: r.data.local?.nome ?? null,
      distanciaM: r.data.distanciaM ?? null,
      comeca: iso(r.starts_at),
      entradaKz: n(r.data.entradaKz),
      lugaresLivres: await this.freePlaces(this.db, r),
      participantes: ms.filter((m) => IN_GAME.includes(m.status) || m.role === 'organizador').map((m) => m.name.split(' ').map((w) => w[0]).slice(0, 2).join('')),
      estado: r.status,
      expira: iso(expires),
      app: `muntu-treinos://convite/${t.toUpperCase()}`,
    };
  }

  /** A página web do link (sem app). */
  async invitePage(t: string) {
    let v: Awaited<ReturnType<ChallengesService['publicInvite']>> | null = null;
    try {
      v = await this.publicInvite(t);
    } catch {
      v = null;
    }
    const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
    const when = v?.comeca ? new Intl.DateTimeFormat('pt-PT', { timeZone: 'Africa/Luanda', weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(v.comeca)) : 'a combinar';
    const rows = v
      ? [
          ['Jogo', v.jogo === 'percurso' ? `Percurso${v.distanciaM ? ` · ${(v.distanciaM / 1000).toLocaleString('pt-PT')} km` : ''}` : v.jogo === 'corrida' ? 'Corrida' : v.jogo === 'foge' ? 'Foge!' : v.jogo === 'revezamento' ? 'Revezamento' : String(v.jogo)],
          ['Onde', v.local ?? (v.onde === 'distancia' ? 'Cada um na sua cidade' : '—')],
          ['Quando', when],
          ['Entrada', v.entradaKz ? kzs(v.entradaKz) : 'Grátis'],
          ['Lugares', v.lugaresLivres == null ? 'Abertos' : `${v.lugaresLivres} livre${v.lugaresLivres === 1 ? '' : 's'}`],
        ]
      : [];
    return `<!doctype html><html lang="pt"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${v ? esc(`${v.organizador} desafia-te · MUNTU RUN`) : 'Convite · MUNTU RUN'}</title>
<link href="https://fonts.googleapis.com/css2?family=Outfit:wght@300;400;600&display=swap" rel="stylesheet">
<style>body{margin:0;background:#fbfaf7;color:#1d1c1a;font-family:Outfit,system-ui,sans-serif}main{max-width:440px;margin:0 auto;padding:32px 24px;display:flex;flex-direction:column;gap:18px}
.k{font-size:10px;font-weight:600;letter-spacing:.22em;text-transform:uppercase;color:#6b675f}h1{margin:0;font-weight:400;letter-spacing:.14em;text-transform:uppercase;font-size:26px}
.r{display:flex;justify-content:space-between;border-bottom:1px solid #e4e0d6;padding:12px 0;font-size:15px}.r span:first-child{color:#6b675f}
a.b{display:block;text-align:center;padding:14px;font-weight:600;letter-spacing:.14em;text-transform:uppercase;font-size:13px;text-decoration:none}
.o{background:#c8640c;color:#1d1c1a}.s{border:1px solid #1d1c1a;color:#1d1c1a}p{color:#55524b;line-height:1.5;margin:0}</style></head>
<body><main><div class="k">MUNTU RUN</div>${
      v
        ? `<h1>${esc(v.organizador)} desafia-te</h1><div class="k">${esc(v.onde === 'distancia' ? 'À distância' : 'Presencial')}${v.formato ? ` · ${esc(v.formato)}` : ''}</div>
<div>${rows.map(([a, b]) => `<div class="r"><span>${esc(a)}</span><span>${esc(b)}</span></div>`).join('')}</div>
<p>Para correr precisas da app: é ela que valida o percurso por GPS. Instalas, entras com o teu número e o convite abre sozinho.</p>
<a class="b o" href="${esc(v.app)}">Abrir na app</a><a class="b s" href="https://apps.apple.com/">App Store</a><a class="b s" href="https://play.google.com/store">Google Play</a>`
        : `<h1>Convite</h1><p>Este convite já não existe ou expirou.</p>`
    }</main></body></html>`;
  }

  /** Quem abre o link na app fica convidado (e depois aceita e paga em CP8). */
  async joinByToken(userId: string, t: string) {
    const { room: r, expires } = await this.byToken(t);
    if (expires && new Date(expires) < this.clock.now()) throw conflict('CONVITE_EXPIRADO', 'Este convite expirou.');
    if (['terminada', 'cancelada'].includes(r.status)) throw conflict('SALA_FECHADA', 'Este desafio já fechou.');
    const m = await this.member(this.db, r.id, userId);
    if (!m) {
      if ((await this.freePlaces(this.db, r)) === 0) throw conflict('SEM_VAGAS', 'Já não há lugares.');
      await this.db.execute(sql`INSERT INTO room_members (room_id, user_id, status) VALUES (${r.id}, ${userId}, 'convidado') ON CONFLICT DO NOTHING`);
    }
    return this.rooms.get(userId, r.id);
  }

  /** CP2 · Convidar por SMS quem ainda não tem MUNTU (quem já tem recebe o convite na app). */
  async inviteSms(userId: string, id: string, phones: string[]) {
    const r = (await this.rooms.room(this.db, id)) as RoomRow;
    if (!(await this.rooms.canView(this.db, userId, r as never))) throw forbidden();
    const l = await this.link(r.owner_id, id).catch(() => null);
    const me = await this.name(this.db, userId);
    let app = 0;
    let sms = 0;
    for (const raw of [...new Set(phones)]) {
      const p = raw.replace(/\D/g, '').replace(/^(00)?244/, '');
      if (!/^9\d{8}$/.test(p)) continue;
      const u = await one<{ id: string }>(this.db, sql`SELECT id FROM users WHERE phone = ${p} AND deleted_at IS NULL`);
      if (u) {
        await this.rooms.inviteIn(this.db, userId, id, r.title, [u.id]);
        app++;
      } else {
        await this.outbox.enqueue(this.db, 'sms', p, 'convite_desafio', { texto: `${me.split(' ')[0]} desafia-te no MUNTU RUN: ${r.title}. ${l?.link ?? ''}` }, { dedupeKey: `sms:${id}:${p}` });
        sms++;
      }
    }
    return { naApp: app, porSms: sms };
  }

  /** DS5O · Pedir para entrar num desafio público com aprovação. */
  async request(userId: string, id: string) {
    const r = (await this.rooms.room(this.db, id)) as RoomRow;
    if (r.visibility !== 'publica' || r.status !== 'aberta') throw forbidden('Este desafio não aceita pedidos.');
    const m = await this.member(this.db, id, userId);
    if (m && m.status !== 'recusado' && m.status !== 'saiu') return this.rooms.get(userId, id);
    if ((await this.freePlaces(this.db, r)) === 0) throw conflict('SEM_VAGAS', 'Já não há lugares.');
    // Aceitar automaticamente quem cumpre a marca pedida (OR2).
    const auto = r.data.aceitarAuto as { metrica?: string; maxS?: number } | undefined;
    let status = 'pedido';
    if (auto?.metrica && auto.maxS) {
      const best = await one<{ s: number | null }>(this.db, sql`SELECT min(seconds)::int AS s FROM ${run.records} records WHERE user_id = ${userId} AND metric = ${auto.metrica}`);
      if (best?.s && best.s <= auto.maxS) status = 'aceite';
    }
    if (!r.data.aprovacao) status = 'aceite';
    const until = new Date(this.clock.now().getTime() + 2 * 3600_000).toISOString();
    await this.db.execute(sql`
      INSERT INTO room_members (room_id, user_id, status, data, updated_at) VALUES (${id}, ${userId}, ${status}, ${JSON.stringify(status === 'aceite' ? { pagarAte: until } : {})}::jsonb, now())
      ON CONFLICT (room_id, user_id) DO UPDATE SET status = EXCLUDED.status, data = room_members.data || EXCLUDED.data, updated_at = now()`);
    const me = await this.name(this.db, userId);
    await this.notify.send(this.db, r.owner_id, { kind: 'sala', actorId: userId, title: status === 'pedido' ? `${me} pediu para entrar` : `${me} entrou`, body: r.title, link: `/organizar/inscritos?id=${id}` });
    const pedidos = await one<{ c: number }>(this.db, sql`SELECT count(*)::int AS c FROM ${run.participants} room_members WHERE room_id = ${id} AND status = 'pedido'`);
    return { ...(await this.rooms.get(userId, id)), pedidos: pedidos?.c ?? 0 };
  }

  /** OR2 · Aceitar ou recusar um pedido. Quem é aceite tem 2 h para pagar. */
  async decide(userId: string, id: string, otherId: string, accept: boolean) {
    const r = await this.manageable(userId, id);
    const m = await this.member(this.db, id, otherId);
    if (!m || m.status !== 'pedido') throw notFound('Pedido');
    if (accept && (await this.freePlaces(this.db, r)) === 0) throw conflict('SEM_VAGAS', 'Já não há lugares.');
    const until = new Date(this.clock.now().getTime() + 2 * 3600_000).toISOString();
    await this.db.execute(sql`UPDATE room_members SET status = ${accept ? 'aceite' : 'recusado'}, data = data || ${JSON.stringify(accept ? { pagarAte: until } : {})}::jsonb, updated_at = now() WHERE room_id = ${id} AND user_id = ${otherId}`);
    await this.notify.send(this.db, otherId, { kind: 'sala', actorId: userId, title: accept ? `Entraste: ${r.title}` : `O pedido para ${r.title} não foi aceite`, body: accept && n(r.data.entradaKz) ? `Paga em 2 h para ficar com a vaga.` : undefined, link: `/desafio/convite?id=${id}`, urgent: accept });
    return this.registrations(userId, id);
  }

  /** OR2 · Inscritos: à espera, aceites, recusados e quem falta pagar. */
  async registrations(userId: string, id: string) {
    const r = await this.manageable(userId, id);
    const ms = await rows<{ user_id: string; name: string; color: string; photo: string | null; status: string; data: Record<string, any>; updated_at: string; best10: number | null }>(this.db, sql`
      SELECT m.user_id, u.name, u.color, u.photo, m.status, m.data, m.updated_at,
        (SELECT min(seconds)::int FROM ${run.records} x WHERE x.user_id = m.user_id AND x.metric = '10k') AS best10
      FROM ${run.participants} m JOIN users u ON u.id = m.user_id WHERE m.room_id = ${id} AND m.role <> 'organizador' ORDER BY m.updated_at DESC`);
    const v = (m: (typeof ms)[number]) => ({ atletaId: m.user_id, nome: m.name, cor: m.color, foto: m.photo, estado: m.status, desde: iso(m.updated_at), melhor10k: m.best10, pagarAte: m.data?.pagarAte ?? null });
    return {
      vagas: n(r.data.vagas) || null,
      livres: await this.freePlaces(this.db, r),
      entradaKz: n(r.data.entradaKz),
      aEspera: ms.filter((m) => m.status === 'pedido').map(v),
      aceites: ms.filter((m) => IN_GAME.includes(m.status)).map(v),
      recusados: ms.filter((m) => m.status === 'recusado').map(v),
      porPagar: n(r.data.entradaKz) ? ms.filter((m) => ['aceite', 'inscrito', 'convidado'].includes(m.status)).map(v) : [],
      aceitarAuto: r.data.aceitarAuto ?? null,
    };
  }

  /** CP8C · Contraproposta de quem foi desafiado (vai para o chat da sala). */
  async counter(userId: string, id: string, b: { mudancas: Record<string, unknown>; mensagem: string }) {
    const r = (await this.rooms.room(this.db, id)) as RoomRow;
    const m = await this.member(this.db, id, userId);
    if (!m || !['convidado', 'aceite', 'inscrito'].includes(m.status)) throw forbidden('Só quem foi convidado faz contraproposta.');
    await this.db.execute(sql`UPDATE room_members SET data = data || ${JSON.stringify({ contraproposta: { ...b, em: this.clock.now().toISOString() } })}::jsonb, updated_at = now() WHERE room_id = ${id} AND user_id = ${userId}`);
    await this.db.execute(sql`INSERT INTO messages (id, conv, author_id, kind, body, data) VALUES (${uuidv7()}, ${`sala:${id}`}, ${userId}, 'proposta', ${b.mensagem}, ${JSON.stringify({ mudancas: b.mudancas })}::jsonb)`);
    await this.notify.send(this.db, r.owner_id, { kind: 'sala', actorId: userId, title: `${await this.name(this.db, userId)} fez uma contraproposta`, body: b.mensagem.slice(0, 80), link: `/desafio/sala?id=${id}` });
    return this.rooms.get(userId, id);
  }

  /** Quem organiza aceita a contraproposta: as regras mudam e, se a entrada mudou, quem já pagou recebe tudo de volta e paga de novo. */
  async acceptCounter(userId: string, id: string, otherId: string) {
    const r = await this.manageable(userId, id);
    const m = await this.member(this.db, id, otherId);
    const c = m?.data?.contraproposta as { mudancas: Record<string, any> } | undefined;
    if (!c) throw notFound('Contraproposta');
    const { comeca, ...rest } = c.mudancas;
    await this.database.tx(async (tx) => {
      if (rest.entradaKz !== undefined && n(rest.entradaKz) !== n(r.data.entradaKz)) {
        await this.wallet.refund(tx, 'sala', id, `${r.title}: a entrada mudou`);
        await tx.execute(sql`UPDATE room_members SET status = 'aceite' WHERE room_id = ${id} AND status IN ('pago', 'pronto')`);
      }
      await tx.execute(sql`UPDATE rooms SET data = data || ${JSON.stringify(rest)}::jsonb, starts_at = coalesce(${comeca ?? null}::timestamptz, starts_at), updated_at = now() WHERE id = ${id}`);
      await tx.execute(sql`UPDATE room_members SET data = data - 'contraproposta' WHERE room_id = ${id} AND user_id = ${otherId}`);
    });
    await this.notify.send(this.db, otherId, { kind: 'sala', actorId: userId, title: 'Contraproposta aceite', body: r.title, link: `/desafio/convite?id=${id}` });
    return this.rooms.get(userId, id);
  }

  /* ─────────────────────────── N3 · Competir ─────────────────────────── */

  /**
   * O topo do separador Competir: o próximo desafio com convites por responder ("A Ana aceitou ·
   * falta o Nelson"), quantos estão ao vivo para assistir e os números dos mosaicos.
   */
  async hub(userId: string) {
    const now = this.clock.now().toISOString();
    const next = await one<RoomRow>(this.db, sql`
      SELECT r.* FROM ${run.rooms} r
      WHERE r.kind IN ('desafio', 'foge', 'despique-vivo') AND r.status = 'aberta'
        AND (r.starts_at IS NULL OR r.starts_at > ${now})
        AND (r.owner_id = ${userId} OR EXISTS (SELECT 1 FROM ${run.participants} m WHERE m.room_id = r.id AND m.user_id = ${userId} AND m.status IN ('aceite', 'inscrito', 'pago', 'pronto')))
      ORDER BY coalesce(r.starts_at, r.created_at) LIMIT 1`);
    let proximo = null;
    if (next) {
      const ms = await rows<{ user_id: string; status: string; name: string; color: string; sex: string | null }>(this.db, sql`
        SELECT m.user_id, m.status, u.name, u.color, u.sex FROM ${run.participants} m JOIN users u ON u.id = m.user_id
        WHERE m.room_id = ${next.id} AND m.status NOT IN ('recusado', 'saiu') ORDER BY m.created_at`);
      const others = ms.filter((m) => m.user_id !== userId);
      const who = (m: (typeof ms)[number]) => `${m.sex === 'f' ? 'a ' : m.sex === 'm' ? 'o ' : ''}${m.name.split(' ')[0]}`;
      const yes = others.filter((m) => IN_GAME.includes(m.status));
      const wait = others.filter((m) => m.status === 'convidado');
      const list = (xs: typeof ms) => (xs.length > 2 ? `${xs.length} pessoas` : xs.map(who).join(' e '));
      const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
      const linha = yes.length && wait.length ? `${cap(list(yes))} ${yes.length > 1 ? 'aceitaram' : 'aceitou'} · falta ${list(wait)}` : wait.length ? `À espera de ${list(wait)}` : yes.length ? `${cap(list(yes))} ${yes.length > 1 ? 'aceitaram' : 'aceitou'}` : next.title;
      const FORMAT: Record<string, string> = { duelo: 'Duelo', trio: 'Trio', grupo: 'Grupo', equipas: 'Equipas' };
      const jogo = String(next.data.jogo ?? (next.kind === 'foge' ? 'foge' : 'corrida'));
      const modo = jogo === 'foge' ? 'Foge!' : jogo === 'revezamento' ? 'Revezamento' : `${FORMAT[next.data.formato as string] ?? 'Desafio'} ${next.data.onde === 'distancia' ? 'à distância' : 'presencial'}`;
      const at = next.starts_at ? new Date(next.starts_at) : null;
      const day = at ? ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'][new Date(at.getTime() + 3600_000).getUTCDay()]! : null;
      const hour = at ? at.toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Luanda' }) : null;
      proximo = {
        id: next.id,
        titulo: next.title,
        jogo, tipo:next.kind, onde:next.data.onde??'presencial', ponto:meetingPoint(next.data), distanciaM:next.data.distanciaM??null, comeca:iso(next.starts_at),
        linha,
        sub: [modo, (next.data.local as { nome?: string } | null)?.nome, at && `${day} ${hour}`].filter(Boolean).join(' · '),
        dia: day ? day.charAt(0).toUpperCase() + day.slice(1) : null,
        dono: next.owner_id === userId,
        pessoas: others.slice(0, 3).map((m) => ({ atletaId: m.user_id, nome: m.name, cor: m.color, estado: m.status })),
      };
    }
    const live = sql`r.status = 'a_decorrer' AND r.kind IN ('desafio', 'foge', 'despique-vivo', 'gvg', 'corrida-grupo')
          AND (r.visibility = 'publica' OR r.owner_id = ${userId} OR EXISTS (SELECT 1 FROM ${run.participants} m WHERE m.room_id = r.id AND m.user_id = ${userId}))`;
    const c = await one<{ ao_vivo: number; ao_vivo_id: string | null; ao_vivo_tipo:string|null; organizar: number; marcas: number }>(this.db, sql`
      SELECT
        (SELECT count(*)::int FROM ${run.rooms} r WHERE ${live}) AS ao_vivo,
        (SELECT r.id FROM ${run.rooms} r WHERE ${live} ORDER BY r.starts_at DESC NULLS LAST, r.id LIMIT 1) AS ao_vivo_id,
        (SELECT r.kind FROM ${run.rooms} r WHERE ${live} ORDER BY r.starts_at DESC NULLS LAST, r.id LIMIT 1) AS ao_vivo_tipo,
        (SELECT count(*)::int FROM ${run.rooms} r WHERE r.kind IN ('desafio', 'foge', 'despique-vivo', 'gvg', 'corrida-grupo', 'evento') AND r.status IN ('rascunho', 'aberta', 'a_decorrer', 'pausada')
          AND (r.owner_id = ${userId} OR EXISTS (SELECT 1 FROM ${run.participants} m WHERE m.room_id = r.id AND m.user_id = ${userId} AND m.role IN ('organizador', 'admin', 'fiscal')))) AS organizar,
        (SELECT count(*)::int FROM ${run.rooms} r WHERE r.kind = 'desafio-marca' AND r.status IN ('aberta', 'a_decorrer')) AS marcas`);
    return { proximo, aoVivo: c?.ao_vivo ?? 0, aoVivoId: c?.ao_vivo_id ?? null, aoVivoTipo:c?.ao_vivo_tipo??null, organizar: c?.organizar ?? 0, marcas: c?.marcas ?? 0 };
  }

  /* ─────────────────────── organizar (OR0–OR10) ─────────────────────── */

  /** OR0 · Os desafios que organizo: activos, rascunhos e terminados. */
  async organizing(userId: string) {
    const list = await rows<RoomRow & { pedidos: number; por_pagar: number; inscritos: number; pagos: number; ocorrencias: number; contestacoes: number }>(this.db, sql`
      SELECT r.*,
        (SELECT count(*)::int FROM ${run.participants} m WHERE m.room_id = r.id AND m.status = 'pedido') AS pedidos,
        (SELECT count(*)::int FROM ${run.participants} m WHERE m.room_id = r.id AND m.status IN ('aceite', 'inscrito', 'convidado') AND coalesce((r.data->>'entradaKz')::int, 0) > 0) AS por_pagar,
        (SELECT count(*)::int FROM ${run.participants} m WHERE m.room_id = r.id AND m.status IN ('aceite', 'inscrito', 'pago', 'pronto')) AS inscritos,
        (SELECT count(*)::int FROM ${run.participants} m WHERE m.room_id = r.id AND m.status IN ('pago', 'pronto')) AS pagos,
        (SELECT count(*)::int FROM room_incidents i WHERE i.room_id = r.id AND i.status = 'aberta') AS ocorrencias,
        (SELECT count(*)::int FROM disputes d WHERE d.room_id = r.id AND d.status = 'aberta') AS contestacoes
      FROM ${run.rooms} r
      WHERE r.kind IN ('desafio', 'foge', 'despique-vivo', 'gvg', 'corrida-grupo', 'evento')
        AND (r.owner_id = ${userId} OR EXISTS (SELECT 1 FROM ${run.participants} m WHERE m.room_id = r.id AND m.user_id = ${userId} AND m.role IN ('organizador', 'admin', 'fiscal')))
      ORDER BY coalesce(r.starts_at, r.created_at) DESC LIMIT 100`);
    const v = (r: (typeof list)[number]) => ({
      id: r.id,
      tipo: r.kind,
      jogo: r.data.jogo ?? r.kind,
      titulo: r.title,
      estado: r.status,
      comeca: iso(r.starts_at),
      vagas: n(r.data.vagas) || null,
      inscritos: r.inscritos,
      pagos: r.pagos,
      pedidos: r.pedidos,
      porPagar: r.por_pagar,
      ocorrencias: r.ocorrencias + r.contestacoes,
      publicado: !!r.data.publicado,
    });
    return {
      activos: list.filter((r) => ['aberta', 'a_decorrer', 'pausada'].includes(r.status) || (r.status === 'terminada' && !r.data.publicado && r.kind === 'desafio')).map(v),
      rascunhos: list.filter((r) => r.status === 'rascunho').map(v),
      terminados: list.filter((r) => ['terminada', 'cancelada'].includes(r.status) && !(r.status === 'terminada' && !r.data.publicado && r.kind === 'desafio')).map(v),
    };
  }

  /** OR1 · Resumo: inscritos, pagos, pedidos, bolsa e o que falta antes da partida. */
  async panel(userId: string, id: string) {
    const r = await this.manageable(userId, id);
    const ms = await this.rooms.members(this.db, id);
    const inGame = ms.filter((m) => IN_GAME.includes(m.status));
    const paid = ms.filter((m) => ['pago', 'pronto'].includes(m.status));
    const unpaid = n(r.data.entradaKz) ? ms.filter((m) => ['aceite', 'inscrito', 'convidado'].includes(m.status)) : [];
    const held = await this.wallet.heldTotal(this.db, 'sala', id);
    const pcts = (r.data.premios as number[]) ?? [100];
    const pot = Math.max(held.total, n(r.data.entradaKz) * inGame.length);
    const accepted = inGame.filter((m) => m.data?.regulamento).length;
    const incidents = await one<{ c: number }>(this.db, sql`SELECT count(*)::int AS c FROM room_incidents WHERE room_id = ${id} AND status = 'aberta'`);
    const disputes = await one<{ c: number }>(this.db, sql`SELECT count(*)::int AS c FROM disputes WHERE room_id = ${id} AND status = 'aberta'`);
    return {
      id,
      titulo: r.title,
      jogo: r.data.jogo ?? r.kind,
      estado: r.status,
      comeca: iso(r.starts_at),
      vagas: n(r.data.vagas) || null,
      inscritos: inGame.length,
      pagaram: paid.length,
      pedidos: ms.filter((m) => m.status === 'pedido').length,
      porPagar: unpaid.map((m) => ({ atletaId: m.user_id, nome: m.name })),
      cativo: held.total,
      ...purse(pot, pcts),
      premios: pcts,
      regulamento: { aceites: accepted, total: inGame.length },
      percurso: r.data.percurso ? { distanciaM: r.data.distanciaM ?? null, pontos: (r.data.pontos as unknown[])?.length ?? 0 } : null,
      respostasAte: r.data.respostasAte ?? null,
      ocorrencias: (incidents?.c ?? 0) + (disputes?.c ?? 0),
      adiada: !!r.data.adiada,
      aviso: r.data.aviso ?? null,
    };
  }

  /** OR3 · Dinheiro: bolsa prevista, pago, por pagar, taxa e prémios. Também em CSV. */
  async money(userId: string, id: string) {
    const r = await this.manageable(userId, id);
    const ms = await this.rooms.members(this.db, id);
    const fee = n(r.data.entradaKz);
    const inGame = ms.filter((m) => IN_GAME.includes(m.status));
    const held = await this.wallet.heldTotal(this.db, 'sala', id);
    const unpaid = ms.filter((m) => ['aceite', 'inscrito', 'convidado'].includes(m.status));
    const expected = fee * inGame.length;
    const pcts = (r.data.premios as number[]) ?? [100];
    const p = purse(expected, pcts);
    const moves = await rows<{ name: string; amount: string; created_at: string; status: string; method: string | null }>(this.db, sql`
      SELECT u.name, h.amount, h.created_at, h.status, p.method FROM holds h LEFT JOIN users u ON u.id = h.beneficiary_id LEFT JOIN payments p ON p.id = h.payment_id
      WHERE h.scope = 'sala' AND h.scope_id = ${id} ORDER BY h.created_at`);
    return {
      entradaKz: fee,
      inscritos: inGame.length,
      bolsaPrevista: expected,
      pagas: { n: held.pagamentos, total: held.total },
      porPagar: { n: unpaid.length, total: unpaid.length * fee },
      taxa: p.taxa,
      aDistribuir: p.aDistribuir,
      premios: pcts.map((pct, i) => ({ lugar: i + 1, pct, valor: p.lugares[i] })),
      seCancelar: '100% devolvido',
      movimentos: moves.map((m) => ({ nome: m.name, montante: n(m.amount), em: iso(m.created_at), estado: m.status, metodo: m.method })),
    };
  }

  async moneyCsv(userId: string, id: string) {
    const m = await this.money(userId, id);
    const lines = [['Atleta', 'Montante (Kz)', 'Data', 'Estado', 'Método'], ...m.movimentos.map((x) => [x.nome ?? '', String(x.montante), x.em ?? '', x.estado, x.metodo ?? ''])];
    return lines.map((l) => l.map((c) => `"${c.replace(/"/g, '""')}"`).join(';')).join('\r\n');
  }

  /** Lembrar quem falta pagar (ou só alguns). */
  async remind(userId: string, id: string, ids?: string[]) {
    const r = await this.manageable(userId, id);
    const ms = await this.rooms.members(this.db, id);
    const fee = n(r.data.entradaKz);
    const targets = ms.filter((m) => m.user_id !== userId && (ids?.length ? ids.includes(m.user_id) : ['aceite', 'inscrito', 'convidado'].includes(m.status)));
    for (const m of targets)
      await this.notify.send(this.db, m.user_id, { kind: 'sala', title: fee ? `Falta pagar ${kzs(fee)}` : `Lembrete: ${r.title}`, body: r.title, link: `/desafio/convite?id=${id}`, dedupeKey: `lembrar:${id}:${m.user_id}:${this.clock.today()}` });
    return { lembrados: targets.length };
  }

  /** OR8 · Avisar todos (ou só quem falta pagar, ou quem já está no local), com SMS e aviso fixo. */
  async announce(userId: string, id: string, b: { tipo: 'aviso' | 'local' | 'pausa' | 'adiamento'; texto: string; para: 'todos' | 'por_pagar' | 'presentes'; sms: boolean; fixar: boolean }) {
    const r = await this.manageable(userId, id);
    const ms = (await this.rooms.members(this.db, id)).filter((m) => m.user_id !== userId && !['recusado', 'saiu', 'pedido'].includes(m.status));
    const to = ms.filter((m) => (b.para === 'por_pagar' ? ['aceite', 'inscrito', 'convidado'].includes(m.status) : b.para === 'presentes' ? !!m.data?.checkin : true));
    const title = { aviso: 'Aviso', local: 'Mudança de local', pausa: 'Pausa técnica', adiamento: 'Adiamento' }[b.tipo];
    await this.database.tx(async (tx) => {
      for (const m of to) {
        await this.notify.send(tx, m.user_id, { kind: 'sala', title: `${title} · ${r.title}`, body: b.texto, link: `/desafio/sala?id=${id}`, urgent: true });
        if (b.sms) {
          const u = await one<{ phone: string }>(tx, sql`SELECT phone FROM users WHERE id = ${m.user_id}`);
          await this.outbox.enqueue(tx, 'sms', u!.phone, 'aviso_sala', { texto: `MUNTU RUN · ${r.title}: ${b.texto}` });
        }
      }
      await tx.execute(sql`INSERT INTO messages (id, conv, author_id, kind, body, data) VALUES (${uuidv7()}, ${`sala:${id}`}, ${userId}, 'sistema', ${`${title}: ${b.texto}`}, ${JSON.stringify({ aviso: b.tipo })}::jsonb)`);
      const patch: Record<string, unknown> = {};
      if (b.fixar) patch.aviso = { tipo: b.tipo, texto: b.texto, em: this.clock.now().toISOString() };
      await tx.execute(sql`UPDATE rooms SET data = data || ${JSON.stringify(patch)}::jsonb, status = CASE WHEN ${b.tipo === 'pausa'} AND status = 'a_decorrer' THEN 'pausada' ELSE status END, updated_at = now() WHERE id = ${id}`);
    });
    return { enviados: to.length };
  }

  /** OR9 · Adiar (uma só vez). Quem não puder sai com devolução total até ao prazo. */
  async postpone(userId: string, id: string, b: { comeca: string; motivo: string; sairAte?: string }) {
    const r = await this.manageable(userId, id);
    if (r.data.adiada) throw conflict('JA_ADIADO', 'Só podes adiar uma vez. Agora só cancelar.');
    if (['terminada', 'cancelada', 'a_decorrer'].includes(r.status)) throw conflict('SALA_FECHADA', 'Já não dá para adiar.');
    const to = new Date(b.comeca);
    if (to <= this.clock.now()) throw new DomainError('DATA_INVALIDA', 'A nova data tem de ser no futuro.');
    const exitBy = b.sairAte ?? new Date(to.getTime() - 13 * 3600_000).toISOString();
    await this.db.execute(sql`UPDATE rooms SET starts_at = ${to.toISOString()}, data = data || ${JSON.stringify({ adiada: { de: iso(r.starts_at), para: to.toISOString(), motivo: b.motivo, sairAte: exitBy } })}::jsonb, updated_at = now() WHERE id = ${id}`);
    await this.announce(userId, id, { tipo: 'adiamento', texto: `Passa para ${new Intl.DateTimeFormat('pt-PT', { timeZone: 'Africa/Luanda', weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(to)}. ${b.motivo}. Quem não puder sai com devolução total.`, para: 'todos', sms: true, fixar: true });
    return this.panel(userId, id);
  }

  /** OR10 · Cancelar e devolver tudo, sem taxa. Cancelar a menos de 2 h fica no histórico de quem organiza. */
  async cancel(userId: string, id: string, b: { motivo: string; prioridade?: boolean }) {
    const r = await this.manageable(userId, id);
    if (['terminada', 'cancelada'].includes(r.status)) throw conflict('SALA_FECHADA', 'Este desafio já fechou.');
    const late = !!r.starts_at && new Date(r.starts_at).getTime() - this.clock.now().getTime() < 2 * 3600_000;
    let devolvido = 0;
    await this.database.tx(async (tx) => {
      devolvido = await this.wallet.refund(tx, 'sala', id, `${r.title} foi cancelado`);
      await tx.execute(sql`UPDATE payments SET status = 'cancelado', reason = 'Desafio cancelado' WHERE purpose = 'sala' AND target_id = ${id} AND status = 'pendente'`);
      await tx.execute(sql`UPDATE rooms SET status = 'cancelada', data = data || ${JSON.stringify({ cancelamento: { motivo: b.motivo, em: this.clock.now().toISOString(), tardio: late, prioridade: !!b.prioridade } })}::jsonb, updated_at = now() WHERE id = ${id}`);
      for (const m of await this.rooms.members(tx, id))
        if (m.user_id !== userId && !['recusado', 'saiu'].includes(m.status)) await this.notify.send(tx, m.user_id, { kind: 'sala', title: `${r.title} foi cancelado`, body: `${b.motivo}. ${['pago', 'pronto'].includes(m.status) ? 'A entrada volta à tua carteira.' : ''}`.trim(), link: '/carteira', urgent: true });
    });
    return { estado: 'cancelada', devolvido, tardio: late };
  }

  /* ───────────────────── resultados e ocorrências ───────────────────── */

  /**
   * Cada atleta envia a actividade gravada para o desafio. O servidor mede o tempo à distância do
   * desafio, os pontos obrigatórios e os troços anulados; o que precisar de decisão vira ocorrência.
   */
  async submit(userId: string, id: string, activityId: string) {
    const r = (await this.rooms.room(this.db, id)) as RoomRow;
    const m = await this.member(this.db, id, userId);
    if (!m || !IN_GAME.includes(m.status)) throw forbidden('Não estás neste desafio.');
    if (r.data.publicado) throw conflict('RESULTADOS_PUBLICADOS', 'Os resultados já foram publicados.');
    const a = await one<{ id: string; user_id: string; moving_s: number; distance_m: number; valid_distance_m: number; track: Pt[] | null; flags: { fromM: number; toM: number; maxKmh: number }[]; started_at: string }>(this.db, sql`
      SELECT id, user_id, moving_s, distance_m, valid_distance_m, track, flags, started_at FROM ${run.activities} activities WHERE id = ${activityId}`);
    if (!a || a.user_id !== userId) throw notFound('Actividade');
    const target = n(r.data.distanciaM);
    const cumulative = a.track?.length ? analyseTrack(a.track, 'corrida').cumulative : [];
    let time: number | null = a.moving_s;
    let status: 'valido' | 'desistiu' = 'valido';
    if (target && r.data.ganha !== 'distancia') {
      const t = cumulative.length ? timeAtDistance(cumulative, target) : a.distance_m >= target ? a.moving_s : null;
      if (t == null) status = 'desistiu';
      time = t == null ? null : Math.round(t);
    }
    // Tempo acumulado a cada km (para os Momentos do resultado: ultrapassagens e sprint final).
    const checkpoints: number[] = [];
    if (cumulative.length) for (let k = 1000; k <= Math.min(target || a.distance_m, a.distance_m); k += 1000) {
      const t = timeAtDistance(cumulative, k);
      if (t == null) break;
      checkpoints.push(Math.round(t));
    }
    const incidents: { kind: string; km: number | null; detail: string; penalty: number }[] = [];
    for (const f of a.flags ?? []) incidents.push({ kind: 'ritmo', km: Math.round(f.fromM / 100) / 10, detail: `Troço a ${Math.round(f.maxKmh)} km/h: anulado automaticamente`, penalty: 0 });
    const points = (r.data.pontos as { lat: number; lng: number; nome?: string }[] | undefined) ?? [];
    const limit = n(r.data.pontoRaioM) || 25;
    if (points.length && a.track?.length) {
      points.forEach((p, i) => {
        const best = Math.min(...a.track!.map((q) => haversine(p.lat, p.lng, q[0], q[1])));
        if (best > limit) incidents.push({ kind: best > 50 ? 'ponto_falhado' : 'desvio', km: null, detail: `Ponto obrigatório ${i + 1}${p.nome ? ` (${p.nome})` : ''}: passou a ${Math.round(best)} m (limite ${limit} m)`, penalty: best > 50 ? 0 : 30 });
      });
    }
    await this.database.tx(async (tx) => {
      await tx.execute(sql`
        INSERT INTO room_results (room_id, user_id, activity_id, time_s, distance_m, team, status, data)
        VALUES (${id}, ${userId}, ${activityId}, ${time}, ${a.valid_distance_m}, ${m.team}, ${status}, ${JSON.stringify({ inicio: a.started_at, km: checkpoints })}::jsonb)
        ON CONFLICT (room_id, user_id) DO UPDATE SET activity_id = EXCLUDED.activity_id, time_s = EXCLUDED.time_s, distance_m = EXCLUDED.distance_m, status = EXCLUDED.status, penalty_s = 0, data = EXCLUDED.data`);
      await tx.execute(sql`DELETE FROM room_incidents WHERE room_id = ${id} AND user_id = ${userId}`);
      for (const x of incidents)
        await tx.execute(sql`INSERT INTO room_incidents (id, room_id, user_id, kind, km, detail, penalty_s) VALUES (${uuidv7()}, ${id}, ${userId}, ${x.kind}, ${x.km}, ${x.detail}, ${x.penalty})`);
    });
    return this.results(userId, id);
  }

  /** OR5 · Ocorrências e contestações por decidir. */
  async incidents(userId: string, id: string) {
    await this.manageable(userId, id);
    const inc = await rows<{ id: string; user_id: string; name: string; kind: string; km: string | null; detail: string; penalty_s: number; status: string }>(this.db, sql`
      SELECT i.id, i.user_id, u.name, i.kind, i.km, i.detail, i.penalty_s, i.status FROM room_incidents i JOIN users u ON u.id = i.user_id WHERE i.room_id = ${id} ORDER BY i.created_at`);
    const disp = await this.disputes(userId, id);
    const live = await one<{ a: number; t: number }>(this.db, sql`
      SELECT count(*) FILTER (WHERE m.status IN ('pago', 'pronto', 'inscrito', 'aceite') AND NOT EXISTS (SELECT 1 FROM ${run.results} x WHERE x.room_id = m.room_id AND x.user_id = m.user_id))::int AS a,
             (SELECT count(*)::int FROM ${run.results} x WHERE x.room_id = ${id}) AS t
      FROM ${run.participants} m WHERE m.room_id = ${id} AND m.role <> 'organizador'`);
    return {
      aCorrer: live?.a ?? 0,
      terminaram: live?.t ?? 0,
      ocorrencias: inc.map((i) => ({ id: i.id, atletaId: i.user_id, nome: i.name, tipo: i.kind, km: i.km == null ? null : Number(i.km), detalhe: i.detail, penalizacaoS: i.penalty_s, estado: i.status })),
      contestacoes: disp.filter((d) => d.estado === 'aberta' || d.estado === 'fiscal'),
    };
  }

  /** Manter (a penalização ou a anulação fica), repor (o troço volta a contar) ou retirar (sem penalização). */
  async decideIncident(userId: string, id: string, incidentId: string, decision: 'mantida' | 'reposta' | 'retirada') {
    await this.manageable(userId, id);
    const r = await this.db.execute(sql`UPDATE room_incidents SET status = ${decision} WHERE id = ${incidentId} AND room_id = ${id} RETURNING id`);
    if (!(Array.isArray(r) ? r.length : (r as { rows: unknown[] }).rows.length)) throw notFound('Ocorrência');
    await this.recomputePenalties(this.db, id);
    return this.incidents(userId, id);
  }

  private async recomputePenalties(ex: Exec, id: string) {
    await ex.execute(sql`
      UPDATE room_results x SET penalty_s =
        coalesce((SELECT sum(i.penalty_s) FROM room_incidents i WHERE i.room_id = x.room_id AND i.user_id = x.user_id AND i.status IN ('aberta', 'mantida')), 0)
        + coalesce((SELECT count(*) * 30 FROM disputes d WHERE d.room_id = x.room_id AND d.against_id = x.user_id AND d.status = 'penalizada'), 0)
      WHERE x.room_id = ${id}`);
    await ex.execute(sql`
      UPDATE room_results x SET status = 'desclassificado' WHERE x.room_id = ${id}
        AND (EXISTS (SELECT 1 FROM disputes d WHERE d.room_id = x.room_id AND d.against_id = x.user_id AND d.status = 'desclassificada')
          OR EXISTS (SELECT 1 FROM room_incidents i WHERE i.room_id = x.room_id AND i.user_id = x.user_id AND i.kind = 'ponto_falhado' AND i.status IN ('aberta', 'mantida')))`);
    await ex.execute(sql`
      UPDATE room_results x SET status = 'valido' WHERE x.room_id = ${id} AND x.status = 'desclassificado'
        AND NOT EXISTS (SELECT 1 FROM disputes d WHERE d.room_id = x.room_id AND d.against_id = x.user_id AND d.status = 'desclassificada')
        AND NOT EXISTS (SELECT 1 FROM room_incidents i WHERE i.room_id = x.room_id AND i.user_id = x.user_id AND i.kind = 'ponto_falhado' AND i.status IN ('aberta', 'mantida'))`);
  }

  /** Classificação pelas regras do jogo: menor tempo (com penalizações), mais distância, ou bater a marca. */
  private rank(r: RoomRow, list: ResultRow[]) {
    const ok = list.filter((x) => x.status === 'valido');
    const by = r.data.ganha === 'distancia' ? (a: ResultRow, b: ResultRow) => b.distance_m - a.distance_m : (a: ResultRow, b: ResultRow) => (a.time_s ?? 1e9) + a.penalty_s - ((b.time_s ?? 1e9) + b.penalty_s);
    if (r.data.formato === 'equipas') {
      const teams = new Map<string, ResultRow[]>();
      for (const x of ok) teams.set(x.team ?? '—', [...(teams.get(x.team ?? '—') ?? []), x]);
      const score = (xs: ResultRow[]) => (r.data.ganha === 'distancia' ? xs.reduce((s, x) => s + x.distance_m, 0) : xs.reduce((s, x) => s + (x.time_s ?? 0) + x.penalty_s, 0));
      const order = [...teams.entries()].sort((a, b) => (r.data.ganha === 'distancia' ? score(b[1]) - score(a[1]) : score(a[1]) - score(b[1])));
      return { ordered: ok.sort(by), teams: order.map(([t, xs]) => ({ equipa: t, total: score(xs), atletas: xs.map((x) => x.user_id) })) };
    }
    return { ordered: ok.sort(by), teams: null };
  }

  /** Quanto recebe cada um com a classificação actual (o mesmo cálculo no provisório e no publicado). */
  private prizesFor(r: RoomRow, ranked: ReturnType<ChallengesService['rank']>, pot: number) {
    const pcts = (r.data.premios as number[]) ?? [100];
    const p = purse(pot, pcts);
    const out = new Map<string, number>();
    if (r.data.ganha === 'marca' && n(r.data.marcaS)) {
      const winners = ranked.ordered.filter((x) => (x.time_s ?? 1e9) + x.penalty_s <= n(r.data.marcaS));
      for (const w of winners) out.set(w.user_id, Math.floor(p.aDistribuir / winners.length));
      return { ...p, porAtleta: out };
    }
    if (ranked.teams) {
      const first = ranked.teams[0];
      for (const id of first?.atletas ?? []) out.set(id, Math.floor(p.aDistribuir / first!.atletas.length));
      return { ...p, porAtleta: out };
    }
    ranked.ordered.slice(0, pcts.length).forEach((x, i) => out.set(x.user_id, p.lugares[i]!));
    return { ...p, porAtleta: out };
  }

  private async resultRows(ex: Exec, id: string) {
    return rows<ResultRow>(ex, sql`
      SELECT x.user_id, u.name, u.color, u.photo, x.time_s, x.distance_m, x.team, x.penalty_s, x.status, x.data
      FROM ${run.results} x JOIN users u ON u.id = x.user_id WHERE x.room_id = ${id}`);
  }

  /** OR7 / CP15 · Resultados (provisórios até quem organiza publicar). */
  /** CP15 · Momentos de quem vê: ultrapassagens a cada km e o último km (sprint final). */
  private moments(list: ResultRow[], userId: string) {
    const entries = list.filter((x) => x.status === 'valido' && Array.isArray(x.data?.km) && x.data.km.length >= 2).map((x) => ({ userId: x.user_id, name: x.name, checkpoints: x.data.km as number[] }));
    const out: { tipo: string; titulo: string; detalhe: string }[] = entries.length >= 2 ? raceMoments(entries, userId).map((m) => ({ tipo: m.tipo, titulo: m.titulo.replace(/^Passaste (.+)$/, `Ultrapassaste $1 no km ${m.km}`), detalhe: m.detalhe })) : [];
    const mine = entries.find((e) => e.userId === userId);
    if (mine && mine.checkpoints.length >= 3) {
      const c = mine.checkpoints;
      const last = c[c.length - 1]! - c[c.length - 2]!;
      const avg = c[c.length - 2]! / (c.length - 1);
      if (last < avg * 0.97) out.push({ tipo: 'sprint', titulo: 'Sprint final', detalhe: `Último km em ${mmss(last)}` });
    }
    return out.slice(0, 3);
  }

  async results(userId: string, id: string) {
    const r = (await this.rooms.room(this.db, id)) as RoomRow;
    if (!(await this.rooms.canView(this.db, userId, r as never))) throw forbidden();
    const list = await this.resultRows(this.db, id);
    const ranked = this.rank(r, [...list]);
    const held = await this.wallet.heldTotal(this.db, 'sala', id);
    const pot = r.data.publicado ? n(r.data.bolsaFinal) : held.total;
    const pz = this.prizesFor(r, ranked, pot);
    const open = await one<{ i: number; d: number }>(this.db, sql`
      SELECT (SELECT count(*)::int FROM room_incidents WHERE room_id = ${id} AND status = 'aberta') AS i,
             (SELECT count(*)::int FROM disputes WHERE room_id = ${id} AND status IN ('aberta', 'fiscal')) AS d`);
    const total = await one<{ c: number }>(this.db, sql`SELECT count(*)::int AS c FROM ${run.participants} room_members WHERE room_id = ${id} AND status IN ('pago', 'pronto', 'inscrito', 'aceite')`);
    const published = r.data.publicado as string | undefined;
    const others = list.filter((x) => x.status !== 'valido');
    return {
      titulo: r.title,
      estado: r.status,
      publicado: published ?? null,
      provisorio: !published,
      podePublicar: !published && (open?.i ?? 0) === 0,
      ocorrenciasAbertas: open?.i ?? 0,
      contestacoesAbertas: open?.d ?? 0,
      terminaram: list.length,
      inscritos: total?.c ?? 0,
      contestarAte: published ? new Date(new Date(published).getTime() + MONEY.releaseH * 3600_000).toISOString() : null,
      premiosSaem: published ? new Date(new Date(published).getTime() + MONEY.releaseH * 3600_000).toISOString() : null,
      momentos: this.moments(list, userId),
      bolsa: pz.bolsa,
      taxa: pz.taxa,
      aDistribuir: pz.aDistribuir,
      equipas: ranked.teams,
      classificacao: [...ranked.ordered, ...others].map((x, i) => ({
        lugar: x.status === 'valido' ? i + 1 : null,
        atletaId: x.user_id,
        nome: x.name,
        cor: x.color,
        foto: x.photo,
        tempoS: x.time_s,
        penalizacaoS: x.penalty_s,
        totalS: x.time_s == null ? null : x.time_s + x.penalty_s,
        distanciaM: x.distance_m,
        ritmoSKm: x.time_s && (n(r.data.distanciaM) || x.distance_m) ? Math.round((x.time_s + x.penalty_s) / ((n(r.data.distanciaM) || x.distance_m) / 1000)) : null,
        equipa: x.team,
        estado: x.status,
        premio: pz.porAtleta.get(x.user_id) ?? 0,
        eu: x.user_id === userId,
      })),
    };
  }

  /**
   * OR7 · Publicar: liberta a bolsa cativa e põe os prémios nas carteiras, cativos 24 h (prazo
   * das contestações). Sem ninguém válido, devolve tudo.
   */
  async publish(userId: string, id: string) {
    const r = await this.manageable(userId, id);
    if (r.data.publicado) throw conflict('RESULTADOS_PUBLICADOS', 'Os resultados já foram publicados.');
    const open = await one<{ c: number }>(this.db, sql`SELECT count(*)::int AS c FROM room_incidents WHERE room_id = ${id} AND status = 'aberta'`);
    if (open?.c) throw conflict('OCORRENCIAS_ABERTAS', `Resolve as ${open.c} ocorrências antes de publicar.`);
    const now = this.clock.now();
    await this.database.tx(async (tx) => {
      await this.recomputePenalties(tx, id);
      const ranked = this.rank(r, await this.resultRows(tx, id));
      if (!ranked.ordered.length) {
        await this.wallet.refund(tx, 'sala', id, `${r.title}: ninguém terminou`);
        await tx.execute(sql`UPDATE rooms SET status = 'terminada', data = data || ${JSON.stringify({ publicado: now.toISOString(), bolsaFinal: 0 })}::jsonb, updated_at = now() WHERE id = ${id}`);
        return;
      }
      const pot = await this.wallet.releaseHolds(tx, 'sala', id);
      await tx.execute(sql`UPDATE rooms SET status = 'terminada', data = data || ${JSON.stringify({ publicado: now.toISOString(), bolsaFinal: pot })}::jsonb, updated_at = now() WHERE id = ${id}`);
      await this.payPrizes(tx, { ...r, data: { ...r.data, publicado: now.toISOString(), bolsaFinal: pot } }, ranked, pot, new Date(now.getTime() + MONEY.releaseH * 3600_000));
      for (const m of await this.rooms.members(tx, id))
        if (IN_GAME.includes(m.status)) await this.notify.send(tx, m.user_id, { kind: 'sala', title: `Resultados: ${r.title}`, body: 'Tens 24 h para contestar.', link: `/desafio/resultado?id=${id}` });
    });
    return this.results(userId, id);
  }

  private async payPrizes(ex: Exec, r: RoomRow, ranked: ReturnType<ChallengesService['rank']>, pot: number, releaseAt: Date) {
    const pz = this.prizesFor(r, ranked, pot);
    const place = new Map(ranked.ordered.map((x, i) => [x.user_id, i + 1]));
    for (const [uid, value] of pz.porAtleta) {
      if (value <= 0) continue;
      await this.wallet.entry(ex, `u:${uid}`, value, 'cativo', 'premio', 'Prémio', `${r.title} · ${place.get(uid)}.º lugar`, { roomId: r.id, releaseAt });
      await this.notify.send(ex, uid, { kind: 'dinheiro', title: `Prémio de ${kzs(value)}`, body: `${r.title}. Fica disponível em 24 h.`, link: '/carteira' });
    }
  }

  /* ─────────────────────── contestações (CT4, OR6) ─────────────────────── */

  async dispute(userId: string, id: string, b: { motivo: 'captura' | 'gps' | 'batota' | 'outro'; texto: string; contra?: string; km?: number; anexarGps: boolean }) {
    const r = (await this.rooms.room(this.db, id)) as RoomRow;
    const m = await this.member(this.db, id, userId);
    if (!m || !IN_GAME.includes(m.status)) throw forbidden('Só quem participou contesta.');
    const published = r.data.publicado as string | undefined;
    if (published && this.clock.now().getTime() > new Date(published).getTime() + MONEY.releaseH * 3600_000) throw conflict('PRAZO_PASSOU', 'O prazo de 24 h para contestar já passou.');
    if (!['a_decorrer', 'terminada', 'pausada'].includes(r.status)) throw conflict('SEM_RESULTADO', 'Ainda não há resultado para contestar.');
    const did = uuidv7();
    await this.db.execute(sql`
      INSERT INTO disputes (id, room_id, user_id, against_id, reason, text, km, gps_attached) VALUES (${did}, ${id}, ${userId}, ${b.contra ?? null}, ${b.motivo}, ${b.texto}, ${b.km ?? null}, ${b.anexarGps})`);
    const who = await this.name(this.db, userId);
    await this.notify.send(this.db, r.owner_id, { kind: 'sala', actorId: userId, title: `${who} contesta o resultado`, body: b.texto.slice(0, 80), link: `/organizar/contestacao?id=${did}`, urgent: true });
    return { id: did, decideAte: new Date(this.clock.now().getTime() + 48 * 3600_000).toISOString(), premioCativo: true };
  }

  async disputes(userId: string, id: string) {
    const r = (await this.rooms.room(this.db, id)) as RoomRow;
    if (!(await this.rooms.canView(this.db, userId, r as never))) throw forbidden();
    const list = await rows<{ id: string; user_id: string; a: string; against_id: string | null; b: string | null; reason: string; text: string; km: string | null; status: string; decision_note: string | null; created_at: string }>(this.db, sql`
      SELECT d.id, d.user_id, u.name AS a, d.against_id, v.name AS b, d.reason, d.text, d.km, d.status, d.decision_note, d.created_at
      FROM disputes d JOIN users u ON u.id = d.user_id LEFT JOIN users v ON v.id = d.against_id WHERE d.room_id = ${id} ORDER BY d.created_at`);
    return list.map((d) => ({ id: d.id, de: { atletaId: d.user_id, nome: d.a }, contra: d.against_id ? { atletaId: d.against_id, nome: d.b } : null, motivo: d.reason, texto: d.text, km: d.km == null ? null : Number(d.km), estado: d.status, decisao: d.decision_note, em: iso(d.created_at) }));
  }

  /** OR6 · O que o GPS mostra sobre a contestação e o que o fiscal sugere. */
  async disputeDetail(userId: string, did: string) {
    const d = await one<{ room_id: string; against_id: string | null; reason: string; text: string; km: string | null; status: string; user_id: string }>(this.db, sql`SELECT * FROM disputes WHERE id = ${did}`);
    if (!d) throw notFound('Contestação');
    const r = await this.manageable(userId, d.room_id);
    const evidence: { titulo: string; valor: string; ok: boolean }[] = [];
    if (d.against_id) {
      const x = await one<{ track: Pt[] | null; moving_s: number; distance_m: number }>(this.db, sql`
        SELECT a.track, a.moving_s, a.distance_m FROM ${run.results} x JOIN ${run.activities} a ON a.id = x.activity_id WHERE x.room_id = ${d.room_id} AND x.user_id = ${d.against_id}`);
      const pts = (r.data.pontos as { lat: number; lng: number }[] | undefined) ?? [];
      const limit = n(r.data.pontoRaioM) || 25;
      if (x?.track?.length && pts.length) {
        const worst = pts.map((p, i) => ({ i, m: Math.min(...x.track!.map((q) => haversine(p.lat, p.lng, q[0], q[1]))) })).sort((a, b) => b.m - a.m)[0]!;
        evidence.push({ titulo: `Ponto obrigatório ${worst.i + 1}`, valor: `passou a ${Math.round(worst.m)} m · limite ${limit} m`, ok: worst.m <= limit });
      }
      if (x?.distance_m) evidence.push({ titulo: 'Ritmo médio', valor: `${mmss(x.moving_s / (x.distance_m / 1000))} /km`, ok: true });
    }
    const suggest = evidence.every((e) => e.ok) ? 'rejeitar' : 'penalizar';
    return { id: did, salaId: d.room_id, motivo: d.reason, texto: d.text, km: d.km == null ? null : Number(d.km), estado: d.status, provas: evidence, sugestao: suggest, contra: d.against_id ? { atletaId: d.against_id, nome: await this.name(this.db, d.against_id) } : null, de: { atletaId: d.user_id, nome: await this.name(this.db, d.user_id) } };
  }

  /**
   * Decidir: rejeitar (resultado mantém-se), penalizar (+30 s), desclassificar, ou pedir o fiscal MUNTU (48 h).
   * Se os resultados já foram publicados, os prémios ainda cativos são recalculados.
   */
  async decideDispute(userId: string, did: string, b: { decisao: 'rejeitar' | 'penalizar' | 'desclassificar' | 'fiscal'; motivo: string }) {
    const d = await one<{ room_id: string; user_id: string; against_id: string | null; status: string }>(this.db, sql`SELECT room_id, user_id, against_id, status FROM disputes WHERE id = ${did}`);
    if (!d) throw notFound('Contestação');
    const r = await this.manageable(userId, d.room_id);
    if (d.status !== 'aberta') throw conflict('JA_DECIDIDA', 'Esta contestação já foi decidida.');
    const status = { rejeitar: 'rejeitada', penalizar: 'penalizada', desclassificar: 'desclassificada', fiscal: 'fiscal' }[b.decisao];
    await this.database.tx(async (tx) => {
      await tx.execute(sql`UPDATE disputes SET status = ${status}, decision_note = ${b.motivo}, decided_by = ${userId}, decided_at = ${this.clock.now().toISOString()} WHERE id = ${did}`);
      await this.recomputePenalties(tx, d.room_id);
      if (r.data.publicado && (b.decisao === 'penalizar' || b.decisao === 'desclassificar')) {
        const prev = await one<{ release_at: string | null }>(tx, sql`SELECT release_at FROM wallet_entries WHERE room_id = ${d.room_id} AND kind = 'premio' ORDER BY created_at LIMIT 1`);
        await tx.execute(sql`UPDATE wallet_entries SET status = 'anulado' WHERE room_id = ${d.room_id} AND kind = 'premio' AND status = 'cativo'`);
        await this.payPrizes(tx, r, this.rank(r, await this.resultRows(tx, d.room_id)), n(r.data.bolsaFinal), prev?.release_at ? new Date(prev.release_at) : this.clock.now());
      }
      for (const u of [d.user_id, d.against_id].filter(Boolean) as string[])
        await this.notify.send(tx, u, { kind: 'sala', title: `Contestação: ${status}`, body: b.motivo, link: `/desafio/resultado?id=${d.room_id}` });
    });
    return this.disputeDetail(userId, did);
  }

  /* ─────────────────────── descobrir (LS1) ─────────────────────── */

  /** Desafios públicos abertos perto de ti, com lugar. */
  async open(userId: string, q: { lat?: number; lng?: number; km: number; jogo?: string; formato?: string }) {
    const list = await rows<RoomRow & { n: number; owner_name: string; owner_color: string; best10: number | null; mine: string | null }>(this.db, sql`
      SELECT r.*, u.name AS owner_name, u.color AS owner_color,
        (SELECT count(*)::int FROM ${run.participants} m WHERE m.room_id = r.id AND m.status IN ('aceite', 'inscrito', 'pago', 'pronto')) AS n,
        (SELECT min(seconds)::int FROM ${run.records} x WHERE x.user_id = r.owner_id AND x.metric = '10k') AS best10,
        (SELECT status FROM ${run.participants} m WHERE m.room_id = r.id AND m.user_id = ${userId}) AS mine
      FROM ${run.rooms} r JOIN users u ON u.id = r.owner_id
      WHERE r.visibility = 'publica' AND r.status = 'aberta' AND r.kind IN ('desafio', 'foge', 'despique-vivo', 'corrida-grupo')
        AND (r.starts_at IS NULL OR r.starts_at > ${this.clock.now().toISOString()})
      ORDER BY coalesce(r.starts_at, r.created_at) LIMIT 200`);
    const out = [];
    for (const r of list) {
      const jogo = String(r.data.jogo ?? (r.kind === 'foge' ? 'foge' : r.kind === 'despique-vivo' ? 'revezamento' : 'corrida'));
      if (q.jogo && q.jogo !== jogo && !(q.jogo === 'despique' && ['corrida', 'percurso'].includes(jogo))) continue;
      if (q.formato && r.data.formato !== q.formato) continue;
      const loc = r.data.local as { lat?: number; lng?: number; nome?: string } | undefined;
      const km = q.lat != null && q.lng != null && loc?.lat != null && loc?.lng != null ? haversine(q.lat, q.lng, loc.lat, loc.lng) / 1000 : null;
      if (km != null && km > q.km && r.data.onde !== 'distancia') continue;
      const places = n(r.data.vagas);
      out.push({
        id: r.id,
        tipo: r.kind,
        jogo,
        titulo: r.title,
        formato: r.data.formato ?? null,
        onde: r.data.onde ?? 'presencial',
        local: loc?.nome ?? null,
        ponto:meetingPoint(r.data),
        distanciaM: r.data.distanciaM ?? null,
        comeca: iso(r.starts_at),
        entradaKz: n(r.data.entradaKz),
        premioKz: purse(n(r.data.entradaKz) * (places || 2), (r.data.premios as number[]) ?? [100]).lugares[0] ?? 0,
        inscritos: r.n,
        vagas: places || null,
        aprovacao: !!r.data.aprovacao,
        aKm: km == null ? null : Math.round(km * 10) / 10,
        organizador: { atletaId: r.owner_id, nome: r.owner_name, cor: r.owner_color, melhor10k: r.best10 },
        eu: r.mine,
      });
    }
    return out.sort((a, b) => (a.aKm ?? 999) - (b.aKm ?? 999)).slice(0, 60);
  }
}
