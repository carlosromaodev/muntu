import {integerKz,moneyError,clockParts,clockError} from '../lib/ux-rules';
import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { C, T, type } from '../theme';
import { InviteCandidatePicker } from './game-invite-picker';
import { haptic } from '../motion';
import { sound } from '../sound';
import { LiveDot, Metric } from '../activity';
import { RealMap } from '../realmap';
import { GameCreationMap } from './game-creation-map';
import { GvgMap,GvgVersus,GvgEvent,GvgTeamCard,GvgAction,GvgRanking,GvgSection } from './gvg-ui';
import { RunnerAvatar,RunnerSegment } from './athlete-ui';
import { StatusIsland } from '../status-island';
import { Icon,Mark } from '../brand';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Btn, Btn2, Card, Chips, Empty, Input, Lab, Loading, Mini, Note, P, Problem, Row, Screen, St, Toggle, Two, Txt, Up } from '../ui';
import { Check, Choices, Composer, IconBox, KAV, kz, LiveLine, MessageList, Person, Pot, SegSimple, ShareScreen, StepsBar, Summary } from '../kit';
import { useFit } from '../responsive';
import { methodLabel, PayFlow, PayMethods, useQuote, type PayMethod, type PayTarget } from '../pay';
import { useHere } from './tabs';
import { saveLive, useLiveRoom } from './corrida';
import { api, useSession } from '../lib/api';
import { useApi } from '../lib/query';
import { createRoom, dmKey, isRunParticipant, joinRoom, leaveRoom, patchMember, patchRoom, sendMessage, useMessages, useRoom, useRooms, type Room, type RoomMember } from '../lib/rooms';
import { dayMonth, dur, first, hhmm, km, pace, weekday } from '../lib/fmt';
import { dist, LUANDA, toLL } from '../lib/geo';

/*
 * Grupo vs Grupo. Sala do tipo "gvg"; cada equipa é um grupo (membro.equipa = id do grupo).
 *  dados: formato, modalidade, config, distanciaM, pontos, valorKz, quemPaga, versao, versoes[], grupos [{id,nome,estado,proposta}], ocorrencias[], decisoes{}, resultado.
 *  papéis: organizador/fiscal (sala), piloto/copiloto/titular/reserva (equipa).
 */
type GV = Room;
type MyGroup = { id: string; nome: string; estado: string; papel: string; membros: number };
const FORMATS = [
  { t: 'Duelo', s: 'Dois grupos, uma corrida.', e: 'Ex.: Talatona contra Kilamba no sábado' },
  { t: 'Todos contra todos', s: 'Vários grupos na mesma corrida.', e: 'Ex.: 5 grupos, ganha quem somar mais pontos' },
  { t: 'Liga', s: 'Várias jornadas ao longo de semanas.', e: 'Ex.: 1 corrida por semana durante 6 semanas' },
  { t: 'Eliminatória', s: 'Quem perde sai até à final.', e: 'Ex.: 8 grupos → 4 → 2 → final' },
];
const MODES = [
  { k: 'piloto', t: 'Piloto e copiloto', s: 'Cada grupo escolhe um piloto. Só o tempo dele conta.', w: 'o piloto mais rápido', how: ['Cada grupo escolhe 1 piloto e 1 copiloto.', 'Todos correm, mas só o tempo do piloto decide.', 'O copiloto acompanha pelo mapa ou a correr ao lado e fala com ele.'] },
  { k: 'ritmo', t: 'Ritmo-alvo', s: 'Todos tentam correr a um ritmo combinado.', w: 'o grupo mais constante', how: ['Antes da partida combina-se um ritmo, ex.: 5:30 por km.', 'Cada corredor tenta manter esse ritmo.', 'Quanto mais perto do ritmo, mais pontos.'] },
  { k: 'despique', t: 'Despique', s: 'Corrida em troços marcados do percurso.', w: 'mais pontos nos troços', how: ['O organizador marca troços no percurso.', 'Em cada troço, os mais rápidos ganham pontos.', 'Opcional: pontos extra por ultrapassar num troço.'] },
  { k: 'territorio', t: 'Território', s: 'Zonas no mapa valem pontos.', w: 'mais zonas conquistadas', how: ['Há zonas marcadas no mapa, cada uma com pontos.', 'Passar dentro de uma zona conquista-a para o grupo.', 'Zonas maiores ou mais longe valem mais.'] },
  { k: 'vantagem', t: 'Vantagem', s: 'Um grupo começa com vantagem de tempo.', w: 'quem alcança, ou quem mantém a vantagem', how: ['Um grupo começa com vantagem de tempo.', 'O outro grupo tem de o alcançar antes da meta.', 'A vantagem fica fixa depois da partida.'] },
];
const modeOf = (k: string) => MODES.find((m) => m.k === k) ?? MODES[0]!;
const runners = (r: GV) => r.membros.filter((m) => m.equipa && !['recusado', 'saiu', 'convidado'].includes(m.estado) && m.papel !== 'reserva');
const teamsOf = (r: GV): { id: string; nome: string; estado: string; proposta?: any }[] => r.dados.grupos ?? [];
const teamOf = (r: GV, gid: string) => r.membros.filter((m) => m.equipa === gid && !['recusado', 'saiu'].includes(m.estado));
const paid = (m: RoomMember) => m.estado === 'pago' || m.estado === 'pronto';

/** Pontos por equipa, normalizados a 100 (GV9/GV25). */
function scores(r: GV) {
  const mode = r.dados.modalidade ?? 'piloto';
  const teams = teamsOf(r).filter((t) => t.estado === 'aceite');
  const raw = teams.map((t) => {
    const ms = runners(r).filter((m) => m.equipa === t.id);
    const time = (m: RoomMember) => Number(m.dados.chegadaS ?? m.dados.tempoS) || 0;
    let v = 0;
    if (mode === 'piloto') {
      const p = ms.find((m) => m.papel === 'piloto');
      v = p && time(p) ? 1 / time(p) : 0;
    } else if (mode === 'ritmo') {
      const target = r.dados.config?.ritmoS ?? 330;
      const errs = ms.filter((m) => m.dados.ritmo).map((m) => Math.abs(m.dados.ritmo - target));
      v = errs.length ? 1 / (1 + errs.reduce((a, b) => a + b, 0) / errs.length) : 0;
    } else if (mode === 'territorio') {
      v = ms.reduce((s, m) => s + (Number(m.dados.distanciaM) || 0), 0);
    } else {
      const ts = ms.map(time).filter(Boolean);
      v = ts.length ? 1 / (ts.reduce((a, b) => a + b, 0) / ts.length) : 0;
    }
    const pen = (r.dados.decisoes ? Object.values(r.dados.decisoes as Record<string, any>) : []).filter((d: any) => d.equipa === t.id && d.pen).reduce((s: number, d: any) => s + d.pen, 0);
    return { t, v, pen, n: ms.length };
  });
  const max = Math.max(1e-9, ...raw.map((x) => x.v));
  return raw.map((x) => ({ ...x, pts: Math.max(0, Math.round((x.v / max) * 1000) / 10 - x.pen) })).sort((a, b) => b.pts - a.pts);
}

/* ═════════════ GV1 · Explorar desafios ═════════════ */
export function GvgScreen() {
  const p = useLocalSearchParams<{ id?: string; criar?: string }>();
  if (p.criar) return <Criar />;
  if (p.id) return <Desafio id={p.id} />;
  return <Explorar />;
}

function Explorar() {
  const list = useRooms('gvg');
  const groups = useApi<MyGroup[]>('/grupos');
  const [tab, setTab] = useState(0);
  const admin = (groups.data ?? []).some((g) => g.papel !== 'membro' && g.estado === 'activo');
  const items = (list.data ?? []).filter((r) => (tab === 0 ? r.estado !== 'terminada' : tab === 1 ? r.euEstado || r.dono : r.dados.formato === 'Liga'));
  return (
    <GvgMap back eyebrow="COMPETIÇÃO ENTRE GRUPOS" title="Desafios" footer={<Two><Btn2 label="Despique ao vivo" href="/despique-vivo" /><Btn label="Criar desafio" disabled={!admin} href="/gvg?criar=1" /></Two>}>
      <RunnerSegment items={['Abertos','Os meus','Ligas']} selected={tab} onChange={setTab}/>
      {items.map(r=><GvgEvent key={r.id} room={r} mode={modeOf(r.dados.modalidade).t}/>)}
      {list.data && !items.length ? <Empty title={tab === 2 ? 'Sem ligas' : 'Ainda não há desafios na tua zona.'} sub="Os admins dos grupos criam desafios e convidam outros grupos." action={tab === 2 ? <Mini label="Histórico e liga" href="/gvg/liga" /> : undefined} /> : null}
      {!list.data && !list.error ? <Loading label="A carregar competição…" /> : null}
      {list.error ? <Problem error={list.error} onRetry={list.reload} /> : null}
      <Note>{admin ? 'Criar desafios: organizadores e admins de grupo.' : 'Criar desafios: organizadores e admins de grupo. Pede ao admin do teu grupo.'}</Note>
      <GvgAction icon="trophy" title="Histórico e liga" desc="Resultados anteriores" href="/gvg/liga"/>
    </GvgMap>
  );
}

