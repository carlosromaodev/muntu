import React, { useState } from 'react';
import { Share, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { C, T } from '../theme';
import { haptic } from '../motion';
import { sound } from '../sound';
import { say } from '../voice';
import { Av, Bar, Big, Btn, Btn2, Card, Empty, Input, KV, Lab, Legend, Loading, Mini, Note, P, Press, Problem, Row, Screen, Seg, St, Stats, Toggle, Two, Txt, Up } from '../ui';
import { useTreino } from '../store';
import { Icon } from '../brand';
import { Recorder } from './monitorizar2';
import { api, useSession } from '../lib/api';
import { useApi } from '../lib/query';
import { closesIn, dayMonth, dur, first, initials, km, METRIC, pace, weekday, when } from '../lib/fmt';
import { lastResult } from '../lib/pending';
import { LiveLine } from '../kit';
import {RunMapPage} from './run-map-surface';
import { toLL } from '../lib/geo';

const CAT: Record<string, string> = { geral: 'Geral', feminino: 'Feminino', masculino: 'Masculino', amigos: 'Amigos' };
const catLabel = (c: string) => CAT[c] ?? c;

/* ═════════════ RC1–RC3 · Race: lista, página, criar ═════════════ */
export function RaceScreen() {
  const p = useLocalSearchParams<{ id?: string; criar?: string }>();
  if (p.criar) return <RaceCriar />;
  if (p.id) return <RacePagina id={p.id} />;
  return <RaceLista />;
}
function RaceLista() {
  const q = useApi<any[]>('/corridas');
  return (
    <Screen back eyebrow="Corridas assíncronas · corre quando quiseres na janela" title="Race" footer={<Btn label="Criar uma corrida" href="/race?criar=1" />}>
      {q.data ? (
        q.data.length ? (
          q.data.map((r, i) => (
            <Up key={r.id} delay={Math.min(i * 40, 200)}>
              <Card tone={i === 0 && r.estado === 'aberta' ? 'orange' : 'sand'} href={`/race?id=${r.id}`}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Lab color={i === 0 && r.estado === 'aberta' ? C.ink : undefined}>{r.estado === 'aberta' ? closesIn(r.segundosParaFechar) : r.estado === 'por_abrir' ? `abre ${weekday(r.abre)} ${dayMonth(r.abre)}` : 'terminou'}</Lab>
                  {r.inscrito ? <St t={r.jaCorri ? 'Corrida' : 'Inscrito'} tone={r.jaCorri ? 'g' : 'o'} /> : null}
                </View>
                <Txt style={{ fontFamily: 'Outfit_500Medium', fontSize: 18 }}>{r.nome}</Txt>
                <P color={i === 0 && r.estado === 'aberta' ? C.ink : undefined}>{`${km(r.distanciaM, r.distanciaM % 1000 ? 1 : 0)} km · ${r.inscritos} inscritos · ${r.jaCorreram} já correram · por ${first(r.organizador)}`}</P>
              </Card>
            </Up>
          ))
        ) : (
          <Empty title="Sem corridas abertas" sub="Cria uma e convida os amigos: cada um corre onde e quando quiser." />
        )
      ) : q.error ? (
        <Problem error={q.error} onRetry={q.reload} />
      ) : (
        <Loading />
      )}
    </Screen>
  );
}
function RacePagina({ id }: { id: string }) {
  const q = useApi<any>(`/corridas/${id}`);
  const board = useApi<any>(`/corridas/${id}/classificacao`);
  const [err, setErr] = useState<string | null>(null);
  const r = q.data;
  const enroll = async () => {
    setErr(null);
    try {
      await api(`/corridas/${id}/inscricao`, { method: 'POST' });
      haptic('success');
      q.reload();
    } catch (e) {
      setErr((e as Error).message);
    }
  };
  const footer = !r ? undefined : r.jaCorri ? (
    <Two>
      <Btn2 label="Classificação" href={`/race/classificacao?id=${id}`} />
      <Btn label="O meu resultado" href={`/race/resultado?id=${id}`} />
    </Two>
  ) : r.estado !== 'aberta' ? (
    <Btn label="Classificação" href={`/race/classificacao?id=${id}`} />
  ) : r.inscrito ? (
    <Btn label="Correr agora · uma tentativa" href={`/race/ao-vivo?id=${id}`} />
  ) : (
    <Btn label="Inscrever-me" onPress={enroll} />
  );
  return (
    <Screen back eyebrow={r ? `Race · ${r.estado === 'aberta' ? closesIn(r.segundosParaFechar) : r.estado === 'por_abrir' ? 'por abrir' : 'terminada'}` : 'Race'} title={r?.nome ?? '…'} footer={footer}>
      {!r ? (
        q.error ? <Problem error={q.error} /> : <Loading />
      ) : (
        <>
          <Up>
            <Stats items={[[`${km(r.distanciaM, 0)} km`, 'Distância'], [String(r.inscritos), r.vagas ? `de ${r.vagas} vagas` : 'Inscritos'], [String(r.jaCorreram), 'Já correram']]} />
          </Up>
          <Up delay={80}>
            <KV rows={[['Janela', `${weekday(r.abre)} ${dayMonth(r.abre)} → ${weekday(r.fecha)} ${dayMonth(r.fecha)}`], ['Organiza', r.organizador], ['Categorias', r.categorias.map(catLabel).join(' · ')], ['A tua marca', r.minhaMarcaS ? dur(r.minhaMarcaS) : 'Ainda sem marca nesta distância']]} />
          </Up>
          <Up delay={160}>
            <Lab>Regras</Lab>
            {r.regras.map((t: string) => (
              <P key={t}>{`· ${t}`}</P>
            ))}
            <P>· Grava com o GPS a partir do botão "Correr agora": a corrida tem de ter pelo menos a distância da prova.</P>
          </Up>
          <Up delay={200}>
            <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
              <Mini label="Inscritos" href={`/race/inscricoes?id=${id}`} />
              <Mini label="Repetição" href={`/race/repeticao?id=${id}`} />
              <Mini label="Partilhar" href={`/race/partilhar?id=${id}`} />
            </View>
          </Up>
          {board.data?.lista?.length ? (
            <Up delay={240}>
              <Lab>Classificação provisória</Lab>
              {board.data.lista.slice(0, 5).map((x: any, i: number) => (
                <Row key={x.atletaId} first={i === 0} left={<Av t={String(x.pos)} me={x.eu} />} title={x.nome} right={<Txt style={T.value}>{dur(x.tempoS)}</Txt>} />
              ))}
            </Up>
          ) : null}
          {err ? <Problem error={err} /> : null}
          <Up delay={280}>
            <Mini label="Partilhar" onPress={() => Share.share({ message: `Corre comigo: ${r.nome} no MUNTU RUN (${km(r.distanciaM, 0)} km, ${closesIn(r.segundosParaFechar)})` }).catch(() => {})} />
          </Up>
        </>
      )}
    </Screen>
  );
}
function RaceCriar() {
  const [nome, setNome] = useState('');
  const [d, setD] = useState(1);
  const [days, setDays] = useState(1);
  const [err, setErr] = useState<string | null>(null);
  const dists = [5000, 10000, 21097];
  const durs = [3, 7, 14];
  const create = async () => {
    setErr(null);
    try {
      const now = new Date();
      const r = await api('/corridas', { method: 'POST', body: { nome: nome.trim(), distanciaM: dists[d], abre: now.toISOString(), fecha: new Date(now.getTime() + durs[days]! * 86_400_000).toISOString(), categorias: ['geral', 'feminino', 'masculino', '40+', 'amigos'] } });
      haptic('success');
      router.replace({ pathname: '/race', params: { id: r.id } });
    } catch (e) {
      setErr((e as Error).message);
    }
  };
  return (
    <Screen back eyebrow="Race" title="Criar corrida" footer={<Btn label="Criar e inscrever-me" disabled={nome.trim().length < 3} onPress={create} />}>
      <Up>
        <Input label="Nome" value={nome} onChangeText={setNome} placeholder="10 km da Marginal" maxLength={60} />
      </Up>
      <Up delay={80} style={{ gap: 6 }}>
        <Lab>Distância</Lab>
        <Seg options={['5 km', '10 km', 'Meia']} value={d} onChange={setD} />
      </Up>
      <Up delay={160} style={{ gap: 6 }}>
        <Lab>Fica aberta</Lab>
        <Seg options={['3 dias', '1 semana', '2 semanas']} value={days} onChange={setDays} />
      </Up>
      <Up delay={240}>
        <P>Abre já. Cada pessoa corre uma vez, onde quiser, dentro da janela. Partilha a página para os amigos se inscreverem.</P>
      </Up>
      {err ? <Problem error={err} /> : null}
    </Screen>
  );
}

/* ═════════════ RC4 · Classificação ═════════════ */
export function RaceClassificacaoScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const race = useApi<any>(`/corridas/${id}`, { refocus: false });
  const cats: string[] = race.data?.categorias ?? ['geral'];
  const [ci, setCi] = useState(0);
  const q = useApi<any>(`/corridas/${id}/classificacao?categoria=${encodeURIComponent(cats[ci] ?? 'geral')}`);
  return (
    <Screen back eyebrow={race.data?.nome ?? 'Race'} title="Classificação">
      {cats.length > 1 ? (
        <Up>
          <Seg options={cats.slice(0, 4).map(catLabel)} value={ci} onChange={setCi} />
        </Up>
      ) : null}
      <Up delay={80}>
        {q.data ? (
          (q.data.lista??[]).length ? (
            (q.data.lista??[]).map((x: any, i: number) => <Row key={x.atletaId} first={i === 0} left={<Av t={String(x.pos)} me={x.eu} />} title={x.nome} sub={race.data ? `${pace(x.tempoS / (race.data.distanciaM / 1000))} /km` : undefined} right={<Txt style={T.value}>{dur(x.tempoS)}</Txt>} href={x.eu ? undefined : `/atleta?id=${x.atletaId}`} />)
          ) : (
            <Empty title="Ainda ninguém correu nesta categoria" />
          )
        ) : q.error ? (
          <Problem error={q.error} />
        ) : (
          <Loading />
        )}
      </Up>
      {q.data?.porCorrer ? <P>{`${q.data.porCorrer} inscrito${q.data.porCorrer > 1 ? 's' : ''} ainda por correr.`}</P> : null}
    </Screen>
  );
}

