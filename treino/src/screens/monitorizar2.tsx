import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Share, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import * as Location from 'expo-location';
import { C, T } from '../theme';
import { ActivityControls, LiveDot, Metric } from '../activity';
import { Av, Bar, Big, Btn, Btn2, Card, Empty, KV, Lab, Loading, Mini, Note, P, Press, Problem, Row, Screen, Seg, Spark, St, Stats, Toggle, Two, Txt, Up } from '../ui';
import { RealMap } from '../realmap';
import { RingProgress } from '../map';
import { Icon } from '../brand';
import { useFit } from '../responsive';
import { haptic } from '../motion';
import { sound, preloadSounds } from '../sound';
import { paceVars, prepare, runPack, say } from '../voice';
import { api, uuidv7, useSession } from '../lib/api';
import { useApi } from '../lib/query';
import { useTracker } from '../lib/tracker';
import { dist, toLL, type LL } from '../lib/geo';
import { dayMonth, dec, dur, km, METRIC, num, pace, when } from '../lib/fmt';
import { lastResult, queue } from '../lib/pending';
import { Countdown } from '../kit';
import { usePlano } from '../sugestoes';

/* Gravação de corrida por GPS, com ou sem percurso. */
type Mode = 'livre' | 'territorio' | 'race' | 'shadow';

export function CorrerScreen() {
  const p = useLocalSearchParams<{ modo?: Mode; desporto?: string; corrida?: string; sombra?: string; metrica?: string; plano?: string }>();
  if ((p.desporto !== undefined && p.desporto !== 'corrida') || (p.modo !== undefined && !['livre', 'territorio', 'race', 'shadow'].includes(p.modo))) {
    return <Screen back title="Correr"><Empty title="Ligação indisponível" sub="Escolhe uma corrida para começar." action={<Mini label="Nova corrida" filled href="/nova-corrida" />} /></Screen>;
  }
  return <Recorder mode={p.modo ?? 'livre'} sport="corrida" raceId={p.corrida} shadowId={p.sombra} shadowMetric={p.metrica} guide={p.plano === '1'} />;
}

type RecorderProps = { mode: Mode; sport: 'corrida'; raceId?: string; shadowId?: string; shadowMetric?: string; guide?: boolean };

export function Recorder(props: RecorderProps) {
  const ready = useSession((s) => s.hydrated);
  const signedIn = useSession((s) => !!s.userId && !!s.accessToken);
  const hasPlan = usePlano((s) => !!s.plano);
  if (!ready) return <Screen title="Corrida"><Loading /></Screen>;
  if (!signedIn) return <Screen back title="Corrida"><Empty title="Entra para correr" action={<Mini label="Entrar" filled href="/conta/numero?entrar=1" />} /></Screen>;
  if (props.sport !== 'corrida' || (props.guide && !hasPlan) || (props.mode === 'race' && !props.raceId)) {
    return <Screen back title="Correr"><Empty title="Corrida indisponível" action={<Mini label="Escolher corrida" filled href={props.mode === 'race' ? '/race' : '/nova-corrida'} />} /></Screen>;
  }
  return <RunRecorder {...props} />;
}

