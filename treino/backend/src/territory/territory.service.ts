import { Inject, Injectable } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { run } from '../db/running.js';
import { gridDisk } from 'h3-js';
import { Clock, luandaMonth } from '../common/clock.js';
import { DomainError } from '../common/errors.js';
import { uuidv7 } from '../common/ids.js';
import { DATABASE, one, rows, type Database, type Exec, type Tx } from '../db/database.js';
import { NotifyService } from '../core/notify.service.js';
import type { Pt } from '../domain/geo.js';
import { areaOf, cellsToGeoJson, evaluateLoop, REFUSAL_TEXT, TERRITORY, zoneOf } from '../domain/territory.js';
import { getUser, privacyOf, rankingName } from '../profile/people.js';

const arr = (xs: (string | number)[]) => `{${xs.join(',')}}`;
const km2 = (m2: number) => Math.round((m2 / 1e6) * 100) / 100;

@Injectable()
export class TerritoryService {
  constructor(
    @Inject(DATABASE) private readonly database: Database,
    private readonly clock: Clock,
    private readonly notify: NotifyService,
  ) {}

  /**
   * TE3/TE4 · Fechar um círculo: as células dentro passam a ser tuas nesta
   * temporada, incluindo as que eram de outra pessoa (fica com a parte em comum, RN-T22).
   */
  async claim(tx: Tx, userId: string, activityId: string, pts: Pt[], endedAt: Date) {
    const z = await one<{ lat: number; lng: number; radius_m: number }>(tx, sql`SELECT lat, lng, radius_m FROM private_zones WHERE user_id = ${userId}`);
    const r = evaluateLoop(pts, endedAt, { privateZone: z ? { lat: z.lat, lng: z.lng, radiusM: z.radius_m } : null });
    if (!r.ok) return { conquistado: false as const, motivo: r.reason, mensagem: REFUSAL_TEXT[r.reason] };

    const excluded = new Set((await rows<{ cell: string }>(tx, sql`SELECT cell FROM excluded_cells WHERE cell = ANY(${arr(r.cells)}::text[])`)).map((x) => x.cell));
    const cells = r.cells.filter((c) => !excluded.has(c));
    if (!cells.length) return { conquistado: false as const, motivo: 'SEM_AREA' as const, mensagem: REFUSAL_TEXT.SEM_AREA };
    const areas = cells.map((c) => Math.round(areaOf(c) * 10) / 10);
    const areaM2 = Math.round(areas.reduce((a, b) => a + b, 0));
    const season = luandaMonth(endedAt);

    const rankBefore = await this.rankOf(tx, season, r.zone, userId);
    const taken = await rows<{ owner_id: string; area: number }>(tx, sql`
      SELECT owner_id, sum(area_m2)::float AS area FROM ${run.cells} territory_cells
      WHERE season = ${season} AND cell = ANY(${arr(cells)}::text[]) AND owner_id <> ${userId} GROUP BY owner_id`);
    const claimId = uuidv7(endedAt.getTime());
    await tx.execute(sql`
      INSERT INTO territory_claims (id, user_id, activity_id, season, zone, cells, area_m2, perimeter_m, taken, created_at)
      VALUES (${claimId}, ${userId}, ${activityId}, ${season}, ${r.zone}, ${cells.length}, ${areaM2}, ${r.perimeterM},
              ${JSON.stringify(Object.fromEntries(taken.map((t) => [t.owner_id, Math.round(t.area)])))}::jsonb, ${endedAt.toISOString()})`);
    await tx.execute(sql`
      INSERT INTO territory_cells (season, cell, zone, owner_id, claim_id, area_m2, claimed_at)
      SELECT ${season}, c, ${r.zone}, ${userId}, ${claimId}, a, ${endedAt.toISOString()}
      FROM unnest(${arr(cells)}::text[], ${arr(areas)}::real[]) AS t(c, a)
      ON CONFLICT (season, cell) DO UPDATE SET owner_id = EXCLUDED.owner_id, claim_id = EXCLUDED.claim_id, zone = EXCLUDED.zone, claimed_at = EXCLUDED.claimed_at`);
    const rankAfter = await this.rankOf(tx, season, r.zone, userId);

    const me = await getUser(tx, userId);
    const tiraste = [];
    for (const t of taken) {
      const other = await getUser(tx, t.owner_id);
      tiraste.push({ atletaId: t.owner_id, nome: rankingName(other, userId), km2: km2(t.area) });
      await this.notify.send(tx, t.owner_id, { kind: 'territorio_perdido', title: `${rankingName(me, t.owner_id)} ficou com parte do teu território`, body: `Perdeste ${km2(t.area).toLocaleString('pt-PT')} km². Fecha um círculo para recuperar.`, link: '/territorio' });
    }
    return { conquistado: true as const, km2: km2(areaM2), areaM2, celulas: cells.length, perimetroM: r.perimeterM, temporada: season, zona: r.zone, tiraste, classificacao: { antes: rankBefore, depois: rankAfter } };
  }

