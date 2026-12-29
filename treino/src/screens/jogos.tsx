import { CompetitionRoomMap } from './competition-room-map';
import { GameCreationMap } from './game-creation-map';
import React, { useEffect, useState } from 'react';
import { Platform, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withTiming } from 'react-native-reanimated';
import { C, T } from '../theme';
import { GamePeoplePicker as PeoplePicker } from './game-invite-picker';
import { haptic } from '../motion';
import { Icon } from '../brand';
import { RealMap } from '../realmap';
import { Btn, Btn2, Dark, Card, Empty, KV, Lab, Loading, Mini, Note, P, Press, Problem, Row, Screen, Spark, St, Stats, Toggle, Two, Txt, Up } from '../ui';
import { Choices, copy, IconBox, LiveLine, Person, QR, SegSimple, ShareScreen } from '../kit';
import { api, useSession } from '../lib/api';
import { useApi } from '../lib/query';
import { createRoom, joinRoom, leaveRoom, paidCount, patchMember, patchRoom, useRoom, useRooms } from '../lib/rooms';
import { dayMonth, dur, first, km, METRIC, num, pace, when } from '../lib/fmt';
import { LUANDA, toLL, type LL } from '../lib/geo';

/* ═════════════ RC6 · Repetição até à meta ═════════════ */
export function RaceRepeticaoScreen() {
  const { id, origem } = useLocalSearchParams<{ id: string; origem?:string }>();
  const challenge=origem==='desafio';
  const race = useApi<any>(id?(challenge?`/salas/${id}`:`/corridas/${id}`):null, { refocus: false });
  const board = useApi<any>(id?(challenge?`/salas/${id}/resultados`:`/corridas/${id}/classificacao`):null);
  const list: any[] = (challenge?(board.data?.classificacao??[]).map((x:any)=>({...x,pos:x.lugar,tempoS:x.totalS})):board.data?.lista??[]).filter((x:any)=>Number.isFinite(x.tempoS)&&x.tempoS>0).slice(0, 6);
  const max = Math.max(1, ...list.map((x) => x.tempoS));
  const [speed, setSpeed] = useState(2);
  const [only, setOnly] = useState(false);
  const [t, setT] = useState(0);
  const [playing, setPlaying] = useState(true);
  useEffect(() => {
    if (!playing || !list.length) return;
    const mult = [1, 4, 16][speed]!;
    const id2 = setInterval(() => setT((x) => (x >= max ? (setPlaying(false), max) : Math.min(max, x + mult * 2))), 50);
    return () => clearInterval(id2);
  }, [playing, speed, list.length, max]);
  const shown = only ? list.filter((x) => x.eu) : list;
  const d = race.data?.distanciaM ?? race.data?.dados?.distanciaM ?? 1;
  const mine = useApi<any>(list.find((x) => x.eu)?.actividadeId ? `/actividades/${list.find((x) => x.eu)!.actividadeId}` : null, { refocus: false }).data;
  const route = ((mine?.percurso ?? []) as number[][]).map((p) => ({ latitude: p[0]!, longitude: p[1]! }));
  return (
    <GameCreationMap back title="Repetição da corrida" eyebrow={race.data?.nome??race.data?.titulo??'RESULTADOS'} contextLabel="COMPETIR" map={{center:route[0]??LUANDA,route:route.length?route:undefined,fit:route.length?route:undefined,me:null,dark:true}} footer={<Btn label="Partilhar" href={`/${challenge?'desafio':'race'}/partilhar?id=${id}`} />}>
      <View style={{gap:14}}>
      {board.error||race.error ? <Problem error={board.error??race.error} onRetry={board.reload}/> : null}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Press onPress={() => (t >= max ? (setT(0), setPlaying(true)) : setPlaying(!playing))} style={{ width: 44, height: 44, backgroundColor: C.accent, borderRadius:22, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: C.ink, fontSize: 18 }}>{playing ? '❚❚' : '▶'}</Text>
        </Press>
        <View style={{ flex: 1, gap: 4 }}>
          <View style={{ height: 4, backgroundColor: C.sand }}>
            <View style={{ height: 4, width: `${(t / max) * 100}%`, backgroundColor: C.accent }} />
          </View>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Lab>{dur(t)}</Lab>
            <Lab>{dur(max)}</Lab>
          </View>
        </View>
      </View>
      <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
        {['1×', '4×', '16×'].map((s2, i) => (
          <Mini key={s2} label={s2} filled={speed === i} onPress={() => setSpeed(i)} />
        ))}
        <Mini label="Só a minha" filled={only} onPress={() => setOnly(true)} />
        <Mini label="Todos" filled={!only} onPress={() => setOnly(false)} />
      </View>
      <View style={{ flexDirection: 'row', gap: 12, flexWrap: 'wrap' }}>
        {list.map((x) => (
          <View key={x.atletaId} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: x.eu ? C.accent : x.cor ?? C.faint }} />
            <Text style={{ fontFamily: 'Outfit_400Regular', fontSize: 11, color: C.grey }}>{x.eu ? 'Tu' : first(x.nome)}</Text>
          </View>
        ))}
      </View>
      {shown.map((x, i) => {
        const pct = Math.min(100, (t / x.tempoS) * 100);
        return <LiveLine key={x.atletaId} first={i === 0} pos={x.pos} name={x.eu ? 'Tu' : first(x.nome)} me={x.eu} pct={pct} value={pct >= 100 ? dur(x.tempoS) : `${km((pct / 100) * d, 1)} km`} sub={pct >= 100 ? 'meta' : undefined} />;
      })}
      {board.data && !list.length ? <Empty title="Ainda ninguém correu" /> : null}
      <P>Cada linha avança ao ritmo médio de cada atleta, do início até à meta.</P>
      </View>
    </GameCreationMap>
  );
}

