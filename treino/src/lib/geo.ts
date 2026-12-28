export type LL = { latitude: number; longitude: number };
const R = 6_371_008.8;
const rad = (x: number) => (x * Math.PI) / 180;
export function dist(a: LL, b: LL) {
  const dLat = rad(b.latitude - a.latitude);
  const dLng = rad(b.longitude - a.longitude);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
/** Talatona: centro por omissão do mapa quando ainda não há GPS. */
export const LUANDA: LL = { latitude: -8.917, longitude: 13.183 };
export const toLL = (p: number[]): LL => ({ latitude: p[0]!, longitude: p[1]! });
