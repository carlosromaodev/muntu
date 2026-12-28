import { Inject, Injectable } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { run } from '../db/running.js';
import { addDays, Clock, luandaDate } from '../common/clock.js';
import { conflict, DomainError, forbidden, notFound } from '../common/errors.js';
import { uuidv7 } from '../common/ids.js';
import { ENV, type Env } from '../config/env.js';
import { NotifyService } from '../core/notify.service.js';
import { OutboxService } from '../core/outbox.service.js';
import { DATABASE, one, rows, type Database, type Exec } from '../db/database.js';
import { haversine } from '../domain/geo.js';
import { kzs, MONEY, WalletService, type Owner } from '../wallet/wallet.service.js';
import { can, DEFAULT_PERMS, GROUP_ROLES, PERMS, permsOf, ROLE_LABEL, SUPPLIER_LIMIT_KZ, type Perm } from './roles.js';

type GroupRow = {
  id: string;
  name: string;
  entry: string;
  owner_id: string;
  invite_code: string;
  sport: string;
  city: string | null;
  base: string | null;
  lat: number | null;
  lng: number | null;
  levels: string[];
  description: string;
  schedules: { dia: string; hora: string; local: string; treino: string }[];
  pace_groups: { nome: string; de: string; ate: string; capitao?: string }[];
  member_limit: number | null;
  min_age: number;
  fee_kz: number;
  free_weeks: number;
  waiver: boolean;
  modules: Record<string, boolean>;
  rules: { t: string; s: string }[];
  rules_version: number;
  rules_changed: number[];
  rules_at: string | null;
  permissions: Partial<Record<string, Perm[]>>;
  slug: string | null;
  private: boolean;
  created_at: string;
};
type ChargeRow = { id: string; group_id: string; owner_id: string; title: string; data: Record<string, any>; status: string; created_at: string };

/** Módulos que o grupo pode ligar (GR7). */
export const MODULES = ['quotas', 'horarios', 'ritmos', 'regulamento', 'caixaAberta', 'sos', 'desafios', 'ranking', 'loja', 'patrocinios', 'seguro'] as const;
const MODULE_DEFAULTS: Record<string, boolean> = { quotas: false, horarios: true, ritmos: true, regulamento: true, caixaAberta: true, sos: true, desafios: true, ranking: true, loja: false, patrocinios: false, seguro: false };
/** Desconto por adiantar a quota (GR5B). */
export const QUOTA_DISCOUNT: Record<number, number> = { 1: 0, 3: 0.05, 6: 0.1, 12: 0.15 };
const discountFor = (months: number) => (months >= 12 ? 0.15 : months >= 6 ? 0.1 : months >= 3 ? 0.05 : 0);
const n = (v: unknown) => Number(v ?? 0);
const iso = (d: Date | string | null | undefined) => (d ? new Date(d).toISOString() : null);
const MONTHS = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
const addMonths = (date: string, k: number) => {
  const d = new Date(`${date}T00:00:00Z`);
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + k);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, last));
  return d.toISOString().slice(0, 10);
};
const endOfMonth = (date: string) => {
  const d = new Date(`${date}T00:00:00Z`);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).toISOString().slice(0, 10);
};

/**
 * O grupo como lugar onde as coisas acontecem (GR1–GR8, FU3–FU5, EX1): identidade, treinos,
 * ritmos, regulamento, funções e permissões, e o dinheiro do grupo (caixa, quota, inscrições,
 * compras em grupo e metas). Cada cobrança é uma sala do tipo "cobranca" ligada ao grupo.
 */
@Injectable()
export class GroupsService {
  constructor(
    @Inject(DATABASE) private readonly database: Database,
    @Inject(ENV) private readonly env: Env,
    private readonly clock: Clock,
    private readonly wallet: WalletService,
    private readonly notify: NotifyService,
    private readonly outbox: OutboxService,
  ) {
    wallet.register('cobranca', { quote: (u, t, b) => this.quote(u, t, b), confirmed: (ex, p) => this.paid(ex, p) });
  }

  private get db() {
    return this.database.db;
  }
  private today() {
    return luandaDate(this.clock.now());
  }

  async load(ex: Exec, id: string) {
    const g = await one<GroupRow>(ex, sql`SELECT * FROM ${run.groups} groups WHERE id = ${id}`);
    if (!g) throw notFound('Grupo');
    return g;
  }
  private async role(ex: Exec, groupId: string, userId: string) {
    const m = await one<{ role: string; status: string; delegation: { de: string; papel: string; ate: string } | null }>(ex, sql`SELECT role, status, delegation FROM group_members WHERE group_id = ${groupId} AND user_id = ${userId}`);
    if (!m || m.status !== 'activo') return null;
    // Função delegada temporariamente (GR6C): vale até à data de fim.
    if (m.delegation && new Date(m.delegation.ate) > this.clock.now()) return m.delegation.papel;
    return m.role;
  }
  async require(ex: Exec, groupId: string, userId: string, perm: Perm) {
    const g = await this.load(ex, groupId);
    const role = await this.role(ex, groupId, userId);
    if (!can(role, perm, g.permissions)) throw forbidden('Não tens esta função no grupo.');
    return { g, role: role! };
  }
  private async member(ex: Exec, groupId: string, userId: string) {
    const g = await this.load(ex, groupId);
    const role = await this.role(ex, groupId, userId);
    if (!role) throw forbidden('Só os membros do grupo vêem isto.');
    return { g, role };
  }

  /* ─────────────────── identidade, treinos e entrada (FU3, FU3B) ─────────────────── */

  async update(userId: string, id: string, b: Partial<{ nome: string; modalidade: string; cidade: string; base: string; lat: number; lng: number; niveis: string[]; descricao: string; horarios: GroupRow['schedules']; gruposRitmo: GroupRow['pace_groups']; entrada: 'publica' | 'aprovacao' | 'convite'; limite: number | null; idadeMinima: number; quotaKz: number; semanasGratis: number; termo: boolean; privado: boolean; link: string }>) {
    const { g } = await this.require(this.db, id, userId, 'gerir');
    if (b.link) {
      const slug = b.link.toLowerCase();
      if (await one(this.db, sql`SELECT 1 FROM groups WHERE slug = ${slug} AND id <> ${id}`)) throw conflict('LINK_OCUPADO', 'Esse link já é de outro grupo.');
    }
    await this.db.execute(sql`
      UPDATE groups SET
        name = ${b.nome ?? g.name}, sport = ${b.modalidade ?? g.sport}, city = ${b.cidade ?? g.city}, base = ${b.base ?? g.base},
        lat = ${b.lat ?? g.lat}, lng = ${b.lng ?? g.lng}, levels = ${`{${(b.niveis ?? g.levels).map((x) => `"${x.replace(/"/g, '')}"`).join(',')}}`}::text[],
        description = ${b.descricao ?? g.description}, schedules = ${JSON.stringify(b.horarios ?? g.schedules)}::jsonb, pace_groups = ${JSON.stringify(b.gruposRitmo ?? g.pace_groups)}::jsonb,
        entry = ${b.entrada ?? g.entry}, member_limit = ${b.limite === undefined ? g.member_limit : b.limite}, min_age = ${b.idadeMinima ?? g.min_age},
        fee_kz = ${b.quotaKz ?? g.fee_kz}, free_weeks = ${b.semanasGratis ?? g.free_weeks}, waiver = ${b.termo ?? g.waiver}, private = ${b.privado ?? g.private},
        slug = ${b.link ? b.link.toLowerCase() : g.slug},
        modules = modules || ${JSON.stringify(b.quotaKz ? { quotas: true } : {})}::jsonb
      WHERE id = ${id}`);
    return this.page(userId, id);
  }