/* ═════════════ RC8 · Partilhar despique ═════════════ */
export function RacePartilharScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const race = useApi<any>(`/corridas/${id}`, { refocus: false });
  const res = useApi<any>(`/corridas/${id}/resultado`);
  const r = race.data;
  return <ShareScreen kicker="Despique" title={r ? (res.data ? `${res.data.posicao}.º de ${res.data.de} no ${r.nome}` : `Corre comigo: ${r.nome}`) : '…'} sub={res.data ? `${dur(res.data.tempoS)}${res.data.recordePessoal ? ' · recorde pessoal' : ''}` : r ? `${km(r.distanciaM, 0)} km` : undefined} allowPublish={!!res.data} stats={res.data?[{label:'Posição',value:String(res.data.posicao)+'º'},{label:'Tempo',value:dur(res.data.tempoS)}]:undefined} />;
}

/* ═════════════ RC2 · Inscritos e classificação provisória (quem organiza) ═════════════ */
export function RaceInscricoesScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const race = useApi<any>(`/corridas/${id}`);
  const board = useApi<any>(`/corridas/${id}/classificacao`);
  const r = race.data;
  return (
    <CompetitionRoomMap back eyebrow={r ? `${r.nome} · ${km(r.distanciaM, 0)} km` : 'Despique'} title="Inscrições" footer={<Btn label="Partilhar convite" href={`/race/partilhar?id=${id}`} />}>
      {r ? (
        <>
          <Stats items={[[String(r.inscritos), r.vagas ? `de ${r.vagas} vagas` : 'Inscritos'], [String(r.jaCorreram), 'Já correram'], [String(board.data?.porCorrer ?? 0), 'Por correr']]} />
          {r.vagas ? <View style={{ height: 6, backgroundColor: C.lineStrong }}><View style={{ height: 6, width: `${Math.min(100, (r.inscritos / r.vagas) * 100)}%`, backgroundColor: C.accent }} /></View> : null}
          <Lab>Já correram</Lab>
          {(board.data?.lista ?? []).map((x: any, i: number) => <Person key={x.atletaId} first={i === 0} name={x.nome} me={x.eu} sub={`${dur(x.tempoS)} · ${pace(x.tempoS / (r.distanciaM / 1000))} /km`} status={`${x.pos}.º`} tone="o" />)}
          {board.data && !board.data.lista.length ? <P>Ainda ninguém correu.</P> : null}
          <Note>As inscrições são aceites logo: quem se inscreve corre quando quiser dentro da janela.</Note>
        </>
      ) : race.error ? (
        <Problem error={race.error} />
      ) : (
        <Loading />
      )}
    </CompetitionRoomMap>
  );
}

