import React, { useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { C, T } from '../theme';
import { GamePeoplePicker as PeoplePicker } from './game-invite-picker';
import { haptic } from '../motion';
import { sound, preloadSounds } from '../sound';
import { Icon, type IconName } from '../brand';
import { ActivityControls, LiveDot, Metric } from '../activity';
import { RealMap } from '../realmap';
import type { TerritoryFC } from '../realmap.types';
import { Back, Btn, Btn2, Card, Chips, Empty, Input, Lab, Loading, Mini, Note, P, Press, Problem, Row, Screen, Seg, St, Stats, Toggle, Two, Txt, Up } from '../ui';
import { Choices, Countdown, Done, IconBox, kz, LiveLine, MEMBER_STATE, Person, Pot, Pulse, SegSimple, ShareScreen, ShareTiles, StepsBar, Summary } from '../kit';
import { useFit } from '../responsive';
import { useHere } from './tabs';
import { api, uuidv7, useSession } from '../lib/api';
import { useApi } from '../lib/query';
import { useTracker } from '../lib/tracker';
import { toLL, LUANDA, type LL } from '../lib/geo';
import { queue, lastResult } from '../lib/pending';
import { createRoom, isRunParticipant, joinRoom, leaveRoom, paidCount, patchMember, patchRoom, sendMessage, useMessages, useRoom, useRooms, type Room } from '../lib/rooms';
import { dayMonth, dur, first, km, pace, weekday, when } from '../lib/fmt';
import { loopKm2, SUG_CORES, SugestaoLista, sugestaoLinhas, toCoords, usePlano, useSugestoes } from '../sugestoes';
import { methodLabel, PayFlow, PayMethods, useQuote, type PayMethod, type PayTarget } from '../pay';
import { useTreino } from '../store';

const fmtKm = (m: number) => `${km(m, m % 1000 ? 1 : 0)} km`;

/* ═════════════ CR1 · Nova corrida ═════════════ */
export function NovaCorridaScreen() {
  const [target, setTarget] = useState(5);
  const here = useHere();
  const acts = useApi<any[]>('/actividades');
  const routes = (acts.data ?? []).filter((a) => a.desporto === 'corrida' && a.distanciaM > 500);
  // Os teus percursos com a distância mais próxima do que queres correr.
  const best = [...routes].sort((a, b) => Math.abs(a.distanciaM / 1000 - target) - Math.abs(b.distanciaM / 1000 - target)).slice(0, 3);
  // Voltas novas pelas ruas à tua volta (API + OpenStreetMap) e, por baixo, os teus percursos já corridos.
  const sug = useSugestoes(here === LUANDA ? null : here, target);
  const vol = sug.data?.sugestoes ?? [];
  const [pick, setPick] = useState(0);
  useEffect(() => setPick(0), [target]);
  const setPlano = usePlano((p) => p.setPlano);
  const nV = vol.length;
  const sel = pick < 0 ? best[-pick - 1] : undefined;
  const selected = pick >= 0 ? vol[pick] : undefined;
  const lines = sugestaoLinhas(vol, selected ? pick : -1);
  const go = () => {
    if (selected) {
      setPlano({ pontos: toCoords(selected), distanciaM: selected.distanciaM, titulo: `Volta ${pick + 1}` });
      router.push(`/percurso?sug=1&alvo=${target}`);
    } else {
      setPlano(null);
      router.push(sel ? `/percurso?id=${sel.id}&alvo=${target}` : `/percurso?alvo=${target}`);
    }
  };
  const me = useApi<any>('/eu', { refocus: false });
  const zona = useApi<any>(here ? `/lugar?lat=${here.latitude.toFixed(4)}&lng=${here.longitude.toFixed(4)}` : null, { refocus: false });
  const [tab, setTab] = useState(0);
  const tabs: { t: string; icon: IconName; go?: string }[] = [
    { t: 'Sugeridos', icon: 'star' },
    { t: 'Desenhar', icon: 'edit', go: '/desenhar-corrida' },
    { t: 'Os meus', icon: 'folder', go: '/percursos' },
  ];
  return (
    <Screen flush footer={<Btn label={selected || sel ? 'Ver percurso' : 'Corrida livre'} onPress={go} />}>
      <View>
        <RealMap key={`m${target}:${nV}`} height={360} center={here ?? LUANDA} zoom={14} me={here === LUANDA ? null : here} route={lines.route} routes={sel ? undefined : lines.routes} fit={sel ? undefined : lines.fit} interactive={false} />
        <Press href="/perto" style={{ position: 'absolute', top: 12, left: 12, flexDirection: 'row', gap: 8, alignItems: 'center', backgroundColor: C.paper, paddingHorizontal: 12, height: 36 }}>
          <Icon name="pin" size={18} />
          <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 11, letterSpacing: 1.32, textTransform: 'uppercase', color: C.ink }}>{`${zona.data?.cidade ?? me.data?.cidade ?? 'Luanda'}${zona.data?.zona ? ` · ${zona.data.zona}` : ''} ▾`}</Text>
        </Press>
      </View>
      <View style={{ paddingHorizontal: 24, paddingVertical: 14, gap: 10 }}>
        <Seg options={['Individual', 'Em grupo']} value={0} onChange={(m) => { if (m) router.push('/corrida-grupo?criar=1'); }} />
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Lab>Quanto queres correr</Lab>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Press onPress={() => setTarget(Math.max(1, target - 1))} accessibilityLabel="Menos 1 km" style={{ width: 34, height: 34, borderWidth: 1, borderColor: C.ink, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={T.value}>−</Text>
            </Press>
            <Txt style={{ fontFamily: 'Outfit_300Light', fontSize: 30, minWidth: 76, textAlign: 'center' }}>{`${target} km`}</Txt>
            <Press onPress={() => setTarget(Math.min(42, target + 1))} accessibilityLabel="Mais 1 km" style={{ width: 34, height: 34, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={[T.value, { color: C.paper }]}>+</Text>
            </Press>
          </View>
        </View>
        {/* .seg com ícones: Sugeridos fica aqui; Desenhar e Os meus abrem as telas deles. */}
        <View style={{ flexDirection: 'row', gap: 4, padding: 4, backgroundColor: C.sand }}>
          {tabs.map((x, i) => (
            <Press key={x.t} feedback="select" onPress={() => (x.go ? router.push(x.go as never) : setTab(i))} style={{ flex: 1, height: 32, flexDirection: 'row', gap: 4, alignItems: 'center', justifyContent: 'center', backgroundColor: tab === i ? C.paper : 'transparent' }}>
              <Icon name={x.icon} size={13} />
              <Text style={T.chip}>{x.t}</Text>
            </Press>
          ))}
        </View>
        {!here ? <P>A procurar a tua posição para sugerir voltas…</P> : here === LUANDA ? <Press href="/permissoes"><Note>Activa a localização para ver percursos próximos. Abrir acessos</Note></Press> : sug.error ? <Note tone="a">{sug.error.message}</Note> : !sug.data ? <Loading label="A desenhar voltas à tua volta" /> : vol.length ? <SugestaoLista list={vol} pick={pick} onPick={setPick} marcas={me.data?.marcas} /> : <Empty title="Percurso livre" sub="Corre por onde quiseres: o GPS desenha o caminho." />}
        {best.length > 0 ? <Lab>Das tuas corridas</Lab> : null}
        {best.map((run, index) => (
          <Row key={run.id} left={<IconBox name="route" />} title={`${km(run.distanciaM, 1)} km · ${dur(run.tempoMovimentoS)}`} sub={when(run.inicio)} right={pick === -index - 1 ? <St t="Escolhido" tone="o" /> : undefined} onPress={() => setPick(-index - 1)} />
        ))}
        <Row left={<IconBox name="edit" />} title="Desenhar com lápis" sub="Traças no mapa · partida, pontos e meta" href="/desenhar-corrida" right={<Icon name="chevron" size={18} />} />
      </View>
    </Screen>
  );
}

/* ═════════════ CR0 · Perto de ti: percursos que começam à tua volta ═════════════ */
const RAIOS = [500, 1000, 3000, 5000];
const RAIO_ZOOM = [15, 14, 13, 12];
export function PertoScreen() {
  const here = useHere();
  const [r, setR] = useState(1);
  const list = useApi<any[]>(here ? `/percursos/perto?lat=${here.latitude.toFixed(5)}&lng=${here.longitude.toFixed(5)}&raio=${RAIOS[r]}` : null);
  const setPlano = usePlano((p) => p.setPlano);
  const routes = list.data ?? [];
  const c = here ?? LUANDA;
  // Raio desenhado por cima do mapa (o mapa fica centrado em ti): metros por píxel no zoom escolhido.
  const mpp = (156543.03 * Math.cos((c.latitude * Math.PI) / 180)) / 2 ** RAIO_ZOOM[r]!;
  const px = Math.min(170, RAIOS[r]! / mpp);
  const label = RAIOS[r]! < 1000 ? `${RAIOS[r]} m` : `${RAIOS[r]! / 1000} km`;
  const open = (x: any, i: number) => {
    setPlano({ pontos: x.pontos.map(([latitude, longitude]: [number, number]) => ({ latitude, longitude })), distanciaM: x.distanciaM, titulo: x.zona ? `Volta de ${x.zona}` : `Volta ${i + 1}` });
    router.push('/percurso?sug=1');
  };
  return (
    <Screen bare flush>
      <View>
        <RealMap key={`r${r}:${routes.length}`} height={380} center={c} zoom={RAIO_ZOOM[r]} me={here === LUANDA ? null : here} routes={routes.slice(0, 3).map((x, i) => ({ coords: x.pontos.map(([latitude, longitude]: [number, number]) => ({ latitude, longitude })), color: SUG_CORES[i]! }))} interactive={false} />
        <View pointerEvents="none" style={{ position: 'absolute', left: '50%', top: 190, width: px * 2, height: px * 2, marginLeft: -px, marginTop: -px, borderRadius: px, backgroundColor: 'rgba(29,28,26,0.16)', borderWidth: 1.5, borderStyle: 'dashed', borderColor: C.ink }} />
        <View pointerEvents="none" style={{ position: 'absolute', left: '50%', top: 190, marginTop: -10, marginLeft: 12, backgroundColor: C.ink, paddingHorizontal: 6, paddingVertical: 4 }}>
          <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 10, letterSpacing: 1, textTransform: 'uppercase', color: C.paper }}>{`${label} à volta · ${here && here !== LUANDA ? 'estás aqui' : 'Luanda'}`}</Text>
        </View>
        <View style={{ position: 'absolute', left: 16, top: 12, backgroundColor: C.paper }}>
          <Back />
        </View>
      </View>
      <View style={{ paddingHorizontal: 24, paddingVertical: 14, gap: 12 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Lab>Percursos à tua volta</Lab>
          {here && here !== LUANDA ? <St t="Localização disponível" tone="g" /> : <St t="Sem GPS" tone="m" />}
        </View>
        <Seg options={['500 m', '1 km', '3 km', '5 km']} value={r} onChange={setR} />
        {list.error ? <Problem error={list.error} onRetry={list.reload} /> : null}
        {!here || (!list.data && !list.error) ? <Loading label="A procurar percursos à tua volta" /> : null}
        <View>
          {routes.map((x, i) => (
            <Press key={x.id} onPress={() => open(x, i)} scaleTo={1} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8, borderTopWidth: 1, borderColor: C.line }}>
              <View style={{ width: 34, height: 6, backgroundColor: SUG_CORES[i % 3] }} />
              <View style={{ flex: 1, gap: 2 }}>
                <Txt style={{ fontFamily: 'Outfit_500Medium', fontSize: 14 }}>{`${km(x.distanciaM, 1)} km`}</Txt>
                <Text style={{ fontFamily: 'Outfit_400Regular', fontSize: 12, color: C.muted }}>{x.aM < 100 ? 'A 0 m · começa aqui' : `A ${x.aM} m${x.zona ? ` · ${x.zona}` : ''}`}</Text>
              </View>
            </Press>
          ))}
        </View>
        {list.data && !routes.length ? <Empty title={`Nenhum percurso a ${label}`} sub="Alarga o raio ou desenha a tua volta no Correr." /> : null}
      </View>
    </Screen>
  );
}

/* ═════════════ CR2 · Percurso sugerido ═════════════ */
export function PercursoScreen() {
  const { id, alvo, sug } = useLocalSearchParams<{ id?: string; alvo?: string; sug?: string }>();
  const a = useApi<any>(id ? `/actividades/${id}` : null);
  const plano = usePlano((p) => p.plano);
  const here = useHere();
  const voz = useTreino((s) => s.voice);
  const setVoz = useTreino((s) => s.setVoice);
  const setPlano = usePlano((p) => p.setPlano);
  const [sombra, setSombra] = useState(!!id);
  const route = sug && plano ? plano.pontos : ((a.data?.percurso ?? []).map(toLL) as LL[]);
  const d = a.data;
  const me = useApi<any>('/eu', { refocus: false });
  const start = route[0];
  const place = useApi<any>(start ? `/lugar?lat=${start.latitude.toFixed(4)}&lng=${start.longitude.toFixed(4)}` : null, { refocus: false }).data;
  const target = Math.max(1, Math.min(42, Math.round(Number(alvo) || 5)));
  const distM = d ? d.distanciaM : sug && plano ? plano.distanciaM : target * 1000;
  const end = route[route.length - 1];
  // A pré-visualização usa o mesmo limite de fecho que o gravador.
  const closed = !!(start && end && distM >= 800 && route.length > 8 && Math.hypot((start.latitude - end.latitude) * 110_540, (start.longitude - end.longitude) * 111_320 * Math.cos(start.latitude * Math.PI / 180)) <= 50);
  const area = closed ? loopKm2(route.map((p) => [p.latitude, p.longitude] as [number, number])) : 0;
  const fill: TerritoryFC | null = closed ? { type: 'FeatureCollection', features: [{ type: 'Feature', properties: { atletaId: 'eu', nome: 'Tu', cor: C.accent, eu: true, km2: area }, geometry: { type: 'MultiPolygon', coordinates: [[route.map((p) => [p.longitude, p.latitude])]] } }] } : null;
  const metric = Math.abs(distM - 5000) < 600 ? '5k' : Math.abs(distM - 10000) < 800 ? '10k' : null;
  const rec = metric ? me.data?.marcas?.[metric] : undefined;
  const paceS = me.data?.marcas?.['5k'] ? me.data.marcas['5k'] / 5 : 360;
  const fromMe = start && here ? Math.hypot((start.latitude - here.latitude) * 110_540, (start.longitude - here.longitude) * 111_320) : 0;
  const name = d ? `O teu percurso de ${when(d.inicio)}` : place?.zona ? `${closed ? 'Círculo' : 'Percurso'} ${['Ilha', 'Marginal'].includes(place.zona) ? 'da' : 'do'} ${place.zona}` : sug && plano ? plano.titulo : `Percurso livre · objectivo ${target} km`;
  if (id && !d) return <Screen back title="Percurso">{a.error ? <Problem error={a.error} onRetry={a.reload} /> : <Loading />}</Screen>;
  if (sug && !plano) return <Screen back title="Percurso"><Empty title="Escolhe o percurso de novo" action={<Mini label="Percursos" href="/percursos" />} /></Screen>;
  const go = () => {
    const params: string[] = [];
    if (route.length > 1) {
      setPlano({ pontos: route, distanciaM: distM, titulo: name });
      params.push('plano=1');
    }
    if (sombra && (id || (metric && rec))) {
      params.push('modo=shadow', id ? `sombra=${encodeURIComponent(id)}` : `metrica=${metric}`);
    }
    router.push(params.length ? `/correr?${params.join('&')}` : '/correr');
  };
  return (
    <Screen flush footer={<Two ratio={[1, 1.5]}><Btn2 label="Outro" onPress={() => router.canGoBack() ? router.back() : router.replace('/nova-corrida')} /><Btn label="Começar" onPress={go} /></Two>}>
      <RealMap height={330} route={route} fit={route.length ? route : undefined} territory={fill} center={here ?? LUANDA} me={here === LUANDA ? null : here} start={start} interactive={false} />
      <View style={{ paddingHorizontal: 24, paddingVertical: 14, gap: 12 }}>
        <Up style={{ gap: 6 }}>
          <Lab>{name}</Lab>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
            <Txt style={{ fontFamily: 'Outfit_300Light', fontSize: 56, lineHeight: 56 }}>{km(distM, 1)}</Txt>
            <Lab>km</Lab>
            <View style={{ flex: 1 }} />
            {closed ? <St t="Fecha círculo" tone="o" /> : null}
          </View>
        </Up>
        <Up delay={60}>
          <Stats items={d ? [[`~${Math.round(d.tempoMovimentoS / 60)} min`, 'Ao teu ritmo'], [pace(d.ritmoSKm), 'Ritmo'], [d.fcMedia ? String(d.fcMedia) : '–', 'FC média']] : route.length ? [[`~${Math.round(((distM / 1000) * paceS) / 60)} min`, 'Ao teu ritmo'], [closed ? `${String(Math.round(area * 100) / 100).replace('.', ',')} km²` : '–', 'Território'], [fromMe < 100 ? 'Aqui' : `${Math.round(fromMe / 50) * 50} m`, 'Partida']] : [['GPS', 'Desenha o caminho'], ['Cada km', 'Aviso e som'], ['Sem rede', 'Guarda e envia']]} />
        </Up>
        <Up delay={120}>
          <Toggle title="Voz a cada quilómetro" sub="Avisos de ritmo e distância" value={voz} onChange={setVoz} />
          {id || rec ? <Toggle title="Correr contra a minha sombra" sub={d ? `O teu tempo neste percurso: ${dur(d.tempoMovimentoS)}` : rec ? `A tua melhor marca · ${dur(rec)}` : '…'} value={sombra} onChange={setSombra} /> : null}
        </Up>
      </View>
    </Screen>
  );
}

/* ═════════════ CR5 · Partilhar corrida (e TT7, a partir de uma actividade) ═════════════ */
export function PartilharCorridaScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const a = useApi<any>(`/actividades/${id}`);
  const me = useApi<any>('/eu');
  const inv = useApi<any>('/convites/meu');
  const d = a.data;
  const route = (d?.percurso ?? []).map(toLL) as LL[];
  if (!d) return <Screen back eyebrow="Partilhar" title="Partilhar">{a.error ? <Problem error={a.error} /> : <Loading />}</Screen>;
  return (
    <ShareScreen kicker={`Corrida · ${me.data?.cidade ?? 'Luanda'}`} title={`${first(me.data?.nome ?? 'Eu')} correu ${km(d.distanciaM, 1)} km em ${dur(d.tempoMovimentoS)}`} sub={`${pace(d.ritmoSKm)} /km · ${when(d.inicio)}`} foot={inv.data?.link?.replace('https://', '')} link={inv.data?.link} publishHref={d.atletaId===me.data?.id?`/publicar?tipo=foto&actividadeId=${encodeURIComponent(id)}&publico=1`:undefined}>
      {route.length ? <RealMap height={150} dark route={route} fit={route} interactive={false} /> : undefined}
    </ShareScreen>
  );
}