/* ═════════════ RC5 · Resultado e Race Moments ═════════════ */
export function RaceResultadoScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const race = useApi<any>(`/corridas/${id}`, { refocus: false });
  const q = useApi<any>(`/corridas/${id}/resultado`);
  const r = q.data;
  const said = React.useRef(false);
  React.useEffect(() => {
    if (!r?.posicao || said.current) return;
    said.current = true;
    say([{ chave: 'race-resultado', vars: { pos: Math.min(1000, r.posicao) } }, ...(r.recordePessoal ? [{ chave: 'recorde' }] : [])], { ttl: 30_000 });
  }, [r?.posicao]);
  return (
    <Screen back eyebrow={race.data?.nome ?? 'Race'} title="Resultado" footer={<View style={{ flexDirection: 'row', gap: 8 }}><View style={{ flex: 1 }}><Btn2 label="Partilhar" href={`/race/partilhar?id=${id}`} /></View><View style={{ flex: 1 }}><Btn label="Classificação" href={`/race/classificacao?id=${id}`} /></View></View>}>
      {!r ? (
        q.error ? <Problem error={q.error} /> : <Loading />
      ) : (
        <>
          <Up>
            <Card tone="orange">
              <Lab color={C.ink}>{r.final ? 'Resultado final' : 'Provisório · a corrida ainda está aberta'}</Lab>
              <Big n={`${r.posicao}.º`} unit={`de ${r.de}`} size={80} count={false} />
              <P color={C.ink}>{`${dur(r.tempoS)}${race.data ? ` · ${pace(r.tempoS / (race.data.distanciaM / 1000))} /km` : ''}${r.recordePessoal ? ' · recorde pessoal' : ''}`}</P>
            </Card>
          </Up>
          <Up delay={80}>
            <Lab>Race Moments</Lab>
            {(r.momentos??[]).length ? r.momentos.map((m: any, i: number) => <Row key={i} first={i === 0} left={<Av t={`K${m.km}`} me={m.tipo === 'recorde'} />} title={m.titulo} sub={m.detalhe} />) : <P>Os momentos aparecem quando mais pessoas tiverem corrido.</P>}
          </Up>
          {r.recordePessoal ? (
            <Up delay={160}>
              <Note tone="g">Recorde pessoal nesta distância.</Note>
            </Up>
          ) : null}
        </>
      )}
    </Screen>
  );
}

