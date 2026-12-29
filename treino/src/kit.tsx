import React, { useEffect, useMemo, useRef, useState } from 'react';
import qrcode from 'qrcode-generator';
import { KeyboardAvoidingView, Platform, ScrollView, Share, Text, TextInput, View } from 'react-native';
import Animated, { Easing, useAnimatedProps, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import { router } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import { C, T } from './theme';
import { DUR, haptic, RM, timing } from './motion';
import { sound } from './sound';
import { Icon, IconName, Logo } from './brand';
import { Bar, Btn, Btn2, Card, Face, Lab, P, Press, Screen, St, Two, Txt, Up, useInk,useCompetitionDesign } from './ui';
import { useFit } from './responsive';
import { RealMap as RealMapK } from './realmap';
import Svg, { Circle as SvgCircle, Line as SvgLine } from 'react-native-svg';
import type { SharedValue } from 'react-native-reanimated';
import { useApi as useApiK,useAction as useActionK } from './lib/query';
import {ShareArtwork,type ArtworkReady} from './share-artwork';
import {putShareDraft} from './lib/share-draft';
import type {ArtworkStat} from './lib/share-artwork';
import type {LL} from './lib/geo';
import {DEMO_WORLD} from './lib/demo-config';
import {pickMedia} from './lib/access';

/* ═════════════ Peças partilhadas pelas telas novas (salas, grupo, jogos) ═════════════ */

/** 6 000 Kz (espaço fino nos milhares, como no desenho). */
export const kz = (n: number) => `${Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} Kz`;
export const ini = (name: string) =>
  name
    .replace(/\(tu\)/, '')
    .trim()
    .split(/\s+/)
    .map((w) => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

/** Barra de passos com etiquetas próprias (Detalhes · Percurso · Convites…). */
export function StepsBar({ steps, at }: { steps: string[]; at: number }) {
  return (
    <View style={{ flexDirection: 'row', gap: 4, marginBottom: 2 }} accessibilityLabel={`Passo ${at + 1} de ${steps.length} · ${steps[at]}`}>
      {steps.map((t, i) => (
        <View key={t} style={{ flex: 1, gap: 5 }}>
          <StepLine on={i < at ? 1 : i === at ? 2 : 0} />
          <Text style={[T.lab, { fontSize: 8, letterSpacing: 0.96, color: i === at ? C.accent : i < at ? C.ink : '#8a867d' }]} numberOfLines={1}>
            {t}
          </Text>
        </View>
      ))}
    </View>
  );
}
function StepLine({ on }: { on: 0 | 1 | 2 }) {
  const w = useSharedValue(0);
  useEffect(() => {
    w.value = withTiming(on ? 1 : 0, { duration: 520, easing: Easing.bezier(0.2, 0.7, 0.2, 1), reduceMotion: RM });
  }, [on, w]);
  const p = useSharedValue(1);
  useEffect(() => {
    p.value = on === 2 ? withRepeat(withSequence(withTiming(0.45, { duration: 800, reduceMotion: RM }), withTiming(1, { duration: 800, reduceMotion: RM })), -1, false) : 1;
  }, [on, p]);
  const a = useAnimatedStyle(() => ({ width: `${w.value * 100}%`, opacity: p.value }));
  return (
    <View style={{ height: 4, backgroundColor: C.line }}>
      <Animated.View style={[{ height: 4, backgroundColor: on === 2 ? C.accent : C.ink }, a]} />
    </View>
  );
}

/** Quadrado de escolha (✓ laranja no grafite). */
export function Check({ on, onPress }: { on: boolean; onPress?: () => void }) {
  return (
    <Press feedback="select" onPress={onPress} accessibilityRole="checkbox" accessibilityState={{ checked: on }} hitSlop={8} style={{ width: 22, height: 22, borderWidth: 1.5, borderColor: C.ink, backgroundColor: on ? C.ink : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
      {on ? <Icon name="check" size={14} color={C.accent} stroke={2} /> : null}
    </Press>
  );
}

/** Opção grande (Aberto / Com aprovação, Multicaixa / Referência…). */
export function Choice({ t, s, on, onPress, icon, style }: { t: string; s?: string; on: boolean; onPress: () => void; icon?: IconName; style?: object }) {
  const { fg, line, sub, dk } = useInk(),modern=useCompetitionDesign();
  return (
    <Press
      feedback="select"
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected: on }}
      // .opts: contorno de 1 px areia escura; escolhido com 2 px grafite e fundo branco.
      style={({ hovered }) => [{ flex: 1, padding: on ? 10 : 11, gap: 3, borderWidth: on ? 2 : 1, borderColor: on ? (dk ? C.accent : fg) : hovered ? fg : dk ? line : C.lineStrong, backgroundColor: on ? (dk ? C.dk2 : '#fff') : 'transparent', flexDirection: icon ? 'row' : 'column', alignItems: icon ? 'center' : 'stretch' },modern&&{borderRadius:16,minHeight:52,padding:12,gap:6},style]}
    >
      {icon ? <Icon name={icon} size={20} color={dk ? C.paper : C.ink} /> : null}
      <View style={{ flex: icon ? 1 : undefined, gap: 3, marginLeft: icon ? 10 : 0 }}>
        <Txt style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 14 }}>{t}</Txt>
        {s ? <Text style={{ fontFamily: 'Outfit_400Regular', fontSize: 12, lineHeight: 16.2, color: dk ? sub : C.grey }}>{s}</Text> : null}
      </View>
    </Press>
  );
}
export function Choices({ options, value, onChange, row }: { options: { t: string; s?: string; icon?: IconName }[]; value: number; onChange: (i: number) => void; row?: boolean }) {
  return (
    <View style={{ flexDirection: row ? 'row' : 'column', gap: 6 }}>
      {options.map((o, i) => (
        <Choice key={o.t} {...o} on={value === i} onPress={() => onChange(i)} />
      ))}
    </View>
  );
}