/* ═════════════ CG · Corrida em grupo: lista, criar, sala, convite, pagar, ao vivo, chegada ═════════════ */
export function CorridaGrupoScreen() {
  const p = useLocalSearchParams<{ id?: string; criar?: string; grupo?: string }>();
  if (p.criar) return <CorridaGrupoCriar grupoId={p.grupo} />;
  if (p.id) return <CorridaGrupoSala id={p.id} />;
  return <CorridaGrupoLista />;
}

function CorridaGrupoLista() {
  const list = useRooms('corrida-grupo');
  return (
    <Screen back eyebrow="Convites e salas" title="Em grupo" footer={<Btn label="Nova corrida em grupo" href="/corrida-grupo?criar=1" />}>
      {list.error ? <Problem error={list.error} onRetry={list.reload} /> : null}
      {(list.data ?? []).map((r, i) => (
        <Up key={r.id} delay={Math.min(i * 40, 200)}>
          <Card tone={r.estado === 'a_decorrer' ? 'orange' : r.euEstado === 'convidado' ? 'ink' : 'sand'} href={`/corrida-grupo?id=${r.id}`}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Lab color={r.estado === 'a_decorrer' ? C.ink : r.euEstado === 'convidado' ? C.accent : undefined}>{r.estado === 'a_decorrer' ? 'Ao vivo agora' : r.euEstado === 'convidado' ? 'Convidaram-te' : r.estado === 'terminada' ? 'Terminada' : r.comeca ? `${weekday(r.comeca)} ${dayMonth(r.comeca)} · ${new Date(r.comeca).toTimeString().slice(0, 5)}` : 'Aberta'}</Lab>
              {r.dados.valorKz ? <Lab color={r.estado === 'a_decorrer' ? C.ink : undefined}>{`${kz(r.dados.valorKz)} por pessoa`}</Lab> : null}
            </View>
            <Txt style={{ fontFamily: 'Outfit_500Medium', fontSize: 18 }}>{r.titulo}</Txt>
            <P>{`${r.dados.distanciaM ? fmtKm(r.dados.distanciaM) : 'Distância livre'} · ${r.participantes} na sala · ${r.dados.sitio === 'cidades' ? 'cada um na sua cidade' : r.dados.local || 'mesmo sítio'}`}</P>
          </Card>
        </Up>
      ))}
      {list.data && !list.data.length ? <Empty title="Ainda sem corridas em grupo" sub="Cria uma, convida os amigos e corram juntos, no mesmo sítio ou cada um na sua cidade." /> : null}
      {!list.data && !list.error ? <Loading /> : null}
    </Screen>
  );
}

