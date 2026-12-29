import {PaymentIslandContext,usePaymentIslandHost} from './payment-island';
import {topIslandGap} from './lib/island-layout';
import {WorkFeedback} from './ux-feedback';
import {useBrandRefresh,BrandRefreshGesture} from './brand-refresh';
import {islandWidth} from './lib/island-layout';
import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, Platform, Pressable, PressableProps, ScrollView, StyleProp, StyleSheet, Text, TextInput, TextInputProps, TextProps, TextStyle, useWindowDimensions, View, ViewStyle } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat, withSequence, withTiming, withSpring, FadeIn, FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router,usePathname } from 'expo-router';
import {Icon,Mark} from './brand';
import {competitionRoute} from './lib/competition-routes';
import {socialRoute} from './lib/social-routes';
import {StatusIsland} from './status-island';
import {usePaymentOverlay} from './lib/payment-overlay';
import {DemoPortrait} from './demo-portrait';
import {useInteractionStatus,feedbackTone} from './lib/interaction-status';
import {DEMO_WORLD} from './lib/demo-config';
import { StatusBar } from 'expo-status-bar';
import { C, GUTTER, T } from './theme';
import { DUR, haptic, HapticKind, RM, timing } from './motion';
import { useFit, useFrame } from './responsive';

/* ───────────── modo escuro (em actividade) ───────────── */

const DarkCtx = createContext(false);
const IslandCtx = createContext(false);
const CompetitionDesignCtx=createContext(false);
export const useCompetitionDesign=()=>useContext(CompetitionDesignCtx);
export const useDark = () => useContext(DarkCtx);
/** Força o modo escuro num bloco (cartões grafite dentro de telas claras). */
export const Dark = ({ children }: { children: React.ReactNode }) => <DarkCtx.Provider value>{children}</DarkCtx.Provider>;
/** Cores que mudam entre repouso (papel) e actividade (grafite). */
export function useInk() {
  const dk = useDark();
  return {
    dk,
    bg: dk ? C.ink : C.paper,
    fg: dk ? C.paper : C.ink,
    sub: dk ? C.dkMuted : C.muted,
    p: dk ? C.dkMuted : C.grey,
    line: dk ? C.dkLine : C.line,
    card: dk ? C.dk2 : C.sand,
    av: dk ? C.dk3 : C.sand,
    track: dk ? C.dk3 : C.lineStrong,
  };
}

/* ───────────── texto ───────────── */

export function Txt({ style, ...p }: TextProps) {
  const { fg } = useInk();
  return <Text {...p} style={[{ color: fg }, style]} />;
}
export const Lab = ({ children, style, color }: { children: React.ReactNode; style?: StyleProp<TextStyle>; color?: string }) => {
  const { sub } = useInk();
  return <Text style={[T.lab, { color: color ?? sub }, style]}>{children}</Text>;
};
export const P = ({ children, style, color }: { children: React.ReactNode; style?: StyleProp<TextStyle>; color?: string }) => {
  const { p } = useInk();
  return <Text style={[T.p, { color: color ?? p }, style]}>{children}</Text>;
};

/* ───────────── superfície tocável ───────────── */

const APressable = Animated.createAnimatedComponent(Pressable);
type PressProps = Omit<PressableProps, 'style' | 'children'> & {
  style?: StyleProp<ViewStyle> | ((s: { pressed: boolean; hovered: boolean }) => StyleProp<ViewStyle>);
  children?: React.ReactNode | ((s: { pressed: boolean; hovered: boolean }) => React.ReactNode);
  feedback?: HapticKind | false;
  scaleTo?: number;
  href?: string;
};
/** Encolhe para 97 % ao premir e vibra no nativo, como no MUNTU. */
export function Press({ style, children, feedback = 'tap', scaleTo = 0.97, onPress, href, ...rest }: PressProps) {
  const s = useSharedValue(1);
  const [pressed, setPressed] = useState(false);
  const [hovered, setHovered] = useState(false);
  const anim = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
  const st = { pressed, hovered };
  return (
    <APressable
      accessibilityRole="button"
      {...rest}
      onPress={(e) => {
        if (feedback) haptic(feedback);
        if (href) router.push(href as never);
        onPress?.(e);
      }}
      onPressIn={(e) => {
        setPressed(true);rest.onPressIn?.(e);
        if (scaleTo !== 1) s.value = withTiming(scaleTo, timing(DUR.press));
      }}
      onPressOut={(e) => {
        setPressed(false);rest.onPressOut?.(e);
        s.value = withTiming(1, timing(DUR.press));
      }}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      style={[typeof style === 'function' ? style(st) : style,pressed&&!rest.disabled&&{opacity:.86}, anim]}
    >
      {typeof children === 'function' ? children(st) : children}
    </APressable>
  );
}

/* ───────────── entrada (.an: aparece e sobe 18 px em 500 ms) ───────────── */

