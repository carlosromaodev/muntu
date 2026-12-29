import {integerKz,moneyError,clockParts,clockError} from '../lib/ux-rules';
import { CompetitionRoomMap } from './competition-room-map';
import React, { useEffect, useRef, useState } from 'react';
import { Platform, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { C, T } from '../theme';
import { GamePeoplePicker as PeoplePicker } from './game-invite-picker';
import { haptic } from '../motion';
import { preloadSounds, sound } from '../sound';
import { Icon } from '../brand';
import { LiveDot, Metric } from '../activity';
import { RealMap } from '../realmap';
import { GameCreationMap } from './game-creation-map';
import { QrScanner } from '../qr';
import { Btn, Btn2, Card, Chips, Empty, Input, Lab, Loading, Mini, Note, P, Problem, Row, Screen, St, Toggle, Two, Txt, Up } from '../ui';
import { Check, Choices, Composer, Countdown, IconBox, KAV, kz, MessageList, Person, Pot, QR, SegSimple, ShareScreen, StepsBar, Summary } from '../kit';
import { useFit } from '../responsive';
import { useHere } from './tabs';
import { useSession } from '../lib/api';
import { useTracker } from '../lib/tracker';
import { createRoom, isRunParticipant, joinRoom, leaveRoom, patchMember, patchRoom, sendMessage, useMessages, useRoom, useRooms, type Room, type RoomMember } from '../lib/rooms';
import { dayMonth, dur, first, hhmm, km, pace, weekday } from '../lib/fmt';
import { dist, LUANDA, toLL, type LL } from '../lib/geo';

/*
 * Foge! · foge ou apanha. Sala do tipo "foge".
 *  dados: formato "1x3", duracaoMin, vantagemS, valorKz, centro [lat,lng], raioM, atrasoS, proximidadeM, pistas, poderes {fugitivo, perseguidores}, inicioEm.
 *  membros: papel fugitivo | perseguidor | organizador; dados: pos [lat,lng,ms], rasto [[lat,lng,ms]], energia, poder {k, ate}, pronto, capturou, distanciaM.
 *  A posição exacta do fugitivo vai para o servidor (validação e segurança); os perseguidores só vêem o rasto com atraso.
 */
type FG = Room;
type Power = { k: string; t: string; s: string; custo: number; dur: number };
const PF: Power[] = [
  { k: 'silencio', t: 'Modo Silêncio', s: 'Sem avisos de curvas nem rasto novo', custo: 35, dur: 60 },
  { k: 'falsa', t: 'Falsa Pista', s: 'Mostra uma direcção falsa, marcada como pista', custo: 30, dur: 30 },
  { k: 'invisivel', t: 'Rasto Invisível', s: 'O rasto deixa de ser desenhado', custo: 25, dur: 45 },
  { k: 'desaparecer', t: 'Desaparecimento', s: 'Sem indicadores de aproximação', custo: 40, dur: 20 },
  { k: 'segura', t: 'Zona Segura', s: 'Sem captura onde estás agora', custo: 35, dur: 15 },
  { k: 'folego', t: 'Fôlego Extra', s: 'Sabes a que distância estão', custo: 20, dur: 30 },
];
const PP: Power[] = [
  { k: 'radar', t: 'Radar', s: 'Mostra a área onde ele está, não o ponto', custo: 30, dur: 20 },
  { k: 'recuperar', t: 'Recuperar', s: 'Recupera o rasto sem atraso', custo: 25, dur: 15 },
  { k: 'coordenacao', t: 'Coordenação', s: 'Vês os outros perseguidores no mapa', custo: 20, dur: 60 },
  { k: 'eco', t: 'Eco', s: 'Último ponto exacto de há 60 s', custo: 25, dur: 10 },
  { k: 'cerco', t: 'Cerco', s: 'Aviso se ele se aproximar da borda', custo: 20, dur: 60 },
];
const ALL = [...PF, ...PP];
const powerOf = (k: string) => ALL.find((x) => x.k === k)!;
const ring = (c: LL, r: number, n = 48): LL[] =>
  Array.from({ length: n + 1 }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    return { latitude: c.latitude + (r / 111_320) * Math.cos(a), longitude: c.longitude + (r / (111_320 * Math.cos((c.latitude * Math.PI) / 180))) * Math.sin(a) };
  });
const fugitiveOf = (r: FG) => r.membros.find((m) => m.papel === 'fugitivo' && !['recusado', 'saiu'].includes(m.estado));
const chasersOf = (r: FG) => r.membros.filter((m) => m.papel === 'perseguidor' && !['recusado', 'saiu'].includes(m.estado));
const paid = (m: RoomMember) => m.estado === 'pago' || m.estado === 'pronto';
const startMs = (r: FG) => {
  const iso = r.dados.inicioEm ?? r.dados.partidaEm;
  return iso ? +new Date(iso) : 0;
};
const endMs = (r: FG) => startMs(r) + (r.dados.vantagemS ?? 60) * 1000 + (r.dados.duracaoMin ?? 15) * 60_000;
const captured = (r: FG) => chasersOf(r).find((m) => m.dados.capturou);
const isOver = (r: FG) => r.estado === 'terminada' || !!captured(r) || (r.estado === 'a_decorrer' && !!startMs(r) && Date.now() > endMs(r));
const active = (m: RoomMember | undefined, k: string) => !!m?.dados.poder && m.dados.poder.k === k && Date.now() < +new Date(m.dados.poder.ate);
const llOf = (p?: number[]) => (p ? toLL(p) : null);
const bearing = (a: LL, b: LL) => (Math.atan2(b.longitude - a.longitude, b.latitude - a.latitude) * 180) / Math.PI;
const side = (me: LL, o: LL) => ['norte', 'nordeste', 'leste', 'sudeste', 'sul', 'sudoeste', 'oeste', 'noroeste'][Math.round(((bearing(me, o) + 360) % 360) / 45) % 8];

/* ═════════════ Lista, FG1 a FG5 · criar ═════════════ */
export function FogeScreen() {
  const p = useLocalSearchParams<{ id?: string; criar?: string }>();
  if (p.criar) return <Criar />;
  if (p.id) return <Sala id={p.id} />;
  return <Lista />;
}