/* ═════════════ RL1 · Race ao vivo: gravação com GPS, posição enviada a cada 10 s ═════════════ */
export function RaceAoVivoScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <Recorder mode="race" sport="corrida" raceId={id} />;
}

/* ═════════════ SH1 · Shadow: escolher a sombra ═════════════ */
export function ShadowScreen() {
  const ev = useApi<any>('/evolucao');
  const acts = useApi<any[]>('/actividades');
  const feed = useApi<any>('/feed?ambito=amigos');
  const [tab, setTab] = useState(0);
  const [pick, setPick] = useState<string | null>(null);
  const voice = useTreino((x) => x.voice);
  const setVoice = useTreino((x) => x.setVoice);
  const haptics = useTreino((x) => x.haptics);
  const setHaptics = useTreino((x) => x.setHaptics);
  // Três fontes: as tuas marcas, as tuas corridas, as de quem segues. Cada uma vira uma linha escolhível.
  type Opt = { key: string; av: string; t: string; sub: string; secs: number; href: string; cor?: string };
  const marks=Array.isArray(ev.data?.marcas)?ev.data.marcas:Object.entries(ev.data?.marcas??{}).map(([metrica,segundos])=>({metrica,segundos,data:new Date().toISOString()}));
  const opts: Opt[] =
    tab === 0
      ? marks.map((m: any) => ({ key: `m:${m.metrica}`, av: m.metrica.toUpperCase(), t: `${METRIC[m.metrica] ?? m.metrica} · ${dur(m.segundos)}`, sub: `${dayMonth(m.data)} · recorde`, secs: m.segundos, href: `/shadow/ao-vivo?metrica=${m.metrica}` }))
      : tab === 1
        ? (acts.data ?? []).filter((a) => a.desporto === 'corrida' && a.distanciaM >= 1000).slice(0, 6).map((a) => ({ key: a.id, av: `${Math.round(a.distanciaM / 1000)}K`, t: `${km(a.distanciaM, 1)} km · ${dur(a.tempoMovimentoS)}`, sub: when(a.inicio), secs: a.tempoMovimentoS, href: `/shadow/ao-vivo?id=${a.id}` }))
        : (feed.data?.lista ?? []).filter((f: any) => f.desporto === 'corrida' && f.distanciaM >= 1000).slice(0, 6).map((f: any) => ({ key: f.actividadeId, av: initials(f.nome), t: `${first(f.nome)} · ${km(f.distanciaM, 1)} km`, sub: `${when(f.inicio)} · ${dur(f.tempoS)}`, secs: f.tempoS, href: `/shadow/ao-vivo?id=${f.actividadeId}`, cor: f.cor }));
  const source = tab === 0 ? ev : tab === 1 ? acts : feed;
  const chosen = opts.find((o) => o.key === pick) ?? opts[0];
  return (
    <Screen back eyebrow="Sombra · contra quem" title="Escolhe a sombra" footer={<Btn label={chosen ? `Correr contra ${dur(chosen.secs)}` : 'Escolhe uma sombra'} disabled={!chosen} href={chosen?.href} />}>
      <Seg options={['O meu melhor', 'Uma corrida', 'Um amigo']} value={tab} onChange={(i) => (setTab(i), setPick(null))} />
      <View>
        {opts.map((o, i) => (
          <Row key={o.key} first={i === 0} onPress={() => setPick(o.key)} left={<Av t={o.av} color={o.cor} />} title={o.t} sub={o.sub} right={chosen?.key === o.key ? <St t="Escolhida" tone="o" /> : undefined} />
        ))}
        {source.data && !opts.length ? <P>{tab === 0 ? 'Ainda sem marcas: corre 1 km ou mais e volta aqui.' : tab === 1 ? 'Ainda sem corridas com GPS.' : 'Quem segues ainda não correu.'}</P> : null}
        {source.error ? <Problem error={source.error} onRetry={source.reload} /> : !source.data ? <Loading /> : null}
      </View>
      <Lab>Avisos durante a corrida</Lab>
      <View>
        <Toggle title="Voz a cada 500 m" sub="“Estás 8 segundos à frente”" value={voice} onChange={setVoice} />
        <Toggle title="Vibrar quando ficas atrás" value={haptics} onChange={setHaptics} />
      </View>
      <P>A sombra corre exactamente como tu correste nesse dia, metro a metro.</P>
    </Screen>
  );
}

