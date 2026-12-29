import {phoneDigits,validAOPhone,phoneHint,dateIso,usernameError,lengthError,normalizedUsername} from '../lib/ux-rules';
import React, { useEffect, useRef, useState } from 'react';
import { AppState, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import Animated, { Easing, FadeIn, FadeInDown, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { router, useLocalSearchParams } from 'expo-router';
import * as Linking from 'expo-linking';
import Svg, { Path as SvgPath } from 'react-native-svg';
import { create } from 'zustand';
import { C, GUTTER, T, TERRITORY } from '../theme';
import { haptic, RM, timing } from '../motion';
import { cell, fitCaps, useCellW, Back, Btn, Btn2, Card, Chips, Face, Input, Lab, Mini, Note, P, Press, Problem, Screen, Seg, St, Steps, Toggle, Two, Txt, Up } from '../ui';
import { Icon, Logo, Mark, type IconName } from '../brand';
import { useTreino } from '../store';
import { say } from '../voice';
import { RealMap } from '../realmap';
import type { TerritoryFC } from '../realmap.types';
import { api, ApiError, apiUrl, useSession } from '../lib/api';
import { dur, first, num } from '../lib/fmt';
import { currentPosition } from '../lib/permissions';
import { accessStatus, askAccess, contactPhones, openSettings, pickPhoto, type Access, type AccessState } from '../lib/access';
import { LUANDA, type LL } from '../lib/geo';
import { Check, Choice, ini } from '../kit';
import { useTermos } from './definicoes';

const fmtTel=(d:string)=>d.replace(/(\d{3})(?=\d)/g,'$1 ');

/** Registration uses the branded Run surface, without exposing authenticated navigation. */
function AccountScreen({children,title,eyebrow,back,footer,step,flush,bare}: React.ComponentProps<typeof Screen>) {
  const ins=useSafeAreaInsets();
  return <KeyboardAvoidingView behavior={Platform.OS==='ios'?'padding':undefined} style={{flex:1,backgroundColor:C.paper,paddingTop:ins.top}}>
    <StatusBar style="dark"/>
    <View style={{flex:1,width:'100%',maxWidth:640,alignSelf:'center'}}>
      {!bare&&<View style={{paddingHorizontal:GUTTER,paddingTop:8,paddingBottom:9,gap:12}}>
        <View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8}}>
          <View style={{flexDirection:'row',alignItems:'center',backgroundColor:C.ink,borderRadius:28,paddingHorizontal:12,paddingVertical:7,gap:9}}>
            <View style={{width:31,height:31,borderRadius:16,backgroundColor:C.accent,alignItems:'center',justifyContent:'center'}}><Mark color={C.ink} size={20}/></View>
            <Text style={[T.bodyStrong,{color:C.paper}]}>MUNTU Run</Text>
          </View>
          {!!back&&<Press accessibilityRole="button" accessibilityLabel="Voltar" onPress={()=>typeof back==='function'?back():router.canGoBack()?router.back():router.replace('/conta/numero')} style={{width:44,height:44,borderRadius:22,backgroundColor:C.sand,alignItems:'center',justifyContent:'center'}}><View style={{transform:[{rotate:'180deg'}]}}><Icon name="chevron" size={21}/></View></Press>}
        </View>
        {eyebrow&&<Text style={[T.small,{color:C.muted}]}>{eyebrow}</Text>}
        {!!title&&<Text accessibilityRole="header" style={{fontFamily:'Outfit_500Medium',fontSize:30,lineHeight:35,color:C.ink}}>{title}</Text>}
      </View>}
      <ScrollView style={{flex:1}} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={{flexGrow:1,paddingHorizontal:flush?0:GUTTER,paddingVertical:10,gap:14,paddingBottom:footer?12:Math.max(ins.bottom,16)}}>
        {step!==undefined&&<View style={flush?{paddingHorizontal:GUTTER}:undefined}><Steps at={step}/></View>}
        {children}
      </ScrollView>
      {!!footer&&<View style={{marginHorizontal:GUTTER,marginTop:6,marginBottom:ins.bottom+10,borderRadius:28,borderWidth:1,borderColor:C.lineStrong,backgroundColor:'#fff',padding:10,gap:8}}>
        <View style={{alignItems:'center',flexDirection:'row',justifyContent:'center',gap:7}}>
          <Mark size={16} color={C.ink}/><Text style={[T.small,{color:C.muted}]}>MUNTU · {step===undefined?'Conta':'Passo '+(step+1)+' de 5'}</Text>
        </View>{footer}
      </View>}
    </View>
  </KeyboardAvoidingView>;
}

/* ═════════════ A2 · Criar conta  /  A2b · Entrar ═════════════ */
/** Ligação ao Google ou à Apple à espera do número (A2 → A3): só em memória; expira em 15 min no servidor. */
export const useLigar = create<{ token: string | null; nome: string | null; set: (p: { token: string | null; nome: string | null }) => void }>((set) => ({ token: null, nome: null, set: (p) => set(p) }));

/** "Continuar com Google / Apple": abre o navegador; a API devolve a pessoa a /conta/social. */
async function continueWith(p: 'google' | 'apple') {
  const st = await api<{ google: boolean; apple: boolean }>('/auth/social', { auth: false });
  if (!st[p]) throw new Error(p === 'google' ? 'Entrar com Google ainda não está disponível. Usa o teu número.' : 'Entrar com a Apple ainda não está disponível. Usa o teu número.');
  const url = `${apiUrl()}/auth/social/${p}/iniciar?volta=${encodeURIComponent(Linking.createURL('/conta/social'))}`;
  if (Platform.OS === 'web') window.location.assign(url);
  else await Linking.openURL(url);
}
function SocialButtons({ onError }: { onError: (m: string) => void }) {
  const go = (p: 'google' | 'apple') => continueWith(p).catch((e) => (onError((e as Error).message), haptic('warn')));
  return (
    <View style={{ gap: 8 }}>
      <Press onPress={() => go('google')} style={({ hovered }) => ({ height: 50, borderRadius: 25, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, borderWidth: 1, borderColor: hovered ? C.ink : C.lineStrong })}>
        <Svg width={18} height={18} viewBox="0 0 24 24">
          <SvgPath fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
          <SvgPath fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
          <SvgPath fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z" />
          <SvgPath fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
        </Svg>
        <Text style={[T.btn, { color: C.ink }]}>Continuar com Google</Text>
      </Press>
      <Press onPress={() => go('apple')} style={({ hovered }) => ({ height: 50, borderRadius: 25, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, backgroundColor: hovered ? C.earth : C.ink })}>
        <Svg width={18} height={18} viewBox="0 0 24 24">
          <SvgPath fill={C.paper} d="M16.37 12.6c-.02-2.2 1.8-3.26 1.88-3.31-1.03-1.5-2.62-1.7-3.19-1.72-1.36-.14-2.65.8-3.34.8-.69 0-1.75-.78-2.88-.76-1.48.02-2.85.86-3.61 2.19-1.54 2.67-.39 6.62 1.11 8.79.73 1.06 1.6 2.25 2.75 2.2 1.1-.04 1.52-.71 2.85-.71 1.33 0 1.71.71 2.88.69 1.19-.02 1.94-1.08 2.67-2.14.84-1.23 1.19-2.42 1.21-2.48-.03-.01-2.32-.89-2.33-3.53zM14.18 6.13c.61-.74 1.02-1.76.91-2.78-.88.04-1.94.59-2.57 1.32-.56.65-1.06 1.69-.93 2.69.98.08 1.98-.5 2.59-1.23z" />
        </Svg>
        <Text style={[T.btn, { color: C.paper }]}>Continuar com Apple</Text>
      </Press>
    </View>
  );
}
const Or = () => (
  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
    <View style={{ flex: 1, height: 1, backgroundColor: C.lineStrong }} />
    <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 10, letterSpacing: 2, textTransform: 'uppercase', color: '#8a867d' }}>ou</Text>
    <View style={{ flex: 1, height: 1, backgroundColor: C.lineStrong }} />
  </View>
);