export function Up({ delay = 0, children, style }: { delay?: number; children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const v = useSharedValue(0);
  useEffect(() => {
    v.value = withDelay(delay, withTiming(1, timing(DUR.up)));
  }, [delay, v]);
  const a = useAnimatedStyle(() => ({ opacity: v.value, transform: [{ translateY: (1 - v.value) * 18 }] }));
  return <Animated.View style={[a, style]}>{children}</Animated.View>;
}

/* ───────────── ecrã ───────────── */

type ScreenProps = {
  dark?: boolean;
  eyebrow?: string;
  title?: string;
  back?: boolean | (() => void);
  right?: React.ReactNode;
  footer?: React.ReactNode;
  children: React.ReactNode;
  scroll?: boolean;
  flush?: boolean;
  /** Sem cabeçalho (ecrãs de actividade). */
  bare?: boolean;
  /** Passo do registo (0 Conta · 1 Perfil · 2 Acessos · 3 Amigos · 4 Pronto). */
  step?: number;
  edgeTop?: boolean;
};
/** Same brand/control shape on every competitive detail. Footer content is
 * the original screen's own actions and retains all validation and callbacks. */
const runLabels=new Set(['Corridas','Percursos','Corrida de grupo','Temporizador','Corrida ao vivo']);
const routeHome=(route:{label:string;social?:boolean})=>route.label==='Perfil'||route.label==='Pagamentos'?'/perfil':runLabels.has(route.label)?'/inicio':route.social?'/comunidade':'/competir';
function CompetitionActionIsland({title,route,footer,live,back,bottom}:{title?:string;route:NonNullable<ReturnType<typeof competitionRoute>> & {social?:boolean};footer?:React.ReactNode;live:boolean;back?:boolean|(()=>void);bottom:number}){
  const overlay=usePaymentOverlay(x=>x.active);
  const [expanded,setExpanded]=useState(false),reduce=useReducedMotion(),p=useSharedValue(0);
  const {width:frameWidth}=useFrame();const widthTarget=islandWidth(frameWidth,footer||expanded?frameWidth:Math.min(350,190+(title?.length??12)*5),!!footer||expanded);const iw=useSharedValue(widthTarget);
  useEffect(()=>{iw.value=reduce?widthTarget:withSpring(widthTarget,{stiffness:260,damping:27,mass:.85,overshootClamping:true});},[widthTarget,reduce]);
  const size=useAnimatedStyle(()=>({width:iw.value}));
  const [measured,setMeasured]=useState(0);const {height:windowHeight}=useWindowDimensions();const menuMax=Math.max(96,Math.min(226,windowHeight*.32));
  const feedback=useInteractionStatus(s=>s.current),tone=feedback&&feedback.kind==='payment'?feedbackTone[feedback.phase]:null;
  const surfaceColor=useSharedValue<string>(C.ink);useEffect(()=>{surfaceColor.value=reduce?(tone?.bg??C.ink):withTiming(tone?.bg??C.ink,{duration:220});},[tone?.bg,reduce]);
  const colored=useAnimatedStyle(()=>({backgroundColor:surfaceColor.value}));
  useEffect(()=>{setExpanded(false);},[route.route]);
  useEffect(()=>{p.value=reduce?Number(expanded):withSpring(Number(expanded),{stiffness:260,damping:27,mass:.85,overshootClamping:true});},[expanded,reduce,p]);
  const extra=useAnimatedStyle(()=>({height:p.value*Math.min(measured,menuMax),opacity:p.value}));
  const goBack=()=>typeof back==='function'?back():router.canGoBack()?router.back():router.replace(routeHome(route) as never);
  const go=(path:string)=>{setExpanded(false);router.navigate(path as never);};
  return <DarkCtx.Provider value={true}><IslandCtx.Provider value={true}>
    <Animated.View testID={route.social?"social-detail-island":"competition-detail-island"} pointerEvents={overlay?'none':'auto'} accessibilityElementsHidden={overlay} importantForAccessibility={overlay?'no-hide-descendants':'auto'} entering={reduce?undefined:FadeInDown.duration(200)} style={[{alignSelf:'center',marginTop:5,marginBottom:bottom+9,padding:10,gap:7,borderRadius:27,backgroundColor:C.ink,borderWidth:0,shadowColor:C.ink,shadowOpacity:.20,shadowRadius:12,shadowOffset:{width:0,height:5},elevation:7},colored,size,overlay&&{opacity:0}]}>
      {!live?<View style={{flexDirection:'row',alignItems:'center',gap:10}}>
        <View style={{width:36,height:36,borderRadius:18,alignItems:'center',justifyContent:'center',backgroundColor:C.accent}}><Mark size={24} color={C.ink}/></View>
        <View style={{flex:1,minWidth:0}}><Text style={[T.tab,{color:route.accent,letterSpacing:.6}]} numberOfLines={1}>{route.label.toUpperCase()} · MUNTU</Text><Text style={[T.bodyStrong,{color:C.paper}]} numberOfLines={1}>{title&&title!=='…'?title:'Centro de comando'}</Text></View>
        <Press accessibilityLabel="Voltar" onPress={goBack} style={{width:42,height:42,borderRadius:21,alignItems:'center',justifyContent:'center',backgroundColor:C.dk2}}><View style={{transform:[{rotate:'180deg'}]}}><Icon name="chevron" color={C.paper} size={20}/></View></Press>
        <Press testID="competition-detail-options" accessibilityLabel={expanded?'Recolher opções':route.social?'Expandir opções':'Expandir opções de competição'} accessibilityState={{expanded}} onPress={()=>setExpanded(v=>!v)} style={{width:42,height:42,borderRadius:21,alignItems:'center',justifyContent:'center',backgroundColor:C.dk2}}><Icon name={expanded?'down':'up'} color={C.paper} size={20}/></Press>
      </View>:null}
      {!live?<Animated.View pointerEvents={expanded?'auto':'none'} aria-hidden={!expanded} accessibilityElementsHidden={!expanded} importantForAccessibility={expanded?'auto':'no-hide-descendants'} style={[{overflow:'hidden'},extra]}>
        <ScrollView nestedScrollEnabled keyboardShouldPersistTaps="handled" style={{flex:1}} contentContainerStyle={{gap:8,paddingBottom:2}} onContentSizeChange={(_,height)=>setMeasured(Math.ceil(height))} showsVerticalScrollIndicator={false}>
          {route.social||runLabels.has(route.label)?<>{(runLabels.has(route.label)?[{label:'Iniciar corrida',href:'/inicio',icon:'run'},{label:'Percursos',href:'/percursos',icon:'pin'},{label:'Histórico',href:'/publicacoes',icon:'list'}]:route.label==='Pagamentos'?[{label:'Carteira',href:'/carteira',icon:'wallet'},{label:'Métodos de pagamento',href:'/metodos',icon:'bank'},{label:'Conta para receber',href:'/pagamentos',icon:'list'}]:route.label==='Perfil'?[{label:'Conta e opções',href:'/definicoes',icon:'settings'},{label:'Calendário',href:'/calendario',icon:'calendar'},{label:'Carteira',href:'/carteira',icon:'wallet'}]:[{label:'Comunidade e conversas',href:'/comunidade',icon:'message'},{label:'Encontrar corredores',href:'/atleta',icon:'run'},{label:'Explorar grupos',href:'/grupos-explorar',icon:'community'}]).map(a=><Press key={a.href} onPress={()=>go(a.href)} style={{flexDirection:'row',alignItems:'center',minHeight:44,paddingHorizontal:12,borderRadius:18,backgroundColor:C.dk2,gap:10}}><Icon name={a.icon as any} color={C.accent} size={20}/><Text style={[T.bodyStrong,{color:C.paper,flex:1}]}>{a.label}</Text><Icon name="chevron" color={C.dkMuted} size={17}/></Press>)}<View style={{flexDirection:'row',gap:6}}>{[{label:'Início',href:'/inicio',icon:'home'},{label:'Competir',href:'/competir',icon:'compete'},{label:'Perfil',href:'/perfil',icon:'profile'}].map(a=><Press key={a.href} onPress={()=>go(a.href)} style={{flex:1,alignItems:'center',justifyContent:'center',gap:4,minHeight:46,borderRadius:16,backgroundColor:C.dk2}}><Icon name={a.icon as any} size={17} color={C.accent}/><Text style={{...T.small,color:C.paper}}>{a.label}</Text></Press>)}</View></>:<>
          <Press onPress={()=>go('/competir?painel=jogos')} style={{flexDirection:'row',alignItems:'center',minHeight:44,paddingHorizontal:12,borderRadius:18,backgroundColor:C.dk2,gap:10}}><Icon name="compete" color={C.accent} size={21}/><Text style={[T.bodyStrong,{color:C.paper,flex:1}]}>Todos os jogos</Text><Icon name="chevron" color={C.dkMuted} size={18}/></Press>
          <Press onPress={()=>go('/competir?painel=convites')} style={{flexDirection:'row',alignItems:'center',minHeight:44,paddingHorizontal:12,borderRadius:18,backgroundColor:C.dk2,gap:10}}><Icon name="flag" color={C.accent} size={21}/><Text style={[T.bodyStrong,{color:C.paper,flex:1}]}>Os teus convites</Text><Icon name="chevron" color={C.dkMuted} size={18}/></Press>
          </>}
        </ScrollView>
      </Animated.View>:null}
      {footer?<View style={{gap:8}}>{footer}</View>:null}
    </Animated.View>
  </IslandCtx.Provider></DarkCtx.Provider>;
}
export function Screen({ dark = false, eyebrow, title, back, right, footer, children, scroll = true, flush = false, bare = false, step,edgeTop=false }: ScreenProps) {
  const refresh=useBrandRefresh(),paymentHost=usePaymentIslandHost();
  const ins = useSafeAreaInsets();
  const overlay=usePaymentOverlay(x=>x.active);
  const path=usePathname(),social=socialRoute(path),route=competitionRoute(path)??social;
  // Do not introduce navigation into a live recorder, a spectator's map,
  // or a dedicated messaging surface. Existing in-game action footers stay.
  const contextual=!!route&&!route.chat&&(!route.live&&(!bare||!!footer)||!!footer);
  const bg = dark ? C.ink : C.paper;
  const line = dark ? C.dkLine : C.line;
  const body = (
    <View style={[!flush && { paddingHorizontal: GUTTER, paddingVertical: 14, gap: 12 }]}>
      {step !== undefined ? <View style={flush ? { paddingHorizontal: GUTTER, paddingTop: 14, paddingBottom: 12 } : null}><Steps at={step} /></View> : null}
      {children}
    </View>
  );
  return (
    <PaymentIslandContext.Provider value={paymentHost.publish}><DarkCtx.Provider value={dark}><CompetitionDesignCtx.Provider value={!!route&&!route.live}>
      <View style={{ flex: 1, backgroundColor: bg, paddingTop: edgeTop?0:ins.top }}>
        <StatusBar style={dark ? 'light' : 'dark'} />
        {DEMO_WORLD&&!bare&&(!route||route.live||route.chat)?<View style={{alignItems:'center',paddingVertical:3,backgroundColor:C.accent}}><Text style={{...T.small,color:C.ink,fontSize:10}}>SIMULAÇÃO · DADOS FICTÍCIOS</Text></View>:null}
        {(route&&!bare&&!route.live&&!route.chat||paymentHost.payment)?<View pointerEvents={overlay?'none':'auto'} accessibilityElementsHidden={overlay} importantForAccessibility={overlay?'no-hide-descendants':'auto'} style={{paddingTop:topIslandGap(Platform.OS,3),paddingBottom:3,flexShrink:0,opacity:overlay?0:1}}><StatusIsland payment={paymentHost.payment} label={route?.label??'Pagamento'} detail={DEMO_WORLD?'MUNTU · SIMULAÇÃO':social?.label==='Pagamentos'?'Carteira e métodos':'MUNTU RUN'} icon={route?.label==='Grupo'?'community':route?.label==='Pagamentos'||!route?'wallet':!!social&&!runLabels.has(route.label)?'profile':'compete'} onPress={()=>router.push(route?.label==='Pagamentos'?'/metodos':'/notificacoes')}/></View>:null}
        <View pointerEvents={paymentHost.payment?'none':'auto'} accessibilityElementsHidden={!!paymentHost.payment} importantForAccessibility={paymentHost.payment?'no-hide-descendants':'auto'} style={{ flex: 1, width: '100%', maxWidth: MAX_W, alignSelf: 'center' }}>
        {!bare && (title || eyebrow) ? (
          contextual&&!route?.live?<View style={{paddingHorizontal:15,paddingTop:5,paddingBottom:8,gap:3,borderBottomWidth:1,borderColor:line,flexShrink:0}}>
            <View style={{flexDirection:'row',alignItems:'center',gap:10,minHeight:40}}>
              {back?<Press accessibilityLabel="Voltar" onPress={typeof back==='function'?back:()=>router.canGoBack()?router.back():router.replace(routeHome(route!) as never)} style={{width:39,height:39,borderRadius:20,backgroundColor:dark?C.dk2:C.sand,alignItems:'center',justifyContent:'center'}}><View style={{transform:[{rotate:'180deg'}]}}><Icon name="chevron" color={dark?C.paper:C.ink} size={20}/></View></Press>:null}
              <View style={{flex:1,minWidth:0,gap:2}}>{eyebrow?<Text style={[T.small,{color:dark?C.dkMuted:C.muted}]} numberOfLines={2}>{eyebrow}</Text>:null}{title?<Text style={{...T.h3,color:dark?C.paper:C.ink,fontSize:23,lineHeight:27,letterSpacing:-.4,textTransform:'none',fontFamily:'Outfit_500Medium'}}>{title}</Text>:null}</View>
              {right}
            </View>
          </View>:<View style={[s.hd, { borderColor: line }]}>
            <View style={s.eb}>
              {back ? <Back onPress={typeof back === 'function' ? back : undefined} /> : null}
              {eyebrow ? <Lab style={{ flex: 1 }}>{eyebrow}</Lab> : <View style={{ flex: 1 }} />}
              {right}
            </View>
            {title ? <Txt style={T.title}>{title}</Txt> : null}
          </View>
        ) : null}
        {scroll ? (
          <View style={{flex:1}}><BrandRefreshGesture gesture={refresh.gesture} touchAction="pan-y"><ScrollView style={{ flex: 1 }} {...refresh.scrollProps} onScroll={refresh.onScroll} contentContainerStyle={{ flexGrow: 1 }} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
            {body}
          </ScrollView></BrandRefreshGesture>{refresh.indicator}</View>
        ) : (
          <View style={[{ flex: 1 }, !flush && { paddingHorizontal: GUTTER, paddingVertical: 14, gap: 12 }]}>{children}</View>
        )}
        {contextual&&route?<CompetitionActionIsland route={route} title={title} footer={footer} live={route.live} back={back} bottom={route.tabbed?0:ins.bottom}/>:footer ? <View style={[s.ft, { borderColor: line, paddingBottom: 12 + (bare ? ins.bottom : 0) }]}>{footer}</View> : null}
        </View>
      </View>
    </CompetitionDesignCtx.Provider></DarkCtx.Provider></PaymentIslandContext.Provider>
  );
}

/** Largura máxima do conteúdo (tablets e navegador). */
export const MAX_W = 640;

const STEPS = ['Conta', 'Perfil', 'Acessos', 'Amigos', 'Pronto'];
/** Barra de passos do registo: feito a grafite, o passo actual a laranja. */
export function Steps({ at }: { at: number }) {
  return (
    <View style={{ flexDirection: 'row', gap: 4, marginBottom: 2 }} accessibilityLabel={`Passo ${at + 1} de 5 · ${STEPS[at]}`}>
      {STEPS.map((t, i) => (
        <View key={t} style={{ flex: 1, gap: 5 }}>
          <StepFill on={i < at ? 1 : i === at ? 2 : 0} />
          <Text style={[T.lab, { fontSize: 8, letterSpacing: 0.96, color: i === at ? C.accent : i < at ? C.ink : '#8a867d' }]} numberOfLines={1}>
            {t}
          </Text>
        </View>
      ))}
    </View>
  );
}
function StepFill({ on }: { on: 0 | 1 | 2 }) {
  const w = useSharedValue(on ? 0 : 0);
  useEffect(() => {
    w.value = withTiming(on ? 1 : 0, { duration: 520, easing: Easing.bezier(0.2, 0.7, 0.2, 1), reduceMotion: RM });
  }, [on, w]);
  // O passo actual pulsa (.stp .c i: animation pls 1.6 s).
  const p = useSharedValue(1);
  const rm = useReducedMotion();
  useEffect(() => {
    if (on === 2 && !rm) p.value = withRepeat(withSequence(withTiming(0.45, { duration: 800 }), withTiming(1, { duration: 800 })), -1, false);
    else p.value = 1;
  }, [on, p, rm]);
  const a = useAnimatedStyle(() => ({ width: `${w.value * 100}%`, opacity: p.value }));
  return (
    <View style={{ height: 4, backgroundColor: C.line }}>
      <Animated.View style={[{ height: 4, backgroundColor: on === 2 ? C.accent : C.ink }, a]} />
    </View>
  );
}

export function Back({ onPress }: { onPress?: () => void }) {
  const { fg } = useInk();
  return (
    <Press
      accessibilityLabel="Voltar"
      feedback={false}
      onPress={onPress ?? (() => (router.canGoBack() ? router.back() : router.replace('/inicio')))}
      style={({ hovered }) => [s.bk, { borderColor: fg }, hovered && { backgroundColor: C.ink }]}
      hitSlop={10}
    >
      {({ hovered }) => <Text style={{ color: hovered ? C.paper : fg, fontSize: 17, lineHeight: 19, marginTop: -2 }}>‹</Text>}
    </Press>
  );
}

/* ───────────── botões ───────────── */

/** Botão principal (.pb): grafite no papel, laranja no escuro. */
export function Btn({ label, onPress, href, disabled, danger }: { label: string; onPress?: () => void; href?: string; disabled?: boolean; /** Vermelho (cancelar e devolver, apagar conta). */ danger?: boolean }) {
  const dk = useDark(), localIsland=useContext(IslandCtx),modern=useCompetitionDesign(),island=localIsland||modern;
  const { onLayout, fit } = useLineFit(label);
  return (
    <Press
      onLayout={onLayout}
      onPress={onPress}
      href={href}
      disabled={disabled}
      style={({ hovered }) => [
        s.pb, island&&{borderRadius:25,paddingHorizontal:13},
        { backgroundColor: danger ? (hovered ? '#8f1c13' : C.bad) : dk ? (hovered ? C.accentHover : C.accent) : hovered ? C.earth : C.ink },
        disabled && { opacity: 0.4 },
      ]}
    >
      <Text style={[T.btn,island&&{letterSpacing:.15,textTransform:"none"},fit,{ color: dk && !danger ? C.ink : C.paper }]} numberOfLines={1}>
        {label}
      </Text>
    </Press>
  );
}
/** Botão secundário (.sbn): contorno. */
export function Btn2({ label, onPress, href, style }: { label: string; onPress?: () => void; href?: string; style?: StyleProp<ViewStyle> }) {
  const { fg,dk } = useInk(),localIsland=useContext(IslandCtx),modern=useCompetitionDesign(),island=localIsland||modern;
  const { onLayout, fit } = useLineFit(label);
  return (
    <Press onLayout={onLayout} onPress={onPress} href={href} style={({ hovered }) => [s.sbn,island&&{borderRadius:25,paddingHorizontal:13},{ borderColor:island?(dk?C.dkLine:C.lineStrong):fg }, hovered && { backgroundColor: island&&dk?C.dk2:C.ink }, style]}>
      {({ hovered }) => (
        <Text style={[T.btn,island&&{letterSpacing:.15,textTransform:"none"},fit,{ color: hovered ? C.paper : fg }]} numberOfLines={1}>
          {label}
        </Text>
      )}
    </Press>
  );
}
/** Botão pequeno (.mini). */
export function Mini({ label, filled, onPress, href, dot }: { label: string; filled?: boolean; onPress?: () => void; href?: string; /** Ponto a pulsar antes do texto (ao vivo). */ dot?: string }) {
  const { dk, fg } = useInk();
  const fill = dk ? C.accent : C.ink;
  return (
    <Press
      onPress={onPress}
      href={href}
      style={({ hovered }) => [
        s.mini,
        dot ? { flexDirection: 'row', gap: 6 } : null,
        { borderColor: filled ? fill : fg, backgroundColor: filled ? fill : 'transparent' },
        hovered && { backgroundColor: C.earth, borderColor: C.earth },
      ]}
    >
      {({ hovered }) => (
        <>
          {dot ? <PulseDot color={dot} /> : null}
          <Text style={[T.mini, { color: hovered ? C.paper : filled ? (dk ? C.ink : C.paper) : fg }]}>{label}</Text>
        </>
      )}
    </Press>
  );
}
/** .dot.pulse: 8 px, a apagar e acender. */
function PulseDot({ color }: { color: string }) {
  const o = useSharedValue(1);
  const rm = useReducedMotion();
  useEffect(() => {
    if (!rm) o.value = withRepeat(withSequence(withTiming(0.35, { duration: 800 }), withTiming(1, { duration: 800 })), -1, false);
  }, [o, rm]);
  const a = useAnimatedStyle(() => ({ opacity: o.value }));
  return <Animated.View style={[{ width: 8, height: 8, borderRadius: 4, backgroundColor: color }, a]} />;
}
export const Two = ({ children, ratio }: { children: React.ReactNode; ratio?: [number, number] }) => {
  const kids = React.Children.toArray(children);
  return (
    <View style={{ flexDirection: 'row', gap: 8 }}>
      {kids.map((k, i) => (
        <View key={i} style={{ flex: ratio ? ratio[i] : 1 }}>
          {k}
        </View>
      ))}
    </View>
  );
};

/* ───────────── cartões e listas ───────────── */

/** Cartão de areia (.cr) ou laranja (.or). */
export function Card({ children, tone = 'sand', href, onPress, style }: { children: React.ReactNode; tone?: 'sand' | 'orange' | 'ink'; href?: string; onPress?: () => void; style?: StyleProp<ViewStyle> }) {
  const { card,dk } = useInk(),modern=useCompetitionDesign();
  const base = tone === 'orange' ? C.accent : tone === 'ink' ? C.ink : card;
  const hover = tone === 'orange' ? C.accentHover : tone === 'ink' ? C.dk2 : card === C.sand ? C.sandHover : C.dk3;
  const content = (hov: boolean) => [tone === 'orange' ? s.or : s.cr, { backgroundColor: hov ? hover : base },modern&&{borderRadius:18,borderWidth:1,borderColor:tone==='orange'?C.accent:tone==='ink'||dk?C.dkLine:C.line,padding:14,gap:11}, style];
  const inner = tone === 'orange' ? <DarkCtx.Provider value={false}><OrangeCtx.Provider value>{children}</OrangeCtx.Provider></DarkCtx.Provider> : tone === 'ink' ? <DarkCtx.Provider value>{children}</DarkCtx.Provider> : children;
  if (!href && !onPress) return <View style={content(false)}>{inner}</View>;
  return (
    <Press href={href} onPress={onPress} scaleTo={0.985} feedback={false} style={({ hovered }) => content(hovered)}>
      {inner}
    </Press>
  );
}
const OrangeCtx = createContext(false);
export const useOnOrange = () => useContext(OrangeCtx);

/** Iniciais num quadrado (.av); "me" em laranja. */
export function Av({ t, me, color, size = 34 }: { t: string; me?: boolean; color?: string; size?: number }) {
  const { av, fg } = useInk(),modern=useCompetitionDesign();
  const bg = me ? C.accent : color ?? av;
  return (
    <View style={{ width: size, height: size,borderRadius:modern?size/2:0, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={[T.mini, { letterSpacing: 0.4, fontSize: 11, color: me ? C.ink : color ? C.paper : fg }]}>{t}</Text>
    </View>
  );
}

/** Foto de perfil redonda (ou iniciais na cor do atleta); anel laranja opcional. */
export function Face({ uri, name, color, size = 44, ring }: { uri?: string | null; name?: string; color?: string; size?: number; ring?: boolean }) {
  const ini = (name ?? '')
    .replace(/\(tu\)/, '')
    .trim()
    .split(/\s+/)
    .map((w) => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();
  const inner = ring ? size - 8 : size;
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center', borderWidth: ring ? 2 : 0, borderColor: C.accent }}>
      {uri ? (
        <Image source={{ uri }} style={{ width: inner, height: inner, borderRadius: inner / 2, backgroundColor: C.sand }} accessibilityIgnoresInvertColors />
      ) : (
        <View style={{ width: inner, height: inner, borderRadius: inner / 2, backgroundColor: color ?? C.sand, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ fontFamily: 'Outfit_500Medium', fontSize: Math.max(11, inner * 0.32), letterSpacing: 0.5, color: color ? C.paper : C.ink }}>{ini || '·'}</Text><DemoPortrait name={name} size={inner}/>
        </View>
      )}
    </View>
  );
}

/** Linha de lista (.r). */
export function Row({ left, title, sub, right, href, onPress, first }: { left?: React.ReactNode; title: string; sub?: string; right?: React.ReactNode; href?: string; onPress?: () => void; first?: boolean }) {
  const { line, sub: subC, dk } = useInk(),modern=useCompetitionDesign();
  const body = (hov: boolean) => (
    <View style={[s.r, { borderColor: line }, first && { borderTopWidth: 0 },modern&&{borderWidth:1,borderColor:line,borderRadius:16,padding:12,marginBottom:7,backgroundColor:dk?C.dk2:C.sand}, hov && { backgroundColor: dk ? C.dk2 : '#f4f1ea' }]}>
      {left}
      <View style={{ flex: 1, gap: 2, minWidth: 0 }}>
        <Txt style={T.bodyStrong} numberOfLines={1}>
          {title}
        </Txt>
        {sub ? (
          <Text style={[T.small, { color: subC }]} numberOfLines={2}>
            {sub}
          </Text>
        ) : null}
      </View>
      {right}
    </View>
  );
  if (!href && !onPress) return body(false);
  return (
    <Press href={href} onPress={onPress} scaleTo={0.99} feedback={false}>
      {({ hovered }) => body(hovered)}
    </Press>
  );
}

/** Pares chave-valor (.kv). */
export function KV({ rows }: { rows: [string, string][] }) {
  const { line, sub } = useInk();
  return (
    <View>
      {rows.map(([k, v]) => (
        <View key={k} style={[s.kv, { borderColor: line }]}>
          <Text style={[T.body, { color: sub }]}>{k}</Text>
          <Txt style={[T.body, { fontFamily: 'Outfit_500Medium', textAlign: 'right', flexShrink: 1 }]}>{v}</Txt>
        </View>
      ))}
    </View>
  );
}

/** Estado com ponto (.st). */
export function St({ t, tone = 'm' }: { t: string; tone?: 'g' | 'a' | 'r' | 'm' | 'o' }) {
  const dk = useDark();
  const col = { g: dk ? C.okDk : C.ok, a: dk ? C.warnDk : C.warn, r: dk ? C.badDk : C.bad, m: dk ? C.dkMuted : C.muted, o: C.accent }[tone];
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: col }} />
      <Text style={[T.status, { color: col }]}>{t}</Text>
    </View>
  );
}

