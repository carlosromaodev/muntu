import { useCallback, useEffect, useRef, useState } from 'react';
import * as Location from 'expo-location';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { dist, type LL } from './geo';
import { useSession } from './api';
import {DEMO_WORLD,DEMO_CENTER} from './demo-config';

/**
 * No Expo Go mantém o ecrã aberto enquanto gravas a corrida.
 * Filtra leituras más (precisão pior que 25 m, saltos impossíveis) e guarda
 * os pontos no formato da API: [lat, lng, segundos desde o início].
 */
export type TrackState = 'idle' | 'running' | 'paused';
export type Track = { inicio: string; fim: string; pontos: [number, number, number][]; tempoMovimentoS: number; distanciaM: number };

const MAX_ACC_M = 25;
let trackerNumber = 0;
const MAX_SPEED_MS = 12; // 43 km/h: acima disto é um salto do GPS, não uma pessoa

export function useTracker(opts: { maxSpeed?: number } = {}) {
  const [state, setState] = useState<TrackState>('idle');
  const [distM, setDistM] = useState(0);
  const [movingS, setMovingS] = useState(0);
  const [pos, setPos] = useState<LL | null>(null);
  const [acc, setAcc] = useState<number | null>(null);
  const [route, setRoute] = useState<LL[]>([]);
  const [splits, setSplits] = useState<number[]>([]);
  const [error, setError] = useState<string | null>(null);

  const st = useRef({ state: 'idle' as TrackState, startedAt: 0, movingMs: 0, runSince: 0, dist: 0, last: null as (LL & { t: number }) | null, pts: [] as [number, number, number][], recent: [] as { t: number; d: number }[], kmMarks: [] as number[] });
  const sub = useRef<Location.LocationSubscription | null>(null);
  const opening = useRef<Promise<boolean> | null>(null);
  const generation = useRef(0);
  const instance = useRef<number | null>(null);
  if (instance.current === null) instance.current = ++trackerNumber;
  const awake = useRef<{ tag: string; promise: Promise<void> } | null>(null);
  const releaseAwake = useCallback(() => {
    const held = awake.current;
    awake.current = null;
    if (held) void held.promise.then(() => deactivateKeepAwake(held.tag)).catch(() => {});
  }, []);

  const moving = () => {
    const s = st.current;
    return Math.round((s.movingMs + (s.state === 'running' ? Date.now() - s.runSince : 0)) / 1000);
  };

  // relógio: um tique por segundo enquanto grava
  useEffect(() => {
    if (state !== 'running') return;
    const id = setInterval(() => setMovingS(moving()), 1000);
    return () => clearInterval(id);
  }, [state]);

  const onFix = useCallback((l: Location.LocationObject) => {
    const s = st.current;
    const p: LL = { latitude: l.coords.latitude, longitude: l.coords.longitude };
    setPos(p);
    setAcc(l.coords.accuracy ?? null);
    if (s.state !== 'running') return;
    if ((l.coords.accuracy ?? 99) > MAX_ACC_M) return;
    const now = l.timestamp || Date.now();
    // Descarta valores em cache anteriores à partida e pontos fora de ordem.
    if (now < s.runSince || (s.last && now <= s.last.t)) return;
    const t = Math.round((now - s.startedAt) / 1000);
    if (s.last) {
      const d = dist(s.last, p);
      const dt = Math.max(1, (now - s.last.t) / 1000);
      if (d / dt > (opts.maxSpeed ?? MAX_SPEED_MS)) return;
      if (d < 2) return; // parado: não soma ruído
      s.dist += d;
      const km = Math.floor(s.dist / 1000);
      if (km > s.kmMarks.length) {
        const mv = moving();
        const prev = s.kmMarks.reduce((a, b) => a + b, 0);
        s.kmMarks.push(mv - prev);
        setSplits([...s.kmMarks]);
      }
    }
    s.last = { ...p, t: now };
    s.pts.push([Math.round(p.latitude * 1e6) / 1e6, Math.round(p.longitude * 1e6) / 1e6, t]);
    s.recent.push({ t: moving(), d: s.dist });
    while (s.recent.length > 2 && s.recent[0]!.t < moving() - 30) s.recent.shift();
    setDistM(s.dist);
    setRoute((r) => [...r, p]);
  }, [opts.maxSpeed]);

  /** Liga o GPS (antes de começar, para já haver posição e precisão). */
  const warmUp = useCallback(async () => {
    const session = useSession.getState();
    if (!session.userId || !session.accessToken) {
      setError('Entra na tua conta para gravar a corrida.');
      return false;
    }
    if (sub.current) return true;
    if(DEMO_WORLD){
      // The demonstration emits synthetic fixes, not the device's position.
      const tick=()=>{const t=moving(),r=180,a=t*3.1/r;onFix({timestamp:Date.now(),coords:{latitude:DEMO_CENTER.latitude+Math.sin(a)*r*.000009,longitude:DEMO_CENTER.longitude+(Math.cos(a)-1)*r*.0000091,accuracy:5,altitude:null,altitudeAccuracy:null,heading:null,speed:3.1}});};
      tick();const timer=setInterval(tick,1000);sub.current={remove:()=>clearInterval(timer)} as Location.LocationSubscription;setError(null);return true;
    }
    if (opening.current) return opening.current;
    const version = generation.current;
    const valid = () => generation.current === version && useSession.getState().userId === session.userId;
    // A contagem e o ecrã ao vivo podem pedir o mesmo GPS em simultâneo.
    const request = (async () => {
      const perm = await Location.requestForegroundPermissionsAsync().catch(() => null);
      if (!valid()) return false;
      if (perm?.status !== 'granted') {
        setError('Sem acesso à localização. Dá permissão em Definições do telemóvel.');
        return false;
      }
      try {
        if (!(await Location.hasServicesEnabledAsync())) {
          if (valid()) setError('Liga a localização do telemóvel para gravar a corrida.');
          return false;
        }
        if (!valid()) return false;
        const watch = await Location.watchPositionAsync({ accuracy: Location.Accuracy.BestForNavigation, timeInterval: 1000, distanceInterval: 0 }, onFix);
        if (!valid()) {
          watch.remove();
          return false;
        }
        sub.current = watch;
        setError(null);
        return true;
      } catch {
        if (valid()) setError('Não foi possível ligar o GPS. Liga a localização do telemóvel.');
        return false;
      }
    })();
    opening.current = request;
    try {
      return await request;
    } finally {
      if (opening.current === request) opening.current = null;
    }
  }, [onFix]);

  const start = useCallback(async () => {
    if (!(await warmUp()) || !sub.current) return false;
    const s = st.current;
    if (s.state !== 'idle') return s.state === 'running';
    Object.assign(s, { state: 'running', startedAt: Date.now(), runSince: Date.now(), movingMs: 0, dist: 0, last: null, pts: [], recent: [], kmMarks: [] });
    setDistM(0);
    setMovingS(0);
    setRoute([]);
    setSplits([]);
    setState('running');
    const tag = `treino-${instance.current}-${generation.current}`;
    awake.current = { tag, promise: activateKeepAwakeAsync(tag) };
    void awake.current.promise.catch(() => {});
    return true;
  }, [warmUp]);

  const pause = useCallback(() => {
    const s = st.current;
    if (s.state !== 'running') return;
    s.movingMs += Date.now() - s.runSince;
    s.state = 'paused';
    s.last = null; // ao voltar não liga o ponto de antes com o de depois
    setState('paused');
    setMovingS(moving());
  }, []);
  const resume = useCallback(() => {
    const s = st.current;
    if (s.state !== 'paused') return;
    s.runSince = Date.now();
    s.state = 'running';
    setState('running');
  }, []);

  const stop = useCallback((): Track | null => {
    const s = st.current;
    if (s.state === 'idle') return null;
    if (s.state === 'running') s.movingMs += Date.now() - s.runSince;
    s.state = 'idle';
    setState('idle');
    generation.current++;
    sub.current?.remove();
    sub.current = null;
    releaseAwake();
    return { inicio: new Date(s.startedAt).toISOString(), fim: new Date().toISOString(), pontos: s.pts, tempoMovimentoS: Math.round(s.movingMs / 1000), distanciaM: s.dist };
  }, [releaseAwake]);

  /** Cancela preparação em repouso sem produzir actividade. A chamada também
   * invalida o pedido de GPS que ainda não terminou. */
  const reset = useCallback(() => {
    if (st.current.state !== 'idle') return;
    generation.current++;
    opening.current = null;
    sub.current?.remove();
    sub.current = null;
    releaseAwake();
    setDistM(0); setMovingS(0); setRoute([]); setSplits([]); setError(null); setAcc(null); setPos(null);
    Object.assign(st.current, { dist: 0, pts: [], recent: [], kmMarks: [], last: null });
  }, [releaseAwake]);

  useEffect(
    () => () => {
      generation.current++;
      opening.current = null;
      sub.current?.remove();
      sub.current = null;
      releaseAwake();
    },
    [releaseAwake],
  );

  // ritmo dos últimos ~30 s
  const r = st.current.recent;
  const curPace = r.length >= 2 && r[r.length - 1]!.d - r[0]!.d > 15 ? (r[r.length - 1]!.t - r[0]!.t) / ((r[r.length - 1]!.d - r[0]!.d) / 1000) : null;
  const avgPace = distM > 50 ? movingS / (distM / 1000) : null;
  return { state, distM, movingS, pos, acc, route, splits, error, curPace, avgPace, warmUp, start, pause, resume, stop, reset, startPoint: route[0] ?? null };
}
