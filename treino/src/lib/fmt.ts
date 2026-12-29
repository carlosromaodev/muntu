/** Formatos em português de Angola: vírgula decimal, espaço nos milhares, hora de Luanda. */
export const km = (m: number, dec = 2) => Number.isFinite(m)?(m / 1000).toFixed(dec).replace('.', ','):'–';
export const num = (n: number) => Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
export const dec = (n: number, d = 1) => Number.isFinite(n)?n.toFixed(d).replace('.', ','):'–';

/** 41:02 ou 1:05:09 */
export function dur(s: number) {
  if(!Number.isFinite(s))return "–:––";
  s = Math.max(0, Math.round(s));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}
/** Ritmo s/km → 5:04 */
export const pace = (sPerKm: number | null | undefined) => (sPerKm && isFinite(sPerKm) && sPerKm > 0 && sPerKm < 3600 ? dur(sPerKm) : '–:––');

const TZ = 'Africa/Luanda';
const D = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
const M = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
/** A API devolve "2026-11-01 06:58:00+00" ou ISO; o Date do Hermes só aceita ISO. */
export const toDate = (s: string | Date | null | undefined) => (s instanceof Date ? s : typeof s==='string'&&s.trim()?new Date(s.includes('T') ? s : s.replace(' ', 'T').replace(/\+00$/, 'Z')):new Date(NaN));
function parts(d: Date) {
  const l = new Date(d.getTime() + 3600_000); // UTC+1, sem hora de Verão
  return { y: l.getUTCFullYear(), mo: l.getUTCMonth(), d: l.getUTCDate(), wd: l.getUTCDay(), h: l.getUTCHours(), mi: l.getUTCMinutes() };
}
export const hhmm = (s: string | Date) => {
  const d=toDate(s);if(!Number.isFinite(d.getTime()))return '–:––';
  const p = parts(d);
  return `${String(p.h).padStart(2, '0')}:${String(p.mi).padStart(2, '0')}`;
};
/** "Hoje · 06:40", "Ontem · 18:10", "Quinta · 06:40", "12 Out · 06:40" */
export function when(s: string | Date) {
  const d = toDate(s);
  if(!Number.isFinite(d.getTime()))return 'Data por confirmar';
  const p = parts(d);
  const n = parts(new Date());
  const day = Math.round((Date.UTC(n.y, n.mo, n.d) - Date.UTC(p.y, p.mo, p.d)) / 86_400_000);
  const label = day === 0 ? 'Hoje' : day === 1 ? 'Ontem' : day < 7 && day > 0 ? D[p.wd] : `${p.d} ${M[p.mo]}`;
  return `${label} · ${hhmm(d)}`;
}
export const dayMonth = (s: string | Date) => {
  const d=toDate(s);if(!Number.isFinite(d.getTime()))return 'Data por confirmar';
  const p = parts(d);
  return `${p.d} ${M[p.mo]}`;
};
export const weekday = (s: string | Date) => D[parts(toDate(s)).wd]??'Data por confirmar';
export const nowLabel = () => {
  const p = parts(new Date());
  return `${D[p.wd]} · ${String(p.h).padStart(2, '0')}:${String(p.mi).padStart(2, '0')}`;
};
export const greeting = () => {
  const h = parts(new Date()).h;
  return h < 12 ? 'Bom dia' : h < 19 ? 'Boa tarde' : 'Boa noite';
};
/** "faltam 3 dias", "fecha hoje às 18:00" */
export function closesIn(s: number) {
  if (s <= 0) return 'terminou';
  const d = Math.floor(s / 86400);
  if (d >= 1) return `fecha em ${d} dia${d > 1 ? 's' : ''}`;
  const h = Math.floor(s / 3600);
  return h >= 1 ? `fecha em ${h} h` : `fecha em ${Math.ceil(s / 60)} min`;
}
export const initials = (name: string) =>
  (name??'')
    .replace(/\s*\(tu\)$/, '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('');
export const first = (name: string) => (name??'').replace(/\s*\(tu\)$/, '').split(' ')[0] ?? name;
export const SPORT: Record<string, string> = { corrida: 'Corrida' };
export const METRIC: Record<string, string> = { '1k': '1 km', '5k': '5 km', '10k': '10 km', '21k': 'Meia maratona', '42k': 'Maratona' };