/* Volta do Google ou da Apple: entra directo (identidade já ligada) ou pede o número para ligar. */
export function SocialScreen() {
  const p = useLocalSearchParams<{ entrada?: string; ligar?: string; nome?: string; erro?: string }>();
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    (async () => {
      if (p.entrada) {
        try {
          const r = await api<{ accessToken: string; refreshToken: string; userId: string; perfilCompleto: boolean; telefone: string | null }>('/auth/social/entrar', { method: 'POST', body: { codigo: p.entrada, dispositivo: `${Platform.OS} · Expo` }, auth: false });
          useSession.getState().set({ accessToken: r.accessToken, refreshToken: r.refreshToken, userId: r.userId, telefone: r.telefone });
          router.replace(r.perfilCompleto ? '/inicio' : '/conta/perfil');
        } catch (e) {
          setErr((e as Error).message);
        }
      } else if (p.ligar) {
        useLigar.getState().set({ token: p.ligar, nome: p.nome ?? null });
        if (p.nome) useTreino.getState().setDraft({ nome: p.nome });
        router.replace('/conta/numero');
      } else setErr(p.erro === 'cancelado' ? 'Cancelaste a entrada. Podes usar o teu número.' : 'Não deu para entrar assim. Usa o teu número.');
    })();
  }, [p.entrada, p.ligar, p.nome, p.erro]);
  return (
    <AccountScreen back eyebrow="Conta" title="A entrar">
      {err ? <Problem error={err} /> : <P>Um momento…</P>}
      {err ? <Btn label="Usar o número" onPress={() => router.replace('/conta/numero')} /> : null}
    </AccountScreen>
  );
}

