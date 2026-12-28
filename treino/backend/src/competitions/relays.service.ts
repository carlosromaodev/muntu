import { Inject, Injectable } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { run } from '../db/running.js';
import { Clock } from '../common/clock.js';
import { DomainError, forbidden, notFound } from '../common/errors.js';
import { uuidv7 } from '../common/ids.js';
import { DATABASE, one, rows, type Database, type Exec, type Tx } from '../db/database.js';
import { NotifyService } from '../core/notify.service.js';
import { PointsService } from '../core/points.service.js';
import { getUser, rankingName } from '../profile/people.js';

type Relay = { id: string; name: string; goal_m: number; starts_at: Date | string; deadline: Date | string; created_by: string; completed_at: Date | string | null };

/**
 * Estafeta (ES1 a ES4): uma meta de quilómetros da equipa até um prazo. Conta a
 * distância válida de corrida de cada membro dentro da janela (RN-T36).
 */
@Injectable()
export class RelaysService {
  constructor(
    @Inject(DATABASE) private readonly database: Database,
    private readonly clock: Clock,
    private readonly points: PointsService,
    private readonly notify: NotifyService,
  ) {}

  async create(userId: string, b: { nome: string; metaKm: number; inicio?: string; prazo: string; membros: string[] }) {
    const starts = b.inicio ? new Date(b.inicio) : this.clock.now();
    const deadline = new Date(b.prazo);
    if (deadline <= starts) throw new DomainError('PRAZO_INVALIDO', 'O prazo tem de ser depois do início.');
    const members = [userId, ...b.membros.filter((m) => m !== userId)];
    if (members.length < 2 || members.length > 12) throw new DomainError('EQUIPA_INVALIDA', 'Uma estafeta tem de 2 a 12 pessoas.');
    const id = uuidv7();
    await this.database.tx(async (tx) => {
      await tx.execute(sql`INSERT INTO relays (id, name, goal_m, starts_at, deadline, created_by) VALUES (${id}, ${b.nome}, ${Math.round(b.metaKm * 1000)}, ${starts.toISOString()}, ${deadline.toISOString()}, ${userId})`);
      for (const [i, m] of members.entries()) {
        await getUser(tx, m);
        await tx.execute(sql`INSERT INTO relay_members (relay_id, user_id, leg) VALUES (${id}, ${m}, ${i + 1})`);
        if (m !== userId) await this.notify.send(tx, m, { kind: 'estafeta', actorId: userId, title: `Entraste na estafeta ${b.nome}`, body: `${b.metaKm} km até ${deadline.toLocaleDateString('pt-PT', { timeZone: 'Africa/Luanda' })}`, link: `/estafeta?id=${id}` });
      }
    });
    return this.get(userId, id);
  }

  private async contributions(ex: Exec, r: Relay) {
    return rows<{ user_id: string; leg: number; m: number; pace: number | null; name: string; privacy: object }>(ex, sql`
      SELECT rm.user_id, rm.leg, u.name, u.privacy,
             coalesce(sum(a.valid_distance_m), 0)::int AS m,
             CASE WHEN sum(a.valid_distance_m) > 0 THEN (sum(a.moving_s)::float / (sum(a.valid_distance_m)::float / 1000)) END AS pace
      FROM relay_members rm JOIN users u ON u.id = rm.user_id
      LEFT JOIN ${run.activities} a ON a.user_id = rm.user_id AND a.status = 'valida'
        AND a.started_at >= ${new Date(r.starts_at).toISOString()} AND a.started_at <= ${new Date(r.deadline).toISOString()}
      WHERE rm.relay_id = ${r.id} GROUP BY rm.user_id, rm.leg, u.name, u.privacy ORDER BY m DESC, rm.leg`);
  }

