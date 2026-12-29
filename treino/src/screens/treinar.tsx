import {lengthError} from '../lib/ux-rules';
import React, { useEffect, useState } from 'react';
import {Text,View,ScrollView} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {StatusIsland} from '../status-island';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { router, useLocalSearchParams } from 'expo-router';
import { useKeepAwake } from 'expo-keep-awake';
import { C, T } from '../theme';
import { haptic, RM } from '../motion';
import { sound } from '../sound';
import { prepare, say, timerPack, voiceReady } from '../voice';
import { useFit } from '../responsive';
import { ActivityControls, mmss } from '../activity';
import { Av, Btn, Empty, Input, Lab, Loading, Mini, P, Problem, Row, Screen, St, Toggle, Two, Up } from '../ui';
import { Choice } from '../kit';
import { useTreino } from '../store';
import { api } from '../lib/api';
import { useApi } from '../lib/query';

type Timer = { id?: string; nome: string; tipo: string; trabalhoS: number; descansoS: number; rondas: number; exercicios?: unknown[] | null };
const PRESETS: Timer[] = [
  { nome: 'Acelerações', tipo: 'aceleracoes', trabalhoS: 20, descansoS: 40, rondas: 8 },
  { nome: 'Ritmo curto', tipo: 'curto', trabalhoS: 60, descansoS: 60, rondas: 6 },
  { nome: 'Ritmo longo', tipo: 'longo', trabalhoS: 180, descansoS: 90, rondas: 4 },
  { nome: 'Corrida leve', tipo: 'leve', trabalhoS: 600, descansoS: 0, rondas: 1 },
];
const inRange = (n: number, min: number, max: number) => Number.isInteger(n) && n >= min && n <= max;
const validTimer = (t: Timer) => t.tipo === 'livre' && !t.exercicios?.length &&
  inRange(t.trabalhoS, 5, 3600) && inRange(t.descansoS, 0, 3600) && inRange(t.rondas, 1, 100);
const timerHref = (t: Timer) => (t.id ? `/temporizador?id=${t.id}` : `/temporizador?tipo=${t.tipo}`);
const timerSub = (t: Timer) => (t.descansoS ? `${t.rondas} × ${t.trabalhoS} s / ${t.descansoS} s` : t.rondas > 1 ? `${t.rondas} × ${t.trabalhoS} s` : `${t.trabalhoS} s`);