export function NumeroScreen() {
  const p = useLocalSearchParams<{ entrar?: string }>();
  const ins = useSafeAreaInsets();
  const ultimo = useSession((s) => s.ultimo);
  const [mode, setMode] = useState(p.entrar ? 1 : 0);
  const [tel, setTel] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [focus, setFocus] = useState(false);
  const terms = useTermos((t) => t.ok);
  const setTerms = useTermos((t) => t.set);
  const linking = useLigar((l) => !!l.token);
  const linkName = useLigar((l) => l.nome);
  const digits=phoneDigits(tel),ok=validAOPhone(tel);
  const [telTouched,setTelTouched]=useState(false);const telError=telTouched?phoneHint(tel,!focus):null;
  const sending = useRef(false);
  const send = async (number = digits) => {
    if (sending.current || !/^9\d{8}$/.test(number) || (mode === 0 && !terms)) return;
    sending.current = true;
    setBusy(true);
    setErr(null);
    try {
      const r = await api<{ codigoDev?: string; reenviarEm: number }>('/auth/codigo', { method: 'POST', body: { telefone: number }, auth: false });
      haptic('success');
      router.push({ pathname: '/conta/codigo', params: { tel: number, dev: r.codigoDev ?? '', wait: String(r.reenviarEm) } });
    } catch (e) {
      setErr((e as Error).message);
      haptic('warn');
    } finally {
      sending.current = false;
      setBusy(false);
    }
  };
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{flex:1,backgroundColor:'#fff'}}>
      <StatusBar style="dark" />
      <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={{flexGrow:1,paddingTop:ins.top+8,paddingBottom:ins.bottom+24,paddingHorizontal:GUTTER,gap:18,maxWidth:640,width:"100%",alignSelf:"center"}}>
        <View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between'}}>
          <Logo/>
          <Pressable onPress={()=>router.canGoBack()?router.back():router.replace('/boas-vindas')} accessibilityRole="button" style={{minHeight:44,justifyContent:'center'}}>
            <Text style={[T.mini,{color:C.earth}]}>Voltar</Text>
          </Pressable>
        </View>
        <View style={{paddingVertical:15,gap:9}}>
          <View style={{width:28,height:3,backgroundColor:C.accent,marginBottom:6}}/>
          <Text accessibilityRole="header" style={{fontFamily:'Outfit_500Medium',fontSize:31,color:C.ink}}>{mode===1?'Que bom ter-te de volta.':'A tua primeira corrida.'}</Text>
          <Text style={{fontFamily:'Outfit_400Regular',fontSize:15,lineHeight:22,color:C.grey}}>{mode===1?'Usa o número da tua conta para continuar.':'Confirma o teu número para criar o teu perfil de corredor.'}</Text>
        </View>
        <Seg options={['Criar conta', 'Já tenho conta']} value={mode} onChange={setMode} />
        {mode === 1 && ultimo ? (
          <Animated.View entering={FadeInDown.duration(320)}>
            <Press onPress={() => send(ultimo.telefone)} feedback="tap" scaleTo={0.98} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 14, borderRadius:18, backgroundColor:C.paper,borderWidth: 1, borderColor: C.line }}>
              <Face uri={ultimo.foto} name={ultimo.nome || '?'} color={C.accent} size={44} />
              <View style={{ flex: 1, gap: 2 }}>
                <Txt style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 15 }}>{ultimo.nome || 'A tua conta'}</Txt>
                <Text style={{ fontFamily: 'Outfit_400Regular', fontSize: 12, color: C.grey }}>{`${ultimo.telefone.slice(0, 3)} *** ${ultimo.telefone.slice(6)}`}</Text>
              </View>
              <Icon name="forward" size={20} />
            </Press>
            <View style={{ marginTop: 14 }}>
              <Or />
            </View>
          </Animated.View>
        ) : null}
        <View style={{ gap: 6 }}>
          <Lab>Número de telemóvel</Lab>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={{ height: 52, borderRadius:16, paddingHorizontal: 12, backgroundColor: C.sand, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ fontFamily: 'Outfit_400Regular', fontSize: 15, color: C.ink }}>AO +244</Text>
            </View>
            <TextInput
              value={validAOPhone(tel)?fmtTel(digits):tel}
              onChangeText={value=>{setTelTouched(true);setTel(value);}}
              keyboardType="phone-pad"
              textContentType="telephoneNumber"
              autoComplete="tel"
              placeholder="923 456 789"
              placeholderTextColor={C.faint}
              maxLength={18}
              returnKeyType="send"
              onSubmitEditing={() => { if (ok) void send(); }}
              onFocus={() => setFocus(true)}
              onBlur={()=>{setFocus(false);setTelTouched(true);}}
              accessibilityLabel="Número de telemóvel"
              style={[
                Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null,
                { flex: 1, minWidth: 0, height: 52, borderRadius:16, borderWidth: 1.5, borderColor:telError?C.bad:focus?C.accent:C.lineStrong, paddingHorizontal: 12, fontFamily: 'Outfit_400Regular', fontSize: 20, letterSpacing: 1, color: C.ink },
              ]}
            />
          </View>{telError?<Text accessibilityLiveRegion="polite" style={[T.small,{color:C.bad}]}>{telError}</Text>:ok?<Text style={[T.small,{color:C.ok}]}>Número válido · Angola</Text>:<Text style={[T.small,{color:C.muted}]}>9 dígitos, sem o indicativo.</Text>}
        </View>
        {mode === 0 ? (
          <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
            <Check on={terms} onPress={() => setTerms(!terms)} />
            <Text style={[T.small, { flex: 1, color: C.ink, lineHeight: 17 }]}>
              {'Aceito os '}
              <Text style={{ textDecorationLine: 'underline' }} onPress={() => router.push('/termos')}>Termos</Text>
              {' e a '}
              <Text style={{ textDecorationLine: 'underline' }} onPress={() => router.push('/termos')}>Política de privacidade</Text>
              {'. Tenho 16 anos ou mais.'}
            </Text>
          </View>
        ) : null}
        {linking ? <Note tone="a">{`Confirma o teu número${linkName ? `, ${first(linkName)}` : ''}: mandamos um código e a conta fica ligada.`}</Note> : null}
        <Btn label={busy ? 'A enviar…' : 'Receber código'} disabled={!ok || busy || (mode === 0 && !terms)} onPress={() => send()} />
        <Problem error={err} />
        {!linking ? <Or /> : null}
        {!linking ? <SocialButtons onError={setErr} /> : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

/* ═════════════ A3 · Código SMS (teclado próprio, sem o teclado do sistema) ═════════════ */
export function CodigoScreen() {
  const { tel = '', dev = '', wait = '60' } = useLocalSearchParams<{ tel: string; dev: string; wait: string }>();
  const [code, setCode] = useState('');
  const [secs, setSecs] = useState(Number(wait) || 60);
  const [devCode, setDevCode] = useState(dev);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const setSession = useSession((s) => s.set);
  const ins = useSafeAreaInsets();
  useEffect(() => {
    const id = setInterval(() => setSecs((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(id);
  }, []);
  const checking = useRef(false);
  const verify = async (c: string) => {
    if (checking.current) return;
    checking.current = true;
    setBusy(true);
    setErr(null);
    try {
      const r = await api<{ accessToken: string; refreshToken: string; userId: string; novo: boolean; perfilCompleto: boolean }>('/auth/verificar', { method: 'POST', body: { telefone: tel, codigo: c, dispositivo: `${Platform.OS} · Expo`, ...(useLigar.getState().token ? { ligar: useLigar.getState().token } : {}) }, auth: false });
      useLigar.getState().set({ token: null, nome: null });
      setSession({ accessToken: r.accessToken, refreshToken: r.refreshToken, userId: r.userId, telefone: tel });
      haptic('success');
      if (r.perfilCompleto) {
        api('/eu')
          .then((me) => useSession.getState().set({ ultimo: { telefone: tel, nome: me.nome, foto: me.foto ?? null } }))
          .catch(() => {});
        useTreino.getState().setPermsSeen(true);
        router.replace('/inicio');
      } else router.replace('/conta/perfil');
    } catch (e) {
      setErr((e as Error).message);
      checking.current = false;
      setCode('');
      haptic('warn');
    } finally {
      setBusy(false);
    }
  };
  const resend = async () => {
    try {
      const r = await api<{ codigoDev?: string; reenviarEm: number }>('/auth/codigo', { method: 'POST', body: { telefone: tel }, auth: false });
      setDevCode(r.codigoDev ?? '');
      setSecs(r.reenviarEm);
      setErr(null);
      haptic('select');
    } catch (e) {
      setErr((e as Error).message);
    }
  };
  const put = (c: string) => {
    if (busy) return;
    const next = c.replace(/\D/g, '').slice(0, 6);
    if (next.length !== code.length) haptic('select');
    setCode(next);
    if (next.length === 6) verify(next);
  };
  // Na web também se escreve com o teclado do computador.
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const on = (e: KeyboardEvent) => {
      if (/^\d$/.test(e.key)) put(code + e.key);
      else if (e.key === 'Backspace') put(code.slice(0, -1));
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  });
  return (
    <AccountScreen back eyebrow="Conta" title="Código" step={0} scroll={false}>
      <P>
        {devCode ? 'Usa o código de teste para ' : 'Enviámos 6 números por SMS para '}<Text style={{ fontFamily: 'Outfit_600SemiBold' }}>+244 {fmtTel(tel)}</Text>.
      </P>
      <View style={{ flexDirection: 'row', gap: 8 }} accessibilityLabel={`Código: ${code.length} de 6 números`}>
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <OtpCell key={i} d={code[i] ?? ''} cur={i === code.length && !busy} />
        ))}
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        {secs > 0 ? <Lab>{`Reenviar em ${dur(secs)}`}</Lab> : <Mini label="Reenviar código" onPress={resend} />}
        <Pressable onPress={() => router.back()} hitSlop={10}>
          <Lab color={C.ink}>Mudar número</Lab>
        </Pressable>
      </View>
      <Problem error={err} />
      {devCode ? (
        <Animated.View entering={FadeIn.duration(300)}>
          <Card>
            <Lab>Modo de teste · sem SMS</Lab>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
              <Txt style={{ fontFamily: 'Outfit_300Light', fontSize: 26, letterSpacing: 6 }}>{devCode}</Txt>
              <Mini label="Usar este código" filled onPress={() => put(devCode)} />
            </View>
          </Card>
        </Animated.View>
      ) : null}
      <View style={{ flex: 1 }} />
      <Keypad onKey={(k) => (k === 'del' ? put(code.slice(0, -1)) : put(code + k))} />
      <View style={{ height: Math.max(ins.bottom, 10) }} />
    </AccountScreen>
  );
}
function OtpCell({ d, cur }: { d: string; cur: boolean }) {
  const blink = useSharedValue(1);
  const pop = useSharedValue(d ? 1 : 0);
  useEffect(() => {
    blink.value = cur ? withRepeat(withSequence(withTiming(0.2, { duration: 520, reduceMotion: RM }), withTiming(1, { duration: 520, reduceMotion: RM })), -1) : withTiming(1);
  }, [cur, blink]);
  useEffect(() => {
    pop.value = withTiming(d ? 1 : 0, timing(220));
  }, [d, pop]);
  const line = useAnimatedStyle(() => ({ opacity: blink.value }));
  const txt = useAnimatedStyle(() => ({ opacity: pop.value, transform: [{ translateY: (1 - pop.value) * 10 }, { scale: 0.85 + pop.value * 0.15 }] }));
  return (
    <View style={{ flex: 1, height: 56, alignItems: 'center', justifyContent: 'center' }}>
      <Animated.Text style={[{ fontFamily: 'Outfit_300Light', fontSize: 30, color: C.ink }, txt]}>{d}</Animated.Text>
      <Animated.View style={[{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 2, backgroundColor: cur ? C.accent : C.ink }, cur && line]} />
    </View>
  );
}
function Keypad({ onKey }: { onKey: (k: string) => void }) {
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'];
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
      {keys.map((k, i) =>
        k ? (
          <Press
            key={i}
            feedback={false}
            scaleTo={0.94}
            onPress={() => onKey(k)}
            accessibilityLabel={k === 'del' ? 'Apagar' : k}
            style={({ hovered }) => ({ ...cell(3), height: 54, borderRadius:18, alignItems: 'center', justifyContent: 'center', backgroundColor: hovered ? C.sandHover : C.sand })}
          >
            {k === 'del' ? <Text style={{ fontSize: 22, color: C.ink }}>⌫</Text> : <Text style={{ fontFamily: 'Outfit_300Light', fontSize: 26, color: C.ink }}>{k}</Text>}
          </Press>
        ) : (
          <View key={i} style={{ ...cell(3), height: 54 }} />
        ),
      )}
    </View>
  );
}