function RunRecorder({ mode, raceId, shadowId, shadowMetric, guide }: RecorderProps) {
  // Volta escolhida em Nova corrida: fica a cinzento por baixo do teu traço, como guia.
  const plano = usePlano((x) => x.plano);
  const guia = guide && plano ? [{ coords: plano.pontos, color: '#8a857a' }] : undefined;
  const tr = useTracker();
  const ownerId = useSession((s) => s.userId);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [laps, setLaps] = useState(0);
  const { fit } = useFit();
  const running = tr.state === 'running';
  const paused = tr.state === 'paused';
  const [showRetry, setShowRetry] = useState(false);
  // Há quanto tempo está em pausa (CR4).
  const [pausedSince, setPausedSince] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    setPausedSince(paused ? Date.now() : null);
    if (!paused) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [paused]);
  const pausedFor = pausedSince ? Math.max(0, Math.round((now - pausedSince) / 1000)) : 0;


  // Cada km: faixa laranja 4 s, vibração e som.
  const [split, setSplit] = useState<number | null>(null);
  useEffect(() => {
    if (!tr.splits.length) return;
    setSplit(tr.splits.length);
    haptic('success');
    sound('km');
    // Voz: "Quilómetro 3." "Ritmo de 5 e 10 por quilómetro." e como foi face ao anterior (ou à sombra).
    const n = tr.splits.length;
    const cur = tr.splits[n - 1]!;
    const prev = n > 1 ? tr.splits[n - 2]! : null;
    const extra = mode === 'shadow' && shadowDiff !== null && Math.abs(shadowDiff) >= 1
      ? [{ chave: shadowDiff >= 0 ? 'sombra-frente' : 'sombra-atras', vars: { seg: Math.min(3600, Math.abs(shadowDiff)) } }]
      : prev !== null && cur < prev - 5 ? [{ chave: 'mais-rapido' }] : prev !== null && cur > prev + 10 ? [{ chave: 'mais-lento' }] : [];
    say([{ chave: 'km', vars: { n: Math.min(500, n) } }, { chave: 'ritmo', vars: paceVars(cur) }, ...extra], { ttl: 40_000 });
    const id = setTimeout(() => setSplit(null), 4000);
    return () => clearTimeout(id);
  }, [tr.splits.length]);

  // Tempo da sombra em função da distância.
  const shadow = useApi<{ actividadeId: string; distanciaM: number; tempoS: number; serie: [number, number][] }>(mode === 'shadow' ? (shadowId ? `/actividades/${shadowId}/sombra` : `/sombra/melhor?metrica=${shadowMetric ?? '5k'}`) : null, { refocus: false });
  const shadowAt = (d: number) => {
    const s = shadow.data?.serie;
    if (!s?.length) return null;
    let i = s.findIndex(([dd]) => dd >= d);
    if (i < 0) return null;
    if (i === 0) return s[0]![1];
    const [d0, t0] = s[i - 1]!;
    const [d1, t1] = s[i]!;
    return t0 + ((d - d0) / (d1 - d0)) * (t1 - t0);
  };
  const shadowDiff = mode === 'shadow' && tr.distM > 20 ? (() => {
    const t = shadowAt(tr.distM);
    return t === null ? null : Math.round(t - tr.movingS);
  })() : null;
  const ahead = shadowDiff !== null && shadowDiff >= 0;
  const wasAhead = useRef(true);
  useEffect(() => {
    if (shadowDiff === null || !running) return;
    if (wasAhead.current && !ahead) {
      haptic('warn');
      sound('aviso');
      say({ chave: 'sombra-apanhou' }, { ttl: 8000 });
    } else if (!wasAhead.current && ahead) say({ chave: 'sombra-passaste' }, { ttl: 8000 });
    wasAhead.current = ahead;
  }, [ahead, running]);

  // Race: envia a posição a cada 10 s e lê a classificação ao vivo.
  const [board, setBoard] = useState<any[]>([]);
  useEffect(() => {
    if (mode !== 'race' || !raceId || !running) return;
    const tick = () => api(`/corridas/${raceId}/ao-vivo`, { method: 'POST', body: { distanciaM: Math.round(trRef.current.distM), tempoS: trRef.current.movingS } }).then((r) => setBoard(r.lista ?? [])).catch(() => {});
    tick();
    const id = setInterval(tick, 10_000);
    return () => clearInterval(id);
  }, [mode, raceId, running]);
  const trRef = useRef(tr);
  trRef.current = tr;
  const race = useApi<any>(mode === 'race' && raceId ? `/corridas/${raceId}` : null, { refocus: false });
  // Valida a prova ou a sombra antes de pedir acesso ao GPS.
  const raceReady = race.data?.inscrito && !race.data?.jaCorri && race.data?.estado === 'aberta';
  const ready = mode === 'shadow' ? !!shadow.data : mode === 'race' ? !!raceReady : true;
  useEffect(() => {
    if (!ready) return;
    tr.warmUp();
    preloadSounds();
    prepare(runPack(mode)).catch(() => {});
  }, [mode, ready, tr.warmUp]);

  // A voz anuncia as mudanças de posição e os últimos 500 m.
  const myPos = useRef<number | null>(null);
  useEffect(() => {
    const me = board.find((b) => b.eu);
    if (!me) return;
    const before = myPos.current;
    myPos.current = me.pos;
    if (before === null || me.pos === before) return;
    if (me.pos < before) say({ chave: 'race-subiste', vars: { pos: me.pos } }, { ttl: 15_000 });
    else {
      const ahead = board.find((b) => b.pos === me.pos - 1);
      say(ahead ? { chave: 'race-passou', vars: { atleta: ahead.atletaId } } : { chave: 'race-posicao', vars: { pos: me.pos } }, { ttl: 15_000 });
    }
  }, [board]);
  const said500 = useRef(false);
  useEffect(() => {
    const total = race.data?.distanciaM;
    if (mode !== 'race' || !total || said500.current || !running) return;
    if (total > 1000 && tr.distM >= total - 500) {
      said500.current = true;
      say({ chave: 'race-500' }, { ttl: 20_000 });
    }
  }, [tr.distM]);

  // Território: quanto falta para voltar ao início.
  const toStart = tr.startPoint && tr.pos ? dist(tr.startPoint, tr.pos) : null;
  const closeable = mode === 'territorio' && tr.distM >= 800 && toStart !== null && toStart <= 50;
  const wasClose = useRef(false);
  useEffect(() => {
    if (closeable && !wasClose.current) {
      haptic('heavy');
      sound('sucesso');
      say({ chave: 'terr-fechado' }, { now: true, ttl: 15_000 });
    }
    wasClose.current = closeable;
  }, [closeable]);
  // Território: "Faltam 100 metros…" e "Faltam 50 metros…" ao voltar ao início.
  const saidNear = useRef(new Set<number>());
  useEffect(() => {
    if (mode !== 'territorio' || !running || tr.distM < 800 || toStart === null || closeable) return;
    for (const m of [100, 50]) {
      if (toStart <= m + 5 && toStart > m - 20 && !saidNear.current.has(m)) {
        saidNear.current.add(m);
        say({ chave: 'terr-perto', vars: { m } }, { ttl: 10_000 });
      }
    }
  }, [toStart]);

  const finish = async () => {
    const track = tr.stop();
    if (!track) return;
    // Ao parar o GPS não reabrir a contagem enquanto se guarda o resultado.
    setShowRetry(true);
    if (track.distanciaM >= 30) say([{ chave: 'fim' }, { chave: 'resumo', vars: { km: Math.min(500, track.distanciaM / 1000), seg: Math.min(86_400, track.tempoMovimentoS) } }], { ttl: 60_000 });
    if (track.pontos.length < 2 || track.distanciaM < 30) {
      setErr('Grava pelo menos 30 m com GPS para guardar uma corrida.');
      return;
    }
    const body = { id: uuidv7(), desporto: 'corrida' as const, inicio: track.inicio, fim: track.fim, pontos: track.pontos, tempoMovimentoS: track.tempoMovimentoS, fonte: 'telefone', ...(mode === 'shadow' && shadow.data ? { sombraDe: shadow.data.actividadeId } : {}) };
    setSaving(true);
    try {
      const r = await api('/actividades', { method: 'POST', body, timeoutMs: 30000 });
      lastResult.id = r.id;
      lastResult.data = r;
      if (r.recordes?.length) say({ chave: 'recorde' }, { ttl: 60_000 });
      if (mode === 'race' && raceId) {
        try {
          await api(`/corridas/${raceId}/tentativa`, { method: 'POST', body: { actividadeId: r.id } });
          router.replace({ pathname: '/race/resultado', params: { id: raceId } });
          return;
        } catch (e) {
          lastResult.data = { ...r, avisoRace: (e as Error).message };
        }
      }
      if (r.territorio?.conquistado) router.replace({ pathname: '/territorio/conquistado', params: { id: r.id } });
      else router.replace({ pathname: '/actividade', params: { id: r.id, novo: '1' } });
    } catch (e) {
      try {
        await queue({ ...body, distanciaM: track.distanciaM }, ownerId);
        setErr('Corrida guardada no telefone. Podes sincronizá-la quando a ligação voltar.');
      } catch (storageError) {
        setErr(`Não foi possível guardar a corrida. ${(storageError as Error).message}`);
      }
      setSaving(false);
    }
  };

  const title = mode === 'territorio' ? 'Território' : mode === 'race' ? race.data?.nome ?? 'Race' : mode === 'shadow' ? 'Sombra' : 'Corrida';
  const gpsOk = tr.acc !== null && tr.acc <= 25;
  // GPS fraco a meio da actividade: avisa uma vez a cada 3 minutos, no máximo.
  const gpsSaid = useRef(0);
  useEffect(() => {
    if (!running || tr.acc === null || tr.acc <= 40 || Date.now() - gpsSaid.current < 180_000) return;
    gpsSaid.current = Date.now();
    say({ chave: 'gps-fraco' }, { ttl: 10_000 });
  }, [running, tr.acc !== null && tr.acc > 40]);

  if (saving) return <Screen dark bare><Loading label="A guardar a corrida…" /></Screen>;
  if (tr.state === 'idle' && mode === 'shadow' && !shadow.data) {
    return <Screen dark back title="Sombra">{shadow.error ? <Problem error={shadow.error} onRetry={shadow.reload} /> : <Loading />}</Screen>;
  }
  if (tr.state === 'idle' && mode === 'race') {
    if (!race.data) return <Screen dark back title="Race">{race.error ? <Problem error={race.error} onRetry={race.reload} /> : <Loading />}</Screen>;
    if (!raceReady) {
      return <Screen back title="Race"><Empty title="Partida indisponível" action={<Mini label="Ver prova" filled href={`/race?id=${raceId}`} />} /></Screen>;
    }
  }
  // Contagem, corrida e pausa.
  if (mode !== 'territorio') {
    const startNow = async () => {
      setErr(null);
      if (await tr.start()) {
        haptic('heavy');
        sound('go');
        say({ chave: 'inicio' }, { ttl: 10_000 });
      } else setShowRetry(true);
    };
    if (tr.state === 'idle' && !showRetry)
      return <Countdown label={plano && guide ? `${plano.titulo} · ${km(plano.distanciaM, 1)} km` : title} onGo={startNow} onCancel={() => (router.canGoBack() ? router.back() : router.replace('/treinar'))} />;
    const left = plano && guide ? Math.max(0, plano.distanciaM - tr.distM) : mode === 'shadow' && shadow.data?.distanciaM ? Math.max(0, shadow.data.distanciaM - tr.distM) : null;
    // Ritmo da sombra no mesmo ponto: tempo dela até aqui a dividir pela distância.
    const shadowAtNow = mode === 'shadow' && tr.distM > 200 ? shadowAt(tr.distM) : null;
    const shadowPace = shadowAtNow ? shadowAtNow / (tr.distM / 1000) : null;
    const lastSplit = tr.splits.length ? tr.splits[tr.splits.length - 1]! : null;
    return (
      <Screen
        dark
        bare
        flush
        footer={
          tr.state === 'idle' ? (
            <Two>
              <Btn2 label="Voltar" onPress={() => (router.canGoBack() ? router.back() : router.replace('/treinar'))} />
              <Btn label={err ? 'Nova corrida' : 'Tentar outra vez'} onPress={() => { setErr(null); setShowRetry(false); }} />
            </Two>
          ) : paused ? (
            <>
              <Btn label="Continuar" onPress={() => (tr.resume(), say({ chave: 'retoma' }, { now: true, ttl: 4000 }))} />
              <Two>
                <Btn2 label="Descartar" onPress={() => (tr.stop(), router.canGoBack() ? router.back() : router.replace('/treinar'))} />
                <Btn2 label="Terminar e guardar" onPress={finish} />
              </Two>
            </>
          ) : (
            <Two>
              <Btn2 label="Pausar" onPress={() => (tr.pause(), say({ chave: 'pausa' }, { now: true, ttl: 4000 }))} />
              <Btn label="Terminar" onPress={finish} />
            </Two>
          )
        }
      >
        <View>
          <RealMap dark height={paused ? 300 : 330} follow={tr.pos} me={tr.pos} start={tr.startPoint} route={tr.route} routes={guia} />
          {paused ? (
            <View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: 'rgba(29,28,26,0.45)', alignItems: 'center', justifyContent: 'center' }}>
              <View style={{ width: 96, height: 96, borderRadius: 48, backgroundColor: C.accent, flexDirection: 'row', gap: 10, alignItems: 'center', justifyContent: 'center' }}>
                <View style={{ width: 10, height: 36, backgroundColor: C.ink }} />
                <View style={{ width: 10, height: 36, backgroundColor: C.ink }} />
              </View>
            </View>
          ) : null}
        </View>
        <View style={{ paddingHorizontal: 24, paddingVertical: 14, gap: 12 }}>
          {paused ? (
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' }}>
              <View>
                <Lab>Em pausa há</Lab>
                <Text style={{ fontFamily: 'Outfit_300Light', fontSize: 48, lineHeight: 50, color: C.paper, fontVariant: ['tabular-nums'] }}>{dur(pausedFor)}</Text>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Lab>Feito</Lab>
                <Text style={{ fontFamily: 'Outfit_300Light', fontSize: 28, color: C.paper }}>{`${km(tr.distM, 1)} km`}</Text>
              </View>
            </View>
          ) : mode === 'shadow' ? (
            // SH2: a diferença para a sombra é o número grande (laranja à frente, papel atrás).
            <View style={{ gap: 4 }}>
              <Lab>Diferença para a sombra</Lab>
              <Text style={{ fontFamily: 'Outfit_300Light', fontSize: fit(88), lineHeight: fit(88), color: C.accent, fontVariant: ['tabular-nums'] }}>{shadowDiff === null ? '0:00' : `${ahead ? '+' : '−'}${dur(Math.abs(shadowDiff))}`}</Text>
              <Text style={[T.lab, { color: C.paper }]}>{`${shadowDiff === null ? 'A começar' : `${Math.abs(shadowDiff)} s ${ahead ? 'à frente' : 'atrás'}`} · km ${km(tr.distM, 1)}${shadow.data?.distanciaM ? ` de ${km(shadow.data.distanciaM, 0)}` : ''}`}</Text>
            </View>
          ) : (
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' }}>
              <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
                <Text style={{ fontFamily: 'Outfit_300Light', fontSize: fit(76), lineHeight: fit(72), color: C.paper, fontVariant: ['tabular-nums'] }}>{km(tr.distM)}</Text>
                <Lab>km</Lab>
              </View>
              <Lab color={tr.acc === null ? undefined : gpsOk ? C.okDk : C.warnDk}>{tr.acc === null ? 'GPS a procurar' : `GPS ±${Math.round(tr.acc)} m`}</Lab>
            </View>
          )}
          <Stats items={mode === 'shadow' && !paused ? [[pace(tr.curPace ?? tr.avgPace), 'Ritmo'], [shadowPace ? pace(shadowPace) : '–', 'Sombra'], [dur(tr.movingS), 'Tempo']] : paused ? [[dur(tr.movingS), 'Tempo'], [pace(tr.avgPace), 'Ritmo'], left !== null ? [`${km(left, 1)} km`, 'Faltam'] : [lastSplit ? dur(lastSplit) : '–', 'Último km']] : [[dur(tr.movingS), 'Tempo'], [pace(tr.curPace ?? tr.avgPace), 'Ritmo /km'], left !== null ? [`${km(left, 1)} km`, 'Faltam'] : [pace(tr.avgPace), 'Média']]} />
          {mode === 'race' && board.length ? (
            <View style={{ backgroundColor: C.dk2, padding: 10, gap: 4 }}>
              {board.slice(0, 4).map((b) => (
                <View key={b.atletaId} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <Text style={[T.small, { color: b.eu ? C.accent : C.paper }]}>{b.pos}.º {b.nome}</Text>
                  <Text style={[T.small, { color: b.eu ? C.accent : C.dkMuted }]}>{km(b.distanciaM)} km{b.diferencaS != null ? ` · ${b.diferencaS > 0 ? '+' : ''}${b.diferencaS} s` : ''}</Text>
                </View>
              ))}
            </View>
          ) : null}
          {!paused && lastSplit ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8, borderTopWidth: 1, borderColor: C.dkLine, backgroundColor: split ? C.dk2 : 'transparent' }}>
              <View style={{ width: 34, height: 34, backgroundColor: split ? C.accent : C.dk3, alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 11, color: split ? C.ink : C.paper }}>{`KM${tr.splits.length}`}</Text>
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={{ fontFamily: 'Outfit_500Medium', fontSize: 14, color: C.paper }}>{`Último km · ${dur(lastSplit)}`}</Text>
                {tr.splits.length > 1 ? <Text style={{ fontFamily: 'Outfit_400Regular', fontSize: 12, color: C.dkMuted }}>{lastSplit <= (tr.avgPace ?? 0) ? 'Mais rápido que a média' : 'Mais lento que a média'}</Text> : null}
              </View>
            </View>
          ) : null}
          {tr.error || err ? <Problem error={tr.error ?? err} /> : null}
        </View>
      </Screen>
    );
  }

  return (
    <Screen dark bare scroll={false} flush>
      <View style={{ flex: 1, paddingHorizontal: 24, paddingTop: 8, gap: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <LiveDot color={running ? C.accent : C.dkMuted} />
            <Lab>{tr.state === 'idle' ? `${title} · pronto` : paused ? 'Em pausa' : `${title} · a gravar`}</Lab>
          </View>
          <St t={tr.acc === null ? 'GPS a procurar' : `GPS ±${Math.round(tr.acc)} m`} tone={tr.acc === null ? 'm' : gpsOk ? 'g' : 'a'} />
        </View>

        {tr.state !== 'idle' ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
            <View style={{ alignItems: 'center', justifyContent: 'center' }}>
              <RingProgress size={fit(130)} pct={Math.min(1, tr.distM / 800)} />
              <Text style={{ position: 'absolute', fontFamily: 'Outfit_300Light', fontSize: 26, color: C.paper }}>{km(tr.distM)}</Text>
            </View>
            <View style={{ flex: 1, gap: 4 }}>
              <Lab>{tr.distM < 800 ? `Faltam ${Math.round(800 - tr.distM)} m para o mínimo` : closeable ? 'Podes terminar: o círculo fecha' : 'Volta ao quadrado do início'}</Lab>
              <Text style={{ fontFamily: 'Outfit_300Light', fontSize: fit(56), color: closeable ? C.accent : C.paper, fontVariant: ['tabular-nums'] }}>{toStart === null ? '–' : `${Math.round(toStart)} m`}</Text>
              <Lab>até ao início · fecha a menos de 50 m</Lab>
            </View>
          </View>
        ) : (
          <View>
            <Text style={{ fontFamily: 'Outfit_300Light', fontSize: fit(140), lineHeight: fit(132), color: C.paper, fontVariant: ['tabular-nums'], letterSpacing: -3 }} numberOfLines={1} adjustsFontSizeToFit>
              {km(tr.distM)}
            </Text>
            <Lab>Quilómetros</Lab>
          </View>
        )}

        <View style={{ flexDirection: 'row', gap: 12 }}>
          <Metric n={dur(tr.movingS)} unit="Tempo" />
          <Metric n={pace(tr.curPace ?? tr.avgPace)} unit="Ritmo /km" />
          <Metric n={pace(tr.avgPace)} unit="Média" />
        </View>

        <RealMap dark height={tr.state === 'idle' ? 220 : 150} follow={tr.pos} me={tr.pos} start={tr.startPoint} route={tr.route} routes={guia} fit={tr.state === 'idle' && guia ? plano!.pontos : undefined} />

        {split || tr.splits.length ? (
          <Up key={split ?? 'base'} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: split ? C.accent : C.dk2, padding: 12 }}>
            <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 11, letterSpacing: 1.4, color: split ? C.paper : C.ink, backgroundColor: split ? C.ink : C.accent, paddingHorizontal: 7, paddingVertical: 6 }}>KM{tr.splits.length}</Text>
            <View style={{ flex: 1 }}>
              <Text style={[T.bodyStrong, { color: split ? C.ink : C.paper }]}>{split ? `Km ${split} completo · ${dur(tr.splits[split - 1]!)}` : `Último km · ${dur(tr.splits[tr.splits.length - 1]!)}`}</Text>
              {tr.splits.length > 1 ? <Text style={[T.small, { color: split ? C.ink : C.dkMuted }]}>{tr.splits[tr.splits.length - 1]! <= (tr.avgPace ?? 0) ? 'Mais rápido que a média' : 'Mais lento que a média'}</Text> : null}
            </View>
          </Up>
        ) : null}

        {tr.error || err ? <Problem error={tr.error ?? err} /> : null}
        <View style={{ flex: 1 }} />
        {tr.state === 'idle' ? (
          <View style={{ gap: 10, paddingBottom: 16 }}>
            {!gpsOk && tr.acc !== null ? <Lab>Espera uns segundos ao ar livre: o GPS ainda está pouco preciso.</Lab> : null}
            <Btn label="Começar" onPress={async () => {
              setErr(null);
              if (await tr.start()) {
                haptic('heavy');
                sound('go');
                say({ chave: 'inicio' }, { ttl: 10_000 });
              }
            }} />
            <Btn2 label="Voltar" onPress={() => (router.canGoBack() ? router.back() : router.replace('/inicio'))} />
          </View>
        ) : (
          <ActivityControls
            paused={paused}
            onToggle={() => (paused ? (tr.resume(), say({ chave: 'retoma' }, { now: true, ttl: 4000 })) : (tr.pause(), say({ chave: 'pausa' }, { now: true, ttl: 4000 })))}
            lapLabel={laps ? `Volta ${laps}` : 'Volta'}
            onLap={() => setLaps(laps + 1)}
            onFinish={finish}
          />
        )}
        <View style={{ height: 20 }} />
      </View>
    </Screen>
  );
}

