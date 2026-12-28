import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useFocusEffect, router } from 'expo-router';
import * as Location from 'expo-location';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, interpolate } from 'react-native-reanimated';
import { Icon, Mark, type IconName } from '../brand';
import { C, T } from '../theme';
import { RealMap } from '../realmap';
import type { TerritoryFC } from '../realmap.types';
import { Screen } from '../ui';
import { haptic } from '../motion';
import { useSession } from '../lib/api';
import { useApi } from '../lib/query';
import { askLocation, locationStatus, currentPosition, localNotify } from '../lib/permissions';
import { LUANDA, dist, type LL } from '../lib/geo';
import { flush, pendingCount } from '../lib/pending';
import { dec } from '../lib/fmt';
import { homeCommand, type HomeActivity, type HomeCommand } from '../lib/home-command';
import { useHomeRun, type HomeRun } from '../lib/home-run';
import { RunPanel } from './home-run-panel';
import { NoticeIsland, type Notice } from './home-notice-island';

type Home = { nome: string; semana: { feitos: number; objectivo: number }; territorio: { km2: number; celulas: number }; avisosPorLer: number };
type Place = { cidade?: string; zona?: string };
type LocateStatus = 'loading' | 'ready' | 'permission' | 'unavailable';
const notified = new Map<string, Set<string>>();
const spring = { stiffness: 280, damping: 29, mass: 0.85, overshootClamping: true };
const openRoute = (route: string) => router.push(route as never);

/** O mapa recebe a posição só enquanto o Início está em foco. Não grava uma corrida,
 * nem envia a posição em directo aos outros atletas. */