/** Bolsa do vencedor (cartão grafite com barra laranja). */
export function Pot({ label = 'Bolsa para o vencedor', value, of, paid, total }: { label?: string; value: number; of?: number; paid: number; total: number }) {
  return (
    <View style={{ backgroundColor: C.ink, padding: 14, gap: 8 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <View style={{ gap: 2 }}>
          <Text style={[T.lab, { color: C.accent }]}>{label}</Text>
          <Text style={{ fontFamily: 'Outfit_300Light', fontSize: 28, color: C.paper, fontVariant: ['tabular-nums'] }}>{kz(value)}</Text>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          {of ? <Text style={[T.small, { color: C.dkMuted }]}>{`de ${kz(of)}`}</Text> : null}
          <Text style={[T.small, { color: C.dkMuted }]}>{`${paid} de ${total} pagaram`}</Text>
        </View>
      </View>
      <View style={{ height: 5, backgroundColor: C.dk3 }}>
        <View style={{ height: 5, width: `${total ? Math.min(100, (paid / total) * 100) : 0}%`, backgroundColor: C.accent }} />
      </View>
    </View>
  );
}

/** Linha de atleta com cara, nome, estado e acção. */
export function Person({ name, sub, color, photo, me, status, tone, right, first, onPress }: { name: string; sub?: string; color?: string; photo?: string | null; me?: boolean; status?: string; tone?: 'g' | 'a' | 'r' | 'm' | 'o'; right?: React.ReactNode; first?: boolean; onPress?: () => void }) {
  const { line, sub: subC,dk } = useInk(),modern=useCompetitionDesign();
  const body = (
    <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center', paddingVertical:modern?10:8,borderTopWidth:first?0:1,borderColor:line,...(modern?{borderWidth:1,borderRadius:15,marginBottom:7,paddingHorizontal:10,backgroundColor:dk?C.dk2:C.sand}:{}) }}>
      {photo ? <Face uri={photo} name={name} size={34} /> : <View style={{ width:34,height:34,borderRadius:modern?17:0,backgroundColor:me?C.accent : color ?? C.sand, alignItems: 'center', justifyContent: 'center' }}><Text style={[T.mini, { letterSpacing: 0.4, fontSize: 11, color: me ? C.ink : color ? C.paper : C.ink }]}>{ini(name)}</Text></View>}
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Txt style={T.bodyStrong} numberOfLines={1}>
          {name}
        </Txt>
        {sub ? (
          <Text style={[T.small, { color: subC }]} numberOfLines={2}>
            {sub}
          </Text>
        ) : null}
      </View>
      {status ? <St t={status} tone={tone} /> : null}
      {right}
    </View>
  );
  return onPress ? <Press onPress={onPress} scaleTo={0.99} feedback={false}>{body}</Press> : body;
}

/** Atleta numa corrida ao vivo: posição, nome, barra até à meta e valor. */
export function LiveLine({ pos, name, color, pct, value, sub, me, first, pace }: { pos: number; name: string; color?: string; pct: number; value: string; sub?: string; me?: boolean; first?: boolean; pace?: string }) {
  const { line, sub: subC, track } = useInk();
  const col = me ? C.accent : color ?? C.faint;
  const x = useSharedValue(0);
  useEffect(() => {
    x.value = withTiming(Math.max(0, Math.min(100, pct)), timing(DUR.fill));
  }, [pct, x]);
  const a = useAnimatedStyle(() => ({ width: `${x.value}%` }));
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 9, borderTopWidth: first ? 0 : 1, borderColor: line }}>
      <Txt style={{ fontFamily: 'Outfit_300Light', fontSize: 22, width: 18 }}>{String(pos)}</Txt>
      <View style={{ flex: 1, gap: 6 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Txt style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 12 }} numberOfLines={1}>
            {name}
          </Txt>
          {pace ? <Text style={{ fontFamily: 'Outfit_400Regular', fontSize: 11, color: subC }}>{pace}</Text> : null}
        </View>
        <View style={{ height: 4, backgroundColor: track }}>
          <Animated.View style={[{ height: 4, backgroundColor: col }, a]} />
          <Animated.View style={[{ position: 'absolute', top: -4, width: 12, height: 12, borderRadius: 6, backgroundColor: col, marginLeft: -6 }, useAnimatedStyle(() => ({ left: `${x.value}%` }))]} />
        </View>
      </View>
      <View style={{ alignItems: 'flex-end', minWidth: 56 }}>
        <Txt style={T.value}>{value}</Txt>
        {sub ? <Text style={[T.tab, { color: subC }]}>{sub}</Text> : null}
      </View>
    </View>
  );
}