/** Aviso (.note). */
export function Note({ children, tone = 'k' }: { children: React.ReactNode; tone?: 'g' | 'a' | 'r' | 'k' }) {
  const dk = useDark(),modern=useCompetitionDesign();
  const m = { g: [C.okBg, C.ok], a: [C.warnBg, C.warn], r: [C.badBg, C.bad], k: [dk ? C.dk2 : C.ink, C.paper] }[tone];
  return (
    <View style={{ backgroundColor:m[0],paddingVertical:11,paddingHorizontal:14,borderRadius:modern?14:0 }}>
      <Text style={[T.p, { fontFamily: 'Outfit_500Medium', color: m[1] }]}>{children}</Text>
    </View>
  );
}

/** Lista com marcador quadrado laranja (.bul). */
export function Bullets({ items }: { items: string[] }) {
  return (
    <View style={{ gap: 7 }}>
      {items.map((t) => (
        <View key={t} style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ width: 6, height: 6, marginTop: 7, backgroundColor: C.accent }} />
          <Txt style={[T.p, { flex: 1 }]}>{t}</Txt>
        </View>
      ))}
    </View>
  );
}

/*
 * Contagem: um número que chega ao ecrã (0,28 km², 2 480 pontos, 6 semanas)
 * sobe de 0 até ao valor em 700 ms, uma só vez. Tempos (5:01), números que
 * mudam a cada segundo e "reduzir movimento" do sistema mostram logo o valor.
 */