function Lista() {
  const list = useRooms('foge');
  return (
    <CompetitionRoomMap back eyebrow="Foge ou apanha · ao vivo" title="Foge!" footer={<Two><Btn2 label="Rankings" href="/foge/rankings" /><Btn label="Criar partida" href="/foge?criar=1" /></Two>}>
      <Up>
        <P>Um foge, os outros perseguem. Quem persegue nunca vê o GPS exacto: só um rasto com atraso, avisos de curvas e poderes. Captura a menos de 15 m, confirmada com QR.</P>
      </Up>
      {list.error ? <Problem error={list.error} onRetry={list.reload} /> : null}
      {(list.data ?? []).map((r, i) => (
        <Up key={r.id} delay={Math.min(i * 40, 200)}>
          <Card tone={r.estado === 'a_decorrer' ? 'orange' : r.euEstado === 'convidado' ? 'ink' : 'sand'} href={`/foge?id=${r.id}`}>
            <Lab color={r.estado === 'a_decorrer' ? C.ink : r.euEstado === 'convidado' ? C.accent : undefined}>{r.estado === 'a_decorrer' ? 'Ao vivo' : r.euEstado === 'convidado' ? 'Convite' : r.estado === 'terminada' ? 'Terminada' : r.comeca ? `${weekday(r.comeca)} ${dayMonth(r.comeca)} · ${hhmm(r.comeca)}` : 'Inscrições abertas'}</Lab>
            <Txt style={{ fontFamily: 'Outfit_500Medium', fontSize: 18 }}>{r.titulo}</Txt>
            <P>{`${r.dados.formato ?? '1×3'} · ${r.dados.duracaoMin ?? 15} min · ${r.dados.valorKz ? kz(r.dados.valorKz) : 'grátis'} · ${r.participantes} inscritos`}</P>
          </Card>
        </Up>
      ))}
      {list.data && !list.data.length ? <Empty title="Sem partidas" sub="Cria uma partida e convida 2 a 5 amigos." /> : null}
      {!list.data && !list.error ? <Loading /> : null}
    </CompetitionRoomMap>
  );
}

const FORMATS = ['1×2', '1×3', '1×5', '2×4'];
function Criar() {
  const here = useHere();
  const [step, setStep] = useState(0);
  const [nome, setNome] = useState('Foge ou Apanha');
  const [fmt, setFmt] = useState(1);
  const [durMin, setDurMin] = useState(15);
  const [vant, setVant] = useState(60);
  const [valor,setValor]=useState('0');
  const [pub, setPub] = useState(1);
  const [raio, setRaio] = useState(1100);
  const [centro, setCentro] = useState<LL | null>(null);
  const [curvas, setCurvas] = useState(true);
  const [audio, setAudio] = useState(true);
  const [auto, setAuto] = useState(true);
  const [voz, setVoz] = useState(true);
  const [atraso, setAtraso] = useState(20);
  const [prox, setProx] = useState(100);
  const [pf, setPf] = useState(['silencio', 'falsa', 'invisivel']);
  const [pp, setPp] = useState(['radar', 'recuperar', 'coordenacao']);
  const [dia, setDia] = useState(1);
  const [hora, setHora] = useState('16:00');
  const [quem, setQuem] = useState<string[]>([]);
  const [eu, setEu] = useState(0);
  const [err, setErr] = useState<string | null>(null);
  const c = centro ?? here ?? LUANDA;
  const v = (integerKz(valor)??NaN);
  const [a, b] = FORMATS[fmt]!.split('×').map(Number) as [number, number];
  const n = a + b;
  const days = Array.from({ length: 8 }, (_, i) => new Date(Date.now() + i * 86_400_000));
  const toggle = (list: string[], set: (x: string[]) => void, k: string) => set(list.includes(k) ? list.filter((x) => x !== k) : list.length >= 3 ? list : [...list, k]);
  const create = async () => {
    if(!clockParts(hora)||!Number.isFinite(v)||v<0){setErr('Confirma a hora e o valor da inscrição.');return;}
    setErr(null);
    const d = new Date(days[dia]!);
    const [h,m]=clockParts(hora)??[0,0];
    d.setHours(h,m,0,0);if(d.getTime()<=Date.now()){setErr('Escolhe uma hora futura.');return;}
    try {
      const r = await createRoom({ tipo: 'foge', titulo: nome.trim(), comeca: d.toISOString(), convidados: quem, visibilidade: pub ? 'convite' : 'publica', dados: { formato: FORMATS[fmt], fugitivos: a, perseguidores: b, duracaoMin: durMin, vantagemS: vant, valorKz: v, centro: [c.latitude, c.longitude], raioM: raio, atrasoS: atraso, proximidadeM: prox, pistas: { curvas, audio, auto, voz }, poderes: { fugitivo: pf, perseguidores: pp }, energia: 100, papelDono: ['organizador', 'fugitivo', 'perseguidor'][eu] } });
      if (eu) await patchMember(r.id, useSession.getState().userId!, { papel: eu === 1 ? 'fugitivo' : 'perseguidor', ...(v===0?{estado:'aceite'}:{}) }).catch(() => {});
      haptic('success');
      router.replace(`/foge?id=${r.id}`);
    } catch (e) {
      setErr((e as Error).message);
    }
  };
  const footer = step < 4 ? <Btn label={['Zona de jogo', 'Pistas e alertas', 'Poderes', 'Rever'][step]!} disabled={step===0&&(nome.trim().length<3||!Number.isFinite(v)||v<0)} onPress={() => setStep(step + 1)} /> : <Btn label="Publicar e convidar" onPress={create} />;
  return (
    <GameCreationMap map={{center:c,zoom:14,me:here,start:c,routes:[{coords:ring(c,raio),color:C.accent}],onRegion:step===1?setCentro:undefined}} back={step ? () => setStep(step - 1) : true} eyebrow={['Foge! · nova partida', 'Zona', 'O que os perseguidores recebem', 'Escolhe 3 para cada lado', 'Revê antes de publicar'][step]} title={['Criar partida', 'Zona', 'Pistas', 'Poderes', 'Publicar'][step]} footer={footer}>
      <StepsBar steps={['Geral', 'Zona', 'Pistas', 'Poderes', 'Publicar']} at={step} />
      {step === 0 ? (
        <>
          <Input label="Nome da partida" value={nome} onChangeText={setNome} maxLength={50} />
          <Lab>Formato</Lab>
          <SegSimple options={FORMATS} value={fmt} onChange={setFmt} />
          <Two>
            <View style={{ gap: 6 }}>
              <Lab>Duração máxima</Lab>
              <Chips options={['10 min', '15 min', '20 min', '30 min']} value={[[10, 15, 20, 30].indexOf(durMin)]} onChange={(x) => setDurMin([10, 15, 20, 30][x[0] ?? 1]!)} />
            </View>
            <View style={{ gap: 6 }}>
              <Lab>Vantagem</Lab>
              <Chips options={['30 s', '60 s', '90 s', '120 s']} value={[[30, 60, 90, 120].indexOf(vant)]} onChange={(x) => setVant([30, 60, 90, 120][x[0] ?? 1]!)} />
            </View>
          </Two>
          <Input label="Inscrição (Kz)" validate={v=>moneyError(v)} value={valor} onChangeText={setValor} keyboardType="number-pad" />
          <SegSimple options={['Pública', 'Privada']} value={pub} onChange={setPub} />
          <Lab>O teu papel</Lab>
          <SegSimple options={['Só organizo', 'Fujo', 'Persigo']} value={eu} onChange={setEu} />
          <Note>Modo clássico: 1×3, 15 min, 60 s de vantagem, rasto com 20 s de atraso.</Note>
        </>
      ) : step === 1 ? (
        <>
          <Lab>{`Raio ${km(raio, 1)} km · arrasta o mapa para mudar o centro`}</Lab>
          <Chips options={['600 m', '800 m', '1,1 km', '1,5 km', '2 km']} value={[[600, 800, 1100, 1500, 2000].indexOf(raio)]} onChange={(x) => setRaio([600, 800, 1100, 1500, 2000][x[0] ?? 2]!)} />
          <Row first left={<IconBox name="route" />} title="Rota livre" sub="O fugitivo escolhe as ruas dentro da zona" />
          <Note tone="a">Escolhe uma zona com passeios e pouco trânsito. Sair da zona dá 30 s de penalização e avisa todos.</Note>
        </>
      ) : step === 2 ? (
        <>
          <Toggle title="Rasto do fugitivo" sub="Nunca o GPS exacto" value onChange={() => {}} />
          <Toggle title="Avisos de curvas" sub="“Virou à esquerda há 20 s”" value={curvas} onChange={setCurvas} />
          <Toggle title="Lado de onde vem" sub="Indicador da direcção onde ele esteve" value={audio} onChange={setAudio} />
          <Toggle title="Captura automática" sub="Validada pelo servidor" value={auto} onChange={setAuto} />
          <Toggle title="Chat entre perseguidores" sub="Canal só da equipa" value={voz} onChange={setVoz} />
          <Two>
            <View style={{ gap: 6 }}>
              <Lab>Atraso do rasto</Lab>
              <Chips options={['10 s', '20 s', '30 s']} value={[[10, 20, 30].indexOf(atraso)]} onChange={(x) => setAtraso([10, 20, 30][x[0] ?? 1]!)} />
            </View>
            <View style={{ gap: 6 }}>
              <Lab>Alerta de proximidade</Lab>
              <Chips options={['50 m', '100 m', '200 m']} value={[[50, 100, 200].indexOf(prox)]} onChange={(x) => setProx([50, 100, 200][x[0] ?? 1]!)} />
            </View>
          </Two>
        </>
      ) : step === 3 ? (
        <>
          <Lab>{`Fugitivo ${pf.length}/3`}</Lab>
          {PF.map((x, i) => <Row key={x.k} first={i === 0} left={<Check on={pf.includes(x.k)} onPress={() => toggle(pf, setPf, x.k)} />} title={x.t} sub={`${x.s} · ${x.dur} s`} right={<Txt style={T.value}>{`${x.custo} ⚡`}</Txt>} onPress={() => toggle(pf, setPf, x.k)} />)}
          <Lab>{`Perseguidores ${pp.length}/3`}</Lab>
          {PP.map((x, i) => <Row key={x.k} first={i === 0} left={<Check on={pp.includes(x.k)} onPress={() => toggle(pp, setPp, x.k)} />} title={x.t} sub={`${x.s} · ${x.dur} s`} right={<Txt style={T.value}>{`${x.custo} ⚡`}</Txt>} onPress={() => toggle(pp, setPp, x.k)} />)}
          <Summary rows={[['Energia inicial', '100 ⚡'], ['Recupera', '+5 a cada 2 min'], ['Entre poderes', '45 s no mínimo']]} />
          <Note>Não se compram poderes durante a partida.</Note>
        </>
      ) : (
        <>
          <Lab>Dia</Lab>
          <Chips options={days.map((d, i) => (i === 0 ? 'Hoje' : `${weekday(d).slice(0, 3)} ${d.getDate()}`))} value={[dia]} onChange={(x) => setDia(x[0] ?? 0)} />
          <Input label="Hora" validate={clockError} value={hora} onChangeText={setHora} maxLength={5} />
          <Summary rows={[['Inscrição', v ? `${kz(v)} por pessoa` : 'Grátis'], ['Jogadores', `${n} · ${a} fugitivo${a > 1 ? 's' : ''}, ${b} perseguidores`], ['Bolsa', v ? `${kz(v * n)} − 10% = ${kz(v * n * 0.9)}` : '–'], ['Prémio', 'Fugitivo se escapar · ou repartido pelos perseguidores'], ['Cancelamento', 'Devolução total até 2 h antes'], ['Fugitivo', pf.map((k) => powerOf(k).t).join(' · ')], ['Perseguidores', pp.map((k) => powerOf(k).t).join(' · ')]]} />
          <Lab>Convidar</Lab>
          <PeoplePicker value={quem} onChange={setQuem} max={n} />
          {err ? <Problem error={err} /> : null}
        </>
      )}
    </GameCreationMap>
  );
}