/* ═════════════ A4 · Quem és: foto (câmara ou galeria), nome, @utilizador, nascimento e cidade ═════════════ */
export function QuemEsScreen() {
  const d = useTreino((s) => s.draft);
  const setDraft = useTreino((s) => s.setDraft);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [free, setFree] = useState<{ utilizador?: string; livre: boolean; motivo: string | null; sugestao?: string | null } | null>(null);
  const loaded = useRef(false);
  // Volta a meio do registo: preenche com o que o servidor já tem.
  useEffect(() => {
    if (loaded.current) return;
    loaded.current = true;
    api('/eu')
      .then((me) => {
        const p: Partial<typeof d> = {};
        if (me.nome && !d.nome) p.nome = me.nome;
        if (me.utilizador && !d.utilizador) p.utilizador = me.utilizador;
        if (me.foto && !d.foto) p.foto = me.foto;
        if (me.cidade) p.cidade = me.cidade;
        if (me.dataNascimento && !d.nascimento) p.nascimento = me.dataNascimento.split('-').reverse().join('/');
        if (Object.keys(p).length) setDraft(p);
      })
      .catch(() => {});
  }, []);
  const suggested = d.nome
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .join('.')
    .replace(/[^a-z0-9._]/g, '');
  const user=normalizedUsername(d.utilizador||suggested);
  const [checking,setChecking]=useState(false);
  useEffect(()=>{
    setFree(null);if(usernameError(user)){setChecking(false);return;}
    let live=true;setChecking(true);
    const t=setTimeout(()=>{api<{utilizador:string;livre:boolean;motivo:string|null;sugestao:string|null}>(`/utilizadores/${encodeURIComponent(user)}/livre`)
     .then(r=>{if(live&&normalizedUsername(r.utilizador)===user)setFree(r);})
     .catch(()=>{if(live)setFree(null);}).finally(()=>{if(live)setChecking(false);});},300);
    return()=>{live=false;clearTimeout(t);};
  },[user]);
  const photo = async (from: 'camara' | 'galeria') => {
    setErr(null);
    try {
      const uri = await pickPhoto(from);
      if (uri) {
        setDraft({ foto: uri });
        haptic('success');
      }
    } catch (e) {
      setErr((e as Error).message);
    }
  };
  const birth = (t: string) => {
    const n = t.replace(/\D/g, '').slice(0, 8);
    setDraft({ nascimento: [n.slice(0, 2), n.slice(2, 4), n.slice(4)].filter(Boolean).join('/') });
  };
  const iso=dateIso(d.nascimento),cutoff=new Date();cutoff.setFullYear(cutoff.getFullYear()-16);
  const birthError=(v:string)=>{if(!v.trim())return null;const date=dateIso(v);return !date?'Indica uma data válida (DD/MM/AAAA).':new Date(date)>cutoff?'É necessário ter pelo menos 16 anos.':null;};
  const ok=!lengthError(d.nome,2,60)&&!usernameError(user)&&!checking&&free?.livre!==false&&!birthError(d.nascimento);
  const saveLock=useRef(false);
  const save = async () => {
    if(saveLock.current||!ok)return;saveLock.current=true;
    setBusy(true);
    setErr(null);
    try {
      await api('/eu/perfil', { method: 'PATCH', body: { nome: d.nome.trim(), utilizador: user, cidade: d.cidade.trim() || null, ...(iso ? { dataNascimento: iso } : {}), ...(d.foto ? { foto: d.foto } : {}) } });
      setDraft({ utilizador: user });
      router.push('/conta/treino');
    } catch (e) {
      setErr((e as Error).message);
      haptic('warn');
    } finally {
      saveLock.current=false;setBusy(false);
    }
  };
  return (
    <AccountScreen back eyebrow="Perfil" title="Quem és" step={1} footer={<Btn label={busy ? 'A guardar…' : 'Continuar'} disabled={!ok || busy} onPress={save} />}>
      <Up>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16, paddingHorizontal: 7, paddingVertical: 7, marginHorizontal: -7 }}>
          <Press feedback="select" onPress={() => photo('galeria')} accessibilityLabel="Escolher foto de perfil">
            {/* 110 px, anel de 4 px de papel e 3 px de laranja (box-shadow do desenho). */}
            <View style={{ width: 124, height: 124, borderRadius: 62, borderWidth: 3, borderColor: C.accent, padding: 4, margin: -7 }}>
              {d.foto ? (
                <Animated.View key={d.foto.slice(-24)} entering={FadeIn.duration(350)}>
                  <Face uri={d.foto} size={110} />
                </Animated.View>
              ) : (
                <View style={{ width: 110, height: 110, borderRadius: 55, backgroundColor: '#f1efe9', alignItems: 'center', justifyContent: 'center' }}>
                  <View style={{ position: 'absolute', left: 6, top: 6, right: 6, bottom: 6, borderRadius: 49, borderWidth: 1, borderStyle: 'dashed', borderColor: C.lineStrong }} />
                  <Icon name="image" size={26} color={C.faint} />
                  <Text style={[T.small, { color: C.grey, marginTop: 4 }]}>Foto</Text>
                </View>
              )}
            </View>
          </Press>
          <View style={{ flex: 1, gap: 6 }}>
            <IconButton icon="camera" label="Tirar foto" onPress={() => photo('camara')} />
            <IconButton icon="grid" label="Da galeria" onPress={() => photo('galeria')} />
          </View>
        </View>
      </Up>
      <Up delay={60}>
        <Input label="Nome" validate={v=>lengthError(v,2,60)} value={d.nome} onChangeText={(nome) => setDraft({ nome })} placeholder="Nome e apelido" autoCapitalize="words" autoComplete="name" maxLength={60} />
      </Up>
      <Up delay={120} style={{ gap: 6 }}>
        <Input
          label="Nome de utilizador" validate={usernameError}
          value={`@${user}`}
          onChangeText={(t) => setDraft({ utilizador: t.replace(/^@+/, '').toLowerCase().replace(/[^a-z0-9._]/g, '') || ' ' })}
          autoCapitalize="none"
          autoCorrect={false}
          maxLength={25}
        />
        {checking?<Text style={[T.small,{color:C.muted}]}>A verificar disponibilidade…</Text>:null}
        {free && user.length >= 3 ? (
          <Animated.View entering={FadeIn.duration(200)} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', marginTop: 2, marginBottom: 3 }}>
            <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: free.livre ? C.ok : C.bad }} />
            <Text style={[T.lab, { color: free.livre ? C.ok : C.bad }]}>{free.livre ? 'Disponível' : 'Ocupado'}</Text>
          </Animated.View>
        ) : null}
        {free && !free.livre && free.sugestao ? (
          <Press onPress={() => setDraft({ utilizador: free.sugestao! })} style={{ alignSelf: 'flex-start', marginTop: -4, marginBottom: 12 }}>
            <Text style={[T.small, { color: C.accent }]}>Usar @{free.sugestao}</Text>
          </Press>
        ) : null}
      </Up>
      <Up delay={180}>
        <Two>
          <Input label="Nascimento" validate={birthError} value={d.nascimento} onChangeText={birth} placeholder="DD / MM / AAAA" keyboardType="number-pad" maxLength={10} />
          <Input label="Cidade" value={d.cidade} onChangeText={(cidade) => setDraft({ cidade })} placeholder="Luanda" autoCapitalize="words" maxLength={40} />
        </Two>
      </Up>
      <Problem error={err} />
    </AccountScreen>
  );
}
function IconButton({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  return (
    <Press onPress={onPress} style={({ hovered }) => ({ height: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderWidth: 1, borderColor: C.ink, backgroundColor: hovered ? C.sand : 'transparent' })}>
      <Icon name={icon} size={17} />
      <Text style={T.btn}>{label}</Text>
    </Press>
  );
}

/* ═════════════ A5 · Como treinas ═════════════ */
const toSecs = (t: string) => {
  const m = t.trim().match(/^(?:(\d{1,2}):)?(\d{1,2}):(\d{2})$/);
  return m ? Number(m[1] ?? 0) * 3600 + Number(m[2]) * 60 + Number(m[3]) : null;
};
export function ComoTreinasScreen() {
  const d = useTreino((s) => s.draft);
  const setDraft = useTreino((s) => s.setDraft);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [goal, setGoal] = useState<string | null>(null);
  const save = async () => {
    setBusy(true);
    setErr(null);
    const marcas: Record<string, number> = {};
    const m5 = toSecs(d.marca5k);
    const m10 = toSecs(d.marca10k);
    if (d.marca5k && !m5) return (setErr('Escreve a marca dos 5 km como 28:00.'), setBusy(false));
    if (d.marca10k && !m10) return (setErr('Escreve a marca dos 10 km como 52:18.'), setBusy(false));
    if (m5) marcas['5k'] = m5;
    if (m10) marcas['10k'] = m10;
    try {
      await api('/eu/perfil', { method: 'PATCH', body: { interesses: [0], nivel: d.nivel, objectivoSemanal: d.objectivo, diasSemana: d.objectivo, objectivo: goal, sexo: d.sexo, ...(Object.keys(marcas).length ? { marcas } : {}) } });
      // TM1: os Termos aceites no A2 ficam registados na conta.
      if (useTermos.getState().ok) {
        const t = await api<{ versao: string }>('/termos');
        if (!t.versao) throw new Error('Não foi possível confirmar a versão dos termos. Tenta novamente.');
        await api('/eu/termos', { method: 'PUT', body: { versao: t.versao, tenho16: true } });
      }
      router.push('/conta/localizacao');
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <AccountScreen back eyebrow="Passo 2 de 5 · Perfil" title="A tua corrida" step={1} footer={<Btn label={busy ? 'A guardar…' : 'Continuar'} disabled={busy} onPress={save} />}>
      <P>Indica o teu ritmo de treino. Podes ajustar estes dados mais tarde.</P>
      <Lab>Objectivo principal</Lab>
      <Up delay={80} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {[
          ['primeira_prova', 'Primeira prova', '5 km sem parar'],
          ['baixar_tempos', 'Baixar tempos', '10 km abaixo de 50 min'],
          ['saude', 'Regularidade', 'Criar o hábito de correr'],
        ].map(([k, t, s2]) => (
          <Choice key={k} t={t!} s={s2} on={goal === k} onPress={() => setGoal(k!)} style={{ flexBasis: '46%' }} />
        ))}
      </Up>
      <Lab>Nível</Lab>
      <Seg options={['A começar', 'Regular', 'Competitivo']} value={d.nivel} onChange={(nivel) => setDraft({ nivel })} />
      <Text style={{ fontFamily: 'Outfit_400Regular', fontSize: 12, color: C.grey, marginTop: -6 }}>{['A começar · menos de 10 km por semana.', 'Regular · corres 10 a 30 km por semana.', 'Competitivo · mais de 30 km e provas.'][d.nivel]}</Text>
      <Lab>Dias por semana</Lab>
      <Seg options={['1', '2', '3', '4', '5', '6', '7']} value={d.objectivo - 1} onChange={(i) => setDraft({ objectivo: i + 1 })} />
      <Problem error={err} />
    </AccountScreen>
  );
}
/* ═════════════ P1 · Localização ═════════════ */
export function LocalizacaoScreen() {
  const [st, setSt] = useState<AccessState>('undetermined');
  const [here, setHere] = useState<LL | null>(null);
  const color = useTreino((s) => s.draft.cor) || C.accent;
  useEffect(() => {
    accessStatus('localizacao').then((s) => {
      setSt(s);
      if (s === 'granted') currentPosition().then((c) => setHere({ latitude: c.latitude, longitude: c.longitude })).catch(() => {});
    });
  }, []);
  const ask = async () => {
    const s = await askAccess('localizacao');
    setSt(s);
    if (s === 'granted') {
      haptic('success');
      currentPosition()
        .then((c) => setHere({ latitude: c.latitude, longitude: c.longitude }))
        .catch(() => {});
    } else if (s === 'denied') openSettings();
  };
  return (
    <AccountScreen
      back
      eyebrow="Acessos · 1 de 2"
      title="Quando correres"
      step={2}
      flush
      footer={
        st === 'granted' ? (
          <Btn label="Continuar" onPress={() => router.push('/conta/acessos')} />
        ) : (
          <Two ratio={[1, 1.6]}>
            <Btn2 label="Agora não" onPress={() => router.push('/conta/acessos')} />
            <Btn label={st === 'denied' ? 'Abrir definições' : 'Permitir'} onPress={ask} />
          </Two>
        )
      }
    >
      <RealMap height={250} zoom={15} center={here ?? LUANDA} me={here ?? LUANDA} territory={blob(here ?? LUANDA, color)} interactive={false} key={here ? 'here' : 'city'} />
      <View style={{ paddingHorizontal: GUTTER, paddingTop: 12, paddingBottom: 14 }}>
        <Reason icon="route" t="Medir a corrida" s="Distância, ritmo e o percurso que fizeste" delay={60} />
        <Reason icon="territory" t="Ganhar território" s="A área por onde correste fica tua" delay={120} />
        <Reason icon="community" t="Correr com amigos" s="Vês onde está cada um durante a corrida" delay={180} />
        <Up delay={240} style={{ marginTop: 12, gap: 12 }}>
          <Note tone="k">Usamos a localização para o mapa e as corridas. Configura uma zona privada para ocultar os pontos perto de casa.</Note>
        </Up>
        {st === 'granted' ? <Note tone="g">Localização permitida.</Note> : st === 'denied' ? <Note tone="a">O telemóvel já não volta a perguntar. Abre as definições e permite a localização para o Expo Go (ou MUNTU RUN).</Note> : null}
      </View>
    </AccountScreen>
  );
}
/** Mancha de território à volta de um ponto (ilustra o que a localização permite, P1). */
function blob(c: LL, cor: string): TerritoryFC {
  const k = [1, 0.8, 1.15, 0.9, 1.25, 0.75, 1.05, 0.95, 1.2, 0.85];
  const ring = k.map((f, i) => {
    const a = (i / k.length) * Math.PI * 2;
    return [c.longitude + Math.cos(a) * 0.0042 * f, c.latitude + Math.sin(a) * 0.0036 * f];
  });
  ring.push(ring[0]!);
  return { type: 'FeatureCollection', features: [{ type: 'Feature', properties: { atletaId: 'eu', nome: 'Tu', cor, eu: true, km2: 0 }, geometry: { type: 'MultiPolygon', coordinates: [[ring]] } }] };
}
function Reason({ icon, t, s, delay }: { icon: IconName; t: string; s: string; delay: number }) {
  return (
    <Up delay={delay}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 9, borderTopWidth: 1, borderColor: C.line }}>
        <View style={{ width: 40, height: 40, borderRadius:20, backgroundColor: C.sand, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name={icon} size={18} />
        </View>
        <View style={{ flex: 1 }}>
          <Txt style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 14, lineHeight: 18 }}>{t}</Txt>
          <Txt style={{ fontFamily: 'Outfit_400Regular', fontSize: 13, lineHeight: 17.5 }}>{s}</Txt>
        </View>
      </View>
    </Up>
  );
}