/* ═════════════ SH4 · Desafiar a bater o tempo ═════════════ */
export function SombraDesafiarScreen() {
  const ev = useApi<any>('/evolucao');
  const [m, setM] = useState(0);
  const pre = useLocalSearchParams<{ atleta?: string }>().atleta;
  const [quem, setQuem] = useState<string[]>(pre ? [pre] : []);
  const [prazo, setPrazo] = useState(1);
  const [melhorar, setMelhorar] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const marcas: any[] = ev.data?.marcas ?? [];
  const sel = marcas[m];
  const send = async () => {
    setErr(null);
    try {
      const r = await createRoom({ tipo: 'sombra-dupla', titulo: `Batam os ${dur(sel.segundos)}`, convidados: quem, dados: { metrica: sel.metrica, tempoS: sel.segundos, prazoDias: [3, 7, 14][prazo], melhorar } });
      haptic('success');
      router.replace(`/sombra/desafio?id=${r.id}`);
    } catch (e) {
      setErr((e as Error).message);
    }
  };
  return (
    <CompetitionRoomMap back eyebrow="Sombra · desafio" title={sel ? `Batam os ${dur(sel.segundos)}` : 'Desafiar'} footer={<Btn label={`Enviar a ${quem.length} amigo${quem.length === 1 ? '' : 's'}`} disabled={!sel || !quem.length} onPress={send} />}>
      {!ev.data ? (
        ev.error ? <Problem error={ev.error} /> : <Loading />
      ) : !marcas.length ? (
        <Empty title="Ainda sem marcas" sub="Corre 1, 5 ou 10 km com o GPS: a tua melhor marca vira o desafio." action={<Mini label="Correr" href="/correr" />} />
      ) : (
        <>
          <Card tone="orange">
            <Lab color={C.ink}>O teu recorde vira desafio</Lab>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
              <Txt style={{ fontFamily: 'Outfit_300Light', fontSize: 52 }}>{dur(sel.segundos)}</Txt>
              <Lab color={C.ink}>{METRIC[sel.metrica] ?? sel.metrica}</Lab>
            </View>
          </Card>
          {marcas.length > 1 ? <SegSimple options={marcas.map((x) => METRIC[x.metrica] ?? x.metrica)} value={m} onChange={setM} /> : null}
          <Lab>Convidar</Lab>
          <PeoplePicker value={quem} onChange={setQuem} />
          <Lab>Prazo</Lab>
          <SegSimple options={['3 dias', '7 dias', '14 dias']} value={prazo} onChange={setPrazo} />
          <Toggle title="Também ganha quem melhora a própria marca" sub="Assim todos podem ganhar" value={melhorar} onChange={setMelhorar} />
        </>
      )}
      {err ? <Problem error={err} /> : null}
    </CompetitionRoomMap>
  );
}

