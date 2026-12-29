import {integerKz,moneyError,clockParts,clockError} from '../lib/ux-rules';
import { CompetitionRoomMap } from './competition-room-map';
import React, { useEffect, useState } from 'react';
import { Platform, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { C, T } from '../theme';
import { GamePeoplePicker as PeoplePicker } from './game-invite-picker';
import { haptic } from '../motion';
import { sound } from '../sound';
import { Icon } from '../brand';
import { ActivityControls, LiveDot, Metric } from '../activity';
import { RealMap } from '../realmap';
import { GameCreationMap } from './game-creation-map';
import { QrScanner } from '../qr';
import { Btn, Btn2, Card, Chips, Empty, Input, Lab, Loading, Mini, Note, P, Press, Problem, Row, Screen, St, Stats, Toggle, Two, Txt, Up } from '../ui';
import { Choices, IconBox, kz, Person, Pot, Progress, QR, SegSimple, ShareScreen, ShareTiles, StepsBar, Summary } from '../kit';
import { useFit } from '../responsive';
import { useHere } from './tabs';
import { saveLive, useLiveRoom } from './corrida';
import { useSession } from '../lib/api';
import { useAction, useApi } from '../lib/query';
import { createRoom, inviteRoom, isRunParticipant, joinRoom, leaveRoom, patchMember, patchRoom, sendMessage, useMessages, useRoom, useRooms, type Room, type RoomMember } from '../lib/rooms';
import { dayMonth, dur, first, hhmm, km, pace, weekday } from '../lib/fmt';
import { LUANDA } from '../lib/geo';

/*
 * Despique ao vivo · revezamento. Uma sala do tipo "despique-vivo":
 *  dados: equipas (nomes), porEquipa, etapas, kmEtapa, valorKz, quemPaga, regras, ordem[equipa] = ids, inicioEm, passagens.
 *  membros: equipa, papel (capitao, organizador, reserva), dados (checkin, etapaFeita, tempos por etapa).
 */
type DV = Room;
/** Nomes das equipas: o assistente guarda {nome, ids}; salas antigas guardam só o nome. */
const teamsOf = (r: DV): string[] => ((r.dados.equipas ?? []) as (string | { nome: string })[]).map((x) => (typeof x === 'string' ? x : x.nome));
const teamMembers = (r: DV, t: string) => r.membros.filter((m) => m.equipa === t && !['recusado', 'saiu'].includes(m.estado));
const orderOf = (r: DV, t: string): string[] => {
  const o: string[] = r.dados.ordem?.[t] ?? [];
  const ids = teamMembers(r, t).filter((m) => m.papel !== 'reserva').map((m) => m.atletaId);
  return [...o.filter((x) => ids.includes(x)), ...ids.filter((x) => !o.includes(x))];
};
const paid = (m: RoomMember) => m.estado === 'pago' || m.estado === 'pronto';
/** Etapa em curso da equipa (0 = ainda não partiu; etapas+1 = terminou). */
function stageOf(r: DV, t: string) {
  const order = orderOf(r, t);
  if (r.estado !== 'a_decorrer' && r.estado !== 'terminada') return 0;
  let s = 1;
  for (const id of order) {
    const m = r.membros.find((x) => x.atletaId === id);
    if (m?.dados.etapaFeita) s += 1;
    else break;
  }
  return s;
}
const teamTime = (r: DV, t: string) => orderOf(r, t).reduce((s, id) => s + (Number(r.membros.find((x) => x.atletaId === id)?.dados.tempoEtapaS) || 0), 0);

/* ═════════════ Lista e DV1 a DV4 · criar ═════════════ */
export function DespiqueVivoScreen() {
  const p = useLocalSearchParams<{ id?: string; criar?: string }>();
  if (p.criar) return <Criar />;
  if (p.id) return <Sala id={p.id} />;
  return <Lista />;
}

function Lista() {
  const list = useRooms('despique-vivo');
  return (
    <CompetitionRoomMap back eyebrow="Revezamento ao vivo · equipas" title="Despique ao vivo" footer={<Btn label="Criar jogo" href="/despique-vivo?criar=1" />}>
      {list.error ? <Problem error={list.error} onRetry={list.reload} /> : null}
      {(list.data ?? []).map((r, i) => (
        <Up key={r.id} delay={Math.min(i * 40, 200)}>
          <Card tone={r.estado === 'a_decorrer' ? 'orange' : r.euEstado === 'convidado' ? 'ink' : 'sand'} href={`/despique-vivo?id=${r.id}`}>
            <Lab color={r.estado === 'a_decorrer' ? C.ink : r.euEstado === 'convidado' ? C.accent : undefined}>{r.estado === 'a_decorrer' ? 'Ao vivo' : r.euEstado === 'convidado' ? 'Convite para a tua equipa' : r.estado === 'terminada' ? 'Terminado' : r.comeca ? `${weekday(r.comeca)} ${dayMonth(r.comeca)} · ${hhmm(r.comeca)}` : 'Inscrições abertas'}</Lab>
            <Txt style={{ fontFamily: 'Outfit_500Medium', fontSize: 18 }}>{r.titulo}</Txt>
            <P>{`${((r.dados.equipas ?? []) as (string | { nome: string })[]).map((x) => (typeof x === 'string' ? x : x.nome)).join(' vs ')} · ${r.dados.etapas ?? 4} etapas de ${r.dados.kmEtapa ?? 1} km · ${r.participantes} inscritos`}</P>
          </Card>
        </Up>
      ))}
      {list.data && !list.data.length ? <Empty title="Sem jogos" sub="Cria um revezamento: equipas de 2 a 6, cada corredor faz uma etapa e passa a tocha com QR." /> : null}
      {!list.data && !list.error ? <Loading /> : null}
    </CompetitionRoomMap>
  );
}

const STEPS = ['Jogo', 'Percurso', 'Regras', 'Equipas'];
function Criar() {
  const [step, setStep] = useState(0);
  const [nome, setNome] = useState('');
  const [nEq, setNEq] = useState(2);
  const [por, setPor] = useState(4);
  const [valor,setValor]=useState('0');
  const [dia, setDia] = useState(2);
  const [hora, setHora] = useState('16:00');
  const [quemPaga, setQuemPaga] = useState(0);
  const [kmEtapa, setKmEtapa] = useState(1);
  const [primeiro, setPrimeiro] = useState(0);
  const [qr, setQr] = useState(true);
  const [simult, setSimult] = useState(true);
  const [reservas, setReservas] = useState(1);
  const [espera, setEspera] = useState(5);
  const [nomes, setNomes] = useState(['Falcões', 'Tigres', 'Leões', 'Águias']);
  const [quem, setQuem] = useState<string[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const here = useHere();
  const days = Array.from({ length: 14 }, (_, i) => new Date(Date.now() + i * 86_400_000));
  const v = (integerKz(valor)??NaN);
  const total = nEq * por;
  const start = () => {
    const d = new Date(days[dia]!);
    const [h,m]=clockParts(hora)??[0,0];
    d.setHours(h ?? 16, m ?? 0, 0, 0);
    return d;
  };
  const create = async () => {
    if(!clockParts(hora)||!Number.isFinite(v)||v<0){setErr('Confirma a hora e o valor da inscrição.');return;}
    setErr(null);if(start().getTime()<=Date.now()){setErr('Escolhe uma hora futura.');return;}
    try {
      const r = await createRoom({ tipo: 'despique-vivo', titulo: nome.trim(), comeca: start().toISOString(), convidados: quem, visibilidade: 'convite', dados: { equipas: nomes.slice(0, nEq).map((x) => x.trim() || 'Equipa'), porEquipa: por, etapas: por, kmEtapa, valorKz: v, quemPaga: quemPaga ? 'capitao' : 'cada', partida: here ? [here.latitude, here.longitude] : null, regras: { primeiro: ['capitao', 'organizador', 'sorteio'][primeiro], qr, simultanea: simult, reservas, esperaMin: espera, penalizacaoS: 30 }, ordem: {}, fase: 'inscricoes' } });
      haptic('success');
      router.replace(`/despique-vivo?id=${r.id}`);
    } catch (e) {
      setErr((e as Error).message);
    }
  };
  const next = [<Btn key={0} label="Desenhar percurso" disabled={nome.trim().length<3||!clockParts(hora)||!Number.isFinite(v)||v<0} onPress={()=>setStep(1)} />, <Btn key={1} label="Regras" onPress={() => setStep(2)} />, <Btn key={2} label="Equipas e convites" onPress={() => setStep(3)} />, <Btn key={3} label="Publicar jogo" onPress={create} />][step];
  return (
    <GameCreationMap map={{center:here??LUANDA,me:here,start:here}} back={step ? () => setStep(step - 1) : true} eyebrow="Despique ao vivo · revezamento" title={['Novo jogo', 'Percurso', 'Regras', 'Equipas'][step]} footer={next}>
      <StepsBar steps={STEPS} at={step} />
      {step === 0 ? (
        <>
          <Input label="Nome do jogo" value={nome} onChangeText={setNome} placeholder="Despique de Sábado" maxLength={60} />
          <Two>
            <View style={{ gap: 6 }}>
              <Lab>Equipas</Lab>
              <Chips options={['2', '3', '4']} value={[nEq - 2]} onChange={(x) => setNEq((x[0] ?? 0) + 2)} />
            </View>
            <View style={{ gap: 6 }}>
              <Lab>Por equipa</Lab>
              <Chips options={['2', '3', '4', '5', '6']} value={[por - 2]} onChange={(x) => setPor((x[0] ?? 0) + 2)} />
            </View>
          </Two>
          <Input label="Valor individual (Kz)" validate={v=>moneyError(v)} value={valor} onChangeText={setValor} keyboardType="number-pad" />
          <Lab>Dia</Lab>
          <Chips options={days.slice(0, 8).map((d, i) => (i === 0 ? 'Hoje' : `${weekday(d).slice(0, 3)} ${d.getDate()}`))} value={[dia]} onChange={(x) => setDia(x[0] ?? 0)} />
          <Input label="Hora" validate={clockError} value={hora} onChangeText={setHora} maxLength={5} />
          <Card>
            <Lab>Calculado</Lab>
            <Summary rows={[['Total de participantes', String(total)], ['Por equipa', kz(v * por)], ['Total em inscrições', kz(v * total)], ['Bolsa (−10%)', kz(v * total * 0.9)]]} />
          </Card>
          <Lab>Quem paga</Lab>
          <SegSimple options={['Cada participante', 'O capitão paga tudo']} value={quemPaga} onChange={setQuemPaga} />
        </>
      ) : step === 1 ? (
        <>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Lab style={{ flex: 1 }}>Cada etapa</Lab>
            <Mini label="−" onPress={() => setKmEtapa(Math.max(0.5, kmEtapa - 0.5))} />
            <Txt style={{ fontFamily: 'Outfit_300Light', fontSize: 26, minWidth: 80, textAlign: 'center' }}>{`${String(kmEtapa).replace('.', ',')} km`}</Txt>
            <Mini label="+" filled onPress={() => setKmEtapa(Math.min(10, kmEtapa + 0.5))} />
          </View>
          {Array.from({ length: por }, (_, i) => (
            <Row key={i} first={i === 0} left={<IconBox name={i === por - 1 ? 'flag' : 'relay'} tone={i === 0 ? 'orange' : 'sand'} />} title={`Etapa ${i + 1} · ${String(kmEtapa).replace('.', ',')} km`} sub={i === por - 1 ? `Corredor ${i + 1} · meta` : `Corredor ${i + 1} · passa em T${i + 1}`} />
          ))}
          <Note>A partida é a tua posição agora. Cada corredor grava a sua etapa com o GPS; a passagem só conta com o QR do próximo corredor.</Note>
        </>
      ) : step === 2 ? (
        <>
          <Lab>Quem escolhe o primeiro corredor</Lab>
          <SegSimple options={['Capitão', 'Organizador', 'Sorteio']} value={primeiro} onChange={setPrimeiro} />
          <Toggle title="Passagem exige QR" sub="QR do próximo corredor, muda a cada 15 s" value={qr} onChange={setQr} />
          <Toggle title="Partida simultânea" sub="Todas as equipas ao mesmo tempo" value={simult} onChange={setSimult} />
          <Two>
            <View style={{ gap: 6 }}>
              <Lab>Reservas por equipa</Lab>
              <Chips options={['0', '1', '2']} value={[reservas]} onChange={(x) => setReservas(x[0] ?? 0)} />
            </View>
            <View style={{ gap: 6 }}>
              <Lab>Espera por ausente</Lab>
              <Chips options={['2 min', '5 min', '10 min']} value={[[2, 5, 10].indexOf(espera)]} onChange={(x) => setEspera([2, 5, 10][x[0] ?? 1]!)} />
            </View>
          </Two>
          <Note>O tempo de passagem conta para o tempo da equipa. Desvio do percurso: +30 s.</Note>
        </>
      ) : (
        <>
          {Array.from({ length: nEq }, (_, i) => (
            <Input key={i} label={`Equipa ${i + 1}`} value={nomes[i]} onChangeText={(t) => setNomes(nomes.map((x, j) => (j === i ? t : x)))} maxLength={20} />
          ))}
          <Lab>Convidar</Lab>
          <PeoplePicker value={quem} onChange={setQuem} />
          <P>Cada convidado escolhe a equipa ao aceitar. Podes convidar mais depois.</P>
        </>
      )}
      {err ? <Problem error={err} /> : null}
    </GameCreationMap>
  );
}

/* ═════════════ Sala: DV5 convite, DV7 equipa, DV9 espera, DV11 pronto, DV15 ao vivo, DV17 resultado ═════════════ */
function Sala({ id }: { id: string }) {
  const q = useRoom(id, 5000, 'despique-vivo');
  const r = q.data;
  if (!r) return <Screen back eyebrow="Despique ao vivo" title="…">{q.error ? <Problem error={q.error} onRetry={q.reload} /> : <Loading />}</Screen>;
  if (r.estado === 'terminada') return <Resultado r={r} />;
  if (r.eu?.estado === 'convidado' || (!r.eu && !r.gerir)) return <Convite r={r} reload={q.reload} />;
  if (r.estado === 'a_decorrer') return <Equipa r={r} />;
  return <Espera r={r} reload={q.reload} />;
}

/** DV5 · Convite recebido. */
function Convite({ r, reload }: { r: DV; reload: () => void }) {
  const teams = teamsOf(r);
  const [t, setT] = useState(Math.max(0, teams.findIndex((x) => teamMembers(r, x).length < (r.dados.porEquipa ?? 4))));
  const [err, setErr] = useState<string | null>(null);
  const v = r.dados.valorKz ?? 0;
  const accept = async () => {
    try {
      await joinRoom(r.id, { equipa: teams[t] });
      haptic('success');
      if (v && r.dados.quemPaga !== 'capitao') router.push(`/pagar?id=${r.id}`);
      reload();
    } catch (e) {
      setErr((e as Error).message);
    }
  };
  return (
    <CompetitionRoomMap room={r} back eyebrow={`Convite · ${r.titulo}`} title="Escolhe a equipa" footer={<Two><Btn2 label="Rejeitar" onPress={async () => (await leaveRoom(r.id, true).catch(() => {}), router.back())} /><Btn label={v ? 'Aceitar e pagar' : 'Aceitar'} onPress={accept} /></Two>}>
      <Summary rows={[['Inscrição', v ? kz(v) : 'Grátis'], ['Percurso', `${km((r.dados.kmEtapa ?? 1) * 1000 * (r.dados.etapas ?? 4), 1)} km · revezamento · ${r.dados.etapas ?? 4} etapas`], ['Data e hora', r.comeca ? `${dayMonth(r.comeca)} · ${hhmm(r.comeca)}` : '–']]} />
      <Choices options={teams.map((x) => ({ t: x, s: `${teamMembers(r, x).length} de ${r.dados.porEquipa ?? 4} lugares` }))} value={t} onChange={setT} />
      {err ? <Problem error={err} /> : null}
    </CompetitionRoomMap>
  );
}

/** DV9 · Sala de espera (com DV7 equipa, DV8 financeiro, DV10 ordem e DV11 verificação). */
function Espera({ r, reload }: { r: DV; reload: () => void }) {
  const me = useSession((s) => s.userId);
  const teams = teamsOf(r);
  const mine = r.eu?.equipa ?? null;
  const v = r.dados.valorKz ?? 0;
  const all = r.membros.filter((m) => m.equipa);
  const checked = all.filter((m) => m.dados.checkin).length;
  const captain = mine ? teamMembers(r, mine).find((m) => m.papel === 'capitao') : null;
  const iAmCaptain = r.eu?.papel === 'capitao' || (!captain && mine && teamMembers(r, mine)[0]?.eu);
  const [view, setView] = useState(0);
  const msgs = useMessages(`sala:${r.id}`, 6000);
  const last = (msgs.data ?? []).slice(-1)[0];
  const startsIn = r.comeca ? Math.max(0, Math.round((+new Date(r.comeca) - Date.now()) / 1000)) : null;
  const ok = (cond: boolean) => <St t={cond ? 'OK' : 'Falta'} tone={cond ? 'g' : 'a'} />;
  const checkin = async () => {
    if (!me) return;
    await patchMember(r.id, me, { dados: { checkin: new Date().toISOString() } }).catch(() => {});
    haptic('success');
    reload();
  };
  const startGame = async () => {
    await patchRoom(r.id, { estado: 'a_decorrer', dados: { fase: 'andamento', inicioEm: new Date().toISOString() } });
    for (const t of teams) {
      const first0 = orderOf(r, t)[0];
      if (first0) await sendMessage(`sala:${r.id}`, { tipo: 'sistema', texto: `Partida dos ${t}` }).catch(() => {});
    }
    haptic('heavy');
    sound('go');
    reload();
  };
  return (
    <CompetitionRoomMap room={r}
      back
      eyebrow={`${r.titulo}${mine ? ` · ${mine}` : ''}`}
      title={teams.join(' vs ')}
      footer={
        r.gerir ? (
          <Two>
            <Btn2 label="Convidar" href={`/sala-convidar?id=${r.id}`} />
            <Btn label="Iniciar · partida" disabled={!all.length} onPress={startGame} />
          </Two>
        ) : !r.eu?.dados.checkin ? (
          <Btn label="Fazer check-in" onPress={checkin} />
        ) : v && !paid(r.membros.find((m) => m.eu)!) && r.dados.quemPaga !== 'capitao' ? (
          <Btn label={`Pagar ${kz(v)}`} href={`/pagar?id=${r.id}`} />
        ) : (
          <Btn2 label="Chat da sala" href={`/sala-chat?id=${r.id}`} />
        )
      }
    >
      {startsIn !== null ? (
        <Card tone="ink">
          <Lab color={C.dkMuted}>Começa em</Lab>
          <Txt style={{ fontFamily: 'Outfit_300Light', fontSize: 40 }}>{startsIn > 86400 ? `${Math.floor(startsIn / 86400)} dias` : dur(startsIn)}</Txt>
        </Card>
      ) : null}
      <SegSimple options={['Equipas', 'A minha equipa', r.gerir ? 'Financeiro' : 'Verificação']} value={view} onChange={setView} />
      {view === 0 ? (
        teams.map((t) => (
          <Card key={t}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Txt style={T.bodyStrong}>{t}</Txt>
              <Lab>{`${teamMembers(r, t).length} de ${r.dados.porEquipa ?? 4}`}</Lab>
            </View>
            <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
              {orderOf(r, t).map((id2) => {
                const m = r.membros.find((x) => x.atletaId === id2)!;
                return (
                  <View key={id2} style={{ width: 34, height: 34, backgroundColor: m.eu ? C.accent : m.cor, alignItems: 'center', justifyContent: 'center', opacity: m.dados.checkin ? 1 : 0.55 }}>
                    <Text style={[T.mini, { color: m.eu ? C.ink : C.paper }]}>{first(m.nome).slice(0, 2).toUpperCase()}</Text>
                  </View>
                );
              })}
              {Array.from({ length: Math.max(0, (r.dados.porEquipa ?? 4) - teamMembers(r, t).length) }, (_, i) => (
                <View key={`v${i}`} style={{ width: 34, height: 34, borderWidth: 1, borderStyle: 'dashed', borderColor: C.lineStrong }} />
              ))}
            </View>
            {!r.eu?.equipa && !r.gerir ? null : !mine && r.gerir ? <Mini label="Entrar nesta equipa" onPress={async () => (await joinRoom(r.id, { equipa: t }).catch(() => {}), reload())} /> : null}
          </Card>
        ))
      ) : view === 1 ? (
        mine ? (
          <>
            {v ? <Pot value={teamMembers(r, mine).filter(paid).length * v * 0.9 * teams.length} of={(r.dados.porEquipa ?? 4) * v * 0.9 * teams.length} paid={all.filter(paid).length} total={all.length} /> : null}
            {orderOf(r, mine).map((id2, i) => {
              const m = r.membros.find((x) => x.atletaId === id2)!;
              return <Person key={id2} first={i === 0} name={`${i + 1}. ${m.eu ? 'Tu' : m.nome}${m.papel === 'capitao' ? ' · capitão' : ''}`} me={m.eu} color={m.cor} photo={m.foto} sub={`Etapa ${i + 1}${i ? ` · recebe em T${i}` : ' · parte'}${m.dados.checkin ? ' · check-in feito' : ''}`} status={v ? (paid(m) ? 'Pago' : 'Por pagar') : m.dados.checkin ? 'Pronto' : 'Falta'} tone={v ? (paid(m) ? 'g' : 'a') : m.dados.checkin ? 'g' : 'a'} right={v && !paid(m) && !m.eu ? <Mini label="Pagar por" href={`/pagar?id=${r.id}&por=${m.atletaId}`} /> : null} />;
            })}
            {iAmCaptain || r.gerir ? <Btn2 label="Ordem dos corredores" href={`/despique-vivo/ordem?id=${r.id}&equipa=${encodeURIComponent(mine)}`} /> : null}
          </>
        ) : (
          <P>Ainda não estás numa equipa.</P>
        )
      ) : r.gerir ? (
        <Financeiro r={r} reload={reload} />
      ) : (
        <View>
          <Row first title="Check-in" sub={`${checked} de ${all.length}`} right={ok(checked === all.length && !!all.length)} />
          <Row title="Ordem dos corredores" sub={teams.join(' e ')} right={ok(teams.every((t) => orderOf(r, t).length > 0))} />
          <Row title="A tua localização" sub="Precisa do GPS para a tua etapa" right={ok(true)} />
        </View>
      )}
      {last ? (
        <Card href={`/sala-chat?id=${r.id}`}>
          <Txt style={T.bodyStrong} numberOfLines={1}>{`${last.eu ? 'Tu' : first(last.nome)}: "${last.texto}"`}</Txt>
          <Lab>{`Chat · ${r.membros.length} na sala`}</Lab>
        </Card>
      ) : (
        <Row left={<IconBox name="message" />} title="Chat da sala" sub="Combinem a partida e as passagens" href={`/sala-chat?id=${r.id}`} />
      )}
      {r.gerir ? <Row left={<IconBox name="list" />} title="Estados do jogo" sub="Cancelar, suspender, adiar" href={`/despique-vivo/estados?id=${r.id}`} /> : null}
    </CompetitionRoomMap>
  );
}

/** DV8 · Financeiro (quem organiza confirma pagamentos). */
function Financeiro({ r, reload }: { r: DV; reload: () => void }) {
  const v = r.dados.valorKz ?? 0;
  const all = r.membros.filter((m) => m.equipa);
  const got = all.filter(paid).length * v;
  const pend = all.filter((m) => !paid(m));
  return (
    <>
      <Stats items={[[kz(got), 'Recebido'], [kz(pend.length * v), 'Pendente'], [kz(-got * 0.1), 'Taxa 10%']]} />
      <Card tone="ink">
        <Lab color={C.accent}>Bolsa para a equipa vencedora</Lab>
        <Txt style={{ fontFamily: 'Outfit_300Light', fontSize: 32 }}>{kz(got * 0.9)}</Txt>
      </Card>
      <Lab>Inscrições pendentes</Lab>
      {pend.map((m, i) => <Person key={m.atletaId} first={i === 0} name={`${m.nome} · ${m.equipa}`} color={m.cor} sub={m.dados.declarou ? `Diz que pagou (${m.dados.metodo ?? ''})` : 'Ainda não pagou'} right={<Mini label="Confirmar" filled onPress={async () => (await patchMember(r.id, m.atletaId, { estado: 'pago' }).catch(() => {}), reload())} />} />)}
      {!pend.length ? <P>Tudo pago.</P> : null}
      <Note>Reembolso total se cancelares até 24 h antes. O MUNTU RUN não recebe dinheiro: cada participante paga a quem organiza.</Note>
    </>
  );
}

/** DV10 · Ordem dos corredores. */
export function DespiqueOrdemScreen() {
  const { id, equipa: requestedTeam } = useLocalSearchParams<{ id: string; equipa?: string }>();
  const q = useRoom(id, 0, 'despique-vivo');
  const r = q.data;
  const equipa=requestedTeam??r?.eu?.equipa??(r?teamsOf(r)[0]:undefined)??'';
  const [order, setOrder] = useState<string[] | null>(null);
  const cur = order ?? (r ? orderOf(r, equipa) : []);
  const move = (i: number, d: number) => {
    const n = [...cur];
    const j = i + d;
    if (j < 0 || j >= n.length) return;
    [n[i], n[j]] = [n[j]!, n[i]!];
    setOrder(n);
    haptic('select');
  };
  const save = useAction(async () => {
    if (!r || !equipa || !cur.length) return;
    // A ordem fica nos dados de cada corredor (o capitão não muda a sala).
    await Promise.all(cur.map((a, i) => patchMember(r.id, a, { dados: { etapa: i + 1 } })));
    if (r.gerir) await patchRoom(r.id, { dados: { ordem: { ...(r.dados.ordem ?? {}), [equipa]: cur } } });
    haptic('success');
    router.back();
  });
  return (
    <CompetitionRoomMap room={r} back eyebrow={equipa ? `${equipa} · ordena com as setas` : "Equipa"} title="Ordem" footer={<Btn label={save.busy ? "A guardar…" : "Confirmar ordem"} disabled={!r || !cur.length || save.busy} onPress={save.run} />}>
      {q.error ? <Problem error={q.error} onRetry={q.reload} /> : !r ? <Loading /> : null}
      {save.error ? <Problem error={save.error} /> : null}
      {cur.map((a, i) => {
        const m = r?.membros.find((x) => x.atletaId === a); if(!m)return null;
        return <Person key={a} first={i === 0} name={`${i + 1}. ${m.eu ? 'Tu' : m.nome}`} color={m.cor} me={m.eu} sub={i ? `Etapa ${i + 1} · recebe em T${i}` : 'Etapa 1 · parte'} right={<View style={{ flexDirection: 'row', gap: 4 }}><Mini label="↑" onPress={() => move(i, -1)} /><Mini label="↓" onPress={() => move(i, 1)} /></View>} />;
      })}
      <Note>{`Mudar a ordem só até 1 h antes da partida. A reserva entra se alguém faltar ${r?.dados.regras?.esperaMin ?? 5} min.`}</Note>
    </CompetitionRoomMap>
  );
}

/** DV15 · Estado da equipa durante o jogo (com o atalho para correr ou receber a tocha). */
function Equipa({ r }: { r: DV }) {
  const mine = r.eu?.equipa ?? teamsOf(r)[0]!;
  const order = orderOf(r, mine);
  const st = stageOf(r, mine);
  const myStage = order.indexOf(r.membros.find((m) => m.eu)?.atletaId ?? '') + 1;
  const activeId = order[st - 1];
  const active = r.membros.find((m) => m.atletaId === activeId);
  return (
    <CompetitionRoomMap room={r} back eyebrow={`${mine} · etapa ${Math.min(st, order.length)} de ${order.length}`} title="A equipa" footer={myStage && myStage === st ? <Btn label="Correr a minha etapa" href={`/despique-vivo/corredor?id=${r.id}`} /> : myStage === st + 1 ? <Btn label="Receber a tocha" href={`/despique-vivo/proximo?id=${r.id}`} /> : <Btn2 label="Ver como espectador" href={`/despique-vivo/espectador?id=${r.id}`} />}>
      <View style={{ flexDirection: 'row', gap: 4 }}>
        {order.map((a, i) => (
          <View key={a} style={{ flex: 1, height: 6, backgroundColor: i + 1 < st ? C.ink : i + 1 === st ? C.accent : C.lineStrong }} />
        ))}
      </View>
      {active ? <Person first name={`${active.eu ? 'Tu' : first(active.nome)} · activo`} color={active.cor} me={active.eu} sub={`GPS · ${km(active.dados.distanciaM ?? 0, 1)} km · ${pace(active.dados.ritmo)} /km`} status="Ao vivo" tone="o" /> : <Note tone="g">A equipa terminou.</Note>}
      {order.map((a, i) => {
        const m = r.membros.find((x) => x.atletaId === a)!;
        if (m === active) return null;
        return <Person key={a} name={m.eu ? 'Tu' : first(m.nome)} color={m.cor} me={m.eu} sub={m.dados.etapaFeita ? `Terminou · ${dur(m.dados.tempoEtapaS ?? 0)}` : i + 1 === st + 1 ? 'Próximo · à espera na transição' : `Etapa ${i + 1}`} status={m.dados.etapaFeita ? 'Feito' : undefined} tone="g" />;
      })}
      <Lab>Registo</Lab>
      {(r.dados.passagens ?? []).concat(order.map((a) => r.membros.find((x) => x.atletaId === a)!).filter((m) => m.dados.passagemEm).map((m) => ({ em: m.dados.passagemEm, t: `${first(m.nome)} passou a tocha` }))).slice(-6).map((x: any, i: number) => <Row key={i} first={i === 0} title={x.t} sub={hhmm(x.em)} />)}
    </CompetitionRoomMap>
  );
}

/* ═════════════ DV12 · Corredor activo (grava a etapa e lê o QR do próximo) ═════════════ */
const torchCode = (room: string, who: string, w = Math.floor(Date.now() / 15000)) => `DV:${room.slice(0, 8)}:${who.slice(0, 8)}:${w}`;
export function DespiqueCorredorScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useRoom(id, 0, 'despique-vivo');
  const r = q.data;
  const me = useSession((s) => s.userId);
  if (!r) return <Screen back eyebrow="Revezamento" title="Etapa">{q.error ? <Problem error={q.error} onRetry={q.reload} /> : <Loading />}</Screen>;
  const team = r.eu?.equipa;
  if (!me || !team || !isRunParticipant(r) || r.estado !== 'a_decorrer' || orderOf(r, team)[stageOf(r, team) - 1] !== me) {
    return <Screen back eyebrow="Revezamento" title={r.titulo}><Empty title="Não é a tua vez de correr" action={<Mini label="Ver equipa" href={`/despique-vivo?id=${r.id}`} />} /></Screen>;
  }
  return <Corredor key={id} initial={r} />;
}

function Corredor({ initial }: { initial: DV }) {
  const id = initial.id;
  const target = (initial.dados.kmEtapa ?? 1) * 1000;
  const { tr, room } = useLiveRoom(id, target);
  const me = useSession((s) => s.userId);
  const { fit } = useFit();
  const [scan, setScan] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const r = room.data ?? initial;
  const mine = r?.eu?.equipa ?? '';
  const order = r ? orderOf(r, mine) : [];
  const idx = order.indexOf(me ?? '');
  const next = r?.membros.find((m) => m.atletaId === order[idx + 1]);
  const others = r ? teamsOf(r).filter((t) => t !== mine) : [];
  const diff = r && others[0] ? teamTime(r, mine) + tr.movingS - (teamTime(r, others[0]) + (Number(r.membros.find((m) => m.atletaId === orderOf(r, others[0]!)[stageOf(r, others[0]!) - 1])?.dados.tempoS) || 0)) : null;
  useEffect(() => {
    if (tr.state === 'idle') tr.start().then((ok) => ok && (haptic('heavy'), sound('go')));
  }, []);
  const hand = async (code: string | null) => {
    if (!r || !me) return;
    if (next && r.dados.regras?.qr !== false) {
      const w = Math.floor(Date.now() / 15000);
      const okCode = [w, w - 1, w + 1].some((x) => torchCode(r.id, next.atletaId, x) === code);
      if (!okCode) {
        setErr('Este QR não é do próximo corredor ou já expirou. Pede-lhe para mostrar o código actual.');
        return;
      }
    }
    const s = await saveLive(id, tr, me, { etapaFeita: true, tempoEtapaS: tr.movingS, passagemEm: new Date().toISOString() });
    if (s.error) {
      setErr(s.error);
      return;
    }
    if (!next && r.gerir) await patchRoom(r.id, { estado: teamsOf(r).every((t) => t === mine || stageOf(r, t) > orderOf(r, t).length) ? 'terminada' : r.estado }).catch(() => {});
    router.replace(next ? `/despique-vivo/passagem?id=${id}&para=${next.atletaId}` : `/despique-vivo?id=${id}`);
  };
  if (tr.state === 'idle' && tr.error) {
    return <Screen back eyebrow="Revezamento" title="Localização"><Problem error={tr.error} onRetry={() => tr.start()} /></Screen>;
  }
  if (scan)
    return (
      <Screen dark back={() => setScan(false)} eyebrow={next ? `Passagem para ${first(next.nome)}` : 'Meta'} title="Ler QR">
        <QrScanner hint="Aponta ao QR do próximo corredor" onCode={hand} accept={(raw) => (raw.startsWith('DV:') ? raw : null)} />
        {Platform.OS === 'web' ? <Mini label="Sem câmara: confirmar a passagem" onPress={() => hand(next ? torchCode(id, next.atletaId) : null)} /> : null}
        {err ? <Problem error={err} /> : null}
      </Screen>
    );
  return (
    <Screen dark bare scroll={false} flush>
      <View style={{ flex: 1, paddingHorizontal: 24, paddingTop: 8, gap: 12 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
            <LiveDot />
            <Lab>{`Etapa ${idx + 1} · ${mine}`}</Lab>
          </View>
          <St t={tr.acc === null ? 'GPS a procurar' : `GPS ±${Math.round(tr.acc)} m`} tone={tr.acc !== null && tr.acc <= 25 ? 'g' : 'a'} />
        </View>
        <View>
          <Text style={{ fontFamily: 'Outfit_300Light', fontSize: fit(96), color: C.paper }}>{`${Math.max(0, Math.round(target - tr.distM))} m`}</Text>
          <Lab>{next ? `até à T${idx + 1}` : 'até à meta'}</Lab>
        </View>
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <Metric n={dur(tr.movingS)} unit="Equipa" />
          <Metric n={pace(tr.curPace ?? tr.avgPace)} unit="Ritmo" />
          <Metric n={km(tr.distM)} unit="km" />
        </View>
        {diff !== null ? <Lab color={diff <= 0 ? C.accent : undefined}>{`${diff <= 0 ? '−' : '+'}${dur(Math.abs(diff))} vs ${others[0]}`}</Lab> : null}
        <RealMap dark height={160} follow={tr.pos} me={tr.pos} start={tr.startPoint} route={tr.route} />
        {err || tr.error ? <Problem error={err ?? tr.error} /> : null}
        <View style={{ flex: 1 }} />
        {tr.state === 'paused' ? <ActivityControls paused onToggle={() => tr.resume()} onFinish={() => setScan(true)} /> : <Btn label={next ? `Cheguei à T${idx + 1} · ler QR do ${first(next.nome)}` : 'Cheguei à meta'} onPress={() => (next && r?.dados.regras?.qr !== false ? setScan(true) : hand(null))} />}
        <View style={{ height: 20 }} />
      </View>
    </Screen>
  );
}

/* ═════════════ DV13 · Próximo corredor (QR de recepção) ═════════════ */
export function DespiqueProximoScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useRoom(id, 3000, 'despique-vivo');
  const me = useSession((s) => s.userId);
  const [w, setW] = useState(Math.floor(Date.now() / 15000));
  useEffect(() => {
    const t = setInterval(() => setW(Math.floor(Date.now() / 15000)), 1000);
    return () => clearInterval(t);
  }, []);
  const r = q.data;
  const mine = r?.eu?.equipa ?? '';
  const order = r ? orderOf(r, mine) : [];
  const idx = order.indexOf(me ?? '');
  const prev = r?.membros.find((m) => m.atletaId === order[idx - 1]);
  const left = prev ? Math.max(0, (r!.dados.kmEtapa ?? 1) * 1000 - (prev.dados.distanciaM ?? 0)) : 0;
  useEffect(() => {
    if (prev?.dados.etapaFeita) {
      haptic('heavy');
      sound('go');
      router.replace(`/despique-vivo/corredor?id=${id}`);
    }
  }, [prev?.dados.etapaFeita]);
  return (
    <Screen dark back eyebrow={`Zona de transição T${idx}`} title="Recebe a tocha">
      <Note tone="k">{prev ? `${first(prev.nome)} está a ${Math.round(left)} m` : 'À espera do corredor anterior'}</Note>
      <View style={{ alignItems: 'center', gap: 10 }}>
        <Lab>QR de recepção · muda a cada 15 s</Lab>
        {r && me ? <QR text={torchCode(r.id, me, w)} size={220} /> : <Loading />}
      </View>
      <P>{`Mostra ao ${prev ? first(prev.nome) : 'corredor'} quando ele chegar. O teu tempo começa quando a passagem for confirmada.`}</P>
    </Screen>
  );
}

/* ═════════════ DV14 · Passagem da tocha ═════════════ */
export function DespiquePassagemScreen() {
  const { id, para } = useLocalSearchParams<{ id: string; para: string }>();
  const q = useRoom(id, 0, 'despique-vivo');
  const r = q.data;
  const me = r?.membros.find((m) => m.eu);
  const next = r?.membros.find((m) => m.atletaId === para);
  const steps = [`${me ? first(me.nome) : 'Tu'} terminou a etapa`, `${next ? first(next.nome) : 'O próximo'} é o próximo autorizado`, 'QR válido e não usado', 'Etapa gravada com o GPS'];
  return (
    <Screen dark back eyebrow={r?.titulo ?? 'Despique'} title="Passagem" footer={<Btn label="Ver a equipa" onPress={() => router.replace(`/despique-vivo?id=${id}`)} />}>
      {steps.map((t, i) => (
        <Up key={t} delay={i * 220}>
          <Row first={i === 0} left={<Icon name="check" size={20} color={C.accent} />} title={t} right={<St t="OK" tone="g" />} />
        </Up>
      ))}
      <Up delay={1000}>
        <Note tone="g">{`Passagem confirmada · ${hhmm(new Date())}`}</Note>
      </Up>
    </Screen>
  );
}

/* ═════════════ DV16 · Espectadores ═════════════ */
export function DespiqueEspectadorScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useRoom(id, 4000, 'despique-vivo');
  const r = q.data;
  const cheer = async (t: string) => (await sendMessage(`sala:${id}`, { texto: t }).catch(() => {}), haptic('tap'));
  const msgs = useMessages(`sala:${id}`, 5000);
  if (!r) return <Screen dark back eyebrow="Ao vivo" title="…">{q.error ? <Problem error={q.error} /> : <Loading />}</Screen>;
  return (
    <Screen dark back eyebrow={`${r.titulo} · ao vivo`} title="Espectador">
      {teamsOf(r).map((t, i) => {
        const done = orderOf(r, t).reduce((s, a) => s + Math.min((r.dados.kmEtapa ?? 1) * 1000, Number(r.membros.find((m) => m.atletaId === a)?.dados.distanciaM) || 0), 0);
        return (
          <View key={t} style={{ backgroundColor: i ? C.dk2 : C.accent, padding: 14, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Txt style={[T.h3, { color: i ? C.paper : C.ink }]}>{t}</Txt>
            <View style={{ alignItems: 'flex-end' }}>
              <Txt style={[T.value, { color: i ? C.paper : C.ink }]}>{`${km(done, 1)} km`}</Txt>
              <Text style={[T.tab, { color: i ? C.dkMuted : C.ink }]}>{`etapa ${Math.min(stageOf(r, t), orderOf(r, t).length)} · ${dur(teamTime(r, t))}`}</Text>
            </View>
          </View>
        );
      })}
      <Lab>Registo</Lab>
      {(msgs.data ?? []).slice(-6).map((m: any, i: number) => <Row key={m.id} first={i === 0} title={m.texto} sub={`${m.eu ? 'Tu' : first(m.nome)} · ${hhmm(m.em)}`} />)}
      <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
        {teamsOf(r).map((t, i) => <Mini key={t} label={`${i ? '👏 Bora' : '🔥 Força'} ${t}`} filled={!i} onPress={() => cheer(`${i ? '👏 Bora' : '🔥 Força'} ${t}`)} />)}
      </View>
    </Screen>
  );
}

/* ═════════════ DV17 · Resultado ═════════════ */
function Resultado({ r }: { r: DV }) {
  const teams = [...teamsOf(r)].sort((a, b) => teamTime(r, a) - teamTime(r, b));
  const win = teams[0]!;
  const v = r.dados.valorKz ?? 0;
  const pot = r.membros.filter((m) => m.equipa && paid(m)).length * v * 0.9;
  const n = orderOf(r, win).length || 1;
  return (
    <Screen back eyebrow={`${r.titulo} · oficial`} title={`${win} vencem`} footer={<Two><Btn2 label="Estados" href={`/despique-vivo/estados?id=${r.id}`} /><Btn label="Partilhar" href={`/despique-vivo/partilhar?id=${r.id}`} /></Two>}>
      <View style={{ flexDirection: 'row', paddingVertical: 6 }}>
        <Lab style={{ flex: 1 }}>Etapa</Lab>
        {teams.map((t) => <Lab key={t} style={{ width: 80, textAlign: 'right' }}>{t}</Lab>)}
      </View>
      {Array.from({ length: Math.max(...teams.map((t) => orderOf(r, t).length)) }, (_, i) => (
        <View key={i} style={{ flexDirection: 'row', paddingVertical: 8, borderTopWidth: 1, borderColor: C.line }}>
          <Txt style={[T.body, { flex: 1 }]}>{`Etapa ${i + 1}`}</Txt>
          {teams.map((t) => <Txt key={t} style={[T.value, { width: 80, textAlign: 'right' }]}>{dur(Number(r.membros.find((m) => m.atletaId === orderOf(r, t)[i])?.dados.tempoEtapaS) || 0)}</Txt>)}
        </View>
      ))}
      <View style={{ flexDirection: 'row', paddingVertical: 8, borderTopWidth: 2, borderColor: C.ink }}>
        <Txt style={[T.bodyStrong, { flex: 1 }]}>Total</Txt>
        {teams.map((t, i) => <Txt key={t} style={[T.value, { width: 80, textAlign: 'right', color: i ? C.ink : C.accent }]}>{dur(teamTime(r, t))}</Txt>)}
      </View>
      {v ? <Pot value={pot} paid={r.membros.filter((m) => m.equipa && paid(m)).length} total={r.membros.filter((m) => m.equipa).length} /> : null}
      {v ? <P>{`${kz(pot / n)} para cada corredor dos ${win}.`}</P> : null}
    </Screen>
  );
}

/* ═════════════ DV18 · Estados do jogo ═════════════ */
export function DespiqueEstadosScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useRoom(id, 0, 'despique-vivo');
  const r = q.data;
  const order = ['rascunho', 'aberta', 'a_decorrer', 'terminada'];
  const labels = ['Rascunho', 'Inscrições abertas', 'Em andamento', 'Finalizado'];
  const at = r ? order.indexOf(r.estado) : -1;
  const set = async (estado: Room['estado']) => {
    await patchRoom(id, { estado }).catch(() => {});
    q.reload();
  };
  return (
    <Screen back eyebrow={r?.titulo ?? 'Jogo'} title="Estados">
      {labels.map((l, i) => <Row key={l} first={i === 0} left={<View style={{ width: 28, height: 28, backgroundColor: i < at ? C.ink : i === at ? C.accent : C.sand, alignItems: 'center', justifyContent: 'center' }}><Text style={[T.mini, { color: i <= at ? C.paper : C.ink }]}>{String(i + 1)}</Text></View>} title={l} right={<St t={i < at ? 'Feito' : i === at ? 'Agora' : ''} tone={i === at ? 'o' : 'g'} />} />)}
      {r?.estado === 'pausada' ? <Note tone="a">Jogo suspenso.</Note> : r?.estado === 'cancelada' ? <Note tone="r">Jogo cancelado. Quem organiza devolve as inscrições.</Note> : null}
      {r?.gerir ? (
        <>
          <Lab>Alternativos</Lab>
          <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
            <Mini label="Cancelar" onPress={() => set('cancelada')} />
            <Mini label={r.estado === 'pausada' ? 'Retomar' : 'Suspender'} onPress={() => set(r.estado === 'pausada' ? 'a_decorrer' : 'pausada')} />
            <Mini label="Reabrir inscrições" onPress={() => set('aberta')} />
            <Mini label="Terminar" filled onPress={() => set('terminada')} />
          </View>
        </>
      ) : null}
    </Screen>
  );
}

/* ═════════════ DV19 · Partilhar ═════════════ */
export function DespiquePartilharScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const r = useRoom(id, 0, 'despique-vivo').data;
  const teams = r ? [...teamsOf(r)].sort((a, b) => teamTime(r, a) - teamTime(r, b)) : [];
  return <ShareScreen kicker="Despique ao vivo" title={r ? (r.estado === 'terminada' ? `${teams[0]} vencem o ${r.titulo}` : `${r.titulo}: ${teamsOf(r).join(' vs ')}`) : '…'} sub={r && r.estado === 'terminada' ? `${dur(teamTime(r, teams[0]!))} em ${teamsOf(r).length} equipas` : 'Revezamento ao vivo no MUNTU RUN'} allowPublish={!!r&&(!!r.eu||r.gerir)&&r.estado==='terminada'&&teams.length>0} stats={r?.estado==='terminada'?teams.slice(0,3).map(t=>({label:t,value:dur(teamTime(r,t))})):undefined} />;
}