/** Ícone num quadrado de areia, para listas de opções (como no desenho). */
export function IconBox({ name, tone = 'sand', size = 34 }: { name: IconName; tone?: 'sand' | 'ink' | 'orange'; size?: number }) {
  const { dk } = useInk();
  const bg = tone === 'ink' ? C.ink : tone === 'orange' ? C.accent : dk ? C.dk3 : C.sand;
  return (
    <View style={{ width: size, height: size, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}>
      <Icon name={name} size={size * 0.52} color={tone === 'ink' ? C.accent : dk && tone === 'sand' ? C.paper : C.ink} />
    </View>
  );
}

/** Mosaico de acções (Grupo · WhatsApp · Link · QR). */
export function ActionTiles({ items, dark }: { items: { icon: IconName; t: string; onPress?: () => void; href?: string; tone?: 'sand' | 'ink' | 'orange' | 'red'; badge?: string }[]; dark?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', gap: 6 }}>
      {items.map((it) => {
        const bg = it.tone === 'red' ? C.bad : it.tone === 'orange' ? C.accent : it.tone === 'ink' ? C.ink : dark ? C.dk2 : C.sand;
        const fg = it.tone === 'red' || it.tone === 'ink' || dark ? C.paper : C.ink;
        return (
          <Press key={it.t} href={it.href} onPress={it.onPress} style={({ hovered }) => ({ flex: 1, paddingVertical: 12, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center', gap: 7, backgroundColor: hovered ? C.ink : bg })}>
            {({ hovered }) => (
              <>
            <Icon name={it.icon} size={22} color={hovered ? C.paper : fg} />
            <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 10, letterSpacing: 1.2, textTransform: 'uppercase', color: hovered ? C.paper : fg }} numberOfLines={1}>
              {it.t}
            </Text>
            {it.badge ? (
              <View style={{ position: 'absolute', top: 6, right: 8, backgroundColor: C.ink, paddingHorizontal: 5, paddingVertical: 1 }}>
                <Text style={{ fontFamily: 'Outfit_400Regular', fontSize: 9, color: C.paper }}>{it.badge}</Text>
              </View>
            ) : null}
              </>
            )}
          </Press>
        );
      })}
    </View>
  );
}

/** Partilhar um texto com o sistema (WhatsApp, SMS…) ou copiar. */
export const shareText = (message: string) => Share.share({ message }).catch(() => {});
export async function copy(text: string) {
  await Clipboard.setStringAsync(text).catch(() => {});
  haptic('success');
}
export function ShareTiles({ text, link }: { text: string; link?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <ActionTiles
      items={[
        { icon: 'whatsapp', t: 'WhatsApp', onPress: () => shareText(text) },
        { icon: 'instagram', t: 'Story', onPress: () => shareText(text) },
        { icon: 'tiktok', t: 'TikTok', onPress: () => shareText(text) },
        { icon: 'link', t: copied ? 'Copiado' : 'Copiar', onPress: async () => (await copy(link ?? text), setCopied(true)) },
      ]}
    />
  );
}

/** Cartão para partilhar (story, post): logótipo, etiqueta e a frase grande. */
export function Poster({ kicker, title, sub, foot, tone = 'ink', children }: { kicker: string; title: string; sub?: string; foot?: string; tone?: 'ink' | 'orange'; children?: React.ReactNode }) {
  const bg = tone === 'orange' ? C.accent : C.ink;
  const fg = tone === 'orange' ? C.ink : C.paper;
  return (
    <View style={{ backgroundColor: bg }}>
      {children ? <View>{children}</View> : <View style={{ height: 170, backgroundColor: tone === 'orange' ? C.earth : C.dk2 }} />}
      <View style={{ paddingHorizontal: 24, paddingVertical: 14, gap: 6 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <Logo color={fg} size={14} />
          <Text style={[T.lab, { color: tone === 'orange' ? C.ink : C.accent, flexShrink: 1, textAlign: 'right' }]} numberOfLines={1}>{kicker}</Text>
        </View>
        <Text style={{ fontFamily: 'Outfit_400Regular', fontSize: 19, letterSpacing: 1.52, textTransform: 'uppercase', color: fg, lineHeight: 22 }}>{title}</Text>
        {sub || foot ? (
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
            <Text style={{ fontFamily: 'Outfit_400Regular', fontSize: 11, color: tone === 'orange' ? C.ink : C.dkMuted, flexShrink: 1 }}>{sub}</Text>
            {foot ? <Text style={{ fontFamily: 'Outfit_400Regular', fontSize: 11, color: tone === 'orange' ? C.ink : C.dkMuted }}>{foot}</Text> : null}
          </View>
        ) : null}
      </View>
    </View>
  );
}

/** Ecrã de partilha (CR5, TT7, RC8, SH7, DV19, FG21, TE11, GV28, CG9). */
export function ShareScreen({eyebrow='Partilhar',kicker,title,sub,foot,link,children,publishHref,activityId,route,stats,start,end,allowPublish=false}:{
 eyebrow?:string;kicker:string;title:string;sub?:string;foot?:string;link?:string;children?:React.ReactNode;publishHref?:string;activityId?:string;route?:LL[];stats?:ArtworkStat[];start?:string;end?:string;allowPublish?:boolean;
}){
 const [fmt,setFmt]=useState(1),[photo,setPhoto]=useState<string|null>(null),[art,setArt]=useState<ArtworkReady|null>(null),[notice,setNotice]=useState<string|null>(null);
 const canPublish=(allowPublish||!!publishHref||!!activityId)&&title!=='…'&&title.trim().length>0;
 const caption=title+(sub?' · '+sub:'');
 const pick=useActionK(async(source:'gallery'|'camera'='gallery')=>{const p=await pickMedia('foto',source);if(p){setArt(null);setPhoto(p.dados)}});
 const publish=()=>{if(!art||fmt===2)return;try{const key=putShareDraft({...art,caption,activityId});router.push(('/publicar?tipo=foto&shareDraft='+key+(activityId?'&actividadeId='+encodeURIComponent(activityId)+'&publico=1':''))as never)}catch(e){setNotice((e as Error).message)}};
 const text=caption+' no MUNTU RUN'+(link?' '+link:'');
 return <Screen back eyebrow={eyebrow} title="Partilhar" footer={<View style={{gap:8}}>
  {canPublish?<Btn label={fmt===2?'Escolhe um formato de imagem':art?'Publicar esta imagem':'A preparar imagem…'} disabled={!art||fmt===2} onPress={publish}/>:null}
  {notice?<P>{notice}</P>:null}
  <Two ratio={[1,1.5]}><Btn2 label="Voltar" onPress={()=>router.canGoBack()?router.back():router.replace('/inicio')}/><Btn label="Partilhar link" onPress={()=>shareText(text)}/></Two>
 </View>}>
  <SegSimple options={['Story','Post','Link']} value={fmt} onChange={i=>{setArt(null);setFmt(i)}}/>
  {fmt===2?<Card><Lab>Link</Lab><Txt style={T.bodyStrong}>{link??'MUNTU RUN'}</Txt></Card>:canPublish?<ShareArtwork input={{title,kicker,sub,route,stats,start,end,photo,story:fmt===0,demo:DEMO_WORLD,hideEnds:true}} onReady={setArt}/>:<Poster kicker={kicker} title={title} sub={sub} foot={foot}>{children}</Poster>}
  {canPublish&&fmt!==2?<View style={{gap:8}}><P>Esta é a imagem que aparecerá na comunidade, sem cortes nem uma segunda sobreposição. As pontas do percurso são ocultadas.</P>{photo?<Two><Btn2 label="Mudar foto" onPress={()=>pick.run('gallery')}/><Btn2 label="Retirar foto" onPress={()=>{setArt(null);setPhoto(null)}}/></Two>:<Two><Btn2 label="Tirar fotografia" onPress={()=>pick.run('camera')}/><Btn2 label="Da galeria" onPress={()=>pick.run('gallery')}/></Two>}{pick.error?<P>{pick.error}</P>:null}</View>:null}
  {link?<ShareTiles text={text} link={link}/>:null}
 </Screen>;
}

/** Seg sem dependências de largura (para cartões estreitos). */
export function SegSimple({ options, value, onChange }: { options: string[]; value: number; onChange: (i: number) => void }) {
  const { dk } = useInk();
  return (
    <View style={{ flexDirection: 'row', gap: 4, padding: 4, backgroundColor: dk ? C.dk2 : C.sand }}>
      {options.map((o, i) => (
        <Press key={o} feedback="select" scaleTo={1} onPress={() => onChange(i)} accessibilityRole="tab" accessibilityState={{ selected: i === value }} style={{ flex: 1, height: 32, alignItems: 'center', justifyContent: 'center', backgroundColor: i === value ? (dk ? C.accent : C.paper) : 'transparent' }}>
          <Text style={[T.chip, { letterSpacing: 1.2, lineHeight: 12, textAlign: 'center', color: dk && i === value ? C.ink : dk ? C.paper : C.ink }]} numberOfLines={2}>
            {o}
          </Text>
        </Press>
      ))}
    </View>
  );
}

/** Contagem 3·2·1 em ecrã grafite (CR3, CG2b). Chama onGo no fim. */
export function Countdown({ label, onGo, onCancel, from = 3 }: { label: string; onGo: () => void; onCancel?: () => void; from?: number }) {
  const [n, setN] = useState(from);
  const s = useSharedValue(1);
  useEffect(() => {
    s.value = withSequence(withTiming(1.25, { duration: 0 }), withTiming(1, { duration: 600, easing: Easing.bezier(0.2, 0.7, 0.2, 1), reduceMotion: RM }));
    if (n === 0) {
      haptic('success');
      sound('go');
      onGo();
      return;
    }
    haptic('tap');
    sound('tick');
    const id = setTimeout(() => setN(n - 1), 1000);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [n]);
  const a = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
  const { k } = useFit();
  return (
    <Screen dark bare scroll={false} footer={onCancel ? <Btn2 label="Cancelar" onPress={onCancel} /> : undefined}>
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 24 }}>
        <Lab>{label}</Lab>
        <Animated.Text style={[{ fontFamily: 'Outfit_300Light', fontSize: 220 * k, lineHeight: 230 * k, color: C.paper }, a]}>{n ? String(n) : 'JÁ'}</Animated.Text>
      </View>
    </Screen>
  );
}

/** Página de confirmação (✓ num círculo laranja que cresce). */
export function Done({ kicker, title, text, children, footer, dark }: { kicker?: string; title: string; text?: string; children?: React.ReactNode; footer: React.ReactNode; dark?: boolean }) {
  const s = useSharedValue(0.4);
  useEffect(() => {
    s.value = withTiming(1, { duration: 520, easing: Easing.bezier(0.2, 0.7, 0.2, 1.4), reduceMotion: RM });
    haptic('success');
    sound('sucesso');
  }, [s]);
  const a = useAnimatedStyle(() => ({ transform: [{ scale: s.value }], opacity: Math.min(1, s.value * 1.5) }));
  return (
    <Screen dark={dark} bare scroll footer={footer}>
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14, paddingVertical: 40 }}>
        <Animated.View style={[{ width: 96, height: 96, borderRadius: 48, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center' }, a]}>
          <Icon name="check" size={46} color={C.ink} stroke={2.4} />
        </Animated.View>
        {kicker ? <Lab color={C.accent}>{kicker}</Lab> : null}
        <Txt style={[T.title, { textAlign: 'center' }]}>{title}</Txt>
        {text ? <P style={{ textAlign: 'center' }}>{text}</P> : null}
        {children}
      </View>
    </Screen>
  );
}

/** Ponto a pulsar (ao vivo, a falar, a escrever). */
export function Pulse({ color = C.accent, size = 10 }: { color?: string; size?: number }) {
  const o = useSharedValue(1);
  useEffect(() => {
    o.value = withRepeat(withSequence(withTiming(0.3, { duration: 600 }), withTiming(1, { duration: 600 })), -1, false);
  }, [o]);
  const a = useAnimatedStyle(() => ({ opacity: o.value }));
  return <Animated.View style={[{ width: size, height: size, borderRadius: size / 2, backgroundColor: color }, a]} />;
}

/** Botão de manter premido (alerta, terminar): o anel enche em `ms`. */
export function HoldButton({ label, sub, ms = 3000, color = C.bad, size = 180, onDone }: { label: string; sub?: string; ms?: number; color?: string; size?: number; onDone: () => void }) {
  const p = useSharedValue(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const a = useAnimatedStyle(() => ({ transform: [{ scale: 1 + p.value * 0.12 }], opacity: 0.25 + p.value * 0.5 }));
  const start = () => {
    haptic('tap');
    p.value = withTiming(1, { duration: ms, easing: Easing.linear });
    timer.current = setTimeout(() => {
      haptic('success');
      onDone();
    }, ms);
  };
  const stop = () => {
    if (timer.current) clearTimeout(timer.current);
    p.value = withTiming(0, timing(200));
  };
  return (
    <View style={{ width: size + 60, height: size + 60, alignItems: 'center', justifyContent: 'center' }}>
      <Animated.View style={[{ position: 'absolute', width: size + 50, height: size + 50, borderRadius: (size + 50) / 2, borderWidth: 2, borderColor: color }, a]} />
      <Press onPressIn={start} onPressOut={stop} feedback={false} scaleTo={0.96} style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color, alignItems: 'center', justifyContent: 'center', gap: 6 }}>
        <Icon name="warn" size={40} color={C.paper} />
        <Text style={[T.btn, { color: C.paper, textAlign: 'center' }]}>{label}</Text>
        {sub ? <Text style={[T.tab, { color: C.paper }]}>{sub}</Text> : null}
      </Press>
    </View>
  );
}

/* ───────────── chat ───────────── */

export type Msg = { id: string; nome: string; texto: string; tipo: string; eu: boolean; em: string | null; dados?: Record<string, any>; cor?: string };

/** Balão de mensagem: os meus a grafite à direita, os outros em areia. */
export function Bubble({ m, onAction }: { m: Msg; onAction?: (m: Msg, a: string) => void }) {
  if (m.tipo === 'alerta')
    return (
      <View style={{ backgroundColor: C.badBg, padding: 12, gap: 4, borderLeftWidth: 3, borderColor: C.bad }}>
        <Text style={[T.lab, { color: C.bad }]}>{`Alerta · ${m.eu ? 'tu' : m.nome}`}</Text>
        <Text style={[T.p, { color: C.bad, fontFamily: 'Outfit_500Medium' }]}>{m.texto}</Text>
        {m.dados?.local ? <Text style={[T.small, { color: C.bad }]}>{String(m.dados.local)}</Text> : null}
      </View>
    );
  if (m.tipo === 'cobranca' || m.tipo === 'proposta' || m.tipo === 'treino')
    return (
      <View style={{ borderWidth: 1, borderColor: C.ink }}>
        <View style={{ backgroundColor: C.ink, paddingHorizontal: 10, paddingVertical: 6, flexDirection: 'row', gap: 6, alignItems: 'center' }}>
          <Icon name={m.tipo === 'treino' ? 'calendar' : m.tipo === 'proposta' ? 'book' : 'gift'} size={14} color={C.paper} />
          <Text style={[T.lab, { color: C.paper }]}>{m.tipo === 'cobranca' ? 'Cobrança' : m.tipo === 'proposta' ? 'Proposta' : 'Treino'}</Text>
        </View>
        <View style={{ padding: 10, gap: 6 }}>
          <Txt style={T.bodyStrong}>{m.texto}</Txt>
          {m.dados?.detalhe ? <P>{String(m.dados.detalhe)}</P> : null}
          {onAction && m.dados?.accoes ? (
            <View style={{ flexDirection: 'row', gap: 6 }}>
              {(m.dados.accoes as string[]).map((a, i) => (
                <Press key={a} onPress={() => onAction(m, a)} style={{ height: 30, paddingHorizontal: 10, justifyContent: 'center', backgroundColor: i === 0 ? C.ink : 'transparent', borderWidth: 1, borderColor: C.ink }}>
                  <Text style={[T.mini, { color: i === 0 ? C.paper : C.ink }]}>{a}</Text>
                </Press>
              ))}
            </View>
          ) : null}
        </View>
      </View>
    );
  return (
    <View style={{ alignSelf: m.eu ? 'flex-end' : 'flex-start', maxWidth: '78%', backgroundColor: m.eu ? C.ink : C.sand, paddingHorizontal: 12, paddingVertical: 8, gap: 3 }}>
      <Text style={[T.tab, { color: m.eu ? C.dkMuted : C.muted }]}>{m.eu ? 'Tu' : m.nome}</Text>
      <Text style={[T.p, { color: m.eu ? C.paper : C.ink }]}>{m.texto}</Text>
    </View>
  );
}

/** Caixa de escrever com + (anexos), texto e enviar. */
export function Composer({ onSend, onPlus, placeholder = 'Mensagem', busy }: { onSend: (t: string) => Promise<unknown> | void; onPlus?: () => void; placeholder?: string; busy?: boolean }) {
  const [t, setT] = useState('');
  const send = async () => {
    const v = t.trim();
    if (!v) return;
    setT('');
    await onSend(v);
  };
  return (
    <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
      {onPlus ? (
        <Press onPress={onPlus} style={{ width: 50, height: 44, borderWidth: 1, borderColor: C.ink, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="plus" size={18} />
        </Press>
      ) : null}
      <TextInput
        value={t}
        onChangeText={setT}
        placeholder={placeholder}
        placeholderTextColor={C.faint}
        onSubmitEditing={send}
        returnKeyType="send"
        style={[Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null, { flex: 1, height: 44, backgroundColor: C.sand, paddingHorizontal: 12, fontFamily: 'Outfit_400Regular', fontSize: 15, color: C.ink }]}
      />
      <Press onPress={send} disabled={busy || !t.trim()} accessibilityLabel="Enviar" style={{ width: 54, height: 44, backgroundColor: C.accent, opacity: t.trim() ? 1 : 0.55, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name="send" size={18} />
      </Press>
    </View>
  );
}

/** Lista de mensagens que desce sozinha para a última. */
export function MessageList({ items, onAction, empty }: { items: Msg[]; onAction?: (m: Msg, a: string) => void; empty?: string }) {
  const ref = useRef<any>(null);
  useEffect(() => {
    const id = setTimeout(() => ref.current?.scrollToEnd({ animated: true }), 60);
    return () => clearTimeout(id);
  }, [items.length]);
  return (
    <ScrollView ref={ref} style={{ flex: 1 }} contentContainerStyle={{ padding: 16, gap: 8, flexGrow: 1, justifyContent: items.length ? 'flex-end' : 'center' }}>
      {items.length ? items.map((m) => <Bubble key={m.id} m={m} onAction={onAction} />) : <P style={{ textAlign: 'center' }}>{empty ?? 'Ainda sem mensagens. Escreve a primeira.'}</P>}
    </ScrollView>
  );
}
export const KAV = ({ children }: { children: React.ReactNode }) => (
  <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    {children}
  </KeyboardAvoidingView>
);

/** Número grande com etiqueta por baixo, para o modo escuro. */
export function BigStat({ n, l, color }: { n: string; l: string; color?: string }) {
  const { sub } = useInk();
  return (
    <View style={{ gap: 2 }}>
      <Txt style={{ fontFamily: 'Outfit_300Light', fontSize: 30, color, fontVariant: ['tabular-nums'] }}>{n}</Txt>
      <Text style={[T.tab, { color: sub }]}>{l}</Text>
    </View>
  );
}

/** Cabeçalho grafite com eyebrow e título (GR1, PF4…). */
export function InkHero({ eyebrow, title, sub, children, back }: { eyebrow: string; title: string; sub?: string; children?: React.ReactNode; back?: boolean }) {
  return (
    <View style={{ backgroundColor: C.ink, paddingHorizontal: 24, paddingTop: 12, paddingBottom: 18, gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        {back ? (
          <Press onPress={() => (router.canGoBack() ? router.back() : router.replace('/inicio'))} feedback={false} hitSlop={10} style={{ width: 26, height: 26, borderWidth: 1, borderColor: C.paper, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ color: C.paper, fontSize: 17, lineHeight: 19, marginTop: -2 }}>‹</Text>
          </Press>
        ) : null}
        <Text style={[T.lab, { color: C.accent, flex: 1 }]}>{eyebrow}</Text>
      </View>
      <Text style={{ fontFamily: 'Outfit_400Regular', fontSize: 28, lineHeight: 30, letterSpacing: 4, textTransform: 'uppercase', color: C.paper }}>{title}</Text>
      {sub ? <Text style={[T.p, { color: C.dkMuted }]}>{sub}</Text> : null}
      {children}
    </View>
  );
}

/** Rótulo e valor em grelha (resumos de configuração). */
export function Summary({ rows }: { rows: [string, string][] }) {
  const { line, sub,dk } = useInk(),modern=useCompetitionDesign();
  return (
    <View style={modern?{borderWidth:1,borderColor:line,borderRadius:18,paddingHorizontal:14,paddingVertical:6,backgroundColor:dk?C.dk2:C.sand}:undefined}>
      {rows.map(([k, v], i) => (
        <View key={k} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 8, borderTopWidth: i ? 1 : 0, borderColor: line }}>
          <Text style={[T.body, { color: sub }]}>{k}</Text>
          <Txt style={[T.body, { fontFamily: 'Outfit_500Medium', textAlign: 'right', flexShrink: 1 }]}>{v}</Txt>
        </View>
      ))}
    </View>
  );
}

/** Barra de progresso com rótulos nas pontas. */
export function Progress({ left, right, pct }: { left: string; right: string; pct: number }) {
  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Txt style={T.small}>{left}</Txt>
        <Txt style={T.small}>{right}</Txt>
      </View>
      <Bar pct={pct} />
    </View>
  );
}

/** Estado de sala para mostrar (aberta, a decorrer…). */
export const ROOM_STATE: Record<string, [string, 'g' | 'a' | 'r' | 'm' | 'o']> = {
  rascunho: ['Rascunho', 'm'],
  aberta: ['Inscrições abertas', 'o'],
  a_decorrer: ['Ao vivo', 'o'],
  pausada: ['Pausada', 'a'],
  terminada: ['Terminada', 'm'],
  cancelada: ['Cancelada', 'r'],
};
export const MEMBER_STATE: Record<string, [string, 'g' | 'a' | 'r' | 'm' | 'o']> = {
  convidado: ['Convidado', 'm'],
  inscrito: ['Por pagar', 'a'],
  pago: ['Pago', 'g'],
  pronto: ['Pronto', 'g'],
  recusado: ['Recusou', 'r'],
  saiu: ['Saiu', 'm'],
};

/* ───────────── escolher pessoas (convites) ───────────── */
/** Lista de atletas com caixa de procura e quadrados de escolha. Sem procura mostra quem segues. */
export function PeoplePicker({ value, onChange, max = 200 }: { value: string[]; onChange: (ids: string[]) => void; max?: number }) {
  const [q, setQ] = useState('');
  const list = useApiK<any[]>(`/atletas?q=${encodeURIComponent(q.trim())}`);
  const items = (list.data ?? []).filter((a) => q.trim() || a.segues || a.segueTe).slice(0, 30);
  const toggle = (id: string) => onChange(value.includes(id) ? value.filter((x) => x !== id) : value.length >= max ? value : [...value, id]);
  return (
    <View style={{ gap: 6 }}>
      <TextInput
        value={q}
        onChangeText={setQ}
        placeholder="Procurar pelo nome ou @utilizador"
        placeholderTextColor={C.faint}
        style={[Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null, { height: 44, backgroundColor: C.sand, paddingHorizontal: 12, fontFamily: 'Outfit_400Regular', fontSize: 15, color: C.ink }]}
      />
      {items.length ? (
        items.map((a, i) => <Person key={a.id} first={i === 0} name={a.nome} sub={a.utilizador ? `@${a.utilizador}` : a.segueTe ? 'Segue-te' : undefined} color={a.cor} photo={a.foto} onPress={() => toggle(a.id)} right={<Check on={value.includes(a.id)} onPress={() => toggle(a.id)} />} />)
      ) : (
        <P>{list.loading ? 'A procurar…' : q.trim() ? 'Ninguém com esse nome.' : 'Ainda não segues ninguém. Procura pelo nome.'}</P>
      )}
    </View>
  );
}

/** QR desenhado com vistas (igual no telemóvel e na web). */
export function QR({ text, size = 200 }: { text: string; size?: number }) {
  const m = useMemo(() => {
    const q = qrcode(0, 'M');
    q.addData(text);
    q.make();
    const n = q.getModuleCount();
    return { n, dark: (x: number, y: number) => q.isDark(y, x) };
  }, [text]);
  const cell = Math.floor(size / m.n);
  return (
    <View style={{ backgroundColor: '#fff', padding: 12 }}>
      {Array.from({ length: m.n }, (_, y) => (
        <View key={y} style={{ flexDirection: 'row' }}>
          {Array.from({ length: m.n }, (_, x) => (
            <View key={x} style={{ width: cell, height: cell, backgroundColor: m.dark(x, y) ? C.ink : '#fff' }} />
          ))}
        </View>
      ))}
    </View>
  );
}

/* ═════════════ Mosaicos do Competir (N3): medidas do desenho ═════════════ */

type Tone = 'sand' | 'ink' | 'orange';
const TONE: Record<Tone, { bg: string; hover: string; fg: string }> = {
  sand: { bg: C.sand, hover: C.sandHover, fg: C.ink },
  ink: { bg: C.ink, hover: C.dk2, fg: C.paper },
  orange: { bg: C.accent, hover: C.accentHover, fg: C.ink },
};

/** Grelha de 2 colunas com 6 px entre mosaicos. */
export function TileGrid({ children }: { children: React.ReactNode }) {
  const kids = React.Children.toArray(children);
  const rows: React.ReactNode[][] = [];
  kids.forEach((k, i) => (i % 2 ? rows[rows.length - 1]!.push(k) : rows.push([k])));
  return (
    <View style={{ gap: 6 }}>
      {rows.map((r, i) => (
        <View key={i} style={{ flexDirection: 'row', gap: 6 }}>
          {r.map((k, j) => (
            <View key={j} style={{ flex: 1 }}>
              {k}
            </View>
          ))}
          {r.length === 1 ? <View style={{ flex: 1 }} /> : null}
        </View>
      ))}
    </View>
  );
}

/** Mosaico de jogo: ícone à esquerda (26 px), título em maiúsculas e linha curta; etiqueta no canto. */
export function GameTile({ icon, t, s, href, onPress, tone = 'sand', badge, badgeTone = 'orange' }: { icon: IconName; t: string; s?: string; href?: string; onPress?: () => void; tone?: Tone; badge?: string; badgeTone?: 'orange' | 'red' }) {
  const k = TONE[tone];
  return (
    <Press href={href} onPress={onPress} scaleTo={0.97} style={({ hovered }) => ({ flex: 1, minHeight: 66, padding: 10, flexDirection: 'row', gap: 10, backgroundColor: hovered ? k.hover : k.bg })}>
      <Icon name={icon} size={24} color={C.ink} />
      {/* Na grelha do desenho as duas linhas esticam até aos 66 px: o título ocupa a metade de cima. */}
      <View style={{ flex: 1, gap: 3 }}>
        <Text style={{ minHeight: 21.5, paddingRight: badge ? 34 : 0, fontFamily: 'Outfit_600SemiBold', fontSize: 12, letterSpacing: 1.2, textTransform: 'uppercase', lineHeight: 14.4, color: k.fg }}>{t}</Text>
        {s ? <Text style={{ fontFamily: 'Outfit_400Regular', fontSize: 11, lineHeight: 14.3, color: k.fg, opacity: 0.85 }}>{s}</Text> : null}
      </View>
      {badge ? (
        <View style={{ position: 'absolute', right: 8, top: 8, paddingHorizontal: 5, paddingVertical: 2, backgroundColor: badgeTone === 'red' ? C.bad : C.accent }}>
          <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 9, letterSpacing: 1.08, textTransform: 'uppercase', color: badgeTone === 'red' ? C.paper : C.ink }}>{badge}</Text>
        </View>
      ) : null}
    </Press>
  );
}

/** Botão de modo (Presencial · À distância): ícone de 20 px, nome a 16 px e uma linha. */
export function ModeButton({ icon, t, s, href, onPress, tone = 'orange' }: { icon: IconName; t: string; s: string; href?: string; onPress?: () => void; tone?: Tone }) {
  const k = TONE[tone];
  return (
    <Press href={href} onPress={onPress} scaleTo={0.97} style={({ hovered }) => ({ flex: 1, paddingVertical: 10, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: hovered ? k.hover : k.bg })}>
      <Icon name={icon} size={20} color={k.fg} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 16, lineHeight: 17.6, color: k.fg }}>{t}</Text>
        <Text style={{ fontFamily: 'Outfit_400Regular', fontSize: 11, lineHeight: 14.3, color: k.fg }}>{s}</Text>
      </View>
    </Press>
  );
}

/** Rostos redondos sobrepostos (30 px, -8 px, anel da cor do cartão). */
export function Faces({ people, size = 30, ring = C.sand }: { people: { nome: string; cor?: string | null; foto?: string | null }[]; size?: number; ring?: string }) {
  return (
    <View style={{ flexDirection: 'row' }}>
      {people.map((p, i) => (
        <View key={i} style={{ marginLeft: i ? -8 : 0, borderRadius: size, borderWidth: i ? 2 : 0, borderColor: ring }}>
          {p.foto ? (
            <Face uri={p.foto} name={p.nome} size={size} />
          ) : (
            <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: p.cor ?? C.accent, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 9, color: C.paper }}>{ini(p.nome)}</Text>
            </View>
          )}
        </View>
      ))}
    </View>
  );
}

