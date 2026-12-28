import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, AppState, Easing, Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useReducedMotion } from 'react-native-reanimated';
import { router, useFocusEffect } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Logo, Mark } from '../brand';
import { C, F, GUTTER, T } from '../theme';
import { useSession } from '../lib/api';
import { useFrame } from '../responsive';
import { haptic } from '../motion';
import { RealMap } from '../realmap';
import type { TerritoryFC } from '../realmap.types';
import { RunPreview, RunScene } from '../RunScene';

function useQuietMotion() {
  const [quiet, setQuiet] = useState(useReducedMotion());
  useEffect(() => {
    let epoch = 0;
    function read() {
      const id = ++epoch;
      AccessibilityInfo.isReduceMotionEnabled().then(value => { if (epoch === id) setQuiet(value); }).catch(() => {});
    }
    const system = AccessibilityInfo.addEventListener('reduceMotionChanged', value => { ++epoch; setQuiet(value); });
    const foreground = AppState.addEventListener('change', state => { if (state === 'active') read(); });
    read();
    return () => { ++epoch; system.remove(); foreground.remove(); };
  }, []);
  return quiet;
}

export function IntroScreen() {
  const token = useSession(s => s.accessToken);
  const hydrated = useSession(s => s.hydrated);
  const quiet = useQuietMotion();
  const { width, height } = useFrame();
  const compact = height < 590;
  const size = Math.min(compact ? 27 : 31, (width - 2 * GUTTER) / 7.8);
  const progress = useRef(new Animated.Value(0)).current;
  const [done, setDone] = useState(false);
  const left = useRef(false);
  useEffect(() => {
    if (done) return;
    if (quiet) { progress.setValue(1); setDone(true); return; }
    const animation = Animated.timing(progress, { toValue: 1, duration: 1320, easing: Easing.linear, useNativeDriver: true, isInteraction: false });
    animation.start(({ finished }) => { if (finished) setDone(true); });
    return () => animation.stop();
  }, [quiet, done, progress]);
  useEffect(() => {
    if (done && hydrated && token && !left.current) {
      left.current = true;
      router.replace('/inicio');
    }
  }, [done, hydrated, token]);
  const active = hydrated && !token && done;
  const enter = () => {
    if (!active || left.current) return;
    left.current = true;
    haptic('tap');
    router.replace(useSession.getState().accessToken ? '/inicio' : '/boas-vindas');
  };
  // O espaço de RUN permanece reservado para que MUNTU não se desloque.
  const fade = (a: number, b: number) => progress.interpolate({
    inputRange: [a, b], outputRange: [0, 1], extrapolate: 'clamp',
  });
  const rotate = progress.interpolate({
    inputRange: [0, .08, .21, .36, .47, 1],
    outputRange: ['-45deg', '-40deg', '-18deg', '-3deg', '0deg', '0deg'],
  });
  const scale = progress.interpolate({ inputRange: [0, .18, .43, 1], outputRange: [.88, .965, 1, 1] });
  const reveal = progress.interpolate({ inputRange: [.32, .45, .59], outputRange: [-7, -1.5, 0], extrapolate: 'clamp' });
  const lift = progress.interpolate({ inputRange: [.64, .81, 1], outputRange: [6, 1.5, 0], extrapolate: 'clamp' });
  const word = { fontSize: size, fontFamily: F[500], letterSpacing: size * .02, color: C.ink, includeFontPadding: false };
  return (
    <SafeAreaView style={s.page}>
      <StatusBar style="dark" />
      <ScrollView contentContainerStyle={s.intro} bounces={false} showsVerticalScrollIndicator={false}>
        <View accessible accessibilityRole="image" accessibilityLabel="MUNTU RUN" style={s.lockup}>
          <Animated.View style={quiet ? undefined : { opacity: fade(0, .21), transform: [{ rotate }, { scale }] }}>
            <Mark size={size * 1.28} color={C.ink} />
          </Animated.View>
          <Text allowFontScaling={false} style={[word, { marginLeft: size * .32 }]}>MUNTU</Text>
          <Animated.View style={quiet ? undefined : { opacity: fade(.32, .58), transform: [{ translateX: reveal }] }}>
            <Text allowFontScaling={false} style={[word, { color: C.earth, fontFamily: F[600], marginLeft: size * .21 }]}>RUN</Text>
          </Animated.View>
        </View>
        <Animated.View accessibilityElementsHidden={!active} importantForAccessibility={active ? 'auto' : 'no-hide-descendants'} pointerEvents={active ? 'auto' : 'none'}
          style={{ width:'100%',maxWidth:320,marginTop:compact ? 32 : 48,opacity:hydrated && !token ? fade(.64,1) : 0,transform:[{translateY:lift}] }}>
          <Text style={[s.heading,{ textAlign:'center',fontSize:22 }]}>Corre ao teu ritmo.</Text>
          <Pressable accessibilityRole="button" accessibilityHint="Conhece a aplicação e entra na tua conta" disabled={!active} onPress={enter}
            style={({pressed})=>[s.cta,{ marginTop:26, backgroundColor:pressed ? C.grey : C.ink }]}>
            <Text style={[T.btn,s.buttonText]}>Começar a correr</Text>
          </Pressable>
        </Animated.View>
      </ScrollView>
      <View accessible accessibilityRole="image" accessibilityLabel="Desenvolvido pela CAVINOVA"
        style={{ alignItems: 'center', gap: 6, paddingTop: 8, paddingBottom: compact ? 10 : 20 }}>
        <Text style={[T.small, { color: C.muted }]}>Desenvolvido pela</Text>
        <Image source={require('../../assets/cavinova.png')} accessible={false} resizeMode="contain"
          fadeDuration={0} style={{ width: 108, height: 108 * 30 / 161 }} />
      </View>
    </SafeAreaView>
  );
}