const STEPS = ['Detalhes', 'Percurso', 'Convites'];
const PRICES = [0, 1000, 2000, 5000];
function CorridaGrupoCriar({ grupoId }: { grupoId?: string }) {
  const [step, setStep] = useState(0);
  const [nome, setNome] = useState('');
  const [dia, setDia] = useState(1);
  const [hora, setHora] = useState('06:00');
  const [sitio, setSitio] = useState(0);
  const [preco, setPreco] = useState(0);
  const [outro, setOutro] = useState('');
  const [dist, setDist] = useState(5);
  const [local, setLocal] = useState('');
  const [quem, setQuem] = useState<string[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const here = useHere();
  const groups = useApi<any[]>('/grupos');
  // Percurso do grupo: uma volta pelas ruas a partir de onde estás (só quando correm no mesmo sítio).
  const sug = useSugestoes(step >= 1 && !sitio && here !== LUANDA ? here : null, dist);
  const vol = sug.data?.sugestoes ?? [];
  const [vpick, setVpick] = useState(0);
  useEffect(() => setVpick(0), [dist]);
  const lines = sugestaoLinhas(vol, vpick);
  const percurso = !sitio && vol[vpick] ? vol[vpick]!.pontos.filter((_, i, all) => i % Math.ceil(all.length / 150) === 0 || i === all.length - 1) : null;
  const [grp, setGrp] = useState<string | undefined>(grupoId);
  const days = Array.from({ length: 7 }, (_, i) => new Date(Date.now() + i * 86_400_000));
  const valor = preco === 4 ? Number(outro.replace(/\D/g, '')) || 0 : PRICES[preco]!;
  const when0 = () => {
    const d = new Date(days[dia]!);
    const [h, m] = hora.split(':').map((x) => Number(x) || 0);
    d.setHours(h ?? 6, m ?? 0, 0, 0);
    return d;
  };
  const create = async () => {
    setBusy(true);
    setErr(null);
    try {
      const r = await createRoom({ tipo: 'corrida-grupo', titulo: nome.trim(), comeca: when0().toISOString(), grupoId: grp, visibilidade: grp ? 'grupo' : 'convite', convidados: quem, dados: { distanciaM: dist * 1000, sitio: sitio ? 'cidades' : 'mesmo', local: local.trim(), partida: !sitio && here && here !== LUANDA ? [here.latitude, here.longitude] : null, percurso, valorKz: valor, taxa: 0.1 } });
      if (grp) await sendMessage(`grupo:${grp}`, { tipo: 'treino', texto: `${nome.trim()} · ${weekday(when0())} ${dayMonth(when0())} ${hora}`, dados: { salaId: r.id, detalhe: `${dist} km · ${local.trim() || 'mesmo sítio'}` } }).catch(() => {});
      haptic('success');
      router.replace(`/corrida-grupo?id=${r.id}`);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const footer = step === 0 ? <Btn label="Percurso" disabled={nome.trim().length < 3} onPress={() => setStep(1)} /> : step === 1 ? <Btn label="Convidar pessoas" onPress={() => setStep(2)} /> : <Btn label={busy ? 'A abrir…' : `Abrir sala${quem.length ? ` · ${quem.length} convite${quem.length > 1 ? 's' : ''}` : ''}`} disabled={busy} onPress={create} />;
  return (
    <Screen back={step ? () => setStep(step - 1) : true} eyebrow={step === 2 ? `${nome} · ${valor ? `${kz(valor)} por pessoa` : 'grátis'}` : 'Em grupo · nova sala'} title={['Nova corrida', 'Percurso', 'Convidar'][step]} footer={footer}>
      <StepsBar steps={STEPS} at={step} />
      {step === 0 ? (
        <>
          <Input label="Nome" value={nome} onChangeText={setNome} placeholder="Marginal das 6" maxLength={60} />
          <Lab>Dia</Lab>
          <Chips options={days.map((d, i) => (i === 0 ? 'Hoje' : i === 1 ? 'Amanhã' : `${weekday(d).slice(0, 3)} ${d.getDate()}`))} value={[dia]} onChange={(v) => setDia(v[0] ?? 0)} />
          <Input label="Hora" value={hora} onChangeText={setHora} placeholder="06:00" maxLength={5} keyboardType="numbers-and-punctuation" />
          <Seg options={['Mesmo sítio', 'Cada um na sua cidade']} value={sitio} onChange={setSitio} />
          <Lab>Valor por pessoa · opcional</Lab>
          <Chips options={['Grátis', '1 000 Kz', '2 000 Kz', '5 000 Kz', 'Outro']} value={[preco]} onChange={(v) => setPreco(v[0] ?? 0)} />
          {preco === 4 ? <Input label="Outro valor" value={outro} onChangeText={setOutro} keyboardType="number-pad" /> : null}
          {(groups.data ?? []).length ? (
            <>
              <Lab>Do grupo</Lab>
              <Chips options={['Nenhum', ...groups.data!.filter((g) => g.estado === 'activo').map((g) => g.nome)]} value={[grp ? 1 + groups.data!.filter((g) => g.estado === 'activo').findIndex((g) => g.id === grp) : 0]} onChange={(v) => setGrp(v[0] ? groups.data!.filter((g) => g.estado === 'activo')[v[0] - 1]?.id : undefined)} />
            </>
          ) : null}
          {valor ? (
            <Card>
              <Lab>Como funciona a bolsa</Lab>
              <P>{`Cada um paga ${kz(valor)} para correr. A soma vai para quem ganhar, menos 10% de taxa. Quem organiza confirma os pagamentos na sala.`}</P>
            </Card>
          ) : null}
        </>
      ) : step === 1 ? (
        <>
          <RealMap key={`g${dist}:${vol.length}:${sitio}`} height={240} center={here ?? LUANDA} zoom={15} me={here === LUANDA ? null : here} start={sitio || here === LUANDA ? null : here} route={sitio ? undefined : lines.route} routes={sitio ? undefined : lines.routes} fit={sitio ? undefined : lines.fit} />
          <Lab>{sitio ? 'Cada um corre na sua cidade' : here === LUANDA ? 'Escolhe um ponto de encontro' : 'Partida na tua posição actual'}</Lab>
          {!sitio ? <Input label="Ponto de encontro" value={local} onChangeText={setLocal} placeholder="Belas Shopping" maxLength={50} /> : null}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Lab style={{ flex: 1 }}>Distância</Lab>
            <Mini label="−" onPress={() => setDist(Math.max(1, dist - 1))} />
            <Txt style={{ fontFamily: 'Outfit_300Light', fontSize: 28, minWidth: 80, textAlign: 'center' }}>{`${dist} km`}</Txt>
            <Mini label="+" filled onPress={() => setDist(Math.min(42, dist + 1))} />
          </View>
          {!sitio ? (
            <>
              <Lab>Percurso do grupo · voltas pelas ruas</Lab>
              {!here ? <P>A procurar a tua posição…</P> : here === LUANDA ? <P>Sem localização disponível. O grupo pode combinar o percurso na sala.</P> : sug.error ? <Note tone="a">{sug.error.message}</Note> : !sug.data ? <Loading label="A desenhar voltas" /> : <SugestaoLista list={vol} pick={vpick} onPick={setVpick} />}
            </>
          ) : null}
          <Note>Ganha quem chegar primeiro aos {dist} km. Cada um grava com o GPS do telefone; a app junta todos na mesma classificação ao vivo.</Note>
        </>
      ) : (
        <>
          <ShareTiles text={`Corre comigo: ${nome} no MUNTU RUN (${dist} km, ${weekday(when0())} ${dayMonth(when0())} ${hora})`} />
          <PeoplePicker value={quem} onChange={setQuem} />
          <P>Quem aceitar entra na sala de espera. Vê o percurso, conversa e{valor ? ' paga para correr' : ' fica pronto para correr'}.</P>
        </>
      )}
      {err ? <Problem error={err} /> : null}
    </Screen>
  );
}

function CorridaGrupoSala({ id }: { id: string }) {
  const q = useRoom(id, 5000);
  const r = q.data;
  if (!r) return <Screen back eyebrow="Corrida em grupo" title="…">{q.error ? <Problem error={q.error} onRetry={q.reload} /> : <Loading />}</Screen>;
  if (!isGroupRun(r) || r.estado === 'cancelada') return <Screen back title="Em grupo"><Empty title="Corrida indisponível" action={<Mini label="Outras corridas" href="/corrida-grupo" />} /></Screen>;
  if (r.estado === 'terminada') return <Chegada r={r} />;
  if (r.eu?.estado === 'convidado') return <ConviteRecebido r={r} reload={q.reload} />;
  return <SalaEspera r={r} reload={q.reload} />;
}

/** CG2 · Convite recebido. */
function ConviteRecebido({ r, reload }: { r: Room; reload: () => void }) {
  const owner = r.membros.find((m) => m.papel === 'organizador');
  const paid = paidCount(r);
  const n = r.membros.filter((m) => !['recusado', 'saiu'].includes(m.estado)).length;
  const valor = r.dados.valorKz ?? 0;
  const [err, setErr] = useState<string | null>(null);
  const accept = async () => {
    try {
      await joinRoom(r.id);
      haptic('success');
      if (valor) router.push(`/pagar?id=${r.id}`);
      reload();
    } catch (e) {
      setErr((e as Error).message);
    }
  };
  return (
    <Screen flush footer={<Two><Btn2 label="Recusar" onPress={async () => (await leaveRoom(r.id, true).catch(() => {}), router.back())} /><Btn label={valor ? `Pagar ${kz(valor)} e entrar` : 'Aceitar e entrar'} onPress={accept} /></Two>}>
      <RoomMap r={r} height={200} />
      <View style={{ paddingHorizontal: 24, paddingVertical: 14, gap: 12 }}>
        <Up>
          <Person first name={`${owner ? `${first(owner.nome)} convidou-te` : 'Convite'}`} color={owner?.cor} photo={owner?.foto} sub={r.titulo} />
          <Txt style={T.h3}>{`${r.titulo} · ${r.dados.distanciaM ? fmtKm(r.dados.distanciaM) : 'livre'}`}</Txt>
          <P>{`${r.comeca ? `${weekday(r.comeca)} ${dayMonth(r.comeca)} · ${new Date(r.comeca).toTimeString().slice(0, 5)}` : ''}${r.dados.local ? ` · ${r.dados.local}` : ''}`}</P>
        </Up>
        {valor ? (
          <Up delay={80}>
            <Pot value={paid * valor * 0.9} of={n * valor * 0.9} paid={paid} total={n} />
          </Up>
        ) : null}
        {valor ? <Note tone="a">Só corre quem pagar. Quem não pagar fica na sala. Se alguém sair, a bolsa diminui. Podes pagar por outro participante.</Note> : null}
        {err ? <Problem error={err} /> : null}
      </View>
    </Screen>
  );
}

function RoomMap({ r, height }: { r: Room; height: number }) {
  const here = useHere();
  const start = Array.isArray(r.dados.partida) ? { latitude: r.dados.partida[0], longitude: r.dados.partida[1] } : null;
  const route = Array.isArray(r.dados.percurso) && r.dados.percurso.length > 1 ? toCoords({ pontos: r.dados.percurso }) : undefined;
  return <RealMap height={height} center={start ?? here ?? LUANDA} zoom={15} start={start} me={here === LUANDA ? null : here} route={route} fit={route} interactive={false} />;
}

/** CG1 · Sala de espera (quem organiza e quem participa). */
function SalaEspera({ r, reload }: { r: Room; reload: () => void }) {
  const valor = r.dados.valorKz ?? 0;
  const members = r.membros.filter((m) => !['recusado', 'saiu'].includes(m.estado));
  const paid = paidCount(r);
  const ready = valor ? paid : members.filter((m) => m.estado !== 'convidado').length;
  const msgs = useMessages(`sala:${r.id}`, 6000);
  const last = (msgs.data ?? []).slice(-1)[0];
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);
  const start = async () => {
    if (starting) return;
    setStarting(true);
    setStartError(null);
    try {
      await patchRoom(r.id, { estado: 'a_decorrer', dados: { inicioEm: new Date(Date.now() + 5000).toISOString() } });
      reload();
    } catch (e) {
      setStartError((e as Error).message);
    } finally {
      setStarting(false);
    }
  };
  useEffect(() => {
    if (r.estado === 'a_decorrer' && canRunGroup(r)) router.replace(`/corrida-grupo-ao-vivo?id=${r.id}`);
  }, [r.estado, r.eu?.estado, r.id]);
  const confirm = async (atleta: string) => {
    await patchMember(r.id, atleta, { estado: 'pago' }).catch(() => {});
    haptic('success');
    reload();
  };
  return (
    <Screen
      back
      eyebrow={`${r.comeca ? `${weekday(r.comeca)} ${dayMonth(r.comeca)} · ${new Date(r.comeca).toTimeString().slice(0, 5)}` : 'Sala de espera'}${r.dados.distanciaM ? ` · ${fmtKm(r.dados.distanciaM)}` : ''}`}
      title={r.titulo}
      footer={
        r.estado === 'a_decorrer' ? (
          <Btn label="Entrar na corrida" disabled={!canRunGroup(r)} href={`/corrida-grupo-ao-vivo?id=${r.id}`} />
        ) : r.gerir ? (
          <Two>
            <Btn2 label="Convidar" href={`/sala-convidar?id=${r.id}`} />
            <Btn label={`Iniciar · ${ready} ${valor ? 'pagaram' : 'prontos'}`} disabled={!ready || starting} onPress={start} />
          </Two>
        ) : valor && r.eu?.estado !== 'pago' ? (
          <Two>
            <Btn2 label="Sair" onPress={async () => (await leaveRoom(r.id).catch(() => {}), router.back())} />
            <Btn label={`Pagar ${kz(valor)}`} href={`/pagar?id=${r.id}`} />
          </Two>
        ) : (
          <Two>
            <Btn2 label="Sair" onPress={async () => (await leaveRoom(r.id).catch(() => {}), router.back())} />
            <Btn label="Confirmar presença" disabled={r.eu?.estado === 'pronto'} onPress={async () => (r.eu ? (await patchMember(r.id, r.membros.find((m) => m.eu)!.atletaId, { estado: valor ? 'pago' : 'pronto' }).catch(() => {}), reload()) : (await joinRoom(r.id).catch(() => {}), reload()))} />
          </Two>
        )
      }
    >
      {startError ? <Problem error={startError} /> : null}
      {r.estado === 'a_decorrer' && !canRunGroup(r) ? <Note>A corrida já começou. Só os participantes confirmados podem entrar.</Note> : null}
      {valor ? (
        <Up>
          <Pot value={paid * valor * 0.9} of={members.length * valor * 0.9} paid={paid} total={members.length} />
        </Up>
      ) : null}
      <Up delay={60}>
        {members.map((m, i) => {
          const st = valor ? (m.estado === 'pago' || m.estado === 'pronto' ? ['Pago', 'g'] : m.estado === 'convidado' ? ['Convidado', 'm'] : ['Por pagar', 'a']) : m.estado === 'pronto' || m.papel === 'organizador' ? ['Pronto', 'g'] : MEMBER_STATE[m.estado] ?? ['', 'm'];
          return (
            <Person
              key={m.atletaId}
              first={i === 0}
              name={`${m.eu ? 'Tu' : m.nome}${m.papel === 'organizador' ? ' · organiza' : ''}`}
              color={m.cor}
              photo={m.foto}
              me={m.eu}
              sub={m.dados.declarou && m.estado !== 'pago' ? 'Diz que já pagou' : m.dados.pagoPor ? `Pago por ${m.dados.pagoPor}` : undefined}
              status={st[0]}
              tone={st[1] as never}
              right={r.gerir && valor && m.estado !== 'pago' && m.estado !== 'convidado' ? <Mini label="Confirmar" filled onPress={() => confirm(m.atletaId)} /> : !r.gerir && valor && !m.eu && m.estado === 'inscrito' ? <Mini label="Pagar por" href={`/pagar?id=${r.id}&por=${m.atletaId}`} /> : null}
            />
          );
        })}
      </Up>
      <Up delay={120}>
        <Card href={`/sala-chat?id=${r.id}`}>
          <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
            <Icon name="message" size={20} />
            <View style={{ flex: 1 }}>
              <Txt style={T.bodyStrong} numberOfLines={1}>{last ? `${last.eu ? 'Tu' : first(last.nome)}: "${last.texto}"` : 'Conversa da sala'}</Txt>
              <Text style={[T.tab, { color: C.muted }]}>{`Chat · ${members.length} na sala`}</Text>
            </View>
            <Icon name="chevron" size={16} color={C.muted} />
          </View>
        </Card>
      </Up>
      {valor ? <Note tone="a">Só corre quem pagar. Quem não pagar fica na sala. Se alguém sair, a bolsa diminui. Podes pagar por outro participante.</Note> : <Note>Quando quem organiza carregar em Iniciar, todos vêem a contagem e começam ao mesmo tempo.</Note>}
    </Screen>
  );
}

/** CG8 · Pagar para correr e CG8b · Pagamento confirmado. */
/* ═════════════ CG8 · Pagar para correr (CG8·X/R/C · Express, referência, carteira) ═════════════ */
export function PagarScreen() {
  const { id, por } = useLocalSearchParams<{ id: string; por?: string }>();
  const q = useRoom(id);
  const [who, setWho] = useState(por ? 1 : 0);
  const [other, setOther] = useState<string | undefined>(por);
  const [m, setM] = useState<PayMethod>('carteira');
  const [open, setOpen] = useState(false);
  const r = q.data;
  const unpaid = (r?.membros ?? []).filter((x) => !x.eu && ['inscrito', 'convidado', 'aceite'].includes(x.estado));
  const target = who ? r?.membros.find((x) => x.atletaId === (other ?? unpaid[0]?.atletaId)) : r?.membros.find((x) => x.eu);
  const t: PayTarget | null = r && target ? { para: 'sala', alvo: r.id, extra: who ? { por: [target.atletaId] } : {} } : null;
  const { q: quote } = useQuote(t);
  if (!r) return <Screen back eyebrow="Pagar" title="Pagar">{q.error ? <Problem error={q.error} /> : <Loading />}</Screen>;
  const valor = r.dados.valorKz ?? r.dados.entradaKz ?? 0;
  return (
    <Screen back eyebrow={r.titulo} title={`Pagar ${kz(valor)}`} footer={<Btn label={`Pagar ${kz(valor)} · ${methodLabel(m, quote)}`} disabled={!target} onPress={() => setOpen(true)} />}>
      <SegSimple options={['Por mim', 'Por outro']} value={who} onChange={setWho} />
      {who ? (
        unpaid.length ? (
          unpaid.map((x, i) => <Person key={x.atletaId} first={i === 0} name={x.nome} color={x.cor} photo={x.foto} status="Por pagar" tone="a" right={<Mini label={target?.atletaId === x.atletaId ? 'Escolhido' : 'Pagar por'} filled={target?.atletaId === x.atletaId} onPress={() => setOther(x.atletaId)} />} />)
        ) : (
          <P>Já pagaram todos.</P>
        )
      ) : null}
      <Lab>Como pagar</Lab>
      <PayMethods q={quote} value={m} onChange={setM} />
      <Note>O valor fica cativo até ao fim da corrida. Se for anulada, é devolvido sem taxa.</Note>
      <PayFlow open={open} target={t} titulo={`Corrida · ${r.titulo}`} method={m} onClose={() => setOpen(false)} onPaid={() => router.replace(`/corrida-grupo?id=${r.id}`)} note="Fica cativo até ao fim. Se for anulado, volta para aqui sem taxa." />
    </Screen>
  );
}

/** Convidar mais pessoas para uma sala (CG0c depois de criada, DV4, FG…). */
export function SalaConvidarScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useRoom(id);
  const [quem, setQuem] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [inviteError,setInviteError]=useState<string|null>(null);
  const r = q.data;
  const send = async () => {
    if (busy || !quem.length) return;
    setBusy(true);setInviteError(null);
    try {
      await api(`/salas/${id}/convidar`, { method: 'POST', body: { atletas: quem } });
      haptic('success');router.back();
    } catch (e) {setInviteError((e as Error).message);} finally {setBusy(false);}
  };
  return (
    <Screen back eyebrow={r?.titulo ?? 'Sala'} title="Convidar" footer={<Btn label={busy ? 'A enviar…' : `Enviar ${quem.length} convite${quem.length === 1 ? '' : 's'}`} disabled={!quem.length || busy || !r} onPress={send} />}>
      <ShareTiles text={r ? `Entra na sala ${r.titulo} no MUNTU RUN` : ''} />
      <PeoplePicker value={quem} onChange={setQuem} />
      {inviteError?<Problem error={inviteError}/>:null}
    </Screen>
  );
}

/* ═════════════ Corrida ao vivo numa sala (CG2b, CG3, CG4, CG7) ═════════════ */

/** Grava com o GPS, envia o progresso para a sala a cada 5 s e mostra os outros ao vivo. */
export function useLiveRoom(id: string, target?: number) {
  const tr = useTracker();
  const q = useRoom(id, 4000);
  const trRef = useRef(tr);
  trRef.current = tr;
  const me = useSession((s) => s.userId);
  useEffect(() => {
    tr.warmUp();
    preloadSounds();
  }, []);
  useEffect(() => {
    if (tr.state === 'idle' || !me) return;
    const tick = () => patchMember(id, me, { dados: { distanciaM: Math.round(trRef.current.distM), tempoS: trRef.current.movingS, ritmo: trRef.current.avgPace ?? null, em: new Date().toISOString(), pausado: trRef.current.state === 'paused', terminou: target ? trRef.current.distM >= target : false } }).catch(() => {});
    tick();
    const t = setInterval(tick, 5000);
    return () => clearInterval(t);
  }, [tr.state === 'idle', me]);
  const board = (q.data?.membros ?? [])
    .filter((m) => m.estado !== 'recusado' && m.estado !== 'saiu' && m.estado !== 'convidado')
    .map((m) => ({ ...m, d: m.eu ? tr.distM : Number(m.dados.distanciaM) || 0, t: m.eu ? tr.movingS : Number(m.dados.tempoS) || 0 }))
    .sort((a, b) => (a.dados.chegadaS && b.dados.chegadaS ? a.dados.chegadaS - b.dados.chegadaS : b.d - a.d));
  return { tr, room: q, board };
}

/** Guarda a actividade e regista a chegada na sala. */
export async function saveLive(id: string, tr: ReturnType<typeof useTracker>, me: string | null, extra: Record<string, unknown> = {}) {
  const track = tr.stop();
  if (!track || track.pontos.length < 2 || track.distanciaM < 30) return { error: 'Grava pelo menos 30 m com GPS para guardar a corrida.' };
  const body = { id: uuidv7(), desporto: 'corrida' as const, inicio: track.inicio, fim: track.fim, pontos: track.pontos, tempoMovimentoS: track.tempoMovimentoS, fonte: 'telefone' };
  let actId: string | null = null;
  try {
    const r = await api('/actividades', { method: 'POST', body, timeoutMs: 30000 });
    lastResult.id = r.id;
    lastResult.data = r;
    actId = r.id;
  } catch {
    try {
      await queue({ ...body, distanciaM: track.distanciaM }, me);
    } catch {
      return { error: 'Não foi possível guardar a corrida no telefone.' };
    }
  }
  if (me) await patchMember(id, me, { dados: { distanciaM: Math.round(track.distanciaM), tempoS: track.tempoMovimentoS, chegadaS: track.tempoMovimentoS, actividadeId: actId, terminou: true, ...extra } }).catch(() => {});
  return { actId };
}

const isGroupRun = (r: Room) => r.tipo === 'corrida-grupo' || r.tipo === 'sombra-dupla';
function canRunGroup(r: Room) {
  if (!isGroupRun(r) || !isRunParticipant(r) || !r.eu || r.eu.dados?.terminou) return false;
  return !r.dados.valorKz || ['pago', 'pronto'].includes(r.eu.estado) || (r.gerir && r.eu.papel === 'organizador');
}

export function CorridaGrupoAoVivoScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [phase, setPhase] = useState<'count' | 'live'>('count');
  const q = useRoom(id);
  if (!id) return <Screen back title="Em grupo"><Empty title="Escolhe uma corrida" action={<Mini label="Ver corridas" href="/corrida-grupo" />} /></Screen>;
  if (!q.data) return <Screen dark back eyebrow="Ao vivo" title="…">{q.error ? <Problem error={q.error} /> : <Loading />}</Screen>;
  if (!canRunGroup(q.data) || q.data.estado !== 'a_decorrer') return <Screen back title="Em grupo"><Empty title="Partida indisponível" action={<Mini label="Ver corridas" href="/corrida-grupo" />} /></Screen>;
  if (phase === 'count') return <Countdown label={`${q.data.titulo} · ${q.data.dados.distanciaM ? fmtKm(q.data.dados.distanciaM) : ''} · ${q.data.membros.length} corredores`} onGo={() => setPhase('live')} onCancel={() => router.canGoBack() ? router.back() : router.replace('/corrida-grupo')} />;
  const distances: Record<string, number> = { '1k': 1000, '5k': 5000, '10k': 10000, '21k': 21097.5, '42k': 42195 };
  const target = q.data.tipo === 'sombra-dupla' ? distances[q.data.dados.metrica] : q.data.dados.distanciaM;
  return <AoVivo id={id} target={target} />;
}

