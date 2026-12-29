import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, Text, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { create } from 'zustand';
import * as Clipboard from 'expo-clipboard';
import { C, T } from '../theme';
import { haptic } from '../motion';
import { sound } from '../sound';
import { Icon, type IconName } from '../brand';
import { LiveDot, Metric } from '../activity';
import { RealMap } from '../realmap';
import { GameCreationMap,GameRouteEditor,zoneRing } from './game-creation-map';
import { Av, Back, Bar, Btn, Face, Btn2, Card, Chips, Empty, Input, Lab, Loading, Mini, Note, P, Press, Problem, Row, Screen, Seg, St, Stats, Toggle, Two, Txt, Up, useInk } from '../ui';
import { ActionTiles, Bubble, Check, Choice, Choices, Composer, Countdown, Faces, kz, LiveLine, MessageList, Person, Pulse, QR, shareText, ShareScreen, StepsBar, Summary } from '../kit';
import { PayFlow, Sheet, useLeft, type PayMethod } from '../pay';
import { RouteDrawer, RouteSource, type Rota } from '../desenhar';
import { useHere } from './tabs';
import { saveLive, useLiveRoom } from './corrida';
import { api, useSession } from '../lib/api';
import { useAction, useApi } from '../lib/query';
import { isRunParticipant, joinRoom, leaveRoom, patchMember, patchRoom, sendMessage, useMessages, useRoom, type Room, type RoomMember } from '../lib/rooms';
import { dayMonth, dur, first, hhmm, initials, km, pace, weekday } from '../lib/fmt';
import { toLL, LUANDA } from '../lib/geo';
import { askAccess, contactList } from '../lib/access';
import { InviteEmpty, InviteMethods, InviteRow, InviteSearch, InviteSection, InviteSelection, normalizeInviteName } from './game-invite-picker';

/* ═════════════ Motor comum dos desafios: Jogo → Quem → Onde → Regras → Entrada → Rever ═════════════ */

type Jogo = 'corrida' | 'percurso' | 'foge' | 'revezamento' | 'sombra';
type Pessoa = { id: string; nome: string; cor?: string; foto?: string | null; sub?: string };
type Draft = {
  onde: 'presencial' | 'distancia';
  jogo: Jogo;
  formato: 'duelo' | 'trio' | 'grupo' | 'equipas';
  pessoas: Pessoa[];
  sms: string[];
  rota: Rota | null;
  dia: number;
  hora: string;
  checkin: boolean;
  partidaOrg: boolean;
  esperar: boolean;
  comeco: 'mesmo' | 'janela';
  janelaH: number;
  tentativas: number;
  ganha: 'tempo' | 'distancia' | 'marca';
  distanciaM: number;
  tempoMin: number;
  regras: { gps: boolean; ritmo: boolean; arLivre: boolean; fc: boolean; handicap: boolean; seguir: boolean; obrigatorios: boolean };
  marcaS: number;
  marcaNome: string;
  sombraVer: boolean;
  melhoraGanha: boolean;
  foge: { jogadores: number; raio: number; vantagemS: number; atrasoS: number; alertaM: number; curvas: boolean; audio: boolean; captura: boolean; voz: boolean; poderesF: string[]; poderesP: string[] };
  rev: { etapas: number; primeiro: 'capitao' | 'organizador' | 'sorteio'; qr: boolean; penal: boolean; simultanea: boolean; reservas: number; esperaMin: number; equipas: { nome: string; capitao?: string; ids: string[] }[] };
  entrada: 'gratis' | 'paga' | 'patrocinado';
  entradaKz: number;
  premios: number[];
  publico: boolean;
  titulo: string;
  contra: string | null;
};
const BLANK: Draft = {
  onde: 'presencial',
  jogo: 'corrida',
  formato: 'duelo',
  pessoas: [],
  sms: [],
  rota: null,
  dia: 3,
  hora: '06:30',
  checkin: true,
  partidaOrg: true,
  esperar: true,
  comeco: 'mesmo',
  janelaH: 48,
  tentativas: 1,
  ganha: 'tempo',
  distanciaM: 10000,
  tempoMin: 30,
  regras: { gps: true, ritmo: true, arLivre: true, fc: false, handicap: false, seguir: true, obrigatorios: true },
  marcaS: 28 * 60,
  marcaNome: 'a tua',
  sombraVer: true,
  melhoraGanha: true,
  foge: { jogadores: 3, raio: 1100, vantagemS: 60, atrasoS: 20, alertaM: 100, curvas: true, audio: true, captura: true, voz: true, poderesF: ['silencio', 'falsa', 'invisivel'], poderesP: ['radar', 'recuperar', 'coordenacao'] },
  rev: { etapas: 4, primeiro: 'capitao', qr: true, penal: true, simultanea: true, reservas: 1, esperaMin: 5, equipas: [{ nome: 'Falcões', ids: [] }, { nome: 'Tigres', ids: [] }] },
  entrada: 'paga',
  entradaKz: 2000,
  premios: [70, 30],
  publico: false,
  titulo: '',
  contra: null,
};
export const useDesafio = create<{ d: Draft; set: (p: Partial<Draft>) => void; reset: (p?: Partial<Draft>) => void }>((set) => ({
  d: BLANK,
  set: (p) => set((s) => ({ d: { ...s.d, ...p } })),
  reset: (p) => set({ d: { ...BLANK, ...(p ?? {}) } }),
}));

const STEPS = ['Jogo', 'Quem', 'Onde', 'Regras', 'Entrada', 'Rever'];
const FORMATS: Record<Draft['formato'], { t: string; s: string; n: [number, number] }> = {
  duelo: { t: 'Duelo', s: '2 pessoas', n: [2, 2] },
  trio: { t: 'Trio', s: '3 pessoas', n: [3, 3] },
  grupo: { t: 'Grupo', s: '4 a 20', n: [4, 20] },
  equipas: { t: 'Equipas', s: '2 ou mais equipas', n: [4, 40] },
};
const GAME: Record<Jogo, { t: string; icon: IconName }> = {
  corrida: { t: 'Corrida', icon: 'run' },
  percurso: { t: 'Percurso no mapa', icon: 'route' },
  foge: { t: 'Foge!', icon: 'chase' },
  revezamento: { t: 'Revezamento', icon: 'relay' },
  sombra: { t: 'Bater a marca', icon: 'ghost' },
};
/** O passo Regras segue o jogo escolhido (regras de navegação da documentação). */
const RULES_ROUTE: Record<Jogo, string> = { corrida: '/desafio/corrida', percurso: '/desafio/percurso-regras', foge: '/desafio/foge-zona', revezamento: '/desafio/etapas', sombra: '/desafio/sombra' };
const allowed = (d: Draft): Draft['formato'][] => (d.jogo === 'revezamento' ? ['equipas'] : d.jogo === 'foge' ? ['trio', 'grupo'] : d.jogo === 'sombra' ? ['duelo', 'trio', 'grupo'] : ['duelo', 'trio', 'grupo', 'equipas']);
const startDate = (d: Draft) => {
  const x = new Date(Date.now() + d.dia * 86_400_000);
  const [h, m] = d.hora.split(':').map((v) => Number(v) || 0);
  x.setHours(h ?? 6, m ?? 0, 0, 0);
  return x;
};
const fmtWhen = (iso: string | Date | null | undefined) => (iso ? `${weekday(iso).slice(0, 3)} ${dayMonth(iso)} · ${hhmm(iso)}` : 'A combinar');
const purse = (pot: number, pcts: number[]) => {
  const fee = Math.round(pot * 0.1);
  return { fee, dist: pot - fee, places: pcts.map((p) => Math.floor(((pot - fee) * p) / 100)) };
};
const players = (d: Draft) => d.pessoas.length + d.sms.length + 1;


// Keep the selected geographical context in every subsequent wizard step.
const draftMap = (d: Draft) => {
  if (!d.rota?.local) return undefined;
  const center={latitude:d.rota.local.lat,longitude:d.rota.local.lng};
  const route=d.rota.pontos.map(toLL);
  return {center,start:center,route,fit:route.length>1&&d.jogo!=='foge'?route:undefined,...(d.jogo==='foge'?{routes:[{coords:zoneRing(center,d.foge.raio),color:C.accent}]}:{})};
};

/** Botão de contorno com ícone (.sbn com svg), 50 px. */
function IconBtn2({ icon, label, href, onPress }: { icon: IconName; label: string; href?: string; onPress?: () => void }) {
  return (
    <Press href={href} onPress={onPress} style={({ hovered }) => ({ height: 50, flexDirection: 'row', gap: 10, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: C.ink, backgroundColor: hovered ? C.ink : 'transparent' })}>
      {({ hovered }) => (
        <>
          <Icon name={icon} size={16} color={hovered ? C.paper : C.ink} />
          <Text style={[T.btn, { color: hovered ? C.paper : C.ink }]} numberOfLines={1}>{label}</Text>
        </>
      )}
    </Press>
  );
}

/** Linha com interruptor e explicação (regras do jogo). */
function Rule({ t, s, v, on }: { t: string; s?: string; v: boolean; on: (v: boolean) => void }) {
  return <Toggle title={t} sub={s} value={v} onChange={on} />;
}

/* ═════════════ CP3 / CP3D · Escolhe o jogo ═════════════ */
export function JogoScreen() {
  const p = useLocalSearchParams<{ contra?: string; onde?: string; jogo?: string; direct?: string }>();
  const { d, set, reset } = useDesafio();
  const contra = useApi<any>(p.contra ? `/atletas/${p.contra}/perfil` : null);
  const jogo = typeof p.jogo === 'string' && Object.prototype.hasOwnProperty.call(GAME, p.jogo) ? p.jogo as Jogo : null;
  const onde = p.onde === 'distancia' ? 'distancia' : 'presencial';
  const direct = p.direct === '1' && !p.contra && !!jogo && (p.onde === 'distancia' || p.onde === 'presencial')
    && (!['foge','revezamento'].includes(jogo) || onde === 'presencial') && (jogo !== 'sombra' || onde === 'distancia');
  const redirect = useRef(false);
  useEffect(() => {
    if (direct && jogo) {
      if (redirect.current) return;
      redirect.current = true;
      const formato = allowed({ ...BLANK, jogo, onde })[0]!;
      reset({ onde, jogo, formato, ganha: jogo === 'sombra' ? 'marca' : 'tempo' });
      router.replace(jogo === 'foge' ? '/desafio/foge-jogadores' : '/desafio/quem');
    } else {
      redirect.current = false;
      reset({ onde, contra: p.contra ?? null, jogo: jogo ?? 'corrida' });
    }
  }, [p.contra, onde, jogo, direct]);
  useEffect(() => {
    if (contra.data) set({ pessoas: [{ id: contra.data.id, nome: contra.data.nome, cor: contra.data.cor, foto: contra.data.foto, sub: 'Do perfil dele' }], formato: 'duelo' });
  }, [contra.data?.id]);
  if (direct) return <GameCreationMap map={draftMap(d)} back eyebrow="Competir" title="Novo jogo"><Loading /></GameCreationMap>;
  const dist = d.onde === 'distancia';
  const games: { j: Jogo | 'gvg'; s: string; f: string; novo?: boolean }[] = dist
    ? [
        { j: 'corrida', s: 'Primeiro aos km ou mais km em tempo fixo', f: 'Duelo · trio · grupo · equipas' },
        { j: 'percurso', s: 'Mesma distância e desnível ±20 m, cada um na sua cidade', f: 'Duelo a grupo' },
        { j: 'sombra', s: 'Corres contra a sombra de outro, quando quiseres', f: 'Duelo a grupo · janela' },
      ]
    : [
        { j: 'corrida', s: 'Primeiro aos km ou mais km em tempo fixo', f: 'Duelo · trio · grupo · equipas' },
        { j: 'percurso', s: 'O mesmo traçado com pontos obrigatórios', f: 'Duelo a grupo · equipas' },
        { j: 'foge', s: 'Um foge, os outros perseguem', f: 'Sorteio na sala · 3 a 8 jogadores', novo: true },
        { j: 'revezamento', s: 'A tocha passa de mão em mão', f: 'Só equipas · 2 a 6 por equipa' },
        { j: 'gvg', s: 'O teu grupo contra outro', f: 'Liga · entre grupos' },
      ];
  const pick = (j: Jogo | 'gvg') => {
    haptic('select');
    if (j === 'gvg') return router.push('/gvg?criar=1');
    const f = allowed({ ...d, jogo: j });
    set({ jogo: j, formato: f.includes(d.formato) ? d.formato : f[0]!, ganha: j === 'sombra' ? 'marca' : 'tempo' });
    router.push(j === 'foge' ? '/desafio/foge-jogadores' : '/desafio/quem');
  };
  return (
    <GameCreationMap map={draftMap(d)} back eyebrow="Competir · novo jogo" title="Escolhe o jogo">
      <StepsBar steps={STEPS} at={0} />
      {/* .seg com ícones (pin · globo). */}
      <View style={{ flexDirection: 'row', gap: 4, padding: 4, backgroundColor: C.sand }}>
        {(['Presencial', 'À distância'] as const).map((t, i) => (
          <Press key={t} feedback="select" scaleTo={1} onPress={() => set({ onde: i ? 'distancia' : 'presencial' })} style={{ flex: 1, height: 32, flexDirection: 'row', gap: 4, alignItems: 'center', justifyContent: 'center', backgroundColor: (dist ? 1 : 0) === i ? C.paper : 'transparent' }}>
            <Icon name={i ? 'globe' : 'pin'} size={13} />
            <Text style={T.chip}>{t}</Text>
          </Press>
        ))}
      </View>
      <P>{dist ? 'Cada um corre onde está. O GPS valida distância, tempo e percurso.' : 'Todos no mesmo sítio. O GPS confirma que estão juntos na partida.'}</P>
      <View>
        {games.map((g, i) => (
          <Up key={g.j} delay={i * 40}>
            <Press onPress={() => pick(g.j)} scaleTo={1} style={({ hovered }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8, borderTopWidth: 1, borderColor: C.line, backgroundColor: hovered ? '#f4f1ea' : 'transparent' })}>
              <View style={{ width: 34, height: 34, backgroundColor: C.sand, alignItems: 'center', justifyContent: 'center' }}>
                <Icon name={g.j === 'gvg' ? 'community' : GAME[g.j].icon} size={18} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Txt style={{ fontFamily: 'Outfit_500Medium', fontSize: 14 }}>{g.j === 'gvg' ? 'Grupo vs Grupo' : GAME[g.j].t}</Txt>
                {g.novo ? <St t="Novo" tone="o" /> : null}
                <Text style={{ fontFamily: 'Outfit_400Regular', fontSize: 12, color: C.muted }}>{g.s}</Text>
                <Text style={{ fontFamily: 'Outfit_400Regular', fontSize: 12, color: C.accent }}>{g.f.charAt(0).toUpperCase() + g.f.slice(1).toLowerCase()}</Text>
              </View>
              <Icon name="chevron" size={18} />
            </Press>
          </Up>
        ))}
      </View>
      {dist ? <Note>Foge! e Revezamento são corridas presenciais.</Note> : <P>Depois de escolheres o jogo, só aparecem os formatos que ele aceita.</P>}
      {dist ? <Row title="Sozinha · Sombra" sub="Contra a tua própria marca, sem convites" href="/shadow" left={<Icon name="ghost" />} /> : null}
    </GameCreationMap>
  );
}

