import React, { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import Animated, { useAnimatedProps, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Polyline, Rect } from 'react-native-svg';
import { C } from './theme';
import { timing } from './motion';

const ACircle = Animated.createAnimatedComponent(Circle);

export type MapCircle = { x: number; y: number; r: number; color: string; me?: boolean; label?: string; dashed?: boolean };
export type MapPin = { x: number; y: number; color?: string; me?: boolean; start?: boolean; label?: string };

/*
 * Ruas de Talatona desenhadas à mão, em coordenadas relativas (0 a 1).
 * No desenho os mapas são OpenStreetMap em tons de areia; aqui fica uma
 * versão vectorial, leve e igual no telemóvel e na web.
 */
const ROADS: [number, number][][] = [
  [[0, 0.22], [0.35, 0.3], [0.62, 0.26], [1, 0.34]],
  [[0, 0.62], [0.3, 0.58], [0.55, 0.66], [1, 0.6]],
  [[0.18, 0], [0.22, 0.4], [0.16, 1]],
  [[0.58, 0], [0.52, 0.45], [0.6, 1]],
  [[0.82, 0], [0.86, 0.5], [0.8, 1]],
  [[0.3, 0.58], [0.4, 0.85], [0.62, 1]],
];
const MAIN: [number, number][] = [[0, 0.45], [0.4, 0.42], [0.7, 0.5], [1, 0.46]];

/** Mapa de território: ruas, círculos de cada atleta (o teu a cheio) e marcas. */
export function TerritoryMap({ height = 220, circles = [], pins = [], route, dark = false }: { height?: number; circles?: MapCircle[]; pins?: MapPin[]; route?: [number, number][]; dark?: boolean }) {
  const [w, setW] = useState(0);
  const bg = dark ? C.dk2 : C.sand;
  const road = dark ? '#45423d' : '#f6f2e6';
  const main = dark ? '#57534c' : '#fbfaf7';
  const pt = (p: [number, number]) => `${p[0] * w},${p[1] * height}`;
  return (
    <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ height, backgroundColor: bg, overflow: 'hidden' }}>
      {w > 0 ? (
        <Svg width={w} height={height}>
          <Rect x={w * 0.64} y={height * 0.08} width={w * 0.14} height={height * 0.14} fill={dark ? '#2f3a30' : '#dfe3cf'} />
          <Rect x={w * 0.05} y={height * 0.7} width={w * 0.1} height={height * 0.2} fill={dark ? '#2f3a30' : '#dfe3cf'} />
          {ROADS.map((r, i) => (
            <Polyline key={i} points={r.map(pt).join(' ')} fill="none" stroke={road} strokeWidth={5} />
          ))}
          <Polyline points={MAIN.map(pt).join(' ')} fill="none" stroke={main} strokeWidth={9} />
          {circles.map((c, i) => (
            <Zone key={i} c={c} w={w} h={height} />
          ))}
          {route ? <Polyline points={route.map(pt).join(' ')} fill="none" stroke={C.accent} strokeWidth={4} strokeLinejoin="miter" strokeLinecap="square" /> : null}
          {pins.map((p, i) =>
            p.me ? (
              <Rect key={i} x={p.x * w - 9} y={p.y * height - 9} width={18} height={18} fill={C.accent} stroke={C.paper} strokeWidth={3} />
            ) : p.start ? (
              <Rect key={i} x={p.x * w - 7} y={p.y * height - 7} width={14} height={14} fill={dark ? C.ink : C.paper} stroke={dark ? C.paper : C.ink} strokeWidth={3} />
            ) : (
              <Rect key={i} x={p.x * w - 7} y={p.y * height - 7} width={14} height={14} fill={p.color ?? C.ink} stroke={C.paper} strokeWidth={3} />
            ),
          )}
        </Svg>
      ) : null}
      {w > 0
        ? [...circles.filter((c) => c.label).map((c) => ({ x: c.x, y: c.y, t: c.label!, col: c.color, dx: 0 })), ...pins.filter((p) => p.label).map((p) => ({ x: p.x, y: p.y, t: p.label!, col: p.me ? C.accent : p.color ?? C.ink, dx: 14 }))].map((l, i) => (
            <View key={i} style={{ position: 'absolute', left: l.x * w + l.dx, top: l.y * height - 9, transform: l.dx ? [] : [{ translateX: -30 }] }}>
              <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 10, letterSpacing: 1, textTransform: 'uppercase', backgroundColor: l.col, color: l.col === C.paper ? C.ink : C.paper, paddingHorizontal: 6, paddingVertical: 4 }}>{l.t}</Text>
            </View>
          ))
        : null}
    </View>
  );
}

/** Um círculo de território: o teu a cheio, com traço mais grosso. */
function Zone({ c, w, h }: { c: MapCircle; w: number; h: number }) {
  return (
    <Circle
      cx={c.x * w}
      cy={c.y * h}
      r={c.r}
      fill={c.color}
      fillOpacity={c.me ? 0.34 : 0.24}
      stroke={c.color}
      strokeWidth={c.me ? 3 : 2}
      strokeDasharray={c.dashed ? '5 5' : undefined}
    />
  );
}

/** Traço de percurso circular que se desenha (ex.: território a fechar). */
export function RingProgress({ size = 220, pct, color = C.accent, track = C.dkLine, stroke = 6 }: { size?: number; pct: number; color?: string; track?: string; stroke?: number }) {
  const r = (size - stroke) / 2;
  const len = 2 * Math.PI * r;
  const v = useSharedValue(0);
  useEffect(() => {
    v.value = withTiming(pct, timing(800));
  }, [pct, v]);
  const p = useAnimatedProps(() => ({ strokeDashoffset: len * (1 - v.value) }));
  return (
    <Svg width={size} height={size}>
      <Circle cx={size / 2} cy={size / 2} r={r} stroke={track} strokeWidth={stroke} fill="none" />
      <ACircle cx={size / 2} cy={size / 2} r={r} stroke={color} strokeWidth={stroke} fill="none" strokeDasharray={`${len} ${len}`} strokeLinecap="square" transform={`rotate(-90 ${size / 2} ${size / 2})`} animatedProps={p} />
    </Svg>
  );
}