/* ═════════════ GV2 a GV11 · Criar (Básico, Formato, Modalidade, Percurso, Pontuação, Inscrição, Publicar) ═════════════ */
const STEPS = ['Básico', 'Formato', 'Modalidade', 'Percurso', 'Publicar'];
function Criar() {
  const here = useHere();
  const mine = useApi<MyGroup[]>('/grupos');
  const disc = useApi<any[]>('/grupos/descobrir');
  const [step, setStep] = useState(0);
  const [nome, setNome] = useState('');
  const [dia, setDia] = useState(5);
  const [hora, setHora] = useState('07:00');
  const [local, setLocal] = useState('Talatona');
  const [valor,setValor]=useState('0');
  const [pub, setPub] = useState(1);
  const [fmt, setFmt] = useState(0);
  const [nGroups, setNGroups] = useState(2);
  const [porGrupo, setPorGrupo] = useState(5);
  const [mode, setMode] = useState(0);
  const [see, setSee] = useState<number | null>(null);
  const [ritmo, setRitmo] = useState('5:30');
  const [margem, setMargem] = useState(10);
  const [remoto, setRemoto] = useState(true);
  const [copObrig, setCopObrig] = useState(false);
  const [vantS, setVantS] = useState(90);
  const [distKm, setDistKm] = useState(10);
  const [cps, setCps] = useState(3);
  const [quemPaga, setQuemPaga] = useState(0);
  const [meu, setMeu] = useState<string | null>(null);
  const [rivais, setRivais] = useState<string[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const days = Array.from({ length: 21 }, (_, i) => new Date(Date.now() + i * 86_400_000));
  const admins = (mine.data ?? []).filter((g) => g.papel !== 'membro' && g.estado === 'activo');
  const myG = meu ?? admins[0]?.id ?? null;
  const v = (integerKz(valor)??NaN);
  const pace = (() => {
    const [m, s] = ritmo.split(':').map(Number);
    return (m ?? 5) * 60 + (s ?? 30);
  })();
  const config = [{ remoto, copilotoObrigatorio: copObrig }, { ritmoS: pace, margemS: margem }, { trocos: 2, pontos: [10, 8, 6], ultrapassagem: 3 }, { zonas: 4 }, { vantagemS: vantS }][mode];
  const create = async () => {
    if(!clockParts(hora)||!Number.isFinite(v)||v<0){setErr('Confirma a hora e o valor da inscrição.');return;}
    setErr(null);
    if (!myG) return setErr('Precisas de ser admin de um grupo.');
    if(rivais.length>nGroups-1) return setErr('Retira os grupos a mais antes de publicar.');
    const d = new Date(days[dia]!);
    const [h,m]=clockParts(hora)??[0,0];
    d.setHours(h,m,0,0);if(d.getTime()<=Date.now()){setErr('Escolhe uma hora futura.');return;}
    try {
      const myGroup = admins.find((g) => g.id === myG)!;
      const r = await createRoom({ tipo: 'gvg', titulo: nome.trim(), comeca: d.toISOString(), visibilidade: pub ? 'convite' : 'publica', dados: { formato: FORMATS[fmt]!.t, grupos: [{ id: myG, nome: myGroup.nome, estado: 'aceite' }], porGrupo, local, modalidade: MODES[mode]!.k, config, distanciaM: distKm * 1000, checkpoints: cps, partida: here ? [here.latitude, here.longitude] : null, valorKz: v, quemPaga: quemPaga ? 'admin' : 'cada', versao: 1, versoes: [{ v: 1, em: new Date().toISOString(), por: 'organizador', t: 'Publicada pelo organizador' }], pontos: { posicao: [25, 18, 15, 12], checkpoint: 5, penalizacao: 10 }, ocorrencias: [], decisoes: {} } });
      await joinRoom(r.id, { equipa: myG });
      if (rivais.length) await api(`/salas/${r.id}/convidar-grupos`, { method: 'POST', body: { grupos: rivais } });
      haptic('success');
      router.replace(`/gvg?id=${r.id}`);
    } catch (e) {
      setErr((e as Error).message);
    }
  };
  if (see !== null) {
    const m = MODES[see]!;
    return (
      <GameCreationMap map={{center:here??LUANDA,me:here,start:here}} back={() => setSee(null)} eyebrow="Modalidade" title={m.t} footer={<Btn label="Usar esta modalidade" onPress={() => (setMode(see), setSee(null))} />}>
        <Lab>Como funciona</Lab>
        {m.how.map((t, i) => <Row key={t} first={i === 0} left={<IconBox name="check" tone={i === 0 ? 'orange' : 'sand'} />} title={t} />)}
        <Card tone="ink"><Lab color={C.accent}>Ganha</Lab><Txt style={{ color: C.paper, fontFamily: 'Outfit_500Medium', fontSize: 18 }}>{m.w}</Txt></Card>
        <Lab>Configurar</Lab>
        {see === 0 ? (
          <>
            <Toggle title="Copiloto à distância" sub="Acompanha pelo mapa" value={remoto} onChange={setRemoto} />
            <Toggle title="Copiloto obrigatório" value={copObrig} onChange={setCopObrig} />
          </>
        ) : see === 1 ? (
          <Two>
            <Input label="Ritmo (min:s /km)" value={ritmo} onChangeText={setRitmo} maxLength={5} />
            <View style={{ gap: 6 }}>
              <Lab>Margem</Lab>
              <Chips options={['± 5 s', '± 10 s', '± 20 s']} value={[[5, 10, 20].indexOf(margem)]} onChange={(x) => setMargem([5, 10, 20][x[0] ?? 1]!)} />
            </View>
          </Two>
        ) : see === 2 ? (
          <Summary rows={[['Troços', '2 · marcados no percurso'], ['Pontos', '10 · 8 · 6'], ['Bónus de ultrapassagem', '+3 por ultrapassagem no troço']]} />
        ) : see === 3 ? (
          <Summary rows={[['Zonas', '4 · 10 a 30 pontos']]} />
        ) : (
          <Chips options={['30 s', '1 min', '1 min 30 s', '2 min']} value={[[30, 60, 90, 120].indexOf(vantS)]} onChange={(x) => setVantS([30, 60, 90, 120][x[0] ?? 2]!)} />
        )}
      </GameCreationMap>
    );
  }
  const next = step < 4 ? <Btn label={['Escolher formato', 'Modalidade', 'Percurso', 'Rever e publicar'][step]!} disabled={(step === 0 && (nome.trim().length<3||!myG||!clockParts(hora)||!Number.isFinite(v)||v<0)) || (step === 1 && rivais.length > nGroups-1)} onPress={() => setStep(step + 1)} /> : <Btn label="Publicar e convidar grupos" onPress={create} />;
  return (
    <GameCreationMap map={{center:here??LUANDA,me:here,start:here}} back={step ? () => setStep(step - 1) : true} eyebrow={['Novo desafio entre grupos', 'Quantos grupos e como se cruzam', 'Como se compete', 'Partida, pontos e meta', 'Revê antes de enviar'][step]} title={STEPS[step]} footer={next}>
      <StepsBar steps={STEPS} at={step} />
      {step === 0 ? (
        <>
          {!admins.length && mine.data ? <Note tone="a">Só os admins de um grupo criam desafios. Cria um grupo ou pede para seres admin.</Note> : null}
          {admins.length > 1 ? <Chips options={admins.map((g) => g.nome)} value={[Math.max(0, admins.findIndex((g) => g.id === myG))]} onChange={(x) => setMeu(admins[x[0] ?? 0]!.id)} /> : null}
          <Input label="Nome" value={nome} onChangeText={setNome} placeholder="Talatona vs Kilamba" maxLength={60} />
          <Lab>Dia</Lab>
          <Chips options={days.slice(0, 10).map((d, i) => (i === 0 ? 'Hoje' : `${weekday(d).slice(0, 3)} ${d.getDate()}`))} value={[dia]} onChange={(x) => setDia(x[0] ?? 0)} />
          <Two>
            <Input label="Hora" validate={clockError} value={hora} onChangeText={setHora} maxLength={5} />
            <Input label="Local" value={local} onChangeText={setLocal} maxLength={40} />
          </Two>
          <Input label="Valor por pessoa (Kz)" validate={v=>moneyError(v)} value={valor} onChangeText={setValor} keyboardType="number-pad" />
          <SegSimple options={['Público', 'Só convidados']} value={pub} onChange={setPub} />
        </>
      ) : step === 1 ? (
        <>
          <Choices options={FORMATS.map((f) => ({ t: f.t, s: `${f.s} ${f.e}` }))} value={fmt} onChange={setFmt} />
          <Two>
            <View style={{ gap: 6 }}>
              <Lab>Grupos</Lab>
              <Chips options={['2', '4', '6', '8']} value={[[2, 4, 6, 8].indexOf(nGroups)]} onChange={(x) => setNGroups([2, 4, 6, 8][x[0] ?? 0]!)} />
            </View>
            <View style={{ gap: 6 }}>
              <Lab>Por grupo</Lab>
              <Chips options={['3', '5', '8']} value={[[3, 5, 8].indexOf(porGrupo)]} onChange={(x) => setPorGrupo([3, 5, 8][x[0] ?? 1]!)} />
            </View>
          </Two>
          <InviteCandidatePicker title="Convidar grupos" subtitle="Seleciona os rivais de equipa antes de publicar." unit="grupo" placeholder="Procurar grupos" max={nGroups-1}
            people={[...(disc.data??[]),...(mine.data??[])].filter(g=>g.id!==myG).map((g:any)=>({id:g.id,nome:g.nome,cor:g.cor,foto:g.foto??g.logo,sub:`${g.membros??0} membros`}))}
            value={rivais} onChange={setRivais} loading={disc.loading||mine.loading} error={!!disc.error} retry={disc.reload} empty="Ainda não há outros grupos abertos."/>
        </>
      ) : step === 2 ? (
        MODES.map((m, i) => <Row key={m.k} first={i === 0} left={<Check on={mode === i} onPress={() => setMode(i)} />} title={m.t} sub={`${m.s} Ganha: ${m.w}.`} onPress={() => setMode(i)} right={<Mini label="Ver" onPress={() => setSee(i)} />} />)
      ) : step === 3 ? (
        <>
          <Lab>Distância</Lab>
          <Chips options={['5 km', '8 km', '10 km', '15 km', '21 km']} value={[[5, 8, 10, 15, 21].indexOf(distKm)]} onChange={(x) => setDistKm([5, 8, 10, 15, 21][x[0] ?? 2]!)} />
          <Lab>Pontos de controlo</Lab>
          <SegSimple options={['1', '2', '3', '4']} value={cps - 1} onChange={(i) => setCps(i + 1)} />
          <Note>Partida na tua posição. Cada corredor grava com o GPS; desvios acima de 50 m vão para o fiscal.</Note>
        </>
      ) : (
        <>
          <Row first title="Básico" sub={`${weekday(days[dia]!).slice(0, 3)} ${dayMonth(days[dia]!)} · ${hora} · ${v ? `${kz(v)} por pessoa` : 'grátis'}`} right={<Mini label="Editar" onPress={() => setStep(0)} />} />
          <Row title="Formato" sub={`${FORMATS[fmt]!.t} · ${nGroups} grupos · ${porGrupo} corredores`} right={<Mini label="Editar" onPress={() => setStep(1)} />} />
          <Row title="Modalidade" sub={MODES[mode]!.t} right={<Mini label="Editar" onPress={() => setStep(2)} />} />
          <Row title="Percurso" sub={`${distKm} km · ${cps} pontos de controlo`} right={<Mini label="Editar" onPress={() => setStep(3)} />} />
          <Row title="Pontuação" sub="Posição 25 · 18 · 15 · 12 · checkpoint +5 · desvio −10" />
          <Lab>Pagamentos</Lab>
          <SegSimple options={['Cada membro', 'Admin paga pelo grupo']} value={quemPaga} onChange={setQuemPaga} />
          <Summary rows={[['Bolsa', 'Soma das inscrições − 10%'], ['Cancelamento', 'Até 48 h · devolução total · depois 50%']]} />
          {err ? <Problem error={err} /> : null}
        </>
      )}
    </GameCreationMap>
  );
}

/* ═════════════ Desafio: GV12 convite ao grupo, GV15 convite ao membro, GV17 sala de espera, GV25 resultados ═════════════ */
function Desafio({ id }: { id: string }) {
  const q = useRoom(id, 6000, 'gvg');
  const groups = useApi<MyGroup[]>('/grupos');
  const r = q.data;
  if (!r) return <Screen back eyebrow="Grupo vs Grupo" title="…">{q.error ? <Problem error={q.error} onRetry={q.reload} /> : <Loading label="A carregar competição…" />}</Screen>;
  const adminOf = (groups.data ?? []).filter((g) => g.papel !== 'membro');
  const pending = teamsOf(r).find((t) => ['convidado', 'contraproposta'].includes(t.estado) && adminOf.some((g) => g.id === t.id));
  if (r.estado === 'terminada') return <Resultados r={r} />;
  if (pending && pending.estado === 'convidado') return <ConviteGrupo r={r} g={pending} reload={q.reload} />;
  if (r.eu?.estado === 'convidado') return <ConviteMembro r={r} reload={q.reload} />;
  return <Sala r={r} adminOf={adminOf.map((g) => g.id)} reload={q.reload} />;
}

function ConviteGrupo({ r, g, reload }: { r: GV; g: { id: string; nome: string }; reload: () => void }) {
  const [err, setErr] = useState<string | null>(null);
  const answer = async (resposta: 'aceite' | 'recusado') => {
    try {
      await api(`/salas/${r.id}/grupos/${g.id}/resposta`, { method: 'POST', body: { resposta } });
      haptic('success');
      if (resposta === 'aceite') router.push(`/gvg/equipa?id=${r.id}&grupo=${g.id}`);
      reload();
    } catch (e) {
      setErr((e as Error).message);
    }
  };
  return (
    <GvgMap room={r} back eyebrow={`Convite para ${g.nome}`} title={r.titulo} footer={<View style={{ gap: 8 }}><Two><Btn2 label="Rejeitar" onPress={() => answer('recusado')} /><Btn2 label="Contraproposta" href={`/gvg/contraproposta?id=${r.id}&grupo=${g.id}`} /></Two><Btn label="Aceitar · criar participação" onPress={() => answer('aceite')} /></View>}>
      <GvgVersus room={r} mode={modeOf(r.dados.modalidade).t}/>
      <Summary rows={[['Formato', `${r.dados.formato} · ${modeOf(r.dados.modalidade).t}`], ['A vossa equipa', `até ${r.dados.porGrupo ?? 5}${r.dados.modalidade === 'piloto' ? ' · 1 piloto' : ''} · reservas`], ['Inscrição', r.dados.valorKz ? `${kz(r.dados.valorKz)} por membro` : 'Grátis'], ['Quando', r.comeca ? `${weekday(r.comeca)} ${dayMonth(r.comeca)} · ${hhmm(r.comeca)}` : '–'], ['Regras', `Versão ${r.dados.versao ?? 1}`]]} />
      <Note>A resposta do teu grupo é independente da dos outros.</Note>
      {err ? <Problem error={err} /> : null}
    </GvgMap>
  );
}

/** GV13 · Contraproposta. */
export function GvgContrapropostaScreen() {
  const { id, grupo } = useLocalSearchParams<{ id: string; grupo: string }>();
  const r = useRoom(id, 0, 'gvg').data;
  const [data, setData] = useState('');
  const [membros, setMembros] = useState('');
  const [motivo, setMotivo] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const send = async () => {
    try {
      await api(`/salas/${id}/grupos/${grupo}/resposta`, { method: 'POST', body: { resposta: 'contraproposta', proposta: { data, membros, motivo, versao: (r?.dados.versao ?? 1) + 1 } } });
      await sendMessage(`sala:${id}`, { tipo: 'proposta', texto: `Contraproposta: ${[data && `data ${data}`, membros && `${membros} por grupo`].filter(Boolean).join(', ')}. ${motivo}` }).catch(() => {});
      haptic('success');
      router.back();
    } catch (e) {
      setErr((e as Error).message);
    }
  };
  return (
    <GvgMap room={r} back eyebrow={`${r?.titulo ?? ''} · versão ${(r?.dados.versao ?? 1) + 1}`} title="Contraproposta" footer={<Btn label="Enviar contraproposta" disabled={!motivo.trim()} onPress={send} />}>
      <Input label={`Data${r?.comeca ? ` (agora ${dayMonth(r.comeca)})` : ''}`} value={data} onChangeText={setData} placeholder="30 Nov" />
      <Input label={`Membros por grupo (agora ${r?.dados.porGrupo ?? 5})`} value={membros} onChangeText={setMembros} placeholder="4–6" />
      <Input label="Motivo" value={motivo} onChangeText={setMotivo} placeholder="Metade do grupo tem prova no dia 23" multiline />
      <Note>Se o organizador aceitar, os grupos já confirmados têm de aprovar a nova versão.</Note>
      <Lab>Histórico de versões</Lab>
      {(r?.dados.versoes ?? []).map((v: any, i: number) => <Row key={i} first={i === 0} title={`v${v.v} · ${dayMonth(v.em)}`} sub={v.t} />)}
      {err ? <Problem error={err} /> : null}
    </GvgMap>
  );
}

/** GV15 · Convite ao membro. */
function ConviteMembro({ r, reload }: { r: GV; reload: () => void }) {
  const [ok, setOk] = useState(false);
  const [loc, setLoc] = useState(false);
  const [err,setErr]=useState<string|null>(null),[busy,setBusy]=useState(false);
  const team = teamsOf(r).find((t) => t.id === r.eu?.equipa);
  const accept = async () => {
    if(busy)return;setBusy(true);setErr(null);try{
    await joinRoom(r.id, { equipa: r.eu?.equipa ?? undefined });
    await patchMember(r.id, useSession.getState().userId!, { dados: { aceitou: true, localizacao: true } });
    haptic('success');
    reload();
    }catch(e){setErr((e as Error).message);}finally{setBusy(false);}
  };
  const refuse=async()=>{if(busy)return;setBusy(true);setErr(null);try{await leaveRoom(r.id,true);router.back();}catch(e){setErr((e as Error).message);}finally{setBusy(false);}};
  return (
    <GvgMap room={r} back eyebrow={`${team?.nome ?? 'O teu grupo'} · ${r.titulo}`} title="Participar" footer={<Two><Btn2 label="Recusar" onPress={refuse} /><Btn label={busy?"A confirmar…":"Confirmar"} disabled={!ok || !loc || busy} onPress={accept} /></Two>}>
      {err?<Problem error={err}/>:null}
      <GvgVersus room={r} mode={modeOf(r.dados.modalidade).t}/>
      <Summary rows={[['Função proposta', r.eu?.papel && r.eu.papel !== 'participante' ? r.eu.papel : 'Titular'], ['Inscrição', r.dados.quemPaga === 'admin' ? 'Paga pelo admin' : r.dados.valorKz ? kz(r.dados.valorKz) : 'Grátis']]} />
      <Row first left={<Check on={ok} onPress={() => setOk(!ok)} />} title="Aceito participar" sub="O pagamento do grupo não substitui a tua decisão" onPress={() => setOk(!ok)} />
      <Row left={<Check on={loc} onPress={() => setLoc(!loc)} />} title="Autorizo a localização" sub="Só durante as etapas em que corres" onPress={() => setLoc(!loc)} />
      <Note>Só os dados necessários a cada função são partilhados.</Note>
    </GvgMap>
  );
}

/** GV17 · Sala de espera e check-in (para todos) com atalhos por papel. */
function Sala({ r, adminOf, reload }: { r: GV; adminOf: string[]; reload: () => void }) {
  const me = useSession((s) => s.userId);
  const mine = r.eu?.equipa ?? null;
  const myAdminTeams = teamsOf(r).filter((t) => adminOf.includes(t.id) && t.estado === 'aceite');
  const startsIn = r.comeca ? Math.max(0, Math.round((+new Date(r.comeca) - Date.now()) / 1000)) : null;
  const pendingProps = teamsOf(r).filter((t) => t.estado === 'contraproposta');
  const checkin = async () => {
    if (!me) return;
    await patchMember(r.id, me, { dados: { checkin: new Date().toISOString() } }).catch(() => {});
    haptic('success');
    reload();
  };
  const role = r.eu?.papel;
  const footer = r.gerir ? (
    <Two>
      <Btn2 label="Convidar grupos" href={`/gvg/convidar?id=${r.id}`} />
      <Btn label={r.estado === 'a_decorrer' ? 'Monitor' : 'Iniciar bateria'} onPress={async () => (r.estado !== 'a_decorrer' ? (await patchRoom(r.id, { estado: 'a_decorrer', dados: { inicioEm: new Date().toISOString() } }), reload()) : null, router.push(`/gvg/monitor?id=${r.id}`))} />
    </Two>
  ) : r.estado === 'a_decorrer' ? (
    role === 'copiloto' ? <Btn label="Acompanhar o piloto" href={`/gvg/copiloto?id=${r.id}`} /> : mine ? <Btn label={role === 'piloto' ? 'Preparação do piloto' : 'Correr'} href={`/gvg/piloto?id=${r.id}`} /> : <Btn label="Ver ao vivo" href={`/gvg/espectador?id=${r.id}`} />
  ) : mine && !r.eu?.dados.checkin ? (
    <Btn label="Fazer check-in" onPress={checkin} />
  ) : mine && r.dados.valorKz && r.dados.quemPaga !== 'admin' && !paid(r.membros.find((m) => m.eu)!) ? (
    <Btn label={`Pagar ${kz(r.dados.valorKz)}`} href={`/pagar?id=${r.id}`} />
  ) : (
    <Btn2 label="Conversas" href={`/gvg/conversas?id=${r.id}`} />
  );
  return (
    <GvgMap room={r} back eyebrow={r.estado === 'a_decorrer' ? 'Bateria 1 · em andamento' : 'Bateria 1 · check-in'} title={r.titulo} footer={footer}>
      <GvgVersus room={r} mode={modeOf(r.dados.modalidade).t}/>
      {startsIn !== null && r.estado !== 'a_decorrer' ? (
        <Card tone="ink">
          <Lab color={C.dkMuted}>Começa em</Lab>
          <Txt style={{ fontFamily: 'Outfit_300Light', fontSize: 40, color: C.paper }}>{startsIn > 86400 ? `${Math.floor(startsIn / 86400)} dias` : dur(startsIn)}</Txt>
        </Card>
      ) : null}
      {teamsOf(r).map((t, i) => {
        const ms = teamOf(r, t.id);
        const ready = ms.filter((m) => m.dados.checkin && (paid(m) || !r.dados.valorKz || r.dados.quemPaga === 'admin')).length;
        const ok = t.estado === 'aceite' && ms.length > 0 && ready === ms.length;
        return <GvgTeamCard key={t.id} team={t} members={ms} ready={ready} mine={t.id===mine} index={i}/>;
      })}
      <Note>A bateria só começa com todos os requisitos ou com excepção autorizada pelo organizador.</Note>
      {r.gerir && pendingProps.map((t) => (
        <Card key={t.id}>
          <Lab>{`Contraproposta · ${t.nome}`}</Lab>
          <P>{[t.proposta?.data && `Data: ${t.proposta.data}`, t.proposta?.membros && `Membros: ${t.proposta.membros}`, t.proposta?.motivo].filter(Boolean).join(' · ')}</P>
          <Mini label="Aceitar nova versão" filled onPress={async () => {
            const v = (r.dados.versao ?? 1) + 1;
            await patchRoom(r.id, { dados: { versao: v, versoes: [...(r.dados.versoes ?? []), { v, em: new Date().toISOString(), t: `Proposta por ${t.nome} · aceite` }], porGrupo: Number(String(t.proposta?.membros ?? '').split(/\D/).pop()) || r.dados.porGrupo, grupos: teamsOf(r).map((x) => (x.id === t.id ? { ...x, estado: 'aceite' } : x.estado === 'aceite' ? { ...x, estado: 'convidado' } : x)) } }).catch(() => {});
            reload();
          }} />
        </Card>
      ))}
      {myAdminTeams.map((t) => <GvgAction key={t.id} icon="list" title={`Gerir equipa · ${t.nome}`} desc="Funções, reservas e pagamentos" href={`/gvg/equipa?id=${r.id}&grupo=${t.id}`} />)}
      {myAdminTeams.length && r.estado === 'a_decorrer' ? <GvgAction icon="chart" title="Painel do admin" desc="A tua equipa ao vivo" href={`/gvg/admin?id=${r.id}`} /> : null}
      {r.gerir&&r.estado==='a_decorrer'&&mine?(role==='copiloto'?<GvgAction icon="run" title="Acompanhar o piloto" href={`/gvg/copiloto?id=${r.id}`}/>:<GvgAction icon="run" title="Correr" href={`/gvg/piloto?id=${r.id}`}/>):null}
      <GvgAction icon="message" title="Conversas" desc="Geral, equipa, piloto e avisos" href={`/gvg/conversas?id=${r.id}`} />
      <GvgAction icon="race" title="Ver como espectador" desc="Posições públicas por equipa" href={`/gvg/espectador?id=${r.id}`} />
      {r.gerir ? <GvgAction icon="flag" title="Monitor do organizador" desc="Ocorrências e fiscal" href={`/gvg/monitor?id=${r.id}`} /> : null}
    </GvgMap>
  );
}

/** Convidar mais grupos (organizador). */
export function GvgConvidarScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const disc = useApi<any[]>('/grupos/descobrir');
  const mine = useApi<MyGroup[]>('/grupos');
  const room = useRoom(id,0,'gvg');
  const [sel, setSel] = useState<string[]>([]);
  const [busy,setBusy]=useState(false);
  const [err,setErr]=useState<string|null>(null);
  const send=async()=>{
    if (busy||!sel.length) return;
    setBusy(true);setErr(null);
    try{
      await api(`/salas/${id}/convidar-grupos`,{method:'POST',body:{grupos:sel}});
      haptic('success');router.back();
    }catch(e){setErr((e as Error).message);}finally{setBusy(false);}
  };
  const invited=room.data?teamsOf(room.data).map(g=>g.id):[];
  const all=[...(disc.data??[]),...(mine.data??[])].filter(g=>!invited.includes(g.id));
  return <GvgMap room={room.data} back eyebrow="Grupo vs Grupo" title="Convidar grupos" footer={<Btn label={busy?'A enviar…':`Convidar ${sel.length}`} disabled={!sel.length||busy||!room.data} onPress={send}/>}>
    {room.error?<Problem error={room.error} onRetry={room.reload}/>:null}
    <InviteCandidatePicker title="Grupos disponíveis" subtitle="Os grupos já convidados não voltam a aparecer." unit="grupo" placeholder="Procurar grupos" max={32} people={all.map((g:any)=>({id:g.id,nome:g.nome,cor:g.cor,foto:g.foto??g.logo,sub:`${g.membros??0} membros`}))} value={sel} onChange={setSel} loading={disc.loading||mine.loading||room.loading} error={!!disc.error} retry={disc.reload} empty="Sem grupos para convidar."/>
    {err?<Problem error={err}/>:null}
  </GvgMap>;
}