/* ═════════════ CP1 / CP1D · Quem ═════════════ */
export function QuemScreen() {
  const { d, set } = useDesafio();
  const f = FORMATS[d.formato];
  const need = f.n[0] - 1;
  const max = f.n[1] - 1;
  const n = d.pessoas.length + d.sms.length;
  const dist = d.onde === 'distancia';
  return (
    <GameCreationMap map={draftMap(d)} eyebrow="Novo desafio" title="Quem"
      back
      footer={
        <View style={{ gap: 6 }}>
          {n < need ? <Note tone="a">{`Faltam ${need - n} ${need - n === 1 ? 'pessoa' : 'pessoas'} (podes convidar por link depois).`}</Note> : null}
          <Btn label="Continuar · Onde" disabled={n>max} onPress={() => router.push('/desafio/onde')} />
        </View>
      }
    >
      <StepsBar steps={STEPS} at={1} />
      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Icon name={GAME[d.jogo].icon} size={22} />
        <View style={{ flex: 1, gap: 2 }}>
          <Txt style={{ fontFamily: 'Outfit_500Medium', fontSize: 14 }}>{`${GAME[d.jogo].t} · ${dist ? 'à distância' : 'presencial'}`}</Txt>
          <Text style={{ fontFamily: 'Outfit_400Regular', fontSize: 12, color: C.grey }}>Jogo escolhido</Text>
        </View>
        <Mini label="Mudar" onPress={() => router.back()} />
      </Card>
      {dist ? <P>Cada um corre onde está. O GPS valida a distância e o tempo.</P> : null}
      <Lab>Formato</Lab>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {(Object.keys(FORMATS) as Draft['formato'][]).map((k) => (
          <Choice key={k} t={FORMATS[k].t} s={FORMATS[k].s} on={d.formato === k} onPress={() => (allowed(d).includes(k) ? set({ formato: k }) : null)} style={{ flexBasis: '47%', opacity: allowed(d).includes(k) ? 1 : 0.35 }} />
        ))}
        <Choice t="Grupo vs Grupo" s="Entre grupos · liga" on={false} onPress={() => router.push('/gvg?criar=1')} style={{ flexBasis: '47%' }} />
      </View>
      <InviteSection title="Participantes" subtitle={`${n + 1} de ${f.n[1] === f.n[0] ? f.n[0] : `${f.n[0]}–${f.n[1]}`} · tu organizas`}>
        <InviteSelection selected={[...d.pessoas, ...d.sms.map(t => ({ id: 'sms:'+t, nome: t, sub: 'Por SMS' }))]} max={max} onRemove={id => id.startsWith('sms:') ? set({ sms: d.sms.filter(t => t !== id.slice(4)) }) : set({ pessoas: d.pessoas.filter(x => x.id !== id) })}/>
        <Text style={{ color: C.dkMuted, ...T.small }}>O convite só é enviado quando publicares o desafio.</Text>
        {n < max ? <InviteMethods options={[{label:'Amigos',icon:'community'},{label:'Telefone',icon:'phone'}]} value={-1} onChange={i => router.push(i ? '/desafio/amigos?sms=1' : '/desafio/amigos')}/> : null}
      </InviteSection>
      {n < max ? <Btn2 label="Reservar lugar por link" onPress={() => router.push('/desafio/onde')} /> : null}
    </GameCreationMap>
  );
}

/* ═════════════ CP1F · Foge!: jogadores e convites ═════════════ */
export function FogeJogadoresScreen() {
  const { d, set } = useDesafio();
  const n = d.foge.jogadores;
  return (
    <GameCreationMap map={draftMap(d)} eyebrow="Foge! · nova partida · presencial" title="Jogadores" back footer={<Btn label="Continuar · Onde" disabled={players(d)>n} onPress={() => router.push('/desafio/onde')} />}>
      <StepsBar steps={STEPS} at={1} />
      <Lab>Quantos jogam</Lab>
      <View style={{ flexDirection: 'row', gap: 6 }}>
        {[3, 4, 6, 8].map((k) => (
          <Choice key={k} t={String(k)} on={n === k} onPress={() => set({ foge: { ...d.foge, jogadores: k }, formato: k === 3 ? 'trio' : 'grupo' })} />
        ))}
      </View>
      <P>{`${n} jogadores: 1 foge, ${n - 1} perseguem. Quem foge primeiro é sorteado na sala.`}</P>
      <InviteSection title="Jogadores" subtitle={`${players(d)} de ${n} · tu organizas`}>
        <InviteSelection selected={[...d.pessoas, ...d.sms.map(t => ({id:'sms:'+t,nome:t,sub:'Por SMS'}))]} max={n-1} onRemove={id => id.startsWith('sms:') ? set({sms:d.sms.filter(t=>t!==id.slice(4))}) : set({pessoas:d.pessoas.filter(x=>x.id!==id)})}/>
        {players(d)<n ? <InviteMethods options={[{label:'Amigos',icon:'community'},{label:'Telefone',icon:'phone'}]} value={-1} onChange={i=>router.push(i?'/desafio/amigos?sms=1':'/desafio/amigos')}/> : null}
        <Text style={{color:C.dkMuted,...T.small}}>O convite só é enviado quando publicares a partida.</Text>
      </InviteSection>
    </GameCreationMap>
  );
}

/* ═════════════ CP2 · Convidar amigos MUNTU RUN (e por SMS) ═════════════ */
export function AmigosScreen() {
  const p = useLocalSearchParams<{ sms?: string }>();
  const { d, set } = useDesafio();
  const [q, setQ] = useState('');
  const [tab, setTab] = useState(p.sms ? 3 : 0);
  const [picked, setPicked] = useState<Pessoa[]>(d.pessoas);
  const [smsDraft,setSmsDraft] = useState(d.sms);
  const [phone,setPhone] = useState('');
  const [loadContacts,setLoadContacts] = useState(false);
  const [contacts, setContacts] = useState<{ nome: string; tel: string; muntu?: any }[] | null>(null);
  const [cErr, setCErr] = useState<string | null>(null);
  const capacity = (d.jogo === 'foge' ? d.foge.jogadores : FORMATS[d.formato].n[1]) - 1;
  const total = picked.length + smsDraft.length;
  const me = useSession(x => x.userId);
  const myPhone = useSession(x => x.telefone);
  const list = useApi<any[]>(tab === 0 ? `/atletas?q=${encodeURIComponent(q.trim())}` : null);
  const follow = useApi<any>(tab === 1 && me ? `/atletas/${me}/seguidores?lista=seguidores` : null);
  const groups = useApi<any[]>(tab === 2 ? '/grupos' : null, { refocus: false });
  const gid = groups.data?.find((g) => g.estado === 'activo')?.id;
  const members = useApi<any[]>(tab === 2 && gid ? `/grupos/${gid}/membros` : null);
  useEffect(() => {
    if (tab !== 3 || contacts || !loadContacts) return;
    let alive = true;
    (async () => {
      try {
        if ((await askAccess('contactos')) !== 'granted') throw new Error('Sem acesso aos contactos. Também podes escrever o número.');
        const all = await contactList();
        const found = await api<any[]>('/atletas/contactos', { method: 'POST', body: { telefones: all.map(x => x.tel) } }).catch(() => []);
        if (alive) setContacts(all.slice(0,200).map(x => ({...x,muntu:found.find((f:any) => f.telefone===x.tel)})));
      } catch(e){ if(alive){setCErr((e as Error).message);setContacts([]);} }
    })();
    return () => { alive=false; };
  }, [tab,contacts,loadContacts]);
  const raw: Pessoa[] = tab===1 ? (follow.data?.lista??[]).map((x:any)=>({id:x.atletaId,nome:x.nome,cor:x.cor,foto:x.foto,sub:x.sub})) : tab===2 ? (members.data??[]).map((m:any)=>({id:m.atletaId,nome:m.nome,cor:m.cor,foto:m.foto,sub:m.papel==='membro'?'Do teu grupo':m.papel})) : (list.data??[]).filter(a=>q.trim()||a.segues||a.segueTe).map(a=>({id:a.id,nome:a.nome,cor:a.cor,foto:a.foto,sub:a.utilizador?'@'+a.utilizador:a.segueTe?'Segue-te':''}));
  const people = Array.from(new Map(raw.filter(x=>x.id!==me && (!q.trim()||normalizeInviteName(x.nome+' '+(x.sub??'')).includes(normalizeInviteName(q)))).map(x=>[x.id,x])).values()).slice(0,30);
  const toggle=(x:Pessoa)=>setPicked(v=>v.some(y=>y.id===x.id)?v.filter(y=>y.id!==x.id):v.length+smsDraft.length>=capacity?v:[...v,x]);
  const smsNumber=phone.replace(/\D/g,'').replace(/^(00)?244/,'');
  const addNumber=(tel:string)=>setSmsDraft(v=>v.includes(tel)?v.filter(t=>t!==tel):picked.length+v.length>=capacity||tel===myPhone||!/^9\d{8}$/.test(tel)?v:[...v,tel]);
  const selected=[...picked,...smsDraft.map(t=>({id:'sms:'+t,nome:contacts?.find(c=>c.tel===t)?.nome??t,sub:'Por SMS · convite pendente'}))];
  const remove = (id:string) => id.startsWith('sms:') ? setSmsDraft(v=>v.filter(t=>t!==id.slice(4))) : setPicked(v=>v.filter(x=>x.id!==id));
  const issue=tab===0?list.error:tab===1?follow.error:members.error;
  const loading=tab===0?list.loading:tab===1?follow.loading:groups.loading||members.loading;
  return <GameCreationMap map={draftMap(d)} back eyebrow={`${GAME[d.jogo].t} · ${Math.max(0,capacity-total)} lugares livres`} title="Convidar" footer={<Btn label={total? `Confirmar ${total} convite${total===1?'':'s'}` : 'Confirmar seleção'} disabled={total>capacity} onPress={()=>{ set({pessoas:picked,sms:smsDraft}); router.back(); }}/>} >
    <InviteSection title="Escolhe com quem jogar" subtitle="Nada será enviado até publicares o jogo.">
      <InviteMethods options={[{label:'Amigos',icon:'community'},{label:'Seguidores',icon:'profile'},{label:'Grupo',icon:'club'},{label:'Telefone',icon:'phone'}]} value={tab} onChange={i=>{setQ('');setTab(i);}}/>
      <InviteSelection selected={selected} max={capacity} onRemove={remove}/>
      {tab===3?<><View style={{backgroundColor:C.dk2,borderRadius:18,padding:12,gap:8,borderWidth:1,borderColor:C.dkLine}}>
        <Text style={{...T.small,color:C.dkMuted}}>Número angolano · +244</Text>
        <View style={{flexDirection:'row',gap:8,alignItems:'center'}}>
          <TextInput accessibilityLabel="Número de telefone" value={phone} onChangeText={setPhone} keyboardType="phone-pad" placeholder="9XX XXX XXX" placeholderTextColor={C.dkMuted} maxLength={20} style={{flex:1,minWidth:0,minHeight:46,color:C.paper,fontFamily:'Outfit_400Regular',fontSize:16}}/>
          <Pressable accessibilityRole="button" accessibilityLabel="Adicionar número" disabled={!/^9\d{8}$/.test(smsNumber)||smsNumber===myPhone||total>=capacity||smsDraft.includes(smsNumber)} onPress={()=>{haptic('select');addNumber(smsNumber);setPhone('');}} style={({pressed})=>({width:44,height:44,borderRadius:22,alignItems:'center',justifyContent:'center',backgroundColor:C.accent,opacity:pressed ? .7 : (!/^9\d{8}$/.test(smsNumber)||smsNumber===myPhone||total>=capacity||smsDraft.includes(smsNumber)) ? .4 : 1})}><Icon name="plus" color={C.ink} size={22}/></Pressable>
        </View>
        <Text style={{...T.small,color:C.dkMuted}}>Se o número tiver conta MUNTU, recebe na aplicação; os demais recebem o link por SMS, ao publicar.</Text>
      </View>
      {loadContacts?<InviteSearch value={q} onChange={setQ} placeholder="Procurar nos contactos"/>:<Pressable accessibilityRole="button" accessibilityLabel="Consultar agenda" onPress={()=>setLoadContacts(true)} style={{flexDirection:'row',alignItems:'center',justifyContent:'center',gap:9,minHeight:48,borderRadius:24,borderWidth:1,borderColor:C.dkLine}}><Icon name="contacts" size={20} color={C.paper}/><Text style={{...T.small,color:C.paper}}>Consultar agenda</Text></Pressable>}
      {cErr?<Text style={{...T.small,color:C.warnDk}}>{cErr}</Text>:loadContacts&&!contacts?<InviteEmpty message="A procurar nos contactos…"/>:null}
      {(contacts??[]).filter(c=>c.tel!==myPhone&&c.muntu?.id!==me&&(!q.trim()||normalizeInviteName(c.nome+' '+c.tel).includes(normalizeInviteName(q)))).slice(0,40).map(c=>c.muntu?<InviteRow key={c.tel} person={{id:c.muntu.id,nome:c.muntu.nome,cor:c.muntu.cor,foto:c.muntu.foto,sub:'Nos teus contactos'}} selected={picked.some(x=>x.id===c.muntu.id)} disabled={!picked.some(x=>x.id===c.muntu.id)&&total>=capacity} onPress={()=>toggle({id:c.muntu.id,nome:c.muntu.nome,cor:c.muntu.cor,foto:c.muntu.foto,sub:'Nos teus contactos'})}/>:<InviteRow key={c.tel} person={{id:'sms:'+c.tel,nome:c.nome,sub:'Convite por SMS'}} selected={smsDraft.includes(c.tel)} disabled={!smsDraft.includes(c.tel)&&total>=capacity} onPress={()=>addNumber(c.tel)}/>)}</>:<>
      <InviteSearch value={q} onChange={setQ}/>
      {issue?<InviteEmpty message="Não foi possível carregar." onRetry={tab===0?list.reload:tab===1?follow.reload:members.reload}/>:people.length?people.map(x=><InviteRow key={x.id} person={x} selected={picked.some(y=>y.id===x.id)} disabled={!picked.some(y=>y.id===x.id)&&total>=capacity} onPress={()=>toggle(x)}/>):<InviteEmpty message={loading?'A procurar…':tab===2&&!gid?'Ainda não estás num grupo.':'Ninguém com esse nome.'}/>}
      </>}
    </InviteSection>
  </GameCreationMap>;
}

/* ═════════════ CP4 / CP4D · Onde e quando ═════════════ */
export function OndeScreen() {
  const { d, set } = useDesafio();
  const here = useHere();
  const dist = d.onde === 'distancia';
  const days = Array.from({ length: 10 }, (_, i) => new Date(Date.now() + i * 86_400_000));
  const next = RULES_ROUTE[d.jogo];
  const [pickDay, setPickDay] = useState(false);
  return (
    <GameCreationMap map={{center:d.rota?.local?{latitude:d.rota.local.lat,longitude:d.rota.local.lng}:here??LUANDA,me:here,route:d.rota?.pontos.map(toLL),start:d.rota?.pontos[0]?toLL(d.rota.pontos[0]):null,fit:d.rota?.pontos.map(toLL)}} eyebrow={`${d.rota ? d.rota.nome.replace(/ · [\d,]+ km$/, '') : GAME[d.jogo].t}${d.rota ? ` · ${km(d.rota.distanciaM, 1)} km` : ''}`} title="Quando" back footer={<Btn label="Continuar · Regras" onPress={() => router.push(next)} />}>
      <StepsBar steps={STEPS} at={2} />
      {dist ? (
        <>
          <Lab>Como começa</Lab>
          <Choices options={[{ t: 'Ao mesmo tempo', s: 'Contagem 3-2-1 nos telemóveis' }, { t: 'Janela', s: 'Cada um corre quando quiser' }]} value={d.comeco === 'mesmo' ? 0 : 1} onChange={(i) => set({ comeco: i ? 'janela' : 'mesmo' })} />
        </>
      ) : null}
      <RouteSource
        value={d.rota}
        onChange={(r) => set({ rota: r, distanciaM: r?.distanciaM ? Math.round(r.distanciaM / 100) * 100 : d.distanciaM })}
        here={here}
        alvoKm={Math.max(1, Math.round(d.distanciaM / 1000))}
        hideMap onDraw={()=>router.push('/desafio/desenhar')}
        sugeridosTitulo={dist ? 'Percursos equivalentes sugeridos' : 'Sugeridos para este jogo'}
        nota={dist ? 'Cada um corre perto de casa: mesma distância, desnível ±20 m.' : undefined}
      />
      {/* Data e hora lado a lado (.two.eq de .fld); a data abre os próximos 10 dias. */}
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Press onPress={() => setPickDay(true)} style={{ flex: 1, gap: 6 }}>
          <Lab>Data</Lab>
          <View style={{ minHeight: 36, justifyContent: 'center', borderBottomWidth: 1, borderColor: C.ink }}>
            <Txt style={{ fontFamily: 'Outfit_400Regular', fontSize: 16 }}>{`${weekday(days[d.dia]!).slice(0, 3)} ${dayMonth(days[d.dia]!)}`}</Txt>
          </View>
        </Press>
        <View style={{ flex: 1 }}>
          <Input label={dist ? 'Hora · Angola' : 'Hora'} value={d.hora} onChangeText={(t) => set({ hora: t.replace(/[^\d:]/g, '').slice(0, 5) })} keyboardType="numbers-and-punctuation" />
        </View>
      </View>
      {dist && d.comeco === 'janela' ? (
        <>
          <Lab>Se for janela</Lab>
          <Seg options={['24 h', '48 h', '7 dias']} value={d.janelaH === 24 ? 0 : d.janelaH === 48 ? 1 : 2} onChange={(i) => set({ janelaH: [24, 48, 168][i]! })} />
        </>
      ) : null}
      {!dist ? (
        <View>
          <Rule t="Check-in a menos de 50 m" s="Automático, pelo GPS" v={d.checkin} on={(v) => set({ checkin: v })} />
          <Rule t="Partida dada pelo organizador" s={`Se não, parte sozinha às ${d.hora}`} v={d.partidaOrg} on={(v) => set({ partidaOrg: v })} />
          <Rule t="Esperar até 5 min por atrasados" v={d.esperar} on={(v) => set({ esperar: v })} />
        </View>
      ) : (
        <>
          <Summary rows={[['Validação', 'GPS ±20 m · ao ar livre'], ['Percurso', 'Livre ou equivalente ±20 m de desnível']]} />
          <Lab>Tentativas</Lab>
          <Seg options={['1', '2', '3']} value={d.tentativas - 1} onChange={(i) => set({ tentativas: i + 1 })} />
        </>
      )}
      <View style={{ gap: 6 }}>
        <Lab>Respostas até</Lab>
        <View style={{ minHeight: 36, justifyContent: 'center', borderBottomWidth: 1, borderColor: C.ink }}>
          <Txt style={{ fontFamily: 'Outfit_400Regular', fontSize: 16 }}>{fmtWhen(new Date(startDate(d).getTime() - 12 * 3600_000))}</Txt>
        </View>
      </View>
      <Sheet open={pickDay} onClose={() => setPickDay(false)}>
        <Lab>Data</Lab>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {days.map((x, i) => (
            <Press key={i} feedback="select" onPress={() => (set({ dia: i }), setPickDay(false))} style={{ width: 58, paddingVertical: 8, alignItems: 'center', backgroundColor: d.dia === i ? C.ink : C.sand }}>
              <Text style={[T.tab, { color: d.dia === i ? C.accent : C.muted }]}>{i === 0 ? 'Hoje' : weekday(x).slice(0, 3)}</Text>
              <Text style={{ fontFamily: 'Outfit_300Light', fontSize: 20, color: d.dia === i ? C.paper : C.ink }}>{x.getDate()}</Text>
            </Press>
          ))}
        </View>
      </Sheet>
    </GameCreationMap>
  );
}