/* ═════════════ SH2 · Ao vivo contra a sombra ═════════════ */
export function ShadowAoVivoScreen() {
  const p = useLocalSearchParams<{ id?: string; metrica?: string }>();
  return <Recorder mode="shadow" sport="corrida" shadowId={p.id} shadowMetric={p.metrica} />;
}

/* ═════════════ SH3 · Resultado contra a sombra ═════════════ */
export function ShadowResultadoScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const q = useApi<any>(id ? `/actividades/${id}` : null);
  const s = q.data?.sombra ?? (lastResult.id === id ? lastResult.data?.sombra : null);
  const place = useApi<any>(q.data?.percurso?.[0] ? `/lugar?lat=${Number(q.data.percurso[0][0]).toFixed(4)}&lng=${Number(q.data.percurso[0][1]).toFixed(4)}` : null, { refocus: false }).data;
  const won = !!s?.venceu;
  const when0 = s?.sombraEm ? dayMonth(s.sombraEm) : 'a sombra';
  const kmEu: number[] = s?.kmEu ?? [];
  const kmSo: number[] = s?.kmSombra ?? [];
  const max = Math.max(1, ...kmEu, ...kmSo);
  const n = Math.min(kmEu.length, kmSo.length, 8);
  return (
    <RunMapPage
      map={q.data?.percurso?.length>1?{route:q.data.percurso.map(toLL),fit:q.data.percurso.map(toLL),center:toLL(q.data.percurso[0])}:undefined}
      back
      eyebrow={`Sombra${place?.zona ? ` · ${place.zona}` : ''}${s ? ` ${km(s.distanciaM, 0)} km` : ''}`}
      title={s ? (won ? 'Venceste a sombra' : 'A sombra ganhou') : 'Resultado'}
      footer={s ? (
        <Two ratio={[1, 1.5]}>
          <Press href={`/sombra/partilhar${id ? `?id=${id}` : ''}`} style={({ hovered }) => ({ height: 50, flexDirection: 'row', gap: 10, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: C.ink, backgroundColor: hovered ? C.sand : 'transparent' })}>
            <Icon name="nodes" size={16} />
            <Text style={T.btn}>Partilhar</Text>
          </Press>
          <Btn label="Desafiar alguém" href={`/sombra/desafiar${id ? `?id=${id}` : ''}`} />
        </Two>
      ) : <Btn label="Escolher uma sombra" href="/shadow" />}
    >
      {!s && !q.data && id ? (
        q.error ? <Problem error={q.error} onRetry={q.reload} /> : <Loading />
      ) : s ? (
        <>
          {/* Cartão com o fantasma, "Hoje vs 12 Out" e a diferença grande. */}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16, backgroundColor: won ? C.accent : C.sand, paddingVertical: 18, paddingHorizontal: 20 }}>
            <Icon name="ghost" size={34} />
            <View style={{ flex: 1, gap: 2 }}>
              <Lab color={C.ink}>{`Hoje vs ${when0}`}</Lab>
              <Text style={{ fontFamily: 'Outfit_300Light', fontSize: 44, lineHeight: 46, color: C.ink, fontVariant: ['tabular-nums'] }}>{`${s.diferencaS >= 0 ? '−' : '+'}${dur(Math.abs(s.diferencaS))}`}</Text>
              <Text style={{ fontFamily: 'Outfit_400Regular', fontSize: 12, color: C.ink }}>{`${dur(s.tempoS)} contra ${dur(s.sombraS)}`}</Text>
            </View>
          </View>
          <View>
            <LiveLine first pos={'H' as any} name="Hoje" me pct={100} value={dur(s.tempoS)} sub={`${pace(s.tempoS / (s.distanciaM / 1000))} /km`} />
            <LiveLine pos={'S' as any} name={`Sombra · ${when0}`} color="#9a958a" pct={Math.min(100, (s.tempoS / s.sombraS) * 100)} value={dur(s.sombraS)} sub={`${pace(s.sombraS / (s.distanciaM / 1000))} /km`} />
          </View>
          {n ? (
            <>
              <Lab>Quilómetro a quilómetro</Lab>
              <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 12, height: 110 }}>
                {Array.from({ length: n }, (_, i) => {
                  const diff = kmEu[i]! - kmSo[i]!;
                  return (
                    <View key={i} style={{ flex: 1, alignItems: 'center', gap: 4 }}>
                      <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 10, color: diff <= 0 ? C.ok : C.bad }}>{`${diff <= 0 ? '−' : '+'}${Math.abs(diff)}s`}</Text>
                      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 3, height: 80 }}>
                        <View style={{ width: 10, height: Math.max(8, (80 * (max - kmEu[i]! + 30)) / (max + 30)), backgroundColor: C.accent }} />
                        <View style={{ width: 10, height: Math.max(8, (80 * (max - kmSo[i]! + 30)) / (max + 30)), backgroundColor: '#bdb8ad' }} />
                      </View>
                      <Lab>{`Km ${i + 1}`}</Lab>
                    </View>
                  );
                })}
              </View>
              <Legend items={[['Hoje', C.accent], ['Sombra', '#bdb8ad']]} />
            </>
          ) : null}
        </>
      ) : (
        <Empty title="Sem resultado de sombra" sub="Escolhe uma sombra e corre contra ela." />
      )}
    </RunMapPage>
  );
}

