import {PaymentIslandContext,usePaymentIslandHost} from '../payment-island';
import {PayFlow} from '../pay';
import {useInteractionStatus,feedbackTone} from '../lib/interaction-status';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BackHandler, Keyboard, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, KeyboardAvoidingView, useWindowDimensions } from 'react-native';
import Animated, { FadeInDown,FadeInRight,FadeInLeft,useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon, IconName, Mark } from '../brand';
import { C, type } from '../theme';
import { useFrame } from '../responsive';
import { haptic } from '../motion';
import { Face } from '../ui';
import { Msg, QR, shareText } from '../kit';
import * as Clipboard from 'expo-clipboard';
import {ConversationTexture,MessageDate,TextMessage,SystemMessage,RichMessage} from './community-chat-design';
import { useSession } from '../lib/api';
import { useApi } from '../lib/query';
import { dmKey, patchMember, sendMessage, useMessages, useRoom } from '../lib/rooms';
import { useCommunityUI } from '../lib/community-ui';
import {usePaymentOverlay} from "../lib/payment-overlay";
import {DEMO_WORLD} from '../lib/demo-config';
import { when,km,dur,pace } from '../lib/fmt';
import {NoticeIsland,type Notice,type IslandContext} from './home-notice-island';
import {CommunityFeed,RunPrint} from './community-feed';
import {useBrandRefresh,BrandRefreshGesture} from '../brand-refresh';
import {islandWidth,islandHeight,topIslandGap} from '../lib/island-layout';
import {GroupChargeComposer,ChatChargeCard,ChargeIslandContext,type InlineChargeRequest} from './chat-charge';

type Section = 'all' | 'messages' | 'groups'|'feed';
type Person = { id: string; nome: string; cor?: string; foto?: string | null; utilizador?: string };
type Conversation = { chave: string; tipo: string; titulo: string; ultima?: string; autor?: string; em?: string | null; porLer?: number; atletaId?: string | null; cor?: string; foto?: string | null };
type Group = { id: string; nome: string; membros: number; estado: string; cor?: string; foto?: string | null };
type Chat = { key: string; type: 'dm' | 'grupo' | 'sala'; id: string; title: string; photo?: string | null; color?: string; subtitle?: string };
type QuickAction = { icon: IconName; label: string; desc: string; href?: string; run?: () => void };
const spring = { stiffness: 270, damping: 28, mass: .86, overshootClamping: true };
const txt = (size: number, weight: 300 | 400 | 500 | 600 = 400, color: string = C.ink) => ({ ...type(size, weight), color });
const clean = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const plural = (n: number, one: string, many: string) => n === 1 ? one : many;
const isId = (s: string) => /^[a-zA-Z0-9_-]{1,120}$/.test(s);
const nav = (href: string) => router.push(href as never);
const press = (f: () => void) => () => { haptic('select'); f(); };
const count = (value: unknown) => typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 0;

function Round({ icon, label, onPress, color = C.ink, background = C.sand, small = false, reverse = false }: { icon: IconName; label: string; onPress: () => void; color?: string; background?: string; small?: boolean; reverse?: boolean }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={press(onPress)} style={({ pressed }) => [s.round, { width: small ? 44 : 46, height: small ? 44 : 46, backgroundColor: background, opacity: pressed ? .72 : 1 }]}>
    <View style={reverse ? { transform: [{ rotate: '180deg' }] } : undefined}><Icon name={icon} color={color} size={small ? 18 : 21} /></View>
  </Pressable>;
}
function Badge({ n }: { n: number }) { return n ? <View style={s.badge}><Text style={s.badgeText}>{n > 99 ? '99+' : n}</Text></View> : null; }
function SmallIcon({ icon, dark }: { icon: IconName; dark?: boolean }) { return <View style={[s.smallIcon, { backgroundColor: dark ? C.ink : C.sand }]}><Icon name={icon} size={22} color={dark ? C.paper : C.ink} /></View>; }
function SectionHeader({ title, meta }: { title: string; meta?: string }) {
  return <View style={s.sectionHeading}><Text style={s.sectionTitle}>{title}</Text>{!!meta && <Text style={s.meta}>{meta}</Text>}</View>;
}
function Blank({ icon, title, description, action }: { icon: IconName; title: string; description: string; action?: { label: string; onPress: () => void } }) {
  return <View style={s.blank}><SmallIcon icon={icon} /><Text style={s.blankTitle}>{title}</Text><Text style={s.blankDescription}>{description}</Text>{action && <Pressable accessibilityRole="button" onPress={press(action.onPress)} style={s.whiteButton}><Text style={txt(13, 600)}>{action.label}</Text><Icon name="chevron" size={15} /></Pressable>}</View>;
}
function LoadError({ label, retry }: { label: string; retry: () => void }) {
  return <View style={s.error}><Icon name="warn" color={C.bad} size={18} /><Text style={[txt(13, 500, C.bad), { flex: 1 }]}>{label}</Text><Pressable accessibilityRole="button" onPress={retry}><Text style={txt(13, 600, C.bad)}>Tentar de novo</Text></Pressable></View>;
}

function ConversationRow({ c, onPress }: { c: Conversation; onPress: () => void }) {
  const unread = count(c.porLer);
  return <Pressable testID={'community-conversation-' + c.chave} accessibilityRole="button" accessibilityLabel={'Abrir conversa com ' + c.titulo + (unread ? ', ' + unread + ' por ler' : '')} onPress={press(onPress)}
    style={({ pressed }) => [s.listRow, unread > 0 && { backgroundColor: '#fff8ee' }, pressed && { backgroundColor: C.sand }]}>
    {c.tipo === 'dm' ? <Face uri={c.foto} name={c.titulo} color={c.cor} size={48} /> : <SmallIcon icon={c.tipo === 'grupo' ? 'community' : 'flag'} />}
    <View style={s.flex}>
      <Text style={txt(15, unread ? 600 : 500)} numberOfLines={1}>{c.titulo}</Text>
      <Text style={txt(12, 400, unread ? C.grey : C.muted)} numberOfLines={1}>{c.ultima ? (c.tipo !== 'dm' && c.autor ? c.autor.split(' ')[0] + ': ' : '') + c.ultima : 'Escreve a primeira mensagem.'}</Text>
    </View>
    <View style={{ alignItems: 'flex-end', gap: 5, maxWidth: 78 }}>
      {c.em ? <Text style={txt(10, 400, C.muted)} numberOfLines={1}>{when(c.em)}</Text> : null}
      {unread ? <Badge n={unread} /> : <Icon name="chevron" size={15} color={C.faint} />}
    </View>
  </Pressable>;
}

function GroupRow({ g, unread, open, detail }: { g: Group; unread: number; open: () => void; detail: () => void }) {
  const active = g.estado === 'activo';
  return <View style={s.listRow}>
    <Pressable accessibilityRole="button" accessibilityLabel={'Ver grupo ' + g.nome} onPress={press(detail)} style={[s.flex, s.row, { minHeight: 56 }]}>
      <Face uri={g.foto} name={g.nome} color={g.cor} size={48}/>
      <View style={s.flex}>
        <Text style={txt(15, 500)} numberOfLines={1}>{g.nome}</Text>
        <Text style={txt(12, 400, C.muted)} numberOfLines={1}>{g.membros} {plural(g.membros, 'membro', 'membros')}{active ? '' : ' · Pedido pendente'}</Text>
      </View>
    </Pressable>
    {active ? <Pressable testID={'community-group-' + g.id} accessibilityRole="button" accessibilityLabel={'Abrir chat de ' + g.nome} onPress={press(open)} style={s.groupChat}>
      <Icon name="message" size={20} color={C.ink} />
      {!!unread && <View style={{ position: 'absolute', top: -5, right: -5 }}><Badge n={unread} /></View>}
    </Pressable> : <Text style={txt(11, 600, C.warn)}>Pendente</Text>}
  </View>;
}