  /** GR1 / FU4 · A página do grupo, para membros e para quem foi convidado. */
  async page(viewerId: string, id: string) {
    const ex = this.db;
    const g = await this.load(ex, id);
    const me = await one<{ role: string; status: string; paid_until: string | null; rules_version: number; exempt: string | null; pace_group: string | null; created_at: string }>(ex, sql`
      SELECT role, status, paid_until::text, rules_version, exempt, pace_group, created_at FROM group_members WHERE group_id = ${id} AND user_id = ${viewerId}`);
    const active = me?.status === 'activo';
    const role = active ? await this.role(ex, id, viewerId) : null;
    const c = await one<{ a: number; p: number; online: number }>(ex, sql`
      SELECT count(*) FILTER (WHERE m.status = 'activo')::int AS a, count(*) FILTER (WHERE m.status = 'pendente')::int AS p,
        count(*) FILTER (WHERE m.status = 'activo' AND EXISTS (SELECT 1 FROM ${run.activities} x WHERE x.user_id = m.user_id AND x.day = ${this.today()}::date))::int AS online
      FROM group_members m WHERE m.group_id = ${id}`);
    const faces = await rows<{ name: string; color: string; photo: string | null }>(ex, sql`
      SELECT u.name, u.color, u.photo FROM group_members m JOIN users u ON u.id = m.user_id WHERE m.group_id = ${id} AND m.status = 'activo' ORDER BY m.role = 'membro', m.created_at LIMIT 5`);
    const inviter = await one<{ name: string; message: string | null }>(ex, sql`
      SELECT u.name, NULL::text AS message FROM users u WHERE u.id = ${g.owner_id}`);
    const unread = active
      ? await one<{ n: number }>(ex, sql`
        SELECT count(*)::int AS n FROM messages x WHERE x.conv = ${`grupo:${id}`} AND x.author_id <> ${viewerId} AND NOT x.hidden
          AND x.created_at > coalesce((SELECT read_at FROM conv_reads r WHERE r.user_id = ${viewerId} AND r.conv = ${`grupo:${id}`}), 'epoch')`)
      : null;
    const modules = { ...MODULE_DEFAULTS, ...g.modules };
    const perms = role ? permsOf(role, g.permissions) : [];
    return {
      id: g.id,
      nome: g.name,
      modalidade: g.sport,
      cidade: g.city,
      base: g.base,
      niveis: g.levels,
      descricao: g.description,
      desde: g.created_at.slice?.(0, 4) ?? String(new Date(g.created_at).getUTCFullYear()),
      entrada: g.entry,
      privado: g.private,
      membros: c?.a ?? 0,
      online: c?.online ?? 0,
      rostos: faces.map((f) => ({ nome: f.name, cor: f.color, foto: f.photo })),
      horarios: modules.horarios ? g.schedules : [],
      gruposRitmo: modules.ritmos ? g.pace_groups : [],
      treinosSemana: g.schedules.length,
      quota: modules.quotas && g.fee_kz ? { valorKz: g.fee_kz, semanasGratis: g.free_weeks, pagaAte: me?.paid_until ?? null, isento: me?.exempt ?? null, emDia: !!me?.exempt || (!!me?.paid_until && me.paid_until >= this.today()) } : null,
      regulamento: modules.regulamento ? { regras: g.rules.length, versao: g.rules_version, actualizado: iso(g.rules_at), aceite: me?.rules_version ?? 0, mudou: (me?.rules_version ?? 0) < g.rules_version && (me?.rules_version ?? 0) > 0 ? g.rules_changed : [] } : null,
      termo: g.waiver,
      idadeMinima: g.min_age,
      limite: g.member_limit,
      modulos: modules,
      eu: me ? { papel: role ?? me.role, funcao: ROLE_LABEL[(role ?? me.role) as keyof typeof ROLE_LABEL] ?? 'Membro', estado: me.status, grupoRitmo: me.pace_group, permissoes: perms } : null,
      convidadoPor: inviter?.name ?? null,
      chatPorLer: unread?.n ?? 0,
      pedidosPendentes: perms.includes('aprovar') ? (c?.p ?? 0) : undefined,
      codigoConvite: active ? g.invite_code : undefined,
      link: `${this.env.PUBLIC_URL.replace(/\/$/, '')}/g/${g.slug ?? g.invite_code.toLowerCase()}`,
    };
  }

  /** FU4 · Pedir para entrar: aceita o regulamento e deixa um contacto de emergência. */
  async ask(userId: string, id: string, b: { mensagem?: string; aceitaRegulamento: boolean; emergencia?: { nome: string; telefone: string } }) {
    const g = await this.load(this.db, id);
    if (g.rules.length && !b.aceitaRegulamento) throw new DomainError('REGULAMENTO', 'Aceita o regulamento para pedir entrada.');
    const u = await one<{ emergency: unknown; birth_date: string | null }>(this.db, sql`SELECT emergency, birth_date::text FROM users WHERE id = ${userId}`);
    if (b.emergencia) await this.db.execute(sql`UPDATE users SET emergency = coalesce(emergency, '{}'::jsonb) || ${JSON.stringify(b.emergencia)}::jsonb WHERE id = ${userId}`);
    if (g.waiver && !u?.emergency && !b.emergencia) throw new DomainError('EMERGENCIA', 'Indica um contacto de emergência.');
    if (u?.birth_date && g.min_age) {
      const age = (Date.parse(this.today()) - Date.parse(u.birth_date)) / (365.25 * 86_400_000);
      if (age < g.min_age) throw forbidden(`Este grupo é para quem tem ${g.min_age} anos ou mais.`);
    }
    if (g.member_limit) {
      const c = await one<{ n: number }>(this.db, sql`SELECT count(*)::int AS n FROM group_members WHERE group_id = ${id} AND status = 'activo'`);
      if ((c?.n ?? 0) >= g.member_limit) throw conflict('GRUPO_CHEIO', 'O grupo está cheio.');
    }
    if (g.entry === 'convite') throw forbidden('Este grupo é só por convite.');
    const status = g.entry === 'aprovacao' ? 'pendente' : 'activo';
    const until = g.free_weeks ? addDays(this.today(), g.free_weeks * 7) : null;
    await this.db.execute(sql`
      INSERT INTO group_members (group_id, user_id, status, rules_version, paid_until, message) VALUES (${id}, ${userId}, ${status}, ${b.aceitaRegulamento ? g.rules_version : 0}, ${until}::date, ${b.mensagem ?? null})
      ON CONFLICT (group_id, user_id) DO UPDATE SET rules_version = EXCLUDED.rules_version, message = EXCLUDED.message`);
    const name = (await one<{ name: string }>(this.db, sql`SELECT name FROM users WHERE id = ${userId}`))?.name;
    const staff = await rows<{ user_id: string }>(this.db, sql`SELECT user_id FROM group_members WHERE group_id = ${id} AND role IN ('dono', 'admin', 'capitao') AND status = 'activo'`);
    for (const s of staff) await this.notify.send(this.db, s.user_id, { kind: 'pedido_grupo', title: status === 'pendente' ? `${name} quer entrar em ${g.name}` : `${name} entrou em ${g.name}`, link: `/grupo-membros?id=${id}` });
    return { estado: status, gratisAte: until };
  }

  /** EX1 · Explorar grupos perto: nome, cidade ou modalidade, distância, grátis e madrugada. */
  async explore(userId: string, q: { q?: string; modalidade?: string; lat?: number; lng?: number; km: number; gratis?: boolean; madrugada?: boolean }) {
    const term = `%${(q.q ?? '').trim().toLowerCase()}%`;
    const list = await rows<GroupRow & { n: number; mine: string | null }>(this.db, sql`
      SELECT g.*, (SELECT count(*)::int FROM group_members m WHERE m.group_id = g.id AND m.status = 'activo') AS n,
        (SELECT status FROM group_members m WHERE m.group_id = g.id AND m.user_id = ${userId}) AS mine
      FROM ${run.groups} g
      WHERE NOT g.private AND g.entry <> 'convite'
        AND (lower(g.name || ' ' || coalesce(g.city, '') || ' ' || g.sport) LIKE ${term})
      ORDER BY n DESC LIMIT 200`);
    const out = [];
    for (const g of list) {
      if (q.modalidade && g.sport !== q.modalidade) continue;
      if (q.gratis && g.fee_kz > 0) continue;
      if (q.madrugada && !g.schedules.some((s) => s.hora < '07:00')) continue;
      const km = q.lat != null && q.lng != null && g.lat != null && g.lng != null ? haversine(q.lat, q.lng, g.lat, g.lng) / 1000 : null;
      if (km != null && km > q.km) continue;
      out.push({
        id: g.id,
        nome: g.name,
        modalidade: g.sport,
        cidade: g.city,
        entrada: g.entry,
        membros: g.n,
        aKm: km == null ? null : Math.round(km * 10) / 10,
        horarios: g.schedules.map((s) => `${s.dia} ${s.hora}`).join(', '),
        quotaKz: g.fee_kz,
        ritmos: g.pace_groups.length ? `${g.pace_groups[0]!.de}–${g.pace_groups[g.pace_groups.length - 1]!.ate} /km` : 'todos os ritmos',
        eu: g.mine,
      });
    }
    out.sort((a, b) => (a.aKm ?? 999) - (b.aKm ?? 999));
    // EV6: sem resultados no raio, diz quantos há um pouco mais longe.
    let maisLonge: { km: number; grupo: string; membros: number } | null = null;
    if (!out.length && q.lat != null && q.lng != null) {
      const far = list.filter((g) => g.lat != null && (!q.modalidade || g.sport === q.modalidade)).map((g) => ({ g, km: haversine(q.lat!, q.lng!, g.lat!, g.lng!) / 1000 })).sort((a, b) => a.km - b.km)[0];
      if (far) maisLonge = { km: Math.ceil(far.km / 5) * 5, grupo: far.g.name, membros: far.g.n };
    }
    return { lista: out.slice(0, 60), maisLonge };
  }

