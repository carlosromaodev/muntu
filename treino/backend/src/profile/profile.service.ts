import { Inject, Injectable } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { run, runNotice } from '../db/running.js';
import { Clock, luandaDate, weekStart } from '../common/clock.js';
import { DomainError } from '../common/errors.js';
import { uuidv7 } from '../common/ids.js';
import { DATABASE, one, rows, type Database } from '../db/database.js';
import { PointsService } from '../core/points.service.js';
import { calendar } from './calendar.js';
import { healthSummary, saveHealth, type HealthDay } from './health.js';
import { weekStreak } from '../domain/rules.js';
import { getUser, privacyOf, type Privacy } from './people.js';

/** Separadores das notificações (NT1). */
export const NOTICE_GROUPS: Record<'desafios' | 'grupo' | 'dinheiro', string[]> = {
  desafios: ['convite', 'sala', 'chase', 'corrida', 'estafeta', 'territorio'],
  grupo: ['grupo', 'pedido_grupo', 'pedido_grupo_decidido', 'alerta', 'cobranca', 'corrida_mapa'],
  dinheiro: ['dinheiro', 'cobranca', 'premio'],
};

/** As oito cores de território do guia de marca (A7). */
export const COLORS = ['#c8640c', '#2f6f8f', '#7a4f9a', '#4d8a5a', '#a8842a', '#b5536f', '#2f8f86', '#3f4f9a'] as const;

@Injectable()
export class ProfileService {
  constructor(
    @Inject(DATABASE) private readonly database: Database,
    private readonly clock: Clock,
    private readonly points: PointsService,
  ) {}

  async me(userId: string) {
    const ex = this.database.db;
    const u = await getUser(ex, userId);
    const z = await one(ex, sql`SELECT 1 FROM private_zones WHERE user_id = ${userId}`);
    const records = await rows<{ metric: string; seconds: number }>(ex, sql`SELECT metric, min(seconds)::int AS seconds FROM ${run.records} records WHERE user_id = ${userId} GROUP BY metric`);
    return {
      id: u.id,
      telefone: u.phone,
      nome: u.name,
      interesses: u.interests.includes(0) ? [0] : [],
      nivel: u.level,
      objectivoSemanal: u.week_goal,
      sexo: u.sex,
      anoNascimento: u.birth_year,
      cor: u.color,
      privacidade: privacyOf(u),
      avisos: { max3: true, silencio: true, ...u.notify },
      zonaPrivadaDefinida: !!z,
      marcas: Object.fromEntries(records.map((r) => [r.metric, r.seconds])),
      perfilCompleto: !!u.onboarded_at,
      utilizador: u.username,
      foto: u.photo,
      cidade: u.city,
      dataNascimento: u.birth_date ? isoDay(u.birth_date) : null,
      objectivo: u.goal && ['primeira_prova', 'baixar_tempos', 'saude'].includes(u.goal) ? u.goal : null,
      diasSemana: u.days_per_week ?? null,
      bio: u.bio ?? '',
      termosAceites: u.terms_version ?? null,
    };
  }

  async usernameFree(userId: string, name: string) {
    const n = name.trim().toLowerCase().replace(/^@/, '');
    if (!/^[a-z0-9._]{3,24}$/.test(n)) return { utilizador: n, livre: false, motivo: 'Usa 3 a 24 letras, números, ponto ou _.' };
    const taken = await one(this.database.db, sql`SELECT 1 FROM users WHERE lower(username) = ${n} AND id <> ${userId}`);
    if (!taken) return { utilizador: n, livre: true, motivo: null, sugestao: null };
    // Sugere o primeiro livre: nome2, nome3, … (até 99).
    const base = n.slice(0, 21);
    const like = await rows<{ u: string }>(this.database.db, sql`SELECT lower(username) AS u FROM users WHERE lower(username) LIKE ${base + '%'} AND id <> ${userId}`);
    const used = new Set(like.map((r) => r.u));
    let sugestao: string | null = null;
    for (let i = 2; i < 100 && !sugestao; i++) if (!used.has(`${base}${i}`)) sugestao = `${base}${i}`;
    return { utilizador: n, livre: false, motivo: 'Já está a ser usado.', sugestao };
  }