  /** ES4 · Progresso e contribuição de cada um. */
  async get(viewerId: string, id: string) {
    const ex = this.database.db;
    const r = await one<Relay>(ex, sql`SELECT * FROM relays WHERE id = ${id}`);
    if (!r) throw notFound('Estafeta');
    const member = await one(ex, sql`SELECT 1 FROM relay_members WHERE relay_id = ${id} AND user_id = ${viewerId}`);
    if (!member) throw forbidden('Só os membros da equipa vêem esta estafeta.');
    const c = await this.contributions(ex, r);
    const total = c.reduce((s, x) => s + x.m, 0);
    const next = [...c].sort((a, b) => a.leg - b.leg).find((x) => x.m === 0);
    return {
      id: r.id,
      nome: r.name,
      metaKm: r.goal_m / 1000,
      feitosKm: Math.round(total / 100) / 10,
      emFaltaKm: Math.max(0, Math.round((r.goal_m - total) / 100) / 10),
      pct: Math.min(100, Math.round((total / r.goal_m) * 100)),
      prazo: new Date(r.deadline).toISOString(),
      segundosAtePrazo: Math.max(0, Math.round((new Date(r.deadline).getTime() - this.clock.now().getTime()) / 1000)),
      cumprida: !!r.completed_at,
      aVezDe: next ? { atletaId: next.user_id, nome: rankingName({ id: next.user_id, name: next.name, privacy: next.privacy }, viewerId), etapa: next.leg } : null,
      etapas: c.length,
      contribuicao: c.map((x) => ({ atletaId: x.user_id, nome: rankingName({ id: x.user_id, name: x.name, privacy: x.privacy }, viewerId), km: Math.round(x.m / 100) / 10, ritmoSKm: x.pace ? Math.round(x.pace) : null, pct: total ? Math.round((x.m / total) * 100) : 0, eu: x.user_id === viewerId })),
    };
  }

  /** Depois de cada actividade válida: se a meta foi cumprida, +180 pontos a quem contribuiu (RW1). */
  async afterActivity(tx: Tx, userId: string, started: Date) {
    const open = await rows<Relay>(tx, sql`
      SELECT r.* FROM relays r JOIN relay_members m ON m.relay_id = r.id
      WHERE m.user_id = ${userId} AND r.completed_at IS NULL AND r.starts_at <= ${started.toISOString()} AND r.deadline >= ${started.toISOString()}`);
    for (const r of open) {
      const c = await this.contributions(tx, r);
      if (c.reduce((s, x) => s + x.m, 0) < r.goal_m) continue;
      await tx.execute(sql`UPDATE relays SET completed_at = ${this.clock.now().toISOString()} WHERE id = ${r.id} AND completed_at IS NULL`);
      for (const x of c) {
        if (x.m > 0) await this.points.award(tx, x.user_id, 'metaEquipa', r.id);
        await this.notify.send(tx, x.user_id, { kind: 'estafeta_cumprida', title: `${r.name}: meta cumprida`, body: `${r.goal_m / 1000} km em equipa.`, link: `/estafeta?id=${r.id}` });
      }
    }
  }

  /** "Incentivar o Mário" (ES4). */
  async encourage(userId: string, id: string, to: string) {
    return this.database.tx(async (tx) => {
      const both = await one<{ n: number }>(tx, sql`SELECT count(*)::int AS n FROM relay_members WHERE relay_id = ${id} AND user_id IN (${userId}, ${to})`);
      if (both!.n < 2) throw forbidden('Só podes incentivar alguém da tua equipa.');
      const me = await getUser(tx, userId);
      await this.notify.send(tx, to, { kind: 'incentivo', actorId: userId, title: `${me.name.split(' ')[0]} está a torcer por ti`, body: 'A equipa conta contigo na estafeta.', link: `/estafeta?id=${id}`, dedupeKey: `incentivo:${id}:${userId}:${to}:${this.clock.now().toISOString().slice(0, 13)}` });
      return { enviado: true };
    });
  }

  /** ES1 · As minhas estafetas. */
  async list(viewerId: string) {
    const ids = await rows<{ id: string }>(this.database.db, sql`
      SELECT r.id FROM relays r JOIN relay_members m ON m.relay_id = r.id WHERE m.user_id = ${viewerId} ORDER BY r.deadline DESC LIMIT 20`);
    return Promise.all(ids.map((r) => this.get(viewerId, r.id)));
  }
}