/* ═════════════ MO2 · Resumo de uma actividade (a minha ou de outra pessoa) ═════════════ */
export function ActividadeScreen() {
  const { id, novo } = useLocalSearchParams<{ id?: string; novo?: string }>();
  const me = useSession((s) => s.userId);
  const list = useApi<any[]>(id ? null : '/actividades', { refocus: false });
  const actId = id ?? list.data?.find((a) => a.desporto === 'corrida')?.id ?? null;
  const q = useApi<any>(actId ? `/actividades/${actId}` : null);
  const a = q.data;
  const extra = novo && lastResult.id === actId ? lastResult.data : null;
  const [clap, setClap] = useState<{ total: number; meu: boolean } | null>(null);
  const [reviewMsg, setReviewMsg] = useState<string | null>(null);
  const p0 = q.data?.percurso?.[0];
  const place = useApi<any>(p0 ? `/lugar?lat=${Number(p0[0]).toFixed(4)}&lng=${Number(p0[1]).toFixed(4)}` : null, { refocus: false }).data;
  if (!id && list.error) return <Screen back title="Corrida"><Problem error={list.error} onRetry={list.reload} /></Screen>;
  if (!id && list.data && !actId) {
    return (
      <Screen back eyebrow="Corrida" title="Ainda sem corridas">
        <Empty title="Grava a tua primeira corrida" sub="Com o GPS do telefone: distância, ritmo e parciais por km." action={<Mini label="Começar" filled href="/correr" />} />
      </Screen>
    );
  }
  if (!a) return <Screen back eyebrow="Corrida" title="Resumo">{q.error ? <Problem error={q.error} onRetry={q.reload} /> : <Loading />}</Screen>;
  const mine = a.atletaId === me;
  const route: LL[] = (a.percurso ?? []).map(toLL);
  const claps = clap ?? a.aplausos;
  const splits: number[] = a.parciais ?? [];
  const rows: [string, string][] = [];
  for (let i = 0; i < splits.length; i += 3) rows.push([`km ${i + 1}–${Math.min(splits.length, i + 3)}`, splits.slice(i, i + 3).map(dur).join(' · ')]);
  const end = route[route.length - 1];
  const closed = route.length > 8 && dist(route[0]!, end!) <= 50;
  return (
    <Screen
      back
      flush
      eyebrow={`${when(a.inicio)}${place?.zona ? ` · ${place.zona}` : ''}`}
      title={`Corrida · ${km(a.distanciaM, 1)} km`}
      footer={
        mine ? (
          <View style={{gap:8}}>
            <Btn label="Publicar foto da corrida" href={`/publicar?tipo=foto&actividadeId=${encodeURIComponent(a.id)}&publico=1`} />
            <Two ratio={[1, 1.5]}>
              <Btn2 label="Partilhar" onPress={() => router.push({ pathname: '/partilhar-corrida', params: { id: a.id } })} />
              <Btn2 label="Ver evolução" href="/evolucao" />
            </Two>
          </View>
        ) : (
          <Btn
            label={claps.meu ? `Aplaudido · ${claps.total}` : `Aplaudir · ${claps.total}`}
            onPress={async () => {
              const on = !claps.meu;
              setClap({ total: claps.total + (on ? 1 : -1), meu: on });
              haptic(on ? 'success' : 'select');
              await api(`/actividades/${a.id}/aplausos`, { method: on ? 'POST' : 'DELETE' }).catch(() => setClap(claps));
            }}
          />
        )
      }
    >
      {route.length > 1 ? <RealMap height={220} route={route} start={route[0]} fit={route} interactive={false} /> : null}
      <View style={{ paddingHorizontal: 24, paddingVertical: 14, gap: 12 }}>
      {route.length > 1 ? null : <Note>Sem percurso de GPS (ou escondido pela zona privada).</Note>}
      <Up delay={80}>
        <Stats items={[[dur(a.tempoMovimentoS), 'Tempo'], [pace(a.ritmoSKm), 'Ritmo'], [a.fcMedia ? String(a.fcMedia) : '–', 'FC média']]} />
      </Up>
      {extra ? (
        <Up delay={120} style={{ gap: 8 }}>
          {extra.pontosGanhos ? <Note tone="g">+{extra.pontosGanhos} pontos</Note> : null}
          {extra.recordes?.map((r: any) => (
            <Note key={r.metrica} tone="g">{`Marca pessoal · ${METRIC[r.metrica] ?? r.metrica} em ${dur(r.segundos)}${r.oficial ? '' : ' (não oficial: sem ritmo cardíaco)'}`}</Note>
          ))}
          {extra.conquistas?.map((c: any) => (
            <Note key={c.codigo ?? c.titulo} tone="g">{`Conquista nova · ${c.titulo}`}</Note>
          ))}
          {extra.territorio && !extra.territorio.conquistado ? <Note tone="a">{extra.territorio.mensagem}</Note> : null}
          {extra.avisoRace ? <Note tone="a">{extra.avisoRace}</Note> : null}
          {extra.sombra ? <Note tone={extra.sombra.venceu ? 'g' : 'a'}>{extra.sombra.venceu ? `Venceste a sombra por ${Math.abs(extra.sombra.diferencaS)} s` : `A sombra chegou ${Math.abs(extra.sombra.diferencaS)} s antes`}</Note> : null}
        </Up>
      ) : null}
      {rows.length ? (
        <Up delay={160} style={{ gap: 12 }}>
          <Lab>Parciais</Lab>
          <KV rows={rows} />
        </Up>
      ) : null}
      {a.desporto === 'corrida' && route.length > 1 ? (
        <Row left={<View style={{ width: 34, height: 34, backgroundColor: C.sand, alignItems: 'center', justifyContent: 'center' }}><Icon name="trend" size={18} /></View>} title="Segmentos" sub="Os teus troços mais rápidos nesta corrida" href={`/segmento?id=${a.id}`} right={<Icon name="chevron" size={18} />} />
      ) : null}
      {mine && a.desporto === 'corrida' && route.length > 8 && !closed && !extra?.territorio?.conquistado ? <Note tone="k">O percurso não fechou um círculo. Para conquistar território volta a menos de 50 m do início.</Note> : null}
      {!mine ? <Row title="Comentários" sub="O que disseram desta corrida" href={`/comentarios?id=${a.id}`} right={<Icon name="chevron" size={18} />} /> : null}
      {a.estado !== 'valida' ? (
        <Up delay={240} style={{ gap: 8 }}>
          <Note tone="a">{a.estado === 'em_analise' ? 'Em análise pela equipa MUNTU (resposta em 48 h).' : 'Houve troços impossíveis a pé: a corrida conta para a sequência, mas não para rankings, território e pontos até ser revista.'}</Note>
          {mine && a.estado === 'revisao' ? (
            <Mini
              label="Pedir revisão"
              onPress={async () => {
                try {
                  await api(`/actividades/${a.id}/revisao`, { method: 'POST' });
                  setReviewMsg('Pedido enviado. A equipa MUNTU responde em 48 h.');
                  q.reload();
                } catch (e) {
                  setReviewMsg((e as Error).message);
                }
              }}
            />
          ) : null}
          {reviewMsg ? <P>{reviewMsg}</P> : null}
        </Up>
      ) : (
        null
      )}
      </View>
    </Screen>
  );
}