/* ═════════════ GV14 · Gestão da equipa ═════════════ */
export function GvgEquipaScreen() {
  const { id, grupo } = useLocalSearchParams<{ id: string; grupo: string }>();
  const q = useRoom(id, 6000, 'gvg');
  const gm = useApi<any[]>(`/grupos/${grupo}/membros`);
  const [sel, setSel] = useState<string[]>([]);
  const r = q.data;
  if (!r) return <Screen back eyebrow="A equipa" title="…">{q.error ? <Problem error={q.error} onRetry={q.reload} /> : <Loading />}</Screen>;
  const t = teamsOf(r).find((x) => x.id === grupo);
  const team = teamOf(r, grupo);
  const pilot = team.find((m) => m.papel === 'piloto');
  const cop = team.find((m) => m.papel === 'copiloto');
  const outside = (gm.data ?? []).filter((m: any) => !team.some((x) => x.atletaId === m.atletaId));
  const setRole = async (a: string, papel: string) => {
    await patchMember(id, a, { papel }).catch(() => {});
    haptic('select');
    q.reload();
  };
  const invite = async () => {
    await api(`/salas/${id}/convidar`, { method: 'POST', body: { atletas: sel, equipa: grupo } });
    for (const a of sel) await patchMember(id, a, { papel: 'titular' }).catch(() => {});
    setSel([]);
    q.reload();
  };
  const status = (m: RoomMember) => (m.estado === 'convidado' ? ['Inscrição pendente', 'a'] : m.estado === 'recusado' ? ['Desistiu · substituir', 'r'] : r.dados.valorKz && r.dados.quemPaga !== 'admin' && !paid(m) ? ['Pagamento pendente', 'a'] : ['Confirmada', 'g']) as [string, 'a' | 'r' | 'g'];
  const roles = ['titular', 'piloto', 'copiloto', 'reserva'];
  return (
    <GvgMap room={r} back eyebrow={`${t?.nome ?? ''} · ${r.titulo}`} title="A equipa" footer={<Two><Btn2 label="Pagar pelo grupo" href={`/gvg/pagar?id=${id}&grupo=${grupo}`} /><Btn label="Confirmar equipa" onPress={async () => (await sendMessage(`grupo:${grupo}`, { tipo: 'sistema', texto: `Equipa confirmada para ${r.titulo}.` }).catch(() => {}), haptic('success'), router.back())} /></Two>}>
      <GvgVersus room={r} mode={modeOf(r.dados.modalidade).t} compact/>
      <Lab>{r.dados.quemPaga==='admin'?'Inscrição colectiva':'Inscrição individual'}</Lab>
      <GvgSection title='Atletas convocados'>{null}</GvgSection>
      {team.map((m, i) => {
        const [s, tone] = status(m);
        return <Pressable key={m.atletaId} accessibilityRole="button" accessibilityLabel={'Mudar função de '+m.nome} onPress={()=>setRole(m.atletaId,roles[(roles.indexOf(m.papel)+1)%roles.length]!)} style={{borderRadius:18,borderWidth:1,borderColor:C.line,padding:11,flexDirection:'row',alignItems:'center',gap:8,backgroundColor:C.paper}}><RunnerAvatar person={{nome:m.nome,cor:m.cor,foto:m.foto}} size={42}/><View style={{flex:1,minWidth:0,gap:4}}><Text style={T.bodyStrong}>{m.eu?'Tu':m.nome}</Text><Text style={{...T.small,color:C.muted}}>{m.papel==='participante'?'Titular':m.papel}{m.papel==='piloto'&&cop?' · copiloto: '+first(cop.nome):m.papel==='copiloto'&&pilot?' · de '+first(pilot.nome):''}</Text><St t={s} tone={tone}/></View><Icon name="edit" size={18} color={C.muted}/></Pressable>;
      })}
      <P>Toca num atleta para mudar a função: titular, piloto, copiloto ou reserva.</P>
      {outside.length || gm.loading || gm.error ? <InviteCandidatePicker title="Convidar do grupo" subtitle="Seleciona atletas para a tua equipa." people={outside.map((m:any)=>({id:m.atletaId,nome:m.nome,cor:m.cor,foto:m.foto,sub:m.papel}))} value={sel} onChange={setSel} loading={gm.loading} error={!!gm.error} retry={gm.reload} empty="Todos os atletas já fazem parte da equipa."/> : null}
      {sel.length ? <Mini label={`Convidar ${sel.length}`} filled onPress={invite} /> : null}
    </GvgMap>
  );
}