/* ═════════════ JC1 · Corrida: distância ou tempo ═════════════ */
export function CorridaScreen() {
  const { d, set } = useDesafio();
  const me = useApi<any>('/eu', { refocus: false });
  const rival = d.pessoas[0];
  const [outra, setOutra] = useState('');
  const [mudar, setMudar] = useState(false);
  const theirs = useApi<any>(rival ? `/atletas/${rival.id}/perfil` : null, { refocus: false }).data;
  const dists = [5000, 10000, 21100, 42200];
  const isOther = !dists.includes(d.distanciaM);
  const circle = (nome: string, cor?: string | null, mine?: boolean) => (
    <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: mine ? C.accent : cor ?? C.dk3, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 11, color: mine ? C.ink : C.paper }}>{initials(nome)}</Text>
    </View>
  );
  return (
    <GameCreationMap map={draftMap(d)} eyebrow={`Desafio${rival ? ` · ${rival.nome}` : ''}`} title="Distância" back footer={<Btn label="Continuar · Regras" onPress={() => router.push('/desafio/corrida-regras')} />}>
      <StepsBar steps={STEPS} at={3} />
      {/* Cartão "Celma vs Nelson": os dois níveis e o atalho para juntar mais um atleta. */}
      {rival ? (
        <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          {circle(me.data?.nome ?? 'Tu', null, true)}
          <Lab color={C.ink}>vs</Lab>
          {circle(rival.nome, rival.cor)}
          <View style={{ flex: 1, gap: 2 }}>
            <Txt style={{ fontFamily: 'Outfit_500Medium', fontSize: 14 }}>{`${first(me.data?.nome ?? 'Tu')} vs ${first(rival.nome)}`}</Txt>
            <Text style={{ fontFamily: 'Outfit_400Regular', fontSize: 12, color: C.grey }}>{me.data && theirs ? `Nível ${me.data.nivelPontos ?? me.data.nivel} contra nível ${theirs.nivel}` : 'O teu adversário'}</Text>
          </View>
          <Mini label="+ Atleta" href="/desafio/amigos" />
        </Card>
      ) : null}
      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ flex: 1, gap: 3 }}>
          <Lab>Como se ganha</Lab>
          <Txt style={{ fontFamily: 'Outfit_400Regular', fontSize: 15 }}>{d.ganha === 'distancia' ? `Mais km em ${d.tempoMin} min` : 'Primeiro à distância'}</Txt>
        </View>
        <Mini label="Mudar" onPress={() => setMudar(!mudar)} />
      </Card>
      {mudar ? <Choices options={[{ t: 'Primeiro à distância', s: 'Ganha quem chega primeiro aos km' }, { t: 'Mais km em tempo fixo', s: 'Ganha quem corre mais em X minutos' }]} value={d.ganha === 'distancia' ? 1 : 0} onChange={(i) => (set({ ganha: i ? 'distancia' : 'tempo' }), setMudar(false))} /> : null}
      {d.ganha === 'distancia' ? (
        <>
          <Lab>Tempo</Lab>
          <Chips options={['20 min', '30 min', '45 min', '60 min']} value={[[20, 30, 45, 60].indexOf(d.tempoMin)]} onChange={(v) => set({ tempoMin: [20, 30, 45, 60][v[0] ?? 0]! })} />
        </>
      ) : (
        <>
          <Lab>Distância</Lab>
          <Chips options={['5 km', '10 km', '21,1 km', '42,2 km', 'Outra']} value={[isOther ? 4 : dists.indexOf(d.distanciaM)]} onChange={(v) => (v[0] === 4 ? set({ distanciaM: Math.round(Number(outra.replace(',', '.') || 8) * 1000) }) : set({ distanciaM: dists[v[0] ?? 0]! }))} />
          {isOther ? (
            <Input label="Outra (km)" value={outra} onChangeText={(t) => {
              setOutra(t);
              const v = Number(t.replace(',', '.'));
              if (v > 0 && v <= 100) set({ distanciaM: Math.round(v * 1000) });
            }} keyboardType="decimal-pad" />
          ) : null}
        </>
      )}
      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ flex: 1, gap: 2 }}>
          <Txt style={{ fontFamily: 'Outfit_500Medium', fontSize: 14 }}>{d.rota?.nome ?? (d.onde === 'distancia' ? 'Livre · cada um na sua cidade' : 'Percurso por escolher')}</Txt>
          <Text style={{ fontFamily: 'Outfit_400Regular', fontSize: 12, color: C.grey }}>Escolhido no passo Onde e quando</Text>
        </View>
        <Mini label="Mudar" href="/desafio/onde" />
      </Card>
    </GameCreationMap>
  );
}

/* ═════════════ JC2 · Corrida: regras ═════════════ */
export function CorridaRegrasScreen() {
  const { d, set } = useDesafio();
  const r = d.regras;
  const rr = (p: Partial<Draft['regras']>) => set({ regras: { ...r, ...p } });
  return (
    <GameCreationMap map={draftMap(d)} eyebrow={`Desafio${d.pessoas[0] ? ` · ${d.pessoas[0].nome}` : ''}`} title="Regras" back footer={<Two><Btn2 label="Voltar" onPress={() => router.back()} /><Btn label="Continuar · Entrada" onPress={() => router.push('/desafio/entrada')} /></Two>}>
      <StepsBar steps={STEPS} at={3} />
      <Lab>Validação da corrida</Lab>
      <Rule t="GPS obrigatório" s="Precisão até 20 m. Sinal perdido mais de 60 s anula o troço." v={r.gps} on={(v) => rr({ gps: v })} />
      <Rule t="Ritmo máximo 2:30 /km" s="Mais rápido é veículo. O troço não conta." v={r.ritmo} on={(v) => rr({ ritmo: v })} />
      <Rule t="Só ao ar livre" s="Só contam corridas no exterior." v={r.arLivre} on={(v) => rr({ arLivre: v })} />
      <Rule t="Frequência cardíaca" s="Exige relógio ou cinta ligada durante a prova." v={r.fc} on={(v) => rr({ fc: v })} />
      <Rule t="Handicap por nível" s="Quem tem nível mais alto parte com menos metros." v={r.handicap} on={(v) => rr({ handicap: v })} />
      <Lab>Casos especiais</Lab>
      <Summary rows={[['Empate', 'Menor tempo no último km'], ['Desistência', 'Perde quem parar 5 min'], ['Falta de comparência', 'Vitória após 15 min'], ['Contestação', '24 h, com o registo GPS']]} />
    </GameCreationMap>
  );
}

/* ═════════════ RC1C · Percurso: regras do despique ═════════════ */
export function PercursoRegrasScreen() {
  const { d, set } = useDesafio();
  const r = d.regras;
  const rr = (p: Partial<Draft['regras']>) => set({ regras: { ...r, ...p } });
  return (
    <GameCreationMap map={draftMap(d)} eyebrow={`${d.titulo || 'Percurso'}${d.rota ? ` · ${km(d.rota.distanciaM, 1)} km` : ''}`} title="Regras" back footer={<Two><Btn2 label="Voltar" onPress={() => router.back()} /><Btn label="Continuar · Entrada" onPress={() => router.push('/desafio/entrada')} /></Two>}>
      <StepsBar steps={STEPS} at={3} />
      <Lab>Validação</Lab>
      <Rule t="GPS obrigatório" s="Precisão até 20 m. Sinal perdido mais de 60 s anula o troço." v={r.gps} on={(v) => rr({ gps: v })} />
      <Rule t="Ritmo máximo 2:30 /km" s="Mais rápido é veículo. O troço não conta." v={r.ritmo} on={(v) => rr({ ritmo: v })} />
      <Rule t="Só ao ar livre" s="Só contam corridas no exterior." v={r.arLivre} on={(v) => rr({ arLivre: v })} />
      <Lab>Percurso</Lab>
      <Rule t="Seguir o traçado" s="Desvio máximo de 50 m" v={r.seguir} on={(v) => rr({ seguir: v })} />
      <Rule t={`${d.rota?.obrigatorios?.length ?? 0} pontos obrigatórios`} s="Falhar um ponto anula a corrida" v={r.obrigatorios} on={(v) => rr({ obrigatorios: v })} />
      <Lab>Casos especiais</Lab>
      <Summary rows={[['Empate', 'Menor tempo no último km'], ['Desistência', 'Perde quem parar 5 min'], ['Falta de comparência', 'Vaga perdida após 15 min'], ['Contestação', '24 h, com o registo GPS']]} />
    </GameCreationMap>
  );
}

/* ═════════════ RC1b · Desenhar percurso ═════════════ */
export function DesenharScreen() {
 const {d,set}=useDesafio(),here=useHere();
 return <GameRouteEditor value={d.rota} onChange={r=>set({rota:r,distanciaM:r?.distanciaM??d.distanciaM})} center={here} title="Desenhar percurso" eyebrow={GAME[d.jogo].t} footer={<Btn label="Usar este percurso" disabled={!d.rota||d.rota.pontos.length<2} onPress={()=>router.back()}/>}/>;
}

/* ═════════════ JS1 · Sombra: marca a bater ═════════════ */
export function SombraMarcaScreen() {
  const { d, set } = useDesafio();
  const me = useApi<any>('/eu', { refocus: false });
  const rival = useApi<any>(d.pessoas[0] ? `/atletas/${d.pessoas[0].id}/perfil` : null);
  const marks: { t: string; s: string; secs: number; dist: number }[] = [];
  const my = me.data?.marcas ?? {};
  if (my['5k']) marks.push({ t: '5 km', s: 'a tua', secs: my['5k'], dist: 5000 });
  if (my['10k']) marks.push({ t: '10 km', s: 'a tua', secs: my['10k'], dist: 10000 });
  if (rival.data?.marcas?.['5k']) marks.push({ t: '5 km', s: `a do ${first(rival.data.nome)}`, secs: rival.data.marcas['5k'], dist: 5000 });
  if (!marks.length) marks.push({ t: '5 km', s: 'marca livre', secs: 28 * 60, dist: 5000 });
  const idx = Math.max(0, marks.findIndex((m) => m.secs === d.marcaS && m.dist === d.distanciaM));
  return (
    <GameCreationMap map={draftMap(d)} eyebrow="Sombra · à distância" title="Marca a bater" back footer={<Btn label="Continuar · Entrada" onPress={() => router.push('/desafio/entrada')} />}>
      <StepsBar steps={STEPS} at={3} />
      <Lab>A marca</Lab>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {marks.map((m, i) => (
          <Choice key={`${m.t}${m.s}`} t={m.t} s={`${dur(m.secs)} · ${m.s}`} on={idx === i} onPress={() => set({ marcaS: m.secs, distanciaM: m.dist, marcaNome: m.s })} style={{ flexBasis: '46%' }} />
        ))}
      </View>
      <Lab>Ganha quem</Lab>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {[{ t: 'Bater a marca', s: 'Todos podem ganhar' }, { t: 'Fizer o melhor tempo', s: 'Só um ganha' }].map((o, i) => (
          <Choice key={o.t} t={o.t} s={o.s} on={(d.ganha === 'marca' ? 0 : 1) === i} onPress={() => set({ ganha: i ? 'tempo' : 'marca' })} />
        ))}
      </View>
      <Rule t="Ver a sombra durante a corrida" s="Distância à frente ou atrás" v={d.sombraVer} on={(v) => set({ sombraVer: v })} />
      <Rule t="Também ganha quem melhora a própria marca" v={d.melhoraGanha} on={(v) => set({ melhoraGanha: v })} />
    </GameCreationMap>
  );
}

/* ═════════════ FG2 · Foge!: zona e mapa ═════════════ */
export function FogeZonaScreen() {
  const { d, set } = useDesafio();
  const here = useHere();
  const c = d.rota?.local ? { latitude: d.rota.local.lat, longitude: d.rota.local.lng } : here ?? LUANDA;
  return (
    <GameCreationMap map={{center:c,zoom:14,me:here,start:c,routes:[{coords:zoneRing(c,d.foge.raio),color:C.accent}]}} eyebrow="Foge!" title="Zona" back footer={<Btn label="Pistas e alertas" onPress={() => router.push('/desafio/foge-pistas')} />}>
      <StepsBar steps={STEPS} at={3} />
      <Row first title={d.rota?.local?.nome ?? 'Onde estás'} sub="Escolhido no passo Onde · aqui só defines as regras da zona" right={<Mini label="Mudar" href="/desafio/onde" />} left={<Icon name="pin" />} />
      <Lab>{`Zona de jogo · raio ${km(d.foge.raio, 1)} km`}</Lab>
      <Seg options={['600 m', '1,1 km', '1,5 km', '2 km']} value={[600, 1100, 1500, 2000].indexOf(d.foge.raio)} onChange={(i) => set({ foge: { ...d.foge, raio: [600, 1100, 1500, 2000][i]! } })} />
      <Summary rows={[['Rota', 'Livre: o fugitivo escolhe as ruas dentro da zona'], ['Zona segura', 'Sem captura durante 15 s'], ['Proibido', 'Sair da zona anula a ronda']]} />
    </GameCreationMap>
  );
}

/* ═════════════ FG3 · Foge!: perseguição ═════════════ */
export function FogePistasScreen() {
  const { d, set } = useDesafio();
  const f = d.foge;
  const ff = (p: Partial<Draft['foge']>) => set({ foge: { ...f, ...p } });
  return (
    <GameCreationMap map={draftMap(d)} eyebrow="O que os perseguidores recebem" title="Pistas" back footer={<Btn label="Poderes" onPress={() => router.push('/desafio/foge-poderes')} />}>
      <StepsBar steps={STEPS} at={3} />
      <P>Quem foge primeiro é sorteado na sala, quando todos estiverem prontos. Em cada ronda foge outra pessoa.</P>
      <Rule t="Rasto do fugitivo" s="Nunca o GPS exacto" v on={() => {}} />
      <Rule t="Avisos de curvas por voz" s="“Virou à esquerda na Rua do Talatona”" v={f.curvas} on={(v) => ff({ curvas: v })} />
      <Rule t="Áudio direccional" s="O som vem do lado onde ele esteve" v={f.audio} on={(v) => ff({ audio: v })} />
      <Rule t="Captura automática" s="Validada pelo servidor" v={f.captura} on={(v) => ff({ captura: v })} />
      <Rule t="Voz entre perseguidores" s="Canal só da equipa" v={f.voz} on={(v) => ff({ voz: v })} />
      <Lab>{`Atraso do rasto · ${f.atrasoS} s`}</Lab>
      <Seg options={['10 s', '20 s', '30 s', '60 s']} value={[10, 20, 30, 60].indexOf(f.atrasoS)} onChange={(i) => ff({ atrasoS: [10, 20, 30, 60][i]! })} />
      <Lab>{`Alerta de proximidade · ${f.alertaM} m`}</Lab>
      <Seg options={['50 m', '100 m', '200 m']} value={[50, 100, 200].indexOf(f.alertaM)} onChange={(i) => ff({ alertaM: [50, 100, 200][i]! })} />
      <Lab>{`Vantagem · ${f.vantagemS} s`}</Lab>
      <Seg options={['30 s', '60 s', '90 s', '2 min']} value={[30, 60, 90, 120].indexOf(f.vantagemS)} onChange={(i) => ff({ vantagemS: [30, 60, 90, 120][i]! })} />
    </GameCreationMap>
  );
}

