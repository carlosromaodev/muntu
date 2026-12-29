import { useMemo, useRef } from 'react';
import { LUANDA, type LL } from '../lib/geo';
import type { RealMapProps } from '../realmap.types';
import { mapPage, type LngLat, type MapState } from './page';

const lngLat = (p: LL): LngLat => [p.longitude, p.latitude];

/** Página (criada uma vez) e estado actual do mapa a partir das props do RealMap. */
export function useMapModel({ dark = false, center, zoom = 15, follow, route, routes, start, me, territory, territoryLabels = false, positionDot = false, bottomPadding = 0, peers, places, fit, interactive = true }: RealMapProps) {
  const first = useRef<string | null>(null);
  if (first.current === null) {
    const c = follow ?? me ?? center ?? fit?.[0] ?? LUANDA;
    first.current = mapPage({ center: lngLat(c), zoom, interactive, dark, territoryLabels, positionDot, fit: fit && fit.length > 1 ? fit.map(lngLat) : null });
  }
  const state: MapState = useMemo(
    () => ({
      dark,
      bottomPadding,
      territory: territory ?? null,
      places:(places??[]).map(p=>({id:p.id,label:p.label,tag:p.tag,color:p.color,p:lngLat(p.pos),selected:p.selected})),
      peers:(peers??[]).map(p=>({id:p.id,nome:p.nome,p:lngLat(p.pos),demo:p.demo,world:p.world,color:p.color})),
      routes: (routes ?? []).map((r) => ({ coords: r.coords.map(lngLat), cor: r.color })),
      route: (route ?? []).map(lngLat),
      start: start ? lngLat(start) : null,
      me: me ? lngLat(me) : null,
    }),
    [dark, bottomPadding, territory, places, peers, routes, route, start?.latitude, start?.longitude, me?.latitude, me?.longitude],
  );
  const followP = follow ? lngLat(follow) : null;
  const fitPts = fit && fit.length > 1 ? fit.map(lngLat) : null;
  const fitKey = fitPts ? fitPts.map(p=>p.map(n=>n.toFixed(5)).join(',')).join(';')+":"+Math.round(bottomPadding) : '';
  return { html: first.current, state, followP, fitPts, fitKey };
}