/* ═════════════ MO3 · Estatísticas e evolução ═════════════ */
export function EvolucaoScreen() {
  const [per, setPer] = useState(0);
  const ev = useApi<any>(`/evolucao${per ? `?periodo=${per === 1 ? 'mes' : 'ano'}` : ''}`);
  const hq = useApi<any>('/eu/saude', { refocus: false });
  const me = useApi<any>('/eu', { refocus: false });
  const e = ev.data;
  const h = hq.data;
  const FONTE: Record<string, string> = { apple: 'Apple Saúde', health_connect: 'Health Connect', relogio: 'Relógio', telefone: 'Telemóvel' };
  const src = h?.fonte ? FONTE[h.fonte] ?? 'Saúde' : null;
  const tipos = h ? [h.fcRepouso?.valor, h.vo2?.valor, h.sonoMin?.valor, h.passos?.valor].filter((x) => x != null).length : 0;
  const arrow = (d: number | null | undefined, unit = '') => (d == null || d === 0 ? '' : `${d > 0 ? '▲' : '▼'} ${Math.abs(d)}${unit}`);
  // FC em repouso a descer é bom; o resto é bom a subir.
  const tiles: { l: string; v: string; d: string; good: boolean }[] = [
    { l: 'FC em repouso', v: h?.fcRepouso?.valor != null ? `${h.fcRepouso.valor} bpm` : '–', d: arrow(h?.fcRepouso?.diferenca), good: (h?.fcRepouso?.diferenca ?? 0) <= 0 },
    { l: 'VO2 máx.', v: h?.vo2?.valor != null ? String(h.vo2.valor) : '–', d: arrow(h?.vo2?.diferenca), good: (h?.vo2?.diferenca ?? 0) >= 0 },
    { l: 'Sono médio', v: h?.sonoMin?.valor != null ? `${Math.floor(h.sonoMin.valor / 60)} h ${String(h.sonoMin.valor % 60).padStart(2, '0')}` : '–', d: arrow(h?.sonoMin?.diferenca, ' min'), good: (h?.sonoMin?.diferenca ?? 0) >= 0 },
    { l: 'Passos/dia', v: h?.passos?.valor != null ? num(h.passos.valor) : '–', d: arrow(h?.passos?.diferencaPct, '%'), good: (h?.passos?.diferencaPct ?? 0) >= 0 },
  ];
  const series: number[] = per && e?.periodo ? e.periodo.km : e?.kmPorSemana ?? [];
  const rec10 = me.data?.marcas?.['10k'];
  const rec5 = me.data?.marcas?.['5k'];
  const r = e?.recuperacao;
  return (
    <Screen back eyebrow={`${['Últimas 8 semanas', 'Últimos 12 meses', 'Últimos 5 anos'][per]}${src ? ` · ${src} ligado` : ''}`} title="Evolução">
      <Seg options={['Semana', 'Mês', 'Ano']} value={per} onChange={setPer} />
      <View style={{ gap: 4 }}>
        {[0, 2].map((k) => (
          <View key={k} style={{ flexDirection: 'row', gap: 4 }}>
            {tiles.slice(k, k + 2).map((t) => (
              <View key={t.l} style={{ flex: 1, backgroundColor: C.sand, paddingVertical: 13, paddingHorizontal: 15, gap: 4 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Lab>{t.l}</Lab>
                  {t.d ? <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 9, letterSpacing: 1.26, color: t.good ? C.ok : C.warn }}>{`● ${t.d}`}</Text> : null}
                </View>
                <Txt style={{ fontFamily: 'Outfit_300Light', fontSize: 26 }}>{t.v}</Txt>
              </View>
            ))}
          </View>
        ))}
      </View>
      <Lab>{['Km por semana', 'Km por mês', 'Km por ano'][per]}</Lab>
      {!e ? (ev.error ? <Problem error={ev.error} onRetry={ev.reload} /> : <Loading />) : series.some((x) => x > 0)
        ? <Spark key={per} values={series} h={80} labels={per && e.periodo ? e.periodo.rotulos : undefined} />
        : <Empty title="Sem corridas neste período" action={<Mini filled label="Nova corrida" href="/nova-corrida" />} />}
      <KV rows={[
        ...(rec5 ? [['5 km', `${dur(rec5)} · recorde`] as [string, string]] : []),
        ...(rec10 ? [['10 km', `${dur(rec10)} · recorde`] as [string, string]] : []),
        ['Recuperação', r == null ? '–' : `${r}/100`],
      ]} />
      <Row title="Histórico de corridas" href="/publicacoes" left={<Icon name="run" />} />
      <Press href="/saude">
        <Note tone={h?.ligado ? 'g' : 'a'}>{h?.ligado ? `${src} ligado · ${tipos} tipo${tipos === 1 ? '' : 's'} de dados. Mudar` : 'Liga a Apple Saúde ou o Health Connect para ver FC, sono e passos. Ligar'}</Note>
      </Press>
    </Screen>
  );
}

