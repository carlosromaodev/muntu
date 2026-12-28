import { useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { api, uuidv7, useSession } from './api';
import { useTracker } from './tracker';
import { dist } from './geo';
import { lastResult, queue } from './pending';
import { haptic } from '../motion';
import { sound, preloadSounds } from '../sound';
import { prepare, runPack, say, paceVars } from '../voice';
import { useHomeRunUI } from './home-run-ui';

type Mode = 'livre' | 'territorio';
type PendingRun = { body: { id: string; desporto: 'corrida'; inicio: string; fim: string; pontos: [number,number,number][]; tempoMovimentoS: number; fonte: 'telefone' }; distance: number; ownerId: string | null };
type Phase = 'home' | 'ready' | 'countdown' | 'running' | 'paused' | 'confirm' | 'saving' | 'result';

/** Mesmo GPS e contrato de gravação do Recorder. Só a apresentação e a
 * coordenação da sessão pertencem ao Início. */
export function useHomeRun(onExit?:()=>void) {
  const exitRef=useRef(onExit);exitRef.current=onExit;
  const tr = useTracker();
  const [mode, setMode] = useState<Mode | null>(null);
  const [count, setCount] = useState<number | null>(null);
  const [laps, setLaps] = useState(0);
  const [confirm, setConfirm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const [retry, setRetry] = useState(false);
  const [starting, setStarting] = useState(false);
  const generation = useRef(0);
  const lock = useRef(false);
  const current = useRef<PendingRun | null>(null);
  const modeRef = useRef<Mode | null>(null);
  const phase: Phase = !mode ? 'home' : saving ? 'saving' : result ? 'result' : confirm ? 'confirm' : count !== null ? 'countdown' : tr.state === 'running' ? 'running' : tr.state === 'paused' ? 'paused' : 'ready';

  const close = useCallback(() => {
    if (lock.current) return;
    generation.current++;
    modeRef.current = null;
    tr.reset();
    setMode(null); setCount(null); setConfirm(false); setLaps(0); setResult(null); setRetry(false); setStarting(false);
    current.current = null;
    useHomeRunUI.getState().setActive(false);
    exitRef.current?.();
  }, [tr.reset]);
  const open = (m: Mode) => {
    const session = useSession.getState();
    if (!session.userId || !session.accessToken) { router.push('/conta/numero?entrar=1'); return; }
    if (modeRef.current !== null) return;
    generation.current++;
    tr.reset();
    modeRef.current = m;
    setMode(m); setResult(null); setCount(null); setLaps(0);
    useHomeRunUI.getState().setActive(true);
    void tr.warmUp();
    preloadSounds();
    void prepare(runPack(m)).catch(() => {});
  };

  useEffect(() => () => {
    generation.current++;
    useHomeRunUI.getState().setActive(false);
  }, []);

  const begin = async () => {
    if (modeRef.current === null || lock.current || starting || count !== null || tr.state !== 'idle') return;
    const id = generation.current;
    setStarting(true);
    const ok = await tr.warmUp();
    if (id !== generation.current || modeRef.current === null) return;
    setStarting(false);
    if (ok) setCount(3);
  };
  useEffect(() => {
    if (count === null || !mode) return;
    const id = generation.current;
    if (count === 0) {
      void tr.start().then(ok => {
        if (id !== generation.current || modeRef.current === null) return;
        setCount(null);
        if (ok) { haptic('heavy'); sound('go'); say({ chave: 'inicio' }, { ttl: 10000 }); }
      });
      return;
    }
    haptic('tap'); sound('tick');
    const timer = setTimeout(() => setCount(c => c === null ? null : c - 1), 1000);
    return () => clearTimeout(timer);
  }, [count, mode, tr.start]);

  const toggle = () => {
    if (tr.state === 'running') { tr.pause(); say({ chave: 'pausa' }, { now: true, ttl: 4000 }); }
    else if (tr.state === 'paused') { tr.resume(); say({ chave: 'retoma' }, { now: true, ttl: 4000 }); }
  };
  const askFinish = () => { if (tr.state !== 'idle') { if (tr.state === 'running') tr.pause(); setConfirm(true); } };

  useFocusEffect(useCallback(() => {
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!modeRef.current) return false;
      if (lock.current) return true;
      if (tr.state !== 'idle') { tr.pause(); setConfirm(true); }
      else if (current.current) { return true; }
      else close();
      return true;
    });
    return () => back.remove();
  }, [tr.state, tr.pause, close]));

  const persist = async (data: PendingRun) => {
    if (lock.current) return;
    lock.current = true; setSaving(true); setRetry(false); setResult(null);
    try {
      if (!data.ownerId || useSession.getState().userId !== data.ownerId) throw new Error('Sessão alterada.');
      const r = await api('/actividades', { method: 'POST', body: data.body, timeoutMs: 30000 });
      lastResult.id = r.id; lastResult.data = r;
      if (r.recordes?.length) say({ chave: 'recorde' }, { ttl: 60000 });
      current.current = null; lock.current = false; setSaving(false); close();
      if (r.territorio?.conquistado) router.push({ pathname: '/territorio/conquistado', params: { id: r.id } });
      else router.push({ pathname: '/actividade', params: { id: r.id, novo: '1' } });
    } catch {
      try {
        await queue({ ...data.body, distanciaM: data.distance }, data.ownerId);
        current.current = null;
        setResult('Corrida guardada no telefone. Sincroniza quando a ligação voltar.');
      } catch (e) {
        setRetry(true);
        setResult('Não foi possível guardar a corrida. Tenta novamente antes de sair.');
      } finally { lock.current = false; setSaving(false); }
    }
  };
  const finish = () => {
    if (lock.current) return;
    const track = tr.stop();
    if (!track) return;
    setConfirm(false);
    if (track.pontos.length < 2 || track.distanciaM < 30) {
      setResult('Grava pelo menos 30 m com GPS para guardar uma corrida.');
      return;
    }
    say([{ chave: 'fim' }, { chave: 'resumo', vars: { km: Math.min(500, track.distanciaM / 1000), seg: Math.min(86400, track.tempoMovimentoS) } }], { ttl: 60000 });
    const data: PendingRun = {
      body: { id: uuidv7(), desporto: 'corrida', inicio: track.inicio, fim: track.fim, pontos: track.pontos, tempoMovimentoS: track.tempoMovimentoS, fonte: 'telefone' },
      distance: track.distanciaM, ownerId: useSession.getState().userId,
    };
    current.current = data;
    void persist(data);
  };
  const retrySave = () => { if (current.current) void persist(current.current); };
  const cancelFinish = () => setConfirm(false);
  const discard = () => { if (lock.current) return; tr.stop(); close(); };
  // Retém e anuncia a passagem de cada quilómetro, tal como o gravador existente.
  useEffect(() => {
    if (!tr.splits.length || tr.state === 'idle') return;
    const n = tr.splits.length, cur = tr.splits[n - 1]!;
    haptic('success'); sound('km');
    say([{ chave: 'km', vars: { n: Math.min(500,n) } }, { chave: 'ritmo', vars: paceVars(cur) }], { ttl: 40000 });
  }, [tr.splits.length]);
  const closeable = mode === 'territorio' && tr.state === 'running' && tr.distM >= 800 && !!tr.startPoint && !!tr.pos && dist(tr.startPoint, tr.pos) <= 50;
  const wasCloseable = useRef(false);
  useEffect(() => {
    if (closeable && !wasCloseable.current) { haptic('heavy'); sound('sucesso'); say({ chave: 'terr-fechado' }, { now: true, ttl: 15000 }); }
    wasCloseable.current = closeable;
  }, [closeable]);
  const gpsSaid = useRef(0);
  useEffect(() => {
    if (tr.state !== 'running' || tr.acc === null || tr.acc <= 40 || Date.now() - gpsSaid.current < 180000) return;
    gpsSaid.current = Date.now(); say({ chave: 'gps-fraco' }, { ttl: 10000 });
  }, [tr.state, tr.acc]);
  return { mode, phase, tr, count, laps, starting, result, retry, open, close, begin, toggle, askFinish, finish, cancelFinish, retrySave, discard, lap: () => setLaps(n => n + 1) };
}
export type HomeRun = ReturnType<typeof useHomeRun>;
