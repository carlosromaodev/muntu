import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { WebView as RNWebView } from 'react-native-webview';
import { C, T } from './theme';
import { useMapModel } from './map/props';
import type { MapMsg, MapOut } from './map/page';
import type { RealMapProps } from './realmap.types';

/**
 * Mapa real no telemóvel: MapLibre com o OpenFreeMap (OpenStreetMap, gratuito e sem chave),
 * pintado com as cores do Treinos. Corre numa WebView, por isso funciona no Expo Go
 * em iPhone e Android sem Google Maps nem chaves de API.
 */
// Os tipos da WebView 14 não batem certo com os do React 19; o componente em si está bem.
const WebView = RNWebView as unknown as React.ComponentType<Record<string, unknown> & { ref?: React.Ref<WebLike> }>;
type WebLike = { injectJavaScript: (js: string) => void };

export function RealMap(props: RealMapProps) {
  const { height = 220, style, dark, onRegion, onPlace,onPeer } = props;
  const { html, state, followP, fitPts, fitKey } = useMapModel(props);
  const source = useMemo(() => ({ html, baseUrl: 'https://treinos.muntu.ao/' }), [html]);
  const web = useRef<WebLike>(null);
  const [ready, setReady] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const send = (m: MapMsg) => web.current?.injectJavaScript(`window.muntu&&window.muntu(${JSON.stringify(JSON.stringify(m))});true;`);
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
      <WebView
        ref={web}
        source={source}
        originWhitelist={['*']}
        style={{ flex: 1, backgroundColor: 'transparent' }}
        containerStyle={{ backgroundColor: 'transparent' }}
        scrollEnabled={false}
        bounces={false}
        overScrollMode="never"
        showsHorizontalScrollIndicator={false}
        showsVerticalScrollIndicator={false}
        javaScriptEnabled
        domStorageEnabled
        setSupportMultipleWindows={false}
        nestedScrollEnabled
        onMessage={(e: { nativeEvent: { data: string } }) => {
          let m: MapOut;
          try {
            m = JSON.parse(e.nativeEvent.data);
          } catch {
            return;
          }
          if (m.t === 'ready') (setReady(true), setErro(null));
          else if (m.t === 'region') onRegion?.({ latitude: m.lat, longitude: m.lng });
          else if(m.t==='place'&&typeof m.id==='string')onPlace?.(m.id);
          else if(m.t==='peer'&&typeof m.id==='string')onPeer?.(m.id);
          else if (m.t === 'erro' && !ready) setErro(m.m);
        }}
      />
      {erro ? (
        <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, padding: 8, backgroundColor: dark ? '#1d1c1acc' : '#fbfaf7dd' }}>
          <Text style={[T.small, { color: dark ? C.dkMuted : C.muted }]}>O mapa precisa de internet. {erro}</Text>
        </View>
      ) : null}
    </View>
  );
}