/* ═════════════ GV14A · Pagar pelo grupo (caixa, Express, referência) ═════════════ */
export function GvgPagarScreen() {
  const { id, grupo } = useLocalSearchParams<{ id: string; grupo: string }>();
  const q = useRoom(id, 0, 'gvg');
  const [m, setM] = useState<PayMethod>('caixa');
  const [later, setLater] = useState(false);
  const [open, setOpen] = useState(false);
  const r = q.data;
  const team = r ? teamOf(r, grupo).filter((x) => !['pago', 'pronto', 'recusado', 'saiu'].includes(x.estado)) : [];
  const target: PayTarget | null = team.length ? { para: 'sala', alvo: id, extra: { por: team.map((x) => x.atletaId), grupoId: grupo, cobrarDepois: later } } : null;
  const { q: quote } = useQuote(target);
  if (!r) return <Screen back eyebrow="Pagar pelo grupo" title="…">{q.error ? <Problem error={q.error} onRetry={q.reload} /> : <Loading />}</Screen>;
  const fee = r.dados.entradaKz ?? r.dados.valorKz ?? 0;
  const paidN = teamOf(r, grupo).length - team.length;
  return (
    <Screen back eyebrow={`${teamsOf(r).find((x) => x.id === grupo)?.nome ?? ''} · ${r.titulo}`} title="Pagar pelo grupo" footer={<Btn label={`Pagar ${kz(fee * team.length)} · ${methodLabel(m, quote)}`} disabled={!team.length} onPress={() => setOpen(true)} />}>
      <Txt style={{ fontFamily: 'Outfit_300Light', fontSize: 34 }}>{kz(fee * team.length)}</Txt>
      <P>{`${team.length} atletas × ${kz(fee)} · ${paidN} já pagaram`}</P>
      {team.map((x, i) => (
        <Person key={x.atletaId} first={i === 0} name={x.nome} color={x.cor} sub={x.papel === 'participante' ? 'titular' : x.papel} right={<Txt style={T.bodyStrong}>{kz(fee).replace(' Kz', '')}</Txt>} />
      ))}
      {!team.length ? <P>Já estão todos pagos.</P> : null}
      <Lab>Como pagar</Lab>
      <PayMethods q={quote} value={m} onChange={setM} />
      <Toggle title="Cobrar depois a cada um" sub="Fica como dívida na caixa do grupo" value={later} onChange={setLater} />
      <PayFlow open={open} target={target} titulo={r.titulo} method={m} onClose={() => setOpen(false)} onPaid={() => router.back()} />
    </Screen>
  );
}

