import React, { memo } from 'react';
import { Text, View } from 'react-native';
import Svg, { Circle, Ellipse, Line, Path, Rect } from 'react-native-svg';
import { C, T } from './theme';

/**
 * Geometria do símbolo MUNTU, variante C (8 raios em forma de seta), a usada
 * na intro do MUNTU RUN. Devolve o anel e os segmentos de cada raio.
 */
export function markRays() {
  const rays: { x1: number; y1: number; x2: number; y2: number; w: number }[][] = [];
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4 - Math.PI / 2;
    const p = (r: number) => [50 + r * Math.cos(a), 50 + r * Math.sin(a)] as const;
    const [x1, y1] = p(28);
    const [bx, by] = p(38);
    rays.push([
      { x1, y1, x2: bx, y2: by, w: 7 },
      ...[-0.6, 0.6].map((o) => ({ x1: bx, y1: by, x2: bx + 9 * Math.cos(a + o), y2: by + 9 * Math.sin(a + o), w: 6 })),
    ]);
  }
  return rays;
}
const RAYS = markRays();

export const Mark = memo(function Mark({ size = 24, color = C.accent }: { size?: number; color?: string }) {
  return (
    <Svg viewBox="0 0 100 100" width={size} height={size} accessibilityLabel="Símbolo MUNTU">
      <Circle cx={50} cy={50} r={17} fill="none" stroke={color} strokeWidth={8} />
      {RAYS.flat().map((l, i) => (
        <Line key={i} {...l} stroke={color} strokeWidth={l.w} strokeLinecap="round" />
      ))}
    </Svg>
  );
});

/** Logotipo: símbolo, palavra MUNTU e a etiqueta laranja RUN. */
export function Logo({ color = C.ink, size = 18 }: { color?: string; size?: number }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
      <Mark size={size + 6} color={color === C.ink ? C.accent : color} />
      <Text style={{ fontFamily: 'Outfit_500Medium', fontSize: size, letterSpacing: size * 0.02, color }}>MUNTU</Text>
      <View style={{ backgroundColor: C.accent, paddingVertical: 4, paddingLeft: 7, paddingRight: 5, borderRadius: 2 }}>
        <Text style={[T.tab, { letterSpacing: 1.6, color: C.ink }]}>RUN</Text>
      </View>
    </View>
  );
}

/* ───────────── ícones: grelha 24, traço 1,6, terminações rectas ───────────── */

export type IconName =
  | 'run' | 'bike' | 'gym' | 'swim' | 'hiit' | 'mountain' | 'timer' | 'territory' | 'race' | 'club' | 'trophy' | 'recovery'
  | 'home' | 'compete' | 'community' | 'profile' | 'bell' | 'qr' | 'chevron' | 'ghost' | 'relay' | 'chase' | 'arena' | 'gift'
  | 'lock' | 'calendar' | 'device' | 'chart' | 'route' | 'book' | 'plus' | 'check' | 'flag'
  | 'camera' | 'image' | 'search' | 'pin' | 'walk' | 'contacts' | 'motion' | 'message' | 'settings' | 'warn' | 'edit' | 'share' | 'list' | 'close'
  | 'wallet' | 'shield' | 'link' | 'mic' | 'more' | 'star' | 'phone' | 'heart' | 'eye' | 'pencil' | 'globe' | 'flame' | 'clap'
  | 'send' | 'play' | 'download' | 'crown' | 'folder' | 'bank' | 'building' | 'up' | 'down' | 'target' | 'doc' | 'whatsapp'
  | 'instagram' | 'tiktok' | 'facebook' | 'youtube' | 'reply' | 'forward' | 'speaker' | 'mute' | 'addPerson' | 'cash' | 'dice'
  | 'grid' | 'nodes' | 'clock' | 'chat' | 'scan' | 'filter' | 'trend' | 'video' | 'ghostDash' | 'sun' | 'micRound';