/* ═════════════ Sala · FG6 convite, FG7 fugitivo, FG8 perseguidores, FG9 organizador ═════════════ */
function Sala({ id }: { id: string }) {
  const q = useRoom(id, 5000, 'foge');
  const r = q.data;
  if (!r) return <Screen back eyebrow="Foge!" title="…">{q.error ? <Problem error={q.error} onRetry={q.reload} /> : <Loading />}</Screen>;
  if (isOver(r)) return <Resultado r={r} />;
  if (r.eu?.estado === 'convidado' || (!r.eu && !r.gerir)) return <Convite r={r} reload={q.reload} />;
  if (r.estado === 'a_decorrer') {
    return (
      <Screen back eyebrow={r.titulo} title="A decorrer" footer={<Btn label="Entrar na partida" href={`/foge/ao-vivo?id=${r.id}`} />}>
        <Note tone="k">{`Termina às ${hhmm(new Date(endMs(r)))}.`}</Note>
      </Screen>
    );
  }
  if (r.eu?.papel === 'fugitivo') return <SalaFugitivo r={r} reload={q.reload} />;
  if (r.eu?.papel === 'perseguidor' && !r.gerir) return <SalaPerseguidores r={r} reload={q.reload} />;
  return <SalaOrganizador r={r} reload={q.reload} />;
}

function Convite({ r, reload }: { r: FG; reload: () => void }) {
  const owner = r.membros.find((m) => m.atletaId === r.donoId);
  const role = !fugitiveOf(r) && (r.dados.fugitivos ?? 1) > 0 && r.dados.papelDono !== 'fugitivo' ? 'fugitivo' : 'perseguidor';
  const [papel, setPapel] = useState(role === 'fugitivo' ? 0 : 1);
  const v = r.dados.valorKz ?? 0;
  const all = r.membros.filter((m) => m.papel !== 'organizador');
  const n = (r.dados.fugitivos ?? 1) + (r.dados.perseguidores ?? 3);
  const accept = async () => {
    await joinRoom(r.id).catch(() => {});
    await patchMember(r.id, useSession.getState().userId!, { papel: papel ? 'perseguidor' : 'fugitivo' }).catch(() => {});
    haptic('success');
    if (v) router.push(`/pagar?id=${r.id}`);
    reload();
  };
  return (
    <CompetitionRoomMap room={r} back eyebrow={`${owner ? first(owner.nome) : 'Alguém'} convidou-te para o Foge!`} title={r.titulo} footer={<Two><Btn2 label="Recusar" onPress={async () => (await leaveRoom(r.id, true).catch(() => {}), router.back())} /><Btn label={v ? `Pagar ${kz(v)}` : 'Aceitar'} onPress={accept} /></Two>}>
      <P>{`${r.comeca ? `${weekday(r.comeca)} ${hhmm(r.comeca)} · ` : ''}${r.dados.formato ?? '1×3'} · ${r.dados.duracaoMin ?? 15} min`}</P>
      <Choices row options={[{ t: 'Fugir', s: fugitiveOf(r) ? 'Já há fugitivo' : '1 lugar', icon: 'run' }, { t: 'Perseguir', s: `${chasersOf(r).length} de ${r.dados.perseguidores ?? 3}`, icon: 'chase' }]} value={papel} onChange={(i) => (i === 0 && fugitiveOf(r) ? null : setPapel(i))} />
      {v ? <Pot value={all.filter(paid).length * v * 0.9} of={n * v} paid={all.filter(paid).length} total={n} /> : null}
      <Note>Só joga quem pagar. A vaga fica reservada 30 min enquanto pagas.</Note>
    </CompetitionRoomMap>
  );
}