  /** FU3C · Convidar amigos para o grupo: recebem o aviso e entram pelo FU4. */
  async invite(userId: string, id: string, ids: string[]) {
    const { g } = await this.member(this.db, id, userId);
    const me = (await one<{ name: string }>(this.db, sql`SELECT name FROM users WHERE id = ${userId}`))?.name ?? 'Alguém';
    let n = 0;
    for (const other of [...new Set(ids)]) {
      if (other === userId || (await one(this.db, sql`SELECT 1 FROM group_members WHERE group_id = ${id} AND user_id = ${other}`))) continue;
      if (!(await one(this.db, sql`SELECT 1 FROM users WHERE id = ${other}`))) continue;
      await this.notify.send(this.db, other, { kind: 'grupo', title: `${me} convidou-te para ${g.name}`, link: `/grupo?id=${id}` });
      n++;
    }
    return { convidados: n };
  }

  /* ─────────────────────────── membros (GR6, GR6B) ─────────────────────────── */

  async people(userId: string, id: string, filtro: 'todos' | 'atraso' | 'capitaes' | 'novos' | 'inactivos', q?: string) {
    const { g, role } = await this.member(this.db, id, userId);
    const today = this.today();
    const list = await rows<{ user_id: string; name: string; username: string | null; color: string; photo: string | null; role: string; pace_group: string | null; paid_until: string | null; exempt: string | null; created_at: string; suspended_until: string | null; last: string | null; month: number }>(this.db, sql`
      SELECT m.user_id, u.name, u.username, u.color, u.photo, m.role, m.pace_group, m.paid_until::text, m.exempt, m.created_at, m.suspended_until,
        (SELECT max(a.day)::text FROM ${run.activities} a WHERE a.user_id = m.user_id) AS last,
        (SELECT count(*)::int FROM ${run.activities} a WHERE a.user_id = m.user_id AND a.day >= date_trunc('month', ${today}::date)) AS month
      FROM group_members m JOIN users u ON u.id = m.user_id
      WHERE m.group_id = ${id} AND m.status = 'activo' AND (${q ?? ''} = '' OR lower(u.name || ' ' || coalesce(u.username, '')) LIKE ${`%${(q ?? '').toLowerCase().replace(/^@/, '')}%`})
      ORDER BY CASE m.role WHEN 'dono' THEN 0 WHEN 'admin' THEN 1 WHEN 'tesoureiro' THEN 2 WHEN 'capitao' THEN 3 WHEN 'treinador' THEN 4 ELSE 5 END, u.name`);
    const quotas = g.fee_kz > 0 && { ...MODULE_DEFAULTS, ...g.modules }.quotas;
    const late = (m: (typeof list)[number]) => quotas && !m.exempt && m.role !== 'dono' && (!m.paid_until || m.paid_until < today);
    const owed = (m: (typeof list)[number]) => (late(m) ? Math.max(1, monthsBetween(m.paid_until ?? m.created_at.slice?.(0, 10) ?? today, today)) : 0);
    const inactive = (m: (typeof list)[number]) => !m.last || (Date.parse(today) - Date.parse(m.last)) / 86_400_000 >= 21;
    const isNew = (m: (typeof list)[number]) => (Date.parse(today) - new Date(m.created_at).getTime()) / 86_400_000 <= 30;
    const pick = list.filter((m) => (filtro === 'atraso' ? late(m) : filtro === 'capitaes' ? m.role === 'capitao' : filtro === 'novos' ? isNew(m) : filtro === 'inactivos' ? inactive(m) : true));
    const canSeeMoney = can(role, 'caixa', g.permissions) || can(role, 'cobrar', g.permissions);
    const pend = await one<{ n: number }>(this.db, sql`SELECT count(*)::int AS n FROM group_members WHERE group_id = ${id} AND status = 'pendente'`);
    return {
      contagem: { todos: list.length, atraso: list.filter(late).length, capitaes: list.filter((m) => m.role === 'capitao').length, novos: list.filter(isNew).length, inactivos: list.filter(inactive).length, pedidos: pend?.n ?? 0 },
      lista: pick.map((m) => {
        const k = owed(m);
        const sub =
          m.user_id === g.owner_id
            ? 'Fundador(a)'
            : m.role === 'tesoureiro'
              ? 'Gere a caixa'
              : canSeeMoney && late(m)
                ? `${k} quota${k > 1 ? 's' : ''} · ${kzs(k * g.fee_kz)}`
                : inactive(m)
                  ? `Sem correr há ${m.last ? Math.floor((Date.parse(today) - Date.parse(m.last)) / 86_400_000) : 30}+ dias`
                  : `${m.pace_group ? `Grupo ${m.pace_group} · ` : ''}${m.month} corridas este mês`;
        const tag = m.suspended_until && new Date(m.suspended_until) > this.clock.now() ? 'Suspenso' : m.role !== 'membro' ? ROLE_LABEL[m.role as keyof typeof ROLE_LABEL] : canSeeMoney && late(m) ? 'Atraso' : inactive(m) ? 'Inactivo' : quotas && canSeeMoney ? 'Em dia' : null;
        return { atletaId: m.user_id, nome: m.name, utilizador: m.username, cor: m.color, foto: m.photo, papel: m.role, sub, etiqueta: tag, eu: m.user_id === userId };
      }),
      podeGerir: can(role, 'gerir', g.permissions),
      podeCobrar: can(role, 'cobrar', g.permissions),
    };
  }

  /** GR6B · Um membro: desde quando, treinos, quotas em dívida e o que se pode fazer. */
  async person(userId: string, id: string, otherId: string) {
    const { g, role } = await this.member(this.db, id, userId);
    const m = await one<{ name: string; color: string; photo: string | null; role: string; pace_group: string | null; paid_until: string | null; exempt: string | null; created_at: string; suspended_until: string | null; acts: number }>(this.db, sql`
      SELECT u.name, u.color, u.photo, m.role, m.pace_group, m.paid_until::text, m.exempt, m.created_at, m.suspended_until,
        (SELECT count(*)::int FROM ${run.activities} a WHERE a.user_id = m.user_id AND a.started_at >= m.created_at) AS acts
      FROM group_members m JOIN users u ON u.id = m.user_id WHERE m.group_id = ${id} AND m.user_id = ${otherId} AND m.status = 'activo'`);
    if (!m) throw notFound('Membro');
    const today = this.today();
    const late = g.fee_kz > 0 && !m.exempt && (!m.paid_until || m.paid_until < today);
    const months = late ? Math.max(1, monthsBetween(m.paid_until ?? today, today)) : 0;
    const from = m.paid_until ? new Date(`${m.paid_until}T00:00:00Z`) : new Date(`${today}T00:00:00Z`);
    const names = Array.from({ length: months }, (_, i) => MONTHS[(from.getUTCMonth() + 1 + i) % 12]);
    return {
      atletaId: otherId,
      nome: m.name,
      cor: m.color,
      foto: m.photo,
      papel: m.role,
      desde: iso(m.created_at),
      treinos: m.acts,
      grupoRitmo: m.pace_group,
      gruposRitmo: g.pace_groups,
      quotas: late ? { meses: names, valorKz: months * g.fee_kz } : null,
      isento: m.exempt,
      suspensoAte: iso(m.suspended_until),
      podeGerir: can(role, 'gerir', g.permissions),
      podeCobrar: can(role, 'cobrar', g.permissions),
      podeIsentar: can(role, 'isentar', g.permissions),
      funcoes: GROUP_ROLES.filter((r) => r !== 'dono').map((r) => ({ papel: r, nome: ROLE_LABEL[r] })),
    };
  }