/* ═════════════ SH5 · Desafio recebido · SH6 · Sala a dois · SH3 resultado do desafio ═════════════ */
export function SombraDesafioScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useRoom(id, 5000, 'sombra-dupla');
  const [how, setHow] = useState(0);
  const r = q.data;
  const ev = useApi<any>(r && r.eu && r.eu.estado !== 'convidado' ? '/evolucao' : null);
  // O meu tempo entra sozinho: a melhor marca na distância feita depois do desafio.
  useEffect(() => {
    const mark = ev.data?.marcas?.find((x: any) => x.metrica === r?.dados.metrica);
    const me = r?.membros.find((m) => m.eu);
    if (!r || !me || !mark || new Date(mark.data) < new Date(r.criadaEm)) return;
    if (me.dados.tempoS !== mark.segundos) patchMember(r.id, me.atletaId, { dados: { tempoS: mark.segundos } }).then(() => q.reload()).catch(() => {});
  }, [ev.data, r?.id]);
  if (!r) return <Screen back eyebrow="Sombra" title="Desafio">{q.error ? <Problem error={q.error} /> : <Loading />}</Screen>;
  const owner = r.membros.find((m) => m.papel === 'organizador');
  const metric = r.dados.metrica as string;
  const results = r.membros.filter((m) => m.dados.tempoS).sort((a, b) => a.dados.tempoS - b.dados.tempoS);
  const invited = r.eu?.estado === 'convidado';
  const accept = async () => {
    await joinRoom(r.id);
    haptic('success');
    if (how === 1) router.push(`/corrida-grupo?id=${r.id}`);
    else router.push(`/correr?modo=shadow&metrica=${metric}`);
  };
  if (invited)
    return (
      <Screen back eyebrow="Sombra · desafio" title="Desafio recebido" footer={<Two><Btn2 label="Recusar" onPress={async () => (await leaveRoom(r.id, true).catch(() => {}), router.back())} /><Btn label="Aceitar" onPress={accept} /></Two>}>
        <Person first name={`${owner ? first(owner.nome) : 'Alguém'} desafiou-te`} color={owner?.cor} photo={owner?.foto} sub={`Bate ${dur(r.dados.tempoS)} nos ${METRIC[metric] ?? metric}`} />
        <Lab>Como queres correr</Lab>
        <Choices row options={[{ t: 'Quando quiser', s: `Corres contra a sombra até ${r.dados.prazoDias ?? 7} dias` }, { t: 'Ao mesmo tempo', s: 'Sala a dois e partida juntas' }]} value={how} onChange={setHow} />
        {r.dados.melhorar ? <Note>Também ganhas se melhorares a tua própria marca.</Note> : null}
      </Screen>
    );
  return (
    <CompetitionRoomMap room={r} back eyebrow={`Sombra · ${METRIC[metric] ?? metric}`} title={r.titulo} footer={<Two><Btn2 label="Partilhar" href={`/sombra/partilhar?id=${r.id}`} /><Btn label="Correr agora" href={`/correr?modo=shadow&metrica=${metric}`} /></Two>}>
      <Card tone="ink">
        <Lab color={C.accent}>Tempo a bater</Lab>
        <Txt style={{ fontFamily: 'Outfit_300Light', fontSize: 44 }}>{dur(r.dados.tempoS)}</Txt>
      </Card>
      <Lab>Quem aceitou</Lab>
      {r.membros.map((m, i) => (
        <Person key={m.atletaId} first={i === 0} name={m.eu ? 'Tu' : m.nome} me={m.eu} color={m.cor} photo={m.foto} sub={m.dados.tempoS ? `${dur(m.dados.tempoS)}${m.dados.tempoS < r.dados.tempoS ? ' · bateu' : ''}` : m.papel === 'organizador' ? 'Desafiou' : undefined} status={m.estado === 'convidado' ? 'Convidado' : m.dados.tempoS ? (m.dados.tempoS < r.dados.tempoS ? 'Bateu' : 'Correu') : 'Aceitou'} tone={m.dados.tempoS && m.dados.tempoS < r.dados.tempoS ? 'g' : 'm'} />
      ))}
      {results.length ? <Note tone="g">{`Melhor até agora: ${first(results[0]!.nome)} em ${dur(results[0]!.dados.tempoS)}.`}</Note> : <P>Corre a distância com o GPS: o teu tempo entra aqui sozinho.</P>}
      <Row left={<IconBox name="community" />} title="Correr ao mesmo tempo" sub="Sala a dois com partida juntas" href={`/corrida-grupo?id=${r.id}`} />
    </CompetitionRoomMap>
  );
}

export function SombraListaScreen() {
  const list = useRooms('sombra-dupla');
  return (
    <CompetitionRoomMap back eyebrow="Sombra" title="Desafios" footer={<Btn label="Desafiar amigos" href="/sombra/desafiar" />}>
      {(list.data ?? []).map((r, i) => <Row key={r.id} first={i === 0} left={<IconBox name="ghost" tone={r.euEstado === 'convidado' ? 'orange' : 'sand'} />} title={r.titulo} sub={`${METRIC[r.dados.metrica] ?? ''} · ${r.participantes} na sala`} right={r.euEstado === 'convidado' ? <St t="Novo" tone="o" /> : undefined} href={`/sombra/desafio?id=${r.id}`} />)}
      {list.data && !list.data.length ? <Empty title="Sem desafios" sub="Transforma uma marca tua num desafio para os amigos." /> : null}
      {list.error ? <Problem error={list.error} /> : null}
    </CompetitionRoomMap>
  );
}