const POWERS_F = [
  { k: 'silencio', t: 'Modo Silêncio', s: 'Sem avisos de curvas nem rasto novo', d: '60 s', e: 35 },
  { k: 'falsa', t: 'Falsa Pista', s: 'Mostra uma direcção falsa, marcada como pista', d: '30 s', e: 30 },
  { k: 'invisivel', t: 'Rasto Invisível', s: 'O rasto deixa de ser desenhado', d: '45 s', e: 25 },
  { k: 'desaparecer', t: 'Desaparecimento', s: 'Sem indicadores de aproximação', d: '20 s', e: 40 },
  { k: 'zona', t: 'Zona Segura', s: 'Sem captura numa zona definida', d: '15 s', e: 35 },
  { k: 'folego', t: 'Fôlego Extra', s: 'Sabes a que distância estão', d: '30 s', e: 20 },
];
const POWERS_P = [
  { k: 'radar', t: 'Radar', s: 'Mostra a zona onde o fugitivo está', d: '10 s', e: 40 },
  { k: 'recuperar', t: 'Recuperar', s: 'Encurta o atraso do rasto para 5 s', d: '30 s', e: 30 },
  { k: 'coordenacao', t: 'Coordenação', s: 'Vês os outros perseguidores no mapa', d: '60 s', e: 25 },
  { k: 'eco', t: 'Eco', s: 'Um aviso de curva extra, mesmo em silêncio', d: '—', e: 35 },
  { k: 'cerco', t: 'Cerco', s: 'Encolhe a zona 20%', d: '45 s', e: 45 },
];
/* ═════════════ FG4 · Foge!: poderes ═════════════ */
export function FogePoderesScreen() {
  const { d, set } = useDesafio();
  const [side, setSide] = useState(0);
  const list = side ? POWERS_P : POWERS_F;
  const chosen = side ? d.foge.poderesP : d.foge.poderesF;
  const toggle = (k: string) => {
    const next = chosen.includes(k) ? chosen.filter((x) => x !== k) : chosen.length >= 3 ? chosen : [...chosen, k];
    set({ foge: { ...d.foge, ...(side ? { poderesP: next } : { poderesF: next }) } });
  };
  return (
    <GameCreationMap map={draftMap(d)} eyebrow="Escolhe 3 para cada lado" title="Poderes" back footer={<Btn label="Continuar · Entrada" onPress={() => router.push('/desafio/entrada')} />}>
      <StepsBar steps={STEPS} at={3} />
      <Seg options={[`Fugitivo ${d.foge.poderesF.length}/${POWERS_F.length}`, `Perseguidores ${d.foge.poderesP.length}/${POWERS_P.length}`]} value={side} onChange={setSide} />
      {list.map((p, i) => (
        <Person key={p.k} first={i === 0} name={p.t} sub={`${p.s} · ${p.d}`} onPress={() => toggle(p.k)} right={<View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><Text style={T.mini}>{`${p.e} ⚡`}</Text><Check on={chosen.includes(p.k)} onPress={() => toggle(p.k)} /></View>} />
      ))}
      <Summary rows={[['Energia inicial', '100 ⚡'], ['Recupera', '+5 a cada 2 min'], ['Entre poderes', '45 s no mínimo']]} />
      <Note>Não se compram poderes durante a partida.</Note>
    </GameCreationMap>
  );
}

/* ═════════════ DV2 · Revezamento: percurso e etapas ═════════════ */
export function EtapasScreen() {
  const { d, set } = useDesafio();
  const here = useHere();
  return (
    // DV2: sem cabeçalho; os passos, o mapa com as ferramentas e, por baixo, as etapas com a cor de cada uma.
    <GameRouteEditor value={d.rota} onChange={r=>set({rota:r})} center={here} eyebrow={GAME[d.jogo].t} title="Percurso e etapas" footer={<Btn label="Regras" onPress={() => router.push('/desafio/revezamento-regras')} />}>
      <View style={{ paddingHorizontal: 24, paddingVertical: 14, gap: 12 }}>
        <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ flex: 1, gap: 2 }}>
            <Txt style={{ fontFamily: 'Outfit_500Medium', fontSize: 14 }}>{d.rota?.nome ?? 'Percurso por escolher'}</Txt>
            <Text style={{ fontFamily: 'Outfit_400Regular', fontSize: 12, color: C.grey }}>Escolhido no passo Onde · aqui só divides em etapas</Text>
          </View>
          <Mini label="Mudar" href="/desafio/onde" />
        </Card>
        <Seg options={['2 etapas', '3', '4', '5', '6']} value={d.rev.etapas - 2} onChange={(i) => set({ rev: { ...d.rev, etapas: i + 2 } })} />
        <View style={{ gap: 6 }}>
          {Array.from({ length: d.rev.etapas }, (_, i) => (
            <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <View style={{ width: 22, height: 5, backgroundColor: STAGE_COLORS[i % STAGE_COLORS.length] }} />
              <Txt style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 13, flex: 1 }}>{`Etapa ${i + 1} · ${km((d.rota?.distanciaM ?? d.distanciaM) / d.rev.etapas, 1)} km`}</Txt>
              <Text style={{ fontFamily: 'Outfit_400Regular', fontSize: 12, color: C.grey }}>{i === d.rev.etapas - 1 ? `Corredor ${i + 1} · meta` : `Corredor ${i + 1} · passa em T${i + 1}`}</Text>
            </View>
          ))}
        </View>
        <Text style={{ fontFamily: 'Outfit_400Regular', fontSize: 12, color: C.grey }}>Zonas de transição com 60 m. A passagem só conta com entrada na zona e QR validado.</Text>
      </View>
    </GameRouteEditor>
  );
}

const TEAM_COLORS = [C.accent, '#2f6f8f', '#4d8a5a', '#7a4f9a'];
const STAGE_COLORS = [C.accent, C.ink, '#7a4f9a', '#4d8a5a', '#2f6f8f', '#a8842a'];

/* ═════════════ DV3 · Revezamento: regras ═════════════ */
export function RevezamentoRegrasScreen() {
  const { d, set } = useDesafio();
  const v = d.rev;
  const rv = (p: Partial<Draft['rev']>) => set({ rev: { ...v, ...p } });
  return (
    <GameCreationMap map={draftMap(d)} eyebrow="Regras da competição" title="Regras" back footer={<Btn label="Equipas e convites" onPress={() => router.push('/desafio/equipas')} />}>
      <StepsBar steps={STEPS} at={3} />
      <Lab>Quem escolhe o primeiro corredor</Lab>
      <Seg options={['Capitão', 'Organizador', 'Sorteio']} value={['capitao', 'organizador', 'sorteio'].indexOf(v.primeiro)} onChange={(i) => rv({ primeiro: (['capitao', 'organizador', 'sorteio'] as const)[i]! })} />
      <Summary rows={[['Mudar ordem depois das inscrições', 'Até 1 h antes da partida']]} />
      <Rule t="Passagem exige QR" s="QR dinâmico do próximo corredor" v={v.qr} on={(x) => rv({ qr: x })} />
      <Rule t="Penalizações" s="+30 s por desvio do percurso" v={v.penal} on={(x) => rv({ penal: x })} />
      <Rule t="Partida simultânea" s="Todas as equipas ao mesmo tempo" v={v.simultanea} on={(x) => rv({ simultanea: x })} />
      <Lab>Reservas por equipa</Lab>
      <Seg options={['0', '1', '2']} value={v.reservas} onChange={(i) => rv({ reservas: i })} />
      <Summary rows={[['Espera por ausente', `${v.esperaMin} min`], ['Tempo de passagem', 'Conta para a equipa'], ['Validação', 'GPS 20 m · ritmo máx. 2:30'], ['Contestação', '24 h, com o registo GPS']]} />
    </GameCreationMap>
  );
}

/* ═════════════ DV4 · Revezamento: equipas e convites ═════════════ */
export function EquipasScreen() {
  const { d, set } = useDesafio();
  const teams = d.rev.equipas;
  const per = d.rev.etapas;
  const [pick, setPick] = useState<number | null>(null);
  const setTeams = (t: Draft['rev']['equipas']) => set({ rev: { ...d.rev, equipas: t } });
  const byId = new Map(d.pessoas.map((p) => [p.id, p]));
  const free = d.pessoas.filter((p) => !teams.some((t) => t.ids.includes(p.id)));
  const me = useApi<any>('/eu', { refocus: false });
  return (
    <GameCreationMap map={draftMap(d)} eyebrow="Revezamento" title="Equipas" back footer={<Two ratio={[1, 1.5]}><Btn2 label="Convidar amigos" href="/desafio/amigos" /><Btn label="Continuar · Entrada" onPress={() => router.push('/desafio/entrada')} /></Two>}>
      <StepsBar steps={STEPS} at={3} />
      {/* Uma caixa por equipa com o contorno da cor dela: capitão, quem já está e as vagas livres. */}
      {teams.map((t, ti) => {
        const col = TEAM_COLORS[ti % TEAM_COLORS.length]!;
        const members = [...(ti === 0 ? [{ id: 'eu', nome: me.data?.nome ?? 'Tu' }] : []), ...t.ids.map((id) => ({ id, nome: byId.get(id)?.nome ?? 'Convidado' }))];
        return (
          <View key={ti} style={{ borderWidth: 2, borderColor: col, paddingVertical: 10, paddingHorizontal: 12 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', paddingBottom: 6 }}>
              <TextInput value={t.nome} onChangeText={(x) => setTeams(teams.map((y, j) => (j === ti ? { ...y, nome: x } : y)))} style={[Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null, { flex: 1, fontFamily: 'Outfit_600SemiBold', fontSize: 16, letterSpacing: 1.6, textTransform: 'uppercase', color: col }]} />
              <Lab>{`Capitão · ${first(members[0]?.nome ?? '—')}`}</Lab>
            </View>
            {Array.from({ length: per }, (_, k) => {
              const m = members[k];
              return (
                <View key={k} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, borderTopWidth: 1, borderColor: C.line }}>
                  {m ? (
                    <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: col, alignItems: 'center', justifyContent: 'center' }}>
                      <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 9, color: C.paper }}>{initials(m.nome)}</Text>
                    </View>
                  ) : (
                    <View style={{ width: 26, height: 26, borderRadius: 13, borderWidth: 1.5, borderStyle: 'dashed', borderColor: C.faint }} />
                  )}
                  <Txt style={{ flex: 1, fontFamily: 'Outfit_400Regular', fontSize: 14 }}>{m ? first(m.nome) : 'Vaga livre'}</Txt>
                  {m && m.id !== 'eu' ? <Mini label="Tirar" onPress={() => setTeams(teams.map((y, j) => (j === ti ? { ...y, ids: y.ids.filter((x) => x !== m.id) } : y)))} /> : m ? <St t="Tu" tone="m" /> : <Mini label={pick === ti ? 'A escolher' : 'Convidar'} filled={pick === ti} onPress={() => setPick(ti)} />}
                </View>
              );
            })}
          </View>
        );
      })}
      {pick !== null ? (
        <View>
          <Lab>{`Juntar a ${teams[pick]?.nome}`}</Lab>
          <View style={{ height: 12 }} />
          {free.map((p, i) => (
            <Person key={p.id} first={i === 0} name={p.nome} color={p.cor} onPress={() => (setTeams(teams.map((y, j) => (j === pick ? { ...y, ids: [...y.ids, p.id] } : y))), setPick(null))} right={<Mini label="Juntar" />} />
          ))}
          {!free.length ? <P>Convida amigos primeiro, ou partilha o link depois de enviar: cada um escolhe a equipa.</P> : null}
        </View>
      ) : null}
      <ActionTiles
        items={[
          { icon: 'plus', t: 'Equipa', onPress: () => setTeams([...teams, { nome: `Equipa ${teams.length + 1}`, ids: [] }]) },
          { icon: 'whatsapp', t: 'WhatsApp', onPress: () => shareText('Junta-te à minha equipa no MUNTU RUN') },
          { icon: 'community', t: 'Amigos', href: '/desafio/amigos' },
        ]}
      />
    </GameCreationMap>
  );
}

/* ═════════════ CP5 · Entrada, prémio e visibilidade ═════════════ */
export function EntradaScreen() {
  const { d, set } = useDesafio();
  const n = Math.max(2, d.jogo === 'foge' ? d.foge.jogadores : players(d));
  const pot = d.entrada === 'paga' ? d.entradaKz * n : 0;
  const pz = purse(pot, d.premios);
  const splits: number[][] = n >= 3 ? [[100], [70, 30], [60, 25, 15]] : [[100]];
  const [entradaTxt, setEntradaTxt] = useState(kz(d.entradaKz));
  return (
    <GameCreationMap map={draftMap(d)} eyebrow={`${FORMATS[d.formato].t} · ${d.rota?.nome ?? GAME[d.jogo].t}`} title="Entrada" back footer={<Btn label="Rever desafio" onPress={() => router.push('/desafio/rever')} />}>
      <StepsBar steps={STEPS} at={4} />
      <Seg options={['Grátis', 'Com entrada', 'Patrocinado']} value={['gratis', 'paga', 'patrocinado'].indexOf(d.entrada)} onChange={(i) => set({ entrada: (['gratis', 'paga', 'patrocinado'] as const)[i]! })} />
      {d.entrada === 'paga' ? (
        <>
          {/* Entrada (escreve-se) e Prémios (toca para mudar a divisão) lado a lado, como campos. */}
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={{ flex: 1 }}>
              <Input label="Entrada" value={entradaTxt} onChangeText={(t) => {
                const v = Number(t.replace(/\D/g, '')) || 0;
                setEntradaTxt(t.replace(/[^\d ]/g, ''));
                if (v >= 100) set({ entradaKz: Math.min(v, 500_000) });
              }} keyboardType="number-pad" />
            </View>
            <Press onPress={() => { const i = splits.findIndex((x) => x.join() === d.premios.join()); set({ premios: splits[(i + 1) % splits.length]! }); }} style={{ flex: 1, gap: 6 }}>
              <Lab>Prémios</Lab>
              <View style={{ minHeight: 36, justifyContent: 'center', borderBottomWidth: 1, borderColor: C.ink }}>
                <Txt style={{ fontFamily: 'Outfit_400Regular', fontSize: 16 }}>{d.premios.join(' / ')}</Txt>
              </View>
            </Press>
          </View>
          <Summary rows={[[`Bolsa · ${n} × ${kz(d.entradaKz)}`, kz(pot)], ['Taxa MUNTU RUN · 10%', `−${kz(pz.fee)}`], ...d.premios.map((p, i) => [`${i + 1}.º lugar · ${p}%`, kz(pz.places[i]!)] as [string, string])]} />
        </>
      ) : d.entrada === 'patrocinado' ? (
        <Note>Os desafios patrocinados são propostos por marcas. Fala com uma em Marcas · Propor desafio.</Note>
      ) : null}
      <Lab>Quem vê</Lab>
      <View style={{ flexDirection: 'row', gap: 4, padding: 4, backgroundColor: C.sand }}>
        {([['Privado', 'lock'], ['Público', 'globe']] as [string, IconName][]).map(([t, ic], i) => (
          <Press key={t} feedback="select" scaleTo={1} onPress={() => set({ publico: !!i })} style={{ flex: 1, height: 32, flexDirection: 'row', gap: 4, alignItems: 'center', justifyContent: 'center', backgroundColor: (d.publico ? 1 : 0) === i ? C.paper : 'transparent' }}>
            <Icon name={ic} size={13} />
            <Text style={T.chip}>{t}</Text>
          </Press>
        ))}
      </View>
      <P>Privado: só convidados e quem tiver o link. Público: aparece em Abertos perto de ti e quem quiser pede para entrar.</P>
      {d.entrada === 'paga' ? <Summary rows={[[`Menos de 2 pagos até ${fmtWhen(new Date(startDate(d).getTime() - 12 * 3600_000))}`, 'Devolvemos tudo']]} /> : null}
    </GameCreationMap>
  );
}