  async changePerson(userId: string, id: string, otherId: string, b: { papel?: string; grupoRitmo?: string | null; isentar?: string | null; perdoarMeses?: number; suspenderDias?: number; remover?: boolean }) {
    const g = await this.load(this.db, id);
    const role = await this.role(this.db, id, userId);
    const m = await one<{ role: string; paid_until: string | null }>(this.db, sql`SELECT role, paid_until::text FROM group_members WHERE group_id = ${id} AND user_id = ${otherId} AND status = 'activo'`);
    if (!m) throw notFound('Membro');
    if (m.role === 'dono' && otherId !== userId && (b.papel || b.remover || b.suspenderDias)) throw forbidden('Quem fundou o grupo continua admin.');
    const need = (p: Perm) => {
      if (!can(role, p, g.permissions)) throw forbidden('Não tens esta função no grupo.');
    };
    if (b.papel !== undefined) {
      need('gerir');
      if (!(GROUP_ROLES as readonly string[]).includes(b.papel) || b.papel === 'dono') throw new DomainError('PEDIDO_INVALIDO', 'Função desconhecida.');
      await this.db.execute(sql`UPDATE group_members SET role = ${b.papel} WHERE group_id = ${id} AND user_id = ${otherId}`);
    }
    if (b.grupoRitmo !== undefined) {
      if (!can(role, 'treinos', g.permissions)) need('gerir');
      await this.db.execute(sql`UPDATE group_members SET pace_group = ${b.grupoRitmo} WHERE group_id = ${id} AND user_id = ${otherId}`);
    }
    if (b.isentar !== undefined) {
      need('isentar');
      await this.db.execute(sql`UPDATE group_members SET exempt = ${b.isentar} WHERE group_id = ${id} AND user_id = ${otherId}`);
      await this.wallet.entry(this.db, `g:${id}`, 0, 'disponivel', 'isencao', `Isenção: ${b.isentar ?? 'retirada'}`, (await this.name(otherId)) ?? '');
    }
    if (b.perdoarMeses) {
      need('isentar');
      const base = m.paid_until && m.paid_until > this.today() ? m.paid_until : this.today();
      await this.db.execute(sql`UPDATE group_members SET paid_until = ${addMonths(base, b.perdoarMeses)}::date WHERE group_id = ${id} AND user_id = ${otherId}`);
      await this.wallet.entry(this.db, `g:${id}`, 0, 'disponivel', 'perdao', `Quota perdoada · ${b.perdoarMeses} mês(es)`, (await this.name(otherId)) ?? '');
    }
    if (b.suspenderDias) {
      need('gerir');
      await this.db.execute(sql`UPDATE group_members SET suspended_until = ${new Date(this.clock.now().getTime() + b.suspenderDias * 86_400_000).toISOString()} WHERE group_id = ${id} AND user_id = ${otherId}`);
      await this.notify.send(this.db, otherId, { kind: 'grupo', title: `Suspensão de ${b.suspenderDias} dias em ${g.name}`, body: 'Sais das corridas e do chat até lá.' });
    }
    if (b.remover) {
      need('gerir');
      await this.db.execute(sql`DELETE FROM group_members WHERE group_id = ${id} AND user_id = ${otherId}`);
      await this.notify.send(this.db, otherId, { kind: 'grupo', title: `Saíste de ${g.name}`, body: 'Um admin removeu-te do grupo.' });
      return { removido: true };
    }
    return this.person(userId, id, otherId);
  }

  private async name(id: string) {
    return (await one<{ name: string }>(this.db, sql`SELECT name FROM users WHERE id = ${id}`))?.name;
  }

  /* ──────────────────── funções, módulos e regulamento (GR6C, GR7, GR8) ──────────────────── */

  async roles(userId: string, id: string) {
    const { g, role } = await this.member(this.db, id, userId);
    const c = await rows<{ role: string; n: number; names: string[] }>(this.db, sql`
      SELECT m.role, count(*)::int AS n, (array_agg(split_part(u.name, ' ', 1) ORDER BY u.name))[1:3] AS names
      FROM group_members m JOIN users u ON u.id = m.user_id WHERE m.group_id = ${id} AND m.status = 'activo' GROUP BY m.role`);
    const count = (r: string) => c.filter((x) => (r === 'admin' ? ['dono', 'admin'].includes(x.role) : x.role === r)).reduce((s, x) => s + x.n, 0);
    const names = (r: string) => c.filter((x) => (r === 'admin' ? ['dono', 'admin'].includes(x.role) : x.role === r)).flatMap((x) => x.names);
    return {
      podeEditar: can(role, 'gerir', g.permissions),
      limiteFornecedoresKz: SUPPLIER_LIMIT_KZ,
      permissoes: PERMS,
      funcoes: (['admin', 'tesoureiro', 'capitao', 'treinador', 'membro'] as const).map((r) => ({ papel: r, nome: ROLE_LABEL[r], pessoas: count(r), nomes: names(r), permissoes: permsOf(r, g.permissions), base: r === 'admin' ? [...PERMS] : DEFAULT_PERMS[r] })),
    };
  }

  async setRole(userId: string, id: string, papel: string, permissoes: Perm[]) {
    const { g } = await this.require(this.db, id, userId, 'gerir');
    if (['dono', 'admin'].includes(papel)) throw new DomainError('PEDIDO_INVALIDO', 'O admin pode tudo.');
    await this.db.execute(sql`UPDATE groups SET permissions = ${JSON.stringify({ ...g.permissions, [papel]: permissoes })}::jsonb WHERE id = ${id}`);
    return this.roles(userId, id);
  }

  /** Passa a minha função a outra pessoa, com data de fim (férias, viagem). */
  async delegate(userId: string, id: string, otherId: string, until: string) {
    const role = await this.role(this.db, id, userId);
    if (!role || role === 'membro') throw forbidden('Não tens função para delegar.');
    if (new Date(until) <= this.clock.now()) throw new DomainError('DATA_INVALIDA', 'A data de fim tem de ser no futuro.');
    await this.db.execute(sql`UPDATE group_members SET delegation = ${JSON.stringify({ de: userId, papel: role === 'dono' ? 'admin' : role, ate: until })}::jsonb WHERE group_id = ${id} AND user_id = ${otherId} AND status = 'activo'`);
    await this.notify.send(this.db, otherId, { kind: 'grupo', title: `Tens a função de ${ROLE_LABEL[role as keyof typeof ROLE_LABEL]} até ${until.slice(0, 10)}`, link: `/grupo?id=${id}` });
    return this.roles(userId, id);
  }

  async modules(userId: string, id: string) {
    const { g, role } = await this.member(this.db, id, userId);
    return { podeEditar: can(role, 'gerir', g.permissions), modulos: { ...MODULE_DEFAULTS, ...g.modules }, quotaKz: g.fee_kz, horarios: g.schedules.length, ritmos: g.pace_groups.map((p) => p.nome) };
  }
  async setModules(userId: string, id: string, m: Record<string, boolean>) {
    await this.require(this.db, id, userId, 'gerir');
    const clean = Object.fromEntries(Object.entries(m).filter(([k]) => (MODULES as readonly string[]).includes(k)));
    await this.db.execute(sql`UPDATE groups SET modules = modules || ${JSON.stringify(clean)}::jsonb WHERE id = ${id}`);
    return this.modules(userId, id);
  }

  async rules(userId: string, id: string) {
    const g = await this.load(this.db, id);
    const me = await one<{ rules_version: number }>(this.db, sql`SELECT rules_version FROM group_members WHERE group_id = ${id} AND user_id = ${userId}`);
    const role = await this.role(this.db, id, userId);
    return { versao: g.rules_version, actualizado: iso(g.rules_at), regras: g.rules, aceite: me?.rules_version ?? 0, mudaram: g.rules_changed, podeEditar: can(role, 'gerir', g.permissions) };
  }
  async setRules(userId: string, id: string, list: { t: string; s: string }[]) {
    const { g } = await this.require(this.db, id, userId, 'gerir');
    const changed = list.map((r, i) => (JSON.stringify(r) !== JSON.stringify(g.rules[i]) ? i + 1 : 0)).filter(Boolean);
    await this.db.execute(sql`UPDATE groups SET rules = ${JSON.stringify(list)}::jsonb, rules_version = rules_version + 1, rules_changed = ${`{${changed.join(',')}}`}::int[], rules_at = ${this.clock.now().toISOString()} WHERE id = ${id}`);
    await this.db.execute(sql`UPDATE group_members SET rules_version = ${g.rules_version + 1} WHERE group_id = ${id} AND user_id = ${userId}`);
    const ms = await rows<{ user_id: string }>(this.db, sql`SELECT user_id FROM group_members WHERE group_id = ${id} AND status = 'activo' AND user_id <> ${userId}`);
    for (const m of ms) await this.notify.send(this.db, m.user_id, { kind: 'grupo', title: `${g.name}: regulamento novo`, body: changed.length ? `Mudam as regras ${changed.join(' e ')}.` : undefined, link: `/grupo-regulamento?id=${id}` });
    return this.rules(userId, id);
  }
  async acceptRules(userId: string, id: string) {
    const g = await this.load(this.db, id);
    await this.db.execute(sql`UPDATE group_members SET rules_version = ${g.rules_version} WHERE group_id = ${id} AND user_id = ${userId}`);
    return this.rules(userId, id);
  }

