import {PaymentIslandLayer,usePaymentLayer,type IslandPayment,islandMorphSpring} from '../payment-island';
import {IDLE_ISLAND_SURFACE,islandWidth,islandHeight} from '../lib/island-layout';
import React, { useEffect, useRef, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { interpolate, useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, withTiming, type SharedValue } from 'react-native-reanimated';
import { router, useFocusEffect } from 'expo-router';
import { Icon, Mark, type IconName } from '../brand';
import { C, T, type } from '../theme';
import { api, useSession } from '../lib/api';
import { haptic } from '../motion';
import type { HomeNotice } from '../lib/home-command';
import {useInteractionStatus,feedbackTone} from '../lib/interaction-status';
import {usePaymentOverlay} from '../lib/payment-overlay';
import {DemoPortrait} from '../demo-portrait';
import {DEMO_WORLD} from '../lib/demo-config';
import type {MapGroup} from '../lib/home-group';
import {GroupAvatars,initials,type GroupVisual} from './group-visual';

export type Notice = HomeNotice & {
  categoria?: string; link?: string | null; entrega?: string;
  quem?: { atletaId: string; nome: string; cor?: string; foto?: string | null; segues?: boolean } | null;
};
const spring = { stiffness: 280, damping: 29, mass: .85, overshootClamping: true };
/** Cores semânticas: o grafite só indica repouso. O fundo e o acento
 * contam a natureza do aviso; o texto continua legível e nomeia a categoria. */
type Tone = { label: string; bg: string; line: string; accent: string; muted: string };
const tones = {
  idle: { label:'AVISOS', bg:IDLE_ISLAND_SURFACE, line:C.dkLine, accent:C.accent, muted:'#e7e4dc' },
  action: { label:'CONVITE', bg:'#743808', line:'#a45a25', accent:'#ffd2a7', muted:'#f5d9c5' },
  alert: { label:'ALERTA', bg:'#752b23', line:'#a64e42', accent:'#ffd5cd', muted:'#f4c8c2' },
  social: { label:'COMUNIDADE', bg:'#254c62', line:'#43768e', accent:'#d4f1ff', muted:'#c5e1ed' },
  success: { label:'CONQUISTA', bg:'#24523b', line:'#3d7958', accent:'#d1f3de', muted:'#c1e4d0' },
  finance: { label:'PAGAMENTO', bg:'#605018', line:'#94803b', accent:'#ffedac', muted:'#eee0ba' },
  general: { label:'NOVO AVISO', bg:'#494135', line:'#776754', accent:'#ffdfa9', muted:'#e5dac7' },
} satisfies Record<string,Tone>;
export function toneFor(n?: Notice, error = false): Tone {
  if (!n) return error ? {...tones.finance,label:'LIGAÇÃO'} : tones.idle;
  const k=n.tipo;
  if (k==='territorio_perdido' || ['alerta','contestacao','seguranca','erro'].includes(k)) return {...tones.alert,label:k==='territorio_perdido'?'TERRITÓRIO':'ALERTA'};
  if (['recorde','premio','territorio_conquistado','estafeta_cumprida','meta_cumprida','convite_aceite'].includes(k)) return tones.success;
  if (['chase','desafio','convite','sala','corrida','estafeta','corrida_mapa'].includes(k)) return {...tones.action,label:['convite','corrida_mapa'].includes(k)?'CONVITE':'DESAFIO'};
  if (['dinheiro','cobranca','pagamento'].includes(k) || n.categoria==='dinheiro') return tones.finance;
  if (['grupo','pedido_grupo','seguidor','aplauso','comentario','incentivo','mensagem'].includes(k) || n.categoria==='grupo') return tones.social;
  if (k.startsWith('territorio')) return {...tones.action,label:'TERRITÓRIO'};
  return tones.general;
}
function glyph(n: Notice): IconName {
  if (['convite', 'chase', 'sala','corrida_mapa'].includes(n.tipo)) return 'flag';
  if (n.tipo.startsWith('territorio')) return 'territory';
  if (['dinheiro', 'cobranca', 'premio'].includes(n.tipo)) return 'wallet';
  if (['seguidor', 'grupo','pedido_grupo'].includes(n.tipo)) return 'community';
  if (['aplauso','comentario','incentivo'].includes(n.tipo)) return 'message';
  return 'bell';
}
export function actionLabel(n: Notice) {
  if (n.tipo === 'chase' || n.link?.startsWith('/desafio/convite')) return 'Responder ao desafio';
  if (n.tipo === 'convite' || n.tipo === 'corrida_mapa') return 'Ver convite';
  if (n.tipo.startsWith('territorio')) return 'Ver território';
  if (n.tipo === 'seguidor') return 'Ver perfil';
  if (n.categoria === 'dinheiro') return 'Ver detalhes';
  return 'Abrir aviso';
}
export function destination(n: Notice) {
  return n.link && /^\/[a-z][a-z0-9/-]*(?:\?[^#]*)?$/i.test(n.link) && !n.link.includes('//') ? n.link : null;
}
export function NoticeAvatar({ n, person:personProp, size = 36 }: { n?: Notice; person?:{nome:string;cor?:string;foto?:string|null}; size?: number }) {
  const [failed, setFailed] = useState(false);
  const person = personProp??n?.quem;
  useEffect(() => setFailed(false), [person?.foto]);
  const ini = person ? initials(person.nome) : '';
  return <View style={[s.avatar, { width:size, height:size, borderRadius:size / 2, backgroundColor: person?.cor || (n ? C.dk3 : C.accent) }]}>
    {person ? <Text style={[type(12,600),{color:C.paper}]}>{ini}</Text> : n ? <Icon name={glyph(n)} color={C.paper} size={19} /> : <Mark size={20} color={C.ink} />}
    {person&&!person.foto?<DemoPortrait name={person.nome} size={size}/>:null}
    {person?.foto && !failed ? <Image testID="notice-actor-photo" source={{uri:person.foto}} onError={() => setFailed(true)} style={[StyleSheet.absoluteFill,{width:size,height:size,borderRadius:size/2}]} resizeMode="cover" accessibilityIgnoresInvertColors /> : null}
  </View>;
}
export function relativeTime(value: string) {
  const time = Date.parse(value);
  if (!Number.isFinite(time)) return '';
  const minutes = Math.max(0, Math.floor((Date.now() - time) / 60000));
  return minutes < 1 ? 'Agora' : minutes < 60 ? minutes+' min' : minutes < 1440 ? Math.floor(minutes/60)+' h' : Math.floor(minutes/1440)+' d';
}
export type IslandContext={eyebrow:string;label:string;detail?:string;avatar?:{nome:string;cor?:string;foto?:string|null};persistent?:boolean;bg?:string;line?:string;icon?:IconName;actions:{label:string;icon:IconName;onPress:()=>void;disabled?:boolean}[]};
export function NoticeIsland({ notices, unreadCount, loading, error, width, frameHeight, running, onReload, onRead, group, onOpenGroup, reservedHeight,onShareGroup,groupError,groupBusy,visual,context,onExpandedChange,collapseSignal,onOpenInvite,inFlow=false,payment,flowReserve }: {
  notices: Notice[] | null; unreadCount: number; loading: boolean; error: boolean; width: number; frameHeight: number; running: boolean; onReload: () => void; onRead: (id?: string) => void; group?:MapGroup|null; onOpenGroup?:(id:string)=>void; reservedHeight?:number; onShareGroup?:(share:boolean)=>void; groupError?:string;groupBusy?:boolean;visual?:GroupVisual|null;context?:IslandContext;onExpandedChange?:(open:boolean)=>void;collapseSignal?:number;onOpenInvite?:(id:string)=>void;inFlow?:boolean;payment?:IslandPayment|null;flowReserve?:SharedValue<number>;
}) {
  const paymentOverlay=usePaymentOverlay(x=>x.active),paymentLayer=usePaymentLayer(payment);
  const feedback=useInteractionStatus(x=>x.current),ft=feedback?feedbackTone[feedback.phase]:null;
  if(feedback&&ft)context={eyebrow:DEMO_WORLD?'SIMULAÇÃO · '+ft.label:ft.label,label:feedback.title,detail:feedback.detail,bg:ft.bg,line:ft.line,icon:ft.icon,actions:context?.actions??[]};
  const [expanded,setExpanded] = useState(false);
  const [selected,setSelected] = useState<string|null>(null);
  const [busy,setBusy] = useState(false);
  const [failure,setFailure] = useState('');
  const [contentHeight,setContentHeight] = useState<number|null>(null);
  const [measured,setMeasured] = useState<{key:string;width:number}|null>(null);
  const lock = useRef(false);
  const reduce = useReducedMotion();
  const userId = useSession(x => x.userId);
  const list = notices ?? [];
  // New arrivals appear briefly; the unread count remains but the notice
  // never occupies the island indefinitely or replays when changing tabs.
  const [previewId,setPreviewId]=useState<string|null>(null);
  const seen=useRef(new Set<string>());
  const initialized=useRef(false);
  useEffect(()=>{seen.current.clear();initialized.current=false;setPreviewId(null);},[userId]);
  useEffect(()=>{
    if(!notices)return;
    const next=notices.find(n=>!n.lido&&!seen.current.has(n.id));
    notices.forEach(n=>seen.current.add(n.id));
    if(!initialized.current){initialized.current=true;return;}
    if(next)setPreviewId(next.id);
  },[notices,userId]);
  useEffect(()=>{if(!previewId)return;const timer=setTimeout(()=>setPreviewId(null),5400);return()=>clearTimeout(timer);},[previewId]);
  const latest = list.find(n=>!n.lido&&n.id===previewId);
  const unread = list.filter(n=>!n.lido);
  const detail = unread.find(n=>n.id===selected);
  const joined=group?.estado==="aceite";
  const live=group?.membros.filter(p=>p.ligado)??[];
  const connected=!!joined&&live.some(p=>p.eu)&&live.some(p=>!p.eu);
  const showGroup=!feedback&&!!visual&&(visual.demo||(latest?.tipo!=="territorio_perdido"&&latest?.tipo!=="alerta"));
  const green=visual?.stage==="aceite"||visual?.stage==="ligado";
  const groupTone=green?tones.success:tones.action;
  const showContext=!!context&&!showGroup&&(!latest||!!feedback||!!context.persistent);
  const contextTone:Tone={...tones.idle,bg:context?.bg??IDLE_ISLAND_SURFACE,line:context?.line??C.dkLine,accent:ft?.accent??tones.idle.accent,muted:ft?.accent??tones.idle.muted};
  const max = islandWidth(width,408,true);
  const tone = showGroup&&(!expanded||!detail)?groupTone:showContext&&(!expanded||!detail)?contextTone:toneFor(expanded ? detail : latest, error && !latest);
  const previewTone = toneFor(latest, error && !latest);
  const restingText = error ? 'Sem ligação' : loading && !notices ? 'A atualizar' : 'Avisos';
  const showCompactCount=unreadCount>0&&!(showContext&&context?.avatar);
  const countWidth = unreadCount > 99 ? 32 : unreadCount > 9 ? 25 : 20;
  // Exact rendered text widths are measured off-screen with the same font.
  // The estimate only seeds the first frame before layout measurement arrives.
  const chrome = 2 + 16 + 36 + 30 + 14 + (unreadCount>0 ? countWidth+5 : 0);
  const measureKey = latest ? [latest.id,latest.titulo,latest.texto,previewTone.label,max,unreadCount].join('|') : '';
  const estimated = latest ? Math.max(previewTone.label.length*5.4, latest.titulo.length*6.5, (latest.texto?.length??0)*5.5) : 0;
  const copyWidth = measured?.key===measureKey ? measured.width : estimated;
  const compact = showContext ? Math.min(max,Math.max(142,94+(showCompactCount?countWidth+9:0)+Math.max((context?.label.length??0)*6.4,(context?.eyebrow.length??0)*5.2))) : showGroup ? Math.min(max,Math.max(186,134+Math.min(2,visual?.people.length??0)*26+(visual?.label.length??0)*5.1+(unreadCount>0?countWidth:0))) : latest
    ? Math.min(max,Math.max(154,Math.ceil(chrome+copyWidth)))
    : Math.min(max,(restingText==='Avisos'?124:158)+(unreadCount>0?countWidth+5:0));
  const baseHeight = showGroup||showContext?54:latest ? (latest.texto ? 62 : 54) : 44;
  // Leave the complete lower recorder accessible, even on compact screens.
  const runHeight = Math.min(352,Math.max(296,width*.78+42));
  const maxHeight = Math.max(baseHeight,islandHeight(frameHeight,400,reservedHeight?reservedHeight+58:running?runHeight+48:200,.53));
  const targetHeight = expanded ? Math.min(maxHeight, Math.max(146, contentHeight === null ? (detail ? 264 : 304) : contentHeight + 79)) : baseHeight;
  const w = useSharedValue(compact), h = useSharedValue(baseHeight), p = useSharedValue(0), pulse = useSharedValue(1);
  const islandW=payment?payment.width:expanded?max:compact,islandH=payment?payment.height:targetHeight,islandBg=payment?.bg??tone.bg,islandLine=payment?.line??tone.line;
  const bg = useSharedValue(tone.bg), outline = useSharedValue(tone.line);
  const identity=(showGroup?visual?.stage+":"+visual?.people.map(p=>p.id).join(","):showContext?context?.label:latest?.id)??"";
  const last = useRef(identity);
  useEffect(() => {
    w.value = reduce ? islandW : withSpring(islandW,islandMorphSpring);
    h.value = reduce ? islandH : withSpring(islandH,islandMorphSpring);
    p.value = reduce ? Number(expanded) : withSpring(Number(expanded),islandMorphSpring);
  },[expanded,islandW,islandH,reduce,w,h,p]);
  useEffect(()=>{
    bg.value=reduce?islandBg:withTiming(islandBg,{duration:240});
    outline.value=reduce?islandLine:withTiming(islandLine,{duration:240});
  },[islandBg,islandLine,reduce,bg,outline]);
  useEffect(()=>{
    if(identity!==last.current){last.current=identity;if(!reduce){pulse.value=.55;pulse.value=withSpring(1,spring);}}
  },[identity,reduce,pulse]);
  useEffect(()=>{setExpanded(false);setSelected(null);setFailure('');},[running,userId]);
  useFocusEffect(React.useCallback(()=>()=>{setExpanded(false);setSelected(null);},[]));
  const paymentProgress=paymentLayer.progress;
  const surface = useAnimatedStyle(()=>({width:w.value,height:h.value,borderRadius:interpolate(Math.max(p.value,paymentProgress.value),[0,1],[h.value/2,26]),backgroundColor:bg.value,borderColor:outline.value}));
  // On content screens the island reserves a real, animated layout slot.
  // Map overlays retain the original free-floating positioning.
  // Keep the in-flow reservation independent of payment height. A parent
  // can anchor this same physical island above the conversation.
  useEffect(()=>{if(flowReserve)flowReserve.value=reduce?Math.max(62,targetHeight):withSpring(Math.max(62,targetHeight),islandMorphSpring);},[flowReserve,targetHeight,reduce]);
  const flowSlot=useAnimatedStyle(()=>({height:Math.max(62,h.value)}));
  const mini = useAnimatedStyle(()=>({opacity:interpolate(p.value,[0,.42,1],[1,0,0])*(1-paymentProgress.value),transform:[{translateY:-8*p.value}]}));
  const full = useAnimatedStyle(()=>({opacity:interpolate(p.value,[0,.4,1],[0,0,1])*(1-paymentProgress.value),transform:[{translateY:9*(1-p.value)}]}));
  const appear = useAnimatedStyle(()=>({opacity:pulse.value}));
  const close=()=>{haptic('tap');setExpanded(false);onExpandedChange?.(false);setFailure('');};
  useEffect(()=>{if(collapseSignal!==undefined){setExpanded(false);onExpandedChange?.(false);}},[collapseSignal]);
  const open=()=>{haptic('select');setContentHeight(null);setSelected(null);setPreviewId(null);setFailure('');setExpanded(true);onExpandedChange?.(true);};
  const mark = async (id?: string) => {
    if (lock.current) return false;
    lock.current=true;setBusy(true);setFailure('');
    try{
      await api(id ? '/avisos/'+encodeURIComponent(id)+'/lido' : '/avisos/lidos',{method:'POST'});
      if(useSession.getState().userId===userId){onRead(id);setSelected(null);if(!id||id===previewId)setPreviewId(null);}
      return true;
    }catch(e){setFailure(e instanceof Error?e.message:'Não foi possível atualizar.');return false;}
    finally{lock.current=false;setBusy(false);}
  };
  const go = async (n: Notice) => {
    if(running || busy) return;
    const link = destination(n);if(!link)return;
    if(!n.lido && !await mark(n.id))return;
    const quick=link.match(/^\/inicio\?grupo=([0-9a-f-]{36})$/i);
    const invite=link.match(/^\/desafio\/convites?\?id=([0-9a-f-]{36})$/i);
    close();if(invite&&onOpenInvite){onOpenInvite(invite[1]!);return;}if(quick&&onOpenGroup){onOpenGroup(quick[1]!);return;}router.push(link as never);
  };
  const island=<Animated.View testID="home-notice-island" pointerEvents={paymentOverlay?'none':'auto'} accessibilityElementsHidden={paymentOverlay} importantForAccessibility={paymentOverlay?'no-hide-descendants':'auto'} style={[s.surface,surface,paymentOverlay&&{opacity:0}]}>
    {latest ? <View key={measureKey} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[s.measure,{width:Math.max(30,max-chrome)}]}>
      <View style={{alignSelf:'flex-start'}} onLayout={e=>{const size=Math.ceil(e.nativeEvent.layout.width);setMeasured(old=>old?.key===measureKey&&old.width===size?old:{key:measureKey,width:size});}}>
        <Text style={s.label} numberOfLines={1}>{previewTone.label}</Text>
        <Text style={s.title} numberOfLines={1}>{latest.titulo}</Text>
        {!!latest.texto&&<Text style={s.sub} numberOfLines={1}>{latest.texto}</Text>}
      </View>
    </View>:null}
    <Animated.View pointerEvents={expanded||payment?'none':'auto'} aria-hidden={expanded||!!payment} accessibilityElementsHidden={expanded||!!payment} importantForAccessibility={expanded||payment?'no-hide-descendants':'auto'} style={[StyleSheet.absoluteFill,mini]}>
      <Pressable testID="home-notice-expand" accessibilityRole="button" accessibilityLabel={showContext?(feedback?feedback.title+' · '+(ft?.label??''):context?.avatar?context.label+' · opções da conversa':'Expandir opções e notificações'):showGroup?"MUNTU RUN, "+visual?.label+". Expandir notificações":latest ? 'Expandir notificações: '+latest.titulo : 'Expandir notificações'} accessibilityHint="Abre a central de notificações" accessibilityState={{expanded:false}} onPress={open} style={[s.compact,{height:baseHeight}]}>
        {showGroup&&visual?<GroupAvatars people={visual.people} green={green}/>:showContext&&context?.avatar?<NoticeAvatar person={context.avatar} size={34}/>:showContext?<View style={[s.avatar,{width:34,height:34,borderRadius:17,backgroundColor:ft?.accent??C.accent}]}>{feedback&&ft?<Icon name={ft.icon} size={20} color={C.ink}/>:<Mark size={23} color={C.ink}/>}</View>:<NoticeAvatar n={latest} size={latest?36:26}/>}
        <Animated.View style={[s.flex,appear]}>
          {showContext?<><Text style={[s.label,{color:contextTone.muted}]} numberOfLines={1}>{context?.eyebrow}</Text><Text style={s.title} numberOfLines={1}>{context?.label}</Text></>:showGroup?<><Text style={[s.label,{color:groupTone.muted}]} numberOfLines={1}>{visual?.demo?"MUNTU · PRÉVIA":"MUNTU · GRUPO"}</Text><Text style={s.title} numberOfLines={1}>{visual?.label}</Text></>:latest?<><Text style={[s.label,{color:previewTone.muted}]} numberOfLines={1}>{previewTone.label}</Text>
          <Text style={s.title} numberOfLines={1}>{latest.titulo}</Text>
          {!!latest.texto&&<Text style={[s.sub,{color:previewTone.muted}]} numberOfLines={1}>{latest.texto}</Text>}</>:<Text style={s.title} numberOfLines={1}>{restingText}</Text>}
        </Animated.View>
        {showCompactCount ? <View style={[s.counter,{minWidth:countWidth,backgroundColor:(showGroup?groupTone:previewTone).accent}]}><Text style={s.count}>{unreadCount>99?'99+':unreadCount}</Text></View>:null}
        <View testID="notice-expand-chevron" style={[s.expandIcon,{backgroundColor:latest?'#ffffff25':C.dk3}]}><Icon name="down" color={C.paper} size={18}/></View>
      </Pressable>
    </Animated.View>
    <Animated.View pointerEvents={expanded&&!payment?'auto':'none'} aria-hidden={!expanded||!!payment} accessibilityElementsHidden={!expanded||!!payment} importantForAccessibility={expanded&&!payment?'auto':'no-hide-descendants'} style={[StyleSheet.absoluteFill,full,{padding:12}]}>
      <View style={s.head}>
        <Pressable accessibilityRole="button" accessibilityLabel="Todos os avisos" onPress={()=>{setSelected(null);setFailure('');}} style={s.headLeft}>
          {detail?<Icon name="list" color={C.paper} size={18}/>:<Mark size={21} color={C.accent}/>}
          <View style={s.flex}><Text style={[s.label,{color:tone.muted}]}>{detail?'TODOS OS AVISOS':'CENTRAL DE AVISOS'}</Text><Text style={s.title}>{unreadCount?unreadCount+' por ler':'Notificações'}</Text></View>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Recolher notificações" onPress={close} style={[s.close,{backgroundColor:detail?'#ffffff25':C.dk2}]}><Icon name="close" color={C.paper} size={18}/></Pressable>
      </View>
      <ScrollView style={{flex:1}} onContentSizeChange={(_,size)=>{if(expanded)setContentHeight(old=>old!==null&&Math.abs(old-size)<4?old:Math.ceil(size));}} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {error ? <Pressable accessibilityRole="button" onPress={onReload} style={s.error}><Text style={s.sub}>Não foi possível atualizar · tentar de novo</Text></Pressable>:null}
        {detail ? <View key={detail.id} style={[s.detail,{backgroundColor:'#00000026'}]}>
          <View style={s.row}><NoticeAvatar n={detail} size={44}/><View style={s.flex}><Text style={[s.label,{color:tone.muted}]}>{detail.quem?.nome ?? 'MUNTU RUN'} · {relativeTime(detail.quando)}</Text><Text style={s.detailTitle}>{detail.titulo}</Text></View></View>
          {!!detail.texto && <Text style={s.body}>{detail.texto}</Text>}
          {running && destination(detail) ? <Text style={s.sub}>Termina a corrida para abrir este aviso.</Text>:null}
          <View style={s.actions}>
            {!running && destination(detail) ? <Pressable accessibilityRole="button" disabled={busy} onPress={()=>void go(detail)} style={[s.primary,{backgroundColor:tone.accent},busy&&s.dim]}><Text style={s.primaryText}>{actionLabel(detail)}</Text><Icon name="chevron" color={C.ink} size={15}/></Pressable>:null}
            {!detail.lido ? <Pressable accessibilityRole="button" disabled={busy} onPress={()=>void mark(detail.id)} style={[s.secondary,{borderColor:tone.line},busy&&s.dim]}><Text style={s.secondaryText}>{busy?'A marcar…':'Marcar como lido'}</Text></Pressable>:<Text style={s.sub}>Lido</Text>}
          </View>
        </View>:<>
          {visual&&!joined?<View style={[s.detail,{marginBottom:8,backgroundColor:"#00000022"}]}><Text style={s.title}>{visual.label}</Text><Text style={s.sub}>{visual.demo?"Prévia de design. Nenhum convite foi enviado.":"Gerencia os convites na ilha inferior."}</Text></View>:null}
          {joined&&group?<View style={[s.detail,{marginBottom:8,backgroundColor:"#173c29"}]}><View style={s.row}><Icon name="community" color={C.okDk} size={23}/><View style={s.flex}><Text style={s.title}>{connected?live.length+" ligados":"Corrida em grupo"}</Text><Text style={s.sub}>{group.partilha?"A tua localização está partilhada":"A tua localização está privada"}</Text></View></View><Pressable accessibilityRole="button" disabled={groupBusy} style={[s.secondary,groupBusy&&s.dim]} onPress={()=>onShareGroup?.(!group.partilha)}><Text style={s.secondaryText}>{group.partilha?"Desligar partilha de GPS":"Autorizar partilha de GPS"}</Text></Pressable>{!running&&onOpenGroup?<Pressable accessibilityRole="button" style={s.secondary} onPress={()=>{close();onOpenGroup(group.id);}}><Text style={s.secondaryText}>Ver grupo no mapa</Text></Pressable>:null}</View>:null}
          {groupError?<Text style={[s.sub,{color:C.warnDk,paddingVertical:5}]}>{groupError}</Text>:null}
          {!unread.length ? <View style={s.empty}><Icon name="bell" size={25} color={C.dkMuted}/><Text style={s.title}>{loading?'A sincronizar…':'Sem avisos novos'}</Text><Text style={s.sub}>Desafios, convites e novidades aparecem aqui.</Text></View>:unread.map(n=><Pressable testID={'notice-row-'+n.id} key={n.id} accessibilityRole="button" accessibilityLabel={n.titulo} onPress={()=>{haptic('tap');setSelected(n.id);setFailure('');}} style={[s.listRow,{borderColor:n.lido?C.dkLine:toneFor(n).line,backgroundColor:n.lido?C.dk2:toneFor(n).bg}]}>
            <NoticeAvatar n={n} size={40}/><View style={s.flex}><View style={{flexDirection:'row',alignItems:'center',gap:6}}><Text style={[s.label,{color:n.lido?C.dkMuted:toneFor(n).accent,flex:1}]}>{toneFor(n).label}</Text><Text style={s.sub}>{relativeTime(n.quando)}</Text></View><Text style={s.title} numberOfLines={2}>{n.titulo}</Text>{!!n.texto&&<Text style={s.sub} numberOfLines={2}>{n.texto}</Text>}</View>
            {!n.lido?<View style={[s.dot,{backgroundColor:toneFor(n).accent}]}/>:null}<Icon name="chevron" size={14} color={C.dkMuted}/>
          </Pressable>)}
          {list.some(n=>!n.lido)?<Pressable accessibilityRole="button" disabled={busy} onPress={()=>void mark()} style={s.secondary}><Text style={s.secondaryText}>Marcar todos como lidos</Text></Pressable>:null}
          {context?<View style={[s.detail,{marginBottom:8,backgroundColor:'#ffffff11'}]}><View style={s.row}>{context.avatar?<NoticeAvatar person={context.avatar} size={38}/>:<Icon name={context.icon??'compete'} color={C.accent} size={23}/>}<View style={s.flex}><Text style={s.title}>{context.label}</Text>{context.detail?<Text style={s.sub}>{context.detail}</Text>:null}</View></View><View style={{gap:6}}>{context.actions.map(a=><Pressable key={a.label} accessibilityRole="button" disabled={a.disabled} onPress={()=>{close();a.onPress();}} style={[s.history,{backgroundColor:C.dk2,borderRadius:18,minHeight:52,padding:9},a.disabled&&s.dim]}><View style={{width:34,height:34,borderRadius:17,backgroundColor:C.dk3,alignItems:'center',justifyContent:'center'}}><Icon name={a.icon} color={C.accent} size={19}/></View><Text style={[s.secondaryText,{flex:1,marginLeft:8}]}>{a.label}</Text><Icon name="chevron" color={C.dkMuted} size={16}/></Pressable>)}</View></View>:null}
          {!running?<Pressable accessibilityRole="button" onPress={()=>{close();router.push('/notificacoes');}} style={s.history}><Text style={s.secondaryText}>Histórico completo</Text><Icon name="chevron" color={C.dkMuted} size={16}/></Pressable>:null}
        </>}
        {!!failure && <Text accessibilityRole="alert" style={{...T.small,color:C.badDk,paddingTop:8}}>{failure}</Text>}
      </ScrollView>
    </Animated.View>
    <PaymentIslandLayer layer={paymentLayer}/>
  </Animated.View>;
  return inFlow?<Animated.View testID="notice-island-flow-slot" style={[{width:'100%',flexShrink:0,alignSelf:'stretch',justifyContent:'center'},flowSlot]}>{island}</Animated.View>:island;
}
const s=StyleSheet.create({
 surface:{backgroundColor:IDLE_ISLAND_SURFACE,alignSelf:'center',overflow:'hidden',borderWidth:0,shadowColor:C.ink,shadowOpacity:.14,shadowRadius:10,shadowOffset:{width:0,height:4},elevation:7},
 compact:{paddingHorizontal:8,flexDirection:'row',alignItems:'center',gap:5},
 measure:{position:'absolute',top:0,left:0,opacity:0},
 expandIcon:{width:30,height:30,borderRadius:15,alignItems:'center',justifyContent:'center',flexShrink:0},
 avatar:{alignItems:'center',justifyContent:'center',overflow:'hidden',flexShrink:0},
 flex:{flex:1,minWidth:0},label:{...type(9,600,.1,true),color:C.dkMuted},title:{...type(13,500),color:C.paper},sub:{...type(11),color:C.dkMuted},
 counter:{minWidth:20,height:22,borderRadius:12,backgroundColor:C.accent,alignItems:'center',justifyContent:'center',paddingHorizontal:4},count:{...type(11,600),color:C.ink},
 head:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8,paddingBottom:8},headLeft:{flex:1,flexDirection:'row',alignItems:'center',gap:9,minHeight:44},
 close:{width:44,height:44,borderRadius:22,alignItems:'center',justifyContent:'center',backgroundColor:C.dk2},
 row:{flexDirection:'row',alignItems:'center',gap:10},detail:{backgroundColor:C.dk2,borderRadius:17,padding:12,gap:9},detailTitle:{...type(16,500),color:C.paper},body:{...T.p,color:C.paper},actions:{flexDirection:'row',flexWrap:'wrap',gap:8},
 primary:{backgroundColor:C.accent,minHeight:44,borderRadius:22,paddingHorizontal:13,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:5,flexGrow:1},primaryText:{...type(12,600),color:C.ink},secondary:{minHeight:44,borderRadius:22,borderWidth:1,borderColor:C.dkLine,paddingHorizontal:12,alignItems:'center',justifyContent:'center',flexGrow:1},secondaryText:{...type(12,500),color:C.paper},
 listRow:{flexDirection:'row',alignItems:'center',gap:10,minHeight:74,padding:10,borderWidth:1,borderColor:C.dkLine,borderRadius:17,marginBottom:8},dot:{width:7,height:7,borderRadius:4,backgroundColor:C.accent},
 empty:{alignItems:'center',padding:15,gap:7},error:{paddingVertical:9},history:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',minHeight:44,paddingHorizontal:10},dim:{opacity:.55}
});
