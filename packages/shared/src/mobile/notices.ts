import { ACTIVITIES, APPROVALS, NOTICES, ROLE_INFO, type Role } from '../data/mobile';

export const targets = {
  equipa: 'Toda a equipa', rececao: 'Recepção', financas: 'Finanças', pt: 'PT',
  dt: 'Direcção técnica', membro: 'Membros', dono: 'Direcção',
} as const;
export type Target = keyof typeof targets;
export const destinations = {
  entradas: ['rececao', '/rececao/entradas', 'Ver entradas'],
  cobrancas: ['financas', '/financas/cobrancas', 'Ver cobranças'],
  agenda: ['pt', '/pt/agenda', 'Abrir agenda'],
  casos: ['dt', '/dt/casos', 'Ver casos'],
  plano: ['membro', '/membro/plano', 'Ver o meu plano'],
  actividades: ['membro', '/membro/actividades', 'Ver actividades'],
  aprovacoes: ['dono', '/dono/aprovacoes', 'Ver aprovações'],
} as const;
export type Context = keyof typeof destinations;
export type Draft = { destino: Target; prioridade: 'normal' | 'urgente'; texto: string; contexto?: Context | null };
type Message = Draft & { id: string; autor: string; criadoEm: string };
export type Notice = Message & { lidoEm: string | null };
export type Sent = Message & { total: number; lidos: number };
export type Feed = { avisos: Notice[]; naoLidos: number };
export type Filter = 'todos' | 'novos' | 'urgentes';
export const filtered = (list: Notice[], f: Filter) => list.filter(n =>
  f === 'todos' || (f === 'novos' ? !n.lidoEm : n.prioridade === 'urgente'));

export interface NoticesClient {
  readonly demo: boolean;
  inbox(role: Role): Promise<Feed>;
  detail(role: Role, id: string): Promise<Notice>;
  read(role: Role, id: string): Promise<Notice>;
  readAll(role: Role): Promise<{ marcados: number }>;
  sent(role: Role): Promise<Sent[]>;
  send(role: Role, draft: Draft): Promise<Sent>;
}

export const team: Role[] = ['rececao', 'financas', 'pt', 'dt'];
export const receives = (role: Role, to: Target) => to === role || (to === 'equipa' && team.includes(role));
export function destination(role: Role, message: Draft) {
  const k = message.contexto;
  if (!k || !Object.prototype.hasOwnProperty.call(destinations, k) || message.destino !== role) return null;
  const [profile, route, label] = destinations[k];
  return profile === role ? { route, label } : null;
}
function owner(role: Role) {
  if (role !== 'dono') throw new Error('Só a direcção pode enviar avisos.');
}
function check(d: Draft): Draft {
  const texto = d.texto.trim();
  if (!texto || texto.length > 1000 || !Object.prototype.hasOwnProperty.call(targets, d.destino)
    || !['normal', 'urgente'].includes(d.prioridade)
    || (d.contexto && (d.destino === 'equipa' || !destination(d.destino, d)))) {
    throw new Error('Confere o destinatário e a mensagem.');
  }
  return { destino: d.destino, texto, prioridade: d.prioridade, ...(d.contexto ? { contexto: d.contexto } : {}) };
}

