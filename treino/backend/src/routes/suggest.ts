import { DomainError } from '../common/errors.js';

/** Percurso sugerido: volta que começa e acaba no mesmo sítio, pelas ruas. Coordenadas [lat, lng]. */
export type Suggestion = { id: string; distanciaM: number; duracaoS: number; subidaM: number | null; pontos: [number, number][] };
type Fetch = (url: string, init?: { signal?: AbortSignal }) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

const R = 6_371_008.8;
const rad = (x: number) => (x * Math.PI) / 180;
const deg = (x: number) => (x * 180) / Math.PI;
/** Ponto a `m` metros de [lat, lng] na direcção `bearing` (graus). */
export function offset([lat, lng]: [number, number], m: number, bearing: number): [number, number] {
  const d = m / R;
  const b = rad(bearing);
  const la = rad(lat);
  const lo = rad(lng);
  const la2 = Math.asin(Math.sin(la) * Math.cos(d) + Math.cos(la) * Math.sin(d) * Math.cos(b));
  const lo2 = lo + Math.atan2(Math.sin(b) * Math.sin(d) * Math.cos(la), Math.cos(d) - Math.sin(la) * Math.sin(la2));
  return [+deg(la2).toFixed(6), +deg(lo2).toFixed(6)];
}
/** No máximo `max` pontos, sem perder o primeiro e o último. */
function thin(pts: [number, number][], max = 400) {
  if (pts.length <= max) return pts;
  const step = (pts.length - 1) / (max - 1);
  return Array.from({ length: max }, (_, i) => pts[Math.round(i * step)]!);
}

/**
 * Pede rotas a pé a um servidor OSRM (por omissão o da FOSSGIS sobre o OpenStreetMap, gratuito e sem chave).
 * Desenha um triângulo a partir da partida em três direcções e ajusta o tamanho até a volta dar a distância pedida.
 */
export class LoopRouter {
  private cache = new Map<string, { at: number; v: Suggestion[] }>();
  constructor(
    private readonly base = process.env.ROTAS_URL || 'https://routing.openstreetmap.de/routed-foot',
    private readonly fetchFn: Fetch = (u, i) => fetch(u, i) as never,
  ) {}

  private async route(pts: [number, number][]) {
    const coords = pts.map(([la, lo]) => `${lo},${la}`).join(';');
    const url = `${this.base.replace(/\/$/, '')}/route/v1/driving/${coords}?overview=full&geometries=geojson&continue_straight=true`;
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), 12_000);
    try {
      const r = await this.fetchFn(url, { signal: ctl.signal });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const j = (await r.json()) as { code?: string; routes?: { distance: number; duration: number; geometry: { coordinates: [number, number][] } }[] };
      const best = j.routes?.[0];
      if (j.code !== 'Ok' || !best) throw new Error(j.code ?? 'sem rota');
      return { distance: best.distance, duration: best.duration, pts: best.geometry.coordinates.map(([lo, la]) => [la, lo] as [number, number]) };
    } finally {
      clearTimeout(t);
    }
  }

  async suggest(start: [number, number], meters: number, count = 3): Promise<Suggestion[]> {
    const key = `${start[0].toFixed(3)},${start[1].toFixed(3)}:${Math.round(meters / 100)}`;
    const hit = this.cache.get(key);
    if (hit && Date.now() - hit.at < 30 * 60_000) return hit.v;
    // Rodar as direcções pelo sítio, para dois sítios diferentes não terem sempre a mesma forma.
    const spin = Math.abs(Math.round(start[0] * 1000 + start[1] * 1000)) % 120;
    const tries = Array.from({ length: count }, (_, i) => spin + (i * 360) / count);
    const out: Suggestion[] = [];
    let failures = 0;
    await Promise.all(
      tries.map(async (bearing, i) => {
        // Triângulo partida → A → B → partida; as ruas fazem a volta ~25% mais longa do que em linha recta.
        let side = meters / 3 / 1.25;
        let got: Awaited<ReturnType<LoopRouter['route']>> | null = null;
        for (let k = 0; k < 3; k++) {
          try {
            got = await this.route([start, offset(start, side, bearing - 30), offset(start, side, bearing + 30), start]);
          } catch {
            failures++;
            return;
          }
          const ratio = meters / got.distance;
          if (Math.abs(1 - ratio) < 0.12) break;
          side *= Math.min(1.8, Math.max(0.55, ratio));
        }
        if (got) out[i] = { id: `v${i + 1}`, distanciaM: Math.round(got.distance), duracaoS: Math.round(got.duration), subidaM: null, pontos: thin(got.pts) };
      }),
    );
    const v = out.filter(Boolean).sort((a, b) => Math.abs(a.distanciaM - meters) - Math.abs(b.distanciaM - meters));
    if (!v.length) throw new DomainError('ROTAS_INDISPONIVEL', failures ? 'Não foi possível calcular percursos agora (o serviço de rotas não respondeu). Tenta daqui a pouco ou corre em percurso livre.' : 'Não há ruas por onde fazer uma volta aqui.', 503);
    this.cache.set(key, { at: Date.now(), v });
    return v;
  }
}
