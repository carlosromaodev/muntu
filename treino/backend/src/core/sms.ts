import type { Env } from '../config/env.js';
import { DomainError } from '../common/errors.js';

/** Envio de SMS (Ombala) ou null quando não está configurado. */
export const SMS = Symbol('SMS');

/**
 * Envio de SMS pela Ombala (https://developer.useombala.ao, POST /v1/messages).
 *   Authorization: Token <OMBALA_TOKEN>
 *   { "message": "...", "from": "<remetente registado>", "to": "9XXXXXXXX" }
 * Sem OMBALA_TOKEN não se envia nada: em desenvolvimento o código aparece no ecrã.
 */
export class OmbalaSms {
  constructor(
    private readonly token: string,
    private readonly sender: string,
    private readonly base = 'https://api.useombala.ao',
    private readonly fetchFn: typeof fetch = fetch,
  ) {}

  static from(env: Env): OmbalaSms | null {
    return env.OMBALA_TOKEN ? new OmbalaSms(env.OMBALA_TOKEN, env.OMBALA_REMETENTE, env.OMBALA_API_URL) : null;
  }

  async send(to: string, message: string): Promise<{ id?: string }> {
    const token = this.token.replace(/^Token\s+/i, '').trim();
    let r: Response;
    try {
      r = await this.fetchFn(`${this.base.replace(/\/$/, '')}/v1/messages`, {
        method: 'POST',
        headers: { authorization: `Token ${token}`, 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({ message, from: this.sender, to: to.replace(/\D/g, '').replace(/^(00)?244/, '') }),
        signal: AbortSignal.timeout(10_000),
      });
    } catch {
      throw new DomainError('SMS_INDISPONIVEL', 'Não conseguimos enviar o SMS agora. Tenta daqui a pouco.', 503);
    }
    const text = await r.text();
    let body: any = null;
    try {
      body = text ? JSON.parse(text) : null;
    } catch {
      body = { raw: text.slice(0, 200) };
    }
    if (!r.ok) {
      console.error(`[sms] Ombala respondeu ${r.status}: ${text.slice(0, 300)}`);
      const why = r.status === 401 || r.status === 403 ? 'a chave da Ombala não foi aceite' : r.status === 402 ? 'não há créditos de SMS' : r.status === 422 || r.status === 400 ? 'o pedido foi recusado (confirma o remetente)' : `erro ${r.status}`;
      throw new DomainError('SMS_FALHOU', `O SMS não foi enviado: ${why}.`, 502);
    }
    return { id: body?.id ?? body?.data?.id };
  }
}