/* ═════════════ SH7 · Partilhar sombra ═════════════ */
export function SombraPartilharScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const q = useRoom(id, 0, 'sombra-dupla');
  const ev = useApi<any>(id ? null : '/evolucao');
  const best = ev.data?.marcas?.[0];
  // SH7 a partir de um resultado (id de actividade com sombra): as duas linhas H/S no cartão escuro.
  const act = useApi<any>(id ? `/actividades/${id}` : null, { refocus: false }).data;
  const me = useApi<any>('/eu', { refocus: false }).data;
  const s = act?.sombra;
  if (s)
    return (
      <ShareScreen kicker={`Sombra · ${s.diferencaS >= 0 ? '−' : '+'}${dur(Math.abs(s.diferencaS))}`} title={s.venceu ? `${first(me?.nome ?? 'Eu')} bateu a própria sombra` : `${first(me?.nome ?? 'Eu')} correu contra a sombra`} sub={`${km(s.distanciaM, 0)} km · ${dur(s.tempoS)}`} activityId={act.atletaId===me?.id?act.id:undefined} route={(act.percurso??[]).map(toLL)} stats={[{label:'Hoje',value:dur(s.tempoS)},{label:'Sombra',value:dur(s.sombraS)}]}>
        <View style={{ backgroundColor: C.ink, paddingHorizontal: 14, paddingVertical: 8 }}>
          <Dark>
            <LiveLine pos={'H' as any} name="Hoje" me pct={100} value={dur(s.tempoS)} />
            <LiveLine pos={'S' as any} name="Sombra" color="#9a958a" pct={Math.min(100, (s.tempoS / s.sombraS) * 100)} value={dur(s.sombraS)} />
          </Dark>
        </View>
      </ShareScreen>
    );
  return <ShareScreen kicker="Sombra" title={q.data ? q.data.titulo : best ? `Bate os meus ${dur(best.segundos)} nos ${METRIC[best.metrica] ?? best.metrica}` : 'Corre contra a minha sombra'} sub="Aceita no MUNTU RUN" />;
}

/* ═════════════ RK2 · O teu lugar ═════════════ */
export function MeuLugarScreen() {
  const [m, setM] = useState(1);
  const mets = ['1k', '5k', '10k'];
  const q = useApi<any>(`/rankings?tipo=tempo&metrica=${mets[m]}`);
  const me = useApi<any>('/eu');
  const list: any[] = q.data?.lista ?? [];
  const mine = list.find((x) => x.eu);
  const above = mine ? list.find((x) => x.pos === mine.pos - 1) : list[list.length - 1];
  return (
    <Screen back eyebrow={`Rápidos · ${me.data?.cidade ?? 'Luanda'}`} title="O teu lugar" footer={<Btn label="Ver classificação" href="/rankings" />}>
      <SegSimple options={['1 km', '5 km', '10 km']} value={m} onChange={setM} />
      {q.error ? <Problem error={q.error} /> : null}
      <Card tone="ink">
        <Lab color={C.dkMuted}>Posição</Lab>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' }}>
          <Text style={{ fontFamily: 'Outfit_300Light', fontSize: 84, lineHeight: 86, color: C.accent }}>{mine ? `${mine.pos}.º` : '–'}</Text>
          <Text style={[T.small, { color: C.dkMuted }]}>{`de ${list.length} entre amigos`}</Text>
        </View>
        {mine ? <Text style={[T.small, { color: C.dkMuted }]}>{`A tua marca: ${dur(mine.valor)}`}</Text> : <Text style={[T.small, { color: C.dkMuted }]}>Corre esta distância com o GPS para entrares.</Text>}
      </Card>
      {list.length ? (
        <>
          <Lab>Tempos dos teus amigos</Lab>
          <Spark values={list.slice(0, 8).map((x) => Math.max(1, x.valor)).reverse()} hiLast={false} />
        </>
      ) : null}
      <Lab>Para subir</Lab>
      {above && above !== mine ? <Row first left={<IconBox name="trophy" />} title={`Passar ${first(above.nome)}`} sub={`Corre ${METRIC[mets[m]!]} em menos de ${dur(above.valor)}`} right={<Mini label="Correr" filled href={`/correr?modo=shadow&metrica=${mets[m]}`} />} /> : null}
      <Row first={!above || above === mine} left={<IconBox name="ghost" />} title="Bate a tua sombra" sub="Corre contra a tua melhor marca" right={<Mini label="Correr" href="/shadow" />} />
    </Screen>
  );
}

