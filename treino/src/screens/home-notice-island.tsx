import React, { useEffect, useRef, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { interpolate, useAnimatedStyle, useReducedMotion, useSharedValue, withSpring } from 'react-native-reanimated';
import { router, useFocusEffect } from 'expo-router';
import { Icon, Mark, type IconName } from '../brand';
import { C, T, type } from '../theme';
import { api, useSession } from '../lib/api';
import { haptic } from '../motion';
import type { HomeNotice } from '../lib/home-command';

export type Notice = HomeNotice & {
  categoria?: string; link?: string | null; entrega?: string;
  quem?: { atletaId: string; nome: string; cor?: string; foto?: string | null; segues?: boolean } | null;
};
const spring = { stiffness: 280, damping: 29, mass: .85, overshootClamping: true };
function glyph(n: Notice): IconName {
  if (['convite', 'chase', 'sala'].includes(n.tipo)) return 'flag';
  if (n.tipo.startsWith('territorio')) return 'territory';
  if (['dinheiro', 'cobranca', 'premio'].includes(n.tipo)) return 'wallet';
  if (['seguidor', 'grupo','pedido_grupo'].includes(n.tipo)) return 'community';
  if (['aplauso','comentario','incentivo'].includes(n.tipo)) return 'message';
  return 'bell';
}
function actionLabel(n: Notice) {
  if (n.tipo === 'chase' || n.link?.startsWith('/desafio/convite')) return 'Responder ao desafio';
  if (n.tipo === 'convite') return 'Ver convite';
  if (n.tipo.startsWith('territorio')) return 'Ver território';
  if (n.tipo === 'seguidor') return 'Ver perfil';
  if (n.categoria === 'dinheiro') return 'Ver detalhes';
  return 'Abrir aviso';
}
function destination(n: Notice) {
  return n.link && /^\/[a-z][a-z0-9/-]*(?:\?[^#]*)?$/i.test(n.link) && !n.link.includes('//') ? n.link : null;
}
function Avatar({ n, size = 36 }: { n?: Notice; size?: number }) {
  const [failed, setFailed] = useState(false);
  const person = n?.quem;
  useEffect(() => setFailed(false), [person?.foto]);
  const initials = person?.nome.trim().split(/\s+/).slice(0,2).map(w => w[0]).join('').toUpperCase();
  return <View style={[s.avatar, { width:size, height:size, borderRadius:size / 2, backgroundColor: person?.cor || (n ? C.dk3 : C.accent) }]}>
    {person ? <Text style={[type(12,600),{color:C.paper}]}>{initials}</Text> : n ? <Icon name={glyph(n)} color={C.paper} size={19} /> : <Mark size={20} color={C.ink} />}
    {person?.foto && !failed ? <Image testID="notice-actor-photo" source={{uri:person.foto}} onError={() => setFailed(true)} style={[StyleSheet.absoluteFill,{width:size,height:size,borderRadius:size/2}]} resizeMode="cover" accessibilityIgnoresInvertColors /> : null}
  </View>;
}
function relativeTime(value: string) {
  const time = Date.parse(value);
  if (!Number.isFinite(time)) return '';
  const minutes = Math.max(0, Math.floor((Date.now() - time) / 60000));
  return minutes < 1 ? 'Agora' : minutes < 60 ? minutes+' min' : minutes < 1440 ? Math.floor(minutes/60)+' h' : Math.floor(minutes/1440)+' d';
}
export function NoticeIsland({ notices, unreadCount, loading, error, width, frameHeight, running, onReload, onRead }: {
  notices: Notice[] | null; unreadCount: number; loading: boolean; error: boolean; width: number; frameHeight: number; running: boolean; onReload: () => void; onRead: (id?: string) => void;
}) {
  const [expanded,setExpanded] = useState(false);
  const [selected,setSelected] = useState<string|null>(null);
  const [busy,setBusy] = useState(false);
  const [failure,setFailure] = useState('');
  const [contentHeight,setContentHeight] = useState<number|null>(null);
  const lock = useRef(false);
  const reduce = useReducedMotion();
  const userId = useSession(x => x.userId);
  const list = notices ?? [];
  const latest = list.find(n=>!n.lido);
  const detail = list.find(n=>n.id===selected);
  const max = Math.min(408,width-32);
  const compact = Math.min(max, latest ? 330 : unreadCount ? 242 : 204);
  const baseHeight = latest ? 64 : 54;
  // Leave the complete lower recorder accessible, even on compact screens.
  const runHeight = Math.min(352,Math.max(296,width*.78+42));
  const maxHeight = Math.max(baseHeight, Math.min(322, frameHeight - (running ? runHeight + 48 : 190)));
  const targetHeight = expanded ? Math.min(maxHeight, Math.max(146, contentHeight === null ? (detail ? 264 : 304) : contentHeight + 79)) : baseHeight;
  const w = useSharedValue(compact), h = useSharedValue(baseHeight), p = useSharedValue(0), pulse = useSharedValue(1);
  const last = useRef(latest?.id);
  useEffect(() => {
    w.value = reduce ? (expanded ? max:compact) : withSpring(expanded ? max:compact,spring);
    h.value = reduce ? targetHeight : withSpring(targetHeight,spring);
    p.value = reduce ? Number(expanded) : withSpring(Number(expanded),spring);
  },[expanded,max,compact,targetHeight,reduce,w,h,p]);
  useEffect(()=>{
    if(latest?.id!==last.current){last.current=latest?.id;if(!reduce){pulse.value=.55;pulse.value=withSpring(1,spring);}}
  },[latest?.id,reduce,pulse]);
  useEffect(()=>{setExpanded(false);setSelected(null);setFailure('');},[running,userId]);
  useFocusEffect(React.useCallback(()=>()=>{setExpanded(false);setSelected(null);},[]));
  const surface = useAnimatedStyle(()=>({width:w.value,height:h.value,borderRadius:interpolate(p.value,[0,1],[baseHeight/2,26])}));
  const mini = useAnimatedStyle(()=>({opacity:interpolate(p.value,[0,.42,1],[1,0,0]),transform:[{translateY:-8*p.value}]}));
  const full = useAnimatedStyle(()=>({opacity:interpolate(p.value,[0,.4,1],[0,0,1]),transform:[{translateY:9*(1-p.value)}]}));
  const appear = useAnimatedStyle(()=>({opacity:pulse.value}));
  const close=()=>{haptic('tap');setExpanded(false);setFailure('');};
  const open=()=>{haptic('select');setContentHeight(null);setSelected(latest?.id??null);setFailure('');setExpanded(true);};
  const mark = async (id?: string) => {
    if (lock.current) return false;
    lock.current=true;setBusy(true);setFailure('');
    try{
      await api(id ? '/avisos/'+encodeURIComponent(id)+'/lido' : '/avisos/lidos',{method:'POST'});
      if(useSession.getState().userId===userId) onRead(id);
      return true;
    }catch(e){setFailure(e instanceof Error?e.message:'Não foi possível atualizar.');return false;}
    finally{lock.current=false;setBusy(false);}
  };
  const go = async (n: Notice) => {
    if(running || busy) return;
    const link = destination(n);if(!link)return;
    if(!n.lido && !await mark(n.id))return;
    close();router.push(link as never);
  };
  return <Animated.View testID="home-notice-island" style={[s.surface,surface]}>
    <Animated.View pointerEvents={expanded?'none':'auto'} accessibilityElementsHidden={expanded} importantForAccessibility={expanded?'no-hide-descendants':'auto'} style={[StyleSheet.absoluteFill,mini]}>
      <Pressable testID="home-notice-expand" accessibilityRole="button" accessibilityLabel={latest ? 'Notificações: '+latest.titulo : 'Notificações'} accessibilityState={{expanded:false}} onPress={open} style={[s.compact,{height:baseHeight}]}>
        <Avatar n={latest} size={latest?40:34}/>
        <Animated.View style={[s.flex,appear]}>
          <Text style={s.label} numberOfLines={1}>{latest?'MUNTU · NOVO AVISO':'MUNTU RUN'}</Text>
          <Text style={s.title} numberOfLines={1}>{latest?.titulo ?? (error ? 'Sem ligação' : loading && !notices ? 'A sincronizar…' : unreadCount ? 'Notificações' : 'Tudo em dia')}</Text>
          {latest?.texto ? <Text style={s.sub} numberOfLines={1}>{latest.texto}</Text>:null}
        </Animated.View>
        {unreadCount>0 ? <View style={s.counter}><Text style={s.count}>{unreadCount>99?'99+':unreadCount}</Text></View> : <Icon name="bell" color={C.dkMuted} size={18}/>}
      </Pressable>
    </Animated.View>
    <Animated.View pointerEvents={expanded?'auto':'none'} accessibilityElementsHidden={!expanded} importantForAccessibility={expanded?'auto':'no-hide-descendants'} style={[StyleSheet.absoluteFill,full,{padding:12}]}>
      <View style={s.head}>
        <Pressable accessibilityRole="button" accessibilityLabel="Todos os avisos" onPress={()=>{setSelected(null);setFailure('');}} style={s.headLeft}>
          {detail?<Icon name="list" color={C.paper} size={18}/>:<Mark size={21} color={C.accent}/>}
          <View style={s.flex}><Text style={s.label}>{detail?'TODOS OS AVISOS':'CENTRAL DE AVISOS'}</Text><Text style={s.title}>{unreadCount?unreadCount+' por ler':'Notificações'}</Text></View>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Recolher notificações" onPress={close} style={s.close}><Icon name="close" color={C.paper} size={18}/></Pressable>
      </View>
      <ScrollView style={{flex:1}} onContentSizeChange={(_,size)=>{if(expanded)setContentHeight(old=>old!==null&&Math.abs(old-size)<4?old:Math.ceil(size));}} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {error ? <Pressable accessibilityRole="button" onPress={onReload} style={s.error}><Text style={s.sub}>Não foi possível atualizar · tentar de novo</Text></Pressable>:null}
        {detail ? <View key={detail.id} style={s.detail}>
          <View style={s.row}><Avatar n={detail} size={44}/><View style={s.flex}><Text style={s.label}>{detail.quem?.nome ?? 'MUNTU RUN'} · {relativeTime(detail.quando)}</Text><Text style={s.detailTitle}>{detail.titulo}</Text></View></View>
          {!!detail.texto && <Text style={s.body}>{detail.texto}</Text>}
          {running && destination(detail) ? <Text style={s.sub}>Termina a corrida para abrir este aviso.</Text>:null}
          <View style={s.actions}>
            {!running && destination(detail) ? <Pressable accessibilityRole="button" disabled={busy} onPress={()=>void go(detail)} style={[s.primary,busy&&s.dim]}><Text style={s.primaryText}>{actionLabel(detail)}</Text><Icon name="chevron" color={C.ink} size={15}/></Pressable>:null}
            {!detail.lido ? <Pressable accessibilityRole="button" disabled={busy} onPress={()=>void mark(detail.id)} style={[s.secondary,busy&&s.dim]}><Text style={s.secondaryText}>{busy?'A marcar…':'Marcar como lido'}</Text></Pressable>:<Text style={s.sub}>Lido</Text>}
          </View>
        </View>:<>
          {!list.length ? <View style={s.empty}><Icon name="bell" size={25} color={C.dkMuted}/><Text style={s.title}>{loading?'A sincronizar…':'Sem avisos novos'}</Text><Text style={s.sub}>Desafios, convites e novidades aparecem aqui.</Text></View>:list.map(n=><Pressable testID={'notice-row-'+n.id} key={n.id} accessibilityRole="button" accessibilityLabel={n.titulo} onPress={()=>{haptic('tap');setSelected(n.id);setFailure('');}} style={s.listRow}>
            <Avatar n={n}/><View style={s.flex}><Text style={s.title} numberOfLines={2}>{n.titulo}</Text><Text style={s.sub} numberOfLines={1}>{n.texto || relativeTime(n.quando)}</Text></View>
            {!n.lido?<View style={s.dot}/>:null}<Icon name="chevron" size={14} color={C.dkMuted}/>
          </Pressable>)}
          {list.some(n=>!n.lido)?<Pressable accessibilityRole="button" disabled={busy} onPress={()=>void mark()} style={s.secondary}><Text style={s.secondaryText}>Marcar todos como lidos</Text></Pressable>:null}
          {!running?<Pressable accessibilityRole="button" onPress={()=>{close();router.push('/notificacoes');}} style={s.history}><Text style={s.secondaryText}>Histórico completo</Text><Icon name="chevron" color={C.dkMuted} size={16}/></Pressable>:null}
        </>}
        {!!failure && <Text accessibilityRole="alert" style={{...T.small,color:C.badDk,paddingTop:8}}>{failure}</Text>}
      </ScrollView>
    </Animated.View>
  </Animated.View>;
}
const s=StyleSheet.create({
 surface:{backgroundColor:C.ink,alignSelf:'center',overflow:'hidden',borderWidth:1,borderColor:C.dkLine,shadowColor:C.ink,shadowOpacity:.23,shadowRadius:10,shadowOffset:{width:0,height:4},elevation:7},
 compact:{paddingHorizontal:10,flexDirection:'row',alignItems:'center',gap:9},
 avatar:{alignItems:'center',justifyContent:'center',overflow:'hidden',flexShrink:0},
 flex:{flex:1,minWidth:0},label:{...type(9,600,.1,true),color:C.dkMuted},title:{...type(13,500),color:C.paper},sub:{...type(11),color:C.dkMuted},
 counter:{minWidth:23,height:23,borderRadius:12,backgroundColor:C.accent,alignItems:'center',justifyContent:'center',paddingHorizontal:5},count:{...type(11,600),color:C.ink},
 head:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8,paddingBottom:8},headLeft:{flex:1,flexDirection:'row',alignItems:'center',gap:9,minHeight:44},
 close:{width:44,height:44,borderRadius:22,alignItems:'center',justifyContent:'center',backgroundColor:C.dk2},
 row:{flexDirection:'row',alignItems:'center',gap:10},detail:{backgroundColor:C.dk2,borderRadius:17,padding:12,gap:9},detailTitle:{...type(16,500),color:C.paper},body:{...T.p,color:C.paper},actions:{flexDirection:'row',flexWrap:'wrap',gap:8},
 primary:{backgroundColor:C.accent,minHeight:44,borderRadius:22,paddingHorizontal:13,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:5,flexGrow:1},primaryText:{...type(12,600),color:C.ink},secondary:{minHeight:44,borderRadius:22,borderWidth:1,borderColor:C.dkLine,paddingHorizontal:12,alignItems:'center',justifyContent:'center',flexGrow:1},secondaryText:{...type(12,500),color:C.paper},
 listRow:{flexDirection:'row',alignItems:'center',gap:9,minHeight:58,paddingVertical:8,borderBottomWidth:1,borderColor:C.dkLine},dot:{width:7,height:7,borderRadius:4,backgroundColor:C.accent},
 empty:{alignItems:'center',padding:15,gap:7},error:{paddingVertical:9},history:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',minHeight:44,paddingHorizontal:10},dim:{opacity:.55}
});