/* ═════════════ Topo das salas (CP10, OR4): mapa, ✕ e o contador da partida ═════════════ */
export function RoomMapHead({ route, center, label, value, onClose }: { route: { latitude: number; longitude: number }[]; center: { latitude: number; longitude: number }; label: string; value: string; onClose: () => void }) {
  return (
    <View>
      <RealMapK height={170} center={center} zoom={15} route={route.length ? route : undefined} start={route[0] ?? center} fit={route.length ? route : undefined} interactive={false} />
      <Press onPress={onClose} hitSlop={10} accessibilityLabel="Voltar" style={{ position: 'absolute', left: 16, top: 12, width: 26, height: 26, borderWidth: 1, borderColor: C.ink, backgroundColor: C.paper, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ color: C.ink, fontSize: 17, lineHeight: 19, marginTop: -2 }}>‹</Text>
      </Press>
      <View style={{ position: 'absolute', right: 16, top: 12, backgroundColor: C.ink, paddingVertical: 8, paddingHorizontal: 12, alignItems: 'flex-end' }}>
        <Text style={[T.lab, { color: C.dkMuted }]}>{label}</Text>
        <Text style={{ fontFamily: 'Outfit_300Light', fontSize: 24, color: C.paper, fontVariant: ['tabular-nums'] }}>{value}</Text>
      </View>
    </View>
  );
}