/* ═════════════ MO4 · Os meus percursos ═════════════ */
export function PercursosScreen() {
  const [tab, setTab] = useState(0);
  const mine = useApi<any>('/percursos/meus');
  const saved = useApi<any[]>(tab === 2 ? '/percursos/guardados' : null);
  const setPlano = usePlano((p) => p.setPlano);
  const run = (r: { nome: string; distanciaM: number; pontos: [number, number][] }) => {
    setPlano({ pontos: r.pontos.map(([latitude, longitude]) => ({ latitude, longitude })), distanciaM: r.distanciaM, titulo: r.nome });
    router.push(`/percurso?sug=1&alvo=${Math.max(1, Math.round(r.distanciaM / 1000))}`);
  };
  // .sug: mapa pequeno à esquerda (104 px), nome, quantas vezes e o melhor, e "Correr de novo".
  const card = (r: any, sub: string) => (
    <Press key={r.id} onPress={() => run(r)} scaleTo={0.985} style={({ hovered }) => ({ flexDirection: 'row', minHeight: 84, borderWidth: 1, borderColor: hovered ? C.ink : C.lineStrong })}>
      <View style={{ width: 104 }} pointerEvents="none">
        <RealMap height={98} route={r.pontos.map(([latitude, longitude]: [number, number]) => ({ latitude, longitude }))} fit={r.pontos.map(([latitude, longitude]: [number, number]) => ({ latitude, longitude }))} interactive={false} />
      </View>
      <View style={{ flex: 1, paddingVertical: 9, paddingHorizontal: 12, gap: 3, justifyContent: 'center' }}>
        <Txt style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 14 }} numberOfLines={1}>{r.nome}</Txt>
        <Text style={{ fontFamily: 'Outfit_400Regular', fontSize: 12, color: C.grey }}>{sub}</Text>
        <View style={{ alignSelf: 'flex-start' }}>
          <Mini label="Correr de novo" filled onPress={() => run(r)} />
        </View>
      </View>
    </Press>
  );
  const m = mine.data?.mes;
  return (
    <Screen back eyebrow="Histórico" title="Percursos">
      <Seg options={['Os meus', 'Perto de ti', 'Guardados']} value={tab} onChange={(i) => (i === 1 ? router.push('/perto') : setTab(i))} />
      {tab === 0 ? (
        mine.data ? (
          mine.data.percursos.length ? (
            mine.data.percursos.slice(0, 4).map((r: any) => card(r, `${r.vezes} ${r.vezes === 1 ? 'vez' : 'vezes'} · melhor ${dur(r.melhorS)}`))
          ) : (
            <Empty title="Ainda sem percursos" sub="Os percursos aparecem aqui depois da primeira corrida com GPS." />
          )
        ) : mine.error ? (
          <Problem error={mine.error} onRetry={mine.reload} />
        ) : (
          <Loading />
        )
      ) : saved.data ? (
        saved.data.length ? (
          saved.data.map((r) => card(r, `${km(r.distanciaM, 1)} km · desenhado ${dayMonth(r.criado)}`))
        ) : (
          <Empty title="Nada guardado" sub="Os percursos que desenhares com o lápis ficam aqui." action={<Mini label="Desenhar" filled href="/desenhar-corrida" />} />
        )
      ) : saved.error ? (
        <Problem error={saved.error} onRetry={saved.reload} />
      ) : (
        <Loading />
      )}
      {m ? (
        <View style={{ gap: 12 }}>
          <Lab>Este mês</Lab>
          <Stats items={[[String(m.corridas), 'Corridas'], [`${dec(m.km, 0)} km`, 'Total'], [String(m.percursos), 'Percursos']]} />
        </View>
      ) : null}
    </Screen>
  );
}