  private async rankOf(ex: Exec, season: string, zone: string, userId: string): Promise<number | null> {
    const r = await one<{ pos: number }>(ex, sql`
      SELECT pos FROM (SELECT owner_id, rank() OVER (ORDER BY sum(area_m2) DESC)::int AS pos FROM ${run.cells} territory_cells WHERE season = ${season} AND zone = ${zone} GROUP BY owner_id) x
      WHERE owner_id = ${userId}`);
    return r?.pos ?? null;
  }

  private zoneParam(q: { zona?: string; lat?: number; lng?: number }) {
    if (q.zona) return q.zona;
    if (q.lat !== undefined && q.lng !== undefined) return zoneOf(q.lat, q.lng);
    throw new DomainError('ZONA_EM_FALTA', 'Indica a zona ou a posição (lat, lng).');
  }

  /** TE1 · Mapa: contornos de cada atleta no bairro, com a sua cor. */
  async map(viewerId: string, q: { zona?: string; lat?: number; lng?: number; temporada?: string }) {
    const zone = this.zoneParam(q);
    const season = q.temporada ?? luandaMonth(this.clock.now());
    // O bairro e os seis à volta: o mapa no ecrã apanha quase sempre mais de um bairro.
    const zones = gridDisk(zone, 1);
    const cells = await rows<{ owner_id: string; cell: string }>(this.database.db, sql`SELECT owner_id, cell FROM ${run.cells} territory_cells WHERE season = ${season} AND zone IN (${sql.join(zones.map((z) => sql`${z}`), sql`, `)}) LIMIT 20000`);
    const byOwner = new Map<string, string[]>();
    for (const c of cells) {
      if (!byOwner.has(c.owner_id)) byOwner.set(c.owner_id, []);
      byOwner.get(c.owner_id)!.push(c.cell);
    }
    const features = [];
    for (const [owner, list] of byOwner) {
      const u = await getUser(this.database.db, owner);
      features.push({
        type: 'Feature',
        properties: { atletaId: owner, nome: rankingName(u, viewerId), cor: u.color, eu: owner === viewerId, km2: km2(list.reduce((s, c) => s + areaOf(c), 0)) },
        geometry: { type: 'MultiPolygon', coordinates: cellsToGeoJson(list) },
      });
    }
    return { temporada: season, zona: zone, resolucaoH3: TERRITORY.res, type: 'FeatureCollection', features };
  }

  /** TE8 · Classificação dos atletas por área. */
  async leaderboard(viewerId: string, q: { zona?: string; lat?: number; lng?: number; temporada?: string; tipo: 'atletas' }) {
    const zone = this.zoneParam(q);
    const season = q.temporada ?? luandaMonth(this.clock.now());
    const inZones = sql`zone IN (${sql.join(gridDisk(zone, 1).map((z) => sql`${z}`), sql`, `)})`;
    const a = await rows<{ owner_id: string; area: number }>(this.database.db, sql`
      SELECT owner_id, sum(area_m2)::float AS area FROM ${run.cells} territory_cells WHERE season = ${season} AND ${inZones} GROUP BY owner_id ORDER BY area DESC LIMIT 100`);
    const list = [];
    for (const [i, x] of a.entries()) {
      const u = await getUser(this.database.db, x.owner_id);
      list.push({ pos: i + 1, atletaId: x.owner_id, nome: rankingName(u, viewerId), cor: u.color, km2: km2(x.area), eu: x.owner_id === viewerId });
    }
    return { temporada: season, zona: zone, lista: list };
  }