export function TemporizadoresScreen() {
  const q = useApi<Timer[]>('/temporizadores');
  const [make, setMake] = useState(false);
  const [nome, setNome] = useState('');
  const [w, setW] = useState('30');
  const [r, setR] = useState('15');
  const [n, setN] = useState('8');
  const [err, setErr] = useState<string | null>(null);
  const [pick, setPick] = useState(0);
  const voice = useTreino((x) => x.voice);
  const setVoice = useTreino((x) => x.setVoice);
  const timers = q.data?.filter(validTimer);
  const timer = { nome: nome.trim(), tipo: 'livre', trabalhoS: Number(w), descansoS: Number(r), rondas: Number(n) };
  const valid = timer.nome.length >= 2 && validTimer(timer);
  const [saving, setSaving] = useState(false);
  const save = async () => {
    if (!valid || saving) return;
    setErr(null);
    setSaving(true);
    try {
      await api('/temporizadores', { method: 'POST', body: timer });
      haptic('success');
      setMake(false);
      setNome('');
      q.reload();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setSaving(false);
    }
  };
  return (
    <Screen back eyebrow="Corrida · tempo" title="Intervalos" footer={make ? <Btn label={saving ? 'A guardar…' : 'Guardar'} disabled={!valid || saving} onPress={save} /> : <Btn label="Iniciar intervalos" href={timerHref(PRESETS[pick]!)} />}>
      {make ? (
        <Up style={{ gap: 10 }}>
          <Input label="Nome" validate={v=>lengthError(v,2,40)} value={nome} onChangeText={setNome} placeholder="Intervalos na Marginal" maxLength={40} />
          <Two>
            <Input label="Corrida (s)" validate={v=>!/^\d+$/.test(v)||Number(v)<5||Number(v)>3600?'Entre 5 e 3600 segundos.':null} value={w} onChangeText={setW} keyboardType="number-pad" />
            <Input label="Recuperação (s)" validate={v=>!/^\d+$/.test(v)||Number(v)>3600?'Entre 0 e 3600 segundos.':null} value={r} onChangeText={setR} keyboardType="number-pad" />
          </Two>
          <Input label="Rondas" validate={v=>!/^\d+$/.test(v)||Number(v)<1||Number(v)>100?'Entre 1 e 100 rondas.':null} hint="1 a 100 rondas. Corrida de 5 a 3600 s e recuperação de 0 a 3600 s." value={n} onChangeText={setN} keyboardType="number-pad" />
          {err ? <Problem error={err} /> : null}
          <Mini label="Cancelar" onPress={() => setMake(false)} />
        </Up>
      ) : null}
      <P>Alterna corrida e recuperação. O temporizador funciona sem gravar GPS.</P>
      <Up delay={make ? 80 : 0} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {PRESETS.map((t, i) => (
          <Choice key={t.tipo} t={t.nome} s={timerSub(t)} on={pick === i} onPress={() => setPick(i)} style={{ flexBasis: '46%' }} />
        ))}
      </Up>
      <Up delay={80} style={{ gap: 12 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Lab>Os teus</Lab>
          {!make ? <Mini label="Criar" onPress={() => setMake(true)} /> : null}
        </View>
        {timers ? (
          timers.length ? (
            timers.map((t, i) => (
              <Row
                key={t.id}
                first={i === 0}
                left={<Av t={String(Math.round((t.trabalhoS + t.descansoS) * t.rondas / 60) || t.rondas)} />}
                title={t.nome}
                sub={timerSub(t)}
                right={<Mini label="Iniciar" filled={i === 0} href={timerHref(t)} />}
              />
            ))
          ) : (
            <P>Ainda não criaste nenhum. Ficam guardados na tua conta.</P>
          )
        ) : q.error ? (
          <Problem error={q.error} onRetry={q.reload} />
        ) : (
          <Loading />
        )}
        <Toggle title="Contar em voz alta" sub="Contagem no fim de cada fase" value={voice} onChange={setVoice} />
      </Up>
    </Screen>
  );
}


export function TemporizadorScreen() {
  const p = useLocalSearchParams<{ id?: string; tipo?: string }>();
  const mine = useApi<Timer[]>(p.id ? '/temporizadores' : null, { refocus: false });
  const t = p.id ? mine.data?.find((x) => x.id === p.id && validTimer(x)) : PRESETS.find((x) => x.tipo === p.tipo);
  if (!t) return (
    <Screen back title="Intervalos">
      {mine.error ? <Problem error={mine.error} onRetry={mine.reload} /> : p.id && !mine.data ? <Loading /> :
        <Empty title="Intervalo indisponível" sub="Escolhe outro intervalo para a tua corrida." action={<Mini filled label="Ver intervalos" href="/temporizadores" />} />}
    </Screen>
  );
  return <TimerRun key={t.id ?? t.tipo} t={t} />;
}
function TimerRun({ t }: { t: Timer }) {
  useKeepAwake();
  const ins=useSafeAreaInsets();
  const { fit } = useFit();
  const WORK = t.trabalhoS;
  const REST = t.descansoS;
  const ROUNDS = t.rondas;
  const [paused, setPaused] = useState(false);
  const [st, setSt] = useState({ round: 1, work: true, left: WORK, done: false });
  const total = ROUNDS * (WORK + REST);
  useEffect(() => {
    prepare(timerPack(ROUNDS, [])).catch(() => {});
  }, []);
  useEffect(() => {
    if (st.done) {
      say({ chave: 'treino-feito' }, { ttl: 30_000 });
      return;
    }
    const n = ({ 3: 'tres', 2: 'dois', 1: 'um' } as Record<number, string>)[st.left];
    if (n && voiceReady('tres')) {
      say({ chave: n }, { now: true, ttl: 900 });
      return;
    }
    const begins = st.left === (st.work ? WORK : REST);
    if (!begins) return;
    if (st.work) {
      const last = ROUNDS > 1 && st.round === ROUNDS;
      say(last ? [{ chave: 'trabalho' }, { chave: 'ultima' }] : { chave: 'trabalho' }, { now: true, ttl: 3000 });
    } else if (st.round < ROUNDS) {
      say([{ chave: 'descanso' }, ...(ROUNDS > 1 ? [{ chave: 'ronda', vars: { n: st.round + 1, total: ROUNDS } }] : [])], { now: true, ttl: Math.max(3000, REST * 1000 - 3000) });
    }
  }, [st.left, st.work, st.round, st.done]);
  const elapsed = (st.round - 1) * (WORK + REST) + (st.work ? WORK - st.left : WORK + REST - st.left);
  useEffect(() => {
    if (paused || st.done) return;
    const id = setTimeout(() => {
      setSt((s) => {
        if (s.left > 1) {
          if (s.left <= 4) {
            haptic('tap');
            if (!voiceReady('tres')) sound('tick'); // com a voz, o 3-2-1 é dito
          }
          return { ...s, left: s.left - 1 };
        }
        haptic('heavy');
        sound('go');
        if (s.work && REST > 0) return { ...s, work: false, left: REST };
        if (s.round >= ROUNDS) {
          sound('sucesso');
          return { ...s, left: 0, done: true };
        }
        return { round: s.round + 1, work: true, left: WORK, done: false };
      });
    }, 1000);
    return () => clearTimeout(id);
  }, [paused, st, WORK, REST, ROUNDS]);

  const phase = st.work ? WORK : REST;
  const fill = useSharedValue(1);
  useEffect(() => {
    fill.value = withTiming(st.done?0:Math.max(0, (st.left - (paused?0:1)) / Math.max(phase,1)), { duration: 1000, easing: Easing.linear, reduceMotion: RM });
  }, [st.left,phase,fill,paused,st.done]);
  const a = useAnimatedStyle(() => ({ height: `${fill.value * 100}%` }));

  return (
    <Screen dark bare scroll={false} flush>
      <View style={{flex:1,paddingHorizontal:16,paddingTop:10,gap:12,paddingBottom:ins.bottom+10}}>
        <StatusIsland label={st.done?'Intervalo concluído':paused?'Em pausa':st.work?'Corrida':'Recuperação'} detail={t.nome} icon="timer"/>
        <ScrollView style={{flex:1}} contentContainerStyle={{gap:14,paddingBottom:12}} showsVerticalScrollIndicator={false}>
        <Lab>{st.done ? `${t.nome} · terminado` : `${t.nome} · ronda ${st.round} de ${ROUNDS}`}</Lab>
        <View style={{ height:fit(240),backgroundColor:C.dk2,overflow:'hidden',borderRadius:26 }}>
          <Animated.View style={[{ position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: st.work ? C.accent : C.dkLine }, a]} />
          <Text style={[T.lab, { position: 'absolute', left: 14, top: 12, color: st.work ? C.ink : C.paper }]}>{st.done ? 'Feito' : st.work ? 'Corrida' : 'Recuperação'}</Text>
          <Text style={{ position: 'absolute', right: 14, bottom: 4, fontFamily: 'Outfit_300Light', fontSize: fit(120), lineHeight: fit(124), color: C.paper, fontVariant: ['tabular-nums'] }}>{mmss(st.left)}</Text>
        </View>
        <View style={{ flexDirection: 'row', gap: 4 }}>
          {(
            [
              [`${WORK} s`, 'Corrida', st.work && !st.done],
              [REST ? `${REST} s` : '—', 'Recuperação', !st.work],
              [mmss(Math.max(0, total - elapsed)), 'Restante', false],
            ] as [string, string, boolean][]
          ).map(([v, k, on]) => (
            <View key={k} style={{ flex:1,padding:11,gap:4,borderRadius:18,backgroundColor:on?C.accent:C.dk2 }}>
              <Text style={{ fontFamily: 'Outfit_300Light', fontSize: 21, color: on ? C.ink : C.paper }}>{v}</Text>
              <Text style={[T.tab, { color: on ? C.ink : C.dkMuted }]}>{k}</Text>
            </View>
          ))}
        </View>
        {!st.done ? (
          <>
            <Row first left={<Av t={String(st.round)} me />} title={st.work ? 'Corrida' : 'Recuperação'} right={<St t="Agora" tone="o" />} />
            {st.work && REST ? <Row title={`Recuperação · ${mmss(REST)}`} right={<St t="A seguir" />} /> : st.round < ROUNDS ? <Row title={`Corrida · ${mmss(WORK)}`} right={<St t="A seguir" />} /> : null}
          </>
        ) : null}
        </ScrollView><View style={{backgroundColor:C.dk2,borderWidth:1,borderColor:C.dkLine,borderRadius:28,padding:12,gap:8}}>
        {st.done ? (
          <Btn label="Fechar" onPress={() => router.canGoBack() ? router.back() : router.replace('/temporizadores')} />
        ) : (
          <ActivityControls paused={paused} onToggle={() => setPaused(!paused)} lapLabel="Saltar" onLap={() => setSt((s) => ({ ...s, left: 1 }))} onFinish={() => router.canGoBack() ? router.back() : router.replace('/temporizadores')} />
        )}
        </View>
      </View>
    </Screen>
  );
}