type FeedItem={id:string;actividadeId?:string;atletaId:string;nome:string;foto?:string|null;cor?:string;inicio:string;distanciaM:number;tempoS?:number;ritmoSKm?:number;recorde?:boolean;aplausos?:{total:number};comentarios?:number;desporto?:string};
function FeedCard({item,compact=false}:{item:FeedItem;compact?:boolean}){
 return <View style={[s.feedCard,compact&&{width:237,minHeight:126}]}>
  <Pressable accessibilityRole="button" accessibilityLabel={'Ver corredor '+item.nome} onPress={press(()=>nav('/atleta?id='+item.atletaId))} style={s.row}><Face uri={item.foto} name={item.nome} color={item.cor} size={38}/><View style={s.flex}><Text style={txt(14,600)} numberOfLines={1}>{item.nome}</Text><Text style={txt(11,400,C.muted)}>{when(item.inicio)}</Text></View>{item.recorde?<Icon name="trophy" size={18} color={C.accent}/>:null}</Pressable>
  <Pressable accessibilityRole="button" accessibilityLabel={'Ver corrida de '+item.nome} onPress={press(()=>nav('/actividade?id='+(item.actividadeId??item.id)))}><RunPrint run={item}/></Pressable>
  {!compact?<View style={s.row}><Icon name="clap" size={17} color={C.accent}/><Text style={txt(12,400,C.muted)}>{item.aplausos?.total??0} aplausos</Text><Icon name="message" size={16} color={C.muted}/><Text style={txt(12,400,C.muted)}>{item.comentarios??0} comentários</Text></View>:null}
 </View>;
}
function MessageTimeline({ items, onAction, loading, error, retry, group }: { items: Msg[]; onAction: (m: Msg, a: string) => void; loading: boolean; error?: string; retry: () => void; group:boolean }) {
  const refresh=useBrandRefresh();
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const last = useRef<string>('');
  const atBottom = useRef(true);
  const newest = items.at(-1)?.id ?? '';
  useEffect(() => {
    if (!newest || newest === last.current) return;
    const first = !last.current;
    last.current = newest;
    if (!first && !atBottom.current && !items.at(-1)?.eu) return;
    const t = setTimeout(() => scroll.current?.scrollToEnd({ animated: !first }), 100);
    return () => clearTimeout(t);
  }, [newest, items.length]);
  return <View style={{flex:1}}><BrandRefreshGesture gesture={refresh.gesture} touchAction="pan-y"><ScrollView ref={scroll} {...refresh.scrollProps} keyboardShouldPersistTaps="handled" style={{ flex: 1 }} contentContainerStyle={[s.timeline, !items.length && { justifyContent: 'center' }]} onScroll={e => { refresh.onScroll(e);const x = e.nativeEvent; atBottom.current = x.contentOffset.y + x.layoutMeasurement.height >= x.contentSize.height - 100; }} scrollEventThrottle={16}>
    {error ? <LoadError label={error} retry={retry} /> : null}
    {!items.length && !error && <Blank icon="chat" title={loading ? 'A abrir conversa…' : 'Uma corrida começa com um passo.'} description={loading ? 'A sincronizar as mensagens.' : 'Dá início à conversa. Escreve a primeira mensagem.'} />}
    {items.map((m, i) => {
      const before=items[i-1],after=items[i+1];
      const date=m.em?new Date(m.em).toLocaleDateString('pt-PT'):'';
      const oldDate=before?.em?new Date(before.em).toLocaleDateString('pt-PT'):'';
      const same=(other?:Msg)=>!!other&&other.tipo==='texto'&&m.tipo==='texto'&&other.eu===m.eu&&other.nome===m.nome&&!!other.em&&!!m.em&&Math.abs(Date.parse(other.em)-Date.parse(m.em))<120000;
      return <View key={m.id} style={{gap:2}}>
       {date&&date!==oldDate?<MessageDate value={date}/>:null}
       {m.tipo==='sistema'?<SystemMessage m={m}/>:m.tipo==='texto'?<TextMessage m={m} first={!same(before)} last={!same(after)} group={group}/>:m.tipo==='cobranca'?<ChatChargeCard m={m}/>:<RichMessage m={m} onAction={onAction}/>}
      </View>;
    })}
  </ScrollView></BrandRefreshGesture>{refresh.indicator}</View>;
}

type SectionChoice = {id:Section;icon:IconName;label:string;desc:string};
const sections:SectionChoice[]=[
  {id:'all',icon:'grid',label:'Tudo',desc:'Conversas e grupos'},
  {id:'messages',icon:'message',label:'Conversas',desc:'Mensagens privadas e salas'},
  {id:'groups',icon:'community',label:'Grupos',desc:'A tua equipa e comunidade'},
  {id:'feed',icon:'list',label:'Feed',desc:'Corridas e atividade dos amigos'}
];
function SectionButton({item,selected,onPress}:{item:SectionChoice;selected:boolean;onPress:()=>void}){
 return <Pressable testID={'community-section-'+item.id} accessibilityRole="button" accessibilityLabel={item.label} accessibilityState={{selected}} onPress={press(onPress)}
    style={({pressed})=>[s.sectionButton,selected&&{backgroundColor:C.dk3,borderColor:C.accent},pressed&&{opacity:.75}]}>
  <View style={[s.actionIcon,selected&&{backgroundColor:C.accent}]}><Icon name={item.icon} size={20} color={selected?C.ink:C.accent}/></View>
  <View style={s.flex}><Text style={txt(14,500,C.paper)}>{item.label}</Text><Text style={txt(11,400,C.dkMuted)} numberOfLines={1}>{item.desc}</Text></View>
  <Icon name={selected?'check':'chevron'} size={17} color={selected?C.accent:C.dkMuted}/>
 </Pressable>;
}
/** Uma única superfície para a comunidade. A mesma ilha é o comando da lista
 * e o compositor: nenhuma navegação de pilha entre as conversas da comunidade. */
