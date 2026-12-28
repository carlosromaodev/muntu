import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, AppState, Easing, Image, Pressable, ScrollView, StyleSheet, Text, View, type GestureResponderEvent } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useReducedMotion } from 'react-native-reanimated';
import { router, useFocusEffect } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Logo, Mark } from '../brand';
import { C, F, GUTTER, T } from '../theme';
import { useSession } from '../lib/api';
import { useFrame } from '../responsive';
import { haptic } from '../motion';
import { RunPreview, RunScene, RunSharePreview } from '../RunScene';
import { RealMap } from '../realmap';
import type { TerritoryFC } from '../realmap.types';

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

// Dados fictícios, desenhados sobre a cartografia real de Talatona. Não
// carregamos localização, utilizadores reais ou territórios da API.
const exampleTerritories: TerritoryFC = {
  type: 'FeatureCollection',
  features: [
    { type: 'Feature', properties: { atletaId: 'demo-eu', nome: 'Meu território', cor: C.accent, eu: true, km2: .13 },
      geometry: { type: 'MultiPolygon', coordinates: [[[[13.1806,-8.9166],[13.1821,-8.9156],[13.1852,-8.91595],[13.1854,-8.9175],[13.1833,-8.91855],[13.181,-8.918],[13.1806,-8.9166]]]] } },
    { type: 'Feature', properties: { atletaId: 'demo-andre', nome: 'Território do André', cor: '#2f6f8f', eu: false, km2: .21 },
      geometry: { type: 'MultiPolygon', coordinates: [[[[13.1748,-8.9147],[13.1778,-8.9136],[13.1796,-8.9153],[13.1785,-8.9172],[13.175,-8.9165],[13.1748,-8.9147]]]] } },
    { type: 'Feature', properties: { atletaId: 'demo-lina', nome: 'Território da Lina', cor: '#4d8a5a', eu: false, km2: .18 },
      geometry: { type: 'MultiPolygon', coordinates: [[[[13.1861,-8.9136],[13.1891,-8.9139],[13.1907,-8.9161],[13.1885,-8.9175],[13.1864,-8.9162],[13.1861,-8.9136]]]] } },
  ],
};
const demoCenter = { latitude: -8.921, longitude: 13.183 };

function TerritoryCanvas({ height }: { height: number }) {
  const { width } = useFrame();
  return (
    <View style={StyleSheet.absoluteFill} accessibilityLabel="Mapa demonstrativo de Talatona, com territórios fictícios de vários corredores">
      <RealMap height={height} style={StyleSheet.absoluteFill} center={demoCenter} zoom={width < 360 ? 13.8 : 14.0}
        interactive territory={exampleTerritories} territoryLabels />
    </View>
  );
}

// Cada etapa tem a sua própria direção editorial. A cor da próxima página
// nasce do botão, cobre a área visível e só então revela o novo conteúdo.
const themes = [
  { bg: C.paper, fg: C.ink, sub: C.grey, label: C.earth, next: C.ink, nextText: C.paper },
  { bg: C.ink, fg: C.paper, sub: C.dkMuted, label: C.warnDk, next: C.sand, nextText: C.ink },
  { bg: C.sand, fg: C.ink, sub: C.grey, label: C.earth, next: C.earth, nextText: C.paper },
  { bg: C.earth, fg: C.paper, sub: C.paper, label: C.paper, next: C.paper, nextText: C.ink },
] as const;