  /** O meu território nesta temporada (Perfil, N1). */
  async mine(userId: string) {
    const season = luandaMonth(this.clock.now());
    const s = await one<{ area: number; cells: number; zones: number }>(this.database.db, sql`
      SELECT coalesce(sum(area_m2), 0)::float AS area, count(*)::int AS cells, count(DISTINCT zone)::int AS zones FROM ${run.cells} territory_cells WHERE season = ${season} AND owner_id = ${userId}`);
    const claims = await one<{ n: number }>(this.database.db, sql`SELECT count(*)::int AS n FROM ${run.claims} territory_claims WHERE season = ${season} AND user_id = ${userId}`);
    const u = await getUser(this.database.db, userId);
    const n = await one<{ territory_name: string | null; since: Date | null }>(this.database.db, sql`
      SELECT u.territory_name, (SELECT min(claimed_at) FROM ${run.cells} territory_cells WHERE season = ${season} AND owner_id = ${userId}) AS since FROM users u WHERE u.id = ${userId}`);
    const defences = await one<{ n: number }>(this.database.db, sql`
      SELECT count(*)::int AS n FROM ${run.claims} territory_claims WHERE user_id = ${userId} AND season = ${season} AND area_m2 > 0 AND taken = '{}'::jsonb`);
    return { temporada: season, km2: km2(s!.area), celulas: s!.cells, circulos: claims!.n, cor: u.color, zonaPrivada: privacyOf(u).zonaPrivada, nome: n?.territory_name ?? null, desde: n?.since ? new Date(n.since).toISOString() : null, zonas: s!.zones, defesas: Math.max(0, defences!.n - 1) };
  }

  /** TE10 · Histórico: círculos que fechei (com quem perdeu) e o que outros me tiraram. */
  async history(userId: string) {
    const won = await rows<{ id: string; season: string; area_m2: number; perimeter_m: number; taken: Record<string, number>; created_at: Date; activity_id: string }>(this.database.db, sql`
      SELECT id, season, area_m2, perimeter_m, taken, created_at, activity_id FROM ${run.claims} territory_claims WHERE user_id = ${userId} ORDER BY created_at DESC LIMIT 60`);
    const lost = await rows<{ id: string; user_id: string; season: string; lost: number; created_at: Date }>(this.database.db, sql`
      SELECT id, user_id, season, (taken ->> ${userId})::int AS lost, created_at FROM ${run.claims} territory_claims WHERE taken ? ${userId} ORDER BY created_at DESC LIMIT 60`);
    const names = new Map<string, { nome: string; cor: string }>();
    for (const id of new Set([...lost.map((l) => l.user_id), ...won.flatMap((w) => Object.keys(w.taken ?? {}))])) {
      const u = await getUser(this.database.db, id);
      names.set(id, { nome: rankingName(u, userId), cor: u.color });
    }
    const items = [
      ...won.map((w) => ({ tipo: 'ganho' as const, id: w.id, em: new Date(w.created_at).toISOString(), temporada: w.season, km2: km2(w.area_m2), perimetroM: w.perimeter_m, actividadeId: w.activity_id, tiraste: Object.entries(w.taken ?? {}).map(([a, m]) => ({ atletaId: a, ...names.get(a)!, km2: km2(m) })) })),
      ...lost.map((l) => ({ tipo: 'perdido' as const, id: l.id, em: new Date(l.created_at).toISOString(), temporada: l.season, km2: km2(l.lost), por: { atletaId: l.user_id, ...names.get(l.user_id)! } })),
    ].sort((a, b) => (a.em < b.em ? 1 : -1));
    const g = won.length ? Math.max(...won.map((w) => w.area_m2)) : 0;
    return { ganhos: won.length, perdidos: lost.length, maiorKm2: km2(g), lista: items };
  }

  async rename(userId: string, nome: string) {
    await this.database.db.execute(sql`UPDATE users SET territory_name = ${nome} WHERE id = ${userId}`);
    return this.mine(userId);
  }

  /** TE7 · Cores já usadas por quem tem território na mesma zona este mês. */
  async colors(userId: string, zone: string | null) {
    const season = luandaMonth(this.clock.now());
    const used = await rows<{ color: string }>(this.database.db, sql`
      SELECT DISTINCT u.color FROM ${run.cells} c JOIN users u ON u.id = c.owner_id
      WHERE c.season = ${season} AND c.owner_id <> ${userId} AND (${zone}::text IS NULL OR c.zone = ${zone})`);
    return { ocupadas: used.map((u) => u.color) };
  }
}