const NUM = /^(\d{1,3}(?:([ .\u00a0\u202f])\d{3})+|\d+)(?:,(\d+))?$/;
function fmtNum(v: number, dec: number, sep?: string) {
  const [i, f] = v.toFixed(dec).split('.');
  const int = sep ? i.replace(/\B(?=(\d{3})+(?!\d))/g, sep) : i;
  return f ? `${int},${f}` : int;
}
export function useCountUp(n: string, enabled = true, ms = 700) {
  const reduce = useReducedMotion();
  const m = enabled && !reduce ? NUM.exec(n) : null;
  const [shown, setShown] = useState(() => (m ? fmtNum(0, m[3]?.length ?? 0, m[2]) : n));
  const first = useRef(true);
  useEffect(() => {
    if (!first.current || !m) {
      first.current = false;
      setShown(n);
      return;
    }
    first.current = false;
    const dec = m[3]?.length ?? 0;
    const target = Number(m[1].replace(/\D/g, '') + (dec ? `.${m[3]}` : ''));
    const t0 = Date.now();
    let raf = 0;
    const step = () => {
      const p = Math.min(1, (Date.now() - t0) / ms);
      setShown(p < 1 ? fmtNum(target * (1 - Math.pow(1 - p, 3)), dec, m[2]) : n);
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [n]);
  return shown;
}

/** Número grande em Outfit Light com a unidade ao lado (.big). */
export function Big({ n, unit, size = 56, color, count = true }: { n: string; unit?: string; size?: number; color?: string; count?: boolean }) {
  const onOrange = useOnOrange();
  const { k } = useFit();
  const shown = useCountUp(n, count);
  // números muito grandes encolhem em ecrãs pequenos; os normais ficam como estão
  const fs = size >= 72 ? Math.round(size * k) : size;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' }}>
      <Txt style={{ fontFamily: 'Outfit_300Light', fontSize: fs, lineHeight: fs * 0.98, fontVariant: ['tabular-nums'], color }}>{shown}</Txt>
      {unit ? <Lab color={onOrange ? C.ink : undefined}>{unit}</Lab> : null}
    </View>
  );
}

/** Quadros de estatística (.stats). */
export function Stats({ items }: { items: [string, string][] }) {
  const { card, sub } = useInk(),modern=useCompetitionDesign();
  const w = useCellW(items.length || 1);
  return (
    <View style={{ flexDirection: 'row', gap: 4 }}>
      {items.map(([v, k]) => (
        <View key={k} style={{ flex: 1, backgroundColor: card, padding: 11, gap: 4, minWidth: 0,borderRadius:modern?14:0 }}>
          <Txt style={{ fontFamily: 'Outfit_300Light', fontSize: 21, lineHeight: 22, fontVariant: ['tabular-nums'] }} numberOfLines={1}>
            {v}
          </Txt>
          <Text style={[T.tab, fitCaps(k, w, T.tab.fontSize as number, 1.4), { color: sub }]} numberOfLines={2}>
            {k}
          </Text>
        </View>
      ))}
    </View>
  );
}

/* ───────────── barras ───────────── */

/** Barra de progresso (.bar) que enche em 800 ms. */
export function Bar({ pct, delay = 0, h = 6 }: { pct: number; delay?: number; h?: number }) {
  const { track } = useInk();
  const onOrange = useOnOrange();
  const v = useSharedValue(0);
  useEffect(() => {
    v.value = withDelay(delay, withTiming(pct, timing(DUR.fill)));
  }, [pct, delay, v]);
  const a = useAnimatedStyle(() => ({ width: `${v.value}%` }));
  return (
    <View style={{ height: h, backgroundColor: onOrange ? 'rgba(29,28,26,.25)' : track }}>
      <Animated.View style={[{ height: '100%', backgroundColor: onOrange ? C.ink : C.accent }, a]} />
    </View>
  );
}

/** Colunas (.spk) que crescem em 600 ms, uma a uma. */
export function Spark({ values, h = 80, hiLast = true, labels }: { values: number[]; h?: number; hiLast?: boolean; labels?: string[] }) {
  const { dk } = useInk();
  const max = Math.max(...values);
  return (
    <View style={{ gap: 6 }}>
      <View style={{ height: h, flexDirection: 'row', alignItems: 'flex-end', gap: 6 }}>
        {values.map((v, i) => (
          <SparkBar key={i} pct={(v / max) * 100} delay={i * 50} color={hiLast && i === values.length - 1 ? C.accent : dk ? '#5a5751' : C.ink} />
        ))}
      </View>
      {labels ? (
        <View style={{ flexDirection: 'row', gap: 6 }}>
          {labels.map((l, i) => (
            <Lab key={i} style={{ flex: 1, textAlign: 'center', letterSpacing: 1 }}>
              {l}
            </Lab>
          ))}
        </View>
      ) : null}
    </View>
  );
}
function SparkBar({ pct, delay, color }: { pct: number; delay: number; color: string }) {
  const v = useSharedValue(0);
  useEffect(() => {
    v.value = withDelay(delay, withTiming(pct, timing(DUR.bar)));
  }, [pct, delay, v]);
  const a = useAnimatedStyle(() => ({ height: `${v.value}%` }));
  return <Animated.View style={[{ flex: 1, backgroundColor: color }, a]} />;
}

/* ───────────── controlos ───────────── */

/** Selector segmentado (.seg) com o fundo a deslizar. */
export function Seg({ options, value, onChange }: { options: string[]; value: number; onChange: (i: number) => void }) {
  const { dk } = useInk(),modern=useCompetitionDesign();
  const [w, setW] = useState(0);
  const x = useSharedValue(0);
  const cell = w ? (w - 8 - (options.length - 1) * 4) / options.length : 0;
  useEffect(() => {
    x.value = modern?withSpring(value*(cell+4),{stiffness:280,damping:29,mass:.85,overshootClamping:true}):withTiming(value * (cell + 4), timing(DUR.seg));
  }, [value, cell, x,modern]);
  const a = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  return (
    <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ flexDirection: 'row', gap: 4,padding:4,borderRadius:modern?24:0,backgroundColor: dk ? C.dk2 : C.sand }}>
      {cell > 0 ? <Animated.View style={[{ position: 'absolute', top: 4, left: 4, height:modern?38:32,width:cell,borderRadius:modern?20:0,backgroundColor:dk?C.accent:C.paper }, a]} /> : null}
      {options.map((o, i) => (
        <Pressable
          key={o}
          accessibilityRole="tab"
          accessibilityState={{ selected: i === value }}
          onPress={() => {
            haptic('select');
            onChange(i);
          }}
          style={{ flex:1,height:modern?38:32,alignItems:'center',justifyContent:'center' }}
        >
          <Text style={[T.chip, { letterSpacing:modern?.2:1.2, color: dk && i === value ? C.ink : dk ? C.paper : C.ink }]} numberOfLines={1}>
            {o}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}
/** Seg que guarda o próprio estado. */
export function SegState({ options, initial = 0, onChange }: { options: string[]; initial?: number; onChange?: (i: number) => void }) {
  const [v, setV] = useState(initial);
  return (
    <Seg
      options={options}
      value={v}
      onChange={(i) => {
        setV(i);
        onChange?.(i);
      }}
    />
  );
}

/** Etiquetas seleccionáveis (.chips). */
export function Chips({ options, initial = [0], multi = false, value, onChange }: { options: string[]; initial?: number[]; multi?: boolean; value?: number[]; onChange?: (v: number[]) => void }) {
  const { dk, fg } = useInk();
  const [own, setOwn] = useState<number[]>(initial);
  const on = value ?? own;
  const setOn = (f: (cur: number[]) => number[]) => {
    const n = f(on);
    setOwn(n);
    onChange?.(n);
  };
  return (
    <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
      {options.map((o, i) => {
        const sel = on.includes(i);
        const fill = dk ? C.accent : C.ink;
        return (
          <Press
            key={o}
            feedback="select"
            accessibilityRole="checkbox"
            accessibilityState={{ checked: sel }}
            onPress={() => setOn((cur) => (multi ? (sel ? cur.filter((x) => x !== i) : [...cur, i]) : [i]))}
            style={[s.chip, { borderColor: sel ? fill : dk ? C.dkLine : C.lineStrong, backgroundColor: sel ? fill : 'transparent' }]}
          >
            <Text style={[T.chip, { color: sel ? (dk ? C.ink : C.paper) : fg }]}>{o}</Text>
          </Press>
        );
      })}
    </View>
  );
}

/** Interruptor (.tog): quadrado, laranja com o botão grafite quando ligado. */
export function Toggle({ title, sub, initial = false, value, onChange, disabled }: { title: string; sub?: string; initial?: boolean; value?: boolean; onChange?: (v: boolean) => void; disabled?: boolean }) {
  const { line, sub: subC } = useInk();
  const [own, setOn] = useState(initial);
  const on = value ?? own;
  const x = useSharedValue(initial ? 1 : 0);
  useEffect(() => {
    x.value = withTiming(on ? 1 : 0, timing(DUR.color));
  }, [on, x]);
  const knob = useAnimatedStyle(() => ({ transform: [{ translateX: x.value * 18 }] }));
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityState={{ checked: on, disabled }}
      disabled={disabled}
      onPress={() => {
        haptic('select');
        setOn(!on);
        onChange?.(!on);
      }}
      style={[s.r, { borderColor: line, opacity: disabled ? 0.5 : 1 }]}
    >
      <View style={{ flex: 1, gap: 2 }}>
        <Txt style={T.bodyStrong}>{title}</Txt>
        {sub ? <Text style={[T.small, { color: subC }]}>{sub}</Text> : null}
      </View>
      <View style={{ width: 40, height: 22, padding: 3, backgroundColor: on ? C.accent : C.lineStrong }}>
        <Animated.View style={[{ width: 16, height: 16, backgroundColor: on ? C.ink : C.paper }, knob]} />
      </View>
    </Pressable>
  );
}

/** Campo de formulário (.fld): etiqueta e valor sublinhado. */
export function Field({ label, value }: { label: string; value: string }) {
  const { fg } = useInk();
  return (
    <View style={{ gap: 6 }}>
      <Lab>{label}</Lab>
      <View style={{ minHeight: 36, justifyContent: 'center', borderBottomWidth: 1, borderColor: fg }}>
        <Txt style={{ fontFamily: 'Outfit_400Regular', fontSize: 16 }}>{value}</Txt>
      </View>
    </View>
  );
}

/** Legenda com pontos coloridos (.leg). */
export function Legend({ items }: { items: [string, string][] }) {
  const { p } = useInk();
  return (
    <View style={{ flexDirection: 'row', gap: 12, flexWrap: 'wrap' }}>
      {items.map(([t, c]) => (
        <View key={t} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: c }} />
          <Text style={{ fontFamily: 'Outfit_400Regular', fontSize: 11, color: p }}>{t}</Text>
        </View>
      ))}
    </View>
  );
}

