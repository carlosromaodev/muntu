import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BackHandler, Keyboard, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, KeyboardAvoidingView, useWindowDimensions } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon, IconName } from '../brand';
import { C, type } from '../theme';
import { useFrame } from '../responsive';
import { haptic } from '../motion';
import { Face } from '../ui';
import { Bubble, Msg } from '../kit';
import { useSession } from '../lib/api';
import { useApi } from '../lib/query';
import { dmKey, patchMember, sendMessage, useMessages, useRoom } from '../lib/rooms';
import { useCommunityUI } from '../lib/community-ui';
import { when } from '../lib/fmt';

type Section = 'all' | 'messages' | 'groups';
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
    style={({ pressed }) => [s.listRow, unread > 0 && { borderColor: C.lineStrong }, pressed && { backgroundColor: C.sand }]}>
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
      <SmallIcon icon="community" />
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

function MessageTimeline({ items, onAction, loading, error, retry }: { items: Msg[]; onAction: (m: Msg, a: string) => void; loading: boolean; error?: string; retry: () => void }) {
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
  return <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" style={{ flex: 1 }} contentContainerStyle={[s.timeline, !items.length && { justifyContent: 'center' }]} onScroll={e => { const x = e.nativeEvent; atBottom.current = x.contentOffset.y + x.layoutMeasurement.height >= x.contentSize.height - 100; }} scrollEventThrottle={80}>
    {error ? <LoadError label={error} retry={retry} /> : null}
    {!items.length && !error && <Blank icon="chat" title={loading ? 'A abrir conversa…' : 'Uma corrida começa com um passo.'} description={loading ? 'A sincronizar as mensagens.' : 'Dá início à conversa. Escreve a primeira mensagem.'} />}
    {items.map((m, i) => {
      const before = items[i - 1];
      const date = m.em ? new Date(m.em).toLocaleDateString('pt-PT') : '';
      const oldDate = before?.em ? new Date(before.em).toLocaleDateString('pt-PT') : '';
      const same = !!before && before.eu === m.eu && before.nome === m.nome && date === oldDate;
      return <View key={m.id} style={{ gap: 4 }}>
        {date !== oldDate && date ? <View style={s.date}><Text style={txt(11, 500, C.muted)}>{date}</Text></View> : null}
        {m.tipo === 'texto' || m.tipo === 'sistema' ? (
          <View style={[s.bubble, m.eu ? s.bubbleMe : s.bubbleOther, { marginTop: same ? 0 : 4 }]}>
            {!same && !m.eu && <Text style={txt(11, 600, C.earth)}>{m.nome}</Text>}
            <Text style={txt(15, 400, m.eu ? C.paper : C.ink)} selectable>{m.texto}</Text>
            <Text style={[txt(10, 400, m.eu ? C.dkMuted : C.muted), { alignSelf: 'flex-end' }]}>{m.em ? new Date(m.em).toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' }) : ''}</Text>
          </View>
        ) : <View style={{ borderRadius: 18, overflow: 'hidden', borderColor: C.line, borderWidth: 1 }}><Bubble m={m} onAction={onAction} /></View>}
      </View>;
    })}
  </ScrollView>;
}

function ActionList({ actions, onChoose, height }: { actions: QuickAction[]; onChoose: (action: QuickAction) => void; height: number }) {
  return <ScrollView style={{ maxHeight: height }} contentContainerStyle={{ paddingVertical: 5, paddingHorizontal: 7, gap: 4 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator>
    {actions.map(a => <Pressable accessibilityRole="button" key={a.label} onPress={press(() => onChoose(a))} style={({ pressed }) => [s.actionRow, pressed && { backgroundColor: C.dk3 }]}>
      <View style={s.actionIcon}><Icon name={a.icon} color={C.accent} size={21} /></View>
      <View style={s.flex}><Text style={txt(14, 500, C.paper)}>{a.label}</Text><Text style={txt(11, 400, C.dkMuted)} numberOfLines={1}>{a.desc}</Text></View><Icon name="chevron" size={16} color={C.dkMuted} />
    </Pressable>)}
  </ScrollView>;
}
function NavButton({ icon, label, selected, onPress }: { icon: IconName; label: string; selected?: boolean; onPress: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected }} onPress={press(onPress)} style={({ pressed }) => [s.navButton, { backgroundColor: selected ? C.dk3 : 'transparent', opacity: pressed ? .65 : 1 }]}>
    <Icon name={icon} color={selected ? C.accent : C.dkMuted} size={20} />
    <Text style={txt(10, 500, selected ? C.paper : C.dkMuted)} numberOfLines={1} adjustsFontSizeToFit>{label}</Text>
  </Pressable>;
}

/** Uma única superfície para a comunidade. A mesma ilha é o comando da lista
 * e o compositor: nenhuma navegação de pilha entre as conversas da comunidade. */
export function CommunityWorkspace() {
  const ins = useSafeAreaInsets(), frame = useFrame(), win = useWindowDimensions(), reduce = useReducedMotion();
  const userId = useSession(x => x.userId);
  const params = useLocalSearchParams<{ com?: string; grupo?: string; sala?: string; section?: string }>();
  const [focused, setFocused] = useState(true), [section, setSection] = useState<Section>('all'), [chat, setChat] = useState<Chat | null>(null);
  const [expanded, setExpanded] = useState(false), [search, setSearch] = useState(''), [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false), [sendError, setSendError] = useState<string | null>(null), [keyboard, setKeyboard] = useState(false);
  const listScroll = useRef<React.ComponentRef<typeof ScrollView>>(null), listY = useRef(0);
  const drafts = useRef<Record<string, string>>({}), lock = useRef(false), chatRef = useRef<Chat | null>(null), initialParam = useRef<string>('');
  const resetChatUI = useCommunityUI(x => x.setChatOpen);
  const conv = useApi<Conversation[]>('/conversas');
  const groups = useApi<Group[]>('/grupos');
  const home = useApi<{ avisosPorLer?: number }>('/eu/inicio');
  const matched = useApi<Person[]>(search.trim().length >= 2 && !chat ? '/atletas?q=' + encodeURIComponent(search.trim()) : null);
  const unread = (conv.data ?? []).reduce((sum, c) => sum + count(c.porLer), 0);
  const people = (matched.data ?? []).filter(p => p.id !== userId);
  const groupDetail = useApi<{ nome: string; membros: number }>(chat?.type === 'grupo' && focused ? '/grupos/' + chat.id : null);
  const athlete = useApi<Person>(chat?.type === 'dm' && focused ? '/atletas/' + chat.id : null);
  const room = useRoom(chat?.type === 'sala' && focused ? chat.id : null);
  const messages = useMessages(chat && focused ? chat.key : null, 4000);
  const messagesFor = useRef('');
  if (chat && messagesFor.current !== chat.key && !messages.data) messagesFor.current = chat.key;
  const messageItems = useMemo(() => {
    const items = messagesFor.current === chat?.key ? messages.data ?? [] : [];
    return items.map((x: Msg) => (chat?.type === 'sala' && x.tipo === 'proposta' && !x.eu && room.data && !room.data.gerir && room.data.estado === 'aberta' ? { ...x, dados: { ...x.dados, accoes: ['Aceitar'] } } : x));
  }, [chat?.key, messages.data, room.data]);
  useFocusEffect(useCallback(() => {
    setFocused(true);
    const interval = setInterval(conv.reload, 10000);
    return () => { clearInterval(interval); setFocused(false); resetChatUI(false); };
  }, [conv.reload, resetChatUI]));
  useEffect(() => { resetChatUI(focused && !!chat); return () => resetChatUI(false); }, [focused, !!chat, resetChatUI]);
  useEffect(() => { setChat(null); chatRef.current = null; setDraft(''); drafts.current = {}; setExpanded(false); setSendError(null); initialParam.current = ''; }, [userId]);
  useEffect(() => {
    const a = Keyboard.addListener('keyboardDidShow', () => { setKeyboard(true); setExpanded(false); });
    const b = Keyboard.addListener('keyboardDidHide', () => setKeyboard(false));
    return () => { a.remove(); b.remove(); };
  }, []);

  const open = useCallback((target: Chat) => {
    if (!isId(target.id) || lock.current) return;
    Keyboard.dismiss(); setExpanded(false); setSendError(null); setDraft(drafts.current[target.key] ?? '');
    chatRef.current = target; setChat(target); messagesFor.current = '';
  }, []);
  useEffect(() => {
    const { com, grupo, sala } = params;
    if (params.section === 'messages' && !chat) { setSection('messages'); router.setParams({ section: undefined }); }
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
    Keyboard.dismiss(); setExpanded(false); setChat(null); chatRef.current = null; setSendError(null); conv.reload();
  }, [conv.reload]);
  useFocusEffect(useCallback(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (expanded) { setExpanded(false); return true; }
      if (chat) { closeChat(); return true; }
      return false;
    });
    return () => sub.remove();
  }, [chat, closeChat, expanded]));
  const changeDraft = (next: string) => { setDraft(next); if (chat) drafts.current[chat.key] = next; };
  const send = async () => {
    const target = chatRef.current, text = draft.trim();
    if (!target || !text || text.length > 2000 || lock.current || messages.error) return;
    lock.current = true; setSending(true); setSendError(null);
    try {
      await sendMessage(target.key, { texto: text });
      if (chatRef.current?.key === target.key && useSession.getState().userId === userId) {
        // Não inventamos um balão: só mensagens devolvidas pelo servidor.
        if (drafts.current[target.key]?.trim() === text) { drafts.current[target.key] = ''; setDraft(''); }
        messages.reload(); conv.reload(); haptic('success');
      }
    } catch (e) {
      setSendError(e instanceof Error ? e.message : 'Não foi possível enviar. A tua mensagem foi guardada neste campo.');
    } finally { lock.current = false; setSending(false); }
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
  const chooseSection = (next: Section) => { listY.current = 0; listScroll.current?.scrollTo({ y: 0, animated: false }); Keyboard.dismiss(); setSection(next); setExpanded(false); setSearch(''); };
  const actions: QuickAction[] = chat?.type === 'grupo' ? [
    { icon: 'calendar', label: 'Marcar corrida', desc: 'Combinar uma sessão com o grupo', href: '/corrida-grupo?criar=1&grupo=' + chat.id },
    { icon: 'wallet', label: 'Criar cobrança', desc: 'Organizar uma cobrança do grupo', href: '/grupo-cobrar?id=' + chat.id },
    { icon: 'warn', label: 'Alerta ao grupo', desc: 'Enviar um aviso importante', href: '/grupo-alerta?id=' + chat.id },
    { icon: 'flag', label: 'Desafiar outro grupo', desc: 'Grupo vs Grupo', href: '/gvg' },
  ] : chat ? [] : [
    { icon: 'list', label: 'Feed', desc: 'Partilhas e corridas dos amigos', href: '/feed' },
    { icon: 'search', label: 'Encontrar atletas', desc: 'Procurar e seguir corredores', href: '/atleta' },
    { icon: 'calendar', label: 'Eventos', desc: 'Corridas da cidade', href: '/eventos' },
    { icon: 'bell', label: 'Notificações', desc: count(home.data?.avisosPorLer) ? count(home.data?.avisosPorLer) + ' por ler' : 'Todos os avisos', href: '/notificacoes' },
    { icon: 'pin', label: 'Perto de ti', desc: 'Percursos próximos', href: '/perto' },
    { icon: 'community', label: 'Explorar grupos', desc: 'Encontrar a tua equipa', href: '/grupos-explorar' },
    { icon: 'plus', label: 'Criar grupo', desc: 'Reunir a tua comunidade', href: '/grupo-novo' },
    { icon: 'qr', label: 'Convidar por QR', desc: 'Partilhar o teu convite', href: '/convidar' },
  ];
  const toggleMore = () => { Keyboard.dismiss(); setExpanded(v => !v); };
  const onChoose = (action: QuickAction) => { setExpanded(false); if (action.run) action.run(); else if (action.href) nav(action.href); };

  const targetW = Math.max(244, frame.width - (chat ? 24 : 32));
  const actionSpace = Math.max(65, Math.min(chat ? 226 : 290, win.height * .34));
  const targetH = (chat ? 66 : 72) + (expanded && actions.length ? actionSpace + 8 : 0);
  const dw = useSharedValue(targetW), dh = useSharedValue(targetH), dr = useSharedValue(chat ? 29 : 34);
  const reveal = useSharedValue(chat ? 1 : 0);
  useEffect(() => {
    const move = (value: number) => reduce ? value : withSpring(value, spring);
    dw.value = move(targetW); dh.value = move(targetH); dr.value = move(expanded ? 27 : chat ? 29 : 34);
    reveal.value = reduce ? (chat ? 1 : 0) : withTiming(chat ? 1 : 0, { duration: 180 });
  }, [targetW, targetH, !!chat, expanded, reduce, dw, dh, dr, reveal]);
  const dockStyle = useAnimatedStyle(() => ({ width: dw.value, height: dh.value, borderRadius: dr.value }));
  const navFace = useAnimatedStyle(() => ({ opacity: 1 - reveal.value, transform: [{ translateY: reveal.value * 8 }] }));
  const chatFace = useAnimatedStyle(() => ({ opacity: reveal.value, transform: [{ translateY: (1 - reveal.value) * 8 }] }));
  const chatTitle = chat?.type === 'dm' ? athlete.data?.nome ?? chat.title : chat?.type === 'grupo' ? groupDetail.data?.nome ?? chat.title : room.data?.titulo ?? chat?.title;
  const chatSubtitle = chat?.type === 'dm' ? athlete.data?.utilizador ? '@' + athlete.data.utilizador : 'Mensagem privada' : chat?.type === 'grupo' ? groupDetail.data ? groupDetail.data.membros + ' membros' : 'Chat do grupo' : room.data ? room.data.membros.length + ' na sala' : 'Conversa da sala';
  const details = chat?.type === 'dm' ? '/atleta?id=' + chat.id : chat?.type === 'grupo' ? '/grupo?id=' + chat.id : chat ? '/sala?id=' + chat.id : '';
  const canSend = !!chat && !messages.error && !sending && !!draft.trim() && draft.trim().length <= 2000;
  return <KeyboardAvoidingView testID="community-workspace" style={s.workspace} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <View style={{ flex: 1, paddingTop: ins.top + 12 }}>
      {chat ? (
        <View key={'head-' + chat.key} style={s.chatHeader}>
          <Round icon="chevron" label="Voltar às conversas" onPress={closeChat} background={C.sand} reverse />
          {chat.type === 'dm' ? <Face size={42} name={chatTitle} uri={athlete.data?.foto ?? chat.photo} color={athlete.data?.cor ?? chat.color} /> : <SmallIcon icon={chat.type === 'grupo' ? 'community' : 'flag'} />}
          <View style={s.flex}><Text style={txt(18, 600)} numberOfLines={1}>{chatTitle}</Text><Text style={txt(11, 400, C.muted)} numberOfLines={1}>{chatSubtitle}</Text></View>
          <Round icon="more" label={chat.type === 'dm' ? 'Ver perfil' : chat.type === 'grupo' ? 'Ver grupo' : 'Ver sala'} background={C.sand} onPress={() => nav(details)} small />
        </View>
      ) : (
        <View style={s.head}>
          <View style={s.row}><View style={s.liveDot}/><Text style={s.kicker}>MUNTU RUN · COMUNIDADE</Text></View>
          <View style={[s.row, { alignItems: 'flex-end', justifyContent: 'space-between', gap: 10 }]}>
            <View style={s.flex}><Text style={s.title}>Comunidade</Text><Text style={s.subtitle}>{section === 'groups' ? 'A tua equipa, as tuas corridas.' : section === 'messages' ? 'As tuas conversas num só lugar.' : 'Corre acompanhado. Fica conectado.'}</Text></View>
            <Pressable accessibilityRole="button" accessibilityLabel="Notificações" onPress={press(() => nav('/notificacoes'))} style={s.notify}><Icon name="bell" size={21}/>{count(home.data?.avisosPorLer) > 0 && <View style={s.notificationDot}/>}</Pressable>
          </View>
          <View style={s.search}><Icon name="search" size={19} color={C.muted}/><TextInput testID="community-search" accessibilityLabel="Procurar conversas, grupos e atletas" value={search} onChangeText={setSearch} placeholder="Conversas, grupos ou atletas" placeholderTextColor={C.faint} returnKeyType="search" style={[s.searchInput, Platform.OS === 'web' ? { outlineStyle: 'none' } as any : null]}/>{!!search && <Pressable accessibilityRole="button" accessibilityLabel="Limpar procura" onPress={() => setSearch('')} style={{ padding: 6 }}><Icon name="close" size={17}/></Pressable>}</View>
        </View>
      )}
      <View style={{ flex: 1, minHeight: 0 }}>
        {chat ? <MessageTimeline key={chat.key} items={messageItems} loading={messages.loading} error={messages.error?.message} retry={messages.reload} onAction={accept} /> : (
          <ScrollView ref={listScroll} onScroll={e => { listY.current = e.nativeEvent.contentOffset.y; }} scrollEventThrottle={80} keyboardShouldPersistTaps="handled" contentContainerStyle={s.body} showsVerticalScrollIndicator={false}>
            {section !== 'groups' && <View style={s.section}><SectionHeader title="Conversas" meta={unread ? unread + ' por ler' : allConversations.length + ' ' + plural(allConversations.length, 'conversa', 'conversas')}/>
              {conv.error ? <LoadError label={conv.error.message} retry={conv.reload}/> : null}
              {filteredConv.map(c => <ConversationRow key={c.chave} c={c} onPress={() => openConversation(c)}/>)}
              {!filteredConv.length && !conv.error ? <Blank icon="message" title={conv.loading ? 'A carregar conversas…' : q ? 'Nenhuma conversa encontrada' : 'Ainda sem conversas'} description={q ? 'Experimenta procurar por outro nome.' : 'Procura alguém para combinar a próxima corrida.'}/> : null}
            </View>}
            {section !== 'messages' && <View style={s.section}><SectionHeader title="Os teus grupos" meta={groups.data ? String(groups.data.length) : undefined}/>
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
          </ScrollView>
        )}
      </View>
      {!!sendError && chat && <View accessibilityRole="alert" style={[s.error, { marginHorizontal: 14, marginBottom: 6 }]}><Icon name="warn" color={C.bad} size={17}/><Text style={[txt(13, 500, C.bad), s.flex]}>{sendError}</Text><Pressable accessibilityLabel="Fechar aviso" accessibilityRole="button" onPress={() => setSendError(null)}><Icon name="close" size={18}/></Pressable></View>}
      <Animated.View testID="community-island" style={[s.dock, dockStyle, { marginBottom: chat ? (keyboard ? 8 : 12) : 12 }]}>
        {expanded && actions.length > 0 && <View style={{ marginHorizontal: 6, paddingTop: 4, flex: 1, minHeight: 0 }}>
          <ActionList actions={actions} onChoose={onChoose} height={actionSpace}/>
        </View>}
        <View style={{ height: chat ? 66 : 72, justifyContent: 'center' }}>
          <Animated.View pointerEvents={chat ? 'none' : 'auto'} importantForAccessibility={chat ? 'no-hide-descendants' : 'yes'} accessibilityElementsHidden={!!chat} style={[s.navRow, navFace]}>
            <NavButton icon="grid" label="Tudo" selected={section === 'all' && !expanded} onPress={() => chooseSection('all')} />
            <NavButton icon="message" label="Conversas" selected={section === 'messages' && !expanded} onPress={() => chooseSection('messages')} />
            <NavButton icon="community" label="Grupos" selected={section === 'groups' && !expanded} onPress={() => chooseSection('groups')} />
            <NavButton icon={expanded ? 'close' : 'more'} label={expanded ? 'Fechar' : 'Mais'} selected={expanded} onPress={toggleMore} />
          </Animated.View>
          {chat && <Animated.View testID="community-composer" style={[s.composer, chatFace]}>
            {actions.length > 0 ? <Pressable accessibilityRole="button" accessibilityLabel={expanded ? 'Fechar ações do grupo' : 'Ações do grupo'} onPress={press(toggleMore)} style={s.composerButton}><Icon name={expanded ? 'close' : 'plus'} color={C.paper} size={21}/></Pressable> : null}
            <TextInput testID="community-message-input" accessibilityLabel="Escrever mensagem" value={draft} onChangeText={changeDraft} placeholder="Escreve uma mensagem" placeholderTextColor={C.dkMuted} maxLength={2000} editable={!sending && !messages.error} multiline returnKeyType="default" style={[s.messageInput, Platform.OS === 'web' ? { outlineStyle: 'none' } as any : null]}/>
            <Pressable testID="community-send" accessibilityRole="button" accessibilityLabel="Enviar mensagem" accessibilityState={{ disabled: !canSend, busy: sending }} disabled={!canSend} onPress={() => void send()} style={[s.send, { opacity: canSend ? 1 : .48 }]}>
              <Icon name={sending ? 'clock' : 'send'} color={C.ink} size={22}/>
            </Pressable>
          </Animated.View>}
        </View>
      </Animated.View>
    </View>
  </KeyboardAvoidingView>;
}

const s = StyleSheet.create({
  workspace: { flex: 1, backgroundColor: C.paper },
  flex: { flex: 1, minWidth: 0, gap: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  head: { paddingHorizontal: 20, paddingBottom: 14, gap: 14 },
  kicker: { ...type(10, 600, .18, true), color: C.muted },
  liveDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: C.accent },
  title: { ...type(34, 500, -.04), color: C.ink, lineHeight: 40 },
  subtitle: { ...type(13), color: C.muted, lineHeight: 18 },
  notify: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: C.sand, marginBottom: 2 },
  notificationDot: { position: 'absolute', right: 9, top: 8, width: 8, height: 8, backgroundColor: C.accent, borderRadius: 4, borderWidth: 1, borderColor: C.paper },
  search: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: C.sand, borderRadius: 16, paddingHorizontal: 13, height: 46 },
  searchInput: { flex: 1, minWidth: 0, height: 44, ...type(14), color: C.ink },
  body: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 16, gap: 25 },
  section: { gap: 8 },
  sectionHeading: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 12, paddingBottom: 3 },
  sectionTitle: { ...type(21, 500, -.025), color: C.ink, flexShrink: 1 },
  meta: { ...type(11, 500), color: C.muted },
  listRow: { minHeight: 77, padding: 10, borderRadius: 20, borderWidth: 1, borderColor: C.line, backgroundColor: C.paper, flexDirection: 'row', alignItems: 'center', gap: 11 },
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
  chatHeader: { flexDirection: 'row', alignItems: 'center', gap: 9, paddingHorizontal: 13, paddingBottom: 13, borderBottomWidth: 1, borderColor: C.line },
  timeline: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 12, gap: 6, flexGrow: 1, justifyContent: 'flex-end' },
  date: { alignSelf: 'center', backgroundColor: C.sand, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 5, marginVertical: 9 },
  bubble: { maxWidth: '85%', borderRadius: 19, paddingHorizontal: 13, paddingVertical: 9, gap: 4 },
  bubbleMe: { alignSelf: 'flex-end', backgroundColor: C.ink, borderBottomRightRadius: 5 },
  bubbleOther: { alignSelf: 'flex-start', backgroundColor: C.sand, borderBottomLeftRadius: 5 },
  dock: { alignSelf: 'center', backgroundColor: C.ink, justifyContent: 'flex-end', overflow: 'hidden', marginTop: 7 },
  navRow: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, gap: 3 },
  navButton: { flex: 1, minWidth: 0, height: 53, borderRadius: 21, alignItems: 'center', justifyContent: 'center', gap: 4 },
  actionRow: { minHeight: 53, borderRadius: 16, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, gap: 10, backgroundColor: C.dk2 },
  actionIcon: { width: 37, height: 37, borderRadius: 19, backgroundColor: C.dk3, alignItems: 'center', justifyContent: 'center' },
  composer: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 9 },
  composerButton: { width: 39, height: 39, borderRadius: 20, backgroundColor: C.dk3, alignItems: 'center', justifyContent: 'center' },
  messageInput: { flex: 1, minWidth: 0, maxHeight: 48, minHeight: 44, borderRadius: 20, backgroundColor: C.dk2, paddingHorizontal: 13, paddingTop: 11, paddingBottom: 9, ...type(14), lineHeight: 20, color: C.paper },
  send: { width: 45, height: 45, borderRadius: 24, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
});