/* ═════════════ MO6 · Dispositivos ═════════════ */
export function DispositivosScreen() {
  const [gps, setGps] = useState<{ on: boolean; perm: string; acc: number | null }>({ on: false, perm: '…', acc: null });
  useEffect(() => {
    (async () => {
      const on = await Location.hasServicesEnabledAsync().catch(() => false);
      const perm = (await Location.getForegroundPermissionsAsync().catch(() => ({ status: 'undetermined' }))).status;
      let acc: number | null = null;
      if (on && perm === 'granted') acc = (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }).catch(() => null))?.coords.accuracy ?? null;
      setGps({ on, perm, acc });
    })();
  }, []);
  return (
    <Screen back eyebrow="Perfil · ligações" title="Dispositivos">
      <Up>
        <Row first left={<Av t="▯" me />} title="Este telefone" sub={gps.perm !== 'granted' ? 'Sem acesso à localização' : !gps.on ? 'Localização desligada' : gps.acc ? `GPS activo · precisão ±${Math.round(gps.acc)} m` : 'GPS activo'} right={<St t={gps.perm === 'granted' && gps.on ? 'Activo' : 'Desligado'} tone={gps.perm === 'granted' && gps.on ? 'o' : 'a'} />} href="/permissoes" />
        <Row left={<Av t="⌚" />} title="Relógio GPS" sub="Garmin, Polar, Coros: na versão instalada da app" right={<St t="Em breve" tone="m" />} />
        <Row left={<Av t="♡" />} title="Cinta cardíaca (Bluetooth)" sub="Precisa da versão instalada da app" right={<St t="Em breve" tone="m" />} />
      </Up>
      <Up delay={80}>
        <Lab>Para as competições</Lab>
        <KV rows={[['Race e território', 'GPS do telefone'], ['Recordes oficiais', 'Precisam de ritmo cardíaco'], ['Sem FC', 'Marcas ficam como não oficiais']]} />
      </Up>
      <Up delay={160}>
        <P>Os dados de saúde ficam no teu telefone até decidires partilhar.</P>
      </Up>
    </Screen>
  );
}