function AoVivo({ id, target }: { id: string; target?: number }) {
  const { tr, room, board } = useLiveRoom(id, target);
  const plan = room.data?.dados?.percurso;
  const guia = Array.isArray(plan) && plan.length > 1 ? [{ coords: toCoords({ pontos: plan }), color: '#8a857a' }] : undefined;
  const me = useSession((s) => s.userId);
  const { fit } = useFit();
  const [sheet, setSheet] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const r = room.data;
  const cities = r?.dados.sitio === 'cidades';
  useEffect(() => {
    if (tr.state === 'idle') tr.start().then((ok) => ok && (haptic('heavy'), sound('go')));
  }, []);
  // Chegada: ao passar a distância da corrida, termina sozinho.
  useEffect(() => {
    if (target && tr.distM >= target && tr.state === 'running' && !saving) finish();
  }, [tr.distM >= (target ?? Infinity)]);
  const finish = async () => {
    setSaving(true);
    const s = await saveLive(id, tr, me);
    if (s.error) {
      setErr(s.error);
      setSaving(false);
      return;
    }
    if (r?.gerir && board.every((b) => b.eu || b.dados.terminou)) await patchRoom(id, { estado: 'terminada' }).catch(() => {});
    router.replace(`/corrida-grupo-chegada?id=${id}`);
  };
  const cheer = async (t: string) => {
    haptic('tap');
    await sendMessage(`sala:${id}`, { texto: t }).catch(() => {});
  };
  const msgs = useMessages(`sala:${id}`, 5000);
  const lastMsg = (msgs.data ?? []).slice(-1)[0];
  const remaining = target ? Math.max(0, target - tr.distM) : null;
  const leader = board[0];
  if (tr.state === 'idle' && !saving && (tr.error || err)) return (
    <Screen dark back title="Corrida em grupo" footer={<Btn label="Tentar de novo" onPress={() => { setErr(null); tr.start(); }} />}>
      <Problem error={tr.error ?? err} />
    </Screen>
  );
  return (
    <Screen dark bare scroll={false} flush>
      <View style={{ flex: 1, paddingHorizontal: 24, paddingTop: 8, gap: 10 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <LiveDot color={tr.state === 'running' ? C.accent : C.dkMuted} />
            <Lab>{tr.state === 'paused' ? 'Em pausa · só tu' : `Ao vivo · ${r?.titulo ?? ''}`}</Lab>
          </View>
          <St t={tr.acc === null ? 'GPS a procurar' : `GPS ±${Math.round(tr.acc)} m`} tone={tr.acc === null ? 'm' : tr.acc <= 25 ? 'g' : 'a'} />
        </View>
        {cities && leader && !leader.eu ? (
          <View style={{ backgroundColor: C.accent, padding: 12, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Icon name="trophy" size={22} color={C.ink} />
            <View>
              <Txt style={[T.bodyStrong, { color: C.ink }]}>{`${first(leader.nome)} vai à frente`}</Txt>
              <Text style={[T.small, { color: C.ink }]}>{`${km(leader.d, 1)} km · ${pace(leader.t && leader.d ? leader.t / (leader.d / 1000) : null)} /km${target ? ` · faltam ${km(Math.max(0, target - leader.d), 1)} km` : ''}`}</Text>
            </View>
          </View>
        ) : cities ? null : (
          <RealMap dark height={140} follow={tr.pos} me={tr.pos} start={tr.startPoint} route={tr.route} routes={guia} />
        )}
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' }}>
          <View>
            <Text style={{ fontFamily: 'Outfit_300Light', fontSize: fit(64), color: C.paper, fontVariant: ['tabular-nums'] }}>{km(tr.distM)}</Text>
            <Lab>km</Lab>
          </View>
          {remaining !== null ? (
            <View style={{ alignItems: 'flex-end' }}>
              <Lab>Faltam</Lab>
              <Txt style={{ fontFamily: 'Outfit_300Light', fontSize: 28 }}>{`${km(remaining, 1)} km`}</Txt>
            </View>
          ) : null}
        </View>
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <Metric n={dur(tr.movingS)} unit="Tempo" />
          <Metric n={pace(tr.curPace ?? tr.avgPace)} unit="Ritmo /km" />
        </View>
        <View>
          {board.slice(0, 4).map((b, i) => (
            <LiveLine key={b.atletaId} first={i === 0} pos={i + 1} name={`${b.eu ? 'Tu' : first(b.nome)}${b.dados.pausado ? ' · pausa' : ''}`} color={b.cor} me={b.eu} pct={target ? (b.d / target) * 100 : (b.d / Math.max(1, board[0]!.d)) * 100} value={`${km(b.d, 1)} km`} sub={b.eu || !board.find((x) => x.eu) ? (target ? `faltam ${km(Math.max(0, target - b.d), 1)}` : undefined) : `${b.d >= tr.distM ? '+' : '−'}${Math.abs(Math.round(b.d - tr.distM))} m`} />
          ))}
        </View>
        {lastMsg ? (
          <View style={{ backgroundColor: C.dk2, padding: 10, flexDirection: 'row', gap: 8, alignItems: 'center' }}>
            <Pulse />
            <Text style={[T.small, { color: C.paper, flex: 1 }]} numberOfLines={1}>{`${lastMsg.eu ? 'Tu' : first(lastMsg.nome)}: "${lastMsg.texto}"`}</Text>
          </View>
        ) : null}
        <View style={{ flexDirection: 'row', gap: 6 }}>
          {['Vamos!', leader && !leader.eu ? `Bora, ${first(leader.nome)}` : 'Bora!', 'Estou a chegar'].map((t, i) => (
            <Press key={t} onPress={() => cheer(t)} style={{ paddingHorizontal: 10, height: 30, justifyContent: 'center', backgroundColor: i === 0 ? C.accent : 'transparent', borderWidth: 1, borderColor: i === 0 ? C.accent : C.dkLine }}>
              <Text style={[T.mini, { color: i === 0 ? C.ink : C.paper }]}>{t}</Text>
            </Press>
          ))}
        </View>
        {err || tr.error ? <Problem error={err ?? tr.error} /> : null}
        <View style={{ flex: 1 }} />
        {sheet ? (
          <View style={{ gap: 6, paddingBottom: 16 }}>
            <Lab>Pausar</Lab>
            <Choices
              options={[{ t: 'Só para mim', s: 'Os outros continuam. O teu tempo pára.' }, { t: 'Pedir pausa ao grupo', s: 'Avisa o grupo para quem organiza decidir.' }, { t: 'Desistir', s: 'Ficas fora da classificação e da bolsa.' }]}
              value={-1}
              onChange={async (i) => {
                setSheet(false);
                if (i === 0) tr.pause();
                if (i === 1) await sendMessage(`sala:${id}`, { texto: 'Peço pausa ao grupo.' }).catch(() => {});
                if (i === 2) {
                  tr.stop();
                  if (me) await patchMember(id, me, { dados: { desistiu: true } }).catch(() => {});
                  await leaveRoom(id).catch(() => {});
                  router.replace('/inicio');
                }
              }}
            />
            <Btn label="Continuar a correr" onPress={() => setSheet(false)} />
          </View>
        ) : tr.state === 'paused' ? (
          <ActivityControls paused onToggle={() => tr.resume()} onFinish={finish} />
        ) : (
          <View style={{ flexDirection: 'row', gap: 8, paddingBottom: 16 }}>
            <View style={{ flex: 1 }}>
              <Btn2 label="Mensagem" href={`/sala-chat?id=${id}`} />
            </View>
            <View style={{ flex: 1 }}>
              <Btn label={saving ? 'A guardar…' : 'Pausar'} disabled={saving} onPress={() => setSheet(true)} />
            </View>
          </View>
        )}
        <View style={{ height: 12 }} />
      </View>
    </Screen>
  );
}

/** CG5 · Chegada do grupo. */
export function CorridaGrupoChegadaScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useRoom(id, 5000);
  if (!id) return <Screen back title="Em grupo"><Empty title="Escolhe uma corrida" action={<Mini label="Ver corridas" href="/corrida-grupo" />} /></Screen>;
  if (!q.data) return <Screen dark back eyebrow="Chegada" title="…">{q.error ? <Problem error={q.error} /> : <Loading />}</Screen>;
  if (!isGroupRun(q.data)) return <Screen back title="Em grupo"><Empty title="Corrida indisponível" /></Screen>;
  return <Chegada r={q.data} />;
}
function Chegada({ r }: { r: Room }) {
  const list = r.membros
    .filter((m) => m.dados.distanciaM && !m.dados.desistiu)
    .sort((a, b) => (a.dados.chegadaS && b.dados.chegadaS ? a.dados.chegadaS - b.dados.chegadaS : a.dados.chegadaS ? -1 : b.dados.chegadaS ? 1 : b.dados.distanciaM - a.dados.distanciaM));
  const win = list.find((m) => m.dados.chegadaS);
  const valor = r.dados.valorKz ?? 0;
  const pot = paidCount(r) * valor * 0.9;
  const total = list.reduce((s, m) => s + (m.dados.distanciaM ?? 0), 0);
  const avg = list.length ? list.reduce((s, m) => s + (m.dados.tempoS ?? 0) / Math.max(0.1, (m.dados.distanciaM ?? 0) / 1000), 0) / list.length : null;
  const mine = r.membros.find((m) => m.eu)?.dados.actividadeId;
  return (
    <Screen flush footer={<Two><Btn2 label="Partilhar" href={mine ? `/partilhar-corrida?id=${mine}` : `/corrida-grupo?id=${r.id}`} /><Btn label="Revanche" href="/corrida-grupo?criar=1" /></Two>}>
      <View style={{ backgroundColor: C.ink, padding: 24, gap: 6 }}>
        <Lab color={C.accent}>{`${r.titulo}${r.dados.distanciaM ? ` · ${fmtKm(r.dados.distanciaM)}` : ''}`}</Lab>
        {win ? (
          <>
            <Text style={{ fontFamily: 'Outfit_400Regular', fontSize: 26, color: C.paper }}>{`${win.eu ? 'Tu' : first(win.nome)} · ${dur(win.dados.chegadaS)}`}</Text>
            {valor ? (
              <>
                <Text style={[T.small, { color: C.dkMuted }]}>ganhou a bolsa</Text>
                <Text style={{ fontFamily: 'Outfit_300Light', fontSize: 40, color: C.accent }}>{`+${kz(pot)}`}</Text>
              </>
            ) : (
              <Text style={[T.small, { color: C.dkMuted }]}>chegou primeiro</Text>
            )}
          </>
        ) : (
          <Text style={{ fontFamily: 'Outfit_400Regular', fontSize: 22, color: C.paper }}>A aguardar a chegada</Text>
        )}
      </View>
      <View style={{ paddingHorizontal: 24, paddingVertical: 14, gap: 12 }}>
        {list.map((m, i) => (
          <LiveLine key={m.atletaId} first={i === 0} pos={i + 1} name={m.eu ? 'Tu' : first(m.nome)} color={m.cor} me={m.eu} pct={r.dados.distanciaM ? (m.dados.distanciaM / r.dados.distanciaM) * 100 : 100} value={m.dados.chegadaS ? dur(m.dados.chegadaS) : `${km(m.dados.distanciaM, 1)} km`} sub={i === 0 && valor && m.dados.chegadaS ? `+${kz(pot)}` : win && m.dados.chegadaS && i ? `+${dur(m.dados.chegadaS - win.dados.chegadaS)}` : m.dados.chegadaS ? undefined : 'a correr'} />
        ))}
        {!list.length ? <P>Ainda ninguém chegou.</P> : null}
        <Stats items={[[avg ? pace(avg) : '–', 'Média do grupo'], [`${km(total, 0)} km`, 'Juntos'], [valor ? kz(pot) : '–', 'Bolsa']]} />
      </View>
    </Screen>
  );
}

/** CG9 · Partilhar corrida em grupo. */
export function PartilharGrupoScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useRoom(id);
  const r = q.data;
  const win = r?.membros.filter((m) => m.dados.chegadaS).sort((a, b) => a.dados.chegadaS - b.dados.chegadaS)[0];
  return <ShareScreen kicker="Corrida em grupo" title={r ? `${r.titulo} · ${r.membros.length} corredores` : '…'} sub={win ? `Ganhou ${first(win.nome)} em ${dur(win.dados.chegadaS)}` : undefined} />;
}