/* ═════════════ P2 · Mais acessos (movimento, notificações, câmara e fotos, contactos) ═════════════ */
const MORE: { a: Access; icon: IconName; t: string; s: string }[] = [
  { a: 'movimento', icon: 'run', t: 'Movimento', s: 'Contar passos durante a corrida' },
  { a: 'notificacoes', icon: 'warn', t: 'Notificações', s: 'Desafios, convites e o teu território' },
  { a: 'camara', icon: 'camera', t: 'Câmara e fotos', s: 'Foto de perfil, publicações e QR' },
  { a: 'contactos', icon: 'community', t: 'Contactos', s: 'Ver que amigos já usam o MUNTU' },
];
export function AcessosScreen() {
  const first = useLocalSearchParams<{ perfil?: string }>().perfil !== '1';
  return (
    <AccountScreen back eyebrow={first ? 'Acessos · 2 de 2' : 'Perfil · acessos'} title="Mais acessos" step={first ? 2 : undefined} footer={<Btn label="Continuar" onPress={() => (first ? router.push('/conta/mapa') : router.back())} />}>
      <Up>
        <P>Permite só o que quiseres usar. O telemóvel confirma cada um.</P>
      </Up>
      <AccessList items={MORE} />
      <Up delay={300}>
        <Note tone="g">Podes mudar tudo em Perfil · Privacidade.</Note>
      </Up>
    </AccountScreen>
  );
}
/** Lista de acessos com o botão Permitir que chama o pedido do sistema. */
export function AccessList({ items }: { items: { a: Access; icon: IconName; t: string; s: string }[] }) {
  const [st, setSt] = useState<Partial<Record<Access, AccessState>>>({});
  useEffect(() => {
    const refresh = () => Promise.all(items.map(async (i) => [i.a, await accessStatus(i.a)] as const)).then((r) => setSt(Object.fromEntries(r)));
    void refresh();
    const sub=AppState.addEventListener('change', state=>{if(state==='active')void refresh();});
    return ()=>sub.remove();
  }, []);
  const ask = async (a: Access) => {
    const cur = st[a];
    if (cur === 'denied') return openSettings();
    const s = await askAccess(a);
    if (a === 'camara' && s === 'granted') await askAccess('fotos');
    setSt((x) => ({ ...x, [a]: s }));
    haptic(s === 'granted' ? 'success' : 'select');
  };
  return (
    <View>
      {items.map((i, n) => {
        const s = st[i.a];
        return (
          <Up key={i.a} delay={60 + n * 60}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11, borderTopWidth: n ? 1 : 0, borderColor: C.line }}>
              <View style={{ width: 40, height: 40, borderRadius:20, backgroundColor: C.sand, alignItems: 'center', justifyContent: 'center' }}>
                <Icon name={i.icon} size={18} />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Txt style={T.bodyStrong}>{i.t}</Txt>
                <Text style={[T.small, { color: C.muted }]}>{i.s}</Text>
              </View>
              {s === 'granted' ? (
                <Animated.View entering={FadeIn.duration(250)} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: C.ok }} />
                  <Text style={[T.lab, { color: C.ok }]}>Permitido</Text>
                </Animated.View>
              ) : s === 'indisponivel' ? (
                <St t="Não há neste aparelho" />
              ) : (
                <Mini label={s === 'denied' ? 'Definições' : 'Permitir'} filled onPress={() => ask(i.a)} />
              )}
            </View>
          </Up>
        );
      })}
    </View>
  );
}