const cards = [
  ['Corrida com GPS', 'O teu ritmo no mapa', 'Grava o percurso e acompanha o tempo, a distância e o ritmo de cada corrida.'],
  ['Competição', 'Cada segundo conta', 'Desafia um amigo para um despique ou tenta superar o teu tempo no mesmo percurso.'],
  ['Território', 'Fecha o círculo', 'Corre à volta de uma zona e regressa ao ponto de partida para a marcar com a tua cor.'],
  ['Comunidade', 'Uma meta em equipa', 'Cria uma estafeta com amigos. Cada corrida soma quilómetros à meta do grupo.'],
] as const;

// Polígono de exemplo em Talatona. O mapa não pede a posição do dispositivo.
const demo: TerritoryFC = {
  type: 'FeatureCollection',
  features: [{
    type: 'Feature',
    properties: { atletaId: 'demo', nome: 'Meu território', eu: true, cor: C.accent, km2: .127 },
    geometry: { type: 'MultiPolygon', coordinates: [[[
      [13.1806, -8.9166], [13.1821, -8.9156], [13.1852, -8.91595], [13.1854, -8.9175],
      [13.1833, -8.91855], [13.181, -8.918], [13.1806, -8.9166],
    ]]] },
  }],
};
const center = { latitude: -8.917, longitude: 13.183 };

function TerritoryCard({ height }: { height: number }) {
  return (
    <View style={{ height, justifyContent: 'center', alignItems: 'center', backgroundColor: C.sand }}
      pointerEvents="none" accessible accessibilityLabel="Meu território, zona de exemplo em Talatona, Luanda">
      <RealMap style={StyleSheet.absoluteFill} height={height} center={center} zoom={14.7} interactive={false} territory={demo} />
      <View style={s.mapTag}>
        <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: C.warnDk }} />
        <Text style={[T.small, { fontFamily: F[500], color: C.paper }]}>Meu território</Text>
      </View>
    </View>
  );
}