type Reveal = { to: number; x: number; y: number; diameter: number };
export function WelcomeScreen() {
  const { width, height } = useFrame();
  const quiet = useQuietMotion();
  const [index, setIndex] = useState(0);
  const [reveal, setReveal] = useState<Reveal | null>(null);
  const root = useRef<React.ComponentRef<typeof View>>(null);
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const frame = useRef({ width, height });
  const [mapHeight, setMapHeight] = useState(height);
  const locked = useRef(false);
  const opening = useRef(false);
  const scale = useRef(new Animated.Value(0)).current;
  const veil = useRef(new Animated.Value(1)).current;
  const content = useRef(new Animated.Value(1)).current;
  const animation = useRef<Animated.CompositeAnimation | null>(null);
  const current = useRef(0);
  useFocusEffect(React.useCallback(() => { opening.current = false; }, []));
  useEffect(() => () => {
    animation.current?.stop();
    locked.current = false;
  }, []);
  const openAccount = (existing: boolean) => {
    if (opening.current || locked.current) return;
    opening.current = true;
    haptic();
    if (useSession.getState().accessToken) router.replace('/inicio');
    else router.push(existing ? '/conta/numero?entrar=1' : '/conta/numero');
  };
  const go = (i: number, event?: GestureResponderEvent) => {
    if (i === current.current || i < 0 || i >= cards.length || locked.current || opening.current) return;
    haptic('tap');
    if (quiet) {
      current.current = i; setIndex(i);
      scroll.current?.scrollTo({ y: 0, animated: false });
      return;
    }
    locked.current = true;
    const { width: w, height: h } = frame.current;
    const px = event?.nativeEvent.pageX;
    const py = event?.nativeEvent.pageY;
    // pageX inclui a margem da coluna na web. O centro horizontal e o
    // centro da base são também o ponto de partida quando não há toque.
    let initiated = false;
    const begin = (x: number, y: number) => {
      if (initiated) return;
      initiated = true;
      x = Math.max(0, Math.min(w, x)); y = Math.max(0, Math.min(h, y));
      const diameter = 2 * (Math.hypot(Math.max(x, w - x), Math.max(y, h - y)) + 4);
      scale.setValue(Math.min(.05, 40 / diameter)); veil.setValue(1);
      setReveal({ to: i, x, y, diameter });
    };
    if (px != null && py != null && root.current?.measureInWindow) {
      root.current.measureInWindow((x, y) => begin(px - x, py - y));
      // Fallback if the native view has not been measured yet.
      setTimeout(() => begin(w / 2, h - 88), 100);
    } else begin(w / 2, h - 88);
  };
  useEffect(() => {
    if (!reveal) return;
    let active = true;
    const finish = () => {
      if (!active) return;
      locked.current = false;
      content.setValue(1); setReveal(null);
    };
    const switchPage = () => {
      if (!active) return;
      current.current = reveal.to; setIndex(reveal.to);
      scroll.current?.scrollTo({ y: 0, animated: false });
    };
    if (quiet) { switchPage(); finish(); return; }
    const expand = Animated.timing(scale, { toValue: 1, duration: 400, easing: Easing.bezier(.24,.7,.24,1), useNativeDriver: true, isInteraction: false });
    animation.current = expand;
    expand.start(({ finished }) => {
      if (!finished || !active) return;
      content.setValue(0); switchPage();
      const disclose = Animated.parallel([
        Animated.timing(veil, { toValue: 0, duration: 260, easing: Easing.out(Easing.quad), useNativeDriver: true, isInteraction: false }),
        Animated.timing(content, { toValue: 1, duration: 300, easing: Easing.out(Easing.cubic), useNativeDriver: true, isInteraction: false }),
      ]);
      animation.current = disclose; disclose.start(() => finish());
    });
    return () => { active = false; animation.current?.stop(); };
  }, [reveal, quiet, scale, veil, content]);
  const palette = themes[index]!;
  const [eyebrow, title, copy] = cards[index]!;
  const compact = height < 710;
  const inset = width < 360 ? 18 : 24;
  const hero = Math.round(Math.max(150, Math.min(285, height * (compact ? .26 : .34))));
  const contentStyle = quiet ? undefined : { opacity: content, transform: [{ translateY: content.interpolate({ inputRange: [0, 1], outputRange: [9, 0] }) }] };
  const words = (
    <View style={{ paddingHorizontal: inset, gap: 9, paddingTop: compact ? 12 : 20, paddingBottom: compact ? 10 : 16 }}>
      <Text style={[T.lab, { color: palette.label }]}>{eyebrow}</Text>
      <Text accessibilityRole="header" style={[wz.headline, { color: palette.fg, fontSize: width < 360 ? 31 : compact ? 33 : 39 }]}>{title}</Text>
      <Text style={[wz.explain, { color: palette.sub }]}>{copy}</Text>
    </View>
  );
  const scene = index === 0 ? (
    <View style={{ marginHorizontal: inset }}>
      <RunSharePreview height={Math.round(Math.max(115, Math.min(245, height * (compact ? .20 : .26))))} />
    </View>
  ) : (
    <View style={{ marginHorizontal: index === 1 ? 0 : inset, overflow: 'hidden', borderRadius: index === 1 ? 0 : 17 }}>
      <RunScene index={index} height={hero} />
      <RunPreview index={index} />
    </View>
  );
  const footer = (
    <View style={[wz.footer, { paddingHorizontal: inset, borderTopColor: index === 1 ? C.dkLine : index === 3 ? '#ffffff44' : C.lineStrong },
      index === 2 && { backgroundColor: C.paper, borderTopWidth: 0 }]}>
      <View style={wz.navigation}>
        <Pressable accessibilityRole="button" accessibilityLabel="Voltar" disabled={index === 0 || !!reveal}
          onPress={event => go(index - 1, event)} style={[wz.navButton, { opacity: index === 0 ? 0 : 1 }]}>
          <Text style={[wz.arrow, { color: palette.fg }]}>‹</Text>
        </Pressable>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          {cards.map(([label], i) => (
            <Pressable key={label} accessibilityRole="button" accessibilityLabel={label} disabled={!!reveal}
              accessibilityState={{ selected: index === i }} onPress={event => go(i, event)} style={wz.stepHit}>
              <View style={{ height: 4, width: index === i ? 24 : 12, borderRadius: 4,
                backgroundColor: palette.fg, opacity: index === i ? 1 : .28 }} />
            </Pressable>
          ))}
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Saltar apresentação e criar conta" disabled={!!reveal}
          onPress={() => openAccount(false)} style={wz.navButton}>
          <Text style={[T.small, { color: palette.sub }]}>Saltar</Text>
        </Pressable>
      </View>
      <Pressable accessibilityRole="button" disabled={!!reveal}
        accessibilityLabel={index < cards.length - 1 ? 'Avançar. ' + cards[index + 1]![0] : 'Criar conta'}
        onPress={event => index < cards.length - 1 ? go(index + 1, event) : openAccount(false)}
        style={({ pressed }) => [wz.primary, { backgroundColor: palette.next, opacity: pressed ? .88 : 1 }]}>
        <Mark size={22} color={palette.nextText} />
        <Text style={[wz.primaryText, { color: palette.nextText }]}>{index < cards.length - 1 ? 'Avançar' : 'Começar a correr'}</Text>
        <Text style={[wz.arrow, { color: palette.nextText }]}>→</Text>
      </Pressable>
      <Pressable accessibilityRole="button" disabled={!!reveal} onPress={() => openAccount(true)} style={wz.login}>
        <Text style={[T.bodyStrong, { color: palette.fg }]}>Já tenho conta</Text>
      </Pressable>
    </View>
  );
  const mapIntro = (
    <View style={{ flex: 1 }}>
      <TerritoryCanvas height={mapHeight} />
      <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: inset, paddingTop: 10 }} pointerEvents="box-none">
          <View style={wz.mapPill}><Logo size={15} /></View>
          <View style={wz.mapPill}><Text style={[T.mini,{color:C.ink}]}>03 / 04</Text></View>
        </View>
        <View style={{ alignSelf:'center', marginTop: 14, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 18, backgroundColor: C.paper }} pointerEvents="none">
          <Text style={[T.small,{color:C.grey}]}>Arrasta e amplia o mapa</Text>
        </View>
        <View style={{ flex: 1 }} pointerEvents="none" />
        <View style={{ marginHorizontal: inset, marginBottom: 8, borderRadius: 18, backgroundColor:C.paper, paddingHorizontal: 15, paddingVertical: 11, gap: 7 }}>
          <Text style={[T.mini,{color:C.earth}]}>Territórios · Demonstração</Text>
          <Text accessibilityRole="header" style={[wz.headline,{fontSize:compact ? 28 : 33,color:C.ink}]}>Fecha o círculo</Text>
          <Text style={[wz.explain,{fontSize:13,lineHeight:18,color:C.grey}]}>Completa uma volta e conquista uma zona. Explora os territórios dos teus amigos.</Text>
          <Text style={[T.bodyStrong,{color:C.earth}]}>0,13 km² conquistados · volta de 1,40 km</Text>
          <View style={{flexDirection:'row',flexWrap:'wrap',gap:12}}>
            {exampleTerritories.features.map(f => <View key={f.properties.atletaId} style={{flexDirection:'row',alignItems:'center',gap:5}}>
              <View style={{width:8,height:8,borderRadius:4,backgroundColor:f.properties.cor}} />
              <Text style={[T.small,{color:C.grey}]}>{f.properties.eu ? 'Tu' : f.properties.nome.replace(/^Território d[oa] /, '')}</Text>
            </View>)}
          </View>
          <Text style={{fontSize:9,color:C.muted}}>© OpenFreeMap · © OpenStreetMap</Text>
        </View>
        {footer}
      </View>
    </View>
  );
  return (
    <SafeAreaView style={[wz.safe, { backgroundColor: palette.bg }]}>
      <StatusBar style={index === 1 || index === 3 ? 'light' : 'dark'} />
      <View ref={root} collapsable={false} style={wz.root}
        onLayout={e => {
          const { width: w, height: h } = e.nativeEvent.layout;
          frame.current = { width: w, height: h }; setMapHeight(h);
        }}>
        <Animated.View style={[{ flex: 1 },contentStyle]} pointerEvents={reveal ? 'none' : 'auto'}>
          {index === 2 ? mapIntro : <>
            <View style={[wz.header, { paddingHorizontal: inset }]}>
              <Logo size={15} color={palette.fg} />
              <Text accessibilityLiveRegion="polite" accessibilityLabel={'Etapa ' + (index + 1) + ' de ' + cards.length}
                style={[T.mini, { color: palette.sub }]}>0{index + 1} / 0{cards.length}</Text>
            </View>
            <ScrollView key="welcome-content" ref={scroll} style={{ flex: 1 }} bounces={false} showsVerticalScrollIndicator={false}
              contentContainerStyle={{ flexGrow: 1, paddingBottom: 12, justifyContent: compact ? 'flex-start' : 'center' }}>
              {index === 1 || index === 3 ? <>{words}{scene}</> : <>{scene}{words}</>}
            </ScrollView>
            {footer}
          </>}
        </Animated.View>
        {reveal && <Animated.View accessible={false} importantForAccessibility="no-hide-descendants" pointerEvents="none"
          style={{ position: 'absolute', left: reveal.x - reveal.diameter / 2, top: reveal.y - reveal.diameter / 2,
            width: reveal.diameter, height: reveal.diameter, borderRadius: reveal.diameter / 2,
            backgroundColor: themes[reveal.to]!.bg, opacity: veil, transform: [{ scale }] }} />}
      </View>
    </SafeAreaView>
  );
}
const wz = StyleSheet.create({
  safe: { flex: 1 },
  root: { flex: 1, overflow: 'hidden' },
  header: { minHeight: 54, paddingTop: 6, paddingBottom: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  headline: { fontFamily: F[600], letterSpacing: -1.4, lineHeight: undefined, includeFontPadding: false },
  explain: { fontFamily: F[400], fontSize: 15, lineHeight: 22 },
  footer: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 3, paddingBottom: 3 },
  navigation: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  navButton: { minHeight: 44, minWidth: 48, justifyContent: 'center', alignItems: 'center' },
  stepHit: { minHeight: 44, minWidth: 44, alignItems: 'center', justifyContent: 'center' },
  primary: { minHeight: 50, width: '76%', maxWidth: 244, alignSelf:'center', borderRadius: 26, paddingHorizontal: 17, paddingVertical: 9, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  mapPill: { backgroundColor: C.paper, paddingHorizontal: 12, minHeight: 42, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  primaryText: { fontFamily: F[600], fontSize: 16, flex: 1 },
  arrow: { fontFamily: F[400], fontSize: 24, includeFontPadding: false },
  login: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
});
const s = StyleSheet.create({
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  page:{flex:1,backgroundColor:'#fff'},
  intro:{flexGrow:1,alignItems:'center',justifyContent:'center',padding:GUTTER},
  cta:{minHeight:54,alignItems:'center',justifyContent:'center',paddingHorizontal:16,paddingVertical:14},
  buttonText:{textAlign:'center',color:C.paper},
  lockup: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  heading:{fontFamily:F[500],fontSize:28,color:C.ink},
  copy:{fontFamily:F[400],fontSize:15,lineHeight:22,color:C.grey},
});