  async update(userId: string, p: { nome?: string; interesses?: number[]; nivel?: number; objectivoSemanal?: number; sexo?: 'f' | 'm' | null; anoNascimento?: number | null; cor?: string; marcas?: Record<string, number>; utilizador?: string | null; foto?: string | null; cidade?: string | null; dataNascimento?: string | null; objectivo?: string | null; diasSemana?: number | null; bio?: string }) {
    if (p.cor && !COLORS.includes(p.cor as (typeof COLORS)[number])) throw new DomainError('COR_INVALIDA', 'Escolhe uma das oito cores de território.');
    if (p.utilizador) {
      const free = await this.usernameFree(userId, p.utilizador);
      if (!free.livre) throw new DomainError('UTILIZADOR_OCUPADO', `@${free.utilizador}: ${free.motivo}`, 409);
    }
    if (p.dataNascimento) {
      const y = Number(p.dataNascimento.slice(0, 4));
      const d = new Date(`${p.dataNascimento}T00:00:00Z`);
      if (Number.isNaN(d.getTime()) || y < 1920 || y > 2020) throw new DomainError('DATA_INVALIDA', 'Escreve a data de nascimento como DD/MM/AAAA.');
      p.anoNascimento = y;
    }
    const now = this.clock.now();
    await this.database.tx(async (tx) => {
      const u = await getUser(tx, userId);
      await tx.execute(sql`
        UPDATE users SET
          name = ${p.nome ?? u.name},
          interests = ${`{${(p.interesses ?? u.interests).join(',')}}`}::smallint[],
          level = ${p.nivel ?? u.level},
          week_goal = ${p.objectivoSemanal ?? u.week_goal},
          sex = ${p.sexo === undefined ? u.sex : p.sexo},
          birth_year = ${p.anoNascimento === undefined ? u.birth_year : p.anoNascimento},
          color = ${p.cor ?? u.color},
          username = ${p.utilizador === undefined ? u.username : p.utilizador},
          photo = ${p.foto === undefined ? u.photo : p.foto},
          city = ${p.cidade === undefined ? u.city : p.cidade || null},
          birth_date = ${p.dataNascimento === undefined ? (u.birth_date ? isoDay(u.birth_date) : null) : p.dataNascimento}::date,
          goal = ${p.objectivo === undefined ? (u.goal ?? null) : p.objectivo},
          days_per_week = ${p.diasSemana === undefined ? (u.days_per_week ?? null) : p.diasSemana},
          bio = ${p.bio ?? u.bio ?? ''},
          onboarded_at = coalesce(onboarded_at, CASE WHEN ${p.nome ?? u.name} <> '' THEN ${now.toISOString()}::timestamptz END)
        WHERE id = ${userId}`);
      // Marcas declaradas no registo: servem para equilibrar Chase e Shadow, mas não são oficiais (RN-T06).
      for (const [metric, seconds] of Object.entries(p.marcas ?? {})) {
        const best = await one<{ s: number | null }>(tx, sql`SELECT min(seconds)::int AS s FROM ${run.records} records WHERE user_id = ${userId} AND metric = ${metric}`);
        if (best?.s == null || seconds < best.s)
          await tx.execute(sql`INSERT INTO records (id, user_id, metric, seconds, official, achieved_at) VALUES (${uuidv7()}, ${userId}, ${metric}, ${seconds}, false, ${now.toISOString()})`);
      }
    });
    return this.me(userId);
  }

  async setPrivacy(userId: string, p: Partial<Privacy>) {
    await this.database.db.execute(sql`UPDATE users SET privacy = privacy || ${JSON.stringify(p)}::jsonb WHERE id = ${userId}`);
    return this.me(userId);
  }

  async setNotify(userId: string, p: { max3?: boolean; silencio?: boolean }) {
    await this.database.db.execute(sql`UPDATE users SET notify = notify || ${JSON.stringify(p)}::jsonb WHERE id = ${userId}`);
    return this.me(userId);
  }

  /** A morada nunca volta nas respostas: só se diz que está definida (RN-T12). */
  async setPrivateZone(userId: string, lat: number, lng: number) {
    await this.database.db.execute(sql`
      INSERT INTO private_zones (user_id, lat, lng, updated_at) VALUES (${userId}, ${lat}, ${lng}, ${this.clock.now().toISOString()})
      ON CONFLICT (user_id) DO UPDATE SET lat = EXCLUDED.lat, lng = EXCLUDED.lng, updated_at = EXCLUDED.updated_at`);
    return { zonaPrivadaDefinida: true, raioM: 500 };
  }
  async clearPrivateZone(userId: string) {
    await this.database.db.execute(sql`DELETE FROM private_zones WHERE user_id = ${userId}`);
    return { zonaPrivadaDefinida: false };
  }

  healthSummary(userId: string) {
    return healthSummary(this.database.db, userId, luandaDate(this.clock.now()));
  }
  saveHealth(userId: string, days: HealthDay[], source: string) {
    return saveHealth(this.database.db, userId, days, source);
  }

  calendar(userId: string, days: number) {
    return calendar(this.database.db, userId, this.clock.now(), days);
  }