/** Dados da sala a partir do rascunho. */
function roomData(d: Draft) {
  return {
    onde: d.onde,
    formato: d.formato,
    distanciaM: d.jogo === 'sombra' ? d.distanciaM : d.rota?.distanciaM ?? d.distanciaM,
    percurso: d.rota?.pontos ?? null,
    pontos: (d.rota?.obrigatorios ?? []).map(([lat, lng]) => ({ lat, lng })),
    local: d.rota?.local ?? null,
    ganha: d.ganha,
    tempoMin: d.ganha === 'distancia' ? d.tempoMin : null,
    marcaS: d.jogo === 'sombra' ? d.marcaS : null,
    comeco: d.onde === 'distancia' ? d.comeco : 'mesmo',
    janelaH: d.comeco === 'janela' ? d.janelaH : null,
    tentativas: d.tentativas,
    regras: d.regras,
    checkin: d.checkin,
    partidaOrganizador: d.partidaOrg,
    esperarMin: d.esperar ? 5 : 0,
    entradaKz: d.entrada === 'paga' ? d.entradaKz : 0,
    premios: d.premios,
    vagas: d.jogo === 'foge' ? d.foge.jogadores : FORMATS[d.formato].n[1],
    aprovacao: d.publico,
    respostasAte: new Date(startDate(d).getTime() - 12 * 3600_000).toISOString(),
    ...(d.jogo === 'foge' ? { zona: { raioM: d.foge.raio }, vantagemS: d.foge.vantagemS, atrasoS: d.foge.atrasoS, alertaM: d.foge.alertaM, poderes: { fugitivo: d.foge.poderesF, perseguidores: d.foge.poderesP }, pistas: { curvas: d.foge.curvas, audio: d.foge.audio, voz: d.foge.voz } } : {}),
    ...(d.jogo === 'revezamento' ? { etapas: d.rev.etapas, revezamento: { primeiro: d.rev.primeiro, qr: d.rev.qr, penalizacoes: d.rev.penal, simultanea: d.rev.simultanea, reservas: d.rev.reservas }, equipas: d.rev.equipas } : {}),
  };
}

/* ═════════════ CP6 · Rever e enviar (CP6·P/X/R/C no PayFlow) ═════════════ */
export function ReverScreen() {
  const { d, set } = useDesafio();
  const me = useApi<any>('/eu', { refocus: false });
  const [roomId, setRoomId] = useState<string | null>(null);
  const [pay, setPay] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const names = [first(me.data?.nome ?? 'Tu'), ...d.pessoas.map((p) => first(p.nome))];
  const title = d.titulo.trim() || (d.rota ? `Desafio · ${d.rota.nome.split(' · ')[0]}` : `${GAME[d.jogo].t} · ${FORMATS[d.formato].t}`);
  const pz = purse(d.entradaKz * Math.max(2, players(d)), d.premios);
  const create = useAction(async (draft: boolean) => {
    let id = roomId;
    if (!id) {
      const r = await api<Room>('/desafios', { method: 'POST', body: { jogo: d.jogo, titulo: title.slice(0, 80), dados: roomData(d), visibilidade: d.publico ? 'publica' : 'convite', comeca: startDate(d).toISOString(), convidados: d.pessoas.map((p) => p.id) } });
      id = r.id;
      setRoomId(id);
      if (d.sms.length) await api(`/salas/${id}/convidar-sms`, { method: 'POST', body: { telefones: d.sms } }).catch(() => {});
    }
    if (draft) {
      setNote('Rascunho guardado. Encontras em Competir · A organizar.');
      return;
    }
    if (d.entrada === 'paga') setPay(true);
    else {
      await api(`/salas/${id}/enviar`, { method: 'POST' });
      router.replace(`/desafio/convites?id=${id}`);
    }
  });
  return (
    <GameCreationMap map={draftMap(d)} eyebrow="Novo desafio" title="Rever"
      back
      footer={
        <View style={{ gap: 6 }}>
          {create.error ? <Note tone="r">{create.error}</Note> : null}
          {note ? <Note tone="g">{note}</Note> : null}
          <Two>
            <Btn2 label="Rascunho" onPress={() => create.run(true)} />
            <Btn label={create.busy ? 'A criar…' : d.entrada === 'paga' ? 'Pagar e enviar' : 'Enviar convites'} disabled={create.busy} onPress={() => create.run(false)} />
          </Two>
        </View>
      }
    >
      <StepsBar steps={STEPS} at={5} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Faces people={[{ nome: names[0] ?? 'Tu', cor: C.accent }, ...d.pessoas.slice(0, 3).map((x) => ({ nome: x.nome, cor: x.cor, foto: x.foto }))]} ring={C.paper} />
        <View style={{ flex: 1, gap: 2 }}>
          <Txt style={{ fontFamily: 'Outfit_500Medium', fontSize: 14 }} numberOfLines={1}>{names.map((x) => first(x)).join(', ').replace(/, ([^,]*)$/, ' e $1')}</Txt>
          <Text style={{ fontFamily: 'Outfit_400Regular', fontSize: 12, color: C.muted }}>{`${FORMATS[d.formato].t} · ${d.onde === 'distancia' ? 'à distância' : 'presencial'}`}</Text>
        </View>
      </View>
      <Summary
        rows={[
          ['Jogo', `${GAME[d.jogo].t}${d.distanciaM && d.jogo !== 'foge' ? ` · ${km(d.rota?.distanciaM ?? d.distanciaM, 1)} km` : ''}${d.rota?.obrigatorios?.length ? ` · ${d.rota.obrigatorios.length} pontos` : ''}`],
          ['Onde', d.rota?.nome ?? (d.onde === 'distancia' ? 'Cada um na sua cidade' : 'A escolher')],
          ['Quando', d.comeco === 'janela' && d.onde === 'distancia' ? `Janela de ${d.janelaH} h desde ${fmtWhen(startDate(d))}` : fmtWhen(startDate(d))],
          ['Regras', `GPS 20 m · ${d.tentativas} tentativa${d.tentativas > 1 ? 's' : ''}`],
          ['Entrada', d.entrada === 'paga' ? `${kz(d.entradaKz)} cada` : 'Grátis'],
          ...(d.entrada === 'paga' ? [['Prémios', pz.places.map((p) => kz(p)).join(' + ')] as [string, string]] : []),
          ['Quem vê', d.publico ? 'Público · pedidos para entrar' : 'Privado · link activo'],
          ...(d.entrada === 'paga' ? [['Pagas agora', kz(d.entradaKz)] as [string, string]] : []),
        ]}
      />
      <P>Ao enviar aceitas o regulamento. Cancelas sem custo até alguém pagar.</P>
      <PayFlow open={pay} target={roomId ? { para: 'sala', alvo: roomId } : null} titulo={title} onClose={() => setPay(false)} onPaid={() => router.replace(`/desafio/convites?id=${roomId}`)} note="Fica cativo até ao resultado. Se for anulado, volta sem taxa." />
    </GameCreationMap>
  );
}

/* ═════════════ CP7 · Convites (e CP7L · partilhar link) ═════════════ */
export function ConvitesScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useRoom(id, 6000);
  const [link, setLink] = useState<any>(null);
  const [share, setShare] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => {
    if (id) api(`/salas/${id}/link`, { method: 'POST' }).then(setLink).catch(() => {});
  }, [id]);
  const r = q.data;
  if (!r) return <Screen back eyebrow="Convites" title="…">{q.error ? <Problem error={q.error} onRetry={q.reload} /> : <Loading />}</Screen>;
  const fee = r.dados.entradaKz ?? 0;
  const paid = r.membros.filter((m) => ['pago', 'pronto'].includes(m.estado));
  const pending = r.membros.filter((m) => ['convidado', 'aceite', 'inscrito'].includes(m.estado));
  const remind = async (ids?: string[]) => {
    const x = await api<any>(`/salas/${id}/lembrar`, { method: 'POST', body: { atletas: ids } }).catch(() => null);
    setMsg(x ? `Lembrete enviado a ${x.lembrados}.` : 'Não foi possível lembrar agora.');
  };
  return (
    <Screen back eyebrow={`${r.titulo} · ${fmtWhen(r.comeca)}`} title="Convites" footer={<Two><Btn2 label="Cancelar" href={`/organizar/cancelar?id=${id}`} /><Btn label="Abrir sala" href={`/desafio/sala?id=${id}`} /></Two>}>
      <Stats items={[[String(paid.length), 'Pagaram'], [String(pending.length), pending.length === 1 ? 'Pendente' : 'Pendentes'], [`${r.membros.length}/${r.dados.vagas ?? r.membros.length}`, 'Lugares']]} />
      {r.membros.map((m, i) => (
        <Person key={m.atletaId} first={i === 0} name={m.nome} color={m.cor} photo={m.foto} me={m.eu} sub={m.papel === 'organizador' ? 'Organizas' : ['pago', 'pronto'].includes(m.estado) ? `Aceitou e pagou${m.dados.pagoEm ? ` · ${hhmm(m.dados.pagoEm)}` : ''}` : m.estado === 'convidado' ? `Responde até ${fmtWhen(r.dados.respostasAte)}` : 'Aceitou · falta pagar'} status={fee ? (['pago', 'pronto'].includes(m.estado) ? 'Pago' : undefined) : undefined} tone="g" right={!m.eu && !['pago', 'pronto'].includes(m.estado) ? <Mini label="Lembrar" onPress={() => remind([m.atletaId])} /> : undefined} />
      ))}
      {msg ? <Note tone="g">{msg}</Note> : null}
      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Icon name="link" size={18} />
        <View style={{ flex: 1, gap: 2 }}>
          <Lab>Link do convite</Lab>
          <Txt style={{ fontFamily: 'Outfit_500Medium', fontSize: 14 }}>{link?.link?.replace(/^https?:\/\//, '') ?? '…'}</Txt>
        </View>
        <Mini label="Partilhar" onPress={() => setShare(true)} />
      </Card>
      <Summary rows={[['Começa com', `Mínimo 2 pagos · já tens ${paid.length}`], ['Se alguém não pagar', r.membros.length > 2 ? 'O formato ajusta e a bolsa também' : 'Devolvemos tudo']]} />
      <Sheet open={share} onClose={() => setShare(false)}>
        <Lab>Partilhar convite</Lab>
        <Txt style={T.h3}>{link?.lugaresLivres != null ? `${link.lugaresLivres} lugar${link.lugaresLivres === 1 ? '' : 'es'} livre${link.lugaresLivres === 1 ? '' : 's'}` : 'Convite'}</Txt>
        {link ? (
          <View style={{ alignItems: 'center' }}>
            <QR text={link.link} size={180} />
          </View>
        ) : null}
        <Summary rows={[['Link', link?.link?.replace(/^https?:\/\//, '') ?? '…'], ['Válido até', fmtWhen(link?.validoAte)]]} />
        <Two>
          <Btn2 label="Copiar" onPress={async () => (await Clipboard.setStringAsync(link?.link ?? ''), setMsg('Copiado'))} />
          <Btn label="WhatsApp · SMS · Mais" onPress={() => shareText(`${r.titulo}: aceita o desafio no MUNTU RUN · ${link?.link ?? ''}`)} />
        </Two>
        <P>Quem abrir o link vê o desafio mesmo sem a app. Só entra enquanto houver lugar.</P>
        <Btn2 label="Fechar" onPress={() => setShare(false)} />
      </Sheet>
    </Screen>
  );
}

/* ═════════════ CP8 · Convite recebido (e CP8·P/X/R/C) ═════════════ */
export function ConviteScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useRoom(id);
  const here = useHere();
  const [pay, setPay] = useState(false);
  const [busy, setBusy] = useState(false);
  const r = q.data;
  if (!r) return <Screen back eyebrow="Convite" title="…">{q.error ? <Problem error={q.error} onRetry={q.reload} /> : <Loading />}</Screen>;
  const owner = r.membros.find((m) => m.papel === 'organizador');
  const fee = r.dados.entradaKz ?? 0;
  const paid = r.membros.filter((m) => ['pago', 'pronto'].includes(m.estado));
  const pz = purse(fee * Math.max(2, r.dados.vagas ?? r.membros.length), r.dados.premios ?? [100]);
  const loc = r.dados.local;
  const away = loc && here ? Math.round(Math.hypot((loc.lat - here.latitude) * 111, (loc.lng - here.longitude) * 111) * 10) / 10 : null;
  const done = r.eu && ['pago', 'pronto'].includes(r.eu.estado);
  const accept = async () => {
    if (done) return router.replace(`/desafio/sala?id=${id}`);
    if (!fee) {
      setBusy(true);
      await joinRoom(id).catch(() => {});
      setBusy(false);
      return router.replace(`/desafio/sala?id=${id}`);
    }
    setPay(true);
  };
  return (
    <Screen back eyebrow={`Convite · expira ${fmtWhen(r.dados.respostasAte)}`} title={`${first(owner?.nome ?? 'Alguém')} desafia-te`} footer={done ? <Btn label="Abrir sala" href={`/desafio/sala?id=${id}`} /> : <View style={{ gap: 6 }}><Two><Btn2 label="Recusar" onPress={async () => (await leaveRoom(id, true).catch(() => {}), router.replace('/competir'))} /><Btn2 label="Contrapropor" href={`/desafio/contraproposta?id=${id}`} /></Two><Btn label={busy ? 'A entrar…' : fee ? 'Aceitar e pagar' : 'Aceitar'} onPress={accept} /></View>}>
      <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
        <Faces people={r.membros.slice(0, 4).map((m) => ({ nome: m.nome, cor: m.cor, foto: m.foto }))} ring={C.paper} />
        <St t={r.dados.onde === 'distancia' ? 'À distância' : 'Presencial'} tone="o" />
        <St t={FORMATS[r.dados.formato as Draft['formato']]?.t ?? 'Desafio'} tone="m" />
      </View>
      <Summary
        rows={[
          ['Jogo', `${GAME[(r.dados.jogo as Jogo) ?? 'corrida']?.t ?? 'Desafio'}${r.dados.distanciaM ? ` · ${km(r.dados.distanciaM, 1)} km` : ''}${r.dados.pontos?.length ? ` · ${r.dados.pontos.length} pontos` : ''}`],
          ['Onde', `${loc?.nome ?? (r.dados.onde === 'distancia' ? 'Cada um na sua cidade' : '—')}${away != null ? ` · a ${away.toString().replace('.', ',')} km de ti` : ''}`],
          ['Quando', fmtWhen(r.comeca)],
          ['Entrada', fee ? kz(fee) : 'Grátis'],
          ...(fee ? [['Prémios', pz.places.map((p, i) => `${i + 1}.º ${kz(p)}`).join(' · ')] as [string, string]] : []),
          ['Já pagaram', paid.length ? paid.map((m) => first(m.nome)).join(' e ') : 'Ninguém ainda'],
        ]}
      />
      {r.dados.percurso?.length ? <RealMap height={160} route={(r.dados.percurso as number[][]).map(toLL)} fit={(r.dados.percurso as number[][]).map(toLL)} interactive={false} /> : null}
      <PayFlow open={pay} target={{ para: 'sala', alvo: id }} titulo={r.titulo} onClose={() => setPay(false)} onPaid={() => router.replace(`/desafio/sala?id=${id}`)} note="Fica cativo até ao resultado. Se for anulado, volta sem taxa." />
    </Screen>
  );
}

/* ═════════════ CP8C · Contraproposta ═════════════ */
export function ContrapropostaScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useRoom(id);
  const r = q.data;
  const [dist, setDist] = useState<number | null>(null);
  const [fee, setFee] = useState<number | null>(null);
  const [day, setDay] = useState(0);
  const [msg, setMsg] = useState('');
  const send = useAction(async () => {
    const mud: Record<string, unknown> = {};
    if (dist && dist !== r?.dados.distanciaM) mud.distanciaM = dist;
    if (fee !== null && fee !== r?.dados.entradaKz) mud.entradaKz = fee;
    if (day && r?.comeca) mud.comeca = new Date(new Date(r.comeca).getTime() + day * 86_400_000 + 30 * 60_000).toISOString();
    await api(`/salas/${id}/contraproposta`, { method: 'POST', body: { mudancas: mud, mensagem: msg } });
    router.replace(`/sala-chat?id=${id}`);
  });
  if (!r) return <Screen back eyebrow="Contraproposta" title="…">{q.error ? <Problem error={q.error} onRetry={q.reload} /> : <Loading />}</Screen>;
  const d0 = dist ?? r.dados.distanciaM ?? 10000;
  const f0 = fee ?? r.dados.entradaKz ?? 0;
  const o = r.membros.find((m) => m.papel === 'organizador');
  const dists = [10000, 21100, 42200];
  const fees = [0, 5000, 10000];
  const newDate = day && r.comeca ? new Date(new Date(r.comeca).getTime() + day * 86_400_000 + 30 * 60_000) : null;
  // Linha "antes → depois": o valor antigo riscado e o novo a laranja (só quando muda).
  const change = (k: string, before: string, after: string) => (
    <View key={k} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 9, borderTopWidth: 1, borderColor: C.dkLine }}>
      <Text style={{ fontFamily: 'Outfit_400Regular', fontSize: 14, color: C.dkMuted }}>{k}</Text>
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'baseline' }}>
        {before !== after ? <Text style={{ fontFamily: 'Outfit_400Regular', fontSize: 13, color: C.dkMuted, textDecorationLine: 'line-through' }}>{before}</Text> : null}
        <Text style={{ fontFamily: 'Outfit_500Medium', fontSize: 14, color: before !== after ? C.accent : C.paper }}>{after}</Text>
      </View>
    </View>
  );
  const when0 = r.comeca ? `${weekday(r.comeca).slice(0, 3)} ${hhmm(r.comeca)}` : 'A combinar';
  return (
    <Screen dark back eyebrow={`Desafio ${o ? `${o.dados?.sexo === 'm' ? 'do' : 'da'} ${first(o.nome)}` : ''}`} title="Contraproposta" footer={<View style={{ gap: 6 }}>{send.error ? <Note tone="r">{send.error}</Note> : null}<Two ratio={[1, 1.5]}><Btn2 label="Voltar" onPress={() => router.back()} /><Btn label={send.busy ? 'A enviar…' : 'Enviar'} onPress={send.run} /></Two></View>}>
      <Lab>O que mudas</Lab>
      <View>
        {change('Distância', `${km(r.dados.distanciaM ?? 0, 1)} km`, `${km(d0, 1)} km`)}
        {change('Entrada', kz(r.dados.entradaKz ?? 0), f0 ? kz(f0) : 'Sem entrada')}
        {change('Data', when0, newDate ? `${weekday(newDate).slice(0, 3)} ${hhmm(newDate)}` : when0)}
        {change('Partida', r.dados.onde === 'distancia' ? 'À distância' : 'Ao vivo', r.dados.onde === 'distancia' ? 'À distância' : 'Ao vivo')}
      </View>
      <Lab>Distância</Lab>
      <Chips options={dists.map((m) => `${km(m, m % 1000 ? 1 : 0)} km`)} value={[dists.indexOf(d0)]} onChange={(v) => setDist(dists[v[0] ?? 0]!)} />
      <Lab>Entrada</Lab>
      <Chips options={fees.map((v) => (v ? kz(v) : 'Sem entrada'))} value={[fees.indexOf(f0)]} onChange={(v) => setFee(fees[v[0] ?? 0]!)} />
      <Lab>Data</Lab>
      <Chips options={['Igual', '+1 dia', '+2 dias']} value={[day]} onChange={(v) => setDay(v[0] ?? 0)} />
      <Input label="Mensagem" value={msg} onChangeText={setMsg} placeholder="Em 10 km ganhas tu. Vamos à meia?" multiline />
      <Summary rows={[['Prémio ao vencedor', kz(purse(f0 * 2, [100]).places[0]!)], ['Pagas ao enviar', f0 ? kz(f0) : '0 Kz']]} />
    </Screen>
  );
}