export function CommunityWorkspace() {
  const ins = useSafeAreaInsets(), frame = useFrame(), win = useWindowDimensions(), reduce = useReducedMotion();
  const overlay=usePaymentOverlay(x=>x.active),paymentHost=usePaymentIslandHost();
  const [chargePay,setChargePay]=useState<InlineChargeRequest|null>(null);
  const feedback=useInteractionStatus(s=>s.current);
  const payTone=chargePay&&feedback?.kind==='payment'?feedbackTone[feedback.phase].bg:C.ink;
  const toneValue=useSharedValue<string>(C.ink);
  useEffect(()=>{toneValue.value=reduce?payTone:withTiming(payTone,{duration:240});},[payTone,reduce]);
  const payDock=useAnimatedStyle(()=>({backgroundColor:toneValue.value}));
  const userId = useSession(x => x.userId);
  const params = useLocalSearchParams<{ com?: string; grupo?: string; sala?: string; section?: string }>();
  const [focused, setFocused] = useState(true), [section, setSection] = useState<Section>('feed'), [chat, setChat] = useState<Chat | null>(null);
  const [expanded, setExpanded] = useState(false), [search, setSearch] = useState(''), [draft, setDraft] = useState('');
  const [chargeMode,setChargeMode]=useState(false),[inviteMode,setInviteMode]=useState(false);
  const chargeModeRef=useRef(false);chargeModeRef.current=chargeMode;
  const [pendingMessage,setPendingMessage]=useState<{key:string;message:Msg}|null>(null);
  const [sending, setSending] = useState(false), [sendError, setSendError] = useState<string | null>(null), [keyboard, setKeyboard] = useState(false);
  const listScroll = useRef<React.ComponentRef<typeof ScrollView>>(null), listY = useRef(0);
  const inputRef=useRef<React.ComponentRef<typeof TextInput>>(null);
  const drafts = useRef<Record<string, string>>({}), lock = useRef(false), chatRef = useRef<Chat | null>(null), initialParam = useRef<string>('');
  const resetChatUI = useCommunityUI(x => x.setChatOpen);

  const exitCommunity=()=>{Keyboard.dismiss();setExpanded(false);router.navigate("/inicio" as never);};
  const conv = useApi<Conversation[]>('/conversas');
  const groups = useApi<Group[]>('/grupos');
  const home = useApi<{ avisosPorLer?: number }>('/eu/inicio');
  const notices=useApi<Notice[]>('/avisos'),feed=useApi<{lista:FeedItem[];ambito:string}>(focused&&!chat?'/feed?ambito=amigos':null);
  const [collapseSignal,setCollapseSignal]=useState(0),[topExpanded,setTopExpanded]=useState(false);
  const feedItems=(feed.data?.lista??[]).filter(x=>(x.desporto==='corrida'||x.desporto===undefined)&&Number.isFinite(x.distanciaM)&&!!x.atletaId&&!!x.nome);
  const matched = useApi<Person[]>(search.trim().length >= 2 && !chat ? '/atletas?q=' + encodeURIComponent(search.trim()) : null);
  const unread = (conv.data ?? []).reduce((sum, c) => sum + count(c.porLer), 0);
  const people = (matched.data ?? []).filter(p => p.id !== userId);
  const groupDetail = useApi<{ nome: string; membros: number; eu?:{permissoes:string[];estado:string}; modulos?:Record<string,boolean> }>(chat?.type === 'grupo' && focused ? '/grupos/' + chat.id+'/pagina' : null);
  const athlete = useApi<Person>(chat?.type === 'dm' && focused ? '/atletas/' + chat.id : null);
  const room = useRoom(chat?.type === 'sala' && focused ? chat.id : null);
  const messages = useMessages(chat && focused ? chat.key : null, 4000);
  const messagesFor = useRef('');
  if (chat && messagesFor.current !== chat.key && !messages.data) messagesFor.current = chat.key;
  const messageItems = useMemo(() => {
    const confirmed=messagesFor.current===chat?.key?messages.data??[]:[];
    const items=pendingMessage&&pendingMessage.key===chat?.key?[...confirmed,pendingMessage.message]:confirmed;
    return items.map((x: Msg) => (chat?.type === 'sala' && x.tipo === 'proposta' && !x.eu && room.data && !room.data.gerir && room.data.estado === 'aberta' ? { ...x, dados: { ...x.dados, accoes: ['Aceitar'] } } : x));
  }, [chat?.key,messages.data,room.data,pendingMessage]);
  useFocusEffect(useCallback(() => {
    setFocused(true);
    const interval = setInterval(conv.reload, 10000);
    return () => { clearInterval(interval); setFocused(false); resetChatUI(false); };
  }, [conv.reload, resetChatUI]));
  useEffect(() => { resetChatUI(focused && !!chat); return () => resetChatUI(false); }, [focused, !!chat, resetChatUI]);
  useEffect(() => { setChat(null); chatRef.current = null; setDraft('');setPendingMessage(null); drafts.current = {}; setExpanded(false); setSendError(null); initialParam.current = ''; }, [userId]);
  useEffect(() => {
    const a = Keyboard.addListener('keyboardDidShow', () => { setKeyboard(true); if(!chargeModeRef.current)setExpanded(false); });
    const b = Keyboard.addListener('keyboardDidHide', () => setKeyboard(false));
    return () => { a.remove(); b.remove(); };
  }, []);

  const open = useCallback((target: Chat) => {
    setTopExpanded(false);setCollapseSignal(v=>v+1);
    if (!isId(target.id) || lock.current) return;
    Keyboard.dismiss(); setExpanded(false); setChargeMode(false);setInviteMode(false); setSendError(null); setDraft(drafts.current[target.key] ?? '');
    chatRef.current = target; setChat(target); messagesFor.current = '';
  }, []);
  useEffect(() => {
    const { com, grupo, sala } = params;
    if (params.section && ['all','feed','messages','groups'].includes(params.section) && !chat) { setSection(params.section as Section); router.setParams({ section: undefined }); }
    const id = com || grupo || sala;
    if (typeof id !== 'string' || !isId(id)) { initialParam.current = ''; return; }
    const signature = (com ? 'dm:' : grupo ? 'grupo:' : 'sala:') + id;
    if (initialParam.current === signature || (com && !userId)) return;
    initialParam.current = signature;
    if (com && userId && com !== userId) open({ id, key: dmKey(userId, id), type: 'dm', title: 'Mensagem privada' });
    else if (grupo) open({ id, key: 'grupo:' + id, type: 'grupo', title: 'Chat de grupo' });
    else if (sala) open({ id, key: 'sala:' + id, type: 'sala', title: 'Chat da sala' });
    router.setParams({ com: undefined, grupo: undefined, sala: undefined });
  }, [params.com, params.grupo, params.sala, params.section, userId, open]);
  useEffect(() => { if (chat) return; const id = setTimeout(() => listScroll.current?.scrollTo({ y: listY.current, animated: false }), 35); return () => clearTimeout(id); }, [!chat]);
  const closeChat = useCallback(() => {
    if (lock.current) return;
    inputRef.current?.blur(); Keyboard.dismiss(); setTopExpanded(false);setCollapseSignal(v=>v+1);setExpanded(false); setChargeMode(false);setInviteMode(false); setChat(null); chatRef.current = null; setSendError(null); setSection(prev=>prev==='feed'?'messages':prev); conv.reload();
  }, [conv.reload]);
  useFocusEffect(useCallback(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if(chargePay)return true;
      if (keyboard) { inputRef.current?.blur(); Keyboard.dismiss(); return true; }
      if (topExpanded) { setTopExpanded(false);setCollapseSignal(v=>v+1);return true; }
      if (expanded) { setExpanded(false); setChargeMode(false);setInviteMode(false); return true; }
      if (chat) { closeChat(); return true; }
      exitCommunity();return true;
    });
    return () => sub.remove();
  }, [chat, closeChat, expanded, keyboard,topExpanded,chargePay]));
  const changeDraft = (next: string) => { setDraft(next); if (chat) drafts.current[chat.key] = next; };
  const send = async () => {
    const target = chatRef.current, text = draft.trim();
    if (!target || !text || text.length > 2000 || lock.current || messages.error) return;
    lock.current=true;setSending(true);setSendError(null);
    const provisional:Msg={id:'pending-'+Date.now(),nome:'Tu',texto:text,tipo:'texto',eu:true,em:new Date().toISOString(),dados:{localPending:true}};
    setPendingMessage({key:target.key,message:provisional});drafts.current[target.key]='';setDraft('');
    try{
      const result=await sendMessage(target.key,{texto:text});
      if(!result||typeof result.id!=='string')throw Error('O servidor ainda não confirmou a mensagem.');
      if(chatRef.current?.key===target.key&&useSession.getState().userId===userId){
       const confirmed:Msg={...provisional,id:result.id,em:typeof result.em==='string'?result.em:provisional.em,dados:{}};
       messages.setData((old:Msg[]|null)=>[...(old??[]).filter(m=>m.id!==confirmed.id),confirmed]);
       messages.reload();conv.reload();haptic('success');
      }
    }catch(e){
      if(chatRef.current?.key===target.key&&useSession.getState().userId===userId){drafts.current[target.key]=text;setDraft(text);messages.reload();setSendError(e instanceof Error?e.message:'Não foi possível confirmar. O texto está guardado.');}
    }finally{setPendingMessage(null);lock.current=false;setSending(false);}
  };

  const accept = async (_m: Msg, a: string) => {
    if (a !== 'Aceitar' || chat?.type !== 'sala' || !room.data || lock.current) return;
    const me = room.data.membros.find(m => m.eu);
    if (!me) return;
    lock.current = true; setSending(true); setSendError(null);
    try {
      await patchMember(chat.id, me.atletaId, { estado: 'pronto' });
      await sendMessage(chat.key, { texto: 'Aceito.' });
      messages.reload(); room.reload();
    } catch (e) { setSendError(e instanceof Error ? e.message : 'Não foi possível actualizar a proposta.'); room.reload(); }
    finally { setSending(false); lock.current = false; }
  };
  const openConversation = (c: Conversation) => {
    if (c.tipo === 'dm' && c.atletaId && userId) open({ key: dmKey(userId, c.atletaId), type: 'dm', id: c.atletaId, title: c.titulo, color: c.cor, photo: c.foto, subtitle: 'Mensagem privada' });
    else if (c.tipo === 'grupo' || c.tipo === 'sala') open({ key: c.chave, type: c.tipo, id: c.chave.slice(c.tipo.length + 1), title: c.titulo, subtitle: c.tipo === 'grupo' ? 'Chat do grupo' : 'Conversa da sala' });
  };
  const q = clean(search.trim());
  const allConversations = (conv.data ?? []).filter(c => ['dm', 'grupo', 'sala'].includes(c.tipo));
  const filteredConv = allConversations.filter(c => !q || clean(c.titulo + ' ' + (c.ultima ?? '')).includes(q));
  const filteredGroups = (groups.data ?? []).filter(g => !q || clean(g.nome).includes(q));
  const chooseSection = (next: Section) => { listY.current = 0; listScroll.current?.scrollTo({ y: 0, animated: false }); Keyboard.dismiss(); setSection(next); setExpanded(false); setTopExpanded(false);setCollapseSignal(v=>v+1);setSearch(''); };
  const perms=groupDetail.data?.eu?.permissoes??[];
  const can=(p:string)=>perms.includes(p);
  const actions: QuickAction[] = chat?.type === 'grupo' ? [
    { icon: 'community', label: 'Perfil do grupo', desc: 'Membros, história e partilha', href: '/grupo?id='+chat.id },
    { icon: 'calendar', label: 'Marcar corrida', desc: 'Combinar uma sessão com o grupo', href: '/corrida-grupo?criar=1&grupo=' + chat.id },
    ...(can('cobrar')?[{ icon: 'wallet' as IconName, label: 'Criar cobrança', desc: 'Inscrição, meta, encomenda ou quota', run:()=>{setChargeMode(true);setExpanded(true);} }]:[]),
    ...(can('alertar')||can('moderar')?[{ icon: 'warn' as IconName, label: 'Alerta ao grupo', desc: 'Enviar um aviso importante', href: '/grupo-alerta?id=' + chat.id }]:[]),
    { icon: 'flag', label: 'Desafiar outro grupo', desc: 'Grupo vs Grupo', href: '/gvg' },
    { icon: 'profile', label: 'Membros', desc: 'Conhecer os corredores', href:'/grupo-membros?id='+chat.id },
    { icon: 'plus', label: 'Convidar pessoas', desc: 'QR, link e código do grupo',run:()=>{setInviteMode(true);setExpanded(true);} },
    { icon:'shield',label:'Regulamento',desc:'Regras da comunidade',href:'/grupo-regulamento?id='+chat.id },
    ...(groupDetail.data?.modulos?.quotas?[{icon:'wallet' as IconName,label:'Minha quota',desc:'Consultar e pagar mensalidade',href:'/grupo-quota?id='+chat.id}]:[]),
    ...(can('cobrar')||can('caixa')?[{icon:'wallet' as IconName,label:'Caixa do grupo',desc:'Cobranças e contribuições',href:'/grupo-caixa?id='+chat.id}]:[]),
    ...(can('gerir')||can('configurar')?[{icon:'more' as IconName,label:'Configurações',desc:'Módulos e funcionalidades',href:'/grupo-modulos?id='+chat.id},{icon:'shield' as IconName,label:'Funções e permissões',desc:'Gestão da equipa',href:'/grupo-funcoes?id='+chat.id}]:[]),
    ...(can('moderar')?[{icon:'warn' as IconName,label:'Denúncias',desc:'Moderar e resolver ocorrências',href:'/grupo-denuncias?id='+chat.id}]:[]),
  ] : chat ? [] : [

    { icon:'plus',label:'Nova publicação',desc:'Foto, vídeo, texto ou corrida',href:'/publicar' },
    { icon: 'search', label: 'Encontrar atletas', desc: 'Procurar e seguir corredores', href: '/atleta' },
    { icon: 'calendar', label: 'Eventos', desc: 'Corridas da cidade', href: '/eventos' },
    { icon: 'bell', label: 'Notificações', desc: count(home.data?.avisosPorLer) ? count(home.data?.avisosPorLer) + ' por ler' : 'Todos os avisos', href: '/notificacoes' },
    { icon: 'pin', label: 'Perto de ti', desc: 'Percursos próximos', href: '/perto' },
    { icon: 'community', label: 'Explorar grupos', desc: 'Encontrar a tua equipa', href: '/grupos-explorar' },
    { icon: 'plus', label: 'Criar grupo', desc: 'Reunir a tua comunidade', href: '/grupo-novo' },
    { icon: 'qr', label: 'Convidar por QR', desc: 'Partilhar o teu convite', run:()=>{setInviteMode(true);setExpanded(true);} },
  ];
  const toggleMore = () => { Keyboard.dismiss();setCollapseSignal(v=>v+1);setChargeMode(false);setInviteMode(false);setExpanded(v => !v); };
  const onChoose = (action: QuickAction) => { setInviteMode(false);setExpanded(false); if (action.run) action.run(); else if (action.href) nav(action.href); };

  // Same anchored surface and almost the same compact dimensions throughout.
  // Only an explicit press on the menu / group actions opens a taller panel.
  const maxW=islandWidth(frame.width,440,true);
  const compactW=islandWidth(frame.width,chargePay?184:topExpanded?188:chat?302:292);
  const baseH=chargePay||topExpanded?48:chargeMode||inviteMode?54:chat?62:64, targetW=expanded&&!chargePay&&!topExpanded?maxW:compactW;
  const [menuContentH,setMenuContentH]=useState(0);
  const actionSpace=islandHeight(win.height,(chargeMode||inviteMode)?460:Math.max(108,menuContentH||actions.length*61+96),baseH+220,(chargeMode||inviteMode)?.58:.46);
  const refresh=useBrandRefresh();
  const flowReserve=useSharedValue(62);
  const reservedTop=useAnimatedStyle(()=>({height:Math.max(Platform.OS==='ios'?56:70,flowReserve.value+8)}));
  const showMenu=!chargePay&&!topExpanded&&expanded&&(!chat||actions.length>0);
  const targetH=baseH+(showMenu?actionSpace:0);
  const dw=useSharedValue(targetW),dh=useSharedValue(targetH),dr=useSharedValue(36);
  const reveal=useSharedValue(chat?1:0),menuProgress=useSharedValue(showMenu?1:0);
  useEffect(()=>{
    const move=(value:number)=>reduce?value:withSpring(value,spring);
    dw.value=move(targetW);dh.value=move(targetH);
    dr.value=move(showMenu?27:36);
    reveal.value=reduce?Number(!!chat):withTiming(Number(!!chat),{duration:175});
    menuProgress.value=reduce?Number(showMenu):withTiming(Number(showMenu),{duration:165});
  },[targetW,targetH,!!chat,showMenu,reduce,dw,dh,dr,reveal,menuProgress]);
  const dockStyle=useAnimatedStyle(()=>({width:dw.value,height:dh.value,borderRadius:dr.value}));
  const navFace=useAnimatedStyle(()=>({opacity:1-reveal.value,transform:[{translateX:-6*reveal.value}]}));
  const chatFace=useAnimatedStyle(()=>({opacity:reveal.value,transform:[{translateX:6*(1-reveal.value)}]}));
  const menuFace=useAnimatedStyle(()=>({opacity:menuProgress.value,transform:[{translateY:5*(1-menuProgress.value)}]}));

  const chatTitle = chat?.type === 'dm' ? athlete.data?.nome ?? chat.title : chat?.type === 'grupo' ? groupDetail.data?.nome ?? chat.title : room.data?.titulo ?? chat?.title;
  const chatSubtitle = chat?.type === 'dm' ? athlete.data?.utilizador ? '@' + athlete.data.utilizador : 'Mensagem privada' : chat?.type === 'grupo' ? groupDetail.data ? groupDetail.data.membros + ' membros' : 'Chat do grupo' : room.data ? room.data.membros.length + ' na sala' : 'Conversa da sala';
  const details = chat?.type === 'dm' ? '/atleta?id=' + chat.id : chat?.type === 'grupo' ? '/grupo?id=' + chat.id : chat ? '/sala?id=' + chat.id : '';
  const canSend = !!chat && !chargeMode && !messages.error && !sending && !!draft.trim() && draft.trim().length <= 2000;
  const freshDM=chat?.type==='dm'&&!messages.loading&&!messages.error&&messageItems.length===0;
  const identityInIsland=!chat||chat.type==='dm';
  const communityContext:IslandContext|undefined=!chat?{
   eyebrow:DEMO_WORLD?'MUNTU · DEMO':'MUNTU RUN',label:'Comunidade',
   detail:section==='feed'?'Publicações e corridas':section==='messages'?'Conversas e mensagens':section==='groups'?'Os teus grupos':'A tua comunidade',
   persistent:true,icon:'community',actions:[
    {label:'Feed',icon:'list',onPress:()=>chooseSection('feed')},{label:'Conversas',icon:'message',onPress:()=>chooseSection('messages')},
    {label:'Grupos',icon:'community',onPress:()=>chooseSection('groups')},{label:'Nova publicação',icon:'plus',onPress:()=>nav('/publicar')},{label:'Início',icon:'home',onPress:exitCommunity}]
   }:chat.type==='dm'?{eyebrow:'CONVERSA',label:chatTitle??'Conversa',detail:athlete.data?.utilizador?'@'+athlete.data.utilizador:'Perfil do corredor',avatar:{nome:chatTitle??'Conversa',cor:athlete.data?.cor??chat.color,foto:athlete.data?.foto??chat.photo},persistent:true,icon:'profile',actions:[{label:'Ver perfil',icon:'profile',onPress:()=>nav(details)},{label:'Voltar às conversas',icon:'message',onPress:closeChat}]}:undefined;

  return <PaymentIslandContext.Provider value={paymentHost.publish}><ChargeIslandContext.Provider value={req=>{Keyboard.dismiss();setExpanded(false);setCollapseSignal(v=>v+1);setTopExpanded(false);setChargeMode(false);setInviteMode(false);setChargePay(req);}}>
  <KeyboardAvoidingView testID="community-workspace" style={s.workspace} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <View style={{ flex: 1, paddingTop: ins.top + topIslandGap(Platform.OS,5) }}>
      <Animated.View testID="community-top-island-slot" pointerEvents="none" style={[{flexShrink:0},reservedTop]}/><View pointerEvents="box-none" testID="community-top-island-overlay" style={[{position:'absolute',top:ins.top+topIslandGap(Platform.OS,5),left:0,right:0,zIndex:30,paddingHorizontal:identityInIsland?8:16,paddingBottom:8,minHeight:Platform.OS==='ios'?56:70,flexShrink:0,justifyContent:'center'},identityInIsland&&{flexDirection:'row',alignItems:'center',justifyContent:'space-between'}]}>{identityInIsland&&!topExpanded?<Round icon="chevron" label={chat?'Voltar às conversas':'Voltar à navegação geral'} onPress={chat?closeChat:exitCommunity} reverse small/>:null}<View pointerEvents="box-none" style={identityInIsland?{flex:1,minWidth:0,alignSelf:'stretch'}:{width:'100%',flexShrink:0}}><NoticeIsland payment={paymentHost.payment} flowReserve={flowReserve} inFlow notices={notices.data} unreadCount={notices.data?notices.data.filter(n=>!n.lido).length:home.data?.avisosPorLer??0} loading={notices.loading} error={!!notices.error} width={identityInIsland&&!topExpanded?frame.width-72:frame.width} frameHeight={win.height} running={false} onReload={notices.reload} onRead={id=>{notices.setData(old=>old?.map(n=>!id||n.id===id?{...n,lido:true}:n)??null);home.reload();}} collapseSignal={collapseSignal} context={communityContext} onExpandedChange={v=>{setTopExpanded(v);if(v){setExpanded(false);setChargeMode(false);setInviteMode(false);}}} onOpenInvite={id=>router.navigate(('/competir?convite='+id) as never)}/></View>{identityInIsland&&!topExpanded?<Round icon={chat?'more':'plus'} label={chat?'Ver perfil':'Criar publicação'} onPress={()=>nav(chat?details:'/publicar')} small/>:null}</View>
      {chargePay?<PayFlow inline open target={chargePay.target} titulo={chargePay.title} onClose={()=>setChargePay(null)} onPaid={p=>{chargePay.onPaid(p);messages.reload();conv.reload();}}/>:null}

      {chat?.type==='dm'?null:chat ? (
        <View key={'head-' + chat.key} pointerEvents={chargePay?'none':'auto'} style={s.chatHeader}>
          <Round icon="chevron" label="Voltar às conversas" onPress={closeChat} background={C.sand} reverse />
          <SmallIcon icon={chat.type === 'grupo' ? 'community' : 'flag'} />
          <Pressable accessibilityRole="button" accessibilityLabel={chat.type==='grupo'?'Abrir perfil do grupo':'Abrir detalhes da sala'} onPress={()=>nav(details)} style={s.flex}><Text style={txt(16, 600)} numberOfLines={2}>{chatTitle}</Text><Text style={txt(11, 400, C.muted)} numberOfLines={1}>{chatSubtitle}{DEMO_WORLD?' · SIMULAÇÃO':''}</Text></Pressable>
          <Round icon="more" label={chat.type === 'grupo' ? 'Opções do grupo' : 'Ver sala'} background={C.sand} onPress={chat.type==='grupo'?toggleMore:()=>nav(details)} small />
        </View>
      ) : (
        (section!=='feed'||search!==''?<View testID="community-search-slot" style={s.head}><View style={s.search}><Icon name="search" size={18} color={C.muted}/><TextInput testID="community-search" accessibilityLabel="Procurar conversas, grupos e atletas" value={search} onChangeText={setSearch} placeholder="Conversas, grupos ou atletas" placeholderTextColor={C.faint} returnKeyType="search" style={[s.searchInput, Platform.OS === 'web' ? { outlineStyle: 'none' } as any : null]}/>{!!search && <Pressable accessibilityRole="button" accessibilityLabel="Limpar procura" onPress={() => setSearch('')} style={{ padding: 6 }}><Icon name="close" size={17}/></Pressable>}</View></View>:null)
      )}
      <View pointerEvents={chargePay?'none':'auto'} accessibilityElementsHidden={!!chargePay} importantForAccessibility={chargePay?'no-hide-descendants':'auto'} style={{ flex: 1, minHeight: 0 }}>
        {chat ? <Animated.View key={chat.key} entering={reduce?undefined:FadeInRight.duration(240)} testID="community-chat-body" style={s.chatCanvas}><ConversationTexture/><MessageTimeline key={chat.key} items={messageItems} loading={messages.loading} error={messages.error?.message} retry={messages.reload} onAction={accept} group={chat.type!=='dm'}/></Animated.View> : (
          <Animated.View key="community-list" entering={reduce?undefined:FadeInLeft.duration(240)} style={{flex:1,minHeight:0}}><BrandRefreshGesture gesture={refresh.gesture} touchAction="pan-y"><ScrollView testID="community-list-body" ref={listScroll} {...refresh.scrollProps} onScroll={e => { refresh.onScroll(e);listY.current = e.nativeEvent.contentOffset.y; }} scrollEventThrottle={16} keyboardShouldPersistTaps="handled" contentContainerStyle={s.body} showsVerticalScrollIndicator={false}>
            {section==='all'&&!q&&feedItems.length>0?<Animated.View entering={reduce?undefined:FadeInDown.duration(240)} style={s.section}>
              <View style={s.sectionHeading}><Text style={s.sectionTitle}>A comunidade em movimento</Text><Pressable accessibilityRole="button" accessibilityLabel="Ver feed completo" onPress={press(()=>chooseSection('feed'))}><Text style={txt(12,600,C.earth)}>Ver feed</Text></Pressable></View>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap:10,paddingVertical:2}}>{feedItems.slice(0,4).map(item=><FeedCard key={item.id} item={item} compact/>)}</ScrollView>
            </Animated.View>:null}
            {section==='feed'?<CommunityFeed hideCompose/>:null}
            {(section==='all'||section==='messages') && <View style={s.section}><SectionHeader title="Conversas" meta={unread ? unread + ' por ler' : allConversations.length + ' ' + plural(allConversations.length, 'conversa', 'conversas')}/>
              {conv.error ? <LoadError label={conv.error.message} retry={conv.reload}/> : null}
              {filteredConv.map(c => <ConversationRow key={c.chave} c={c} onPress={() => openConversation(c)}/>)}
              {!filteredConv.length && !conv.error ? <Blank icon="message" title={conv.loading ? 'A carregar conversas…' : q ? 'Nenhuma conversa encontrada' : 'Ainda sem conversas'} description={q ? 'Experimenta procurar por outro nome.' : 'Procura alguém para combinar a próxima corrida.'}/> : null}
            </View>}
            {(section==='all'||section==='groups') && <View style={s.section}><SectionHeader title="Os teus grupos" meta={groups.data ? String(groups.data.length) : undefined}/>
              {groups.error ? <LoadError label={groups.error.message} retry={groups.reload}/> : null}
              {filteredGroups.map(g => <GroupRow key={g.id} g={g} unread={count(allConversations.find(c => c.chave === 'grupo:' + g.id)?.porLer)} open={() => open({ key: 'grupo:' + g.id, type: 'grupo', id: g.id, title: g.nome, subtitle: g.membros + ' membros' })} detail={() => nav('/grupo?id=' + g.id)}/>)}
              {!filteredGroups.length && !groups.error ? <Blank icon="community" title={groups.loading ? 'A carregar grupos…' : q ? 'Nenhum grupo encontrado' : 'Encontra a tua equipa'} description="Descobre grupos, corre com outras pessoas e acompanha os teus desafios." action={!q ? { label: 'Explorar grupos', onPress: () => nav('/grupos-explorar') } : undefined}/> : null}
            </View>}
            {q.length >= 2 && <View style={s.section}><SectionHeader title="Atletas" meta="Procurar pessoas"/>
              {matched.error ? <LoadError label={matched.error.message} retry={matched.reload}/> : null}
              {people.map(p => <Pressable accessibilityRole="button" accessibilityLabel={'Escrever para ' + p.nome} key={p.id} onPress={press(() => userId && open({ key: dmKey(userId, p.id), type: 'dm', id: p.id, title: p.nome, photo: p.foto, color: p.cor }))} style={s.listRow}>
                <Face uri={p.foto} name={p.nome} color={p.cor} size={48}/><View style={s.flex}><Text style={txt(15, 500)}>{p.nome}</Text><Text style={txt(12, 400, C.muted)}>{p.utilizador ? '@' + p.utilizador : 'Atleta'}</Text></View><Icon name="message" size={20}/>
              </Pressable>)}
              {!people.length && !matched.error && <Text style={txt(13, 400, C.muted)}>{matched.loading ? 'A procurar atletas…' : 'Nenhum atleta encontrado.'}</Text>}
            </View>}
          </ScrollView></BrandRefreshGesture></Animated.View>
        )}{!chat?refresh.indicator:null}
      </View>
      {freshDM&&!draft&&!expanded?<View style={{flexDirection:'row',justifyContent:'center',gap:7,paddingHorizontal:12,paddingTop:7}}>{['👋','Olá!','Tudo bem?'].map(v=><Pressable key={v} accessibilityRole="button" accessibilityLabel={'Sugestão: '+v} onPress={()=>{changeDraft(v);inputRef.current?.focus();}} style={{paddingHorizontal:12,paddingVertical:8,borderRadius:19,backgroundColor:C.sand}}><Text style={txt(13,500)}>{v}</Text></Pressable>)}</View>:null}
      {!!sendError && chat && <View accessibilityRole="alert" style={[s.error, { marginHorizontal: 14, marginBottom: 6 }]}><Icon name="warn" color={C.bad} size={17}/><Text style={[txt(13, 500, C.bad), s.flex]}>{sendError}</Text><Pressable accessibilityLabel="Fechar aviso" accessibilityRole="button" onPress={() => setSendError(null)}><Icon name="close" size={18}/></Pressable></View>}
      <View pointerEvents="box-none" style={{minHeight:(chat?62:64)+7,marginBottom:keyboard?8:12,justifyContent:'center',flexShrink:0}}><Animated.View testID="community-island" pointerEvents={overlay||chargePay?'none':'auto'} accessibilityElementsHidden={overlay} importantForAccessibility={overlay?'no-hide-descendants':'auto'} style={[s.dock,dockStyle,payDock,{opacity:overlay?0:1}]}>
        {chargePay?<View testID="payment-bottom-status" accessibilityLiveRegion="polite" style={{height:48,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:7,paddingHorizontal:9}}><Mark size={20} color={C.accent}/><Text numberOfLines={1} style={{...txt(12,500,C.paper),flexShrink:1}}>{feedback?.kind==='payment'?feedback.phase==='success'?'Pagamento confirmado':feedback.phase==='declined'||feedback.phase==='error'||feedback.phase==='cancelled'?'Não concluído':'A processar':'Pagamento'}</Text></View>:topExpanded?<Pressable testID="community-notice-return" accessibilityRole="button" accessibilityLabel="Recolher notificações" onPress={()=>{setTopExpanded(false);setCollapseSignal(v=>v+1);}} style={{height:48,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:8}}><Mark size={19} color={C.accent}/><Text style={txt(12,500,C.paper)}>Voltar à {chat?'conversa':'comunidade'}</Text><Icon name="close" size={16} color={C.dkMuted}/></Pressable>:<><Animated.View testID="community-menu" pointerEvents={showMenu?'auto':'none'} accessibilityElementsHidden={!showMenu} importantForAccessibility={showMenu?'auto':'no-hide-descendants'} style={[s.menu,menuFace]}>
          {inviteMode?<QuickInvite key={chat?.id??'personal'} group={chat?.type==='grupo'?chat.id:undefined} onClose={()=>{setInviteMode(false);setExpanded(false)}}/>:chargeMode&&chat?.type==='grupo'?<GroupChargeComposer id={chat.id} onCancel={()=>{Keyboard.dismiss();setChargeMode(false);setInviteMode(false);}} onCreated={()=>{setChargeMode(false);setInviteMode(false);setExpanded(false);Keyboard.dismiss();messages.reload();conv.reload();groupDetail.reload();}}/>:<ScrollView style={{flex:1}} onContentSizeChange={(_,h)=>setMenuContentH(h)} contentContainerStyle={{gap:12,paddingBottom:8}} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            {
             !chat?<><Text style={s.menuLabel}>NAVEGAÇÃO GERAL</Text><View style={{flexDirection:"row",gap:5}}>{[{label:"Início",icon:"home"},{label:"Competir",icon:"compete"},{label:"Perfil",icon:"profile"}].map(a=><Pressable key={a.label} accessibilityRole="button" accessibilityLabel={"Ir para "+a.label} onPress={press(()=>{setExpanded(false);router.navigate((a.label==="Início"?"/inicio":a.label==="Competir"?"/competir":"/perfil")as never);})} style={{flex:1,alignItems:"center",gap:4,backgroundColor:C.dk2,borderRadius:14,paddingVertical:10}}><Icon name={a.icon as IconName} size={19} color={C.accent}/><Text style={txt(11,500,C.paper)}>{a.label}</Text></Pressable>)}</View><Text style={[s.menuLabel,{marginTop:6}]}>EXPLORAR E CRIAR</Text></>:<Text style={s.menuLabel}>GESTÃO DO GRUPO</Text>
            }
            {chat?.type==='grupo'?<View style={{flexDirection:'row',flexWrap:'wrap',gap:7}}>
             {actions.map(a=><Pressable accessibilityRole="button" accessibilityLabel={a.label} key={a.label} onPress={press(()=>onChoose(a))} style={({pressed})=>[s.actionTile,pressed&&{backgroundColor:C.dk3}]}><View style={s.actionIcon}><Icon name={a.icon} color={C.accent} size={20}/></View><Text style={txt(13,600,C.paper)} numberOfLines={2}>{a.label}</Text><Text style={txt(10,400,C.dkMuted)} numberOfLines={2}>{a.desc}</Text></Pressable>)}
            </View>:actions.map(a=><Pressable accessibilityRole="button" key={a.label} onPress={press(()=>onChoose(a))} style={({pressed})=>[s.actionRow,pressed&&{backgroundColor:C.dk3}]}><View style={s.actionIcon}><Icon name={a.icon} color={C.accent} size={21}/></View><View style={s.flex}><Text style={txt(14,500,C.paper)}>{a.label}</Text><Text style={txt(11,400,C.dkMuted)} numberOfLines={1}>{a.desc}</Text></View><Icon name="chevron" size={16} color={C.dkMuted}/></Pressable>)}
          </ScrollView>}
        </Animated.View>
        <View style={[s.dockBase,{height:baseH}]}>
          <Animated.View pointerEvents={chat?'none':'auto'} importantForAccessibility={chat?'no-hide-descendants':'yes'} accessibilityElementsHidden={!!chat} style={[StyleSheet.absoluteFill,navFace]}>
            <View style={s.dockNav}>
             {([{id:'feed',icon:'list',label:'Feed'},{id:'messages',icon:'message',label:'Conversas'},{id:'groups',icon:'community',label:'Grupos'}] as SectionChoice[]).map(item=>{const active=section===item.id;return <Pressable key={item.id} accessibilityRole="button" accessibilityLabel={'Abrir '+item.label} accessibilityState={{selected:active}} onPress={press(()=>chooseSection(item.id))} style={[s.dockTab,active&&s.dockTabActive]}><View><Icon name={item.icon} color={active?C.paper:C.dkMuted} size={20}/>{item.id==='messages'&&unread>0?<View style={s.dockDot}/>:null}</View><Text numberOfLines={1} style={txt(10,active?600:400,active?C.paper:C.dkMuted)}>{item.label}</Text></Pressable>})}
             <Pressable testID="community-menu-toggle" accessibilityRole="button" accessibilityLabel={expanded?'Recolher opções da Comunidade':'Expandir opções da Comunidade'} accessibilityState={{expanded}} onPress={press(toggleMore)} style={[s.dockTab,s.moreTab]}><Icon name={expanded?'down':'more'} color={C.accent} size={22}/><Text style={txt(10,500,C.dkMuted)}>Mais</Text></Pressable>
            </View>
          </Animated.View>
          <Animated.View testID="community-composer" pointerEvents={chat?'auto':'none'} accessibilityElementsHidden={!chat} importantForAccessibility={chat?'auto':'no-hide-descendants'} style={[s.composer,chatFace]}>
            {chat?.type==='grupo'?<Pressable accessibilityRole="button" accessibilityLabel={expanded?'Fechar ações do grupo':'Ações do grupo'} onPress={press(toggleMore)} style={s.composerButton}><Icon name={expanded?'close':'plus'} color={C.accent} size={23}/></Pressable>:null}
            {chargeMode||inviteMode?<Pressable accessibilityRole="button" accessibilityLabel="Voltar ao chat" onPress={()=>{Keyboard.dismiss();setChargeMode(false);setInviteMode(false);setExpanded(false);}} style={{flex:1,paddingVertical:10}}><Text style={txt(14,500,C.paper)}>Voltar ao chat</Text></Pressable>:<><TextInput ref={inputRef} testID="community-message-input" accessibilityLabel="Escrever mensagem" value={draft} onChangeText={changeDraft} placeholder="Escreve uma mensagem" placeholderTextColor={C.dkMuted} maxLength={2000} editable={!!chat&&!chargeMode&&!sending&&!messages.error} multiline returnKeyType="default" style={[s.messageInput,Platform.OS==='web'?{outlineStyle:'none'} as any:null]}/>
            <Pressable testID="community-send" accessibilityRole="button" accessibilityLabel="Enviar mensagem" accessibilityState={{disabled:!canSend,busy:sending}} disabled={!canSend} onPress={()=>void send()} style={[s.send,{opacity:canSend?1:.48}]}><Icon name={sending?'clock':'send'} color={C.ink} size={22}/></Pressable></>}
          </Animated.View>
        </View></>}
      </Animated.View></View>
    </View>
  </KeyboardAvoidingView></ChargeIslandContext.Provider></PaymentIslandContext.Provider>;
}