function useHomeLocation(enabled: boolean) {
  const [here, setHere] = useState<LL | null>(null);
  const [center, setCenter] = useState<LL>(LUANDA);
  const [camera, setCamera] = useState<LL | null>(null);
  const [recenterKey, setRecenterKey] = useState(0);
  const [status, setStatus] = useState<LocateStatus>('loading');
  const [revision, setRevision] = useState(0);
  const centered = useRef(false);
  const latest = useRef<LL | null>(null);
  const region = useCallback((p: LL) => setCenter(c => dist(c, p) > 500 ? p : c), []);
  useFocusEffect(useCallback(() => {
    if (!enabled) return;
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

function RoundControl({ icon, label, onPress, badge }: { icon: IconName; label: string; onPress: () => void; badge?: number }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => [s.roundControl, pressed && { backgroundColor: C.sand }]}>
    <Icon name={icon} size={22} color={C.ink} />
    {!!badge && <View style={s.badge}><Text style={s.badgeText}>{badge > 99 ? '99+' : badge}</Text></View>}
  </Pressable>;
}

function Shortcut({ icon, label, route }: { icon: IconName; label: string; route: string }) {
  return <Pressable accessibilityRole="button" onPress={() => { haptic('tap'); openRoute(route); }} style={s.shortcut}>
    <Icon name={icon} size={18} color={C.paper} /><Text style={s.shortcutText} numberOfLines={1}>{label}</Text>
  </Pressable>;
}

/** Um único contêiner persistente: o ícone e a ação permanecem no mesmo lugar.
 * A largura, altura e raio seguem a mola e podem inverter sem saltar. */
function CommandIsland({ command, expanded, setExpanded, width, brief, run }: { command: HomeCommand; expanded: boolean; setExpanded: (x: boolean) => void; width: number; brief: Home | null; run: HomeRun }) {
  const reduce = useReducedMotion();
  const max = Math.max(200, Math.min(width - 32, 440));
  const compact = Math.min(max, command.kind === 'run' ? 288 : command.kind === 'first' ? 318 : 350);
  const compactHeight = command.kind === 'defend' ? 82 : 76;
  const active = run.mode !== null;
  const runHeight = Math.min(352, Math.max(296, width * .78 + 42));
  const modeProgress = useSharedValue(0);
  const w = useSharedValue(compact);
  const h = useSharedValue(compactHeight);
  const copyAlpha = useSharedValue(1);
  const lastKind = useRef(command.kind);
  const progress = useSharedValue(0);
  useEffect(() => {
    w.value = reduce ? (active || expanded ? max : compact) : withSpring(active || expanded ? max : compact, spring);
    h.value = reduce ? (active ? runHeight : compactHeight) : withSpring(active ? runHeight : compactHeight, spring);
    modeProgress.value = reduce ? Number(active) : withSpring(Number(active), spring);
    progress.value = reduce ? Number(expanded && !active) : withSpring(Number(expanded && !active), spring);
    if (lastKind.current !== command.kind) {
      lastKind.current = command.kind;
      if (!reduce) { copyAlpha.value = .55; copyAlpha.value = withSpring(1, spring); }
    }
  }, [expanded, compact, compactHeight, command.kind, max, reduce, w, h, copyAlpha, progress, active, modeProgress, runHeight]);
  const surface = useAnimatedStyle(() => ({
    width: w.value,
    height: h.value + 115 * progress.value,
    borderRadius: (compactHeight / 2 - 12 * progress.value) * (1 - modeProgress.value) + 28 * modeProgress.value,
  }));
  const commandRow = useAnimatedStyle(() => ({ height: h.value * (1 - modeProgress.value) + compactHeight * modeProgress.value }));
  const homeFace = useAnimatedStyle(() => ({ opacity: interpolate(modeProgress.value, [0, .45, 1], [1, 0, 0]), transform: [{ translateY: -8 * modeProgress.value }] }));
  const runFace = useAnimatedStyle(() => ({ opacity: interpolate(modeProgress.value, [0, .35, 1], [0, 0, 1]), transform: [{ translateY: 10 * (1 - modeProgress.value) }] }));
  const commandCopy = useAnimatedStyle(() => ({ opacity: copyAlpha.value }));
  const content = useAnimatedStyle(() => ({
    top: h.value + 1,
    opacity: interpolate(progress.value, [0, .42, 1], [0, 0, 1]),
    transform: [{ translateY: (1 - progress.value) * 9 }],
  }));
  const arrow = useAnimatedStyle(() => ({ transform: [{ rotate: `${-90 + 180 * progress.value}deg` }] }));
  return <Animated.View testID="home-command-island" style={[s.island, surface]}>
    <Animated.View style={[StyleSheet.absoluteFill, homeFace]} pointerEvents={active ? "none" : "auto"} accessibilityElementsHidden={active} importantForAccessibility={active ? "no-hide-descendants" : "auto"}>
    <Animated.View style={[s.commandRow, commandRow]}>
      <Pressable testID="home-primary-action" accessibilityRole="button" accessibilityLabel={command.label} onPress={() => { haptic('select'); setExpanded(false); run.open(command.kind === 'defend' ? 'territorio' : 'livre'); }} style={({ pressed }) => [s.mainAction, { opacity: pressed ? .77 : 1 }]}>
        <View style={s.commandIcon}>{command.kind === 'defend' ? <Icon name="shield" size={25} color={C.ink} /> : <Mark size={29} color={C.ink} />}</View>
        <Animated.View style={[s.commandCopy, commandCopy]}>
          <Text style={s.commandTitle} numberOfLines={2}>{command.label}</Text>
          <Text style={s.commandSub} numberOfLines={2}>{command.description}</Text>
        </Animated.View>
      </Pressable>
      <Pressable testID="home-command-expand" accessibilityRole="button" accessibilityLabel={expanded ? 'Recolher resumo' : 'Expandir resumo'} accessibilityState={{ expanded }} onPress={() => { haptic('select'); setExpanded(!expanded); }} style={s.expand}>
        <Animated.View style={arrow}><Icon name="chevron" color={C.paper} size={19} /></Animated.View>
      </Pressable>
    </Animated.View>
    <Animated.View pointerEvents={expanded ? 'auto' : 'none'} accessibilityElementsHidden={!expanded} importantForAccessibility={expanded ? 'auto' : 'no-hide-descendants'} style={[s.details, { width: max - 28 }, content]}>
      <View style={s.progressRow}>
        <View style={{ flex: 1 }}>
          <Text style={s.detailLabel}>OBJETIVO SEMANAL</Text>
          <Text style={s.detailValue}>{brief ? `${brief.semana.feitos} de ${brief.semana.objectivo} dias` : 'Por sincronizar'}</Text>
        </View>
        <View style={{ flex: 1, borderLeftWidth: 1, borderColor: C.dkLine, paddingLeft: 14 }}>
          <Text style={s.detailLabel}>O TEU TERRITÓRIO</Text>
          <Text style={s.detailValue}>{brief ? `${dec(brief.territorio.km2, 2)} km²` : '—'}</Text>
        </View>
      </View>
      <View style={s.shortcuts}>
        <Shortcut icon="route" label="Percursos" route="/percursos" />
        <Shortcut icon="calendar" label="Agenda" route="/calendario" />
        <Shortcut icon="chart" label="Evolução" route="/evolucao" />
      </View>
    </Animated.View>
    </Animated.View>
    <Animated.View style={[StyleSheet.absoluteFill, runFace]} pointerEvents={active ? "auto" : "none"} accessibilityElementsHidden={!active} importantForAccessibility={active ? "auto" : "no-hide-descendants"}>
      {active && <RunPanel run={run} width={max} />}
    </Animated.View>
  </Animated.View>;
}

export function InicioScreen() {
  const { width, height } = useWindowDimensions();
  const [frameHeight, setFrameHeight] = useState(0);
  const userId = useSession(x => x.userId);
  const home = useApi<Home>('/eu/inicio');
  const acts = useApi<HomeActivity[]>('/actividades');
  const notices = useApi<Notice[]>('/avisos');
  const run = useHomeRun();
  const runningSurface = run.mode !== null;
  const reduce = useReducedMotion();
  const surfaceMode = useSharedValue(0);
  useEffect(() => { surfaceMode.value = reduce ? Number(runningSurface) : withSpring(Number(runningSurface), spring); }, [runningSurface, reduce, surfaceMode]);
  const utilityStyle = useAnimatedStyle(() => ({ opacity: 1 - surfaceMode.value, height: 54 * (1 - surfaceMode.value), transform: [{translateY: 8 * surfaceMode.value}] }));
  const loc = useHomeLocation(!runningSurface);
  const coords = `lat=${loc.center.latitude.toFixed(3)}&lng=${loc.center.longitude.toFixed(3)}`;
  const territory = useApi<TerritoryFC>(`/territorio?${coords}`);
  const place = useApi<Place>(`/lugar?${coords}`, { refocus: false });
  const [pending, setPending] = useState<number | null>(null);
  const [expanded, setExpanded] = useState(false);
  // Atualiza a ameaça e os polígonos apenas quando a tela está visível.
  useFocusEffect(useCallback(() => {
    if (runningSurface) return;
    let alive = true;
    void pendingCount().then(async n => {
      if (!alive) return;
      setPending(n);
      if (n && await flush().catch(() => 0)) {
        if (alive) { setPending(await pendingCount()); home.reload(); acts.reload(); }
      }
    }).catch(() => { if (alive) setPending(null); });
    return () => { alive = false; };
  }, [userId, home.reload, acts.reload, runningSurface]));
  useFocusEffect(useCallback(() => {
    if (runningSurface) return;
    const timer = setInterval(() => {
      if (AppState.currentState === 'active') { home.reload(); territory.reload(); }
    }, 25_000);
    return () => clearInterval(timer);
  }, [home.reload, territory.reload, runningSurface]));
  useFocusEffect(useCallback(() => {
    const timer = setInterval(() => {
      if (AppState.currentState === 'active') notices.reload();
    }, 15_000);
    return () => clearInterval(timer);
  }, [notices.reload]));
  useEffect(() => {
    if (!userId || notices.error) return;
    if (!notices.data) return;
    const seen = notified.get(userId) ?? new Set<string>();
    const newest = notices.data.find(n => !n.lido && !seen.has(n.id));
    for (const n of notices.data) seen.add(n.id);
    notified.set(userId, seen);
    if (newest && !runningSurface && newest.entrega === 'push') void localNotify(newest.titulo, newest.texto || 'Abre o MUNTU RUN').catch(() => {});
  }, [userId, notices.data, notices.error, runningSurface]);
  const onNoticeRead = (id?: string) => {
    notices.setData(prev => prev?.map(n => (!id || n.id === id) ? {...n,lido:true} : n) ?? null);
    notices.reload();
    home.reload();
  };
  const offline = home.error?.code === 'SEM_LIGACAO' || acts.error?.code === 'SEM_LIGACAO';
  const command = homeCommand(acts.error ? null : acts.data, notices.error ? null : notices.data, pending ?? -1, !offline);
  const locationText = loc.status === 'ready' ? (place.data?.zona ? `${place.data.cidade ?? 'Luanda'} · ${place.data.zona}` : 'Localização ativa') : loc.status === 'permission' ? 'Ativa a localização' : loc.status === 'unavailable' ? 'GPS indisponível · reencontrar' : 'A localizar-te…';
  const area = home.data ? `${dec(home.data.territorio.km2, 2)} km²` : '—';
  return <Screen dark={runningSurface} bare scroll={false} flush>
    <View style={s.frame} testID="home-map-frame" onLayout={e => setFrameHeight(e.nativeEvent.layout.height)}>
      <RealMap dark={runningSurface} bottomPadding={runningSurface ? Math.min(352, Math.max(296, Math.min(width,640) * .78 + 42)) * .85 : 0} height={frameHeight || height} style={StyleSheet.absoluteFill} center={LUANDA} zoom={14} me={runningSurface ? run.tr.pos ?? loc.here : loc.here} positionDot follow={runningSurface ? run.tr.pos ?? loc.camera : loc.camera} recenterKey={loc.recenterKey} territory={territory.data} start={runningSurface ? run.tr.startPoint : null} route={runningSurface ? run.tr.route : undefined} territoryLabels interactive onRegion={loc.region} />
      <View pointerEvents="box-none" style={s.overlayTop}>
        <NoticeIsland notices={notices.data} unreadCount={notices.data ? notices.data.filter(n=>!n.lido).length : home.data?.avisosPorLer ?? 0} loading={notices.loading} error={!!notices.error} width={Math.min(width,640)} frameHeight={frameHeight || height} running={runningSurface} onReload={notices.reload} onRead={onNoticeRead} />
        <View pointerEvents="none" style={[s.locationChip,runningSurface&&{backgroundColor:C.ink,borderColor:C.dkLine}]}>
          {runningSurface ? <View style={s.gps}><View style={[s.gpsDot,{backgroundColor:run.tr.acc !== null && run.tr.acc <=25 ? C.okDk : C.warnDk}]} /><Text style={[T.tab,{color:run.tr.acc !== null && run.tr.acc <=25 ? C.okDk : C.warnDk,letterSpacing:.4}]}>{run.tr.acc === null ? 'GPS A PROCURAR' : 'GPS ±'+Math.round(run.tr.acc)+' M'}</Text></View> : <><Icon name="pin" size={13} color={C.ink}/><Text style={s.location} numberOfLines={1}>{locationText}</Text></>}
        </View>
        {!runningSurface && (offline || home.error || territory.error) ? <Pressable accessibilityRole="button" onPress={() => { home.reload(); acts.reload(); notices.reload(); territory.reload(); }} style={s.info}>
          <Icon name="warn" size={16} color={C.ink} /><Text style={s.infoText}>{offline ? 'Sem rede · GPS disponível' : 'Dados indisponíveis · tentar de novo'}</Text>
        </Pressable> : null}
        {!runningSurface && !!pending && <Pressable accessibilityRole="button" onPress={() => openRoute('/sincronizar')} style={s.info}><Icon name="clock" size={16} /><Text style={s.infoText}>{pending} corrida{pending > 1 ? 's' : ''} por sincronizar</Text></Pressable>}
      </View>
      <View pointerEvents="box-none" style={s.overlayBottom}>
        <Animated.View pointerEvents={runningSurface ? "none" : "box-none"} accessibilityElementsHidden={runningSurface} importantForAccessibility={runningSurface ? "no-hide-descendants" : "auto"} style={[s.utilityRow, utilityStyle]}>
          <Pressable onPress={() => openRoute('/territorio/meu')} accessibilityRole="button" accessibilityLabel="O teu território" style={s.territoryChip}>
            <View style={s.territoryGlyph}><Icon name="territory" size={22} color={C.ink} /></View>
            <View><Text style={s.territoryLabel}>O teu território</Text><Text style={s.territoryValue}>{area}</Text></View>
          </Pressable>
          <RoundControl icon="target" label="Localizar-me" onPress={loc.locate} />
        </Animated.View>
        <CommandIsland command={command} expanded={expanded} setExpanded={setExpanded} width={Math.min(width, 640)} brief={home.data} run={run} />
      </View>
    </View>
  </Screen>;
}

const s = StyleSheet.create({
  frame: { flex: 1, backgroundColor: C.sand },
  overlayTop: { position: 'absolute', top: 12, left: 16, right: 16, gap: 8 },
  locationChip: { backgroundColor:C.paper, borderColor:C.line, borderWidth:1, borderRadius:16, alignSelf:'center', flexDirection:'row',alignItems:'center',gap:4,minHeight:27,paddingHorizontal:10,maxWidth:'100%' },
  gps: { flexDirection:'row', alignItems:'center', gap:5, paddingHorizontal:2, minHeight:25 },
  gpsDot: {width:7,height:7,borderRadius:4},
  location: { ...T.small, color: C.muted, fontSize: 11, flexShrink:1 },
  roundControl: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center', backgroundColor: C.paper, borderRadius: 24, borderWidth: 1, borderColor: C.line, elevation: 2 },
  badge: { position: 'absolute', top: 1, right: 0, backgroundColor: C.accent, borderRadius: 12, paddingHorizontal: 4, minWidth: 16, height: 17, justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderColor: C.paper },
  badgeText: { ...T.tab, fontSize: 9, letterSpacing: 0, color: C.ink },
  info: { backgroundColor: C.paper, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 9, flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start', maxWidth: '100%' },
  infoText: { ...T.small, color: C.ink, flexShrink: 1 },
  overlayBottom: { position: 'absolute', left: 16, right: 16, bottom: 23, alignItems: 'center', gap: 12 },
  utilityRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', alignSelf: 'stretch' },
  territoryChip: { backgroundColor: C.paper, borderRadius: 27, flexDirection: 'row', alignItems: 'center', padding: 6, paddingRight: 14, gap: 8, borderWidth: 1, borderColor: C.line, elevation: 2 },
  territoryGlyph: { height: 39, width: 39, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: C.sand },
  territoryLabel: { ...T.small, color: C.muted, fontSize: 11 },
  territoryValue: { ...T.bodyStrong, color: C.ink },
  island: { backgroundColor: C.ink, overflow: 'hidden', alignSelf: 'center', shadowColor: C.ink, shadowOpacity: .24, shadowRadius: 16, shadowOffset: { width: 0, height: 6 }, elevation: 8 },
  commandRow: { flexDirection: 'row', height: 76, alignItems: 'center', paddingLeft: 12, paddingRight: 7 },
  mainAction: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 68, minWidth: 0 },
  commandIcon: { backgroundColor: C.accent, width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  commandCopy: { flex: 1, minWidth: 0, gap: 2 },
  commandTitle: { ...T.bodyStrong, fontSize: 16, lineHeight: 19, color: C.paper },
  commandSub: { ...T.small, color: C.dkMuted, fontSize: 11, lineHeight: 13 },
  expand: { width: 42, height: 48, alignItems: 'center', justifyContent: 'center' },
  details: { position: 'absolute', top: 77, left: 14, gap: 12 },
  progressRow: { flexDirection: 'row', paddingTop: 9, borderTopWidth: 1, borderColor: C.dkLine, gap: 8 },
  detailLabel: { ...T.tab, color: C.dkMuted, letterSpacing: .5 },
  detailValue: { ...T.bodyStrong, color: C.paper, marginTop: 3 },
  shortcuts: { flexDirection: 'row', gap: 6 },
  shortcut: { flex: 1, backgroundColor: C.dk2, borderRadius: 14, minHeight: 46, justifyContent: 'center', alignItems: 'center', gap: 3 },
  shortcutText: { ...T.small, fontSize: 10, color: C.paper },
});