/* ═════════════ MO7 · Recuperação (estimada pelo esforço: sem dados de sono no Expo Go) ═════════════ */
export function RecuperacaoScreen() {
  const ev = useApi<any>('/evolucao');
  const hq = useApi<any>('/eu/saude', { refocus: false });
  const e = ev.data;
  const h = hq.data;
  const score: number = e?.recuperacao ?? 0;
  const sleep = h?.sonoMin?.valor;
  const hr = h?.fcRepouso;
  const load = score >= 70 ? 'Moderado' : score >= 50 ? 'Alto' : 'Muito alto';
  return (
    <Screen back eyebrow="Hoje" title="Recuperação">
      {!e ? (
        ev.error ? <Problem error={ev.error} onRetry={ev.reload} /> : <Loading />
      ) : (
        <>
          <Up>
            <Card tone="orange">
              <Lab color={C.ink}>{score >= 70 ? 'Bom dia para correr' : score >= 50 ? 'Corrida leve' : 'Dia de descanso'}</Lab>
              <Big n={String(score)} unit="de 100" size={64} />
              <Text style={{ fontFamily: 'Outfit_400Regular', fontSize: 13, lineHeight: 18, color: C.ink }}>{score >= 70 ? 'A distância desta semana está dentro do normal.' : 'Esta semana já vais acima da tua média. Dá tempo ao corpo para recuperar.'}</Text>
            </Card>
          </Up>
          <KV
            rows={[
              ...(sleep != null ? [['Sono', `${Math.floor(sleep / 60)} h ${String(sleep % 60).padStart(2, '0')} · ${sleep >= 420 ? 'bom' : 'curto'}`] as [string, string]] : []),
              ...(hr?.valor != null ? [['FC em repouso', `${hr.valor} bpm · ${(hr.diferenca ?? 0) > 3 ? 'acima do normal' : 'normal'}`] as [string, string]] : []),
              ['Esforço semanal', `${load} · ${dec(e.estaSemanaKm, 1)} km`],
              ['Semanas seguidas', String(e.semanasSeguidas)],
            ]}
          />
          {score >= 50 ? (
            <Row first left={<Av t={score >= 70 ? '40' : '25'} />} title={score >= 70 ? 'Corrida · 40 min' : 'Corrida leve · 25 min'} sub={score >= 70 ? 'Ao teu ritmo normal' : 'A um ritmo confortável'} right={<Mini label="Planear" filled href="/nova-corrida" />} />
          ) : null}
          {!h?.ligado ? <P>Sono e FC em repouso entram quando ligares a Apple Saúde, o Health Connect ou um relógio.</P> : null}
        </>
      )}
    </Screen>
  );
}