function Starts({ r }: { r: FG }) {
  const [, setT] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setT((x) => x + 1), 1000);
    return () => clearInterval(t);
  }, []);
  const s = r.comeca ? Math.max(0, Math.round((+new Date(r.comeca) - Date.now()) / 1000)) : null;
  if (s === null) return null;
  return (
    <Card tone="ink">
      <Lab color={C.dkMuted}>Começa em</Lab>
      <Txt style={{ fontFamily: 'Outfit_300Light', fontSize: 44 }}>{s > 86400 ? `${Math.floor(s / 86400)} dias` : dur(s)}</Txt>
    </Card>
  );
}

const ready = async (r: FG, reload: () => void) => {
  const me = useSession.getState().userId;
  if (!me) return;
  await patchMember(r.id, me, { dados: { pronto: !r.eu?.dados.pronto, energia: r.dados.energia ?? 100 } }).catch(() => {});
  haptic('success');
  reload();
};

function SalaFugitivo({ r, reload }: { r: FG; reload: () => void }) {
  return (
    <CompetitionRoomMap room={r} back eyebrow={`Tu foges · ${r.dados.vantagemS ?? 60} s de vantagem`} title={r.titulo} footer={r.eu?.estado !== 'pago' && r.eu?.estado !== 'pronto' && r.dados.valorKz ? <Btn label={`Pagar ${kz(r.dados.valorKz)}`} href={`/pagar?id=${r.id}`} /> : <Btn label={r.eu?.dados.pronto ? 'Pronto · desfazer' : 'Estou pronto'} onPress={() => ready(r, reload)} />}>
      <Starts r={r} />
      <Card>
        <Lab>Energia</Lab>
        <Txt style={{ fontFamily: 'Outfit_300Light', fontSize: 34 }}>{`${r.dados.energia ?? 100} ⚡`}</Txt>
      </Card>
      <Lab>Os teus 3 poderes</Lab>
      {(r.dados.poderes?.fugitivo ?? []).map((k: string, i: number) => <Row key={k} first={i === 0} left={<IconBox name="hiit" />} title={powerOf(k).t} sub={`${powerOf(k).s} · ${powerOf(k).dur} s`} right={<Txt style={T.value}>{`${powerOf(k).custo} ⚡`}</Txt>} />)}
      <Row left={<IconBox name="territory" />} title="Zona de jogo" sub={`Raio ${km(r.dados.raioM ?? 1100, 1)} km`} href={`/foge/zona?id=${r.id}`} />
    </CompetitionRoomMap>
  );
}

function SalaPerseguidores({ r, reload }: { r: FG; reload: () => void }) {
  const msgs = useMessages(`sala:${r.id}`, 6000);
  const last = (msgs.data ?? []).filter((m: any) => m.dados?.canal === 'perseguidores').slice(-1)[0];
  return (
    <CompetitionRoomMap room={r} back eyebrow={`Perseguidores · ${chasersOf(r).length}`} title={r.titulo} footer={r.eu?.estado !== 'pago' && r.eu?.estado !== 'pronto' && r.dados.valorKz ? <Btn label={`Pagar ${kz(r.dados.valorKz)}`} href={`/pagar?id=${r.id}`} /> : <Btn label={r.eu?.dados.pronto ? 'Pronta · desfazer' : 'Estou pronta'} onPress={() => ready(r, reload)} />}>
      <Starts r={r} />
      <Card href={`/foge/canal?id=${r.id}`}>
        <Txt style={T.bodyStrong} numberOfLines={1}>{last ? `${last.eu ? 'Tu' : first(last.nome)}: “${last.texto}”` : 'Combinem por onde vão'}</Txt>
        <Lab>{`Canal dos perseguidores · ${chasersOf(r).length}`}</Lab>
      </Card>
      {chasersOf(r).map((m, i) => <Person key={m.atletaId} first={i === 0} name={m.eu ? 'Tu' : m.nome} color={m.cor} me={m.eu} status={m.dados.pronto ? 'Pronto' : paid(m) || !r.dados.valorKz ? 'Falta' : 'A pagar'} tone={m.dados.pronto ? 'g' : 'a'} />)}
      <Summary rows={[['Captura', 'Menos de 15 m durante 5 s + QR'], ['Os vossos poderes', (r.dados.poderes?.perseguidores ?? []).map((k: string) => powerOf(k).t).join(' · ')]]} />
    </CompetitionRoomMap>
  );
}

function SalaOrganizador({ r, reload }: { r: FG; reload: () => void }) {
  const players = [fugitiveOf(r), ...chasersOf(r)].filter(Boolean) as RoomMember[];
  const ok = players.filter((m) => m.dados.pronto && (paid(m) || !r.dados.valorKz)).length;
  const start = async () => {
    await patchRoom(r.id, { estado: 'a_decorrer', dados: { inicioEm: new Date().toISOString() } });
    await sendMessage(`sala:${r.id}`, { tipo: 'sistema', texto: 'Foge! A partida começou.' }).catch(() => {});
    haptic('heavy');
    router.push(`/foge/ao-vivo?id=${r.id}`);
  };
  return (
    <CompetitionRoomMap room={r} back eyebrow={`${r.titulo} · ${ok} de ${players.length} prontos`} title="Verificação" footer={<Two><Btn2 label="Convidar" href={`/sala-convidar?id=${r.id}`} /><Btn label="Iniciar partida" disabled={!fugitiveOf(r) || !chasersOf(r).length} onPress={start} /></Two>}>
      <Starts r={r} />
      {players.map((m, i) => (
        <Row key={m.atletaId} first={i === 0} title={`${m.eu ? 'Tu' : first(m.nome)} · ${m.papel === 'fugitivo' ? 'fugitivo' : 'perseguidor'}`} sub={r.dados.valorKz && !paid(m) ? (m.dados.declarou ? `Diz que pagou (${m.dados.metodo ?? ''})` : 'Pagamento por fazer') : m.dados.pronto ? 'Pronto' : 'Ainda não carregou em pronto'} right={r.dados.valorKz && !paid(m) ? <Mini label="Confirmar" filled onPress={async () => (await patchMember(r.id, m.atletaId, { estado: 'pago' }).catch(() => {}), reload())} /> : <St t={m.dados.pronto ? 'OK' : 'Falta'} tone={m.dados.pronto ? 'g' : 'a'} />} />
      ))}
      {!fugitiveOf(r) ? <Note tone="a">Ainda não há fugitivo.</Note> : null}
      <Row left={<IconBox name="territory" />} title="Zona de jogo" sub={`${km(r.dados.raioM ?? 1100, 1)} km de raio`} href={`/foge/zona?id=${r.id}`} right={<St t="OK" tone="g" />} />
      <Row left={<IconBox name="message" />} title="Chat da sala" sub="Avisos para todos" href={`/sala-chat?id=${r.id}`} />
      <Note>O MUNTU RUN não recebe dinheiro: confirma aqui quem te pagou. Reembolso total até 2 h antes.</Note>
    </CompetitionRoomMap>
  );
}

