import { createCipheriv, createHash, createHmac, randomBytes, randomInt } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { run } from '../db/running.js';
import { Clock, luandaDate } from '../common/clock.js';
import { DomainError, forbidden, notFound } from '../common/errors.js';
import { uuidv7 } from '../common/ids.js';
import { ENV, type Env } from '../config/env.js';
import { NotifyService } from '../core/notify.service.js';
import { OutboxService } from '../core/outbox.service.js';
import { SMS, type OmbalaSms } from '../core/sms.js';
import { DATABASE, one, rows, type Database, type Exec } from '../db/database.js';
import { maskIban, maskPhone, PAYMENTS, validSignature, type PaymentProvider } from './provider.js';

/** Regras do dinheiro (TM1, CP5, GR4, CT2, CT5). */
export const MONEY = {
  /** Taxa do MUNTU sobre as bolsas dos desafios. */
  feePot: 0.1,
  /** Taxa sobre as cobranças dos grupos, paga pelo grupo. */
  feeGroup: 0.015,
  /** Taxa do levantamento para o IBAN (o Express é grátis). */
  feeIban: 0.005,
  /** Limite por mês sem BI validado (carregar e levantar). */
  monthlyNoId: 200_000,
  expressMin: 5,
  referenceMin: 30,
  maxExpressRefusedPerDay: 3,
  /** Os prémios ficam cativos 24 h depois do resultado (prazo das contestações). */
  releaseH: 24,
} as const;

export type Owner = `u:${string}` | `g:${string}`;
export type Method = 'carteira' | 'express' | 'referencia' | 'caixa';
export type Purpose = 'sala' | 'cobranca' | 'carregamento';
type PaymentRow = {
  id: string;
  payer_id: string;
  purpose: Purpose;
  target_id: string | null;
  beneficiaries: string[];
  label: string;
  amount: string | number;
  method: Method;
  phone: string | null;
  entity: string | null;
  reference: string | null;
  status: 'pendente' | 'confirmado' | 'recusado' | 'expirado' | 'cancelado';
  reason: string | null;
  data: Record<string, any>;
  expires_at: Date | string;
  confirmed_at: Date | string | null;
  receipt: string | null;
  created_at: Date | string;
};

/** O que cada finalidade diz sobre um pagamento: quanto, para quê e quem fica pago. */
export type Quote = { amount: number; label: string; beneficiaries: string[]; data?: Record<string, unknown>; caixa?: string };
export type PurposeHandler = {
  quote: (userId: string, targetId: string | null, body: Record<string, any>) => Promise<Quote>;
  confirmed: (ex: Exec, p: { id: string; payerId: string; targetId: string | null; beneficiaries: string[]; amount: number; method: Method; data: Record<string, any>; label: string }) => Promise<void>;
};

const iso = (d: Date | string | null) => (d ? new Date(d).toISOString() : null);
const n = (v: string | number | null | undefined) => Number(v ?? 0);
const affected = (r: unknown) => (Array.isArray(r) ? r.length : ((r as { rows?: unknown[] }).rows?.length ?? 0));

/**
 * Carteira e caixa dos grupos (CT1–CT5, MP1, MP2, PG2–PG4).
 *
 * O dinheiro de quem entra num desafio ou numa compra em grupo fica cativo (holds) até ao
 * resultado ou à entrega; se o MUNTU anular, volta inteiro a quem pagou. Os prémios entram na
 * carteira cativos e ficam disponíveis 24 h depois, se ninguém tiver contestado.
 */
@Injectable()
export class WalletService {
  private readonly handlers = new Map<string, PurposeHandler>();

  constructor(
    @Inject(DATABASE) private readonly database: Database,
    @Inject(ENV) private readonly env: Env,
    @Inject(PAYMENTS) private readonly provider: PaymentProvider,
    @Inject(SMS) private readonly sms: OmbalaSms | null,
    private readonly clock: Clock,
    private readonly notify: NotifyService,
    private readonly outbox: OutboxService,
  ) {
    this.handlers.set('carregamento', {
      quote: async (userId, _t, b) => {
        const amount = Math.round(Number(b.valor));
        if (!Number.isFinite(amount) || amount < 500 || amount > 1_000_000) throw new DomainError('VALOR_INVALIDO', 'Carrega entre 500 e 1 000 000 Kz.');
        await this.checkMonthly(this.db, userId, amount, 'carregar');
        return { amount, label: 'Carregar carteira', beneficiaries: [userId] };
      },
      confirmed: async (ex, p) => {
        await this.entry(ex, `u:${p.payerId}`, p.amount, 'disponivel', 'carregamento', 'Carregamento', p.method === 'express' ? 'Express' : 'Referência', { paymentId: p.id });
      },
    });
  }

  private get db() {
    return this.database.db;
  }

  /** Cada módulo (salas, cobranças) diz o que acontece quando o pagamento é confirmado. */
  register(purpose: Purpose, h: PurposeHandler) {
    this.handlers.set(purpose, h);
  }

  /* ───────────────────────── livro ───────────────────────── */

  /** Referência de movimento: MT-ddmm-xxxxx. */
  private ref(d = this.clock.now()) {
    const day = luandaDate(d);
    return `MT-${day.slice(8, 10)}${day.slice(5, 7)}-${String(randomInt(10_000, 100_000))}`;
  }