export function WelcomeScreen() {
  const { width, height } = useFrame();
  const quiet = useQuietMotion();
  const ref = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const [index, setIndex] = useState(0);
  const opening = useRef(false);
  useFocusEffect(React.useCallback(() => { opening.current = false; }, []));
  const openAccount = (existing: boolean) => {
    if (opening.current) return;
    opening.current = true;
    haptic();
    if (useSession.getState().accessToken) router.replace('/inicio');
    else router.push(existing ? '/conta/numero?entrar=1' : '/conta/numero');
  };
  const w = width - GUTTER * 2;
  const h = Math.round(w * 244 / 416);
  const compact = height < 700;
  const go = (i: number) => {
    setIndex(i);
    ref.current?.scrollTo({ x: w * i, animated: !quiet });
  };
  useEffect(() => { ref.current?.scrollTo({ x: index * w, animated: false }); }, [w]);
  return (
    <SafeAreaView style={s.page}>
      <StatusBar style="dark" />
      <ScrollView bounces={false} showsVerticalScrollIndicator={false}
        contentContainerStyle={{ flexGrow: 1, paddingHorizontal: GUTTER, paddingVertical: compact ? 10 : 18 }}>
        <View style={[s.between, { marginBottom: compact ? 12 : 22 }]}>
          <Logo size={17} />
          <Text accessibilityLiveRegion="polite" accessibilityLabel={'Cartão ' + (index + 1) + ' de ' + cards.length}
            style={[T.mini, { color: C.muted }]}>0{index + 1} / 0{cards.length}</Text>
        </View>
        <View>
          <ScrollView ref={ref} horizontal pagingEnabled showsHorizontalScrollIndicator={false} bounces={false}
            onMomentumScrollEnd={e => setIndex(Math.max(0, Math.min(cards.length - 1, Math.round(e.nativeEvent.contentOffset.x / w))))}>
            {cards.map(([eyebrow, title, copy], i) => (
              <View key={title} style={{ width: w }} accessibilityElementsHidden={index !== i}
                importantForAccessibility={index === i ? 'auto' : 'no-hide-descendants'}>
                {i !== 2 ? <RunScene index={i} height={h} /> : index >= 1 ? <TerritoryCard height={h} /> :
                  <View style={{ height: h, backgroundColor: C.sand }} />}
                <RunPreview index={i} />
                <Text style={[T.lab, { color: C.earth, marginTop: compact ? 16 : 24 }]}>{eyebrow}</Text>
                <Text accessibilityRole="header" style={[s.heading, { fontSize: w < 305 ? 24 : 27, marginTop: 6 }]}>{title}</Text>
                <Text style={[s.copy, { marginTop: 8 }]}>{copy}</Text>
              </View>
            ))}
          </ScrollView>
        </View>
        <View style={[s.between, { marginVertical: compact ? 4 : 8, flexWrap: 'wrap' }]}>
          <View style={{ flexDirection: 'row' }}>
            {cards.map(([label], i) => (
              <Pressable key={label} accessibilityLabel={label} accessibilityRole="button"
                accessibilityState={{ selected: index === i }} onPress={() => go(i)}
                style={{ width: 44, height: 44, justifyContent: 'center' }}>
                <View style={{ height: 3, width: 36, backgroundColor: index === i ? C.accent : C.lineStrong }} />
              </Pressable>
            ))}
          </View>
          {index < cards.length - 1 ? (
            <Pressable accessibilityRole="button" accessibilityLabel={'Seguinte. ' + cards[index + 1]![0]}
              onPress={() => go(index + 1)} style={{ minHeight: 44, justifyContent: 'center' }}>
              {({ pressed }) => <Text style={[T.bodyStrong, { color: pressed ? C.earth : C.ink }]}>Seguinte  →</Text>}
            </Pressable>
          ) : null}
        </View>
        <View style={{ flex: 1, minHeight: 6 }} />
        <Pressable accessibilityRole="button" style={({ pressed }) => [s.cta, { backgroundColor: pressed ? C.grey : C.ink }]}
          onPress={() => openAccount(false)}>
          <Text style={[T.btn, s.buttonText]}>Criar conta</Text>
        </Pressable>
        <Pressable accessibilityRole="button" style={({ pressed }) => [s.cta, { marginTop: 4, backgroundColor: pressed ? C.sand : '#fff' }]}
          onPress={() => openAccount(true)}>
          <Text style={[T.btn, { color: C.ink, textAlign: 'center' }]}>Já tenho conta</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}
const s = StyleSheet.create({
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  mapTag: { flexDirection: 'row', gap: 7, alignItems: 'center', backgroundColor: C.ink, paddingHorizontal: 11, paddingVertical: 7 },
  page:{flex:1,backgroundColor:'#fff'},
  intro:{flexGrow:1,alignItems:'center',justifyContent:'center',padding:GUTTER},
  cta:{minHeight:54,alignItems:'center',justifyContent:'center',paddingHorizontal:16,paddingVertical:14},
  buttonText:{textAlign:'center',color:C.paper},
  lockup: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  heading:{fontFamily:F[500],fontSize:28,color:C.ink},
  copy:{fontFamily:F[400],fontSize:15,lineHeight:22,color:C.grey},
});