/* ═════════════ GV16 · Conversas ═════════════ */
export function GvgConversasScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const r = useRoom(id, 0, 'gvg').data;
  const me = useSession((s) => s.userId);
  const [tab, setTab] = useState(0);
  const mine = r?.eu?.equipa;
  const team = r && mine ? teamOf(r, mine) : [];
  const partner = r?.eu?.papel === 'piloto' ? team.find((m) => m.papel === 'copiloto') : r?.eu?.papel === 'copiloto' ? team.find((m) => m.papel === 'piloto') : null;
  const opts = ['Geral', ...(mine ? [teamsOf(r!).find((t) => t.id === mine)?.nome ?? 'Equipa'] : []), ...(partner ? ['Piloto'] : []), 'Avisos'];
  const which = opts[Math.min(tab,opts.length-1)];
  const conv = which === 'Geral' || which === 'Avisos' ? `sala:${id}` : which === 'Piloto' && partner && me ? dmKey(me, partner.atletaId) : mine?`grupo:${mine}`:`sala:${id}`;
  const msgs = useMessages(conv, 3000);
  const items = (msgs.data ?? []).filter((m: any) => (which === 'Avisos' ? ['alerta', 'sistema'].includes(m.tipo) : true));
  return (
    <Screen bare flush scroll={false}><View style={{flex:1,gap:10,paddingHorizontal:12,paddingTop:7}}><View style={{alignItems:'center',justifyContent:'center',minHeight:49}}><StatusIsland label="Conversas" detail="GRUPO VS GRUPO" icon="message"/><Pressable accessibilityRole="button" accessibilityLabel="Voltar à sala" onPress={()=>router.canGoBack()?router.back():router.replace('/gvg?id='+id)} style={{position:'absolute',left:0,width:40,height:40,borderRadius:20,backgroundColor:C.sand,alignItems:'center',justifyContent:'center'}}><View style={{transform:[{rotate:'180deg'}]}}><Icon name="chevron" size={19}/></View></Pressable></View><Text style={{...type(21,600),color:C.ink}}>{r?.titulo??'Conversas da prova'}</Text>
      <RunnerSegment items={opts} selected={Math.min(tab,opts.length-1)} onChange={setTab}/>
      <KAV>
        <MessageList items={items} empty={which === 'Avisos' ? 'Os comunicados do organizador aparecem aqui.' : 'Diz olá.'} />
        {which === 'Avisos' && !r?.gerir ? null : <Composer onSend={async (t) => (await sendMessage(conv, { tipo: which === 'Avisos' ? 'alerta' : 'texto', texto: t }), msgs.reload())} />}
      </KAV>
    </View></Screen>
  );
}

