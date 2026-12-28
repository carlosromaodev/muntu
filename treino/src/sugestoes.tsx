import React from 'react';
import { Text, View } from 'react-native';
import { create } from 'zustand';
import { C, T } from './theme';
import { Press, St, Txt } from './ui';
import { useApi } from './lib/query';
import type { LL } from './lib/geo';
import { dur, km } from './lib/fmt';

/** Voltas pelas ruas calculadas pela API (OpenStreetMap, sem chave). */
export type Sugestao = { id: string; distanciaM: number; duracaoS: number; pontos: [number, number][] };
export const SUG_CORES = [C.accent, '#2f6f8f', '#4d8a5a'];
export const toCoords = (s: { pontos: [number, number][] }): LL[] => s.pontos.map(([latitude, longitude]) => ({ latitude, longitude }));

/** Pede as voltas para `km` a partir de `here` (espera pela posição). */
export function useSugestoes(here: LL | null | undefined, kmAlvo: number) {
  const path = here ? `/percursos/sugestoes?lat=${here.latitude.toFixed(5)}&lng=${here.longitude.toFixed(5)}&km=${kmAlvo}` : null;
  return useApi<{ sugestoes: Sugestao[] }>(path);
}

/** O percurso escolhido para a próxima corrida: aparece a cinzento por baixo do teu traço ao vivo. */
type Plano = { pontos: LL[]; distanciaM: number; titulo: string } | null;
export const usePlano = create<{ plano: Plano; setPlano: (p: Plano) => void }>((set) => ({ plano: null, setPlano: (plano) => set({ plano }) }));

/** Linhas para o mapa: a escolhida a laranja, as outras finas na sua cor. */
export function sugestaoLinhas(list: Sugestao[] | undefined, pick: number) {
  const all = list ?? [];
  return {
    route: all[pick] ? toCoords(all[pick]!) : undefined,
    routes: all.map((s, i) => (i === pick ? null : { coords: toCoords(s), color: SUG_CORES[i % 3]! + '99' })).filter(Boolean) as { coords: LL[]; color: string }[],
    fit: all.length ? all.flatMap(toCoords) : undefined,
  };
}

/** Área fechada pela volta (km², fórmula do laço em metros): é o território que ganhas se a fechares. */
export function loopKm2(pts: [number, number][]) {
  if (pts.length < 3) return 0;
  const lat0 = (pts[0]![0] * Math.PI) / 180;
  const xy = pts.map(([la, lo]) => [lo * 111_320 * Math.cos(lat0), la * 110_540] as const);
  let a = 0;
  for (let i = 0; i < xy.length; i++) {
    const [x1, y1] = xy[i]!;
    const [x2, y2] = xy[(i + 1) % xy.length]!;
    a += x1 * y2 - x2 * y1;
  }
  return Math.abs(a) / 2 / 1e6;
}
/** Linhas do CR1: traço da cor da volta (34 × 6), distância e porque é boa; a escolhida em fundo claro. */
export function SugestaoLista({ list, pick, onPick, start = 0, marcas }: { list: Sugestao[]; pick: number; onPick: (i: number) => void; start?: number; marcas?: Record<string, number> }) {
  const areas = list.map((x) => loopKm2(x.pontos));
  const big = areas.indexOf(Math.max(...areas));
  // Só uma volta leva cada etiqueta: a mais perto de 5 ou 10 km (com marca) é a da sombra; a de maior área fecha território.
  const recKm = marcas?.['5k'] ? 5 : marcas?.['10k'] ? 10 : null;
  const dists = list.map((x) => (recKm ? Math.abs(x.distanciaM / 1000 - recKm) : Infinity));
  const shadowI = recKm && Math.min(...dists) < 0.8 ? dists.indexOf(Math.min(...dists)) : -1;
  const why = (x: Sugestao, i: number) => {
    const k = x.distanciaM / 1000;
    if (i === shadowI) return `Sombra: o teu melhor ${dur(marcas![recKm === 5 ? '5k' : '10k']!)}`;
    if (i === big && areas[i]! > 0.05) return `Fecha território · ${String(Math.round(areas[i]! * 10) / 10).replace('.', ',')} km²`;
    return `Começa e acaba aqui · cerca de ${dur(Math.round(k * 360))}`;
  };
  return (
    <View>
      {list.map((x, i) => (
        <Press key={x.id} onPress={() => onPick(i)} feedback="select" scaleTo={1} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8, borderTopWidth: 1, borderColor: C.line, backgroundColor: pick === i ? '#f4f1ea' : 'transparent' }}>
          <View style={{ width: 34, height: 6, backgroundColor: SUG_CORES[i % 3] }} />
          <View style={{ flex: 1, gap: 2 }}>
            <Txt style={{ fontFamily: 'Outfit_500Medium', fontSize: 14 }}>{`${km(x.distanciaM, 1)} km`}</Txt>
            <Text style={{ fontFamily: 'Outfit_400Regular', fontSize: 12, color: C.muted }}>{why(x, i)}</Text>
          </View>
          {pick === i ? <St t="Escolhido" tone="o" /> : null}
        </Press>
      ))}
    </View>
  );
}