/* ═════════════ A7 · Cor e casa ═════════════ */
export function MapaScreen() {
  const color = useTreino((s) => s.draft.cor);
  const setDraft = useTreino((s) => s.setDraft);
  const [hide, setHide] = useState(true);
  const [confirmHere,setConfirmHere]=useState(false);
  const [here, setHere] = useState<LL | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    accessStatus('localizacao').then((s) => {
      if (s === 'granted') currentPosition().then((c) => setHere({ latitude: c.latitude, longitude: c.longitude })).catch(() => {});
    });
  }, []);
  const finish = async () => {
    setBusy(true);
    setErr(null);
    try {
      await api('/eu/perfil', { method: 'PATCH', body: { cor: color } });
      await api('/eu/privacidade', { method: 'PATCH', body: { zonaPrivada: hide } });
      if (hide && here && confirmHere) await api('/eu/zona-privada', { method: 'PUT', body: { lat: here.latitude, lng: here.longitude } });
      haptic('success');
      router.push('/conta/amigos');
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <AccountScreen bare flush footer={<Btn label={busy ? 'A guardar…' : 'Continuar'} disabled={busy} onPress={finish} />}>
      {/* Sem cabeçalho: o mapa ocupa o topo e o ‹ flutua por cima (A7 no desenho). */}
      <View>
        <RealMap height={280} zoom={here ? 15 : 13} center={here ?? LUANDA} me={here} interactive={false} key={here ? 'here' : 'city'} />
        {hide ? (
          <View pointerEvents="none" style={{ position: 'absolute', left: '50%', top: 40, width: 210, height: 210, marginLeft: -40, borderRadius: 105, backgroundColor: 'rgba(29,28,26,0.18)', borderWidth: 1.5, borderColor: C.ink, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center' }}>
            <View style={{ backgroundColor: C.ink, paddingHorizontal: 6, paddingVertical: 4 }}>
              <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 10, letterSpacing: 1, textTransform: 'uppercase', color: C.paper }}>Zona privada · exemplo</Text>
            </View>
          </View>
        ) : null}
        <View pointerEvents="none" style={{ position: 'absolute', left: 120, top: 190, backgroundColor: color, paddingHorizontal: 6, paddingVertical: 4 }}>
          <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 10, letterSpacing: 1, textTransform: 'uppercase', color: C.ink }}>A tua cor</Text>
        </View>
        <View style={{ position: 'absolute', left: 16, top: 12, backgroundColor: C.paper }}>
          <Back />
        </View>
      </View>
      <View style={{ paddingHorizontal: GUTTER, paddingVertical: 14, gap: 12 }}>
        <Steps at={2} />
        <Up style={{ gap: 12 }}>
          <Lab>A tua cor no mapa</Lab>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
            {TERRITORY.slice(0, 5).map((c) => (
              <Swatch key={c.hex} hex={c.hex} name={c.name} on={color === c.hex} onPress={() => setDraft({ cor: c.hex })} />
            ))}
          </View>
        </Up>
        <Up delay={100}>
          <Toggle title="Ocultar uma zona privada" sub="Protege o início e o fim das corridas junto da zona escolhida" value={hide} onChange={setHide} />
          {hide&&here?<Toggle title="Esta é a zona que quero ocultar" sub="Confirma antes de guardar a tua posição atual como zona privada" value={confirmHere} onChange={setConfirmHere}/>:null}
          {hide&&!confirmHere?<P>Podes definir a zona privada mais tarde nas opções de privacidade.</P>:null}
        </Up>
        <Problem error={err} />
      </View>
    </AccountScreen>
  );
}
function Swatch({ hex, name, on, onPress }: { hex: string; name: string; on: boolean; onPress: () => void }) {
  const v = useSharedValue(on ? 1 : 0);
  useEffect(() => {
    v.value = withTiming(on ? 1 : 0, timing(220));
  }, [on, v]);
  const ring = useAnimatedStyle(() => ({ opacity: v.value, transform: [{ scale: 0.85 + v.value * 0.15 }] }));
  return (
    <Press feedback="select" scaleTo={0.9} onPress={onPress} accessibilityLabel={name} accessibilityState={{ selected: on }} style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}>
      {/* box-shadow 0 0 0 3px papel, 0 0 0 5px grafite */}
      <Animated.View style={[{ position: 'absolute', left: -5, top: -5, width: 50, height: 50, borderRadius: 25, borderWidth: 2, borderColor: C.ink }, ring]} />
      <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: hex }} />
    </Press>
  );
}

