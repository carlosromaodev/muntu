import { cellArea, cellToLatLng, cellToParent, cellsToMultiPolygon, latLngToCell, polygonToCells } from 'h3-js';
import { luandaMinutes } from '../common/clock.js';
import { analyseTrack, dist, haversine, polygonAreaM2, type Pt } from './geo.js';

/**
 * Regras do território (TE1 a TE9), puras. O mapa divide-se em células H3 de
 * resolução 11 (~2 100 m², ~25 m de lado). Um círculo fechado vira o conjunto
 * de células dentro dele; a base de dados guarda quem é dono de cada célula.
 */
export const TERRITORY = {
  /** Resolução H3 das células de território. */
  res: 11,
  /** Resolução H3 do "bairro" usado nas classificações (~36 km², ex. Talatona). */
  zoneRes: 6,
  /** Fim a menos disto do início (m) (RN-T20). */
  closeWithinM: 50,
  /** Perímetro mínimo (m) (RN-T21). */
  minPerimeterM: 800,
  /** Área máxima de um círculo (m²) (RN-T21). */
  maxAreaM2: 1_000_000,
  /** Acima disto, numa janela de 30 s, não conta (km/h) (RN-T24). */
  maxKmh: 20,
  /** Sem mudanças entre 22:00 e 05:00, hora de Luanda (RN-T25). */
  lockFrom: 22 * 60,
  lockTo: 5 * 60,
} as const;

export type LoopRefusal = 'NAO_FECHOU' | 'PERIMETRO_CURTO' | 'AREA_GRANDE' | 'VELOCIDADE' | 'HORARIO' | 'SEM_AREA' | 'PONTOS_POUCOS';
export const REFUSAL_TEXT: Record<LoopRefusal, string> = {
  NAO_FECHOU: 'O percurso não fechou um círculo. Para conquistar território volta a menos de 50 m do início.',
  PERIMETRO_CURTO: 'O círculo tem de ter pelo menos 800 m de perímetro.',
  AREA_GRANDE: 'Um círculo pode ter no máximo 1 km².',
  VELOCIDADE: 'Houve troços acima de 20 km/h. O território só conta a pé.',
  HORARIO: 'Entre as 22:00 e as 05:00 o território não muda. Joga seguro.',
  SEM_AREA: 'A área dentro do círculo está toda em zonas que não contam (vias rápidas ou a tua zona privada).',
  PONTOS_POUCOS: 'O percurso tem poucos pontos de GPS para fechar um círculo.',
};

export type LoopOk = { ok: true; cells: string[]; areaM2: number; perimeterM: number; zone: string; centroid: [number, number] };
export type LoopResult = LoopOk | { ok: false; reason: LoopRefusal };

/**
 * Avalia se um percurso conquista território e que células ficam.
 * `excluded` e `privateZone` tiram células que nunca contam (RN-T26, RN-T12).
 */
export function evaluateLoop(points: Pt[], endedAt: Date, opts: { excluded?: Set<string>; privateZone?: { lat: number; lng: number; radiusM: number } | null } = {}): LoopResult {
  if (points.length < 8) return { ok: false, reason: 'PONTOS_POUCOS' };
  const m = luandaMinutes(endedAt);
  if (m >= TERRITORY.lockFrom || m < TERRITORY.lockTo) return { ok: false, reason: 'HORARIO' };
  const first = points[0]!;
  const last = points[points.length - 1]!;
  if (dist(first, last) > TERRITORY.closeWithinM) return { ok: false, reason: 'NAO_FECHOU' };
  const a = analyseTrack(points, 'corrida', TERRITORY.maxKmh);
  if (a.flags.length) return { ok: false, reason: 'VELOCIDADE' };
  const perimeterM = a.distanceM;
  if (perimeterM < TERRITORY.minPerimeterM) return { ok: false, reason: 'PERIMETRO_CURTO' };
  const ring = points.map((p) => [p[0], p[1]] as [number, number]);
  if (polygonAreaM2(ring) > TERRITORY.maxAreaM2) return { ok: false, reason: 'AREA_GRANDE' };

  let cells = polygonToCells(ring, TERRITORY.res);
  const pz = opts.privateZone;
  cells = cells.filter((c) => {
    if (opts.excluded?.has(c)) return false;
    if (pz) {
      const [la, lo] = cellToLatLng(c);
      if (haversine(la, lo, pz.lat, pz.lng) <= pz.radiusM) return false;
    }
    return true;
  });
  if (!cells.length) return { ok: false, reason: 'SEM_AREA' };
  const areaM2 = Math.round(cells.reduce((s, c) => s + cellArea(c, 'm2'), 0));
  if (areaM2 > TERRITORY.maxAreaM2) return { ok: false, reason: 'AREA_GRANDE' };
  const centroid: [number, number] = [ring.reduce((s, p) => s + p[0], 0) / ring.length, ring.reduce((s, p) => s + p[1], 0) / ring.length];
  const zone = cellToParent(latLngToCell(centroid[0], centroid[1], TERRITORY.res), TERRITORY.zoneRes);
  return { ok: true, cells, areaM2, perimeterM, zone, centroid };
}

/** Bairro (célula H3 de resolução 6) de um ponto. */
export const zoneOf = (lat: number, lng: number) => cellToParent(latLngToCell(lat, lng, TERRITORY.res), TERRITORY.zoneRes);

/** Área de uma célula de território (m²). */
export const areaOf = (cell: string) => cellArea(cell, 'm2');

/** Contornos GeoJSON (MultiPolygon, [lng, lat]) de um conjunto de células, para o mapa. */
export function cellsToGeoJson(cells: string[]): number[][][][] {
  return cells.length ? (cellsToMultiPolygon(cells, true) as unknown as number[][][][]) : [];
}
