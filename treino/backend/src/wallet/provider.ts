import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import type { Env } from '../config/env.js';
import { DomainError } from '../common/errors.js';

/** Resposta do provedor sobre um pagamento pendente. */
export type ProviderStatus = { estado: 'pendente' } | { estado: 'confirmado' } | { estado: 'recusado'; motivo: string };

/**
 * Porta para quem movimenta o dinheiro fora do MUNTU (Multicaixa Express, referências e transferências).
 * A carteira e a caixa dos grupos não passam por aqui: são o livro da própria API.
 */
export interface PaymentProvider {
  readonly mode: 'simulado' | 'gateway' | 'desligado';
  /** Pede ao Express a aprovação no telemóvel (o pagador aprova na app do banco). */
  express(p: { id: string; phone: string; amount: number; label: string }): Promise<void>;
  /** Gera a referência para pagar no ATM ou no banco online. */
  reference(p: { id: string; amount: number; label: string; expiresAt: Date }): Promise<{ entity: string; reference: string }>;
  /** Estado de um pagamento pendente (o gateway também avisa pela notificação assinada). */
  status(p: { id: string; method: 'express' | 'referencia'; phone: string | null; createdAt: Date; now: Date }): Promise<ProviderStatus>;
  /** Envia um levantamento para o Express ou para o IBAN. */
  payout(p: { id: string; destination: 'express' | 'iban'; target: string; amount: number }): Promise<'concluido' | 'em_curso'>;
}

export const PAYMENTS = Symbol('PAYMENTS');

const off = () => new DomainError('PAGAMENTOS_INDISPONIVEIS', 'Os pagamentos por Express e referência ainda não estão disponíveis. Usa a carteira.', 503);

/** Nove algarismos que não começam por 0 (as referências Multicaixa). */
const nineDigits = () => String(randomInt(100_000_000, 1_000_000_000));

/**
 * Desenvolvimento e testes: nada sai do MUNTU.
 *  - Express aprova ao fim de `delayS`; os números acabados em 0000 recusam por saldo insuficiente (PG4).
 *  - Referência confirma ao fim de `delayS`.
 *  - Levantamentos para o Express concluem logo; para o IBAN ficam em curso (1 dia útil).
 */
export class SimulatedPayments implements PaymentProvider {
  readonly mode = 'simulado' as const;
  constructor(
    private readonly entity: string,
    private readonly delayS: number,
  ) {}
  async express() {}
  async reference() {
    return { entity: this.entity, reference: nineDigits() };
  }
  async status(p: { method: 'express' | 'referencia'; phone: string | null; createdAt: Date; now: Date }): Promise<ProviderStatus> {
    if (p.method === 'express' && p.phone?.endsWith('0000')) return { estado: 'recusado', motivo: `O Multicaixa Express recusou: saldo insuficiente na conta ${maskPhone(p.phone)}.` };
    return (p.now.getTime() - p.createdAt.getTime()) / 1000 >= this.delayS ? { estado: 'confirmado' } : { estado: 'pendente' };
  }
  async payout(p: { destination: 'express' | 'iban' }) {
    return p.destination === 'express' ? ('concluido' as const) : ('em_curso' as const);
  }
}

/**
 * Gateway de pagamentos (contrato com um agregador EMIS). O pedido segue em JSON para
 * PAGAMENTOS_GATEWAY_URL e a confirmação chega assinada a POST /v1/pagamentos/notificacao.
 */
export class GatewayPayments implements PaymentProvider {
  readonly mode = 'gateway' as const;
  constructor(
    private readonly base: string,
    private readonly token: string,
    private readonly entity: string,
  ) {}
  private async post<T>(path: string, body: unknown): Promise<T> {
    let r: Response;
    try {
      r = await fetch(`${this.base.replace(/\/$/, '')}${path}`, { method: 'POST', headers: { authorization: `Bearer ${this.token}`, 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(10_000) });
    } catch {
      throw new DomainError('PAGAMENTOS_INDISPONIVEIS', 'O serviço de pagamentos não respondeu. Tenta daqui a pouco.', 503);
    }
    if (!r.ok) throw new DomainError('PAGAMENTO_RECUSADO', `O serviço de pagamentos recusou o pedido (${r.status}).`, 502);
    return (await r.json()) as T;
  }
  async express(p: { id: string; phone: string; amount: number; label: string }) {
    await this.post('/express', { id: p.id, telefone: p.phone, montante: p.amount, descricao: p.label });
  }
  async reference(p: { id: string; amount: number; label: string; expiresAt: Date }) {
    const r = await this.post<{ referencia: string; entidade?: string }>('/referencias', { id: p.id, montante: p.amount, descricao: p.label, validaAte: p.expiresAt.toISOString() });
    return { entity: r.entidade ?? this.entity, reference: r.referencia };
  }
  async status() {
    return { estado: 'pendente' } as const; // a confirmação chega pela notificação
  }
  async payout(p: { id: string; destination: 'express' | 'iban'; target: string; amount: number }) {
    const r = await this.post<{ estado: 'concluido' | 'em_curso' }>('/transferencias', { id: p.id, destino: p.destination, conta: p.target, montante: p.amount });
    return r.estado;
  }
}

/** Sem gateway: só a carteira funciona. */
export class NoPayments implements PaymentProvider {
  readonly mode = 'desligado' as const;
  async express(): Promise<void> {
    throw off();
  }
  async reference(): Promise<{ entity: string; reference: string }> {
    throw off();
  }
  async status() {
    return { estado: 'pendente' } as const;
  }
  async payout(): Promise<'concluido'> {
    throw off();
  }
}

export function paymentsFrom(env: Env): PaymentProvider {
  if (env.PAGAMENTOS_MODO === 'gateway') return new GatewayPayments(env.PAGAMENTOS_GATEWAY_URL, env.PAGAMENTOS_GATEWAY_TOKEN, env.PAGAMENTOS_ENTIDADE);
  if (env.PAGAMENTOS_MODO === 'simulado') return new SimulatedPayments(env.PAGAMENTOS_ENTIDADE, env.NODE_ENV === 'test' ? 0 : env.PAGAMENTOS_ATRASO_S);
  return new NoPayments();
}

/** Confere a assinatura da notificação do gateway. */
export function validSignature(secret: string, body: string, signature: string | undefined) {
  if (!secret || !signature) return false;
  const want = createHmac('sha256', secret).update(body).digest('hex');
  const a = Buffer.from(want);
  const b = Buffer.from(signature.replace(/^sha256=/, ''));
  return a.length === b.length && timingSafeEqual(a, b);
}

export const maskPhone = (p: string) => `${p.slice(0, 3)} ••• ${p.slice(-3)}`;
export const maskIban = (iban: string) => `${iban.slice(0, 4)} ••• ${iban.slice(-4)}`;