/* ═════════════ GV18 · Preparação do piloto e GV19 · Corrida activa ═════════════ */
export function GvgPilotoScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useRoom(id, 0, 'gvg');
  const r = q.data;
  if (!r) return <Screen back eyebrow="Grupo vs Grupo" title="Preparação">{q.error ? <Problem error={q.error} onRetry={q.reload} /> : <Loading />}</Screen>;
  if (!r.eu?.equipa || !isRunParticipant(r) || r.estado !== 'a_decorrer') {
    return <Screen back eyebrow="Grupo vs Grupo" title={r.titulo}><Empty title="Ainda não podes correr nesta prova" action={<Mini label="Ver prova" href={`/gvg?id=${r.id}`} />} /></Screen>;
  }
  return <Piloto key={id} initial={r} />;
}

function Piloto({ initial }: { initial: GV }) {
  const id = initial.id;
  const target = initial.dados.distanciaM as number | undefined;
  const { tr, room, board } = useLiveRoom(id, target);
  const me = useSession((s) => s.userId);
  const { fit } = useFit();
  const {height}=useWindowDimensions(),ins=useSafeAreaInsets();
  const [frame,setFrame]=useState(0);
  const [err, setErr] = useState<string | null>(null);
  const r = room.data ?? initial;
  const mine = r?.eu?.equipa;
  const cop = r && mine ? teamOf(r, mine).find((m) => m.papel === 'copiloto') : null;
  const conv = me && cop ? dmKey(me, cop.atletaId) : null;
  const msgs = useMessages(conv, 4000);
  const last = (msgs.data ?? []).filter((m: any) => !m.eu).slice(-1)[0];
  useEffect(() => {
    if (tr.pos && me && r) patchMember(id, me, { dados: { pos: [tr.pos.latitude, tr.pos.longitude, Date.now()], acc: tr.acc } }).catch(() => {});
  }, [tr.distM > 0 ? Math.floor(tr.distM / 50) : 0]);
  if (tr.state === 'idle' && tr.error) {
    return <Screen back eyebrow="Grupo vs Grupo" title="Localização"><Problem error={tr.error} onRetry={() => tr.warmUp()} /></Screen>;
  }
  if (tr.state === 'idle') {
    const gps = tr.acc !== null && tr.acc <= 25;
    return (
      <GvgMap room={r} map={{dark:true,center:tr.pos??LUANDA,me:tr.pos}} back eyebrow={r.eu?.papel === 'piloto' ? 'Piloto' : 'Corredor'} title="Preparação" footer={<Btn label="Confirmar início" onPress={async () => (await tr.start()) && (haptic('heavy'), sound('go'))} />}>
        <Row first title="GPS activo" sub={tr.acc === null ? 'A procurar' : `±${Math.round(tr.acc)} m`} right={<St t={gps ? 'OK' : 'Falta'} tone={gps ? 'g' : 'a'} />} />
        {r.eu?.papel === 'piloto' ? <Row title="Copiloto ligado" sub={cop ? `${first(cop.nome)} · ${r.dados.config?.remoto === false ? 'ao lado' : 'remoto'}` : 'Sem copiloto'} right={<St t={cop ? 'OK' : r.dados.config?.copilotoObrigatorio ? 'Falta' : 'Opcional'} tone={cop ? 'g' : 'a'} />} /> : null}
        <Row title="Percurso carregado" sub={`${km(r.dados.distanciaM ?? 0, 0)} km · ${r.dados.checkpoints ?? 0} CP`} right={<St t="OK" tone="g" />} />
      </GvgMap>
    );
  }
  const pos = board.findIndex((b) => b.eu) + 1;
  const finish = async () => {
    const s = await saveLive(id, tr, me);
    if (s.error) return setErr(s.error);
    router.replace(`/gvg/resultados?id=${id}`);
  };
  return (
    <Screen dark bare scroll={false} flush>
      <View style={{flex:1}} onLayout={e=>setFrame(e.nativeEvent.layout.height)}>
        <RealMap dark height={frame||height-ins.top} center={tr.pos??LUANDA} follow={tr.pos} me={tr.pos} route={tr.route} start={tr.startPoint} bottomPadding={205+ins.bottom}/>
        <View style={{position:'absolute',top:10,left:12,right:12,alignItems:'center'}}><StatusIsland label={tr.state==='paused'?'Em pausa':'Em movimento'} detail="GRUPO VS GRUPO" icon="run"/></View>
        <View style={{position:'absolute',bottom:Math.max(12,ins.bottom),left:12,right:12,borderRadius:28,backgroundColor:C.ink,borderWidth:1,borderColor:C.dkLine,padding:14,gap:10,shadowColor:C.ink,shadowOpacity:.2,shadowRadius:12,elevation:6}}>
          {last?<Note tone="k">{`${first(last.nome)}: “${last.texto}”`}</Note>:null}
          <View style={{flexDirection:'row',alignItems:'center',gap:8}}><Mark size={24} color={C.accent}/><LiveDot/><Text style={{...type(11,600,.1),color:C.dkMuted}}>{tr.state==='paused'?'EM PAUSA':'CORRIDA EM CURSO'}</Text></View>
          <View style={{flexDirection:'row',alignItems:'baseline',gap:8}}><Text style={{...type(52,500),color:C.paper}}>{km(tr.distM)}</Text><Text style={{...type(13),color:C.dkMuted}}>km · de {km(r.dados.distanciaM??0,0)}</Text></View>
          <View style={{flexDirection:'row',gap:10}}><Metric n={pace(tr.curPace??tr.avgPace)} unit="Ritmo"/><Metric n={pos?`${pos}.º`:'–'} unit="Bateria"/><Metric n={dur(tr.movingS)} unit="Tempo"/></View>
          {err||tr.error?<Problem error={err??tr.error}/>:null}
          <Two><Btn2 label={tr.state==='paused'?'Retomar':'Pausar'} onPress={()=>tr.state==='paused'?tr.resume():tr.pause()}/><Btn label="Terminar" onPress={finish}/></Two>
        </View>
      </View>
    </Screen>
  );
}

