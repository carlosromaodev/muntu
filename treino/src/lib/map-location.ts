import {useCallback,useRef,useState} from 'react';
import {useFocusEffect} from 'expo-router';
import * as Location from 'expo-location';
import {haptic} from '../motion';
import {askLocation,locationStatus,currentPosition} from './permissions';
import {LUANDA,dist,type LL} from './geo';
import {DEMO_WORLD,DEMO_CENTER} from './demo-config';
type LocateStatus='loading'|'ready'|'permission'|'unavailable';
/** O mapa recebe a posição só enquanto o Início está em foco. Não grava uma corrida,
 * nem envia a posição em directo aos outros atletas. */
export function useMapLocation(enabled: boolean) {
  const [here, setHere] = useState<LL | null>(DEMO_WORLD?DEMO_CENTER:null);
  const [center, setCenter] = useState<LL>(DEMO_WORLD?DEMO_CENTER:LUANDA);
  const [camera, setCamera] = useState<LL | null>(null);
  const [recenterKey, setRecenterKey] = useState(0);
  const [status, setStatus] = useState<LocateStatus>(DEMO_WORLD?'ready':'loading');
  const [revision, setRevision] = useState(0);
  const centered = useRef(false);
  const latest = useRef<LL | null>(null);
  const region = useCallback((p: LL) => setCenter(c => dist(c, p) > 500 ? p : c), []);
  useFocusEffect(useCallback(() => {
    if (!enabled||DEMO_WORLD) return;
    let alive = true;
    let watcher: Location.LocationSubscription | undefined;
    const accept = (coords: { latitude: number; longitude: number }) => {
      if (!alive) return;
      const p = { latitude: coords.latitude, longitude: coords.longitude };
      latest.current = p;
      setHere(p);
      setStatus('ready');
      if (!centered.current) {
        centered.current = true;
        setCamera(p);
        setCenter(p);
        setRecenterKey(k => k + 1);
      }
    };
    void (async () => {
      if (await locationStatus() !== 'granted') {
        if (alive) { setStatus('permission'); setHere(null); latest.current = null; centered.current = false; }
        return;
      }
      if (!alive) return;
      setStatus(latest.current ? 'ready' : 'loading');
      void currentPosition().then(accept).catch(() => { if (alive && !latest.current) setStatus('unavailable'); });
      try {
        const sub = await Location.watchPositionAsync({ accuracy: Location.Accuracy.Balanced, distanceInterval: 25, timeInterval: 5000 }, p => accept(p.coords));
        if (alive) watcher = sub; else sub.remove();
      } catch { if (alive && !latest.current) setStatus('unavailable'); }
    })();
    return () => { alive = false; watcher?.remove(); };
  }, [enabled, revision]));
  const locate = async () => {
    haptic('select');
    if(DEMO_WORLD){setCamera(DEMO_CENTER);setCenter(DEMO_CENTER);setRecenterKey(k=>k+1);return;}
    if (await locationStatus() !== 'granted') {
      if (await askLocation() !== 'granted') { setStatus('permission'); return; }
      centered.current = false;
      setRevision(k => k + 1);
    } else if (latest.current) {
      setCamera(latest.current);
      setCenter(latest.current);
      setRecenterKey(k => k + 1);
    } else {
      centered.current = false;
      setRevision(k => k + 1);
    }
  };
  return { here, center, camera, recenterKey, status, locate, region };
}