  async entry(ex: Exec, owner: Owner, amount: number, status: 'disponivel' | 'cativo', kind: string, title: string, sub: string, o: { paymentId?: string; roomId?: string; releaseAt?: Date } = {}) {
    const id = uuidv7(this.clock.now().getTime());
    const ref = this.ref();
    await ex.execute(sql`
      INSERT INTO wallet_entries (id, owner, amount, status, kind, title, sub, ref, payment_id, room_id, release_at, created_at)
      VALUES (${id}, ${owner}, ${Math.round(amount)}, ${status}, ${kind}, ${title}, ${sub}, ${ref}, ${o.paymentId ?? null}, ${o.roomId ?? null}, ${o.releaseAt?.toISOString() ?? null}, ${this.clock.now().toISOString()})`);
    return { id, ref };
  }

  /** Prémios cuja contestação já passou passam a disponíveis (sem contestação aberta na sala). */
  private async release(ex: Exec, owner: Owner) {
    await ex.execute(sql`
      UPDATE wallet_entries e SET status = 'disponivel'
      WHERE e.owner = ${owner} AND e.status = 'cativo' AND e.release_at IS NOT NULL AND e.release_at <= ${this.clock.now().toISOString()}
        AND (e.room_id IS NULL OR NOT EXISTS (SELECT 1 FROM disputes d WHERE d.room_id = e.room_id AND d.status IN ('aberta', 'fiscal')))`);
  }

  async balance(ex: Exec, owner: Owner) {
    await this.release(ex, owner);
    const b = await one<{ a: string; c: string; h: string }>(ex, sql`
      SELECT coalesce(sum(amount) FILTER (WHERE status = 'disponivel'), 0) AS a,
             coalesce(sum(amount) FILTER (WHERE status = 'cativo'), 0) AS c,
             (SELECT coalesce(sum(amount), 0) FROM holds WHERE payer_owner = ${owner} AND status = 'cativo') AS h
      FROM wallet_entries WHERE owner = ${owner}`);
    return { disponivel: n(b?.a), cativo: n(b?.c) + n(b?.h) };
  }