function QuickInvite({group,onClose}:{group?:string;onClose:()=>void}){
 const data=useApi<any>(group?'/grupos/'+group:'/convites/meu'),page=useApi<any>(group?'/grupos/'+group+'/pagina':null);
 const [copied,setCopied]=useState(false),[failure,setFailure]=useState('');
 const code=group?data.data?.codigoConvite:data.data?.codigo;
 const link=group?(code?(typeof page.data?.link==='string'&&/^https?:\/\//i.test(page.data.link)?page.data.link:'https://muntu.ao/g/'+code):''):data.data?.link;
 const title=group?data.data?.nome??'Convidar para o grupo':'Convidar amigos';
 const share=async()=>{if(!link)return;try{await shareText('Corre comigo no MUNTU RUN · '+title+' · '+link+(code?' · '+code:''))}catch(e){setFailure('Não foi possível partilhar.')}};
 return <View testID="community-quick-invite" style={{flex:1,minHeight:0,gap:8,padding:2}}>
 <View style={{flexDirection:'row',gap:9,alignItems:'center'}}><View style={{width:36,height:36,borderRadius:18,backgroundColor:C.accent,alignItems:'center',justifyContent:'center'}}><Mark size={20} color={C.ink}/></View><View style={{flex:1,minWidth:0}}><Text numberOfLines={1} style={txt(16,600,C.paper)}>{title}</Text><Text style={txt(11,400,C.dkMuted)}>QR · código · link</Text></View><Round icon="close" label="Fechar convite" onPress={onClose} small background={C.dk3}/></View>
 <ScrollView style={{flex:1,minHeight:0}} contentContainerStyle={{gap:8,paddingBottom:5,alignItems:'center'}} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
 {link&&code?<><View style={{padding:8,backgroundColor:C.paper,borderRadius:17}}><QR text={link} size={126}/></View><Text selectable style={{...txt(23,500,C.paper),letterSpacing:3}}>{code}</Text><Text style={txt(11,400,C.dkMuted)}>Lê o QR ou partilha o código.</Text></>:<Text style={txt(12,400,C.dkMuted)}>{data.error?'Não foi possível consultar o convite.':data.loading?'A carregar o convite…':'Não há código disponível para esta conta.'}</Text>}
 {!!failure?<Text accessibilityRole="alert" style={txt(12,500,C.badDk)}>{failure}</Text>:null}
 <Pressable accessibilityRole="button" onPress={()=>nav(group?'/grupo-convidar?id='+group:'/convidar')} style={{padding:8}}><Text style={txt(12,500,C.accent)}>{group?'Escolher atletas':'Aceitar outro convite'}</Text></Pressable>
 </ScrollView>
 {link?<View style={{flexDirection:'row',gap:7}}><Pressable accessibilityRole="button" onPress={async()=>{try{await Clipboard.setStringAsync(link);setCopied(true);haptic('success')}catch(e){setFailure('Não foi possível copiar.')}}} style={{flex:1,minHeight:44,borderRadius:22,backgroundColor:C.dk3,alignItems:'center',justifyContent:'center'}}><Text style={txt(13,500,C.paper)}>{copied?'Copiado':'Copiar link'}</Text></Pressable><Pressable accessibilityRole="button" onPress={()=>void share()} style={{flex:1,minHeight:44,borderRadius:22,backgroundColor:C.accent,alignItems:'center',justifyContent:'center'}}><Text style={txt(13,600,C.ink)}>Partilhar</Text></Pressable></View>:null}
 </View>
}
const s = StyleSheet.create({
  workspace: { flex: 1, backgroundColor: C.paper },
  flex: { flex: 1, minWidth: 0, gap: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  head: { paddingHorizontal: 16, paddingTop: 1, paddingBottom: 9, gap: 8, flexShrink:0 },
  kicker: { ...type(10, 600, .18, true), color: C.muted },
  liveDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: C.accent },
  title: { ...type(28, 600, -.045), color: C.ink, lineHeight: 32 },
  newPost:{width:44,height:44,borderRadius:22,backgroundColor:C.ink,alignItems:'center',justifyContent:'center'},
  subtitle: { ...type(13), color: C.muted, lineHeight: 18 },
  notify: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: C.sand, marginBottom: 2 },
  notificationDot: { position: 'absolute', right: 9, top: 8, width: 8, height: 8, backgroundColor: C.accent, borderRadius: 4, borderWidth: 1, borderColor: C.paper },
  search: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: C.sand, borderRadius: 16, paddingHorizontal: 13, height: 46 },
  searchInput: { flex: 1, minWidth: 0, height: 44, ...type(14), color: C.ink },
  body: { paddingHorizontal: 16, paddingTop: 5, paddingBottom: 18, gap: 19 },
  section: { gap: 8 },
  sectionHeading: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 12, paddingBottom: 3 },
  sectionTitle: { ...type(21, 500, -.025), color: C.ink, flexShrink: 1 },
  meta: { ...type(11, 500), color: C.muted },
  feedCard:{borderWidth:1,borderColor:C.line,borderRadius:22,padding:12,gap:10,backgroundColor:C.sand},
  feedMetrics:{flexDirection:'row',alignItems:'center',gap:10,borderRadius:15,padding:10,backgroundColor:C.paper},
  listRow: { minHeight: 68, paddingHorizontal: 9,paddingVertical:7, borderRadius: 13, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: C.line, backgroundColor:C.paper, flexDirection: 'row', alignItems: 'center', gap: 11 },
  smallIcon: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  round: { borderRadius: 26, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  badge: { minWidth: 21, height: 21, paddingHorizontal: 5, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: C.accent },
  badgeText: { ...type(10, 600), color: C.ink },
  groupChat: { width: 44, height: 44, borderRadius: 22, backgroundColor: C.sand, alignItems: 'center', justifyContent: 'center' },
  blank: { borderRadius: 20, borderWidth: 1, borderColor: C.line, padding: 18, alignItems: 'flex-start', gap: 9, maxWidth: '100%' },
  blankTitle: { ...type(16, 500), color: C.ink },
  blankDescription: { ...type(13), color: C.muted, lineHeight: 19 },
  whiteButton: { flexDirection: 'row', alignItems: 'center', minHeight: 42, borderRadius: 20, paddingHorizontal: 12, backgroundColor: C.sand, gap: 8 },
  error: { borderRadius: 14, backgroundColor: C.badBg, padding: 12, flexDirection: 'row', alignItems: 'center', gap: 10 },
  chatHeader: { flexShrink:0, flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 12, paddingBottom: 7, borderBottomWidth: 1, borderColor: C.line },
  chatCanvas:{flex:1,backgroundColor:'#f4f1ea',overflow:'hidden'},
  timeline: { paddingHorizontal: 12, paddingTop: 7, paddingBottom: 14, gap: 3, flexGrow: 1, justifyContent: 'flex-end' },
  date: { alignSelf: 'center', backgroundColor: C.sand, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 5, marginVertical: 9 },
  messageRow:{flexDirection:'row',alignItems:'flex-end',gap:8},
  systemMessage:{alignSelf:'center',flexDirection:'row',alignItems:'center',gap:5,backgroundColor:C.sand,paddingHorizontal:11,paddingVertical:8,borderRadius:12,maxWidth:'90%'},
  bubble: { maxWidth: '80%', borderRadius: 19, paddingHorizontal: 13, paddingVertical: 9, gap: 4 },
  bubbleMe: { alignSelf: 'flex-end', backgroundColor: C.ink, borderBottomRightRadius: 5 },
  bubbleOther: { alignSelf: 'flex-start', backgroundColor: C.sand, borderBottomLeftRadius: 5 },
  dock: {alignSelf:'center',backgroundColor:C.ink,justifyContent:'flex-end',overflow:'hidden',marginTop:7,elevation:8,shadowColor:C.ink,shadowOpacity:.24,shadowRadius:16,shadowOffset:{width:0,height:6}},
  dockBase:{height:68,justifyContent:'center'},
  dockNav:{flex:1,flexDirection:'row',alignItems:'center',gap:3,paddingHorizontal:7},
  dockTab:{flex:1,minWidth:0,height:54,alignItems:'center',justifyContent:'center',gap:4,borderRadius:22},
  dockTabActive:{backgroundColor:C.earth},
  dockDot:{position:'absolute',width:7,height:7,borderRadius:4,backgroundColor:C.accent,right:-3,top:-2,borderWidth:1,borderColor:C.ink},
  moreTab:{flex:.8},
  commandRow:{flex:1,flexDirection:'row',alignItems:'center',paddingLeft:12,paddingRight:8,gap:10},
  brandGlyph:{width:46,height:46,borderRadius:23,backgroundColor:C.accent,alignItems:'center',justifyContent:'center'},
  commandCopy:{flex:1,minWidth:0,gap:2},
  commandTitle:{...type(16,500),color:C.paper},
  commandSub:{...type(11),color:C.dkMuted},
  chevron:{width:44,height:44,borderRadius:22,backgroundColor:C.dk2,alignItems:'center',justifyContent:'center'},
  menu:{flex:1,minHeight:0,paddingHorizontal:13,paddingTop:13,paddingBottom:3},
  menuLabel:{...type(10,600,.2,true),color:C.dkMuted,paddingHorizontal:2,paddingBottom:2},
  sectionButton:{minHeight:60,flexDirection:'row',alignItems:'center',gap:10,borderRadius:17,borderWidth:1,borderColor:C.dkLine,backgroundColor:C.dk2,padding:9},

  actionTile:{flexBasis:'46%',flexGrow:1,backgroundColor:C.dk2,borderWidth:1,borderColor:C.dkLine,borderRadius:20,padding:13,gap:7,minHeight:104},
  actionRow: { minHeight: 53, borderRadius: 16, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, gap: 10, backgroundColor: C.dk2 },
  actionIcon: { width: 37, height: 37, borderRadius: 19, backgroundColor: C.dk3, alignItems: 'center', justifyContent: 'center' },
  composer: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 10 },
  composerButton: { width: 43, height: 43, borderRadius: 22, backgroundColor: C.dk3, alignItems: 'center', justifyContent: 'center' },
  messageInput: { flex: 1, minWidth: 0, maxHeight: 48, minHeight: 46, borderRadius: 23, backgroundColor: C.dk2, paddingHorizontal: 13, paddingTop: 11, paddingBottom: 9, ...type(14), lineHeight: 20, color: C.paper },
  send: { width: 45, height: 45, borderRadius: 24, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
});