export function FogeZonaScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const r = useRoom(id, 0, 'foge').data;
  const here = useHere();
  const c = r?.dados.centro ? toLL(r.dados.centro) : LUANDA;
  return (
    <GameCreationMap map={{center:c,zoom:14,me:here,start:c,routes:[{coords:ring(c,r?.dados.raioM??1100),color:C.accent}]}} back eyebrow={r?.titulo ?? 'Foge!'} title="Zona de jogo">
      <Summary rows={[['Raio', `${km(r?.dados.raioM ?? 1100, 1)} km`], ['Estás', here ? `a ${km(dist(here, c), 1)} km do centro` : 'sem GPS'], ['Fora da zona', '+30 s e aviso a todos']]} />
    </GameCreationMap>
  );
}

/** Canal dos perseguidores. */
export function FogeCanalScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const m = useMessages(`sala:${id}`, 3000);
  const items = (m.data ?? []).filter((x: any) => x.dados?.canal === 'perseguidores');
  return (
    <Screen back eyebrow="Só a equipa vê" title="Canal dos perseguidores" scroll={false}>
      <KAV>
        <MessageList items={items} empty="Combinem quem vai por onde." />
        <Composer onSend={async (t) => (await sendMessage(`sala:${id}`, { texto: t, dados: { canal: 'perseguidores' } }), m.reload())} />
      </KAV>
    </Screen>
  );
}

/* ═════════════ Ao vivo · FG10 a FG18 ═════════════ */
export function FogeAoVivoScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useRoom(id, 3000, 'foge');
  const r = q.data;
  const [go, setGo] = useState(false);
  if (!r) return <Screen dark back eyebrow="Foge!" title="…">{q.error ? <Problem error={q.error} /> : <Loading />}</Screen>;
  if (isOver(r)) return <Resultado r={r} />;
  if (!isRunParticipant(r) || r.estado !== 'a_decorrer' || !startMs(r)) {
    return <Screen back eyebrow="Foge!" title={r.titulo}><Empty title="Ainda não podes correr nesta partida" action={<Mini label="Ver sala" href={`/foge?id=${r.id}`} />} /></Screen>;
  }
  if (!go) return <Countdown label={`${r.titulo} · ${r.eu?.papel === 'fugitivo' ? 'tu foges' : 'tu persegues'}`} onGo={() => setGo(true)} onCancel={() => router.back()} />;
  return <Live key={r.id} r={r} />;
}

