import { Platform, TextStyle } from 'react-native';

/**
 * Cores do MUNTU RUN, tal como no guia de marca: a paleta MUNTU sem tons
 * novos. Em actividade o fundo é grafite; o laranja marca o que acontece agora
 * (tu, o ao vivo, a meta).
 */
export const C = {
  ink: '#1d1c1a', // grafite: fundo em actividade
  paper: '#fbfaf7', // papel: fundo em repouso
  sand: '#ebe6d6', // areia: superfícies
  sandHover: '#e0d9c5',
  line: '#e4e0d6',
  lineStrong: '#d9d4c4',
  muted: '#6b675f',
  grey: '#55524b',
  faint: '#8c877d',
  accent: '#c8640c', // laranja: tu · ao vivo · meta
  accentHover: '#b35a0b',
  earth: '#9a4c08', // terra: destaque escuro
  // superfícies do modo escuro (actividade)
  dk2: '#2a2926',
  dk3: '#34322f',
  dkLine: '#3a3834',
  dkMuted: '#b5b0a5',
  ok: '#2e7d4f',
  okBg: '#e3efe6',
  okDk: '#5fb37f',
  warn: '#7a5800',
  warnBg: '#f5ecd0',
  warnDk: '#e0b23c',
  bad: '#b42318',
  badBg: '#f7e1de',
  badDk: '#e5675c',
} as const;

/** Cores de dados: tu em laranja, o adversário em papel, os restantes em cinza. */
export const DATA = { me: C.accent, rival: C.paper, other: C.faint } as const;

/** Zonas de intensidade Z1 a Z5. */
export const ZONES = ['#d9d4c4', '#c9b48a', '#d49a4e', '#c8640c', '#7a3a06'] as const;

/** Cores de território (uma por atleta na cidade). */
export const TERRITORY = [
  { name: 'Laranja', hex: '#c8640c' },
  { name: 'Aço', hex: '#2f6f8f' },
  { name: 'Ameixa', hex: '#7a4f9a' },
  { name: 'Musgo', hex: '#4d8a5a' },
  { name: 'Ocre', hex: '#a8842a' },
  { name: 'Rosa', hex: '#b5536f' },
  { name: 'Lagoa', hex: '#2f8f86' },
  { name: 'Índigo', hex: '#3f4f9a' },
] as const;

export const F = {
  300: 'Outfit_300Light',
  400: 'Outfit_400Regular',
  500: 'Outfit_500Medium',
  600: 'Outfit_600SemiBold',
} as const;
export type Weight = keyof typeof F;

/** Estilo de texto a partir dos valores do desenho (px, peso, espaçamento em em). */
export function type(size: number, weight: Weight = 400, trackingEm = 0, upper = false): TextStyle {
  return {
    fontFamily: F[weight],
    fontSize: size,
    letterSpacing: trackingEm ? +(size * trackingEm).toFixed(2) : 0,
    fontVariant: ['tabular-nums'],
    ...(upper ? { textTransform: 'uppercase' as const } : null),
    ...(Platform.OS === 'android' ? { includeFontPadding: false } : null),
  };
}

/** Presets do desenho "MUNTU RUN" (.lab, .tt, .p, .pb…). */
export const T = {
  lab: type(10, 600, 0.22, true),
  title: { ...type(26, 400, 0.16, true), lineHeight: 28 },
  h3: { ...type(24, 400, 0.16, true), lineHeight: 26 },
  btn: type(11, 600, 0.18, true),
  mini: type(10, 600, 0.16, true),
  chip: type(10, 600, 0.14, true),
  tab: type(9, 600, 0.12, true),
  status: type(10, 600, 0.14, true),
  p: { ...type(13), lineHeight: 19 },
  body: type(14),
  bodyStrong: type(14, 500),
  small: type(12),
  value: type(15, 500),
} as const;

export const GUTTER = 24;