/* ═════════════ CP10 · Sala presencial / CP11 · à distância / CP11B · janela ═════════════ */
export function SalaScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useRoom(id, 4000);
  const me = useSession((s) => s.userId);
  const here = useHere();
  const [payFor, setPayFor] = useState<RoomMember | null>(null);
  const msgs = useMessages(`sala:${id}`, 5000);
  const [m, setM] = useState<PayMethod | undefined>();
  const [muted, setMuted] = useState(false);
  const r = q.data;
  const left = useLeft(r?.comeca);
  // Check-in pelo GPS a menos de 50 m da partida.
  useEffect(() => {
    if (!r || !me || !here || !isRunParticipant(r) || r.eu?.dados?.checkin) return;
    if (!Number.isFinite(r.dados.local?.lat) || !Number.isFinite(r.dados.local?.lng)) return;
    const dkm = Math.hypot((r.dados.local.lat - here.latitude) * 111_000, (r.dados.local.lng - here.longitude) * 111_000);
    patchMember(id, me, { dados: { aM: Math.round(dkm), checkin: dkm <= 50 } }).catch(() => {});
  }, [r?.id, here?.latitude, here?.longitude]);
  useEffect(() => {
    if (!r || r.estado !== 'a_decorrer' || !isRunParticipant(r)) return;
    if (r.tipo === 'foge') router.replace(`/foge/ao-vivo?id=${id}`);
    else if (r.tipo === 'despique-vivo' && r.eu?.equipa) router.replace(`/despique-vivo?id=${id}`);
    else if (r.tipo === 'desafio' || r.dados.jogo === 'revezamento') router.replace(`/desafio/ao-vivo?id=${id}`);
    else router.replace(`/sala?id=${id}`);
  }, [id, r?.estado, r?.eu?.estado]);
  if (!r) return <Screen back eyebrow="Sala" title="…">{q.error ? <Problem error={q.error} onRetry={q.reload} /> : <Loading />}</Screen>;
  const fee = r.dados.entradaKz ?? 0;
  const list = r.membros.filter((x) => !['recusado', 'saiu', 'pedido'].includes(x.estado));
  const paid = list.filter((x) => ['pago', 'pronto'].includes(x.estado));
  const dist = r.dados.onde === 'distancia';
  const janela = dist && r.dados.comeco === 'janela';
  const foge = r.tipo === 'foge';
  const last = (msgs.data ?? []).slice(-2);
  const lastOther = [...(msgs.data ?? [])].reverse().find((x: any) => !x.eu && x.tipo !== 'sistema') as any;
  const route = ((r.dados.percurso ?? []) as [number, number][]).map(([latitude, longitude]) => ({ latitude, longitude }));
  const ready = list.filter((x) => x.estado === 'pronto' || x.dados.pronto).length;
  const myReady = !!r.eu?.dados?.pronto || r.eu?.estado === 'pronto';
  const start = async () => {
    await patchRoom(id, { estado: 'a_decorrer', dados: { partidaEm: new Date().toISOString() } }).catch(() => {});
    q.reload();
  };
  const draw = async () => {
    // FG7S · Sorteio de quem foge (registado na sala).
    const pool = list.filter((x) => !x.dados.fugiu);
    const pick = pool[Math.floor(Math.random() * pool.length)];
    if (!pick) return;
    for (const x of list) await patchMember(id, x.atletaId, { papel: x.atletaId === pick.atletaId ? 'fugitivo' : 'perseguidor' }).catch(() => {});
    await patchRoom(id, { dados: { sorteio: { fugitivo: pick.atletaId, nome: pick.nome, ronda: (r.dados.sorteio?.ronda ?? 0) + 1, em: new Date().toISOString() } } }).catch(() => {});
    await sendMessage(`sala:${id}`, { tipo: 'sistema', texto: `Sorteio: ${first(pick.nome)} foge.` }).catch(() => {});
    q.reload();
  };
  const sorteio = r.dados.sorteio as { fugitivo: string; nome: string; ronda: number } | undefined;
  return (
    <Screen
      bare
      flush
      footer={
        <View style={{ gap: 6 }}>
          {janela ? (
            <Btn label="Correr agora" href={`/desafio/ao-vivo?id=${id}`} />
          ) : foge && r.gerir && !sorteio ? (
            <Btn label={`${ready === list.length ? 'Todos prontos · ' : ''}sortear quem foge`} disabled={paid.length < 2 && fee > 0} onPress={draw} />
          ) : foge && sorteio ? (
            <Btn label="Ver o meu papel" href={`/foge?id=${id}`} />
          ) : r.gerir && (r.dados.partidaOrganizador ?? true) ? (
            <Two>
              <Btn2 label="Chat" href={`/sala-chat?id=${id}`} />
              <Btn label="Partir" onPress={start} />
            </Two>
          ) : (
            <Two>
              <Btn2 label="Chat" href={`/sala-chat?id=${id}`} />
              <Btn label={myReady ? 'Pronto ✓' : 'Estou pronta'} onPress={async () => (me && (await patchMember(id, me, { dados: { pronto: !myReady } }).catch(() => {})), q.reload())} />
            </Two>
          )}
        </View>
      }
    >
      {/* Mapa do percurso com o ✕ e o contador da partida por cima (CP10). */}
      <View>
        <RealMap height={170} center={r.dados.local ? { latitude: r.dados.local.lat, longitude: r.dados.local.lng } : here ?? LUANDA} zoom={15} me={here} route={route.length ? route : undefined} start={route[0] ?? (r.dados.local ? { latitude: r.dados.local.lat, longitude: r.dados.local.lng } : null)} fit={route.length ? route : undefined} interactive={false} />
        <Press onPress={() => (router.canGoBack() ? router.back() : router.replace('/competir'))} hitSlop={10} style={{ position: 'absolute', left: 16, top: 12, width: 26, height: 26, borderWidth: 1, borderColor: C.ink, backgroundColor: C.paper, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="close" size={16} />
        </Press>
        <View style={{ position: 'absolute', right: 16, top: 12, backgroundColor: C.ink, paddingVertical: 8, paddingHorizontal: 12, alignItems: 'flex-end' }}>
          <Text style={[T.lab, { color: C.dkMuted }]}>{janela ? 'Fecha em' : `Partida ${r.comeca ? hhmm(r.comeca) : ''}`}</Text>
          <Text style={{ fontFamily: 'Outfit_300Light', fontSize: 24, color: C.paper, fontVariant: ['tabular-nums'] }}>{left ?? '…'}</Text>
        </View>
      </View>
      <View style={{ paddingHorizontal: 24, paddingVertical: 14, gap: 12 }}>
        <Lab>{`${r.titulo} · ${FORMATS[r.dados.formato as Draft['formato']]?.t ?? ''} · ${dist ? (janela ? 'janela' : 'à distância') : 'presencial'}`}</Lab>
        {/* Sala de voz: a última coisa dita, quantos estão ligados, falar e silenciar. */}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: C.sand, paddingVertical: 10, paddingHorizontal: 12 }}>
          {lastOther ? (
            <View style={{ borderRadius: 22, borderWidth: 3, borderColor: C.accent, padding: 2 }}>
              <Face uri={lastOther.foto} name={lastOther.nome} color={lastOther.cor} size={30} />
            </View>
          ) : (
            <Icon name="mic" size={22} />
          )}
          <View style={{ flex: 1, gap: 2 }}>
            <Txt style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 12 }} numberOfLines={1}>{lastOther ? `${first(lastOther.nome)}: “${lastOther.texto}”` : 'Sala de voz'}</Txt>
            <Lab>{`Sala de voz · ${list.filter((x) => x.dados.voz).length} ligados`}</Lab>
          </View>
          <Press href={`/sala-chat?id=${id}`} accessibilityLabel="Falar" style={{ width: 36, height: 36, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="mic" size={18} />
          </Press>
          <Press onPress={() => setMuted(!muted)} accessibilityLabel={muted ? 'Ligar som' : 'Silenciar'} style={{ width: 36, height: 36, borderWidth: 1, borderColor: C.ink, alignItems: 'center', justifyContent: 'center', backgroundColor: muted ? C.ink : 'transparent' }}>
            <Icon name={muted ? 'mute' : 'speaker'} size={16} color={muted ? C.paper : C.ink} />
          </Press>
        </View>
        {fee ? <Progress2 l={`Pagamentos · ${paid.length} de ${list.length}`} r={`${kz(paid.length * fee)} / ${kz(list.length * fee)}`} pct={(paid.length / Math.max(1, list.length)) * 100} /> : null}
        {list.map((x, i) => {
          const pago = ['pago', 'pronto'].includes(x.estado);
          const sub = janela ? (x.dados.terminou ? `Correu ${x.dados.em ? fmtWhen(x.dados.em) : ''} · tempo escondido` : `Falta correr · ${r.dados.tentativas ?? 1} tentativa`) : dist ? `${x.dados.cidade ?? ''} GPS ${x.dados.acc ? `±${x.dados.acc} m` : '—'}` : x.dados.checkin ? `Check-in · a ${x.dados.aM ?? 0} m` : x.dados.aM ? `A ${x.dados.aM >= 1000 ? `${km(x.dados.aM, 1)} km` : `${x.dados.aM} m`}` : 'Por chegar';
          return (
            <Person
              key={x.atletaId}
              first={i === 0}
              name={x.nome}
              color={x.cor}
              photo={x.foto}
              me={x.eu}
              sub={`${sub}${fee ? (pago ? ` · pagou${x.dados.pagoEm ? ` ${fmtWhen(x.dados.pagoEm)}` : ''}` : ' · por pagar') : ''}`}
              status={foge ? (x.dados.pronto || x.estado === 'pronto' ? 'Pronto' : undefined) : fee ? (pago ? 'Pago' : undefined) : undefined}
              tone="g"
              right={!pago && fee && !x.eu ? <View style={{ flexDirection: 'row', gap: 4 }}><Mini label="Lembrar" onPress={() => api(`/salas/${id}/lembrar`, { method: 'POST', body: { atletas: [x.atletaId] } }).catch(() => {})} /><Mini label="Pagar por" filled onPress={() => (setM(undefined), setPayFor(x))} /></View> : undefined}
            />
          );
        })}
        {foge ? <Summary rows={[['Zona', `${km(r.dados.zona?.raioM ?? 1100, 1)} km de raio`], ['Vantagem', `${r.dados.vantagemS ?? 60} s`], ['Poderes', '3 por lado']]} /> : null}
        {sorteio ? (
          <Card tone="orange">
            <Lab color={C.ink}>{`Sorteio · ronda ${sorteio.ronda}`}</Lab>
            <Txt style={[T.h3, { color: C.ink }]}>{sorteio.fugitivo === me ? 'Tu foges' : `${first(sorteio.nome)} foge`}</Txt>
            <P color={C.ink}>Em cada ronda foge outra pessoa, até todos terem fugido uma vez. Sorteio aleatório e registado.</P>
          </Card>
        ) : null}
        {last.length ? (
          <View style={{ gap: 8 }}>
            {last.map((x: any) => (
              <Bubble key={x.id} m={x} />
            ))}
          </View>
        ) : null}
        <Composer onSend={async (t) => (await sendMessage(`sala:${id}`, { texto: t }), msgs.reload())} placeholder="Escrever na sala" />
      </View>
      <PayFlow open={!!payFor} target={payFor ? { para: 'sala', alvo: id, extra: { por: [payFor.atletaId] } } : null} titulo={payFor ? `Pagar por ${first(payFor.nome)} · ${r.titulo}` : ''} method={m} onClose={() => setPayFor(null)} onPaid={() => q.reload()} note={payFor ? `Pagas a entrada de ${first(payFor.nome)}. Fica registado no histórico de pagamentos.` : undefined} />
    </Screen>
  );
}
function Progress2({ l, r, pct }: { l: string; r: string; pct: number }) {
  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Lab>{l}</Lab>
        <Txt style={T.small}>{r}</Txt>
      </View>
      <Bar pct={pct} />
    </View>
  );
}