/* ═════════════ A8 · Corre com alguém: contactos que já usam o MUNTU e grupos perto ═════════════ */
type Person = { id: string; nome: string; utilizador: string | null; foto: string | null; cor: string; segues: boolean };
export function AmigosScreen() {
  const [st, setSt] = useState<AccessState | null>(null);
  const [people, setPeople] = useState<Person[] | null>(null);
  const [groups, setGroups] = useState<{ id: string; nome: string; membros: number; entrada: string }[]>([]);
  const [joined, setJoined] = useState<Record<string, string>>({});
  const [err, setErr] = useState<string | null>(null);
  const load = async () => {
    try {
      const phones = await contactPhones();
      setPeople(await api<Person[]>('/atletas/contactos', { method: 'POST', body: { telefones: phones } }));
    } catch (e) {
      setErr((e as Error).message);
      setPeople([]);
    }
  };
  useEffect(() => {
    accessStatus('contactos').then((s) => {
      setSt(s);
      if (s === 'granted') load();
    });
    api('/grupos/descobrir').then(setGroups).catch(() => {});
  }, []);
  const ask = async () => {
    if (st === 'denied') return openSettings();
    const s = await askAccess('contactos');
    setSt(s);
    if (s === 'granted') load();
  };
  const follow = async (p: Person) => {
    const on = !p.segues;
    try {
      await api(`/atletas/${p.id}/seguir`, { method: on ? 'POST' : 'DELETE' });
      setPeople((l) => l?.map((x) => (x.id === p.id ? { ...x, segues: on } : x)) ?? null);
      haptic('select');
    } catch (e) { setErr((e as Error).message); }
  };
  const join = async (id: string) => {
    try {
      const r = await api<{ estado: string }>(`/grupos/${id}/entrar`, { method: 'POST' });
      setJoined((j) => ({ ...j, [id]: r.estado === 'activo' ? 'Dentro' : 'Pedido' }));
      haptic('success');
    } catch (e) {
      setErr((e as Error).message);
    }
  };
  return (
    <AccountScreen back eyebrow="Amigos" title="Corre com alguém" step={3} footer={<Btn label="Continuar" onPress={() => router.push('/pagamentos?conta=1')} />}>
      <Up style={{ gap: 8 }}>
        <Lab>Já cá estão · dos teus contactos</Lab>
        {st === 'granted' ? (
          people === null ? (
            <P>A procurar nos teus contactos…</P>
          ) : people.length ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {people.map((p, i) => (
                <Animated.View key={p.id} entering={FadeInDown.delay(i * 50).duration(320)} style={{ ...cell(3), backgroundColor: C.sand, borderRadius:16, paddingVertical: 10, paddingHorizontal: 4, alignItems: 'center', gap: 6 }}>
                  <Face uri={p.foto} name={p.nome} color={p.cor} size={44} />
                  <Text style={{ fontFamily: 'Outfit_500Medium', fontSize: 12, color: C.ink }} numberOfLines={1}>
                    {first(p.nome)}
                  </Text>
                  <Press onPress={() => follow(p)} style={{ minHeight: 44, borderRadius:22, paddingHorizontal: 8, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: C.ink, backgroundColor: p.segues ? 'transparent' : C.ink }}>
                    <Text style={[T.mini, { fontSize: 9, color: p.segues ? C.ink : C.paper }]}>{p.segues ? 'A seguir' : 'Seguir'}</Text>
                  </Press>
                </Animated.View>
              ))}
            </View>
          ) : (
            <P>Ainda nenhum dos teus contactos usa o MUNTU. Convida-os depois em Comunidade · Convidar.</P>
          )
        ) : st === 'indisponivel' ? (
          <Card>
            <P>Neste aparelho não dá para ler os contactos. Procura amigos pelo nome em Comunidade · Atletas.</P>
          </Card>
        ) : (
          <Card>
            <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
              <Icon name="contacts" size={26} />
              <View style={{ flex: 1 }}>
                <Txt style={T.bodyStrong}>Encontrar amigos nos contactos</Txt>
                <Text style={[T.small, { color: C.muted }]}>Só comparamos os números. Nada fica guardado.</Text>
              </View>
            </View>
            <View style={{ alignSelf: 'flex-start' }}>
              <Mini label={st === 'denied' ? 'Abrir definições' : 'Permitir contactos'} filled onPress={ask} />
            </View>
          </Card>
        )}
      </Up>
      <Up delay={100} style={{ gap: 4 }}>
        <Lab>Grupos perto de ti</Lab>
        {groups.slice(0, 4).map((g, i) => (
          <View key={g.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8, borderTopWidth: 1, borderColor: C.line }}>
            <View style={{ width: 40, height: 40, borderRadius:20, backgroundColor: i % 2 ? '#2f6f8f' : C.accent, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="community" size={18} color={C.paper} />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Txt style={T.bodyStrong} numberOfLines={1}>
                {g.nome}
              </Txt>
              <Text style={[T.small, { color: C.muted }]}>{`${g.membros} membros${g.entrada === 'aprovacao' ? ' · com aprovação' : ''}`}</Text>
            </View>
            {joined[g.id] ? <St t={joined[g.id]!} tone="g" /> : <Mini label="Entrar" filled onPress={() => join(g.id)} />}
          </View>
        ))}
        <Press href="/grupo-novo?conta=1" style={({ hovered }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 13, paddingHorizontal: 15, marginTop: 8, borderRadius:20, borderWidth: 1, borderStyle: 'dashed', borderColor: C.ink, backgroundColor: hovered ? C.sand : 'transparent' })}>
          <View style={{ width: 44, height: 44, borderRadius:22, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="plus" size={22} color={C.paper} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Txt style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 15 }}>Criar o meu grupo</Txt>
            <Text style={{ fontFamily: 'Outfit_400Regular', fontSize: 12, color: C.grey }}>Fazes isto no fim, em Tudo pronto</Text>
          </View>
        </Press>
      </Up>
      <Problem error={err} />
    </AccountScreen>
  );
}

/* ═════════════ A9 · Como se joga ═════════════ */
const GAMES: { icon: IconName; t: string; s: string; hi?: boolean }[] = [
  { icon: 'chase', t: 'Perseguição', s: 'Quem é mais rápido persegue; quem foge parte com vantagem justa.', hi: true },
  { icon: 'territory', t: 'Território', s: 'Corre à volta de uma zona e a área fica tua, com a tua cor.' },
  { icon: 'flag', t: 'Despique', s: 'Corrida contra amigos, no mesmo sítio ou cada um na sua cidade.' },
  { icon: 'ghost', t: 'Sombra', s: 'Corre contra o teu melhor tempo no mesmo percurso.' },
  { icon: 'relay', t: 'Estafeta', s: 'A equipa soma quilómetros até à meta, cada um na sua vez.' },
];
export function JogosScreen() {
  return (
    <AccountScreen back eyebrow="Conhece o MUNTU" title="Como se joga" step={4} footer={<Btn label="Tudo pronto" onPress={() => router.push('/conta/pronto')} />}>
      {GAMES.map((g, i) => (
        <Up key={g.t} delay={i * 60}>
          <View style={{ flexDirection: 'row', gap: 12, paddingVertical: 8, borderTopWidth: i ? 1 : 0, borderColor: C.line }}>
            <View style={{ width: 40, height: 40, borderRadius:20, backgroundColor: g.hi ? C.accent : C.ink, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name={g.icon} size={20} color={g.hi ? C.ink : C.paper} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 15, letterSpacing: 1.8, textTransform: 'uppercase', color: C.ink }}>{g.t}</Text>
              <Text style={[T.small, { color: C.muted, lineHeight: 17 }]}>{g.s}</Text>
            </View>
          </View>
        </Up>
      ))}
    </AccountScreen>
  );
}