/* ═════════════ RW4 · Histórico de pontos ═════════════ */
const REASON: Record<string, string> = { semana3: 'Semana com 3 corridas', recorde: 'Recorde pessoal', desafio: 'Desafio completo', metaEquipa: 'Meta da equipa', territorio: 'Território conquistado', convite: 'Amigo convidado', troca: 'Troca no catálogo' };
export function PontosHistoricoScreen() {
  const h = useApi<any[]>('/recompensas/historico');
  const s = useApi<any>('/recompensas');
  const won = (h.data ?? []).filter((x) => x.delta > 0).reduce((a, x) => a + x.delta, 0);
  const used = (h.data ?? []).filter((x) => x.delta < 0).reduce((a, x) => a + x.delta, 0);
  return (
    <Screen back eyebrow="Pontos" title="Histórico" footer={<Btn label="Trocar pontos" href="/recompensas/catalogo" />}>
      <Stats items={[[`+${num(won)}`, 'Ganhos'], [num(used), 'Usados'], [s.data ? num(s.data.pontos) : '–', 'Saldo']]} />
      {(h.data ?? []).map((x, i) => (
        <Row key={i} first={i === 0} title={REASON[x.motivo] ?? x.motivo} sub={when(x.quando)} right={<Text style={[T.value, { color: x.delta > 0 ? C.ok : C.bad }]}>{`${x.delta > 0 ? '+' : ''}${num(x.delta)}`}</Text>} />
      ))}
      {h.data && !h.data.length ? <Empty title="Ainda sem pontos" sub="Ganhas pontos a cumprir a semana, recordes, desafios e território." /> : null}
      {h.error ? <Problem error={h.error} /> : null}
      <P>Os pontos expiram 12 meses depois de ganhos.</P>
    </Screen>
  );
}

/* ═════════════ RW5 · Cupão ═════════════ */
export function CupaoScreen() {
  const p = useLocalSearchParams<{ codigo: string; titulo?: string; parceiro?: string; ate?: string; pontos?: string }>();
  const [copied, setCopied] = useState(false);
  if (!p.codigo?.trim()) return <Screen back eyebrow="Recompensas" title="Cupão"><Empty title="Nenhum cupão selecionado" sub="Escolhe uma recompensa no catálogo para obteres um código." action={<Mini label="Ver recompensas" href="/recompensas/catalogo" />} /></Screen>;
  return (
    <Screen back eyebrow={p.pontos ? `Trocado por ${p.pontos} pontos` : 'Cupão'} title="O teu cupão" footer={<Two><Btn2 label={copied ? 'Copiado' : 'Copiar código'} onPress={async () => (await copy(p.codigo), setCopied(true))} /><Btn label="Prémios" href="/recompensas" /></Two>}>
      <View style={{ backgroundColor: C.ink, padding: 18, gap: 8, borderRadius:24 }}>
        <Lab color={C.accent}>{p.parceiro ?? 'Parceiro'}</Lab>
        <Text style={{ fontFamily: 'Outfit_400Regular', fontSize: 24, color: C.paper }}>{p.titulo ?? ''}</Text>
        <View style={{ borderTopWidth: 1, borderStyle: 'dashed', borderColor: C.dkLine, paddingTop: 10, flexDirection: 'row', justifyContent: 'space-between' }}>
          <Text style={{ fontFamily: 'Outfit_500Medium', fontSize: 20, letterSpacing: 2, color: C.paper }}>{p.codigo}</Text>
          {p.ate ? <Lab>{`Até ${dayMonth(p.ate)}`}</Lab> : null}
        </View>
      </View>
      <View style={{ alignItems: 'center', paddingVertical: 10 }}>
        <QR text={p.codigo} size={170} />
      </View>
      <Note>{p.codigo.startsWith('DEMO-') ? 'Cupão de demonstração, sem valor comercial. Não pode ser utilizado num parceiro.' : 'Mostra o código ou o QR no parceiro. Cada código só se usa uma vez.'}</Note>
    </Screen>
  );
}