  /** N1 · Início: semana, sequência, território e pontos numa só chamada. */
  async home(userId: string) {
    const ex = this.database.db;
    const u = await getUser(ex, userId);
    const today = luandaDate(this.clock.now());
    const days = await rows<{ day: string }>(ex, sql`SELECT DISTINCT day::text AS day FROM ${run.activities} activities WHERE user_id = ${userId} AND day > ${today}::date - 400 ORDER BY day`);
    const ws = weekStart(today);
    const doneThisWeek = days.filter((d) => d.day >= ws).length;
    const terr = await one<{ area: number; cells: number }>(ex, sql`SELECT coalesce(sum(area_m2), 0)::float AS area, count(*)::int AS cells FROM ${run.cells} territory_cells WHERE owner_id = ${userId} AND season = ${today.slice(0, 7)}`);
    const unread = await one<{ n: number }>(ex, sql`SELECT count(*)::int AS n FROM notices n WHERE ${runNotice} AND user_id = ${userId} AND read_at IS NULL AND deliver_at <= ${this.clock.now().toISOString()}`);
    return {
      nome: u.name,
      semana: { objectivo: u.week_goal, feitos: Math.min(doneThisWeek, 7) },
      semanasSeguidas: weekStreak(days.map((d) => d.day), u.week_goal, today),
      territorio: { km2: Math.round(((terr?.area ?? 0) / 1e6) * 100) / 100, celulas: terr?.cells ?? 0 },
      pontos: await this.points.summary(ex, userId),
      avisosPorLer: unread?.n ?? 0,
    };
  }

  /** NT1 · Avisos por separador: tudo, desafios, grupo e dinheiro. */
  async notices(userId: string, categoria?: 'desafios' | 'grupo' | 'dinheiro') {
    const kinds = categoria ? NOTICE_GROUPS[categoria] : null;
    const list = await rows<{ id: string; tipo: string; titulo: string; texto: string; link: string | null; entrega: string; quando: string; lido: boolean; actor_id: string | null }>(this.database.db, sql`
      SELECT id, actor_id, kind AS tipo, title AS titulo, body AS texto, link, delivery AS entrega, deliver_at AS "quando", read_at IS NOT NULL AS lido
      FROM notices n WHERE ${runNotice} AND user_id = ${userId} AND deliver_at <= ${this.clock.now().toISOString()}
        AND (${kinds ? `{${kinds.join(',')}}` : null}::text[] IS NULL OR kind = ANY(${kinds ? `{${kinds.join(',')}}` : null}::text[]))
      ORDER BY deliver_at DESC LIMIT 80`);
    const cat = (k: string) => (Object.entries(NOTICE_GROUPS).find(([, ks]) => ks.includes(k))?.[0] ?? 'outros');
    // Quem fez a acção (NT1 mostra as iniciais na cor do atleta e "Seguir" a quem te segue).
    const actorOf = (link: string | null) => link?.match(/^\/atleta\?id=([0-9a-f-]{36})/)?.[1] ?? null;
    const ids = [...new Set(list.map((n) => n.actor_id ?? actorOf(n.link)).filter((x): x is string => !!x))];
    const people = ids.length
      ? await rows<{ id: string; name: string; color: string; photo: string | null; sigo: boolean }>(this.database.db, sql`
          SELECT u.id, u.name, u.color, u.photo, EXISTS (SELECT 1 FROM follows f WHERE f.follower_id = ${userId} AND f.followee_id = u.id) AS sigo
          FROM users u WHERE u.deleted_at IS NULL AND u.id = ANY(${`{${ids.join(',')}}`}::uuid[])`)
      : [];
    return list.map((n) => {
      const { actor_id, ...notice } = n;
      const p = people.find((x) => x.id === (actor_id ?? actorOf(n.link)));
      return { ...notice, categoria: cat(n.tipo), quem: p ? { atletaId: p.id, nome: p.name, cor: p.color, foto: p.photo, segues: p.sigo } : null };
    });
  }
  async readAll(userId: string) {
    await this.database.db.execute(sql`UPDATE notices n SET read_at = ${this.clock.now().toISOString()} WHERE ${runNotice} AND user_id = ${userId} AND read_at IS NULL`);
    return { ok: true };
  }
  async readNotice(userId: string, id: string) {
    await this.database.db.execute(sql`UPDATE notices n SET read_at = ${this.clock.now().toISOString()} WHERE ${runNotice} AND id = ${id} AND user_id = ${userId} AND read_at IS NULL`);
    return { ok: true };
  }
}

function isoDay(d: Date | string): string {
  return typeof d === 'string' ? d.slice(0, 10) : d.toISOString().slice(0, 10);
}