export const Grow = () => <View style={{ flex: 1 }} />;
export const Gap = ({ h = 8 }: { h?: number }) => <View style={{ height: h }} />;

const s = StyleSheet.create({
  hd: { paddingHorizontal: GUTTER, paddingTop: 4, paddingBottom: 14, gap: 6, borderBottomWidth: 1 },
  eb: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 26 },
  bk: { width: 26, height: 26, alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
  ft: { paddingHorizontal: GUTTER, paddingTop: 12, gap: 8, borderTopWidth: 1 },
  pb: { height: 50, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center' },
  sbn: { height: 50, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
  mini: { height: 30, paddingHorizontal: 11, alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
  cr: { paddingVertical: 13, paddingHorizontal: 15, gap: 8 },
  or: { paddingVertical: 16, paddingHorizontal: 18, gap: 8 },
  r: { flexDirection: 'row', gap: 12, alignItems: 'center', paddingVertical: 8, borderTopWidth: 1 },
  kv: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 8, borderTopWidth: 1 },
  chip: { height: 30, paddingHorizontal: 10, justifyContent: 'center', borderWidth: 1 },
});

/* ───────────── entrada de texto e estados de dados ───────────── */

/** Campo de texto com a etiqueta do desenho (.fld) e o traço por baixo. */
export function Input({ label, hint, style, big, validate, validateWhileTyping=false, ...p }: TextInputProps & { label:string;hint?:string;big?:boolean;validate?:(value:string)=>string|null;validateWhileTyping?:boolean }) {
  const { fg, sub,dk } = useInk(),modern=useCompetitionDesign();
  const [focus,setFocus]=useState(false),[touched,setTouched]=useState(false),[uncontrolled,setUncontrolled]=useState(p.defaultValue??'');
  const value=p.value??uncontrolled,error=(touched||validateWhileTyping&&value.length>0)?validate?.(value):null;
  const errorColor=dk?C.badDk:C.bad;
  return (
    <View style={{ gap: 6 }}>
      <Lab>{label}</Lab>
      <TextInput
        placeholderTextColor={C.faint}
        {...p}
        onFocus={(e) => (setFocus(true), p.onFocus?.(e))}
        onBlur={(e) => (setFocus(false),setTouched(true),p.onBlur?.(e))}
        onChangeText={t=>{setUncontrolled(t);p.onChangeText?.(t);}}
        accessibilityLabel={p.accessibilityLabel??label}
        accessibilityHint={error??hint}
        style={[Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null, { minHeight: big ? 56 : 40, borderBottomWidth: focus ? 2 : 1, borderColor: focus ? C.accent : fg, fontFamily: big ? 'Outfit_300Light' : 'Outfit_400Regular', fontSize: big ? 34 : 16, letterSpacing: big ? 6 : 0, color: fg,paddingVertical:4},modern&&{minHeight:big?58:48,borderWidth:1,borderColor:focus?C.accent:dk?C.dkLine:C.line,borderRadius:15,paddingHorizontal:12,backgroundColor:dk?C.dk2:C.sand},style,error&&{borderColor:errorColor,borderWidth:1.5,borderRadius:12,paddingHorizontal:10}]}
      />
      {error?<Text accessibilityLiveRegion="polite" style={[T.small,{color:errorColor}]}>{error}</Text>:hint?<Text style={[T.small,{color:sub}]}>{hint}</Text>:null}
    </View>
  );
}

/** A carregar. */
export function Loading({label='A carregar',variant='skeleton',startedAt,deadlineMs}:{label?:string;variant?:'skeleton'|'work';startedAt?:number|null;deadlineMs?:number}){
 const {dk}=useInk();return <WorkFeedback label={label} variant={variant} dark={dk} startedAt={startedAt} deadlineMs={deadlineMs}/>;
}

/** Erro da API com "Tentar de novo". Servidor em baixo (EV5): diz que os dados estão seguros, o código e a hora. */
export function Problem({ error, onRetry, what }: { error: { message: string; status?: number; code?: string } | string | null; onRetry?: () => void; what?: string }) {
  if (!error) return null;
  const msg = typeof error === 'string' ? error : error.message;
  const st = typeof error === 'string' ? undefined : error.status;
  const timed=typeof error!=='string'&&error.code==='TEMPO_ESGOTADO';
  if (st !== undefined && (st >= 500 || st === 0)) {
    const now = new Date(Date.now() + 3_600_000);
    return (
      <View style={{ gap: 8, backgroundColor: C.sand, padding: 14 }}>
        <Txt style={T.bodyStrong}>{timed?'Tempo de espera excedido':st === 0 ? 'Sem ligação' : `Não conseguimos abrir ${what ?? 'isto'}`}</Txt>
        <Text style={[T.small, { color: C.muted }]}>{st===0?msg:'O servidor não confirmou o estado do pedido. Tenta consultar de novo.'}</Text>
        <Text style={[T.tab, { color: C.faint }]}>{`${st ? `Erro ${st} · ` : ''}${String(now.getUTCHours()).padStart(2, '0')}:${String(now.getUTCMinutes()).padStart(2, '0')}`}</Text>
        {onRetry ? <Mini label="Tentar de novo" filled onPress={onRetry} /> : null}
      </View>
    );
  }
  return (
    <View style={{ gap: 8 }}>
      <Note tone="r">{msg}</Note>
      {onRetry ? <Mini label="Tentar de novo" onPress={onRetry} /> : null}
    </View>
  );
}

/** Lista vazia: diz o que fazer a seguir. */
export function Empty({ title, sub, action }: { title: string; sub?: string; action?: React.ReactNode }) {
  const { card, sub: subC } = useInk();
  return (
    <View style={{ backgroundColor: card, padding: 16, gap: 6 }}>
      <Txt style={T.bodyStrong}>{title}</Txt>
      {sub ? <Text style={[T.small, { color: subC }]}>{sub}</Text> : null}
      {action ? <View style={{ marginTop: 6, alignSelf: 'flex-start' }}>{action}</View> : null}
    </View>
  );
}

/** Largura de uma célula numa grelha com `gap`: enche a linha sem nunca transbordar, e a última linha fica alinhada à esquerda. */
export const cell = (cols: 2 | 3 | 4) => ({ flexBasis: `${Math.floor(90 / cols)}%`, flexGrow: 1, maxWidth: `${(100 - 1.2 * (cols - 1)) / cols}%` }) as const;

/** Largura interior aproximada de uma célula numa grelha de `cols` colunas (com o GUTTER e gap 6). */
export function useCellW(cols: number, pad = 22) {
  const { width } = useWindowDimensions();
  return (Math.min(width, MAX_W) - 2 * GUTTER - 6 * (cols - 1)) / cols - pad;
}
/** Letra em maiúsculas que encolhe até a palavra mais longa caber em `boxW` (nunca parte uma palavra a meio). */
export function fitCaps(text: string, boxW: number, max: number, ls = 1.4) {
  const longest = Math.max(1, ...text.toUpperCase().split(/\s+/).map((x) => x.length));
  const fs = Math.max(8, Math.min(max, (boxW / longest - ls) / 0.68));
  return { fontSize: fs, letterSpacing: Math.min(ls, fs * 0.11) };
}

/** Uma linha em maiúsculas que cabe inteira na largura medida do botão (sem reticências). */
function useLineFit(label: string, max = 11, pad = 28) {
  const [w, setW] = useState(0);
  const onLayout = (e: { nativeEvent: { layout: { width: number } } }) => setW(Math.round(e.nativeEvent.layout.width));
  if (!w) return { onLayout, fit: null };
  const per = (w - pad) / Math.max(1, label.length);
  // Largura de cada letra ≈ 0,68 em + espaçamento; com o espaçamento normal (0,18 em) cabe?
  if (per >= max * 0.86) return { onLayout, fit: null };
  const fs = Math.max(8.5, Math.min(max, per / 0.8));
  return { onLayout, fit: { fontSize: fs, letterSpacing: +(fs * 0.12).toFixed(2) } };
}