  /* ─────────────────────────── caixa e cobranças ─────────────────────────── */

  private async charges(ex: Exec, id: string) {
    return rows<ChargeRow & { paid: string; payers: number }>(ex, sql`
      SELECT r.id, r.group_id, r.owner_id, r.title, r.data, r.status, r.created_at,
        coalesce((SELECT sum(p.amount) FROM payments p WHERE p.purpose = 'cobranca' AND p.target_id = r.id AND p.status = 'confirmado'), 0) AS paid,
        (SELECT count(DISTINCT p.payer_id)::int FROM payments p WHERE p.purpose = 'cobranca' AND p.target_id = r.id AND p.status = 'confirmado') AS payers
      FROM ${run.rooms} r WHERE r.kind = 'cobranca' AND r.group_id = ${id} ORDER BY r.created_at DESC`);
  }

  /** GR5 · A caixa: saldo, entradas e saídas do mês, por receber, cobranças abertas e quotas em atraso. */
  async cash(userId: string, id: string) {
    const { g, role } = await this.member(this.db, id, userId);
    const modules = { ...MODULE_DEFAULTS, ...g.modules };
    if (!modules.caixaAberta && !can(role, 'caixa', g.permissions)) throw forbidden('A caixa deste grupo só é vista por quem a gere.');
    const owner: Owner = `g:${id}`;
    const bal = await this.wallet.balance(this.db, owner);
    const month = this.today().slice(0, 7) + '-01';
    const io = await one<{ inn: string; out: string }>(this.db, sql`
      SELECT coalesce(sum(amount) FILTER (WHERE amount > 0), 0) AS inn, coalesce(-sum(amount) FILTER (WHERE amount < 0), 0) AS out
      FROM wallet_entries WHERE owner = ${owner} AND status <> 'anulado' AND created_at >= ${month}::date`);
    const open = (await this.charges(this.db, id)).filter((c) => c.status === 'aberta');
    const people = await this.people(userId, id, 'atraso');
    const views = [];
    let due = 0;
    for (const c of open) {
      const v = await this.chargeSummary(this.db, g, c);
      due += v.porReceber;
      views.push(v);
    }
    return {
      grupo: g.name,
      saldo: bal.disponivel,
      cativo: bal.cativo,
      entrouMes: n(io?.inn),
      saiuMes: n(io?.out),
      porReceber: due,
      cobrancas: views,
      atraso: { n: people.contagem.atraso, valorKz: people.contagem.atraso * g.fee_kz },
      podeCobrar: can(role, 'cobrar', g.permissions),
      podeGerirCaixa: can(role, 'caixa', g.permissions),
    };
  }

  async cashCsv(userId: string, id: string) {
    const { g, role } = await this.member(this.db, id, userId);
    if (!can(role, 'caixa', g.permissions) && !{ ...MODULE_DEFAULTS, ...g.modules }.caixaAberta) throw forbidden();
    const list = await rows<{ created_at: string; title: string; sub: string; amount: string; ref: string }>(this.db, sql`
      SELECT created_at, title, sub, amount, ref FROM wallet_entries WHERE owner = ${`g:${id}`} AND status <> 'anulado' ORDER BY created_at`);
    const lines = [['Data', 'Movimento', 'Detalhe', 'Montante (Kz)', 'Referência'], ...list.map((x) => [iso(x.created_at)!.slice(0, 16).replace('T', ' '), x.title, x.sub, String(n(x.amount)), x.ref])];
    return lines.map((l) => l.map((c) => `"${c.replace(/"/g, '""')}"`).join(';')).join('\r\n');
  }

  private async chargeSummary(ex: Exec, g: GroupRow, c: ChargeRow & { paid: string; payers: number }) {
    const d = c.data;
    const paid = n(c.paid);
    if (d.tipo === 'quota') {
      const ms = await one<{ total: number; ok: number; ahead: number }>(ex, sql`
        SELECT count(*)::int AS total, count(*) FILTER (WHERE exempt IS NOT NULL OR paid_until >= ${endOfMonth(this.today())}::date OR role = 'dono')::int AS ok,
          count(*) FILTER (WHERE paid_until > ${endOfMonth(this.today())}::date)::int AS ahead
        FROM group_members WHERE group_id = ${g.id} AND status = 'activo'`);
      const target = (ms?.total ?? 0) * n(d.valorKz);
      return { id: c.id, tipo: 'quota', titulo: 'Quota mensal', sub: MONTHS[Number(this.today().slice(5, 7)) - 1], valorKz: n(d.valorKz), pago: (ms?.ok ?? 0) * n(d.valorKz), alvo: target, pessoas: `${ms?.ok ?? 0} de ${ms?.total ?? 0}`, extra: `${ms?.ahead ?? 0} adiantaram`, porReceber: Math.max(0, target - (ms?.ok ?? 0) * n(d.valorKz)), estado: c.status };
    }
    if (d.tipo === 'inscricao') {
      const who = (d.para as string[] | undefined)?.length ?? 0;
      const target = who * n(d.valorKz);
      return { id: c.id, tipo: 'inscricao', titulo: d.prova ?? c.title, sub: d.prazo ? `Fecha ${shortDate(d.prazo)}` : '', valorKz: n(d.valorKz), pago: paid, alvo: target, pessoas: `${c.payers} de ${who}`, extra: null, porReceber: Math.max(0, target - paid), estado: c.status };
    }
    if (d.tipo === 'compra') {
      const pieces = await one<{ q: number }>(ex, sql`SELECT coalesce(sum((p.data->>'quantidade')::int), 0)::int AS q FROM payments p WHERE p.purpose = 'cobranca' AND p.target_id = ${c.id} AND p.status = 'confirmado'`);
      return { id: c.id, tipo: 'compra', titulo: d.artigo ?? c.title, sub: (pieces?.q ?? 0) >= n(d.minimo) ? 'Mínimo atingido' : `Mínimo ${d.minimo} peças`, valorKz: n(d.precoKz), pago: paid, alvo: n(d.minimo) * n(d.precoKz), pessoas: `${pieces?.q ?? 0} de ${d.minimo} peças`, extra: null, porReceber: 0, estado: c.status };
    }
    return { id: c.id, tipo: 'meta', titulo: d.objectivo ?? c.title, sub: `${c.payers} deram`, valorKz: n(d.metaKz), pago: paid, alvo: n(d.metaKz), pessoas: `${Math.round((paid / Math.max(1, n(d.metaKz))) * 100)}%`, extra: null, porReceber: 0, estado: c.status };
  }