/* ═════════════ CP12 duelo · CP13 trio e grupo · CP14 equipas ═════════════ */
export function AoVivoScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [go, setGo] = useState(false);
  const q = useRoom(id);
  if (!q.data) return <Screen dark back eyebrow="Ao vivo" title="…">{q.error ? <Problem error={q.error} /> : <Loading />}</Screen>;
  const r = q.data;
  const challenge = r.tipo === 'desafio' || (r.tipo === 'despique-vivo' && r.dados.jogo === 'revezamento' && !r.eu?.equipa);
  const windowOpen = r.estado === 'aberta' && r.dados.onde === 'distancia' && r.dados.comeco === 'janela';
  if (!challenge || !isRunParticipant(r) || (r.estado !== 'a_decorrer' && !windowOpen)) {
    return <Screen back eyebrow="Desafio" title={r.titulo}><Empty title="Não é possível iniciar a corrida aqui" action={<Mini label="Ver sala" href={`/sala?id=${r.id}`} />} /></Screen>;
  }
  if (!go) return <Countdown label={`${q.data.titulo}${q.data.dados.distanciaM ? ` · ${km(q.data.dados.distanciaM, 1)} km` : ''} · ${q.data.membros.length} corredores`} onGo={() => setGo(true)} onCancel={() => router.back()} />;
  return <AoVivo key={id} r0={r} />;
}
function AoVivo({ r0 }: { r0: Room }) {
  const id = r0.id;
  const target = r0?.dados.ganha === 'distancia' ? undefined : (r0?.dados.distanciaM as number | undefined);
  const { tr, room, board } = useLiveRoom(id, target);
  const me = useSession((s) => s.userId);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const r = room.data ?? r0;
  const msgs = useMessages(`sala:${id}`, 5000);
  const lastMsg = (msgs.data ?? []).slice(-1)[0];
  const teams = r?.dados.formato === 'equipas';
  const duel = board.length === 2;
  const endAt = r?.dados.tempoMin && r.dados.partidaEm ? new Date(r.dados.partidaEm).getTime() + r.dados.tempoMin * 60_000 : null;
  useEffect(() => {
    if (tr.state === 'idle') tr.start().then((ok) => ok && (haptic('heavy'), sound('go')));
  }, []);
  useEffect(() => {
    if (target && tr.distM >= target && tr.state === 'running' && !saving) finish();
  }, [tr.distM >= (target ?? Infinity)]);
  useEffect(() => {
    if (!endAt) return;
    const t = setInterval(() => Date.now() >= endAt && tr.state === 'running' && !saving && finish(), 1000);
    return () => clearInterval(t);
  }, [endAt, tr.state]);
  const finish = async () => {
    setSaving(true);
    const s = await saveLive(id, tr, me);
    if (s.error) {
      setErr(s.error);
      setSaving(false);
      return;
    }
    if (s.actId) await api(`/salas/${id}/resultado`, { method: 'POST', body: { actividadeId: s.actId } }).catch(() => {});
    router.replace(`/desafio/resultado?id=${id}`);
  };
  const mine = board.find((b) => b.eu);
  const other = board.find((b) => !b.eu);
  const lead = duel && other ? Math.round(tr.distM - other.d) : 0;
  const teamSums = teams ? Object.entries(board.reduce((acc: Record<string, { d: number; names: string[] }>, b) => ({ ...acc, [b.equipa ?? '—']: { d: (acc[b.equipa ?? '—']?.d ?? 0) + b.d, names: [...(acc[b.equipa ?? '—']?.names ?? []), `${first(b.nome)} ${km(b.d, 1)}`] } }), {})) : [];
  const [muted, setMuted] = useState(false);
  const watching = (r?.membros ?? []).filter((m) => m.papel === 'espectador').length;
  if (tr.state === 'idle' && tr.error) {
    return <Screen back eyebrow="Desafio" title="Localização"><Problem error={tr.error} onRetry={() => tr.start()} /></Screen>;
  }
  return (
    <Screen
      dark
      bare
      flush
      footer={
        <View style={{ gap: 6 }}>
          <Two>
            <Press href={`/sala-chat?id=${id}`} style={{ height: 50, flexDirection: 'row', gap: 10, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: C.paper }}>
              <Icon name="mic" size={16} color={C.paper} />
              <Text style={[T.btn, { color: C.paper }]}>Voz</Text>
            </Press>
            <Btn label={saving ? 'A guardar…' : tr.state === 'paused' ? 'Retomar' : 'Pausar'} onPress={() => (tr.state === 'paused' ? tr.resume() : tr.pause())} />
          </Two>
          {tr.state === 'paused' ? <Btn2 label="Terminar e guardar" onPress={finish} /> : null}
        </View>
      }
    >
      {/* Mapa escuro em cima, com o tempo ao vivo e (à distância) onde corre o outro. */}
      <View>
        <RealMap dark height={290} follow={tr.pos} me={tr.pos} route={tr.route} start={tr.startPoint} />
        <View style={{ position: 'absolute', left: 16, top: 12, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: C.ink, paddingHorizontal: 10, paddingVertical: 6 }}>
          <LiveDot />
          <Text style={[T.lab, { color: C.paper }]}>{`Ao vivo · ${dur(tr.movingS)}`}</Text>
        </View>
        {endAt || (duel && other?.dados?.cidade) ? (
          <View style={{ position: 'absolute', right: 16, top: 12, backgroundColor: C.ink, paddingHorizontal: 10, paddingVertical: 6 }}>
            <Text style={[T.lab, { color: C.paper }]}>{endAt ? `Faltam ${dur(Math.max(0, (endAt - Date.now()) / 1000))}` : `${first(other!.nome)} em ${other!.dados.cidade}`}</Text>
          </View>
        ) : null}
      </View>
      {/* Voz do duelo: a última coisa dita, quantos assistem, falar e silenciar. */}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: C.dk2, paddingVertical: 8, paddingHorizontal: 16 }}>
        {lastMsg ? (
          <View style={{ borderRadius: 20, borderWidth: 3, borderColor: C.earth, padding: 1 }}>
            <Face uri={lastMsg.foto} name={lastMsg.nome} color={lastMsg.cor ?? C.dk3} size={30} />
          </View>
        ) : (
          <Icon name="mic" size={20} color={C.paper} />
        )}
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 12, color: C.paper }} numberOfLines={1}>{lastMsg ? `${lastMsg.eu ? 'Tu' : first(lastMsg.nome)}: “${lastMsg.texto}”` : 'Sala de voz'}</Text>
          <Lab>{`Voz ${duel ? 'do duelo' : 'da sala'} · ${watching} a assistir`}</Lab>
        </View>
        <Press href={`/sala-chat?id=${id}`} style={{ width: 36, height: 36, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="mic" size={18} />
        </Press>
        <Press onPress={() => setMuted(!muted)} style={{ width: 36, height: 36, borderWidth: 1, borderColor: C.paper, alignItems: 'center', justifyContent: 'center', backgroundColor: muted ? C.paper : 'transparent' }}>
          <Icon name={muted ? 'mute' : 'speaker'} size={16} color={muted ? C.ink : C.paper} />
        </Press>
      </View>
      <View style={{ paddingHorizontal: 24, paddingVertical: 14, gap: 12 }}>
        {duel && other ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: lead >= 0 ? C.accent : C.dk2, paddingVertical: 14, paddingHorizontal: 16 }}>
            <Text style={{ fontFamily: 'Outfit_500Medium', fontSize: 20, color: lead >= 0 ? C.ink : C.paper }}>{lead >= 0 ? `Lideras por ${Math.abs(lead)} m` : `${first(other.nome)} lidera por ${Math.abs(lead)} m`}</Text>
            {target ? <Text style={[T.lab, { color: lead >= 0 ? C.ink : C.dkMuted }]}>{`Faltam ${km(Math.max(0, target - tr.distM))} km`}</Text> : null}
          </View>
        ) : (
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <Metric n={km(tr.distM)} unit="km" size={44} />
            <Metric n={pace(tr.curPace ?? tr.avgPace)} unit="Ritmo /km" />
          </View>
        )}
        {teams ? (
          <View style={{ gap: 6 }}>
            {teamSums.sort((a, b) => b[1].d - a[1].d).map(([t, v], i) => (
              <View key={t} style={{ backgroundColor: i ? C.dk2 : C.accent, padding: 12 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <Text style={[T.lab, { color: i ? C.paper : C.ink }]}>{t}</Text>
                  <Text style={{ fontFamily: 'Outfit_300Light', fontSize: 24, color: i ? C.paper : C.ink }}>{`${km(v.d, 1)} km`}</Text>
                </View>
                <Text style={[T.small, { color: i ? C.dkMuted : C.ink }]}>{v.names.join(' · ')}</Text>
              </View>
            ))}
          </View>
        ) : (
          <View>
            {board.slice(0, 6).map((b, i) => (
              <LiveLine key={b.atletaId} first={i === 0} pos={i + 1} name={b.eu ? 'Tu' : b.nome} color={b.cor} me={b.eu} pct={target ? (b.d / target) * 100 : (b.d / Math.max(1, board[0]!.d)) * 100} value={`${km(b.d, 2)}`} sub="km" pace={b.eu ? `${pace(tr.avgPace)} /km` : b.t && b.d ? `${pace(b.t / (b.d / 1000))} /km` : undefined} />
            ))}
          </View>
        )}
        {err || tr.error ? <Problem error={err ?? tr.error} /> : null}
      </View>
    </Screen>
  );
}

/* ═════════════ CP15 · Resultado (trio e grupo) / CP15A · duelo ═════════════ */
export function ResultadoScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useApi<any>(`/salas/${id}/resultados`);
  const room = useRoom(id);
  const res = q.data;
  if (!res) return <Screen back eyebrow="Resultado" title="…">{q.error ? <Problem error={q.error} onRetry={q.reload} /> : <Loading />}</Screen>;
  const list = res.classificacao as any[];
  const me = list.find((x) => x.eu);
  const duel = list.length === 2;
  const win = list[0];
  const second = list[1];
  const close = () => (router.canGoBack() ? router.back() : router.replace('/competir'));
  if (duel && me) {
    const won = me.lugar === 1;
    const gap = win && second && win.totalS != null && second.totalS != null ? second.totalS - win.totalS : null;
    return (
      <Screen flush footer={<Two><Btn2 label="Partilhar" href={`/desafio/partilhar?id=${id}`} /><Btn label="Revanche" href={`/desafio?contra=${(list.find((x) => !x.eu) ?? {}).atletaId ?? ''}`} /></Two>}>
        <View style={{ backgroundColor: won ? C.accent : C.ink, padding: 24, gap: 6 }}>
          <Press onPress={close} hitSlop={10}><Icon name="close" size={20} color={won ? C.ink : C.paper} /></Press>
          <Text style={{ fontFamily: 'Outfit_400Regular', fontSize: 34, letterSpacing: 5, color: won ? C.ink : C.paper }}>{won ? 'VENCESTE' : `${first(win.nome).toUpperCase()} VENCEU`}</Text>
          <Text style={[T.p, { color: won ? C.ink : C.dkMuted }]}>{`${km(me.distanciaM, 2)} km em ${me.totalS != null ? dur(me.totalS) : '—'}`}</Text>
        </View>
        <View style={{ paddingHorizontal: 24, paddingVertical: 14, gap: 12 }}>
          {me.premio ? (
            <Card tone="ink" href="/carteira">
              <Lab color={C.accent}>Prémio na carteira</Lab>
              <Text style={{ fontFamily: 'Outfit_300Light', fontSize: 34, color: C.paper }}>{kz(me.premio)}</Text>
              <Text style={[T.small, { color: C.dkMuted }]}>{res.premiosSaem ? `Disponível ${fmtWhen(res.premiosSaem)}` : 'Disponível depois de publicado e passadas 24 h'}</Text>
            </Card>
          ) : null}
          <Summary rows={[['Validação', me.penalizacaoS ? `+${me.penalizacaoS} s de penalização` : 'GPS validado · nenhum troço anulado'], ...(gap != null ? [['Diferença', `${dur(gap)}`] as [string, string]] : []), ['Estado', res.provisorio ? 'Provisório até quem organiza publicar' : 'Publicado'], ['Factura', 'Enviada por SMS']]} />
          {!res.provisorio && res.contestarAte ? <Row title="Contestar o resultado" sub={`Até ${fmtWhen(res.contestarAte)}`} href={`/carteira/contestar?id=${id}`} left={<Icon name="warn" />} /> : null}
        </View>
      </Screen>
    );
  }
  const r0 = room.data;
  const route = ((r0?.dados.percurso ?? []) as [number, number][]).map(([latitude, longitude]) => ({ latitude, longitude }));
  const top = [list[1], list[0], list[2]];
  const H = [68, 96, 46];
  const momentos = (res.momentos ?? []) as { titulo: string; detalhe: string; tipo: string }[];
  return (
    <Screen flush footer={<Two ratio={[1, 1.5]}><IconBtn2 icon="share" label="Partilhar" href={`/desafio/partilhar?id=${id}`} /><Btn label="Ver repetição" href={`/race/repeticao?id=${id}`} /></Two>}>
      <View>
        <RealMap height={180} center={r0?.dados.local ? { latitude: r0.dados.local.lat, longitude: r0.dados.local.lng } : LUANDA} zoom={14} route={route.length ? route : undefined} fit={route.length ? route : undefined} interactive={false} />
        <Press onPress={close} hitSlop={10} style={{ position: 'absolute', left: 16, top: 12, width: 26, height: 26, borderWidth: 1, borderColor: C.ink, backgroundColor: C.paper, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="close" size={16} />
        </Press>
        <View style={{ position: 'absolute', right: 16, top: 12, backgroundColor: C.ink, paddingHorizontal: 8, paddingVertical: 5 }}>
          <Text style={[T.lab, { color: C.paper }]}>{res.provisorio ? 'Provisório' : `Terminou${r0?.dados.publicado ? ` ${hhmm(r0.dados.publicado)}` : ''}`}</Text>
        </View>
      </View>
      <View style={{ paddingHorizontal: 24, paddingVertical: 14, gap: 12 }}>
        <Lab>{[res.titulo, r0?.dados.distanciaM ? `${km(r0.dados.distanciaM, 0)} km` : null, FORMATS[r0?.dados.formato as Draft['formato']]?.t].filter(Boolean).join(' · ')}</Lab>
        {/* Pódio: 2.º, 1.º (coroa) e 3.º; os rostos e os tempos por cima de cada degrau. */}
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 6, paddingTop: 8 }}>
          {top.map((x, i) =>
            x ? (
              <View key={x.atletaId} style={{ flex: 1, alignItems: 'center', gap: 6 }}>
                {i === 1 ? <Icon name="crown" size={22} color={C.accent} /> : null}
                <View style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: x.cor ?? C.sand, alignItems: 'center', justifyContent: 'center' }}>
                  <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 13, color: C.paper }}>{initials(x.nome)}</Text>
                </View>
                <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 12, color: C.ink }}>{x.totalS != null ? dur(x.totalS) : `${km(x.distanciaM, 1)} km`}</Text>
                <View style={{ alignSelf: 'stretch', height: H[i], backgroundColor: i === 1 ? C.accent : C.sand, alignItems: 'center', justifyContent: 'center' }}>
                  <Text style={{ fontFamily: 'Outfit_300Light', fontSize: 28, color: C.ink }}>{x.lugar ?? [2, 1, 3][i]}</Text>
                </View>
              </View>
            ) : (
              <View key={i} style={{ flex: 1 }} />
            ),
          )}
        </View>
        {list.slice(3).map((x, i) => (
          <LiveLine key={x.atletaId} first={i === 0} pos={x.lugar ?? i + 4} name={x.eu ? 'Tu' : first(x.nome)} color={x.cor} me={x.eu} pct={60} value={x.totalS != null ? dur(x.totalS) : `${km(x.distanciaM, 1)} km`} />
        ))}
        {res.bolsa ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: C.ink, paddingVertical: 14, paddingHorizontal: 16 }}>
            <Icon name="cash" size={22} color={C.accent} />
            <View style={{ flex: 1, gap: 2 }}>
              <Lab color={C.accent}>Bolsa da corrida</Lab>
              <Text style={{ fontFamily: 'Outfit_400Regular', fontSize: 20, color: C.paper }}>{win?.premio ? `${win.eu ? 'Tu recebes' : `${first(win.nome)} recebe`} ${kz(win.premio)}` : kz(res.aDistribuir)}</Text>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              {list.slice(1).filter((x) => x.premio).map((x) => (
                <Text key={x.atletaId} style={{ fontFamily: 'Outfit_400Regular', fontSize: 10, color: C.dkMuted }}>{`${x.eu ? 'Tu' : first(x.nome)}: ${kz(x.premio)}`}</Text>
              ))}
            </View>
          </View>
        ) : null}
        {momentos.length ? (
          <View>
            <Lab>Momentos</Lab>
            <View style={{ height: 12 }} />
            {momentos.slice(0, 3).map((m, i) => (
              <Row key={i} first={i === 0} left={<View style={{ width: 34, height: 34, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center' }}><Icon name={m.tipo === 'ultrapassagem' ? 'hiit' : 'flame'} size={18} /></View>} title={m.titulo} sub={m.detalhe} />
            ))}
          </View>
        ) : null}
        {!res.provisorio && res.contestarAte ? <Row title="Contestar o resultado" sub={`Até ${fmtWhen(res.contestarAte)}`} href={`/carteira/contestar?id=${id}`} left={<Icon name="warn" />} /> : null}
      </View>
    </Screen>
  );
}

/* ═════════════ CP17 · Partilhar resultado ═════════════ */
export function PartilharDesafioScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useApi<any>(`/salas/${id}/resultados`);
  const room = useRoom(id);
  const [fmt, setFmt] = useState(0);
  const [copied, setCopied] = useState(false);
  const list = (q.data?.classificacao ?? []) as any[];
  const r = room.data;
  const route = ((r?.dados.percurso ?? []) as [number, number][]).map(([latitude, longitude]) => ({ latitude, longitude }));
  const text = `${q.data?.titulo ?? 'Desafio'} no MUNTU RUN: ${list.slice(0, 3).map((x) => `${x.lugar}.º ${first(x.nome)} ${x.totalS != null ? dur(x.totalS) : ''}`).join(' · ')}`;
  return (
    <Screen back eyebrow={q.data?.titulo ?? 'Desafio'} title="Partilhar" footer={<Btn label="Partilhar" onPress={() => shareText(text)} />}>
      {/* Cartão grafite: MUNTU RUN, o formato, o mapa (excepto no quadrado), o nome e o pódio. */}
      <View style={{ backgroundColor: C.ink, padding: 14, gap: 12 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 13, letterSpacing: 2.6, color: C.paper }}>MUNTU RUN</Text>
          <Text style={[T.lab, { color: C.dkMuted }]}>{`${FORMATS[r?.dados.formato as Draft['formato']]?.t ?? 'Desafio'} · ${r?.dados.onde === 'distancia' ? 'à distância' : 'presencial'}`}</Text>
        </View>
        {fmt !== 1 && route.length ? <RealMap dark height={fmt === 2 ? 260 : 170} route={route} start={route[0]} fit={route} interactive={false} /> : null}
        {fmt !== 2 ? (
          <>
            <Text style={{ fontFamily: 'Outfit_400Regular', fontSize: 20, letterSpacing: 3, textTransform: 'uppercase', color: C.paper }}>{q.data?.titulo ?? '…'}</Text>
            <View style={{ flexDirection: 'row' }}>
              {list.slice(0, 3).map((x) => (
                <View key={x.atletaId} style={{ flex: 1, gap: 1 }}>
                  <Text style={[T.lab, { color: x.eu ? C.accent : C.paper }]}>{`${x.lugar}.º`}</Text>
                  <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 13, color: x.eu ? C.accent : C.paper }}>{first(x.nome)}</Text>
                  <Text style={{ fontFamily: 'Outfit_300Light', fontSize: 20, color: x.eu ? C.accent : C.paper }}>{x.totalS != null ? dur(x.totalS) : `${km(x.distanciaM, 1)} km`}</Text>
                </View>
              ))}
            </View>
          </>
        ) : null}
      </View>
      <Seg options={['Stories', 'Quadrado', 'Só o mapa']} value={fmt} onChange={setFmt} />
      {/* Quatro atalhos com contorno (Instagram, WhatsApp, Guardar, Copiar link). */}
      <View style={{ flexDirection: 'row', gap: 6 }}>
        {([['share', 'Instagram', () => shareText(text)], ['chat', 'WhatsApp', () => shareText(text)], ['image', 'Guardar', () => shareText(text)], ['link', copied ? 'Copiado' : 'Copiar link', async () => (await Clipboard.setStringAsync(text), setCopied(true))]] as [IconName, string, () => void][]).map(([ic, t, f]) => (
          <Press key={t} onPress={f} style={({ hovered }) => ({ flex: 1, paddingVertical: 12, alignItems: 'center', gap: 8, borderWidth: 1, borderColor: hovered ? C.ink : C.lineStrong })}>
            <Icon name={ic} size={20} />
            <Text style={{ fontFamily: 'Outfit_400Regular', fontSize: 11, color: C.ink }}>{t}</Text>
          </Press>
        ))}
      </View>
    </Screen>
  );
}