  /** Tira da carteira (ou da caixa) com o saldo trancado: nunca fica negativo. */
  async debit(ex: Exec, owner: Owner, amount: number, kind: string, title: string, sub: string, o: { paymentId?: string; roomId?: string } = {}) {
    await ex.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${owner}))`);
    const { disponivel } = await this.balance(ex, owner);
    if (disponivel < amount) throw new DomainError('SALDO_INSUFICIENTE', `${owner.startsWith('g:') ? 'A caixa do grupo' : 'A carteira'} tem ${kzs(disponivel)}. Faltam ${kzs(amount - disponivel)}.`, 409, { disponivel });
    return this.entry(ex, owner, -amount, 'disponivel', kind, title, sub, o);
  }

  /** Dinheiro cativo de uma sala ou cobrança. */
  async hold(ex: Exec, h: { paymentId: string | null; payerOwner: Owner; beneficiaryId: string | null; scope: 'sala' | 'cobranca'; scopeId: string; amount: number; data?: Record<string, unknown> }) {
    await ex.execute(sql`
      INSERT INTO holds (id, payment_id, payer_owner, beneficiary_id, scope, scope_id, amount, data, created_at)
      VALUES (${uuidv7()}, ${h.paymentId}, ${h.payerOwner}, ${h.beneficiaryId}, ${h.scope}, ${h.scopeId}, ${Math.round(h.amount)}, ${JSON.stringify(h.data ?? {})}::jsonb, ${this.clock.now().toISOString()})`);
  }

  async heldTotal(ex: Exec, scope: 'sala' | 'cobranca', scopeId: string) {
    const r = await one<{ t: string; c: number }>(ex, sql`SELECT coalesce(sum(amount), 0) AS t, count(*)::int AS c FROM holds WHERE scope = ${scope} AND scope_id = ${scopeId} AND status = 'cativo'`);
    return { total: n(r?.t), pagamentos: r?.c ?? 0 };
  }

  /**
   * Devolve o cativo a quem pagou (sem taxa). `share` < 1 devolve só uma parte e o resto fica na bolsa.
   * Só as entradas de `beneficiaryId`, se for dado.
   */
  async refund(ex: Exec, scope: 'sala' | 'cobranca', scopeId: string, title: string, o: { beneficiaryId?: string; share?: number } = {}) {
    const list = await rows<{ id: string; payer_owner: Owner; amount: string; beneficiary_id: string | null }>(ex, sql`
      SELECT id, payer_owner, amount, beneficiary_id FROM holds
      WHERE scope = ${scope} AND scope_id = ${scopeId} AND status = 'cativo' AND (${o.beneficiaryId ?? null}::uuid IS NULL OR beneficiary_id = ${o.beneficiaryId ?? null})
      FOR UPDATE`);
    let total = 0;
    const share = o.share ?? 1;
    for (const h of list) {
      const back = Math.round(n(h.amount) * share);
      if (back > 0) await this.entry(ex, h.payer_owner, back, 'disponivel', 'devolucao', 'Devolução', title, { roomId: scope === 'sala' ? scopeId : undefined });
      if (share >= 1) await ex.execute(sql`UPDATE holds SET status = 'devolvido', settled_at = ${this.clock.now().toISOString()} WHERE id = ${h.id}`);
      else await ex.execute(sql`UPDATE holds SET amount = amount - ${back}, data = data || ${JSON.stringify({ devolvido: back })}::jsonb WHERE id = ${h.id}`);
      total += back;
      if (h.payer_owner.startsWith('u:') && back > 0) await this.notify.send(ex, h.payer_owner.slice(2), { kind: 'dinheiro', title: `Devolvemos ${kzs(back)}`, body: title, link: '/carteira' });
    }
    return total;
  }

  /** Liberta o cativo de uma sala ou cobrança (para pagar prémios ou entrar na caixa). */
  async releaseHolds(ex: Exec, scope: 'sala' | 'cobranca', scopeId: string) {
    const r = await rows<{ amount: string }>(ex, sql`UPDATE holds SET status = 'libertado', settled_at = ${this.clock.now().toISOString()} WHERE scope = ${scope} AND scope_id = ${scopeId} AND status = 'cativo' RETURNING amount`);
    return r.reduce((s, x) => s + n(x.amount), 0);
  }

  /* ─────────────────────── pagamentos ─────────────────────── */

  private async userPhone(ex: Exec, userId: string) {
    const m = await one<{ value: string }>(ex, sql`SELECT value FROM payment_methods WHERE user_id = ${userId} AND kind = 'express' AND verified ORDER BY main DESC, created_at LIMIT 1`);
    if (m) return m.value;
    const u = await one<{ phone: string }>(ex, sql`SELECT phone FROM users WHERE id = ${userId}`);
    return u!.phone;
  }

  /** Quanto custa e com que métodos (para a folha "Como pagas?"). */
  async quote(userId: string, b: { para: Purpose; alvo?: string; [k: string]: unknown }) {
    const h = this.handlers.get(b.para);
    if (!h) throw new DomainError('PEDIDO_INVALIDO', 'Pagamento desconhecido.');
    const q = await h.quote(userId, b.alvo ?? null, b);
    const mine = await this.balance(this.db, `u:${userId}`);
    const caixa = q.caixa ? await this.balance(this.db, `g:${q.caixa}`) : null;
    const phone = await this.userPhone(this.db, userId);
    return {
      montante: q.amount,
      descricao: q.label,
      carteira: mine.disponivel,
      caixa: caixa ? { grupoId: q.caixa, disponivel: caixa.disponivel } : null,
      express: { telefone: maskPhone(phone), disponivel: this.provider.mode !== 'desligado' },
      referencia: { disponivel: this.provider.mode !== 'desligado' },
      metodos: [...(b.para === 'carregamento' ? [] : ['carteira']), ...(q.caixa ? ['caixa'] : []), ...(this.provider.mode !== 'desligado' ? ['express', 'referencia'] : [])],
    };
  }

  async pay(userId: string, b: { para: Purpose; alvo?: string; metodo: Method; telefone?: string; [k: string]: unknown }) {
    const h = this.handlers.get(b.para);
    if (!h) throw new DomainError('PEDIDO_INVALIDO', 'Pagamento desconhecido.');
    if (b.para === 'carregamento' && (b.metodo === 'carteira' || b.metodo === 'caixa')) throw new DomainError('PEDIDO_INVALIDO', 'Carrega com o Express ou por referência.');
    const q = await h.quote(userId, b.alvo ?? null, b);
    if (b.metodo === 'caixa' && !q.caixa) throw forbidden('Só quem gere a caixa do grupo paga com ela.');
    const now = this.clock.now();
    const id = uuidv7(now.getTime());
    const today = luandaDate(now);
    if (b.metodo === 'express') {
      const refused = await one<{ c: number }>(this.db, sql`SELECT count(*)::int AS c FROM payments WHERE payer_id = ${userId} AND method = 'express' AND status = 'recusado' AND created_at >= ${today}::date`);
      if ((refused?.c ?? 0) >= MONEY.maxExpressRefusedPerDay) throw new DomainError('TENTATIVAS_ESGOTADAS', 'O Express recusou 3 vezes hoje. Paga com a carteira ou por referência.', 429);
    }
    const phone = b.metodo === 'express' ? (b.telefone ? String(b.telefone).replace(/\D/g, '').replace(/^244/, '') : await this.userPhone(this.db, userId)) : null;
    if (phone && !/^9\d{8}$/.test(phone)) throw new DomainError('PEDIDO_INVALIDO', 'O número Express tem 9 dígitos e começa por 9.');
    const minutes = b.metodo === 'express' ? MONEY.expressMin : b.metodo === 'referencia' ? MONEY.referenceMin : 0;
    const expires = new Date(now.getTime() + minutes * 60_000);
    let entity: string | null = null;
    let reference: string | null = null;
    if (b.metodo === 'referencia') ({ entity, reference } = await this.provider.reference({ id, amount: q.amount, label: q.label, expiresAt: expires }));
    if (b.metodo === 'express') await this.provider.express({ id, phone: phone!, amount: q.amount, label: q.label });
    await this.database.tx(async (tx) => {
      await tx.execute(sql`
        INSERT INTO payments (id, payer_id, purpose, target_id, beneficiaries, label, amount, method, phone, entity, reference, data, expires_at, created_at)
        VALUES (${id}, ${userId}, ${b.para}, ${b.alvo ?? null}, ${`{${q.beneficiaries.join(',')}}`}::uuid[], ${q.label}, ${q.amount}, ${b.metodo}, ${phone}, ${entity}, ${reference},
                ${JSON.stringify({ ...(q.data ?? {}), ...(q.caixa ? { grupoId: q.caixa } : {}) })}::jsonb, ${expires.toISOString()}, ${now.toISOString()})`);
      if (b.metodo === 'carteira' || b.metodo === 'caixa') {
        const owner: Owner = b.metodo === 'caixa' ? `g:${q.caixa}` : `u:${userId}`;
        await this.debit(tx, owner, q.amount, 'pagamento', q.label, b.metodo === 'caixa' ? 'Caixa do grupo' : 'Carteira', { paymentId: id, roomId: b.para === 'sala' ? (b.alvo ?? undefined) : undefined });
        await this.confirm(tx, id);
      }
    });
    // Sem perguntar ao provedor: o Express só aprova depois de a pessoa aprovar na app do banco.
    return this.view((await one<PaymentRow>(this.db, sql`SELECT * FROM payments WHERE id = ${id}`))!);
  }

  /** Marca confirmado e corre o que a finalidade pede (marcar pago, cativo, caixa…). Idempotente. */
  private async confirm(ex: Exec, id: string) {
    const now = this.clock.now();
    const r = await ex.execute(sql`
      UPDATE payments SET status = 'confirmado', confirmed_at = ${now.toISOString()}, receipt = 'FR ' || ${String(now.getUTCFullYear())} || '/' || nextval('receipt_seq')
      WHERE id = ${id} AND status = 'pendente' RETURNING id`);
    if (!affected(r)) return;
    const p = (await one<PaymentRow>(ex, sql`SELECT * FROM payments WHERE id = ${id}`))!;
    // Express e referência entram pela carteira do pagador e saem logo para o destino (o extracto mostra o caminho).
    if (p.purpose !== 'carregamento' && (p.method === 'express' || p.method === 'referencia')) {
      await this.entry(ex, `u:${p.payer_id}`, n(p.amount), 'disponivel', 'entrada', p.method === 'express' ? 'Express' : 'Referência', p.label, { paymentId: p.id });
      await this.entry(ex, `u:${p.payer_id}`, -n(p.amount), 'disponivel', 'pagamento', p.label, p.method === 'express' ? 'Express' : 'Referência', { paymentId: p.id, roomId: p.purpose === 'sala' ? (p.target_id ?? undefined) : undefined });
    }
    await this.handlers.get(p.purpose)!.confirmed(ex, { id: p.id, payerId: p.payer_id, targetId: p.target_id, beneficiaries: p.beneficiaries ?? [], amount: n(p.amount), method: p.method, data: p.data ?? {}, label: p.label });
    if (p.method !== 'carteira' && p.method !== 'caixa') await this.notify.send(ex, p.payer_id, { kind: 'dinheiro', title: `Pago · ${kzs(n(p.amount))}`, body: p.label, link: `/pagamento?id=${p.id}` });
  }

  private async refuse(ex: Exec, id: string, reason: string) {
    await ex.execute(sql`UPDATE payments SET status = 'recusado', reason = ${reason} WHERE id = ${id} AND status = 'pendente'`);
  }

  /** Lê o pagamento; se estiver pendente, pergunta ao provedor ("Já aprovei", "Já paguei"). */
  async payment(userId: string, id: string) {
    let p = await one<PaymentRow>(this.db, sql`SELECT * FROM payments WHERE id = ${id}`);
    if (!p || p.payer_id !== userId) throw notFound('Pagamento');
    if (p.status === 'pendente' && (p.method === 'express' || p.method === 'referencia')) {
      const now = this.clock.now();
      if (new Date(p.expires_at) <= now) await this.db.execute(sql`UPDATE payments SET status = 'expirado', reason = ${p.method === 'express' ? 'O pedido ao Express expirou sem aprovação.' : 'A referência expirou.'} WHERE id = ${id} AND status = 'pendente'`);
      else {
        const s = await this.provider.status({ id, method: p.method, phone: p.phone, createdAt: new Date(p.created_at), now });
        if (s.estado === 'confirmado') await this.database.tx((tx) => this.confirm(tx, id));
        if (s.estado === 'recusado') await this.refuse(this.db, id, s.motivo);
      }
      p = (await one<PaymentRow>(this.db, sql`SELECT * FROM payments WHERE id = ${id}`))!;
    }
    return this.view(p);
  }

  private async view(p: PaymentRow) {
    const today = luandaDate(this.clock.now());
    const tries = await one<{ c: number }>(this.db, sql`SELECT count(*)::int AS c FROM payments WHERE payer_id = ${p.payer_id} AND method = 'express' AND status = 'recusado' AND created_at >= ${today}::date`);
    const mov = await one<{ ref: string }>(this.db, sql`SELECT ref FROM wallet_entries WHERE payment_id = ${p.id} ORDER BY created_at DESC LIMIT 1`);
    return {
      id: p.id,
      estado: p.status,
      para: p.purpose,
      alvo: p.target_id,
      descricao: p.label,
      montante: n(p.amount),
      metodo: p.method,
      telefone: p.phone ? maskPhone(p.phone) : null,
      entidade: p.entity,
      referencia: p.reference,
      expira: iso(p.expires_at),
      motivo: p.reason,
      confirmadoEm: iso(p.confirmed_at),
      recibo: p.receipt,
      movimento: mov?.ref ?? null,
      tentativasHoje: tries?.c ?? 0,
      maxTentativas: MONEY.maxExpressRefusedPerDay,
      beneficiarios: p.beneficiaries ?? [],
    };
  }

  async cancelPayment(userId: string, id: string) {
    const r = await this.db.execute(sql`UPDATE payments SET status = 'cancelado' WHERE id = ${id} AND payer_id = ${userId} AND status = 'pendente' RETURNING id`);
    if (!affected(r)) throw new DomainError('PEDIDO_INVALIDO', 'Este pagamento já não está pendente.', 409);
    return this.payment(userId, id);
  }

  /** Confirmação assinada do gateway: { id, estado: 'confirmado' | 'recusado', motivo? }. */
  async gatewayNotice(raw: string, signature: string | undefined) {
    if (!validSignature(this.env.PAGAMENTOS_SEGREDO, raw, signature)) throw forbidden('Assinatura inválida.');
    const b = JSON.parse(raw) as { id: string; estado: string; motivo?: string };
    if (b.estado === 'confirmado') await this.database.tx((tx) => this.confirm(tx, b.id));
    else if (b.estado === 'recusado') await this.refuse(this.db, b.id, b.motivo ?? 'O banco recusou o pagamento.');
    return { ok: true };
  }

  /* ──────────────────────── carteira ──────────────────────── */

  /** CT1 · Disponível, cativo (o que pagaste e ainda não fechou, e prémios por libertar) e movimentos. */
  async wallet(userId: string, filtro: 'tudo' | 'entradas' | 'saidas' = 'tudo') {
    const owner: Owner = `u:${userId}`;
    const bal = await this.balance(this.db, owner);
    const held = await rows<{ id: string; amount: string; scope: string; scope_id: string; title: string | null; starts_at: string | null; kind: string | null; data: Record<string, any> }>(this.db, sql`
      SELECT h.id, h.amount, h.scope, h.scope_id, r.title, r.starts_at, r.kind, r.data
      FROM holds h LEFT JOIN ${run.rooms} r ON r.id = h.scope_id
      WHERE h.payer_owner = ${owner} AND h.status = 'cativo' ORDER BY h.created_at DESC`);
    const prizes = await rows<{ id: string; amount: string; title: string; sub: string; release_at: string | null }>(this.db, sql`
      SELECT id, amount, title, sub, release_at FROM wallet_entries WHERE owner = ${owner} AND status = 'cativo' ORDER BY created_at DESC`);
    const moves = await rows<{ id: string; amount: string; kind: string; title: string; sub: string; ref: string; created_at: string }>(this.db, sql`
      SELECT id, amount, kind, title, sub, ref, created_at FROM wallet_entries
      WHERE owner = ${owner} AND status <> 'anulado'
        AND (${filtro} = 'tudo' OR (${filtro} = 'entradas' AND amount > 0) OR (${filtro} = 'saidas' AND amount < 0))
        AND kind <> 'entrada'
      ORDER BY seq DESC LIMIT 60`);
    return {
      disponivel: bal.disponivel,
      cativo: bal.cativo,
      cativos: [
        ...prizes.map((p) => ({ id: p.id, tipo: 'premio', titulo: p.title, sub: p.sub, montante: n(p.amount), livreEm: iso(p.release_at) })),
        ...held.map((h) => ({ id: h.id, tipo: h.scope, titulo: h.title ?? 'Pagamento', sub: h.kind === 'cobranca' ? (h.data?.tipo === 'compra' ? 'Até à entrega' : 'Até fechar') : 'Até ao resultado', montante: n(h.amount), livreEm: (h.data?.entrega as string) ?? iso(h.starts_at) })),
      ],
      movimentos: moves.map((m) => ({ id: m.id, tipo: m.kind, titulo: m.title, sub: m.sub, montante: n(m.amount), ref: m.ref, em: iso(m.created_at) })),
      limiteSemBi: MONEY.monthlyNoId,
      biValidado: await this.verified(this.db, userId),
    };
  }

  /** CT3 · Recibo de um movimento. */
  async movement(userId: string, id: string) {
    const owner: Owner = `u:${userId}`;
    const m = await one<{ id: string; seq: string; amount: string; kind: string; title: string; sub: string; ref: string; created_at: string; payment_id: string | null; status: string }>(this.db, sql`
      SELECT * FROM wallet_entries WHERE id = ${id} AND owner = ${owner}`);
    if (!m) throw notFound('Movimento');
    const after = await one<{ s: string }>(this.db, sql`
      SELECT coalesce(sum(amount), 0) AS s FROM wallet_entries WHERE owner = ${owner} AND status = 'disponivel' AND seq <= ${m.seq}`);
    const p = m.payment_id ? await one<PaymentRow>(this.db, sql`SELECT * FROM payments WHERE id = ${m.payment_id}`) : null;
    const w = m.kind === 'levantamento' ? await one<{ destination: string; target: string; fee: string; status: string }>(this.db, sql`SELECT destination, target, fee, status FROM withdrawals WHERE entry_id = ${m.id}`) : null;
    return {
      id: m.id,
      tipo: m.kind,
      titulo: m.title,
      sub: m.sub,
      montante: n(m.amount),
      ref: m.ref,
      em: iso(m.created_at),
      estado: w ? ({ concluido: 'Concluído', em_curso: 'Em curso', falhou: 'Falhou' } as Record<string, string>)[w.status] ?? w.status : m.status === 'cativo' ? 'Cativo' : 'Concluído',
      destino: w ? (w.destination === 'express' ? `Multicaixa Express · ${maskPhone(w.target)}` : `IBAN ${maskIban(w.target)}`) : p?.phone ? `Multicaixa Express · ${maskPhone(p.phone)}` : null,
      taxa: w ? n(w.fee) : 0,
      saldoDepois: n(after?.s),
      recibo: p?.receipt ?? null,
      reclamarAte: new Date(new Date(m.created_at).getTime() + 30 * 86_400_000).toISOString(),
    };
  }

  /* ──────────────────── limites e BI ──────────────────── */

  async verified(ex: Exec, userId: string) {
    return !!(await one(ex, sql`SELECT 1 FROM id_verifications WHERE user_id = ${userId} AND status = 'validado'`));
  }

  private async checkMonthly(ex: Exec, userId: string, amount: number, what: 'carregar' | 'levantar') {
    if (await this.verified(ex, userId)) return;
    const month = luandaDate(this.clock.now()).slice(0, 7) + '-01';
    const used =
      what === 'carregar'
        ? await one<{ s: string }>(ex, sql`SELECT coalesce(sum(amount), 0) AS s FROM payments WHERE payer_id = ${userId} AND purpose = 'carregamento' AND status IN ('confirmado', 'pendente') AND created_at >= ${month}::date`)
        : await one<{ s: string }>(ex, sql`SELECT coalesce(sum(amount), 0) AS s FROM withdrawals WHERE user_id = ${userId} AND status IN ('em_curso', 'concluido') AND created_at >= ${month}::date`);
    if (n(used?.s) + amount > MONEY.monthlyNoId) throw new DomainError('LIMITE_SEM_BI', `Sem BI validado podes ${what} até ${kzs(MONEY.monthlyNoId)} por mês. Já usaste ${kzs(n(used?.s))}.`, 409, { usado: n(used?.s) });
  }

  private biKey() {
    return this.env.BI_CHAVE ? Buffer.from(this.env.BI_CHAVE, 'hex') : createHash('sha256').update(`bi:${this.env.JWT_SECRET}`).digest();
  }

  /** VB1 · O documento vai cifrado (AES-256-GCM); só ficam à vista o nome, os 5 últimos e a validade. */
  async submitId(userId: string, b: { nome: string; numero: string; validade: string; frente: string; verso: string; selfie: string }) {
    const iv = randomBytes(12);
    const c = createCipheriv('aes-256-gcm', this.biKey(), iv);
    const body = Buffer.concat([c.update(JSON.stringify(b), 'utf8'), c.final()]);
    const sealed = `${iv.toString('base64')}.${c.getAuthTag().toString('base64')}.${body.toString('base64')}`;
    // Em desenvolvimento valida logo; em produção fica pendente até a equipa MUNTU confirmar.
    const status = this.env.NODE_ENV === 'production' ? 'pendente' : 'validado';
    const now = this.clock.now().toISOString();
    await this.db.execute(sql`
      INSERT INTO id_verifications (user_id, status, name, number_last, valid_until, sealed, created_at, validated_at)
      VALUES (${userId}, ${status}, ${b.nome}, ${b.numero.slice(-5)}, ${b.validade}::date, ${sealed}, ${now}, ${status === 'validado' ? now : null})
      ON CONFLICT (user_id) DO UPDATE SET status = EXCLUDED.status, name = EXCLUDED.name, number_last = EXCLUDED.number_last, valid_until = EXCLUDED.valid_until, sealed = EXCLUDED.sealed, created_at = EXCLUDED.created_at, validated_at = EXCLUDED.validated_at`);
    return this.idStatus(userId);
  }

  async idStatus(userId: string) {
    const v = await one<{ status: string; name: string; number_last: string; valid_until: string | null; validated_at: string | null }>(this.db, sql`SELECT status, name, number_last, valid_until::text, validated_at FROM id_verifications WHERE user_id = ${userId}`);
    if (!v) return { estado: 'sem_bi', limiteMensal: MONEY.monthlyNoId };
    return { estado: v.status, nome: v.name, numero: `00•••••${v.number_last}`, validade: v.valid_until, validadoEm: iso(v.validated_at), limiteMensal: v.status === 'validado' ? null : MONEY.monthlyNoId };
  }

  /* ──────────────────── códigos por SMS ──────────────────── */

  private codeHash(scope: string, code: string) {
    return createHmac('sha256', this.env.JWT_SECRET).update(`${scope}:${code}`).digest('hex');
  }
  private async sendCode(userId: string, scope: string, text: (c: string) => string) {
    const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
    const u = await one<{ phone: string }>(this.db, sql`SELECT phone FROM users WHERE id = ${userId}`);
    const demo = /^9231000\d\d$/.test(u!.phone);
    if (this.sms && !demo) await this.sms.send(u!.phone, text(code));
    else await this.outbox.enqueue(this.db, 'sms', u!.phone, 'codigo_dinheiro', { code }, { dedupeKey: `cod:${scope}` });
    return { hash: this.codeHash(scope, code), dev: !this.sms || demo ? (this.env.NODE_ENV !== 'production' || demo ? code : undefined) : undefined };
  }

  /* ──────────────────── levantar (CT2) ──────────────────── */

  async withdraw(userId: string, b: { valor: number; destino: 'express' | 'iban' }) {
    const amount = Math.round(b.valor);
    if (amount < 1000) throw new DomainError('VALOR_INVALIDO', 'Levanta pelo menos 1 000 Kz.');
    const fee = b.destino === 'iban' ? Math.ceil(amount * MONEY.feeIban) : 0;
    const { disponivel } = await this.balance(this.db, `u:${userId}`);
    if (amount + fee > disponivel) throw new DomainError('SALDO_INSUFICIENTE', `Tens ${kzs(disponivel)} disponíveis.`, 409);
    await this.checkMonthly(this.db, userId, amount, 'levantar');
    let target: string;
    if (b.destino === 'iban') {
      const m = await one<{ value: string }>(this.db, sql`SELECT value FROM payment_methods WHERE user_id = ${userId} AND kind = 'iban' ORDER BY main DESC, created_at LIMIT 1`);
      const legacy = await one<{ payout: { iban?: string } | null }>(this.db, sql`SELECT payout FROM users WHERE id = ${userId}`);
      target = m?.value ?? legacy?.payout?.iban ?? '';
      if (!target) throw new DomainError('SEM_IBAN', 'Adiciona um IBAN em Métodos de pagamento.', 409);
    } else target = await this.userPhone(this.db, userId);
    const id = uuidv7(this.clock.now().getTime());
    const code = await this.sendCode(userId, `lev:${id}`, (c) => `MUNTU: codigo ${c} para levantar ${amount} Kz. Se nao foste tu, ignora.`);
    await this.db.execute(sql`
      INSERT INTO withdrawals (id, user_id, amount, fee, destination, target, code_hash, expires_at, created_at)
      VALUES (${id}, ${userId}, ${amount}, ${fee}, ${b.destino}, ${target}, ${code.hash}, ${new Date(this.clock.now().getTime() + 10 * 60_000).toISOString()}, ${this.clock.now().toISOString()})`);
    return { id, valor: amount, taxa: fee, recebes: amount, destino: b.destino === 'express' ? `Multicaixa Express · ${maskPhone(target)}` : `IBAN ${maskIban(target)}`, chega: b.destino === 'express' ? 'Agora' : '1 dia útil', ...(code.dev ? { codigoDev: code.dev } : {}) };
  }

  async confirmWithdraw(userId: string, id: string, code: string) {
    const w = await one<{ id: string; amount: string; fee: string; destination: 'express' | 'iban'; target: string; code_hash: string; attempts: number; status: string; expires_at: string }>(this.db, sql`
      SELECT * FROM withdrawals WHERE id = ${id} AND user_id = ${userId}`);
    if (!w || w.status !== 'por_confirmar') throw notFound('Levantamento por confirmar');
    if (new Date(w.expires_at) <= this.clock.now()) throw new DomainError('CODIGO_EXPIRADO', 'O código expirou. Pede outro levantamento.');
    if (w.attempts >= 5) throw new DomainError('CODIGO_BLOQUEADO', 'Erraste o código demasiadas vezes.', 429);
    if (this.codeHash(`lev:${id}`, code) !== w.code_hash) {
      await this.db.execute(sql`UPDATE withdrawals SET attempts = attempts + 1 WHERE id = ${id}`);
      throw new DomainError('CODIGO_ERRADO', 'O código não está certo.');
    }
    const amount = n(w.amount);
    const fee = n(w.fee);
    const e = await this.database.tx(async (tx) => {
      const r = await tx.execute(sql`UPDATE withdrawals SET status = 'em_curso' WHERE id = ${id} AND status = 'por_confirmar' RETURNING id`);
      if (!affected(r)) throw new DomainError('PEDIDO_INVALIDO', 'Este levantamento já foi confirmado.', 409);
      const entry = await this.debit(tx, `u:${userId}`, amount + fee, 'levantamento', 'Levantamento', w.destination === 'express' ? 'Express' : 'IBAN');
      await tx.execute(sql`UPDATE withdrawals SET entry_id = ${entry.id} WHERE id = ${id}`);
      return entry;
    });
    let status: 'concluido' | 'em_curso' | 'falhou';
    try {
      status = await this.provider.payout({ id, destination: w.destination, target: w.target, amount });
    } catch {
      status = 'falhou';
    }
    await this.database.tx(async (tx) => {
      await tx.execute(sql`UPDATE withdrawals SET status = ${status}, done_at = ${status === 'em_curso' ? null : this.clock.now().toISOString()} WHERE id = ${id}`);
      if (status === 'falhou') await this.entry(tx, `u:${userId}`, amount + fee, 'disponivel', 'devolucao', 'Levantamento falhou', 'Devolvido à carteira');
    });
    return this.movement(userId, e.id);
  }

  /* ──────────────── métodos de pagamento (MP1, MP2) ──────────────── */

  async methods(userId: string) {
    const list = await rows<{ id: string; kind: string; value: string; holder: string | null; bank: string | null; verified: boolean; main: boolean }>(this.db, sql`
      SELECT id, kind, value, holder, bank, verified, main FROM payment_methods WHERE user_id = ${userId} AND (kind = 'iban' OR verified) ORDER BY kind, main DESC, created_at`);
    const u = await one<{ phone: string; payout: { iban?: string; titular?: string; banco?: string } | null }>(this.db, sql`SELECT phone, payout FROM users WHERE id = ${userId}`);
    const express = list.filter((m) => m.kind === 'express');
    const iban = list.filter((m) => m.kind === 'iban');
    // A conta antiga de "Receber prémios" (A8b) aparece como IBAN.
    if (!iban.length && u?.payout?.iban) iban.push({ id: 'conta', kind: 'iban', value: u.payout.iban, holder: u.payout.titular ?? null, bank: u.payout.banco ?? null, verified: false, main: true });
    return {
      carteira: (await this.balance(this.db, `u:${userId}`)).disponivel,
      express: [{ id: 'conta', telefone: maskPhone(u!.phone), principal: !express.some((e) => e.main), daConta: true }, ...express.map((e) => ({ id: e.id, telefone: maskPhone(e.value), principal: e.main, daConta: false }))],
      iban: iban.map((i) => ({ id: i.id, iban: maskIban(i.value), titular: i.holder, banco: i.bank, verificado: i.verified, principal: i.main })),
      bi: await this.idStatus(userId),
    };
  }

  async addExpress(userId: string, phone: string) {
    const known = await one<{ id: string }>(this.db, sql`SELECT id FROM payment_methods WHERE user_id = ${userId} AND kind = 'express' AND value = ${phone}`);
    const id = known?.id ?? uuidv7();
    const code = await this.sendCode(userId, `exp:${id}`, (c) => `MUNTU: codigo ${c} para ligar este numero ao Express na tua carteira.`);
    await this.db.execute(sql`
      INSERT INTO payment_methods (id, user_id, kind, value, code_hash) VALUES (${id}, ${userId}, 'express', ${phone}, ${code.hash})
      ON CONFLICT (user_id, kind, value) DO UPDATE SET code_hash = EXCLUDED.code_hash`);
    return { id, ...(code.dev ? { codigoDev: code.dev } : {}) };
  }

  async confirmExpress(userId: string, id: string, code: string) {
    const m = await one<{ code_hash: string | null }>(this.db, sql`SELECT code_hash FROM payment_methods WHERE id = ${id} AND user_id = ${userId} AND kind = 'express'`);
    if (!m?.code_hash) throw notFound('Número por confirmar');
    if (m.code_hash !== this.codeHash(`exp:${id}`, code)) throw new DomainError('CODIGO_ERRADO', 'O código não está certo.');
    await this.db.execute(sql`UPDATE payment_methods SET verified = true, code_hash = NULL WHERE id = ${id}`);
    return this.methods(userId);
  }

  async addIban(userId: string, b: { iban: string; titular: string; banco: string }) {
    const u = await one<{ name: string }>(this.db, sql`SELECT name FROM users WHERE id = ${userId}`);
    const same = (a: string, c: string) => a.toLowerCase().replace(/\s+/g, ' ').trim() === c.toLowerCase().replace(/\s+/g, ' ').trim();
    const bi = await one<{ name: string }>(this.db, sql`SELECT name FROM id_verifications WHERE user_id = ${userId} AND status = 'validado'`);
    // "Em nome do titular da conta": o titular tem de ser a própria pessoa.
    const owner = same(b.titular, u!.name) || (!!bi && b.titular.toLowerCase().split(' ').every((w) => bi.name.toLowerCase().includes(w)));
    if (!owner) throw new DomainError('TITULAR_DIFERENTE', 'O IBAN tem de estar no teu nome.');
    await this.database.tx(async (tx) => {
      await tx.execute(sql`UPDATE payment_methods SET main = false WHERE user_id = ${userId} AND kind = 'iban'`);
      await tx.execute(sql`
        INSERT INTO payment_methods (id, user_id, kind, value, holder, bank, verified, main) VALUES (${uuidv7()}, ${userId}, 'iban', ${b.iban}, ${b.titular}, ${b.banco}, ${!!bi}, true)
        ON CONFLICT (user_id, kind, value) DO UPDATE SET holder = EXCLUDED.holder, bank = EXCLUDED.bank, main = true`);
      await tx.execute(sql`UPDATE users SET payout = ${JSON.stringify(b)}::jsonb WHERE id = ${userId}`);
    });
    return this.methods(userId);
  }

  async removeMethod(userId: string, id: string) {
    await this.db.execute(sql`DELETE FROM payment_methods WHERE id = ${id} AND user_id = ${userId}`);
    return this.methods(userId);
  }

  async setMain(userId: string, id: string) {
    const m = await one<{ kind: string }>(this.db, sql`SELECT kind FROM payment_methods WHERE id = ${id} AND user_id = ${userId}`);
    if (!m) throw notFound('Método');
    await this.db.execute(sql`UPDATE payment_methods SET main = (id = ${id}) WHERE user_id = ${userId} AND kind = ${m.kind}`);
    return this.methods(userId);
  }
}

export const kzs = (v: number) => `${Math.round(v).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} Kz`;