function useNow(ms = 1000) {
  const [n, setN] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setN(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return n;
}

function Live({ r }: { r: FG }) {
  const id = r.id;
  const tr = useTracker();
  const me = useSession((s) => s.userId);
  const now = useNow();
  const history = useRef<number[][]>(r.eu?.dados.rasto ?? []);
  const trRef = useRef(tr);
  trRef.current = tr;
  const fug = r.eu?.papel === 'fugitivo';
  const [energy, setEnergy] = useState<number>(r.eu?.dados.energia ?? r.dados.energia ?? 100);
  const [confirm, setConfirm] = useState<Power | null>(null);
  const [radarUntil, setRadarUntil] = useState(0);
  const [lastPower, setLastPower] = useState(0);
  const [near, setNear] = useState(0);
  useEffect(() => {
    preloadSounds();
    tr.start();
  }, []);
  // Envia a posição a cada 4 s (o rasto guarda os últimos 3 minutos).
  useEffect(() => {
    if (!me || tr.state !== 'running') return;
    const tick = () => {
      const t = trRef.current;
      if (!t.pos) return;
      const p = [t.pos.latitude, t.pos.longitude, Date.now()];
      const rasto = [...history.current, p].filter((x) => Date.now() - (x[2] ?? 0) < 180_000).slice(-60);
      history.current = rasto;
      patchMember(id, me, { dados: { pos: p, rasto, distanciaM: Math.round(t.distM), energia: energy } }).catch(() => {});
    };
    const t = setInterval(tick, 4000);
    return () => clearInterval(t);
  }, [id, me, energy, tr.state]);
  // +5 de energia a cada 2 minutos.
  useEffect(() => {
    const t = setInterval(() => setEnergy((e) => Math.min(100, e + 5)), 120_000);
    return () => clearInterval(t);
  }, []);
  const f = fugitiveOf(r);
  const fPos = fug ? tr.pos : llOf(f?.dados.pos);
  const releaseAt = startMs(r) + (r.dados.vantagemS ?? 60) * 1000;
  const waiting = !fug && now < releaseAt;
  const left = Math.max(0, Math.round((endMs(r) - now) / 1000));
  const chasers = chasersOf(r).map((m) => ({ m, p: m.eu ? tr.pos : llOf(m.dados.pos) }));
  const closest = fPos ? chasers.filter((c) => c.p).map((c) => ({ ...c, d: dist(c.p!, fPos) })).sort((a, b) => a.d - b.d)[0] : undefined;
  const myD = !fug && tr.pos && fPos ? dist(tr.pos, fPos) : null;
  const fugStale = f?.dados.pos ? now - (f.dados.pos[2] ?? 0) > 45_000 : false;
  // Candidato a captura: menos de 15 m durante 5 s.
  useEffect(() => {
    if (myD !== null && myD < 15 && !active(f, 'segura')) setNear((n) => n + 1);
    else setNear(0);
  }, [now]);
  useEffect(() => {
    if (closest && closest.d < (r.dados.proximidadeM ?? 100)) haptic('warn');
  }, [closest && closest.d < (r.dados.proximidadeM ?? 100)]);
  useEffect(() => {
    if (left === 0) router.replace(`/foge?id=${id}`);
  }, [left === 0]);
  const use = async (p: Power) => {
    if (!me) return;
    setConfirm(null);
    setEnergy((e) => e - p.custo);
    setLastPower(Date.now());
    if (p.k === 'radar') setRadarUntil(Date.now() + p.dur * 1000);
    await patchMember(id, me, { dados: { poder: { k: p.k, ate: new Date(Date.now() + p.dur * 1000).toISOString() }, energia: energy - p.custo } }).catch(() => {});
    await sendMessage(`sala:${id}`, { tipo: 'sistema', texto: `${first(r.eu ? r.membros.find((m) => m.eu)!.nome : '')} usou ${p.t}`, dados: { canal: fug ? 'registo' : 'perseguidores', em: Date.now() - startMs(r) } }).catch(() => {});
    haptic('heavy');
  };
  const cooldown = Math.max(0, 45 - Math.round((now - lastPower) / 1000));

  if (tr.state === 'idle') {
    return <Screen back eyebrow="Foge!" title="Localização">{tr.error ? <Problem error={tr.error} onRetry={() => tr.start()} /> : <Loading label="A ligar o GPS" variant="work"/>}</Screen>;
  }
  if (fugStale && !fug) return <Pausa r={r} />;
  if (confirm) return <ConfirmPower p={confirm} energy={energy} onYes={() => use(confirm)} onNo={() => setConfirm(null)} />;
  if (fug && active(r.membros.find((m) => m.eu), 'silencio')) return <Silencio r={r} until={+new Date(r.membros.find((m) => m.eu)!.dados.poder.ate)} />;
  if (fug && now < releaseAt) return <FogeGo s={Math.round((releaseAt - now) / 1000)} n={chasers.length} />;
  if (waiting) return <Screen dark eyebrow="Perseguidores" title="Esperem"><Txt style={{ fontFamily: 'Outfit_300Light', fontSize: 96, color: C.paper }}>{dur(Math.round((releaseAt - now) / 1000))}</Txt><P>O fugitivo partiu. Saem quando o tempo acabar.</P></Screen>;
  if (!fug && near >= 5) return <Quase r={r} d={myD ?? 0} tr={tr} onCapture={() => router.push(`/foge/captura?id=${id}`)} />;

  const zone = r.dados.centro ? toLL(r.dados.centro) : LUANDA;
  const delay = (r.dados.atrasoS ?? 20) * 1000;
  const trail = ((f?.dados.rasto ?? []) as number[][]).filter((p) => (active(r.eu as any, 'recuperar') ? true : now - (p[2] ?? 0) > delay)).filter((p) => !(f?.dados.poder && ['invisivel', 'silencio'].includes(f.dados.poder.k) && +new Date(f.dados.poder.ate) > now && (p[2] ?? 0) > +new Date(f.dados.poder.ate) - powerOf(f.dados.poder.k).dur * 1000));
  const trailLL = trail.map((p) => toLL(p));
  const fake = active(f, 'falsa') && trailLL.length ? [trailLL[trailLL.length - 1]!, { latitude: trailLL[trailLL.length - 1]!.latitude + 0.002, longitude: trailLL[trailLL.length - 1]!.longitude - 0.002 }] : null;
  const cue = (() => {
    if (trailLL.length < 3 || active(f, 'silencio') || !r.dados.pistas?.curvas) return null;
    const [a, b, c] = trailLL.slice(-3) as [LL, LL, LL];
    const d = ((bearing(b, c) - bearing(a, b) + 540) % 360) - 180;
    const ago = Math.round((now - (trail[trail.length - 1]![2] ?? now)) / 1000);
    return Math.abs(d) < 30 ? `Segue em frente · há ${ago} s` : `Virou à ${d > 0 ? 'direita' : 'esquerda'} · há ${ago} s`;
  })();
  const powers: Power[] = (fug ? r.dados.poderes?.fugitivo ?? [] : r.dados.poderes?.perseguidores ?? []).map(powerOf);
  const routes: { coords: LL[]; color: string }[] = [{ coords: ring(zone, r.dados.raioM ?? 1100), color: C.dkMuted }];
  if (!fug && trailLL.length) routes.push({ coords: trailLL, color: C.accent });
  if (!fug && fake) routes.push({ coords: fake, color: C.warnDk });
  if (!fug && now < radarUntil && fPos) routes.push({ coords: ring({ latitude: fPos.latitude + 0.0012, longitude: fPos.longitude - 0.0009 }, 250), color: C.accent });
  if (!fug && active(r.membros.find((m) => m.eu), 'coordenacao')) chasers.filter((c) => !c.m.eu && c.p).forEach((c) => routes.push({ coords: ring(c.p!, 12, 12), color: c.m.cor }));
  const showDist = fug ? r.dados.pistas?.audio !== false || active(r.membros.find((m) => m.eu), 'folego') : !active(f, 'desaparecer');
  return (
    <Screen dark bare scroll={false} flush>
      <View style={{ flex: 1, paddingHorizontal: 20, paddingTop: 8, gap: 10 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
            <LiveDot />
            <Lab>{fug ? 'Fugitivo' : 'Perseguidor'}</Lab>
          </View>
          <St t={tr.acc === null ? 'GPS a procurar' : `GPS ±${Math.round(tr.acc)} m`} tone={tr.acc !== null && tr.acc <= 25 ? 'g' : 'a'} />
        </View>
        {fug && closest && showDist ? <Note tone={closest.d < 100 ? 'r' : 'k'}>{`Perseguidor a ~${Math.round(closest.d / 10) * 10} m · vêm do ${side(tr.pos ?? zone, closest.p!)}`}</Note> : null}
        {!fug && cue ? <Note tone="k">{`“${cue}”`}</Note> : null}
        {!fug && myD !== null && showDist && myD < (r.dados.proximidadeM ?? 100) ? <Note tone="k">{`Estás perto · ${side(tr.pos!, fPos!)}`}</Note> : null}
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <Metric n={dur(left)} unit="Tempo restante" />
          <Metric n={`${energy} ⚡`} unit="Energia" />
          <Metric n={km(tr.distM)} unit="km" />
        </View>
        <RealMap dark height={240} follow={tr.pos} me={tr.pos} center={zone} routes={routes} />
        <View style={{ flexDirection: 'row', gap: 6 }}>
          {powers.map((p) => {
            const on = active(r.membros.find((m) => m.eu), p.k);
            const can = !on && energy >= p.custo && cooldown === 0;
            return (
              <View key={p.k} style={{ flex: 1 }}>
                <Mini label={on ? `${p.t} · activo` : `${p.t} · ${p.custo}⚡`} filled={can} onPress={can ? () => setConfirm(p) : undefined} />
              </View>
            );
          })}
        </View>
        {cooldown ? <Lab>{`Próximo poder em ${cooldown} s`}</Lab> : null}
        <View style={{ flex: 1 }} />
        <Two>
          <Btn2 label="Emergência" onPress={() => router.push('/grupo-alerta')} />
          {fug ? <Btn label="Fui apanhado · QR" href={`/foge/captura?id=${id}`} /> : <Btn label="Estou perto" disabled={myD === null || myD > 50} onPress={() => setNear(5)} />}
        </Two>
        <View style={{ height: 16 }} />
      </View>
    </Screen>
  );
}

/** FG10 · FOGE! */
function FogeGo({ s, n }: { s: number; n: number }) {
  const { fit } = useFit();
  useEffect(() => {
    haptic('heavy');
    sound('go');
  }, []);
  return (
    <View style={{ flex: 1, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center', gap: 12 }}>
      <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: fit(110), color: C.ink }}>FOGE!</Text>
      <Text style={[T.tab, { color: C.ink }]}>Eles saem em</Text>
      <Text style={{ fontFamily: 'Outfit_300Light', fontSize: fit(64), color: C.ink }}>{dur(s)}</Text>
      <Text style={[T.body, { color: C.ink }]}>{`${n} perseguidores à espera`}</Text>
    </View>
  );
}

/** FG12 · Confirmar poder. */
function ConfirmPower({ p, energy, onYes, onNo }: { p: Power; energy: number; onYes: () => void; onNo: () => void }) {
  return (
    <Screen dark eyebrow="Poder" title={p.t} footer={<Two><Btn2 label="Cancelar" onPress={onNo} /><Btn label={`Activar ${p.t.split(' ').pop()!.toLowerCase()}`} onPress={onYes} /></Two>}>
      <Summary rows={[['Custo', `${p.custo} ⚡ · ficas com ${energy - p.custo}`], ['Duração', `${p.dur} s`], ['Efeito', p.s], ['Segurança', 'O GPS continua ligado para a organização']]} />
    </Screen>
  );
}

/** FG13 · Silêncio activo. */
function Silencio({ r, until }: { r: FG; until: number }) {
  const now = useNow();
  const { fit } = useFit();
  const s = Math.max(0, Math.round((until - now) / 1000));
  return (
    <Screen dark eyebrow="Modo Silêncio" title="Perseguidores sem pistas" footer={<Btn2 label="Voltar ao mapa" onPress={() => router.replace(`/foge/ao-vivo?id=${r.id}`)} />}>
      <Text style={{ fontFamily: 'Outfit_300Light', fontSize: fit(110), color: C.accent }}>{dur(s)}</Text>
      <P>Muda de direcção agora. O rasto deles está congelado no último ponto antes do silêncio.</P>
    </Screen>
  );
}

/** FG16 · Quase! */
function Quase({ r, d, tr, onCapture }: { r: FG; d: number; tr: ReturnType<typeof useTracker>; onCapture: () => void }) {
  const f = fugitiveOf(r);
  const { fit } = useFit();
  useEffect(() => {
    haptic('heavy');
    sendMessage(`sala:${r.id}`, { tipo: 'alerta', texto: `Estão a ${Math.round(d)} m!`, dados: { para: f?.atletaId } }).catch(() => {});
  }, []);
  return (
    <Screen dark eyebrow="Candidato a captura" title="Quase!" footer={<Btn label="Apanhei!" onPress={onCapture} />}>
      <Text style={{ fontFamily: 'Outfit_300Light', fontSize: fit(120), color: C.accent }}>{String(Math.round(d))}</Text>
      <Lab>metros · 5 de 5 s</Lab>
      <P>{`${f ? first(f.nome) : 'O fugitivo'} ${f?.dados.ritmo ? `vai a ${pace(f.dados.ritmo)} /km` : 'está perto'}. Também recebe o aviso e o telemóvel vibra.`}</P>
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <Metric n={pace(tr.curPace ?? tr.avgPace)} unit="O teu ritmo" />
        <Metric n={km(Number(f?.dados.distanciaM) || 0, 1)} unit="Em fuga" />
      </View>
    </Screen>
  );
}

/** FG18 · Pausa técnica. */
function Pausa({ r }: { r: FG }) {
  const f = fugitiveOf(r);
  return (
    <Screen dark eyebrow="Todos" title="Pausa técnica">
      <P>{`O GPS ${f ? `de ${first(f.nome)}` : 'do fugitivo'} perdeu sinal. Não te mexas: a partida retoma quando a posição voltar. Ninguém ganha por falta de sinal.`}</P>
      <Loading />
      <Lab>A retomar…</Lab>
    </Screen>
  );
}

/* ═════════════ FG17 · Validar captura ═════════════ */
const capCode = (room: string, who: string, w = Math.floor(Date.now() / 15000)) => `FG:${room.slice(0, 8)}:${who.slice(0, 8)}:${w}`;
export function FogeCapturaScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useRoom(id, 3000, 'foge');
  const r = q.data;
  const me = useSession((s) => s.userId);
  const now = useNow();
  const [err, setErr] = useState<string | null>(null);
  const [scan, setScan] = useState(false);
  const done = !!r && !!captured(r);
  useEffect(() => {
    if (done) router.replace(`/foge?id=${id}`);
  }, [done]);
  if (!r) return <Screen back eyebrow="Foge!" title="…">{q.error ? <Problem error={q.error} onRetry={q.reload} /> : <Loading />}</Screen>;
  const f = fugitiveOf(r);
  const fug = r.eu?.papel === 'fugitivo';
  const mePos = llOf(r.membros.find((m) => m.eu)?.dados.pos);
  const fPos = llOf(f?.dados.pos);
  const d = mePos && fPos ? dist(mePos, fPos) : null;
  const take = async (code: string) => {
    if (!f || !me) return;
    const w = Math.floor(Date.now() / 15000);
    if (![w, w - 1].some((x) => capCode(r.id, f.atletaId, x) === code)) return setErr('QR inválido ou expirado. Pede o código actual.');
    if (d !== null && d > 30) return setErr(`O GPS diz que estão a ${Math.round(d)} m. A captura precisa de menos de 15 m.`);
    await patchMember(id, me, { dados: { capturou: new Date().toISOString(), capturaS: Math.round((Date.now() - startMs(r)) / 1000 - (r.dados.vantagemS ?? 60)), capturaM: d } });
    await sendMessage(`sala:${id}`, { tipo: 'sistema', texto: `Captura! ${f.nome} foi apanhado.`, dados: { canal: 'registo', em: Date.now() - startMs(r) } }).catch(() => {});
    if (r.gerir) await patchRoom(id, { estado: 'terminada' }).catch(() => {});
    haptic('success');
    sound('sucesso');
    router.replace(`/foge?id=${id}`);
  };
  if (scan) return <Screen dark back={() => setScan(false)} eyebrow="Captura" title="Ler QR"><QrScanner hint="Lê o QR do fugitivo" onCode={take} accept={(x) => (x.startsWith('FG:') ? x : null)} />{Platform.OS === 'web' && f ? <Mini label="Sem câmara: confirmar" onPress={() => take(capCode(r.id, f.atletaId))} /> : null}{err ? <Problem error={err} /> : null}</Screen>;
  return (
    <Screen back eyebrow="Captura em validação" title="Validar" footer={fug ? <Btn2 label="Contestar" href={`/sala-chat?id=${id}`} /> : <Two><Btn2 label="Contestar" href={`/sala-chat?id=${id}`} /><Btn label="Ler QR" onPress={() => setScan(true)} /></Two>}>
      {fug && me ? (
        <View style={{ alignItems: 'center', gap: 8 }}>
          <QR text={capCode(r.id, me, Math.floor(now / 15000))} size={220} />
          <P>Mostra este QR a quem te apanhou. Muda a cada 15 s.</P>
        </View>
      ) : (
        <P>{`${f ? first(f.nome) : 'O fugitivo'} mostra o QR. Tu lês com a câmara para confirmar a captura.`}</P>
      )}
      <Row first title="Menos de 15 m durante 5 s" sub={d !== null ? `${Math.round(d)} m` : 'A calcular'} right={<St t={d !== null && d < 15 ? 'OK' : 'Falta'} tone={d !== null && d < 15 ? 'g' : 'a'} />} />
      <Row title="QR válido e não usado" sub="Muda a cada 15 s" right={<St t="Falta" tone="a" />} />
      <Row title="Servidor confirma" sub="Depois de ler o QR" right={<St t="Falta" tone="a" />} />
      {err ? <Problem error={err} /> : null}
    </Screen>
  );
}

/* ═════════════ FG19 · Resultado ═════════════ */
function Resultado({ r }: { r: FG }) {
  const cap = captured(r);
  const f = fugitiveOf(r);
  const v = r.dados.valorKz ?? 0;
  const pot = r.membros.filter((m) => m.papel !== 'organizador' && paid(m)).length * v * 0.9;
  const ch = chasersOf(r);
  const msgs = useMessages(`sala:${r.id}`, 0);
  const log = (msgs.data ?? []).filter((m: any) => m.tipo === 'sistema' && typeof m.dados?.em === 'number');
  const fugaS = cap ? cap.dados.capturaS ?? 0 : (r.dados.duracaoMin ?? 15) * 60;
  useEffect(() => {
    if (r.gerir && r.estado !== 'terminada') patchRoom(r.id, { estado: 'terminada', dados: { resultado: { capturado: !!cap, fugaS, fugitivo: f?.nome ?? null, fugitivoId: f?.atletaId ?? null, por: cap?.nome ?? null, porId: cap?.atletaId ?? null } } }).catch(() => {});
    haptic('success');
  }, []);
  return (
    <Screen back eyebrow={r.titulo} title={cap ? 'CAPTURADO!' : 'ESCAPOU!'} footer={<Two><Btn2 label="Rankings" href="/foge/rankings" /><Btn label="Partilhar" href={`/foge/partilhar?id=${r.id}`} /></Two>}>
      <Card tone={cap ? 'ink' : 'orange'}>
        <Lab color={cap ? C.accent : C.ink}>{cap ? `${first(cap.nome)} aos ${dur(fugaS)} · perseguidores vencem` : `${f ? first(f.nome) : 'O fugitivo'} aguentou ${dur(fugaS)}`}</Lab>
        <Txt style={{ fontFamily: 'Outfit_300Light', fontSize: 44, color: cap ? C.paper : C.ink }}>{dur(fugaS)}</Txt>
      </Card>
      <Lab>Linha do tempo</Lab>
      <Row first title="Fugitivo parte" sub="00:00" />
      <Row title="Perseguidores recebem pistas" sub={dur(r.dados.vantagemS ?? 60)} />
      {log.map((m: any) => <Row key={m.id} title={m.texto} sub={dur(Math.max(0, Math.round(m.dados.em / 1000)))} />)}
      {v ? <Summary rows={[['Bolsa', `${kz(pot)}${cap ? ` · ${kz(pot / Math.max(1, ch.length))} a cada perseguidor` : ` · para ${f ? first(f.nome) : 'o fugitivo'}`}`]]} /> : null}
      <Note>A bolsa é paga por quem organiza. O MUNTU RUN só regista o resultado.</Note>
    </Screen>
  );
}

/* ═════════════ FG20 · Rankings Foge! ═════════════ */
export function FogeRankingsScreen() {
  const list = useRooms('foge');
  const [t, setT] = useState(0);
  const done = (list.data ?? []).filter((r) => r.dados.resultado);
  const agg = new Map<string, { nome: string; n: number; tot: number; best: number; pts: number }>();
  for (const r of done) {
    const x = r.dados.resultado;
    const key = t === 0 ? x.fugitivoId : x.capturado ? x.porId : null;
    if (!key) continue;
    const a = agg.get(key) ?? { nome: t === 0 ? x.fugitivo : x.por, n: 0, tot: 0, best: 0, pts: 0 };
    a.n += t === 0 ? (x.capturado ? 0 : 1) : 1;
    a.tot += x.fugaS;
    a.best = Math.max(a.best, x.fugaS);
    a.pts += t === 0 ? Math.round(x.fugaS / 6) + (x.capturado ? 0 : 200) : 300 - Math.min(250, Math.round(x.fugaS / 6));
    agg.set(key, a);
  }
  const rows = [...agg.entries()].sort((a, b) => b[1].pts - a[1].pts);
  return (
    <Screen back eyebrow="Partidas que vês · Luanda" title="Rankings">
      <SegSimple options={['Fugitivos', 'Perseguidores']} value={t} onChange={setT} />
      {rows.map(([k, a], i) => <Row key={k} first={i === 0} left={<IconBox name={i === 0 ? 'trophy' : 'run'} tone={i === 0 ? 'orange' : 'sand'} />} title={`${i + 1}. ${a.nome}`} sub={t === 0 ? `${a.n} fugas · melhor ${dur(a.best)}` : `${a.n} capturas · média ${dur(Math.round(a.tot / a.n))}`} right={<Txt style={T.value}>{String(a.pts)}</Txt>} />)}
      {list.data && !rows.length ? <Empty title="Ainda sem partidas terminadas" sub="Joga uma partida para entrar no ranking." action={<Mini label="Criar partida" href="/foge?criar=1" />} /> : null}
      {!list.data ? <Loading /> : null}
      <Lab>Títulos</Lab>
      <Row first left={<IconBox name="trophy" />} title="Fantasma" sub="5 fugas sem ser apanhado" />
      <Row left={<IconBox name="trophy" />} title="Rainha ou rei da fuga" sub="Melhor tempo do mês" />
      <Row left={<IconBox name="trophy" />} title="Mestre do radar" sub="3 capturas depois de usar o radar" />
    </Screen>
  );
}

export function FogePartilharScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const r = useRoom(id, 0, 'foge').data;
  const x = r?.dados.resultado;
  return <ShareScreen kicker="Foge!" title={x ? (x.capturado ? `${x.por} apanhou ${x.fugitivo}` : `${x.fugitivo} escapou`) : r?.titulo ?? '…'} sub={x ? `${dur(x.fugaS)} em fuga` : 'Foge ou apanha no MUNTU RUN'} allowPublish={!!x&&!!(r?.eu||r?.gerir)} stats={x?[{label:'Tempo de fuga',value:dur(x.fugaS)}]:undefined} />;
}