/* ═════════════ FU8 · Cartão de resultado ═════════════ */
export function CartaoScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const list = useApi<any[]>(id ? null : '/actividades', { refocus: false });
  const actId = id ?? list.data?.find((a) => a.desporto === 'corrida')?.id ?? null;
  const q = useApi<any>(actId ? `/actividades/${actId}` : null);
  const [fmtI, setFmt] = useState(0);
  const a = q.data;
  const share = async () => {
    if (!a) return;
    const msg = `Corrida · ${km(a.distanciaM)} km em ${dur(a.tempoMovimentoS)} (${pace(a.ritmoSKm)} /km) · MUNTU RUN`;
    try {
      if (Platform.OS === 'web' && typeof navigator !== 'undefined' && (navigator as any).share) await (navigator as any).share({ text: msg });
      else await Share.share({ message: msg });
    } catch {}
  };
  return (
    <Screen back eyebrow="Partilhar" title="Cartão" footer={<Btn label="Partilhar" disabled={!a} onPress={share} />}>
      {!a ? (
        q.error || list.error ? <Problem error={q.error ?? list.error} onRetry={list.error ? list.reload : q.reload} /> : list.data && !actId ? <Empty title="Sem corridas para partilhar" action={<Mini label="Nova corrida" href="/nova-corrida" />} /> : <Loading />
      ) : (
        <>
          <Up>
            <View style={{ backgroundColor: C.ink, padding: 20, gap: 14, aspectRatio: fmtI === 1 ? 9 / 14 : 1 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Icon name="run" color={C.accent} />
                  <Text style={[T.lab, { color: C.paper }]}>MUNTU RUN</Text>
                </View>
                <Text style={[T.small, { color: C.dkMuted }]}>{dayMonth(a.inicio)}</Text>
              </View>
              {fmtI !== 2 && a.percurso?.length > 1 ? <RealMap dark height={140} route={a.percurso.map(toLL)} fit={a.percurso.map(toLL)} interactive={false} /> : <View style={{ flex: 1 }} />}
              <View style={{ flex: 1 }} />
              <Text style={{ fontFamily: 'Outfit_300Light', fontSize: 72, lineHeight: 74, color: C.accent }}>{dur(a.tempoMovimentoS)}</Text>
              <Text style={[T.lab, { color: C.paper }]}>{`${km(a.distanciaM)} km · ${pace(a.ritmoSKm)} /km`}</Text>
            </View>
          </Up>
          <Up delay={80}>
            <Seg options={['Quadrado', 'Story', 'Sem mapa']} value={fmtI} onChange={setFmt} />
          </Up>
          <Up delay={160}>
            <P>O percurso já vem sem o início e o fim perto de casa (zona privada).</P>
          </Up>
        </>
      )}
    </Screen>
  );
}

/* ═════════════ FU14 · Actividades em revisão ═════════════ */
export function RevisaoScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const acts = useApi<any[]>(id ? null : '/actividades');
  const list = (acts.data ?? []).filter((a) => a.desporto === 'corrida' && a.estado !== 'valida');
  const actId = id ?? list[0]?.id ?? null;
  const q = useApi<any>(actId ? `/actividades/${actId}` : null);
  const [msg, setMsg] = useState<string | null>(null);
  const a = q.data;
  if (!actId) {
    return (
      <Screen back eyebrow="Corridas" title="Em revisão">
        {acts.error ? <Problem error={acts.error} onRetry={acts.reload} /> : acts.data ? <Empty title="Nada em revisão" sub="Não tens corridas pendentes de revisão." /> : <Loading />}
      </Screen>
    );
  }
  if (!a) return <Screen back eyebrow="Corridas" title="Em revisão">{q.error ? <Problem error={q.error} onRetry={q.reload} /> : <Loading />}</Screen>;
  const route: LL[] = (a.percurso ?? []).map(toLL);
  const flags: { fromM: number; toM: number; maxKmh: number }[] = a['troçosInvalidos'] ?? [];
  // Pontos de cada troço marcado, a vermelho por cima do percurso.
  const cum: number[] = [0];
  for (let i = 1; i < route.length; i++) cum.push(cum[i - 1]! + dist(route[i - 1]!, route[i]!));
  const bad = flags.map((f) => ({ coords: route.filter((_, i) => cum[i]! >= f.fromM && cum[i]! <= f.toM), color: C.bad })).filter((r) => r.coords.length > 1);
  const f0 = flags[0];
  const kmTxt = (m: number) => Math.max(1, Math.ceil(m / 1000));
  const ask = async () => {
    try {
      await api(`/actividades/${a.id}/revisao`, { method: 'POST' });
      setMsg('Pedido enviado. A equipa MUNTU responde em 48 h.');
      q.reload();
    } catch (e) {
      setMsg((e as Error).message);
    }
  };
  return (
    <Screen
      back
      eyebrow={`Corrida · ${when(a.inicio)}`}
      title="Em revisão"
      footer={
        a.estado === 'revisao' ? (
          <Two ratio={[1, 1.5]}>
            <Btn2 label="Aceitar" onPress={() => (router.canGoBack() ? router.back() : router.replace('/treinar'))} />
            <Btn label="Pedir revisão" onPress={ask} />
          </Two>
        ) : undefined
      }
    >
      {f0 ? <Note tone="r">{`Entre o km ${kmTxt(f0.fromM)} e o km ${kmTxt(f0.toM) + (kmTxt(f0.toM) === kmTxt(f0.fromM) ? 1 : 0)} a velocidade passou de ${Math.round(f0.maxKmh)} km/h. Esse troço não conta para rankings, territórios e recompensas.`}</Note> : null}
      {a.estado === 'em_analise' ? <Note tone="a">Em análise pela equipa MUNTU. Respondemos em 48 h.</Note> : null}
      {route.length > 1 ? <RealMap height={180} route={route} routes={bad} fit={route} interactive={false} /> : null}
      <KV rows={[['Distância válida', `${km(a.distanciaValidaM ?? a.distanciaM, 1)} de ${km(a.distanciaM, 1)} km`], ['Conta para a sequência', 'Sim'], ['Conta para rankings', a.estado === 'valida' ? 'Sim' : 'Não, até rever']]} />
      <P>{msg ?? 'Se o GPS falhou, pede revisão. A equipa MUNTU responde em 48 h.'}</P>
    </Screen>
  );
}
