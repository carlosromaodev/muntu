/**
 * Cálculos de percurso, puros e sem base de dados (testados em test/unit.test.ts).
 *
 * Um ponto de GPS vem das apps como [lat, lng, t, fc?]: t em segundos desde o
 * início da actividade, fc em batimentos por minuto (opcional).
 */
export type Pt = [number, number, number, number?];

export type Sport = 'corrida';

const R = 6_371_008.8; // raio médio da Terra (m)
const rad = (d: number) => (d * Math.PI) / 180;

/** Distância em metros entre dois pontos (haversine). */
export function haversine(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const dLat = rad(bLat - aLat);
  const dLng = rad(bLng - aLng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(aLat)) * Math.cos(rad(bLat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}
export const dist = (a: Pt | [number, number], b: Pt | [number, number]) => haversine(a[0], a[1], b[0], b[1]);

/** Velocidade máxima plausível por desporto, em km/h, numa janela de 30 s (RN-T05). */
export const MAX_KMH: Record<Sport, number> = { corrida: 25 };
/** Janela usada para medir a velocidade (segundos): um salto de GPS isolado não invalida a corrida inteira. */
export const SPEED_WINDOW_S = 30;
/** Tolerância de arredondamento (m) ao comparar distâncias. */
const EPS_M = 0.5;
/** Abaixo disto (m/s) o tempo não conta como "em movimento" (pausa automática). */
const MOVING_MIN_MS = 0.5;

export type Flag = { fromM: number; toM: number; maxKmh: number };
export type TrackAnalysis = {
  distanceM: number;
  validDistanceM: number;
  movingS: number;
  elapsedS: number;
  flags: Flag[];
  /** Segundos de cada km completo (parciais). */
  splits: number[];
  /** Tempo acumulado (s) em cada km completo: os pontos de controlo das competições. */
  checkpoints: number[];
  /** Pares [distância acumulada (m), tempo (s)] de cada ponto. */
  cumulative: [number, number][];
  avgHr: number | null;
};

/**
 * Analisa um percurso: distância, tempo em movimento, parciais por km e troços
 * impossíveis para o desporto (acima de MAX_KMH numa janela de 30 s). Os troços
 * marcados não contam para rankings, território e recompensas (RN-T05).
 */
export function analyseTrack(points: Pt[], sport: Sport, maxKmh = MAX_KMH[sport]): TrackAnalysis {
  const n = points.length;
  const cumulative: [number, number][] = [];
  const segLen: number[] = [];
  let total = 0;
  let moving = 0;
  for (let i = 0; i < n; i++) {
    if (i > 0) {
      const d = dist(points[i - 1]!, points[i]!);
      const dt = points[i]![2] - points[i - 1]![2];
      segLen.push(d);
      total += d;
      if (dt > 0 && d / dt >= MOVING_MIN_MS) moving += dt;
    }
    cumulative.push([total, points[i]![2]]);
  }

  // Janelas de 30 s acima do limite: marca os segmentos dessa janela.
  const bad = new Array<number>(Math.max(0, n - 1)).fill(0);
  if (maxKmh > 0) {
    let j = 0;
    for (let i = 0; i < n; i++) {
      if (j < i) j = i;
      while (j < n - 1 && points[j]![2] - points[i]![2] < SPEED_WINDOW_S) j++;
      const dt = points[j]![2] - points[i]![2];
      if (dt <= 0) continue;
      const kmh = ((cumulative[j]![0] - cumulative[i]![0]) / dt) * 3.6;
      if (kmh > maxKmh) for (let k = i; k < j; k++) bad[k] = Math.max(bad[k]!, kmh);
    }
  }
  const flags: Flag[] = [];
  let invalid = 0;
  for (let k = 0; k < bad.length; k++) {
    if (!bad[k]) continue;
    invalid += segLen[k]!;
    const last = flags[flags.length - 1];
    const fromM = cumulative[k]![0];
    const toM = cumulative[k + 1]![0];
    if (last && Math.abs(last.toM - fromM) < 1) {
      last.toM = toM;
      last.maxKmh = Math.max(last.maxKmh, bad[k]!);
    } else flags.push({ fromM, toM, maxKmh: bad[k]! });
  }
  for (const f of flags) {
    f.fromM = Math.round(f.fromM);
    f.toM = Math.round(f.toM);
    f.maxKmh = Math.round(f.maxKmh);
  }

  const checkpoints: number[] = [];
  for (let km = 1000; km <= total + EPS_M; km += 1000) checkpoints.push(Math.round(timeAtDistance(cumulative, km)!));
  const splits = checkpoints.map((t, i) => t - (i ? checkpoints[i - 1]! : 0));

  const hrs = points.map((p) => p[3]).filter((h): h is number => typeof h === 'number' && h > 30 && h < 230);
  return {
    distanceM: Math.round(total),
    validDistanceM: Math.round(total - invalid),
    movingS: Math.round(moving),
    elapsedS: n ? Math.round(points[n - 1]![2] - points[0]![2]) : 0,
    flags,
    splits,
    checkpoints,
    cumulative,
    avgHr: hrs.length ? Math.round(hrs.reduce((a, b) => a + b, 0) / hrs.length) : null,
  };
}

/** Tempo (s) em que o percurso passa uma distância, por interpolação. null se não chega lá. */
export function timeAtDistance(cumulative: [number, number][], d: number): number | null {
  if (!cumulative.length) return null;
  const last = cumulative[cumulative.length - 1]!;
  if (last[0] < d) return d - last[0] <= EPS_M ? last[1] : null;
  let lo = 0;
  let hi = cumulative.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (cumulative[mid]![0] < d) lo = mid + 1;
    else hi = mid;
  }
  if (lo === 0) return cumulative[0]![1];
  const [d0, t0] = cumulative[lo - 1]!;
  const [d1, t1] = cumulative[lo]!;
  return d1 === d0 ? t1 : t0 + ((d - d0) / (d1 - d0)) * (t1 - t0);
}

/** Série da sombra: tempo a cada `step` metros, até `upTo` (SH2: a sombra corre metro a metro). */
export function shadowSeries(cumulative: [number, number][], upTo: number, step = 50): [number, number][] {
  const out: [number, number][] = [];
  for (let d = 0; d <= upTo; d += step) {
    const t = timeAtDistance(cumulative, d);
    if (t === null) break;
    out.push([d, Math.round(t * 10) / 10]);
  }
  return out;
}

/** Tira os pontos dentro da zona privada (RN-T12): o início e o fim perto de casa nunca aparecem. */
export function trimPrivate(points: Pt[], zone: { lat: number; lng: number; radiusM: number } | null): Pt[] {
  if (!zone) return points;
  return points.filter((p) => haversine(p[0], p[1], zone.lat, zone.lng) > zone.radiusM);
}

/** Área (m²) de um polígono pequeno, projectado localmente (equirectangular). */
export function polygonAreaM2(poly: [number, number][]): number {
  if (poly.length < 3) return 0;
  const lat0 = rad(poly.reduce((a, p) => a + p[0], 0) / poly.length);
  const xy = poly.map(([la, lo]) => [rad(lo) * R * Math.cos(lat0), rad(la) * R] as const);
  let s = 0;
  for (let i = 0; i < xy.length; i++) {
    const [x1, y1] = xy[i]!;
    const [x2, y2] = xy[(i + 1) % xy.length]!;
    s += x1 * y2 - x2 * y1;
  }
  return Math.abs(s) / 2;
}

/** Marcas pessoais reconhecidas (distâncias, em metros). */
export const RECORD_DISTANCES: Record<string, number> = { '1k': 1000, '5k': 5000, '10k': 10000, '21k': 21097, '42k': 42195 };

/** Melhor tempo para cada distância dentro do percurso (qualquer troço contínuo, não só a partir do início). */
export function bestEfforts(cumulative: [number, number][]): Record<string, number> {
  const out: Record<string, number> = {};
  const total = (cumulative.length ? cumulative[cumulative.length - 1]![0] : 0) + EPS_M;
  for (const [metric, d] of Object.entries(RECORD_DISTANCES)) {
    if (total < d) continue;
    let best = Infinity;
    let j = 0;
    for (let i = 0; i < cumulative.length; i++) {
      const target = cumulative[i]![0] + d;
      if (target > total) break;
      while (j < cumulative.length && cumulative[j]![0] < target) j++;
      if (j >= cumulative.length) {
        best = Math.min(best, cumulative[cumulative.length - 1]![1] - cumulative[i]![1]);
        break;
      }
      const [d0, t0] = cumulative[j - 1]!;
      const [d1, t1] = cumulative[j]!;
      const t = d1 === d0 ? t1 : t0 + ((target - d0) / (d1 - d0)) * (t1 - t0);
      best = Math.min(best, t - cumulative[i]![1]);
    }
    if (Number.isFinite(best)) out[metric] = Math.round(best);
  }
  return out;
}
