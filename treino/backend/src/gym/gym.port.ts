/**
 * Porta para o MUNTU Ginásio (ADR-T05). O Treinos não lê a base de dados do
 * Ginásio: pergunta à API dele, com um token de serviço. Sem ligação
 * configurada, a app funciona sem ginásio.
 */
export type GymMembership = { gymId: string; gymName: string; city: string; membersCount: number; plan: string; trainer: string | null };
export type GymPlanDay = { dia: string; titulo: string; estado: 'feito' | 'hoje' | 'por_fazer' };
export type GymPlan = { treinador: string; semana: number; semanas: number; dias: GymPlanDay[] };
export type GymMachine = { codigo: string; nome: string; zona: string; musculos: string[]; dicas: string[]; erros: string[] };
/** GY1 · O ginásio hoje: lotação agora, hora de ponta e aulas com vagas. */
export type GymClass = { id: string; hora: string; nome: string; vagas: number; inscritos: number; espera: number; professor: string | null; arena?: boolean; reservado?: 'reservado' | 'espera' | null };
export type GymToday = { agora: number; estado: 'calmo' | 'normal' | 'cheio'; pico: { hora: string; pessoas: number }; aulas: GymClass[]; quotaPagaAte: string | null; treinosMes: number };

export interface GymPort {
  /** Ginásio onde o número está inscrito (A6: "Encontrado pelo teu número"). */
  membershipByPhone(phone: string): Promise<GymMembership | null>;
  /** Plano do PT para esta pessoa (TR4). */
  planFor(phone: string): Promise<GymPlan | null>;
  /** Máquina pelo código do QR colado nela (EQ1/EQ2). */
  machine(gymId: string, code: string): Promise<GymMachine | null>;
  /** Envia ao PT uma sugestão do treinador digital (TR5); o PT aceita ou recusa no Ginásio. */
  suggestToTrainer(phone: string, suggestion: unknown): Promise<void>;
  /** GY1 · Lotação e aulas de hoje, com a reserva desta pessoa. */
  today(gymId: string, phone: string): Promise<GymToday | null>;
  /** Reservar uma aula (ou entrar na lista de espera, se estiver cheia). */
  reserve(gymId: string, phone: string, classId: string): Promise<'reservado' | 'espera'>;
}

export const GYM_PORT = Symbol('GYM_PORT');

/** Chama a API do Ginásio (`/v1/integracoes/treinos/...`). */
export class HttpGymPort implements GymPort {
  constructor(
    private readonly base: string,
    private readonly token: string,
  ) {}

  private async get<T>(path: string): Promise<T | null> {
    const r = await fetch(`${this.base.replace(/\/$/, '')}/v1/integracoes/treinos${path}`, { headers: { authorization: `Bearer ${this.token}` }, signal: AbortSignal.timeout(4000) });
    if (r.status === 404) return null;
    if (!r.ok) throw new Error(`Ginásio respondeu ${r.status}`);
    return (await r.json()) as T;
  }

  membershipByPhone(phone: string) {
    return this.get<GymMembership>(`/membros?telefone=${encodeURIComponent(phone)}`);
  }
  planFor(phone: string) {
    return this.get<GymPlan>(`/planos?telefone=${encodeURIComponent(phone)}`);
  }
  machine(gymId: string, code: string) {
    return this.get<GymMachine>(`/ginasios/${gymId}/maquinas/${encodeURIComponent(code)}`);
  }
  async suggestToTrainer(phone: string, suggestion: unknown) {
    const r = await fetch(`${this.base.replace(/\/$/, '')}/v1/integracoes/treinos/sugestoes`, {
      method: 'POST',
      headers: { authorization: `Bearer ${this.token}`, 'content-type': 'application/json' },
      body: JSON.stringify({ telefone: phone, sugestao: suggestion }),
      signal: AbortSignal.timeout(4000),
    });
    if (!r.ok) throw new Error(`Ginásio respondeu ${r.status}`);
  }
  today(gymId: string, phone: string) {
    return this.get<GymToday>(`/ginasios/${gymId}/hoje?telefone=${encodeURIComponent(phone)}`);
  }
  async reserve(gymId: string, phone: string, classId: string) {
    const r = await fetch(`${this.base.replace(/\/$/, '')}/v1/integracoes/treinos/ginasios/${gymId}/aulas/${encodeURIComponent(classId)}/reservas`, {
      method: 'POST',
      headers: { authorization: `Bearer ${this.token}`, 'content-type': 'application/json' },
      body: JSON.stringify({ telefone: phone }),
      signal: AbortSignal.timeout(4000),
    });
    if (!r.ok) throw new Error(`Ginásio respondeu ${r.status}`);
    return ((await r.json()) as { estado: 'reservado' | 'espera' }).estado;
  }
}

/** Ginásio em memória: desenvolvimento, testes e quando a ligação não está configurada. */
export class MemoryGymPort implements GymPort {
  readonly members = new Map<string, GymMembership>();
  readonly plans = new Map<string, GymPlan>();
  readonly machines = new Map<string, GymMachine>();
  readonly suggestions: { phone: string; suggestion: unknown }[] = [];

  async membershipByPhone(phone: string) {
    return this.members.get(phone) ?? null;
  }
  async planFor(phone: string) {
    return this.plans.get(phone) ?? null;
  }
  async machine(gymId: string, code: string) {
    return this.machines.get(`${gymId}:${code}`) ?? null;
  }
  async suggestToTrainer(phone: string, suggestion: unknown) {
    this.suggestions.push({ phone, suggestion });
  }
  readonly days = new Map<string, GymToday>();
  readonly bookings = new Map<string, 'reservado' | 'espera'>();
  async today(gymId: string, phone: string) {
    const d = this.days.get(gymId);
    if (!d) return null;
    return { ...d, aulas: d.aulas.map((a) => ({ ...a, reservado: this.bookings.get(`${phone}:${a.id}`) ?? null })) };
  }
  async reserve(gymId: string, phone: string, classId: string) {
    const d = this.days.get(gymId);
    const a = d?.aulas.find((x) => x.id === classId);
    if (!a) throw new Error('Aula desconhecida');
    const key = `${phone}:${classId}`;
    if (this.bookings.has(key)) return this.bookings.get(key)!;
    const state = a.inscritos < a.vagas ? 'reservado' : 'espera';
    if (state === 'reservado') a.inscritos++;
    else a.espera++;
    this.bookings.set(key, state);
    return state;
  }
}