/* ═════════════ ES1–ES4 · Estafetas ═════════════ */
export function EstafetaScreen() {
  const p = useLocalSearchParams<{ id?: string; criar?: string }>();
  if (p.criar) return <EstafetaCriar />;
  if (p.id) return <EstafetaDetalhe id={p.id} />;
  return <EstafetaLista />;
}
function EstafetaLista() {
  const q = useApi<any[]>('/estafetas');
  return (
    <Screen back eyebrow="Meta da equipa" title="Estafetas" footer={<Btn label="Criar estafeta" href="/estafeta?criar=1" />}>
      <Up>
        <P>Uma meta de quilómetros para 2 a 12 pessoas até uma data. Somam-se os quilómetros válidos que cada pessoa corre.</P>
      </Up>
      {q.data ? (
        q.data.length ? (
          q.data.map((r, i) => (
            <Up key={r.id} delay={i * 40}>
              <Card href={`/estafeta?id=${r.id}`} tone={i === 0 && !r.cumprida ? 'orange' : 'sand'}>
                <Lab color={i === 0 && !r.cumprida ? C.ink : undefined}>{r.pct >= 100 ? 'Meta cumprida' : closesIn(r.segundosAtePrazo)}</Lab>
                <Txt style={{ fontFamily: 'Outfit_500Medium', fontSize: 18 }}>{r.nome}</Txt>
                <Bar pct={Math.min(100, r.pct)} />
                <P color={i === 0 && !r.cumprida ? C.ink : undefined}>{`${km(r.feitosKm * 1000, 1)} de ${r.metaKm} km · ${r.etapas} pessoas`}</P>
              </Card>
            </Up>
          ))
        ) : (
          <Empty title="Sem estafetas" sub="Cria uma com quem segues." />
        )
      ) : q.error ? (
        <Problem error={q.error} onRetry={q.reload} />
      ) : (
        <Loading />
      )}
    </Screen>
  );
}
function EstafetaDetalhe({ id }: { id: string }) {
  const q = useApi<any>(`/estafetas/${id}`);
  const [msg, setMsg] = useState<string | null>(null);
  const r = q.data;
  const me = useSession((x) => x.userId);
  const said = React.useRef(false);
  React.useEffect(() => {
    if (said.current || !r?.aVezDe || r.aVezDe.atletaId !== me) return;
    said.current = true;
    say({ chave: 'estafeta-vez' }, { ttl: 20_000 });
  }, [r?.aVezDe?.atletaId]);
  return (
    <Screen back eyebrow={r ? (r.pct >= 100 ? 'Meta cumprida' : closesIn(r.segundosAtePrazo)) : 'Estafeta'} title={r ? `${km(r.feitosKm * 1000, 1)} de ${r.metaKm} km` : '…'} footer={<Btn label="Correr para a equipa" href="/correr" />}>
      {!r ? (
        q.error ? <Problem error={q.error} /> : <Loading />
      ) : (
        <>
          <Up>
            <Txt style={T.bodyStrong}>{r.nome}</Txt>
            <Bar pct={Math.min(100, r.pct)} />
            {r.aVezDe ? <P>{`A vez de ${first(r.aVezDe.nome ?? r.aVezDe)}`}</P> : null}
          </Up>
          <Up delay={80}>
            <Lab>Contribuição</Lab>
            {(r.contribuicao??[]).map((c: any, i: number) => (
              <Row
                key={c.atletaId}
                first={i === 0}
                left={<Av t={initials(c.nome)} me={c.eu} />}
                title={c.nome}
                sub={`${km(c.km * 1000, 1)} km · ${c.pct}%${c.ritmoSKm ? ` · ${pace(c.ritmoSKm)} /km` : ''}`}
                right={
                  c.eu ? undefined : (
                    <Mini
                      label="Incentivar"
                      onPress={async () => {
                        try {
                          await api(`/estafetas/${id}/incentivar`, { method: 'POST', body: { para: c.atletaId } });
                          haptic('success');
                          setMsg(`Incentivo enviado a ${first(c.nome)}.`);
                        } catch (e) {
                          setMsg((e as Error).message);
                        }
                      }}
                    />
                  )
                }
              />
            ))}
          </Up>
          {msg ? <Note tone="g">{msg}</Note> : null}
        </>
      )}
    </Screen>
  );
}
function EstafetaCriar() {
  const people = useApi<any[]>('/atletas?q=');
  const [nome, setNome] = useState('');
  const [meta, setMeta] = useState('50');
  const [days, setDays] = useState(1);
  const [sel, setSel] = useState<string[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const create = async () => {
    setErr(null);
    try {
      const r = await api('/estafetas', { method: 'POST', body: { nome: nome.trim(), metaKm: Number(meta.replace(',', '.')), prazo: new Date(Date.now() + [3, 7, 14][days]! * 86_400_000).toISOString(), membros: sel } });
      haptic('success');
      router.replace({ pathname: '/estafeta', params: { id: r.id } });
    } catch (e) {
      setErr((e as Error).message);
    }
  };
  const friends = (people.data ?? []).filter((p) => p.segues);
  return (
    <Screen back eyebrow="Estafeta" title="Criar" footer={<Btn label={`Criar · ${sel.length + 1} pessoas`} disabled={nome.trim().length < 3 || !sel.length || !Number.isFinite(Number(meta.replace(',','.'))) || Number(meta.replace(',','.'))<1 || Number(meta.replace(',','.'))>5000} onPress={create} />}>
      <Up>
        <Input label="Nome" value={nome} onChangeText={setNome} placeholder="Estafeta Kanzala" maxLength={60} />
      </Up>
      <Up delay={60}>
        <Two>
          <Input label="Meta (km)" value={meta} onChangeText={setMeta} keyboardType="decimal-pad" />
          <View style={{ gap: 6 }}>
            <Lab>Prazo</Lab>
            <Seg options={['3 d', '1 sem', '2 sem']} value={days} onChange={setDays} />
          </View>
        </Two>
      </Up>
      <Up delay={120}>
        <Lab>{`Com quem (quem segues) · ${sel.length} de 11`}</Lab>
        {people.data ? (
          friends.length ? (
            friends.map((p, i) => {
              const on = sel.includes(p.id);
              return <Row key={p.id} first={i === 0} left={<Av t={initials(p.nome)} color={p.cor} />} title={p.nome} right={<Mini label={on ? 'Na equipa' : 'Juntar'} filled={on} onPress={() => setSel(on ? sel.filter((x) => x !== p.id) : sel.length < 11 ? [...sel, p.id] : sel)} />} />;
            })
          ) : (
            <Empty title="Ainda não segues ninguém" action={<Mini label="Procurar atletas" href="/atleta" />} />
          )
        ) : (
          <Loading />
        )}
      </Up>
      {err ? <Problem error={err} /> : null}
    </Screen>
  );
}

/* ═════════════ CH1 · Chase ═════════════ */
export function ChaseScreen() {
  const p = useLocalSearchParams<{ adversario?: string }>();
  return p.adversario ? <ChaseNovo other={p.adversario} /> : <ChaseLista />;
}
function ChaseLista() {
  const q = useApi<any[]>('/chase');
  const people = useApi<any[]>('/atletas?q=');
  const [responseError,setResponseError]=useState<string|null>(null);
  const respond=async(id:string,aceitar:boolean)=>{setResponseError(null);try{await api(`/chase/${id}/resposta`,{method:'POST',body:{aceitar}});haptic(aceitar?'success':'select');q.reload()}catch(e){setResponseError((e as Error).message)}};
  return (
    <Screen back eyebrow="Perseguição com vantagem" title="Chase">
      <Up>
        <P>Quem é mais rápido persegue; quem é mais lento parte com vantagem. A app calcula a vantagem pelas marcas dos dois. A corrida fica no teu histórico; o resultado automático do Chase ainda não está ligado.</P>
      </Up>
      {responseError?<Problem error={responseError}/>:null}
      <Up delay={80}>
        <Lab>Os teus Chase</Lab>
        {q.data ? (
          q.data.length ? (
            q.data.map((c, i) => (
              <Row
                key={c.id}
                first={i === 0}
                left={<Av t={initials(c.adversario.nome)} color={c.adversario.cor} />}
                title={`${c.papel === 'perseguidor' ? 'Persegues' : 'Foges de'} ${first(c.adversario.nome)} · ${km(c.distanciaM, 0)} km`}
                sub={`Vantagem ${c.vantagem.tipo === 'tempo' ? `${c.vantagem.valor} s` : `${c.vantagem.valor} m`} · hipótese de apanhar ${Math.round(c.hipotesePerseguidor * 100)}% · ${c.estado}`}
                right={c.estado === 'enviado' && c.euRecebi!==false ? (
                  <View style={{ flexDirection: 'row', gap: 6 }}>
                    <Mini label="Não" onPress={() => respond(c.id, false)} />
                    <Mini label="Aceitar" filled onPress={() => respond(c.id, true)} />
                  </View>
                ) : c.estado === 'aceite' ? <Mini label="Preparar corrida" filled href="/nova-corrida" /> : undefined}
              />
            ))
          ) : (
            <P>Ainda sem Chase.</P>
          )
        ) : q.error?<Problem error={q.error} onRetry={q.reload}/>: (
          <Loading />
        )}
      </Up>
      <Up delay={160}>
        <Lab>Desafiar</Lab>
        {(people.data ?? []).filter((x) => x.segues).slice(0, 8).map((x, i) => <Row key={x.id} first={i === 0} left={<Av t={initials(x.nome)} color={x.cor} />} title={x.nome} right={<Mini label="Desafiar" href={`/chase?adversario=${x.id}`} />} />)}
        {people.data && !people.data.some((x) => x.segues) ? <Empty title="Segue alguém para desafiar" action={<Mini label="Procurar atletas" href="/atleta" />} /> : null}
      </Up>
    </Screen>
  );
}
function ChaseNovo({ other }: { other: string }) {
  const [d, setD] = useState(1);
  const dist = [3000, 5000, 10000][d]!;
  const s = useApi<any>(`/chase/sugestao?adversarioId=${other}&distanciaM=${dist}`);
  const [opt, setOpt] = useState(1);
  const [err, setErr] = useState<string | null>(null);
  const o = s.data?.opcoes?.[Math.min(opt, (s.data?.opcoes?.length ?? 1) - 1)];
  const send = async () => {
    setErr(null);
    try {
      await api('/chase', { method: 'POST', body: { adversarioId: other, distanciaM: dist, vantagem: { tipo: o.tipo, valor: o.valor } } });
      haptic('success');
      router.replace('/chase');
    } catch (e) {
      setErr((e as Error).message);
    }
  };
  return (
    <Screen back eyebrow="Chase · novo" title="Perseguição" footer={<Btn label="Enviar desafio" disabled={!o} onPress={send} />}>
      <Up style={{ gap: 6 }}>
        <Lab>Distância</Lab>
        <Seg options={['3 km', '5 km', '10 km']} value={d} onChange={setD} />
      </Up>
      {s.data ? (
        <>
          <Up delay={80}>
            <KV rows={[['Persegue', `${s.data.perseguidor.nome} · prevê ${dur(s.data.perseguidor.previstoS)}`], ['Foge', `${s.data.perseguido.nome} · prevê ${dur(s.data.perseguido.previstoS)}`], ['Vantagem justa', `${s.data.vantagemJustaS} s`]]} />
          </Up>
          <Up delay={160}>
            <Lab>Escolhe a vantagem</Lab>
            {s.data.opcoes.map((x: any, i: number) => (
              <Row key={i} first={i === 0} left={<Av t={x.tipo === 'tempo' ? `${x.valor}s` : `${x.valor}m`} me={i === opt} />} title={x.tipo === 'tempo' ? `${x.valor} s de avanço` : `${x.valor} m de avanço`} sub={`Hipótese de apanhar: ${Math.round(x.hipotesePerseguidor * 100)}%`} onPress={() => setOpt(i)} right={i === opt ? <St t="Escolhida" tone="o" /> : undefined} />
            ))}
          </Up>
        </>
      ) : s.error ? (
        <Problem error={s.error} />
      ) : (
        <Loading />
      )}
      {err ? <Problem error={err} /> : null}
    </Screen>
  );
}

/* ═════════════ RK1 · Rankings ═════════════ */
export function RankingsScreen() {
  const [t, setT] = useState(0);
  const [m, setM] = useState(1);
  const tipos = ['tempo', 'consistencia', 'evolucao', 'equipa'];
  const mets = ['1k', '5k', '10k'];
  const q = useApi<any>(`/rankings?tipo=${tipos[t]}${t === 0 || t === 2 ? `&metrica=${mets[m]}` : ''}`);
  return (
    <Screen back eyebrow={q.data ? `Mês ${q.data.mes} · tu e quem são teus amigos` : 'Rankings'} title="Rankings">
      <Up>
        <Seg options={['Tempo', 'Consistência', 'Evolução', 'Equipa']} value={t} onChange={setT} />
      </Up>
      {t === 0 || t === 2 ? (
        <Up delay={40}>
          <Seg options={['1 km', '5 km', '10 km']} value={m} onChange={setM} />
        </Up>
      ) : null}
      <Up delay={80}>
        {q.data ? (
          (q.data.lista??[]).length ? (
            (q.data.lista??[]).map((x: any, i: number) => <Row key={x.atletaId} first={i === 0} left={<Av t={String(x.pos)} me={x.eu} />} title={x.nome} sub={x.detalhe} right={<Txt style={T.value}>{t === 0 ? dur(x.valor) : t === 2 ? `${x.valor}%` : String(x.valor)}</Txt>} />)
          ) : (
            <Empty title="Ainda sem lugares este mês" sub="Os rankings são entre amigos (quem se segue mutuamente). Segue atletas e pede que te sigam." action={<Mini label="Procurar atletas" href="/atleta" />} />
          )
        ) : q.error ? (
          <Problem error={q.error} onRetry={q.reload} />
        ) : (
          <Loading />
        )}
      </Up>
    </Screen>
  );
}

/* ═════════════ Desafios de corrida patrocinados ═════════════ */
export function PatrocinadoScreen() {
  return (
    <Screen back eyebrow="Marcas e eventos" title="Patrocinados">
      <Up>
        <Card>
          <Icon name="gift" size={28} />
          <Lab>Em breve</Lab>
          <P>Corridas organizadas por marcas, com prémios. As marcas só recebem números agregados (participantes, km), nunca o teu nome ou percurso.</P>
        </Card>
      </Up>
      <Up delay={80}>
        <Row first title="Race" sub="As corridas abertas da comunidade" href="/race" />
        <Row title="Catálogo de recompensas" sub="Troca os teus pontos" href="/recompensas/catalogo" />
      </Up>
    </Screen>
  );
}