  /** GR4 · Nova cobrança: quota, inscrição, compra ou meta. A taxa de 1,5% é paga pelo grupo. */
  async createCharge(userId: string, id: string, b: Record<string, any> & { tipo: 'quota' | 'inscricao' | 'compra' | 'meta' }) {
    const { g } = await this.require(this.db, id, userId, 'cobrar');
    if (b.tipo === 'quota') {
      const old = await one<{ id: string }>(this.db, sql`SELECT id FROM ${run.rooms} rooms WHERE kind = 'cobranca' AND group_id = ${id} AND status = 'aberta' AND data->>'tipo' = 'quota'`);
      const data = { tipo: 'quota', valorKz: b.valorKz, dia: b.dia ?? 5, ciclo: b.ciclo ?? 'mensal', adiantarAte: 12, multaKz: b.multaKz ?? 0, multaDia: b.multaDia ?? 10, suspenderDias: b.suspenderDias ?? 30, isencoes: b.isencoes ?? {}, semanasGratis: b.semanasGratis ?? 0 };
      if (old) await this.db.execute(sql`UPDATE rooms SET data = ${JSON.stringify(data)}::jsonb, updated_at = now() WHERE id = ${old.id}`);
      else await this.db.execute(sql`INSERT INTO rooms (id, kind, owner_id, group_id, title, data, status, visibility) VALUES (${uuidv7()}, 'cobranca', ${userId}, ${id}, 'Quota mensal', ${JSON.stringify(data)}::jsonb, 'aberta', 'grupo')`);
      await this.db.execute(sql`UPDATE groups SET fee_kz = ${b.valorKz}, free_weeks = ${b.semanasGratis ?? g.free_weeks}, modules = modules || '{"quotas": true}'::jsonb WHERE id = ${id}`);
      // Quem tem papel isento por regra (capitães) fica isento.
      if (b.isencoes?.capitaes) await this.db.execute(sql`UPDATE group_members SET exempt = coalesce(exempt, 'capitao') WHERE group_id = ${id} AND role = 'capitao'`);
      return this.cash(userId, id);
    }
    const title = b.tipo === 'inscricao' ? String(b.prova) : b.tipo === 'compra' ? String(b.artigo) : String(b.objectivo);
    let para: string[] | undefined;
    if (b.tipo === 'inscricao') {
      const all = await rows<{ user_id: string }>(this.db, sql`SELECT user_id FROM group_members WHERE group_id = ${id} AND status = 'activo'`);
      para = b.para === 'escolher' && Array.isArray(b.atletas) ? (b.atletas as string[]).filter((x) => all.some((a) => a.user_id === x)) : all.map((a) => a.user_id);
    }
    const cid = uuidv7();
    await this.db.execute(sql`
      INSERT INTO rooms (id, kind, owner_id, group_id, title, data, status, visibility, starts_at)
      VALUES (${cid}, 'cobranca', ${userId}, ${id}, ${title}, ${JSON.stringify({ ...b, ...(para ? { para } : {}), ...(b.tipo === 'compra' ? { estadoCompra: 'aberta' } : {}) })}::jsonb, 'aberta', 'grupo', ${b.prazo ?? b.fecha ?? b.ate ?? null})`);
    const targets = para ?? (await rows<{ user_id: string }>(this.db, sql`SELECT user_id FROM group_members WHERE group_id = ${id} AND status = 'activo'`)).map((x) => x.user_id);
    for (const t of targets.filter((x) => x !== userId))
      await this.notify.send(this.db, t, { kind: 'cobranca', title: `${g.name}: ${b.tipo === 'meta' ? 'nova meta' : b.tipo === 'compra' ? 'encomenda aberta' : 'nova cobrança'}`, body: `${title}${b.valorKz ? ` · ${kzs(b.valorKz)}` : b.precoKz ? ` · ${kzs(b.precoKz)}` : ''}`, link: `/grupo-cobranca?id=${cid}` });
    await this.db.execute(sql`INSERT INTO messages (id, conv, author_id, kind, body, data) VALUES (${uuidv7()}, ${`grupo:${id}`}, ${userId}, 'cobranca', ${title}, ${JSON.stringify({ cobrancaId: cid, tipo: b.tipo, valorKz: b.valorKz ?? b.precoKz ?? b.metaKz })}::jsonb)`);
    return this.charge(userId, cid);
  }

  /** GR5D / GR5M / GR5C / GR5Q · O detalhe de uma cobrança, com quem pagou e quem falta. */
  async charge(userId: string, cid: string) {
    const c = await one<ChargeRow>(this.db, sql`SELECT id, group_id, owner_id, title, data, status, created_at FROM ${run.rooms} rooms WHERE id = ${cid} AND kind = 'cobranca'`);
    if (!c?.group_id) throw notFound('Cobrança');
    const { g, role } = await this.member(this.db, c.group_id, userId);
    const d = c.data;
    const pays = await rows<{ payer_id: string; name: string; color: string; amount: string; method: string; confirmed_at: string; data: Record<string, any> }>(this.db, sql`
      SELECT p.payer_id, u.name, u.color, p.amount, p.method, p.confirmed_at, p.data FROM payments p JOIN users u ON u.id = p.payer_id
      WHERE p.purpose = 'cobranca' AND p.target_id = ${cid} AND p.status = 'confirmado' ORDER BY p.confirmed_at DESC`);
    const total = pays.reduce((s, p) => s + n(p.amount), 0);
    const manager = can(role, 'cobrar', g.permissions);
    const base = { id: cid, grupoId: g.id, grupo: g.name, tipo: d.tipo, titulo: c.title, estado: c.status, dados: d, recebido: total, podeGerir: manager, taxaPct: MONEY.feeGroup * 100, taxaKz: Math.round(total * MONEY.feeGroup) };
    if (d.tipo === 'inscricao') {
      const para = (d.para as string[]) ?? [];
      const people = await rows<{ id: string; name: string; color: string }>(this.db, sql`SELECT id, name, color FROM users WHERE id = ANY(${`{${para.join(',')}}`}::uuid[]) ORDER BY name`);
      const byUser = new Map<string, number>();
      for (const p of pays) byUser.set(p.payer_id, (byUser.get(p.payer_id) ?? 0) + n(p.amount));
      const refunded = await rows<{ beneficiary_id: string }>(this.db, sql`SELECT beneficiary_id FROM holds WHERE scope = 'cobranca' AND scope_id = ${cid} AND status = 'devolvido'`);
      const lista = people.map((u) => {
        const paidBy = byUser.get(u.id) ?? 0;
        const p = pays.find((x) => x.payer_id === u.id);
        const state = refunded.some((r) => r.beneficiary_id === u.id) ? 'devolvido' : paidBy >= n(d.valorKz) ? (d.enviadas as string[] | undefined)?.includes(u.id) ? 'inscrito' : 'pago' : paidBy > 0 ? 'parcial' : 'falta';
        return { atletaId: u.id, nome: u.name, cor: u.color, estado: state, pago: paidBy, metodo: p?.method ?? null, em: iso(p?.confirmed_at) };
      });
      return { ...base, alvo: para.length * n(d.valorKz), pagaram: lista.filter((x) => ['pago', 'inscrito'].includes(x.estado)).length, falta: lista.filter((x) => ['falta', 'parcial'].includes(x.estado)).length, lista, enviadas: (d.enviadas as string[] | undefined)?.length ?? 0 };
    }
    if (d.tipo === 'meta') {
      return {
        ...base,
        alvo: n(d.metaKz),
        contribuiram: new Set(pays.map((p) => p.payer_id)).size,
        falta: Math.max(0, n(d.metaKz) - total),
        ultimas: pays.slice(0, 10).map((p) => ({ nome: d.mostrarNomes === false || p.data?.anonimo ? 'Anónimo' : p.name, cor: p.color, valor: n(p.amount), em: iso(p.confirmed_at) })),
      };
    }
    if (d.tipo === 'compra') {
      const sizes: Record<string, number> = {};
      for (const p of pays) sizes[p.data?.tamanho ?? '—'] = (sizes[p.data?.tamanho ?? '—'] ?? 0) + n(p.data?.quantidade ?? 1);
      const members = manager ? await rows<{ user_id: string; name: string; color: string }>(this.db, sql`SELECT m.user_id, u.name, u.color FROM group_members m JOIN users u ON u.id = m.user_id WHERE m.group_id = ${g.id} AND m.status = 'activo' ORDER BY u.name`) : [];
      const held = await this.wallet.heldTotal(this.db, 'cobranca', cid);
      return {
        ...base,
        pecas: Object.values(sizes).reduce((s, x) => s + x, 0),
        porTamanho: sizes,
        cativo: held.total,
        lista: pays.map((p) => ({ atletaId: p.payer_id, nome: p.name, cor: p.color, tamanho: p.data?.tamanho ?? null, quantidade: n(p.data?.quantidade ?? 1), estado: 'pago', em: iso(p.confirmed_at) })).concat(members.filter((m) => !pays.some((p) => p.payer_id === m.user_id)).slice(0, 30).map((m) => ({ atletaId: m.user_id, nome: m.name, cor: m.color, tamanho: null, quantidade: 0, estado: 'falta', em: null }))),
      };
    }
    // Quota: em atraso, pagaram, adiantados e isentos.
    const ms = await rows<{ user_id: string; name: string; color: string; paid_until: string | null; exempt: string | null; created_at: string; role: string }>(this.db, sql`
      SELECT m.user_id, u.name, u.color, m.paid_until::text, m.exempt, m.created_at, m.role FROM group_members m JOIN users u ON u.id = m.user_id WHERE m.group_id = ${g.id} AND m.status = 'activo' ORDER BY u.name`);
    const eom = endOfMonth(this.today());
    const today = this.today();
    const view = (m: (typeof ms)[number]) => {
      const months = !m.paid_until || m.paid_until < today ? Math.max(1, monthsBetween(m.paid_until ?? today, today)) : 0;
      const fine = months && n(d.multaKz) && Number(today.slice(8, 10)) > n(d.multaDia) ? n(d.multaKz) : 0;
      return { atletaId: m.user_id, nome: m.name, cor: m.color, pagaAte: m.paid_until, isento: m.exempt, meses: months, devidoKz: months * n(d.valorKz) + fine, multaKz: fine };
    };
    const all = ms.map(view);
    return {
      ...base,
      mes: MONTHS[Number(today.slice(5, 7)) - 1],
      emAtraso: all.filter((m) => !m.isento && m.meses > 0 && ms.find((x) => x.user_id === m.atletaId)?.role !== 'dono'),
      pagaram: all.filter((m) => !m.isento && m.pagaAte && m.pagaAte >= eom),
      adiantados: all.filter((m) => !m.isento && m.pagaAte && m.pagaAte > eom),
      isentos: all.filter((m) => m.isento),
      alvo: ms.length * n(d.valorKz),
    };
  }