/** Cartão da sala de voz: a última coisa dita, quantos estão ligados, falar e silenciar. */
export function VoiceCard({ msg, connected, href }: { msg?: { nome: string; texto: string; cor?: string | null; foto?: string | null; eu?: boolean } | null; connected: number; href: string }) {
  const [muted, setMuted] = useState(false);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: C.sand, paddingVertical: 10, paddingHorizontal: 12 }}>
      {msg ? (
        <View style={{ borderRadius: 22, borderWidth: 3, borderColor: C.accent, padding: 2 }}>
          <Face uri={msg.foto} name={msg.nome} color={msg.cor ?? C.accent} size={30} />
        </View>
      ) : (
        <Icon name="mic" size={22} />
      )}
      <View style={{ flex: 1, gap: 2 }}>
        <Txt style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 12 }} numberOfLines={2}>{msg ? `${msg.eu ? 'Tu' : msg.nome.split(' ')[0]}: “${msg.texto}”` : 'Sala de voz'}</Txt>
        <Lab>{`Sala de voz · ${connected} ligados`}</Lab>
      </View>
      <Press href={href} accessibilityLabel="Falar" style={{ width: 36, height: 36, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name="mic" size={18} />
      </Press>
      <Press onPress={() => setMuted(!muted)} accessibilityLabel={muted ? 'Ligar som' : 'Silenciar'} style={{ width: 36, height: 36, borderWidth: 1, borderColor: C.ink, alignItems: 'center', justifyContent: 'center', backgroundColor: muted ? C.ink : 'transparent' }}>
        <Icon name={muted ? 'mute' : 'speaker'} size={16} color={muted ? C.paper : C.ink} />
      </Press>
    </View>
  );
}
