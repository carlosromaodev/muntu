import React, { useEffect, useMemo, useState } from 'react';
import { Image, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import Animated, { FadeInDown, useReducedMotion } from 'react-native-reanimated';
import { C, type } from '../theme';
import { Icon, type IconName } from '../brand';
import { haptic } from '../motion';
import { useApi } from '../lib/query';
import { useSession } from '../lib/api';
import { initials } from './group-visual';

export type InvitePerson = { id: string; nome: string; cor?: string | null; foto?: string | null; sub?: string };
export const normalizeInviteName = (x: string) => x.trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

function Avatar({ person, selected, size = 44 }: { person: InvitePerson; selected?: boolean; size?: number }) {
  const [bad, setBad] = useState(false);
  useEffect(() => setBad(false), [person.foto]);
  return <View style={[s.avatar, { width: size, height: size, borderRadius: size / 2, backgroundColor: person.cor || '#656159' }, selected && { borderWidth: 2, borderColor: C.okDk }]}>
    <Text style={[s.initials, { fontSize: Math.max(11, size * .3) }]}>{initials(person.nome)}</Text>
    {person.foto && !bad ? <Image accessibilityIgnoresInvertColors source={{ uri: person.foto }} onError={() => setBad(true)} style={StyleSheet.absoluteFill} /> : null}
  </View>;
}
export function InviteSearch({ value, onChange, placeholder = 'Nome ou @utilizador' }: { value: string; onChange: (value: string) => void; placeholder?: string }) {
  return <View style={s.search}>
    <Icon name="search" color={C.dkMuted} size={19}/>
    <TextInput accessibilityLabel="Procurar convidados" value={value} onChangeText={onChange} placeholder={placeholder} placeholderTextColor={C.dkMuted} returnKeyType="search" style={[Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null, s.input]} />
    {value ? <Pressable accessibilityRole="button" accessibilityLabel="Limpar procura" hitSlop={8} onPress={() => onChange('')}><Icon name="close" color={C.dkMuted} size={18}/></Pressable> : null}
  </View>;
}
export function InviteMethods({ options, value, onChange }: { options: { label: string; icon: IconName }[]; value: number; onChange: (value: number) => void }) {
  return <View style={s.methods}>{options.map((m, i) => <Pressable key={m.label} accessibilityRole="tab" accessibilityState={{ selected: i === value }} onPress={() => { haptic('select'); onChange(i); }} style={[s.method, i === value && s.methodOn]}><Icon name={m.icon} color={i === value ? C.ink : C.dkMuted} size={18}/><Text style={[s.methodLabel, i === value && { color: C.ink }]} numberOfLines={1} adjustsFontSizeToFit>{m.label}</Text></Pressable>)}</View>;
}
export function InviteSection({ children, title = 'Escolhe os convidados', subtitle }: { children: React.ReactNode; title?: string; subtitle?: string }) {
  return <View style={s.panel}>
    <View style={s.head}><View style={s.headIcon}><Icon name="addPerson" color={C.accent} size={24}/></View><View style={s.fill}><Text style={s.heading}>{title}</Text><Text style={s.sub}>{subtitle || 'Seleciona quem vai participar.'}</Text></View></View>
    {children}
  </View>;
}
export function InviteRow({ person, selected = false, disabled = false, onPress, addText, trailing }: { person: InvitePerson; selected?: boolean; disabled?: boolean; onPress: () => void; addText?: string; trailing?: React.ReactNode }) {
  return <Pressable testID={'game-invite-row-' + person.id} accessibilityRole="checkbox" accessibilityLabel={person.nome} accessibilityState={{ checked: selected, disabled }} disabled={disabled} onPress={() => { haptic('select'); onPress(); }} style={({ pressed }) => [s.row, selected && s.rowOn, disabled && { opacity: .5 }, pressed && { opacity: .75 }]}>
    <Avatar person={person} selected={selected}/>
    <View style={s.fill}><Text style={s.name} numberOfLines={2}>{person.nome}</Text>{person.sub ? <Text style={s.sub} numberOfLines={2}>{person.sub}</Text> : null}</View>
    {trailing ?? <View style={[s.circle, selected && s.circleOn]}><Icon name={selected ? 'check' : 'plus'} size={18} color={selected ? C.ink : C.paper}/></View>}
    {addText && !selected ? <Text style={s.actionLabel}>{addText}</Text> : null}
  </Pressable>;
}
export function InviteSelection({ selected, max, unit = 'convidado', onRemove, total = selected.length }: { selected: InvitePerson[]; max?: number; unit?: string; onRemove: (id: string) => void; total?: number }) {
  return <View style={s.summary}>
    <View style={s.summaryHead}><View style={s.fill}><Text style={s.label}>A tua seleção</Text><Text style={s.summaryTitle}>{total ? `${total}${max != null && max < 200 ? `/${max}` : ''} ${unit}${total === 1 ? '' : 's'}` : 'Por escolher'}</Text></View><View style={[s.status, total > 0 && s.statusOn]}><Icon name={total > 0 ? 'check' : 'community'} size={17} color={total > 0 ? C.ink : C.dkMuted}/></View></View>
    {selected.length ? <View style={s.selected}>{selected.map(p => <Pressable key={p.id} accessibilityRole="button" accessibilityLabel={'Retirar ' + p.nome} onPress={() => { haptic('tap'); onRemove(p.id); }} style={s.pill}><Avatar person={p} size={26} selected/><Text style={s.pillLabel} numberOfLines={1}>{p.nome.split(' ')[0]}</Text><Icon name="close" color={C.dkMuted} size={13}/></Pressable>)}</View> : <Text style={s.sub}>Os convidados aparecem aqui antes de confirmares.</Text>}
    {max != null && total >= max ? <Text accessibilityRole="alert" style={s.limit}>Atingiste o limite de vagas. Retira um convidado para adicionar outro.</Text> : null}
  </View>;
}
export function InviteEmpty({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return <View style={s.empty}><Icon name="community" size={28} color={C.dkMuted}/><Text style={[s.sub, { textAlign: 'center' }]}>{message}</Text>{onRetry ? <Pressable accessibilityRole="button" onPress={onRetry} style={s.retry}><Text style={s.actionLabel}>Tentar de novo</Text></Pressable> : null}</View>;
}
/** Searchable picker for game participants or groups. Selection survives changes to search/API results. */
export function InviteCandidatePicker({ people, value, onChange, max = 200, loading, error, retry, title = 'Convidados', subtitle, unit = 'convidado', placeholder, empty, filter, search }: {
  people: InvitePerson[]; value: string[]; onChange: (ids: string[]) => void; max?: number; loading?: boolean; error?: boolean; retry?: () => void; title?: string; subtitle?: string; unit?: string; placeholder?: string; empty?: string; filter?: boolean; search?: {value:string;onChange:(s:string)=>void};
}) {
  const [query, setQuery] = useState('');
  const [known, setKnown] = useState<Record<string, InvitePerson>>({});
  const reduce = useReducedMotion();
  // Only cache selected records; never fabricate names for IDs that haven't loaded.
  useEffect(() => {
    setKnown(old => {
      const next = Object.fromEntries(Object.entries(old).filter(([id]) => value.includes(id)));
      for (const p of people) if (value.includes(p.id)) next[p.id] = p;
      if (Object.keys(old).length === Object.keys(next).length && Object.entries(next).every(([id,p]) => old[id]?.nome === p.nome && old[id]?.foto === p.foto && old[id]?.cor === p.cor && old[id]?.sub === p.sub)) return old;
      return next;
    });
  }, [people, value]);
  const all = useMemo(() => Array.from(new Map(people.map(p => [p.id, p])).values()), [people]);
  const visible = filter === false ? all : all.filter(p => normalizeInviteName(p.nome + ' ' + (p.sub ?? '')).includes(normalizeInviteName(query)));
  const selected = value.flatMap(id => all.find(p => p.id === id) ?? known[id] ?? []);
  const toggle = (id: string) => onChange(value.includes(id) ? value.filter(x => x !== id) : value.length < max ? [...value,id] : value);
  return <InviteSection title={title} subtitle={subtitle}>
    {search ? <InviteSearch {...search} placeholder={placeholder}/> : filter !== false ? <InviteSearch value={query} onChange={setQuery} placeholder={placeholder}/> : null}
    <InviteSelection selected={selected} total={value.length} max={max} unit={unit} onRemove={id => onChange(value.filter(x => x !== id))}/>
    {value.length > selected.length ? <Pressable accessibilityRole="button" onPress={() => onChange(value.filter(id => selected.some(p => p.id === id)))}><Text style={s.actionLabel}>Retirar seleções ainda sem detalhes ({value.length - selected.length})</Text></Pressable> : null}
    <Text style={s.label}>{query ? 'Resultados' : 'Disponíveis'}</Text>
    {error ? <InviteEmpty message="Não foi possível carregar os convidados." onRetry={retry}/> : visible.length ? visible.map((p,i) => <Animated.View key={p.id} entering={reduce ? undefined : FadeInDown.duration(160).delay(Math.min(i, 5) * 25)}><InviteRow person={p} selected={value.includes(p.id)} disabled={!value.includes(p.id) && value.length >= max} onPress={() => toggle(p.id)}/></Animated.View>) : <InviteEmpty message={loading ? 'A procurar…' : empty || 'Ninguém corresponde à pesquisa.'}/>}
  </InviteSection>;
}
/** Direct game invitations only use registered athlete IDs. Phone/link tools stay in the flows where the API supports them. */
export function GamePeoplePicker({ value, onChange, max = 200 }: { value: string[]; onChange: (ids: string[]) => void; max?: number }) {
  const [q, setQ] = useState('');
  const me = useSession(s => s.userId);
  const list = useApi<any[]>(`/atletas?q=${encodeURIComponent(q.trim())}`);
  const people = useMemo<InvitePerson[]>(() => (list.data ?? []).filter(a => a.id !== me && (q.trim() || a.segues || a.segueTe || value.includes(a.id))).slice(0,30).map(a => ({ id:a.id, nome:a.nome, cor:a.cor, foto:a.foto, sub:a.utilizador ? '@'+a.utilizador : a.segueTe ? 'Segue-te' : undefined })), [list.data, q, value, me]);
  return <InviteCandidatePicker search={{value:q,onChange:setQ}} people={people} value={value} onChange={onChange} max={max} filter={false} title="Amigos MUNTU RUN" subtitle="Envia um convite diretamente na aplicação." loading={list.loading} error={!!list.error} retry={list.reload} empty={q.trim() ? 'Ninguém com esse nome.' : 'Ainda não segues ninguém. Procura pelo nome.'}/>;
}
const s = StyleSheet.create({
  panel:{backgroundColor:C.ink,borderRadius:24,padding:14,gap:12,borderWidth:1,borderColor:C.dkLine},
  head:{flexDirection:'row',alignItems:'center',gap:11},headIcon:{width:46,height:46,borderRadius:23,backgroundColor:C.dk2,alignItems:'center',justifyContent:'center'},
  fill:{flex:1,minWidth:0},heading:{...type(16,600),color:C.paper},name:{...type(15,500),color:C.paper},sub:{...type(12,400),color:C.dkMuted},label:{...type(11,600,.07,true),color:C.dkMuted},
  search:{minHeight:48,borderRadius:24,backgroundColor:C.dk2,borderWidth:1,borderColor:C.dkLine,paddingHorizontal:14,flexDirection:'row',alignItems:'center',gap:10},searchOuter:{backgroundColor:C.ink,borderRadius:28,padding:4},
  input:{flex:1,minWidth:0,...type(14),color:C.paper,minHeight:46,paddingVertical:9},
  methods:{backgroundColor:C.dk2,borderRadius:20,padding:4,gap:4,flexDirection:'row',flexWrap:'wrap'},method:{flexBasis:'23%',flexGrow:1,minHeight:52,borderRadius:15,alignItems:'center',justifyContent:'center',gap:4,paddingHorizontal:3},methodOn:{backgroundColor:C.paper},methodLabel:{...type(10,500),color:C.dkMuted},
  avatar:{alignItems:'center',justifyContent:'center',overflow:'hidden'},initials:{...type(13,600),color:C.paper},
  row:{flexDirection:'row',alignItems:'center',gap:10,minHeight:66,padding:9,borderRadius:18,borderWidth:1,borderColor:C.dkLine,backgroundColor:C.dk2},rowOn:{borderColor:'#537f60',backgroundColor:'#233b2c'},
  circle:{width:33,height:33,borderRadius:17,borderWidth:1,borderColor:C.dkLine,alignItems:'center',justifyContent:'center'},circleOn:{backgroundColor:C.okDk,borderColor:C.okDk},actionLabel:{...type(12,500),color:C.paper},
  summary:{padding:12,borderRadius:20,borderWidth:1,borderColor:C.dkLine,backgroundColor:C.dk2,gap:9},summaryHead:{flexDirection:'row',alignItems:'center',gap:8},summaryTitle:{...type(19,500),color:C.paper},status:{width:35,height:35,borderRadius:18,backgroundColor:C.dk3,alignItems:'center',justifyContent:'center'},statusOn:{backgroundColor:C.okDk},
  selected:{flexDirection:'row',flexWrap:'wrap',gap:6},pill:{maxWidth:'100%',flexDirection:'row',alignItems:'center',gap:5,backgroundColor:C.dk3,borderRadius:18,padding:4,paddingRight:9},pillLabel:{...type(11,500),color:C.paper,maxWidth:112},limit:{...type(11),color:C.warnDk},
  empty:{padding:16,alignItems:'center',justifyContent:'center',gap:7,borderRadius:16,backgroundColor:C.dk2},retry:{minHeight:40,justifyContent:'center'},
});
