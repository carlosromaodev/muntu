import { sql } from 'drizzle-orm';
import { rows, type Exec } from '../db/database.js';
import { haversine, trimPrivate, type Pt } from '../domain/geo.js';
import { placeAt } from '../domain/places.js';

/**
 * CR0 · Percursos à tua volta: corridas públicas (e as tuas) que começam dentro do raio, sem repetir
 * a mesma volta. O traço dos outros sai sem a zona privada de casa, como em qualquer actividade.
 */
export async function nearbyRoutes(db: Exec, userId: string, lat: number, lng: number, radiusM: number) {
  const list = await rows<{ id: string; user_id: string; distance_m: number; track: Pt[]; zlat: number | null; zlng: number | null; zr: number | null; hide: boolean }>(db, sql`
    SELECT a.id, a.user_id, a.distance_m, a.track, z.lat AS zlat, z.lng AS zlng, z.radius_m AS zr,
      coalesce((u.privacy->>'zonaPrivada')::boolean, true) AS hide
    FROM activities a JOIN users u ON u.id = a.user_id LEFT JOIN private_zones z ON z.user_id = a.user_id
    WHERE a.sport = 'corrida' AND a.status = 'valida' AND a.track IS NOT NULL AND a.distance_m BETWEEN 1000 AND 42500
      AND (a.user_id = ${userId} OR a.visibility = 'todos') AND u.deleted_at IS NULL
      AND a.started_at > now() - interval '120 days'
    ORDER BY a.started_at DESC LIMIT 600`);
  const out: { id: string; distanciaM: number; aM: number; zona: string | null; pontos: [number, number][] }[] = [];
  for (const a of list) {
    const pts = a.user_id === userId || !a.hide || a.zlat == null ? a.track : trimPrivate(a.track, { lat: a.zlat, lng: a.zlng!, radiusM: a.zr ?? 500 });
    if (pts.length < 10) continue;
    const s = pts[0]!;
    const d = haversine(lat, lng, s[0], s[1]);
    if (d > radiusM) continue;
    // A mesma volta (partida a menos de 150 m e distância parecida) só conta uma vez.
    if (out.some((o) => Math.abs(o.distanciaM - a.distance_m) < 300 && haversine(o.pontos[0]![0], o.pontos[0]![1], s[0], s[1]) < 150)) continue;
    const step = Math.max(1, Math.ceil(pts.length / 80));
    out.push({ id: a.id, distanciaM: a.distance_m, aM: Math.round(d / 50) * 50, zona: placeAt(s[0], s[1]).zona, pontos: pts.filter((_, i) => i % step === 0).map((p) => [p[0], p[1]]) });
    if (out.length >= 12) break;
  }
  return out.sort((x, y) => x.aM - y.aM).slice(0, 6);
}