/* ═════════════ MO5 · Segmento (as tuas vezes neste percurso) ═════════════ */
export function SegmentoScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const acts = useApi<any[]>(id ? null : '/actividades', { refocus: false });
  const actId = id ?? acts.data?.find((x) => x.desporto === 'corrida')?.id ?? null;
  const q = useApi<any>(actId ? `/segmentos/${actId}` : null);
  const d = q.data;
  const route = (d?.pontos ?? []).map(([latitude, longitude]: [number, number]) => ({ latitude, longitude })) as LL[];
  const me = d?.eu;
  if (!actId && (acts.data || acts.error)) {
    return (
      <Screen back eyebrow="Percursos" title="Segmento">
        {acts.error ? <Problem error={acts.error} onRetry={acts.reload} /> :
          <Empty title="Ainda não tens corridas" sub="Grava um percurso com GPS para comparar os teus tempos." action={<Mini label="Correr" href="/correr" />} />}
      </Screen>
    );
  }
  return (
    <GameCreationMap back map={{center:route[0]??LUANDA,route,start:route[0],fit:route.length?route:undefined,me:null}} contextLabel="CORRER" eyebrow={d ? `Segmento · ${km(d.distanciaM, 1)} km` : 'Segmento'} title={d?.nome ?? 'Segmento'} footer={d && actId ? <Btn label="Correr contra o meu melhor" href={`/correr?modo=shadow&sombra=${actId}`} /> : undefined}>
      <View style={{gap:12}}>
        {d ? <Stats items={[[me ? dur(me.tempoS) : '–', 'O teu melhor'], [d.lider ? dur(d.lider.tempoS) : '–', 'Líder'], [me ? `${me.posicao}.º` : '–', `de ${d.total}`]]} /> : q.error ? <Problem error={q.error} onRetry={q.reload} /> : <Loading />}
        {d ? <Lab>Classificação</Lab> : null}
        <View>
          {(d?.classificacao ?? []).concat(me && me.posicao > 10 ? [me] : []).map((x: any) => (
            <Row key={x.atletaId} left={<View style={{ width: 34, height: 34, backgroundColor: x.eu ? C.accent : C.sand, alignItems: 'center', justifyContent: 'center' }}><Text style={T.mini}>{String(x.posicao)}</Text></View>} title={x.eu ? `${x.nome} (tu)` : x.nome} sub={dayMonth(x.quando)} right={<Txt style={{ fontFamily: 'Outfit_500Medium', fontSize: 15 }}>{dur(x.tempoS)}</Txt>} href={x.eu ? undefined : `/atleta?id=${x.atletaId}`} />
          ))}
        </View>
      </View>
    </GameCreationMap>
  );
}

/* ═════════════ MO8 · Ligar Apple Saúde / Health Connect ═════════════ */
/** Anel que cresce e desaparece (2,4 s), atrás do círculo do MO8. */
function Ring({ delay }: { delay: number }) {
  const v = useSharedValue(0);
  useEffect(() => {
    v.value = withDelay(delay, withRepeat(withTiming(1, { duration: 2400, easing: Easing.out(Easing.quad) }), -1, false));
  }, [v, delay]);
  const a = useAnimatedStyle(() => ({ opacity: 1 - v.value, transform: [{ scale: 0.75 + v.value * 0.75 }] }));
  return <Animated.View pointerEvents="none" style={[{ position: 'absolute', width: 150, height: 150, borderRadius: 75, borderWidth: 3, borderColor: C.ink }, a]} />;
}
export function SaudeScreen() {
  const [t, setT] = useState({ passos: true, fc: true, sono: true, vo2: true, cal: false });
  return (
    <Screen back eyebrow="Corrida · pré-visualização" title={Platform.OS === 'android' ? 'Health Connect' : 'Apple Saúde'} flush footer={<Btn label="Voltar" onPress={() => router.canGoBack() ? router.back() : router.replace('/perfil')} />}>
      {/* Faixa laranja com o círculo grafite e dois anéis a sair (.rg2, .bub). */}
      <View style={{ marginTop: 14, backgroundColor: C.accent, height: 170, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
        <Ring delay={0} />
        <Ring delay={800} />
        <View style={{ width: 110, height: 110, borderRadius: 55, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center', borderWidth: 8, borderColor: 'rgba(29,28,26,0.12)' }}>
          <Icon name="flame" size={44} color={C.paper} />
        </View>
      </View>
      <View style={{ paddingHorizontal: 24, paddingVertical: 14, gap: 10 }}>
        <Note>Esta versão do MUNTU RUN não acede aos dados de saúde do telemóvel. Podes experimentar as opções aqui. As escolhas não ficam guardadas.</Note>
        <Toggle title="Passos e distância" value={t.passos} onChange={(v) => setT({ ...t, passos: v })} />
        <Toggle title="Frequência cardíaca e em repouso" value={t.fc} onChange={(v) => setT({ ...t, fc: v })} />
        <Toggle title="Sono" value={t.sono} onChange={(v) => setT({ ...t, sono: v })} />
        <Toggle title="VO2 máx." value={t.vo2} onChange={(v) => setT({ ...t, vo2: v })} />
        <Toggle title="Calorias activas" value={t.cal} onChange={(v) => setT({ ...t, cal: v })} />
      </View>
    </Screen>
  );
}