/* ═════════════ GV20 · Copiloto remoto ═════════════ */
export function GvgCopilotoScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useRoom(id, 3000, 'gvg');
  const me = useSession((s) => s.userId);
  const { fit } = useFit();
  const r = q.data;
  const team = r?.eu?.equipa ? teamOf(r, r.eu.equipa) : [];
  const pilot = team.find((m) => m.papel === 'piloto');
  const conv = me && pilot ? dmKey(me, pilot.atletaId) : null;
  const pp = pilot?.dados.pos ? toLL(pilot.dados.pos) : null;
  const rivals = r ? runners(r).filter((m) => m.equipa !== r.eu?.equipa && m.dados.pos) : [];
  const near = pp ? rivals.map((m) => ({ m, d: dist(pp, toLL(m.dados.pos)) })).sort((a, b) => a.d - b.d)[0] : null;
  const left = pilot ? Math.max(0, (r?.dados.distanciaM ?? 0) - (Number(pilot.dados.distanciaM) || 0)) : 0;
  const say = (t: string) => conv && sendMessage(conv, { tipo: 'alerta', texto: t }).then(() => haptic('success')).catch(() => {});
  const [txt, setTxt] = useState('');
  return (
    <GvgMap room={r} map={{dark:true,center:pp??LUANDA,follow:pp,me:pp}} back eyebrow="Copiloto" title={pilot?`Ritmo de ${first(pilot.nome)}`:'Sem piloto'} footer={<Btn label="Enviar alerta ao piloto" disabled={!txt.trim()||!conv} onPress={()=>{say(txt.trim());setTxt('');}}/>}>
      <Text style={{ fontFamily: 'Outfit_300Light', fontSize: fit(56), color: C.ink }}>{pace(pilot?.dados.ritmo)}</Text>
      <Summary rows={[['Até à meta', `${Math.round(left)} m`], ['Feito', `${km(Number(pilot?.dados.distanciaM) || 0)} km`]]} />
      {near ? <Note tone="k">{`${first(near.m.nome)} a ${Math.round(near.d)} m ${pilot ? `da ${first(pilot.nome)}` : ''}.`}</Note> : null}

      <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
        {['Acelera agora', 'Guarda forças', 'Rival a 30 m', 'Segmento em 200 m'].map((t) => <Mini key={t} label={t} filled onPress={() => say(t)} />)}
      </View>
      <Input label="Falar" value={txt} onChangeText={setTxt} placeholder="Mensagem curta" />

    </GvgMap>
  );
}

/* ═════════════ GV21 · Painel do admin ═════════════ */
export function GvgAdminScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useRoom(id, 4000, 'gvg');
  const groups = useApi<MyGroup[]>('/grupos');
  const r = q.data;
  const gid = r ? teamsOf(r).find((t) => (groups.data ?? []).some((g) => g.id === t.id && g.papel !== 'membro'))?.id : null;
  if (!r) return <Screen back eyebrow="Admin" title="…">{q.error ? <Problem error={q.error} onRetry={q.reload} /> : <Loading />}</Screen>;
  const team = gid ? teamOf(r, gid) : [];
  const pts = r.dados.pos ? null : null;
  return (
    <GvgMap room={r} map={{center:r.dados.partida?toLL(r.dados.partida):LUANDA,peers:team.filter(m=>m.dados.pos).map(m=>({id:m.atletaId,nome:m.nome,pos:toLL(m.dados.pos),color:m.cor})),fit:team.filter(m=>m.dados.pos).map(m=>toLL(m.dados.pos))}} back eyebrow={teamsOf(r).find((t) => t.id === gid)?.nome ?? 'A tua equipa'} title="Painel do admin" footer={<Btn2 label="Classificação ao vivo" href={`/gvg/espectador?id=${id}`} />}>
      <GvgVersus room={r} mode={modeOf(r.dados.modalidade).t}/>
      {team.map((m, i) => {
        const stale = m.dados.em ? Date.now() - +new Date(m.dados.em) > 30_000 : true;
        const state = m.dados.terminou ? ['Chegou', 'g'] : stale ? ['Sem sinal', 'r'] : ['Activa', 'g'];
        return <Person key={m.atletaId} first={i === 0} name={`${first(m.nome)}${m.papel !== 'participante' ? ` · ${m.papel}` : ''}`} color={m.cor} sub={`km ${km(Number(m.dados.distanciaM) || 0, 1)} · ${m.dados.terminou ? 'terminou' : stale ? `sem sinal há ${m.dados.em ? Math.round((Date.now() - +new Date(m.dados.em)) / 1000) : '–'} s` : 'em movimento'}`} status={state[0]} tone={state[1] as 'g' | 'r'} />;
      })}
      {pts}
    </GvgMap>
  );
}