/* Traços iguais aos símbolos do desenho (<symbol id="i…">); "currentColor" segue a cor do ícone. */
const P: Record<IconName, React.ReactNode> = {
  run: <><Circle cx={14} cy={4.5} r={1.8} /><Path d="M9 21l2.5-6 3 2.5V22M7 11l3-3h4l2 4 3 1M11.5 15L13 9" /></>,
  bike: <><Circle cx={5.5} cy={16.5} r={3.5} /><Circle cx={18.5} cy={16.5} r={3.5} /><Path d="M5.5 16.5L9 9h6l3.5 7.5M12 16.5L9 9M14 6h2.5" /></>,
  gym: <Path d="M3 9v6M6 6v12M18 6v12M21 9v6M6 12h12" />,
  swim: <><Circle cx={16} cy={6} r={1.8} /><Path d="M3 18c2 0 2-1.5 4.5-1.5S10 18 12 18s2-1.5 4.5-1.5S19 18 21 18M7 14l4-5 3 3 3-2" /></>,
  hiit: <Path d="M13 2L4 14h7l-1 8 9-12h-7z" />,
  mountain: <Path d="M2 20l7-12 4 6 3-4 6 10H2z" />,
  timer: <><Circle cx={12} cy={12} r={8.5} /><Path d="M12 7v5l3 2" /></>,
  clock: <><Circle cx={12} cy={12} r={8.5} /><Path d="M12 7v5l3 2" /></>,
  territory: <><Circle cx={12} cy={12} r={8.5} strokeDasharray="3 2.2" /><Circle cx={12} cy={12} r={2.2} /></>,
  race: <Path d="M5 21V4h11l-2 4 2 4H5" />,
  flag: <Path d="M5 21V4h11l-2 4 2 4H5" />,
  club: <><Circle cx={9} cy={8} r={3} /><Path d="M3 20c.6-3.4 3-5.5 6-5.5s5.4 2.1 6 5.5M16 5.5a3 3 0 0 1 0 5.5M18 14.8c1.6.8 2.7 2.6 3 5.2" /></>,
  community: <><Circle cx={9} cy={8} r={3} /><Path d="M3 20c.6-3.4 3-5.5 6-5.5s5.4 2.1 6 5.5M16 5.5a3 3 0 0 1 0 5.5M18 14.8c1.6.8 2.7 2.6 3 5.2" /></>,
  trophy: <Path d="M7 4h10v5a5 5 0 0 1-10 0zM7 6H4v2a3 3 0 0 0 3 3M17 6h3v2a3 3 0 0 1-3 3M12 14v4M8 21h8" />,
  recovery: <Path d="M12 20s-8-4.5-8-10a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 10c0 5.5-8 10-8 10zM8 11h2l1-2 2 4 1-2h2" />,
  home: <Path d="M4 20V10l8-6 8 6v10M9 20v-6h6v6" />,
  compete: <Path d="M5 21V4h11l-2 4 2 4H5" />,
  profile: <><Circle cx={12} cy={8.5} r={3.5} /><Path d="M5 20c.9-3.8 3.6-6 7-6s6.1 2.2 7 6" /></>,
  bell: <Path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 20h4" />,
  qr: <Path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 14h2v2M14 18h2v2M18 18h2v2" />,
  scan: <Path d="M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M4 12h16" />,
  chevron: <Path d="M9 6l6 6-6 6" />,
  ghost: <><Path d="M6 21V10a6 6 0 0 1 12 0v11l-2-1.5-2 1.5-2-1.5-2 1.5-2-1.5z" /><Circle cx={10} cy={11} r={0.9} fill="currentColor" /><Circle cx={14} cy={11} r={0.9} fill="currentColor" /></>,
  ghostDash: <Path d="M6 20V10a6 6 0 0 1 12 0v10l-2-2-2 2-2-2-2 2-2-2z" />,
  relay: <Path d="M4 17l9-9 3 3-9 9H4zM15 6l3 3M18 3l3 3" />,
  chase: <><Circle cx={7} cy={12} r={3} /><Circle cx={17} cy={12} r={3} /><Path d="M10 12h4M14 9l3-3M14 15l3 3" /></>,
  arena: <><Ellipse cx={12} cy={7} rx={9} ry={3.5} /><Path d="M3 7v8c0 1.9 4 3.5 9 3.5s9-1.6 9-3.5V7" /></>,
  gift: <Path d="M4 9h16v12H4zM2.5 9h19M12 9v12M12 9c-1.5-3-5-4-5-1.5S12 9 12 9zm0 0c1.5-3 5-4 5-1.5S12 9 12 9z" />,
  lock: <><Rect x={5} y={11} width={14} height={9} /><Path d="M8 11V8a4 4 0 0 1 8 0v3" /></>,
  calendar: <><Rect x={3.5} y={5} width={17} height={15} /><Path d="M3.5 10h17M8 3v4M16 3v4" /></>,
  device: <><Rect x={7} y={6} width={10} height={12} /><Path d="M9 6V3h6v3M9 18v3h6v-3" /></>,
  chart: <Path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />,
  trend: <Path d="M3 18l6-7 4 4 8-9" />,
  route: <><Circle cx={6} cy={18} r={2.2} /><Circle cx={18} cy={6} r={2.2} /><Path d="M8 18h6.5a3.5 3.5 0 0 0 0-7h-5a3.5 3.5 0 0 1 0-7H16" /></>,
  book: <Path d="M4 4h7a2 2 0 0 1 2 2v14a2 2 0 0 0-2-2H4zM20 4h-5a2 2 0 0 0-2 2v14a2 2 0 0 1 2-2h5z" />,
  plus: <Path d="M12 5v14M5 12h14" />,
  check: <Path d="M5 12.5l4.5 4.5L19 7" />,
  camera: <><Rect x={3} y={7} width={18} height={13} /><Path d="M8 7l2-3h4l2 3" /><Circle cx={12} cy={13.5} r={3.5} /></>,
  image: <><Rect x={3.5} y={5} width={17} height={14} /><Path d="M3.5 16l5-5 4 4 3-3 5 5" /></>,
  video: <><Rect x={3} y={6} width={13} height={12} /><Path d="M16 10l5-3v10l-5-3" /></>,
  search: <><Circle cx={11} cy={11} r={6} /><Path d="M20 20l-4.5-4.5" /></>,
  pin: <><Path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z" /><Circle cx={12} cy={9.5} r={2.5} /></>,
  walk: <><Circle cx={14} cy={4.5} r={2} /><Path d="M8 21l3-6 3 2v5M6 12l3-4 4 1 2 3 3 1" /></>,
  contacts: <><Rect x={4} y={3} width={16} height={18} /><Circle cx={12} cy={10} r={2.8} /><Path d="M7.5 17c.6-2 2.3-3.2 4.5-3.2s3.9 1.2 4.5 3.2M2 7h2M2 12h2M2 17h2" /></>,
  motion: <Path d="M3 12h3l2-6 4 12 2-6h7" />,
  message: <Path d="M4 5h16v11H9l-5 4zM8 9.5h8M8 12.5h5" />,
  chat: <Path d="M4 5h16v11H9l-5 4z" />,
  settings: <><Circle cx={12} cy={12} r={3} /><Path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1" /></>,
  sun: <><Circle cx={12} cy={12} r={3} /><Path d="M12 2v4M12 18v4M2 12h4M18 12h4" /></>,
  warn: <Path d="M12 3l10 18H2zM12 10v5M12 17.6v.4" />,
  edit: <Path d="M4 20l1-5L16 4l4 4L9 19zM14 6l4 4" />,
  share: <Path d="M12 3v12M7.5 7.5L12 3l4.5 4.5M5 13v8h14v-8" />,
  nodes: <><Circle cx={6} cy={12} r={2.5} /><Circle cx={18} cy={6} r={2.5} /><Circle cx={18} cy={18} r={2.5} /><Path d="M8.2 10.8l7.6-3.6M8.2 13.2l7.6 3.6" /></>,
  list: <Path d="M8 6h13M8 12h13M8 18h13M3 6h1M3 12h1M3 18h1" />,
  filter: <Path d="M4 6h16M7 12h10M10 18h4" />,
  close: <Path d="M6 6l12 12M18 6L6 18" />,
  wallet: <Path d="M3.5 7h17v12h-17zM16 13h2M3.5 7l12-3v3" />,
  shield: <Path d="M12 3l8 3v6c0 4.5-3.4 8-8 9-4.6-1-8-4.5-8-9V6zM8.5 12l2.5 2.5 4.5-5" />,
  link: <Path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />,
  mic: <><Rect x={9} y={3} width={6} height={11} /><Path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" /></>,
  micRound: <><Rect x={9} y={3} width={6} height={11} rx={3} /><Path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" /></>,
  speaker: <Path d="M4 9v6h4l5 4V5L8 9zM16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" />,
  mute: <Path d="M4 9h4l5-4v14l-5-4H4zM17 9l4 6M21 9l-4 6" />,
  more: <><Circle cx={5} cy={12} r={1.3} fill="currentColor" /><Circle cx={12} cy={12} r={1.3} fill="currentColor" /><Circle cx={19} cy={12} r={1.3} fill="currentColor" /></>,
  star: <Path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z" />,
  phone: <><Rect x={7} y={3} width={10} height={18} /><Path d="M11 18h2" /></>,
  heart: <Path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" />,
  eye: <><Path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" /><Circle cx={12} cy={12} r={3} /></>,
  pencil: <Path d="M4 17l9-9 3 3-9 9H4zM15 6l3 3M18 3l3 3" />,
  globe: <><Circle cx={12} cy={12} r={8.5} /><Path d="M3.5 12h17M12 3.5c2.5 2.5 2.5 14.5 0 17M12 3.5c-2.5 2.5-2.5 14.5 0 17" /></>,
  flame: <Path d="M12 21c-4 0-7-2.8-7-6.6 0-3.4 2.6-5.4 3.8-8.4.9 2 2 2.9 3.2 3.2C12.5 6.8 13.4 4.4 15.5 3c-.2 3 4.5 5.6 4.5 11.4 0 3.8-3.4 6.6-8 6.6z" />,
  clap: <Path d="M7 11l4-4 6 6-4 4a4 4 0 0 1-6-6zM13 5l2-2M17 7l2-1M9 4l1-2" />,
  send: <Path d="M4 12l16-8-6 16-2.5-6.5z" />,
  play: <Path d="M8 5v14l11-7z" fill="currentColor" />,
  download: <Path d="M12 4v11M7 10l5 5 5-5M5 20h14" />,
  crown: <Path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5z" />,
  folder: <Path d="M3.5 6h6l2 2h9v11h-17z" />,
  bank: <Path d="M3 9l9-5 9 5M5 9v9M10 9v9M14 9v9M19 9v9M3 20h18" />,
  building: <Path d="M4 21V4h11v17M15 9h5v12M8 8h3M8 12h3M8 16h3" />,
  up: <Path d="M12 19V5M6 11l6-6 6 6" />,
  down: <Path d="M12 5v14M6 13l6 6 6-6" />,
  target: <><Circle cx={12} cy={12} r={8} /><Circle cx={12} cy={12} r={4} /><Circle cx={12} cy={12} r={0.9} fill="currentColor" /></>,
  doc: <Path d="M6 3h9l4 4v14H6zM14 3v5h5M9 13h7M9 17h5" />,
  whatsapp: <Path d="M4 20l1.3-4A8 8 0 1 1 8 18.7zM9 8.5c0 3.5 3 6.5 6.5 6.5l1-1.6-2.2-1-1 1c-1.3-.6-2.2-1.5-2.8-2.8l1-1-1-2.2z" />,
  instagram: <><Rect x={3.5} y={3.5} width={17} height={17} rx={5} /><Circle cx={12} cy={12} r={4} /><Circle cx={17.2} cy={6.8} r={0.7} fill="currentColor" /></>,
  tiktok: <Path d="M14 3v11.5a3.5 3.5 0 1 1-3.5-3.5M14 3c.5 2.6 2.4 4.4 5 4.6" />,
  facebook: <Path d="M14 21v-8h3l.5-3.5H14V7.5c0-1 .4-1.6 1.7-1.6H18V3h-2.8C12.3 3 11 4.6 11 7.2v2.3H8V13h3v8" />,
  youtube: <><Rect x={2.5} y={5.5} width={19} height={13} rx={3.5} /><Path d="M10 9v6l5-3z" fill="currentColor" /></>,
  reply: <Path d="M18 20v-8a4 4 0 0 0-4-4H5M9 4L5 8l4 4" />,
  forward: <Path d="M6 20v-8a4 4 0 0 1 4-4h9M15 4l4 4-4 4" />,
  addPerson: <><Circle cx={9} cy={8} r={3.5} /><Path d="M2.5 20c.7-3.6 3.3-6 6.5-6s5.8 2.4 6.5 6M19 8v6M16 11h6" /></>,
  cash: <><Rect x={3} y={6} width={18} height={12} /><Circle cx={12} cy={12} r={2.6} /><Path d="M6.5 9.5v.01M17.5 14.5v.01" /></>,
  dice: <><Rect x={4} y={4} width={16} height={16} /><Circle cx={9} cy={9} r={1} fill="currentColor" /><Circle cx={15} cy={15} r={1} fill="currentColor" /><Circle cx={15} cy={9} r={1} fill="currentColor" /><Circle cx={9} cy={15} r={1} fill="currentColor" /></>,
  grid: <><Rect x={4} y={4} width={7} height={7} /><Rect x={13} y={4} width={7} height={7} /><Rect x={4} y={13} width={7} height={7} /><Rect x={13} y={13} width={7} height={7} /></>,
};

export function Icon({ name, size = 22, color = C.ink, stroke = 1.6 }: { name: IconName; size?: number; color?: string; stroke?: number }) {
  return (
    <Svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke={color} color={color} strokeWidth={stroke} strokeLinecap="square">
      {P[name]}
    </Svg>
  );
}
