import React, { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { C } from './theme';
import { useMapModel } from './map/props';
import type { MapMsg, MapOut } from './map/page';
import type { RealMapProps } from './realmap.types';

/* Web: a mesma página do mapa (MapLibre + OpenFreeMap, sem chave) num iframe. */
export function RealMap(props: RealMapProps) {
  const { height = 220, style, dark, onRegion, onPlace,onPeer } = props;
  const { html, state, followP, fitPts, fitKey } = useMapModel(props);
  const frame = useRef<HTMLIFrameElement | null>(null);
  const [ready, setReady] = useState(false);
  // Blob com a origem da app (no srcdoc a origem é opaca e o MapLibre não consegue criar os workers).
  const [src] = useState(() => URL.createObjectURL(new Blob([html], { type: 'text/html' })));
  useEffect(() => () => URL.revokeObjectURL(src), [src]);
  const send = (m: MapMsg) => frame.current?.contentWindow?.postMessage({ muntuMapa: 2, m }, '*');
  const region = useRef(onRegion);
  region.current = onRegion;
  const place=useRef(onPlace);place.current=onPlace;
  const peer=useRef(onPeer);peer.current=onPeer;
  useEffect(() => {
    const on = (e: MessageEvent) => {
      if (e.source !== frame.current?.contentWindow || !e.data || e.data.muntuMapa !== 1) return;
      const m = e.data.m as MapOut;
      if (m.t === 'ready') setReady(true);
      else if (m.t === 'region') region.current?.({ latitude: m.lat, longitude: m.lng });
      else if(m.t==='place'&&typeof m.id==='string')place.current?.(m.id);
      else if(m.t==='peer'&&typeof m.id==='string')peer.current?.(m.id);
    };
    window.addEventListener('message', on);
    return () => window.removeEventListener('message', on);
  }, []);
  useEffect(() => {
    if (ready) send({ t: 'state', s: state });
  }, [ready, state]);
  useEffect(() => {
    if (ready && followP) send({ t: 'follow', p: followP });
  }, [ready, followP?.[0], followP?.[1], props.recenterKey]);
  useEffect(() => {
    if (ready && fitPts) send({ t: 'fit', pts: fitPts });
  }, [ready, fitKey]);
  return (
    <View style={[{ height, backgroundColor: dark ? C.dk2 : C.sand, overflow: 'hidden' }, style]}>
      {React.createElement('iframe', { ref: frame, src, title: 'Mapa', style: { border: 0, width: '100%', height: '100%', display: 'block' } })}
    </View>
  );
}