/* ═════════════ A14 · Tudo pronto ═════════════ */
export function ProntoScreen() {
  const ins = useSafeAreaInsets();
  const [me, setMe] = useState<any>(null);
  const [follows, setFollows] = useState(0);
  const [loc, setLoc] = useState<AccessState>('undetermined');
  useEffect(() => {
    api('/eu')
      .then((m) => {
        setMe(m);
        // Boas-vindas faladas, uma única vez: "Olá, Ana. Bem-vinda ao MUNTU."
        if (!useTreino.getState().welcomed) {
          useTreino.getState().setWelcomed(true);
          say({ chave: 'boas-vindas' }, { ttl: 20_000 });
        }
        const tel = useSession.getState().telefone;
        if (tel) useSession.getState().set({ ultimo: { telefone: tel, nome: m.nome, foto: m.foto ?? null } });
      })
      .catch(() => {});
    api<any[]>('/atletas?q=').then((l) => setFollows(l.filter((p) => p.segues).length)).catch(() => {});
    accessStatus('localizacao').then(setLoc);
    useTreino.getState().setPermsSeen(true);
    haptic('select');
  }, []);
  const hello = me?.sexo === 'f' ? 'Bem-vinda' : me?.sexo === 'm' ? 'Bem-vindo' : 'Olá';
  const items: [string, boolean][] = [
    [me?.utilizador ? `Conta @${me.utilizador}` : 'Conta', !!me],
    ['Foto e cor no mapa', !!me?.foto],
    ['Localização e acessos', loc === 'granted'],
    [follows ? `${follows} ${follows === 1 ? 'amigo' : 'amigos'} a seguir` : 'Amigos: procura em Comunidade', follows > 0],
  ];
  return (
    <View style={{ flex: 1, backgroundColor: C.paper, paddingTop: ins.top }}>
      <StatusBar style="dark" />
      {/* Bloco laranja ao centro; o rodapé fica no papel, como no desenho. */}
      <ScrollView style={{flex:1,backgroundColor:C.paper}} contentContainerStyle={{flexGrow:1,padding:24,gap:16,justifyContent:"center",backgroundColor:C.accent,overflow:"hidden",borderRadius:28,margin:GUTTER}}>
        <Confetti />
        <Animated.View entering={FadeIn.delay(100).duration(500)} style={{ width: 110, height: 110, borderRadius: 55, borderWidth: 3, borderColor: C.ink, padding: 4, margin: -7 }}>
          {me?.foto ? (
            <Face uri={me.foto} name={me.nome} size={96} />
          ) : (
            <View style={{ width: 96, height: 96, borderRadius: 48, backgroundColor: 'rgba(29,28,26,0.12)', alignItems: 'center', justifyContent: 'center' }}>
              <View style={{ position: 'absolute', left: 5, top: 5, right: 5, bottom: 5, borderRadius: 43, borderWidth: 1, borderStyle: 'dashed', borderColor: 'rgba(29,28,26,0.35)' }} />
              <Text style={{ fontFamily: 'Outfit_500Medium', fontSize: 26, color: C.ink }}>{me ? ini(me.nome) : ''}</Text>
            </View>
          )}
        </Animated.View>
        <Animated.Text entering={FadeInDown.delay(220).duration(520)} style={{ fontFamily: 'Outfit_400Regular', fontSize: 34, lineHeight: 36, letterSpacing: 4.76, textTransform: 'uppercase', color: C.ink }}>
          {me ? `${hello}, ${first(me.nome)}` : 'Bem-vindo ao MUNTU Run'}
        </Animated.Text>
        <View>
          {items.map(([t, ok], i) => (
            <Animated.View key={t} entering={FadeInDown.delay(380 + i * 90).duration(380)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 9, borderTopWidth: 1, borderColor: 'rgba(29,28,26,0.2)' }}>
              <View style={{ width: 22, height: 22, backgroundColor: ok ? C.ink : 'transparent', borderWidth: ok ? 0 : 1.5, borderColor: C.ink, alignItems: 'center', justifyContent: 'center' }}>
                {ok ? <Icon name="check" size={16} color={C.accent} stroke={2} /> : null}
              </View>
              <Text style={{ fontFamily: 'Outfit_400Regular', fontSize: 14, color: C.ink }}>{t}</Text>
            </Animated.View>
          ))}
        </View>
        <Press href="/grupo-novo?conta=1" style={{ alignSelf: 'flex-start', height: 30, paddingHorizontal: 11, marginTop: 6, justifyContent: 'center', borderWidth: 1, borderColor: C.ink }}>
          <Text style={[T.mini, { color: C.ink }]}>Criar o meu grupo</Text>
        </Press>
      </ScrollView>
      <View style={{ marginHorizontal:GUTTER,marginTop:6,marginBottom:ins.bottom+10,padding:10,borderRadius:27,borderWidth:1,backgroundColor:'#fff',borderColor:C.lineStrong }}>
        <Two ratio={[1, 1.5]}>
          <Btn2 label="Ir para o Início" onPress={() => router.replace('/inicio')} />
          <Btn label="Primeira corrida" onPress={() => (router.replace('/inicio'), setTimeout(() => router.push('/nova-corrida'), 60))} />
        </Two>
      </View>
    </View>
  );
}
/** Quadradinhos que caem devagar no A14 (pouco, para não cansar). */
function Confetti() {
  // .cft: 14 quadrados de 9 px, um a cada 7,3 % da largura, a cair em 2,6 s sem parar.
  const bits = useRef(Array.from({ length: 14 }, (_, i) => ({ x: i * 7.3, d: 2600, s: 9, c: [C.ink, C.paper, '#2f6f8f', '#4d8a5a'][i % 4]!, delay: i * 190 }))).current;
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }}>
      {bits.map((b, i) => (
        <Bit key={i} {...b} />
      ))}
    </View>
  );
}
function Bit({ x, d, s, c, delay }: { x: number; d: number; s: number; c: string; delay: number }) {
  const v = useSharedValue(0);
  useEffect(() => {
    v.value = withDelay(delay, withRepeat(withTiming(1, { duration: d, easing: Easing.linear, reduceMotion: RM }), -1, false));
  }, [v, d, delay]);
  const a = useAnimatedStyle(() => ({ transform: [{ translateY: v.value * 760 }, { rotate: `${v.value * 540}deg` }] }));
  return <Animated.View style={[{ position: 'absolute', left: `${x}%`, top: -12, width: s, height: s, backgroundColor: c }, a]} />;
}

/* Rotas antigas do registo (continuam a existir no telemóvel): levam ao passo novo. */
export function InteressesScreen() {
  useEffect(() => {
    router.replace('/conta/perfil');
  }, []);
  return <View style={{ flex: 1, backgroundColor: C.paper }} />;
}
export const PerfilDesportivoScreen = QuemEsScreen;