export function apiClient(apiV1: string, token: () => string | null): NoticesClient {
  if (!/^https:\/\//.test(apiV1)) throw new Error('A API de avisos requer HTTPS.');
  async function request<T>(path: string, method = 'GET', draft?: Draft): Promise<T> {
    const jwt = token();
    if (!jwt) throw new Error('A sessão de avisos não está disponível.');
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    try {
      const res = await fetch(apiV1.replace(/\/$/, '') + '/avisos' + path, {
        method, signal: controller.signal,
        headers: { Authorization: 'Bearer ' + jwt, ...(draft ? { 'Content-Type': 'application/json' } : {}) },
        body: draft ? JSON.stringify(draft) : undefined,
      });
      if (res.status === 409) {
        const problem = await res.json() as { code?: string };
        if (problem.code === 'SEM_DESTINATARIOS') throw new Error('SEM_DESTINATARIOS');
      }
      if (!res.ok) throw new Error(res.status === 401 ? 'Sessão expirada.' : 'Não foi possível concluir o pedido.');
      return await res.json() as T;
    } finally { clearTimeout(timer); }
  }
  const query = (r: Role) => '?perfil=' + encodeURIComponent(r);
  const item = (id: string) => {
    if (!/^[a-zA-Z0-9-]{1,80}$/.test(id)) throw new Error('Aviso indisponível.');
    return '/' + id;
  };
  return {
    demo: false,
    inbox: r => request<Feed>(query(r)),
    detail: (r, id) => request<Notice>(item(id) + query(r)),
    read: (r, id) => request<Notice>(item(id) + '/lido' + query(r), 'PATCH'),
    readAll: r => request<{ marcados: number }>('/lidos' + query(r), 'PATCH'),
    sent: r => { owner(r); return request<Sent[]>('/enviados'); },
    send: (r, d) => { owner(r); return request<Sent>('', 'POST', check(d)); },
  };
}

// Um utilizador de demonstração por perfil. A troca de perfil não mistura leituras.
// Os dados ficam apenas neste processo. Nunca há recurso ao exemplo se a API falhar.
export function demoClient(): NoticesClient {
  let seq = 0;
  const messages: Message[] = NOTICES.map(n => ({
    id: n.id, prioridade: n.p, texto: n.t, autor: n.de, criadoEm: n.h,
    destino: n.to === 'Recepção' ? 'rececao' : 'equipa', contexto: n.id === 'n1' ? 'entradas' : null,
  }));
  const sentIds = new Set(messages.filter(n => n.autor === ROLE_INFO.dono.name).map(n => n.id));
  const event = ACTIVITIES.find(a => a.st === 'publicado' && a.tipo === 'evento');
  if (event) messages.push({ id: 'actividade', prioridade: 'normal', destino: 'membro', autor: event.by,
    criadoEm: 'Ontem', contexto: 'actividades', texto: event.t + ' · ' + event.when + '. ' + event.meta + '.' });
  if (APPROVALS.length) messages.push({ id: 'aprovacoes', prioridade: 'normal', destino: 'dono', autor: 'MUNTU',
    criadoEm: 'Hoje', contexto: 'aprovacoes', texto: 'Tens pedidos para rever em Aprovações.' });
  const reads = new Map<string, string>();
  const key = (r: Role, id: string) => r + ':' + id;
  const visible = (r: Role) => messages.filter(m => receives(r, m.destino));
  function find(r: Role, id: string): Notice {
    const m = messages.find(a => a.id === id && receives(r, a.destino));
    if (!m) throw new Error('Aviso indisponível.');
    return { ...m, lidoEm: reads.get(key(r, id)) ?? null };
  }
  const mark = (r: Role, id: string) => {
    if (!find(r, id).lidoEm) reads.set(key(r, id), new Date().toISOString());
    return find(r, id);
  };
  function report(m: Message): Sent {
    const recipients = m.destino === 'equipa' ? team : [m.destino];
    return { ...m, total: recipients.length, lidos: recipients.filter(r => reads.has(key(r, m.id))).length };
  }
  return {
    demo: true,
    async inbox(r) {
      const avisos = visible(r).map(m => ({ ...m, lidoEm: reads.get(key(r, m.id)) ?? null }));
      return { avisos, naoLidos: filtered(avisos, 'novos').length };
    },
    async detail(r, id) { return find(r, id); },
    async read(r, id) { return mark(r, id); },
    async readAll(r) {
      const pending = visible(r).filter(m => !reads.has(key(r, m.id)));
      pending.forEach(m => mark(r, m.id));
      return { marcados: pending.length };
    },
    async sent(r) { owner(r); return messages.filter(m => sentIds.has(m.id)).map(report); },
    async send(r, d) {
      owner(r);
      const msg = { ...check(d), id: 'local-' + (++seq), criadoEm: new Date().toISOString(), autor: ROLE_INFO.dono.name };
      messages.unshift(msg);
      sentIds.add(msg.id);
      return report(msg);
    },
  };
}