/* ═════════════ CP16 · Espectador ═════════════ */
export function EspectadorScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useRoom(id, 4000);
  const [focus, setFocus] = useState<string | null>(null);
  const [claps, setClaps] = useState(0);
  const r = q.data;
  if (!r) return <Screen back eyebrow="Ao vivo" title="…">{q.error ? <Problem error={q.error} onRetry={q.reload} /> : <Loading />}</Screen>;
  const board = r.membros.filter((m) => m.dados.distanciaM).sort((a, b) => b.dados.distanciaM - a.dados.distanciaM);
  const shown = focus ? board.filter((b) => b.atletaId === focus) : board;
  const cheer = async (t: string) => {
    haptic('tap');
    setClaps((c) => c + 1);
    await sendMessage(`sala:${id}`, { texto: t, dados: { espectador: true } }).catch(() => {});
  };
  const route = ((r.dados.percurso ?? []) as [number, number][]).map(([latitude, longitude]) => ({ latitude, longitude }));
  const watching = r.membros.filter((m) => m.papel === 'espectador').length;
  const lead = board[0];
  return (
    <Screen
      dark
      bare
      flush
      footer={
        <Two ratio={[1, 1.5]}>
          <Press onPress={() => shareText(`${r.titulo} ao vivo no MUNTU RUN`)} style={{ height: 50, flexDirection: 'row', gap: 10, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: C.paper }}>
            <Icon name="share" size={16} color={C.paper} />
            <Text style={[T.btn, { color: C.paper }]}>Partilhar</Text>
          </Press>
          <Press onPress={() => cheer('👏')} style={{ height: 50, flexDirection: 'row', gap: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: C.accent }}>
            <Icon name="clap" size={16} />
            <Text style={[T.btn, { color: C.ink }]}>{`Aplaudir${claps ? ` · ${claps}` : ''}`}</Text>
          </Press>
        </Two>
      }
    >
      {/* Mapa com o percurso e o ‹ por cima; por baixo, quem lidera e quantos assistem. */}
      <View>
        <RealMap dark height={260} center={r.dados.local ? { latitude: r.dados.local.lat, longitude: r.dados.local.lng } : LUANDA} zoom={14} route={route.length ? route : undefined} fit={route.length ? route : undefined} interactive={false} />
        <View style={{ position: 'absolute', left: 16, top: 12, backgroundColor: C.paper }}>
          <Back />
        </View>
      </View>
      <View style={{ paddingHorizontal: 24, paddingVertical: 14, gap: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <LiveDot />
          <Lab style={{ flex: 1 }}>{`Ao vivo · ${r.titulo}`}</Lab>
          <Lab>{`${watching} a assistir`}</Lab>
        </View>
        <Seg options={['Todos', ...board.slice(0, 3).map((b) => first(b.nome))]} value={focus ? board.findIndex((b) => b.atletaId === focus) + 1 : 0} onChange={(v) => setFocus(v ? board[v - 1]!.atletaId : null)} />
        <View>
          {shown.map((b, i) => (
            <LiveLine key={b.atletaId} first={i === 0} pos={board.indexOf(b) + 1} name={b.nome} color={b.cor} pct={(b.dados.distanciaM / Math.max(1, board[0]!.dados.distanciaM)) * 100} value={km(b.dados.distanciaM, 1)} sub="km" pace={b === lead ? (b.dados.tempoS ? `${pace(b.dados.tempoS / (b.dados.distanciaM / 1000))} /km` : undefined) : lead?.dados.tempoS && b.dados.tempoS ? `−${dur(Math.abs((b.dados.tempoS ?? 0) - (lead.dados.tempoS ?? 0)))}` : undefined} />
          ))}
        </View>
        {!board.length ? <Empty title="Ainda ninguém partiu" sub="Os corredores aparecem aqui quando começarem." /> : null}
        <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
          {board.slice(0, 2).map((b, i) => (
            <Press key={b.atletaId} onPress={() => cheer(`${i ? 'Bora' : 'Força'} ${first(b.nome)}!`)} style={{ height: 30, paddingHorizontal: 10, flexDirection: 'row', gap: 6, alignItems: 'center', borderWidth: 1, borderColor: C.dkLine }}>
              <Icon name={i ? 'flame' : 'clap'} size={13} color={C.accent} />
              <Text style={[T.chip, { color: C.paper }]}>{`${i ? 'Bora' : 'Força'} ${first(b.nome)}`}</Text>
            </Press>
          ))}
          <Press onPress={() => cheer('Mais rápido!')} style={{ height: 30, paddingHorizontal: 10, justifyContent: 'center', borderWidth: 1, borderColor: C.dkLine }}>
            <Text style={[T.chip, { color: C.paper }]}>Mais rápido</Text>
          </Press>
        </View>
      </View>
    </Screen>
  );
}

/* ═════════════ LS1 · Desafios abertos perto de ti ═════════════ */
export function AbertosScreen() {
  const here = useHere();
  const [jogo, setJogo] = useState(0);
  const games = [undefined, 'despique', 'foge', 'revezamento'];
  const q = useApi<any[]>(here ? `/desafios/abertos?lat=${here.latitude.toFixed(4)}&lng=${here.longitude.toFixed(4)}&km=10${games[jogo] ? `&jogo=${games[jogo]}` : ''}` : `/desafios/abertos?km=10${games[jogo] ? `&jogo=${games[jogo]}` : ''}`);
  const list = (q.data ?? []).filter((x) => Object.prototype.hasOwnProperty.call(GAME, x.jogo));
  const duel = list.find((x) => x.formato === 'duelo');
  return (
    <Screen back eyebrow="Perto de ti · até 10 km" title="Abertos" footer={<Btn label="Criar desafio" href="/desafio" />}>
      {duel ? <OpenCard x={duel} duel /> : null}
      <Seg options={['Todos', 'Despique', 'Foge!', 'Revezamento']} value={jogo} onChange={setJogo} />
      {q.error ? <Problem error={q.error} onRetry={q.reload} /> : null}
      {list.filter((x) => x !== duel).map((x) => (
        <OpenCard key={x.id} x={x} />
      ))}
      {q.data && !list.length ? <Empty title="Sem desafios abertos aqui" sub="Cria um público: aparece aqui para quem está perto." /> : null}
      {!q.data && !q.error ? <Loading /> : null}
    </Screen>
  );
}

/** Cartão de areia do LS1: etiqueta do jogo, estado das inscrições, nome e a linha de quando/quanto. */
const GAME_TAG: Record<string, [string, string, string]> = { foge: ['Foge!', C.ink, C.paper], revezamento: ['Revezamento', '#2f6f8f', C.paper], corrida: ['Despique', C.accent, C.ink], percurso: ['Despique', C.accent, C.ink], sombra: ['Sombra', C.ink, C.paper] };
function OpenCard({ x, duel }: { x: any; duel?: boolean }) {
  const [t, bg, fg] = duel ? ['1 contra 1', C.ink, C.paper] : GAME_TAG[x.jogo] ?? GAME_TAG.corrida!;
  const left = x.vagas ? x.vagas - x.inscritos : null;
  const when = fmtWhen(x.comeca);
  const sub = duel
    ? [when, x.entradaKz ? kz(x.entradaKz) : 'grátis', x.nivelMin ? `nível ${x.nivelMin}+` : null]
    : [when, x.distanciaM ? `${km(x.distanciaM, 0)} km` : x.local, `${x.inscritos}${x.vagas ? ` de ${x.vagas}` : ''}`, x.entradaKz ? kz(x.entradaKz) : 'grátis'];
  return (
    <Card href={`/desafio/aberto?id=${x.id}`} style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <View style={{ backgroundColor: bg, paddingHorizontal: 7, paddingVertical: 3 }}>
          <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 9, letterSpacing: 1.26, textTransform: 'uppercase', color: fg }}>{t}</Text>
        </View>
        {duel ? <St t="Público" tone="g" /> : left === 1 ? <St t="1 vaga" tone="a" /> : <St t="Inscrições" tone="g" />}
      </View>
      <Txt style={{ fontFamily: 'Outfit_500Medium', fontSize: 15 }}>{duel && x.organizador?.nome ? `${first(x.organizador.nome)} procura rival${x.distanciaM ? ` · ${km(x.distanciaM, 0)} km` : ''}` : x.titulo}</Txt>
      <Text style={{ fontFamily: 'Outfit_400Regular', fontSize: 12, color: C.grey }}>{sub.filter(Boolean).join(' · ')}</Text>
    </Card>
  );
}

/* ═════════════ DS5O · Desafio aberto (e DS5O·OK · pedido enviado) ═════════════ */
export function AbertoScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useRoom(id);
  const here = useHere();
  const [sent, setSent] = useState<any>(null);
  const [pay, setPay] = useState(false);
  const ask = useAction(async () => setSent(await api(`/salas/${id}/pedir`, { method: 'POST' })));
  const r = q.data;
  const o = r?.membros.find((m) => m.papel === 'organizador');
  const owner = useApiOwner(o?.atletaId);
  if (!r) return <Screen back eyebrow="Aberto" title="…">{q.error ? <Problem error={q.error} /> : <Loading />}</Screen>;
  const loc = r.dados.local;
  const away = loc && here ? Math.round(Math.hypot((loc.lat - here.latitude) * 111, (loc.lng - here.longitude) * 111) * 10) / 10 : null;
  const fee = r.dados.entradaKz ?? 0;
  const pedidos = r.membros.filter((m) => m.estado === 'pedido').length;
  const aceite = r.eu?.estado === 'aceite';
  return (
    <Screen back eyebrow={`Aberto${away != null ? ` · a ${String(away).replace('.', ',')} km de ti` : ''}`} title={r.titulo} footer={aceite ? <Btn label={`Pagar ${kz(fee)}`} onPress={() => setPay(true)} /> : r.eu && ['pago', 'pronto'].includes(r.eu.estado) ? <Btn label="Abrir sala" href={`/desafio/sala?id=${id}`} /> : <Two><Btn2 label="Ver perfil" href={`/atleta?id=${o?.atletaId}`} /><Btn label={ask.busy ? 'A enviar…' : r.eu?.estado === 'pedido' ? 'Pedido enviado' : 'Pedir para entrar'} disabled={ask.busy || r.eu?.estado === 'pedido'} onPress={ask.run} /></Two>}>
      {o ? <Person first name={o.nome} color={o.cor} photo={o.foto} sub={owner ? `Nível ${owner.nivel}${owner.grupoPrincipal ? ` · ${owner.grupoPrincipal}` : ''}${owner.melhor10k ? ` · 10 km em ${dur(owner.melhor10k)}` : ''}` : undefined} right={r.visibilidade === 'publica' ? <St t="Público" tone="o" /> : undefined} /> : null}
      <Summary
        rows={[
          ['Formato', `${r.dados.ganha === 'distancia' ? 'Mais km em tempo fixo' : `Primeiro aos ${km(r.dados.distanciaM ?? 0, 0)} km`} · ao vivo`],
          ['Quando', fmtWhen(r.comeca)],
          ['Onde', r.dados.onde === 'distancia' ? 'Cada um na sua cidade' : loc?.nome ?? '—'],
          ['Entrada', fee ? kz(fee) : 'Grátis'],
          ['Prémio', fee ? `${kz(purse(fee * (r.dados.vagas ?? 2), r.dados.premios ?? [100]).places[0]!)} ao vencedor` : '—'],
          ['Vagas', `${r.membros.filter((m) => ['aceite', 'pago', 'pronto'].includes(m.estado) && m.papel !== 'organizador').length} de ${(r.dados.vagas ?? 2) - 1} · ${pedidos} pedido${pedidos === 1 ? '' : 's'}`],
        ]}
      />
      <Note tone="k">{`${owner?.sexo === 'f' ? 'A' : 'O'} ${first(o?.nome ?? '')} aprova os pedidos. Só pagas quando ${owner?.sexo === 'f' ? 'ela' : 'ele'} te aceitar, e tens 2 h para pagar.`}</Note>
      {ask.error ? <Note tone="r">{ask.error}</Note> : null}
      <Sheet open={!!sent} onClose={() => setSent(null)}>
        <Lab>Pedido enviado</Lab>
        <Txt style={T.h3}>{`Avisamos-te quando ${first(o?.nome ?? '')} responder`}</Txt>
        <P>Se aceitar, pagas aqui em 2 h e a vaga é tua.</P>
        <Summary rows={[['Cobrado agora', '0 Kz'], ['Outros pedidos', String(sent?.pedidos ?? pedidos)]]} />
        <Btn label="Ver outros abertos" onPress={() => (setSent(null), router.replace('/desafios/abertos'))} />
      </Sheet>
      <PayFlow open={pay} target={{ para: 'sala', alvo: id }} titulo={r.titulo} onClose={() => setPay(false)} onPaid={() => router.replace(`/desafio/sala?id=${id}`)} />
    </Screen>
  );
}
function useApiOwner(id?: string) {
  return useApi<any>(id ? `/atletas/${id}/perfil` : null).data;
}

/* ═════════════ Convite por link aberto na app (muntu-treinos://convite/7KQ2) ═════════════ */
export function ConviteLinkScreen() {
  const { codigo } = useLocalSearchParams<{ codigo: string }>();
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    if (!codigo) return;
    api<Room>(`/convites/d/${codigo}/entrar`, { method: 'POST' })
      .then((r) => router.replace(`/desafio/convite?id=${r.id}`))
      .catch((e) => setErr(e instanceof Error ? e.message : String(e)));
  }, [codigo]);
  return <Screen back eyebrow="Convite" title="A abrir o convite">{err ? <Problem error={err} /> : <Loading label="A abrir o convite" />}</Screen>;
}