  /** GR5B · A minha quota: paga até, próxima, adiantar com desconto e histórico. */
  async myQuota(userId: string, id: string) {
    const { g } = await this.member(this.db, id, userId);
    const m = await one<{ paid_until: string | null; exempt: string | null }>(this.db, sql`SELECT paid_until::text, exempt FROM group_members WHERE group_id = ${id} AND user_id = ${userId}`);
    const q = await one<{ id: string; data: Record<string, any> }>(this.db, sql`SELECT id, data FROM ${run.rooms} rooms WHERE kind = 'cobranca' AND group_id = ${id} AND status = 'aberta' AND data->>'tipo' = 'quota'`);
    const fee = g.fee_kz;
    const today = this.today();
    const until = m?.paid_until ?? null;
    const history = q
      ? await rows<{ confirmed_at: string; amount: string; method: string; data: Record<string, any> }>(this.db, sql`
        SELECT confirmed_at, amount, method, data FROM payments WHERE payer_id = ${userId} AND purpose = 'cobranca' AND target_id = ${q.id} AND status = 'confirmado' ORDER BY confirmed_at DESC LIMIT 12`)
      : [];
    const base = until && until >= today ? until : today;
    return {
      cobrancaId: q?.id ?? null,
      valorKz: fee,
      pagaAte: until,
      proxima: until ? addDays(until, 1) : today,
      emDia: !!m?.exempt || (!!until && until >= today),
      isento: m?.exempt ?? null,
      opcoes: [1, 3, 6, 12].map((k) => {
        const gross = k * fee;
        const disc = Math.round(gross * discountFor(k));
        return { meses: k, bruto: gross, desconto: disc, descontoPct: discountFor(k) * 100, total: gross - disc, ficaPagaAte: endOfMonth(addMonths(base, k - (until && until >= today ? 0 : 1))) };
      }),
      historico: history.map((h) => ({ em: iso(h.confirmed_at), valor: n(h.amount), metodo: h.method, meses: n(h.data?.meses ?? 1) })),
    };
  }

  /* ─────────────────────────── pagamentos ─────────────────────────── */

  private async quote(userId: string, cid: string | null, b: Record<string, any>) {
    if (!cid) throw new DomainError('PEDIDO_INVALIDO', 'Falta a cobrança.');
    const c = await one<ChargeRow>(this.db, sql`SELECT id, group_id, owner_id, title, data, status, created_at FROM ${run.rooms} rooms WHERE id = ${cid} AND kind = 'cobranca'`);
    if (!c?.group_id) throw notFound('Cobrança');
    if (c.status !== 'aberta') throw conflict('COBRANCA_FECHADA', 'Esta cobrança já fechou.');
    const g = await this.load(this.db, c.group_id);
    const isMember = await this.role(this.db, g.id, userId);
    if (!isMember) throw forbidden('Só os membros do grupo pagam.');
    const d = c.data;
    if (d.tipo === 'quota') {
      const months = Math.min(12, Math.max(1, Math.round(Number(b.meses ?? 1))));
      const gross = months * g.fee_kz;
      return { amount: gross - Math.round(gross * discountFor(months)), label: `Quota · ${months} ${months === 1 ? 'mês' : 'meses'}`, beneficiaries: [userId], data: { meses: months } };
    }
    if (d.tipo === 'inscricao') {
      if (!(d.para as string[]).includes(userId)) throw forbidden('Esta inscrição não é para ti.');
      const done = await one<{ s: string }>(this.db, sql`SELECT coalesce(sum(amount), 0) AS s FROM payments WHERE purpose = 'cobranca' AND target_id = ${cid} AND payer_id = ${userId} AND status = 'confirmado'`);
      const left = n(d.valorKz) - n(done?.s);
      if (left <= 0) throw conflict('JA_PAGO', 'Já pagaste esta inscrição.');
      return { amount: left, label: `${c.title} · inscrição`, beneficiaries: [userId] };
    }
    if (d.tipo === 'compra') {
      const qty = Math.min(10, Math.max(1, Math.round(Number(b.quantidade ?? 1))));
      if (Array.isArray(d.tamanhos) && d.tamanhos.length && !d.tamanhos.includes(b.tamanho)) throw new DomainError('TAMANHO', 'Escolhe o tamanho.');
      return { amount: qty * n(d.precoKz), label: `${c.title}${b.tamanho ? ` · ${b.tamanho}` : ''}`, beneficiaries: [userId], data: { tamanho: b.tamanho ?? null, quantidade: qty } };
    }
    const value = Math.round(Number(b.valor ?? d.sugeridaKz ?? 0));
    if (d.contribuicao === 'fixa' && value !== n(d.fixaKz ?? d.sugeridaKz)) throw new DomainError('VALOR_INVALIDO', `A contribuição é de ${kzs(n(d.fixaKz ?? d.sugeridaKz))}.`);
    if (value < 100) throw new DomainError('VALOR_INVALIDO', 'Contribui pelo menos 100 Kz.');
    return { amount: value, label: `${c.title} · contribuição`, beneficiaries: [userId], data: { anonimo: !b.mostrarNome } };
  }

  private async paid(ex: Exec, p: { id: string; payerId: string; targetId: string | null; amount: number; method: string; data: Record<string, any>; label: string }) {
    const c = (await one<ChargeRow>(ex, sql`SELECT id, group_id, owner_id, title, data, status, created_at FROM ${run.rooms} rooms WHERE id = ${p.targetId}`))!;
    const gid = c.group_id!;
    const owner: Owner = `g:${gid}`;
    const who = (await one<{ name: string }>(ex, sql`SELECT name FROM users WHERE id = ${p.payerId}`))?.name ?? '';
    const fee = Math.round(p.amount * MONEY.feeGroup);
    if (c.data.tipo === 'compra' || c.data.tipo === 'meta') {
      // Fica cativo até à entrega (compra) ou até a meta ser atingida.
      await this.wallet.hold(ex, { paymentId: p.id, payerOwner: `u:${p.payerId}`, beneficiaryId: p.payerId, scope: 'cobranca', scopeId: c.id, amount: p.amount, data: c.data.tipo === 'compra' ? { entrega: c.data.entrega ?? null } : {} });
      if (c.data.tipo === 'meta') {
        const held = await this.wallet.heldTotal(ex, 'cobranca', c.id);
        const total = held.total;
        if (total >= n(c.data.metaKz)) await this.closeGoal(ex, c, true);
      }
      return;
    }
    await this.wallet.entry(ex, owner, p.amount, 'disponivel', 'cobranca', c.data.tipo === 'quota' ? 'Quota' : c.title, `${who}${p.data.meses ? ` · ${p.data.meses} mês(es)` : ''}`, { paymentId: p.id });
    if (fee) await this.wallet.entry(ex, owner, -fee, 'disponivel', 'taxa', 'Taxa MUNTU 1,5%', c.title, { paymentId: p.id });
    if (c.data.tipo === 'quota') {
      const m = await one<{ paid_until: string | null }>(ex, sql`SELECT paid_until::text FROM group_members WHERE group_id = ${gid} AND user_id = ${p.payerId}`);
      const today = this.today();
      const months = n(p.data.meses ?? 1);
      const until = m?.paid_until && m.paid_until >= today ? endOfMonth(addMonths(m.paid_until, months)) : endOfMonth(addMonths(today, months - 1));
      await ex.execute(sql`UPDATE group_members SET paid_until = ${until}::date, suspended_until = NULL WHERE group_id = ${gid} AND user_id = ${p.payerId}`);
    }
  }