/* ═════════════ GV22 · Monitor do organizador ═════════════ */
export function GvgMonitorScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useRoom(id, 4000, 'gvg');
  const [, setT] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setT((x) => x + 1), 1000);
    return () => clearInterval(t);
  }, []);
  const r = q.data;
  if (!r) return <Screen back eyebrow="Organizador" title="…">{q.error ? <Problem error={q.error} onRetry={q.reload} /> : <Loading />}</Screen>;
  const el = r.dados.inicioEm ? Math.round((Date.now() - +new Date(r.dados.inicioEm)) / 1000) : 0;
  const issues = runners(r).flatMap((m) => {
    const out: { m: RoomMember; k: string; t: string }[] = [];
    if (r.estado === 'a_decorrer' && !m.dados.terminou && m.dados.em && Date.now() - +new Date(m.dados.em) > 30_000) out.push({ m, k: 'sinal', t: `Sem sinal ${Math.round((Date.now() - +new Date(m.dados.em)) / 1000)} s` });
    if (m.dados.acc && m.dados.acc > 30) out.push({ m, k: 'gps', t: `GPS fraco ±${Math.round(m.dados.acc)} m` });
    return out;
  });
  const decided = r.dados.decisoes ?? {};
  return (
    <GvgMap room={r} back eyebrow={`Bateria 1 · ${r.estado === 'a_decorrer' ? 'em andamento' : r.estado === 'pausada' ? 'pausada' : 'à espera'}`} title={dur(el)} footer={<Btn label="Terminar e calcular resultados" onPress={async () => (await patchRoom(id, { estado: 'terminada', dados: { resultado: scores(r).map((s) => ({ id: s.t.id, nome: s.t.nome, pts: s.pts })) } }).catch(() => {}), router.replace(`/gvg/resultados?id=${id}`))} />}>
      <View style={{ flexDirection: 'row', gap: 6 }}>
        <Mini label={r.estado === 'pausada' ? 'Retomar' : 'Pausar'} onPress={async () => (await patchRoom(id, { estado: r.estado === 'pausada' ? 'a_decorrer' : 'pausada' }).catch(() => {}), q.reload())} />
        <Mini label="Suspender" onPress={async () => (await patchRoom(id, { estado: 'cancelada' }).catch(() => {}), router.back())} />
        <Mini label="Comunicado" href={`/gvg/conversas?id=${id}`} />
      </View>
      <Lab>Ocorrências</Lab>
      {issues.map((x, i) => <Row key={x.m.atletaId + x.k} first={i === 0} title={`${first(x.m.nome)} · ${teamsOf(r).find((t) => t.id === x.m.equipa)?.nome ?? ''}`} sub={x.t} right={decided[x.m.atletaId] ? <St t="Decidida" tone="g" /> : <Mini label="Enviar ao fiscal" href={`/gvg/fiscal?id=${id}&atleta=${x.m.atletaId}&o=${encodeURIComponent(x.t)}`} />} />)}
      {!issues.length ? <P>Sem ocorrências.</P> : null}
      <Lab>Classificação</Lab>
      {scores(r).map((s, i) => <LiveLine key={s.t.id} first={i === 0} pos={i + 1} name={s.t.nome} pct={s.pts / 100} value={`${s.pts}`} sub={`${s.n} a correr`} />)}
    </GvgMap>
  );
}

/* ═════════════ GV23 · Fiscal ═════════════ */
export function GvgFiscalScreen() {
  const { id, atleta, o } = useLocalSearchParams<{ id: string; atleta: string; o?: string }>();
  const q = useRoom(id, 0, 'gvg');
  const [d, setD] = useState(0);
  const r = q.data;
  const m = r?.membros.find((x) => x.atletaId === atleta);
  const save = async () => {
    if (!r || !m) return;
    await patchRoom(id, { dados: { decisoes: { ...(r.dados.decisoes ?? {}), [atleta]: { equipa: m.equipa, o, d: ['sem', 'precisao', 'penalizar'][d], pen: d === 2 ? 10 : 0, em: new Date().toISOString() } } } }).catch(() => {});
    haptic('success');
    router.back();
  };
  return (
    <GvgMap room={r} back eyebrow="Ocorrência" title="Validar" footer={<Btn label="Registar decisão" disabled={!r?.gerir} onPress={save} />}>
      <Summary rows={[['Atleta', m ? `${m.nome} · ${teamsOf(r!).find((t) => t.id === m.equipa)?.nome ?? ''}` : '–'], ['O quê', o ?? '–'], ['GPS', m?.dados.acc ? `±${Math.round(m.dados.acc)} m` : 'sem dados']]} />
      <Note>Uma falha isolada de GPS não é prova de fraude.</Note>
      <Choices options={[{ t: 'Sem penalização', s: 'Precisão baixa' }, { t: 'Sem penalização', s: 'Falha confirmada do GPS' }, { t: 'Penalizar −10', s: 'Desvio confirmado' }]} value={d} onChange={setD} />
      {!r?.gerir ? <Note tone="a">Só o organizador ou o fiscal decidem.</Note> : null}
    </GvgMap>
  );
}

/* ═════════════ GV24 · Espectador ═════════════ */
export function GvgEspectadorScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useRoom(id, 5000, 'gvg');
  const r = q.data;
  if (!r) return <Screen dark back eyebrow="Ao vivo" title="…">{q.error ? <Problem error={q.error} onRetry={q.reload} /> : <Loading />}</Screen>;
  return (
    <GvgMap room={r} map={{dark:true}} back eyebrow={`${r.titulo} · ao vivo`} title="Classificação">
      <GvgVersus room={r} mode={modeOf(r.dados.modalidade).t}/>
      {scores(r).map((s,i)=><GvgRanking key={s.t.id} name={s.t.nome} points={s.pts} pos={i+1} count={s.n}/>)}
      {!scores(r).length ? <Empty title="Ainda sem pontos" /> : null}
      <Note>Posições públicas por equipa. A localização privada dos atletas não é mostrada.</Note>
    </GvgMap>
  );
}

/* ═════════════ GV25 · Resultados ═════════════ */
export function GvgResultadosScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useRoom(id, 8000, 'gvg');
  return q.data ? <Resultados r={q.data} /> : <Screen back eyebrow="Resultados" title="…">{q.error ? <Problem error={q.error} onRetry={q.reload} /> : <Loading />}</Screen>;
}
function Resultados({ r }: { r: GV }) {
  const s = scores(r);
  const v = r.dados.valorKz ?? 0;
  const all = runners(r);
  const issues = Object.keys(r.dados.decisoes ?? {}).length;
  return (
    <Screen back eyebrow={`Bateria 1 · ${r.estado === 'terminada' ? 'oficial' : 'em validação'}`} title="Resultados" footer={<Two><Btn2 label="Histórico" href="/gvg/liga" /><Btn label="Partilhar" href={`/gvg/partilhar?id=${r.id}`} /></Two>}>
      <GvgVersus room={r} mode={modeOf(r.dados.modalidade).t}/>
      <GvgSection title={r.estado==='terminada'?'Classificação final':'Classificação provisória'}>{s.map((x,i)=><GvgRanking key={x.t.id} name={x.t.nome} points={x.pts} pos={i+1} count={x.n}/>)}</GvgSection>
      <P>{`${modeOf(r.dados.modalidade).t}: pontos normalizados a 100${issues ? `, com ${issues} decisão${issues === 1 ? '' : 'ões'} do fiscal` : ''}.`}</P>
      <Row first title="Ocorrências resolvidas" sub={`${issues}`} right={<St t="OK" tone="g" />} />
      <Row title="Validação do organizador" right={<St t={r.estado === 'terminada' ? 'OK' : 'A rever'} tone={r.estado === 'terminada' ? 'g' : 'a'} />} />
      {v ? <Pot value={all.filter(paid).length * v * 0.9} paid={all.filter(paid).length} total={all.length} /> : null}
    </Screen>
  );
}

/* ═════════════ GV26 · Histórico e liga ═════════════ */
export function GvgLigaScreen() {
  const list = useRooms('gvg');
  const done = (list.data ?? []).filter((r) => Array.isArray(r.dados.resultado));
  const table = new Map<string, { nome: string; v: number; pts: number }>();
  for (const r of done) {
    (r.dados.resultado as { id: string; nome: string; pts: number }[]).forEach((x, i) => {
      const a = table.get(x.id) ?? { nome: x.nome, v: 0, pts: 0 };
      a.pts += x.pts;
      if (i === 0) a.v += 1;
      table.set(x.id, a);
    });
  }
  const rows = [...table.entries()].sort((a, b) => b[1].pts - a[1].pts);
  return (
    <Screen back eyebrow="Desafios que vês" title="Liga">
      {rows.map(([k, a], i) => <GvgRanking key={k} pos={i+1} name={a.nome} points={Math.round(a.pts)}/>)}
      {list.data && !rows.length ? <Empty title="Ainda sem resultados" sub="Os desafios terminados entram aqui." /> : null}
      <Lab>Anteriores</Lab>
      {done.map((r, i) => <Row key={r.id} first={i === 0} title={r.titulo} sub={`${modeOf(r.dados.modalidade).t} · venceu ${(r.dados.resultado as any[])[0]?.nome ?? '–'}`} href={`/gvg/resultados?id=${r.id}`} />)}
      {!list.data ? <Loading /> : null}
    </Screen>
  );
}

export function GvgPartilharScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const r = useRoom(id, 0, 'gvg').data;
  const s = r ? scores(r) : [];
  return <ShareScreen allowPublish={!!r&&(!!r.eu||r.gerir)&&r.estado==='terminada'} stats={r&&s.length?[{label:'PONTOS',value:String(s[0]!.pts)},{label:'GRUPOS',value:String(s.length)}]:undefined} kicker="Grupo vs Grupo" title={s[0] ? `${s[0].t.nome} vence ${r!.titulo}` : r?.titulo ?? '…'} sub={r ? `${modeOf(r.dados.modalidade).t} · ${s.length} grupos` : ''} />;
}
