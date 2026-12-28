import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, AppState, Easing, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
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
import { RunScene } from '../RunScene';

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
  const { height } = useFrame();
  const compact = height < 590;
  const progress = useRef(new Animated.Value(0)).current;
  const [done, setDone] = useState(false);
  const left = useRef(false);
  useEffect(() => {
    if (done) return;
    if (quiet) { progress.setValue(1); setDone(true); return; }
    const animation = Animated.timing(progress, { toValue: 1, duration: 1680, easing: Easing.linear, useNativeDriver: true, isInteraction: false });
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
  const rotate = progress.interpolate({ inputRange: [0, .09, .27, .44, .57, 1], outputRange: ['0deg','4deg','47deg','83deg','90deg','90deg'] });
  const fade = (a: number, b: number) => progress.interpolate({ inputRange:[a,b], outputRange:[0,1], extrapolate:'clamp' });
  const lift = progress.interpolate({ inputRange: [.78,1], outputRange: [7,0], extrapolate: 'clamp' });
  return (
    <SafeAreaView style={s.page}>
      <StatusBar style="dark" />
      <ScrollView contentContainerStyle={s.intro} bounces={false}>
        <View accessible accessibilityRole="image" accessibilityLabel="MUNTU RUN" style={{ alignItems:'center',gap:compact ? 14 : 20 }}>
          <Animated.View style={{transform:[{ rotate }]}}><Mark size={compact ? 65 : 78} color={C.ink} /></Animated.View>
          <Text allowFontScaling={false} style={{fontFamily:F[500],fontSize:compact ? 32 : 38,letterSpacing:.75,color:C.ink}}>MUNTU</Text>
          <Animated.View style={[s.tag,{opacity: fade(.48,.68)}]}><Text allowFontScaling={false} style={[T.lab,{color:'#fff'}]}>RUN</Text></Animated.View>
        </View>
        <Animated.View accessibilityElementsHidden={!active} importantForAccessibility={active ? 'auto' : 'no-hide-descendants'} pointerEvents={active ? 'auto' : 'none'}
          style={{ width:'100%',maxWidth:320,marginTop:compact ? 32 : 52,opacity:hydrated && !token ? fade(.74,1) : 0,transform:[{translateY:lift}] }}>
          <Text style={[s.heading,{ textAlign:'center',fontSize:22 }]}>Corre ao teu ritmo.</Text>
          <Pressable accessibilityRole="button" accessibilityHint="Conhece a aplicação e entra na tua conta" disabled={!active} onPress={enter}
            style={({pressed})=>[s.cta,{ marginTop:26, backgroundColor:pressed ? C.grey : C.ink }]}>
            <Text style={[T.btn,s.buttonText]}>Começar a correr</Text>
          </Pressable>
        </Animated.View>
      </ScrollView>
    </SafeAreaView>
  );
}

const cards = [
  ['Corrida com GPS','O teu ritmo, quilómetro a quilómetro','Segue o percurso no mapa. No fim, compara a distância, o tempo e o ritmo com as tuas outras corridas.'],
  ['Competição','Uma meta em comum','Desafia um amigo para um despique ou tenta bater o teu próprio tempo no mesmo percurso.'],
  ['Território','Deixa a tua marca em Luanda','Corre à volta de uma zona e volta ao ponto de partida para fechar o território com a tua cor.'],
  ['Comunidade','Junta-te ao grupo','Encontra corredores perto de ti, combina uma saída em grupo e participa em estafetas.'],
] as const;
// Zona ilustrativa em Talatona. Não usa a localização da pessoa.
const demo: TerritoryFC = { type:'FeatureCollection', features:[{type:'Feature',
  properties:{atletaId:'demo',nome:'Meu território',eu:true,cor:C.accent,km2:.15},
  geometry:{type:'MultiPolygon',coordinates:[[[[13.1806,-8.9166],[13.1821,-8.9156],[13.1852,-8.91595],[13.1854,-8.9175],[13.1833,-8.91855],[13.181,-8.918],[13.1806,-8.9166]]]]}
}] };
const center={latitude:-8.917,longitude:13.183};
function TerritoryCard({height}:{height:number}) {
  return (
    <View style={{height,justifyContent:'center',alignItems:'center',backgroundColor:C.sand}} pointerEvents="none" accessible accessibilityLabel="Meu território, exemplo em Talatona, Luanda">
      <RealMap style={StyleSheet.absoluteFill} height={height} center={center} zoom={14} interactive={false} territory={demo}/>
      <Text style={[T.small,{fontFamily:F[500],color:C.paper,backgroundColor:C.ink,paddingHorizontal:12,paddingVertical:7}]}>Meu território</Text>
      <Text style={[T.mini,{position:'absolute',left:10,top:10,backgroundColor:C.paper,padding:6,color:C.earth}]}>Luanda · exemplo</Text>
    </View>
  );
}

export function WelcomeScreen() {
  const {width,height}=useFrame();
  const quiet=useQuietMotion();
  const ref=useRef<React.ComponentRef<typeof ScrollView>>(null);
  const [index,setIndex]=useState(0);
  const opening=useRef(false);
  useFocusEffect(React.useCallback(()=>{opening.current=false;},[]));
  const openAccount=(existing:boolean)=>{
    if(opening.current) return;
    opening.current=true;
    haptic();
    if(useSession.getState().accessToken) router.replace('/inicio');
    else router.push(existing ? '/conta/numero?entrar=1' : '/conta/numero');
  };
  const w=width-GUTTER*2;
  const h=Math.round(w*244/416);
  const go=(i:number)=>{setIndex(i);ref.current?.scrollTo({x:w*i,animated:!quiet});};
  useEffect(()=>{ref.current?.scrollTo({x:index*w,animated:false});},[w]);
  return (
    <SafeAreaView style={s.page}>
      <StatusBar style="dark" />
      <ScrollView bounces={false} contentContainerStyle={{flexGrow:1,paddingHorizontal:GUTTER,paddingVertical:height<650 ? 12 : 24}}>
        <View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between',marginBottom:height<650?18:32}}>
          <Logo/><Text style={[T.mini,{color:C.muted}]}>0{index+1} / 04</Text>
        </View>
        <View>
          <ScrollView ref={ref} horizontal pagingEnabled showsHorizontalScrollIndicator={false} bounces={false}
            onMomentumScrollEnd={e=>setIndex(Math.max(0,Math.min(3,Math.round(e.nativeEvent.contentOffset.x/w))))}>
            {cards.map(([eyebrow,title,copy],i)=>(
              <View key={title} style={{width:w}} accessibilityElementsHidden={index!==i} importantForAccessibility={index===i?'auto':'no-hide-descendants'}>
                {i===2 ? (index>=1 ? <TerritoryCard height={h}/> : <View style={{height:h,backgroundColor:C.sand}}/>) : <RunScene index={i} height={h}/>}
                <Text style={[T.lab,{color:C.earth,marginTop:24}]}>{eyebrow}</Text>
                <Text accessibilityRole="header" style={[s.heading,{marginTop:8}]}>{title}</Text>
                <Text style={[s.copy,{marginTop:12}]}>{copy}</Text>
              </View>
            ))}
          </ScrollView>
        </View>
        <View style={{flexDirection:'row',marginVertical:8}}>
          {cards.map(([label],i)=>(
            <Pressable key={label} accessibilityLabel={label} accessibilityRole="button" accessibilityState={{selected:index===i}} onPress={()=>go(i)} style={{width:44,height:44,justifyContent:'center'}}>
              <View style={{height:3,width:36,backgroundColor:index===i?C.accent:C.lineStrong}}/>
            </Pressable>
          ))}
        </View>
        <View style={{flex:1,minHeight:8}}/>
        <Pressable accessibilityRole="button" style={({pressed})=>[s.cta,{backgroundColor:pressed?C.grey:C.ink}]} onPress={()=>openAccount(false)}>
          <Text style={[T.btn,s.buttonText]}>Criar conta</Text>
        </Pressable>
        <Pressable accessibilityRole="button" style={({pressed})=>[s.cta,{marginTop:4,backgroundColor:pressed?C.sand:'#fff'}]} onPress={()=>openAccount(true)}>
          <Text style={[T.btn,{color:C.ink,textAlign:'center'}]}>Já tenho conta</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}
const s=StyleSheet.create({
  page:{flex:1,backgroundColor:'#fff'},
  intro:{flexGrow:1,alignItems:'center',justifyContent:'center',padding:GUTTER},
  cta:{minHeight:54,alignItems:'center',justifyContent:'center',paddingHorizontal:16,paddingVertical:14},
  buttonText:{textAlign:'center',color:C.paper},
  tag:{backgroundColor:C.earth,borderRadius:2,paddingVertical:5,paddingLeft:10,paddingRight:8},
  heading:{fontFamily:F[500],fontSize:28,color:C.ink},
  copy:{fontFamily:F[400],fontSize:16,lineHeight:23,color:C.grey},
});