  /** Meta: atingida → entra na caixa; falhada → devolve ou fica na caixa, como o admin escolheu. */
  private async closeGoal(ex: Exec, c: ChargeRow, reached: boolean) {
    const owner: Owner = `g:${c.group_id}`;
    if (reached || c.data.seFalhar === 'caixa') {
      const total = await this.wallet.releaseHolds(ex, 'cobranca', c.id);
      if (total) {
        await this.wallet.entry(ex, owner, total, 'disponivel', 'meta', `Meta: ${c.title}`, reached ? 'Atingida' : 'Fechada');
        await this.wallet.entry(ex, owner, -Math.round(total * MONEY.feeGroup), 'disponivel', 'taxa', 'Taxa MUNTU 1,5%', c.title);
      }
    } else await this.wallet.refund(ex, 'cobranca', c.id, `Meta não atingida: ${c.title}`);
    await ex.execute(sql`UPDATE rooms SET status = 'terminada', data = data || ${JSON.stringify({ fechadaEm: this.clock.now().toISOString(), atingida: reached })}::jsonb WHERE id = ${c.id}`);
  }

  private async chargeFor(userId: string, cid: string, perm: Perm) {
    const c = await one<ChargeRow>(this.db, sql`SELECT id, group_id, owner_id, title, data, status, created_at FROM ${run.rooms} rooms WHERE id = ${cid} AND kind = 'cobranca'`);
    if (!c?.group_id) throw notFound('Cobrança');
    const { g } = await this.require(this.db, c.group_id, userId, perm);
    return { c, g };
  }

  /** Lembrar por SMS e aviso quem falta pagar. */
  async remindCharge(userId: string, cid: string) {
    const { c, g } = await this.chargeFor(userId, cid, 'cobrar');
    const detail: any = await this.charge(userId, cid);
    const targets: string[] =
      c.data.tipo === 'quota' ? detail.emAtraso.map((m: any) => m.atletaId) : c.data.tipo === 'inscricao' ? detail.lista.filter((x: any) => ['falta', 'parcial'].includes(x.estado)).map((x: any) => x.atletaId) : detail.lista?.filter((x: any) => x.estado === 'falta').map((x: any) => x.atletaId) ?? [];
    for (const t of targets) {
      await this.notify.send(this.db, t, { kind: 'cobranca', title: `${g.name}: falta pagar`, body: c.title, link: c.data.tipo === 'quota' ? `/grupo-quota?id=${g.id}` : `/grupo-cobranca?id=${cid}`, dedupeKey: `lembrar:${cid}:${t}:${this.today()}` });
      const u = await one<{ phone: string }>(this.db, sql`SELECT phone FROM users WHERE id = ${t}`);
      await this.outbox.enqueue(this.db, 'sms', u!.phone, 'lembrete_cobranca', { texto: `MUNTU · ${g.name}: falta pagar ${c.title}.` }, { dedupeKey: `sms-lembrar:${cid}:${t}:${this.today()}` });
    }
    return { lembrados: targets.length };
  }

  /** Inscrição: fecha e envia nome, BI e tamanho de quem pagou à organização da prova. */
  async closeCharge(userId: string, cid: string) {
    const { c } = await this.chargeFor(userId, cid, 'cobrar');
    if (c.data.tipo === 'meta') {
      const held = await this.wallet.heldTotal(this.db, 'cobranca', cid);
      await this.database.tx((tx) => this.closeGoal(tx, c, held.total >= n(c.data.metaKz)));
      return this.charge(userId, cid);
    }
    if (c.data.tipo === 'compra') {
      const pieces = await one<{ q: number }>(this.db, sql`SELECT coalesce(sum((data->>'quantidade')::int), 0)::int AS q FROM payments WHERE purpose = 'cobranca' AND target_id = ${cid} AND status = 'confirmado'`);
      if ((pieces?.q ?? 0) < n(c.data.minimo)) {
        await this.database.tx(async (tx) => {
          await this.wallet.refund(tx, 'cobranca', cid, `Encomenda sem mínimo: ${c.title}`);
          await tx.execute(sql`UPDATE rooms SET status = 'cancelada', data = data || '{"estadoCompra": "cancelada"}'::jsonb WHERE id = ${cid}`);
        });
      } else await this.db.execute(sql`UPDATE rooms SET data = data || '{"estadoCompra": "fechada"}'::jsonb WHERE id = ${cid}`);
      return this.charge(userId, cid);
    }
    const payers = await rows<{ payer_id: string }>(this.db, sql`SELECT DISTINCT payer_id FROM payments WHERE purpose = 'cobranca' AND target_id = ${cid} AND status = 'confirmado'`);
    await this.db.execute(sql`UPDATE rooms SET status = 'terminada', data = data || ${JSON.stringify({ enviadas: payers.map((p) => p.payer_id), enviadasEm: this.clock.now().toISOString() })}::jsonb WHERE id = ${cid}`);
    return this.charge(userId, cid);
  }

  /** Compra: muda o estado (produção, entrega) e, ao confirmar a entrega, paga ao fornecedor. */
  async purchaseStep(userId: string, cid: string, step: 'producao' | 'entrega' | 'entregue') {
    const { c, g } = await this.chargeFor(userId, cid, step === 'entregue' ? 'pagarFornecedores' : 'cobrar');
    if (c.data.tipo !== 'compra') throw new DomainError('PEDIDO_INVALIDO', 'Só as compras em grupo têm entrega.');
    await this.database.tx(async (tx) => {
      if (step === 'entregue') {
        const total = await this.wallet.releaseHolds(tx, 'cobranca', cid);
        const role = await this.role(tx, g.id, userId);
        if (total > SUPPLIER_LIMIT_KZ && !['dono', 'admin'].includes(role ?? '')) throw forbidden(`Acima de ${kzs(SUPPLIER_LIMIT_KZ)} só um admin paga ao fornecedor.`);
        await this.wallet.entry(tx, `g:${g.id}`, total, 'disponivel', 'compra', `Compra: ${c.title}`, 'Pagamentos dos membros');
        await this.wallet.entry(tx, `g:${g.id}`, -total, 'disponivel', 'fornecedor', `Pago a ${c.data.fornecedor ?? 'fornecedor'}`, c.title);
        await tx.execute(sql`UPDATE rooms SET status = 'terminada' WHERE id = ${cid}`);
      }
      await tx.execute(sql`UPDATE rooms SET data = data || ${JSON.stringify({ estadoCompra: step })}::jsonb WHERE id = ${cid}`);
    });
    return this.charge(userId, cid);
  }

  /** Quem desistiu de uma inscrição recebe de volta (GR5D "Devolvido"). */
  async refundCharge(userId: string, cid: string, otherId: string) {
    const { c, g } = await this.chargeFor(userId, cid, 'cobrar');
    const paid = await one<{ s: string }>(this.db, sql`SELECT coalesce(sum(amount), 0) AS s FROM payments WHERE purpose = 'cobranca' AND target_id = ${cid} AND payer_id = ${otherId} AND status = 'confirmado'`);
    const v = n(paid?.s);
    if (!v) throw notFound('Pagamento');
    await this.database.tx(async (tx) => {
      await this.wallet.debit(tx, `g:${g.id}`, v, 'devolucao', `Devolução: ${c.title}`, (await this.name(otherId)) ?? '');
      await this.wallet.entry(tx, `u:${otherId}`, v, 'disponivel', 'devolucao', 'Devolução', c.title);
      await this.wallet.hold(tx, { paymentId: null, payerOwner: `g:${g.id}`, beneficiaryId: otherId, scope: 'cobranca', scopeId: cid, amount: 0 });
      await tx.execute(sql`UPDATE holds SET status = 'devolvido' WHERE scope = 'cobranca' AND scope_id = ${cid} AND beneficiary_id = ${otherId}`);
    });
    return this.charge(userId, cid);
  }
}

function monthsBetween(from: string, to: string) {
  const a = new Date(`${from.slice(0, 10)}T00:00:00Z`);
  const b = new Date(`${to.slice(0, 10)}T00:00:00Z`);
  return (b.getUTCFullYear() - a.getUTCFullYear()) * 12 + (b.getUTCMonth() - a.getUTCMonth()) + (b.getUTCDate() >= a.getUTCDate() ? 0 : 0);
}
const shortDate = (s: string) => {
  const d = new Date(s);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
};
