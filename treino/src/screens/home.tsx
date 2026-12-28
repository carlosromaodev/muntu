import React, { useCallback, useEffect, useRef, useState, useMemo } from 'react';
import { AppState, BackHandler, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useFocusEffect, useLocalSearchParams, router } from 'expo-router';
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
import { PreparePanel,type PrepareMode } from './home-prepare';
import { useHomeGroup,type GroupPerson } from '../lib/home-group';
import type {GroupVisual} from './group-visual';
import { useHomeRunUI } from '../lib/home-run-ui';
import { useSugestoes, sugestaoLinhas, toCoords } from '../sugestoes';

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

/** Uma superfície que muda de forma, sem substituir o mapa. */
function CommandIsland({ command, width, run, prepare, prepareHeight, open, children }: {command:HomeCommand;width:number;run:HomeRun;prepare:boolean;prepareHeight:number;open:()=>void;children:React.ReactNode}){
  const reduce=useReducedMotion(), max=Math.max(200,Math.min(width-32,440));
  const compact=Math.min(max,command.kind==='run'?288:command.kind==='first'?318:350);
  const base=command.kind==='defend'?82:76,active=run.mode!==null;
  const runHeight=Math.min(352,Math.max(296,width*.78+42));
  const stage=active?2:prepare?1:0;
  const w=useSharedValue(compact),h=useSharedValue(base),r=useSharedValue(base/2),p=useSharedValue(0);
  useEffect(()=>{
    w.value=reduce?(stage?max:compact):withSpring(stage?max:compact,spring);
    h.value=reduce?(stage===2?runHeight:stage===1?prepareHeight:base):withSpring(stage===2?runHeight:stage===1?prepareHeight:base,spring);
    r.value=reduce?(stage?28:base/2):withSpring(stage?28:base/2,spring);
    p.value=reduce?stage:withSpring(stage,spring);
  },[stage,max,compact,runHeight,prepareHeight,base,reduce,w,h,r,p]);
  const surface=useAnimatedStyle(()=>({width:w.value,height:h.value,borderRadius:r.value}));
  const homeFace=useAnimatedStyle(()=>({opacity:interpolate(p.value,[0,.45,1,2],[1,0,0,0]),transform:[{translateY:-8*Math.min(1,p.value)}]}));
  const prepFace=useAnimatedStyle(()=>({opacity:interpolate(p.value,[0,.45,1,1.55,2],[0,0,1,0,0]),transform:[{translateY:8*Math.abs(p.value-1)}]}));
  const runFace=useAnimatedStyle(()=>({opacity:interpolate(p.value,[0,1,1.45,2],[0,0,0,1]),transform:[{translateY:8*(2-p.value)}]}));
  return <Animated.View testID="home-command-island" style={[s.island,surface]}>
   <Animated.View style={[StyleSheet.absoluteFill,homeFace]} pointerEvents={stage===0?'auto':'none'} accessibilityElementsHidden={stage!==0} importantForAccessibility={stage===0?'auto':'no-hide-descendants'}>
    <Pressable testID="home-primary-action" accessibilityRole="button" accessibilityLabel={command.label} onPress={()=>{haptic('select');open();}} style={[s.commandRow,{height:base}]}>
      <View style={s.commandIcon}>{command.kind==='defend'?<Icon name="shield" size={25} color={C.ink}/>:<Mark size={29} color={C.ink}/>}</View><View style={s.commandCopy}><Text style={s.commandTitle} numberOfLines={2}>{command.label}</Text><Text style={s.commandSub} numberOfLines={2}>{command.description}</Text></View><View style={s.expand}><Icon name="chevron" color={C.paper} size={20}/></View>
    </Pressable>
   </Animated.View>
   <Animated.View style={[StyleSheet.absoluteFill,prepFace]} pointerEvents={stage===1?'auto':'none'} accessibilityElementsHidden={stage!==1} importantForAccessibility={stage===1?'auto':'no-hide-descendants'}>{prepare&&!active?children:null}</Animated.View>
   <Animated.View style={[StyleSheet.absoluteFill,runFace]} pointerEvents={active?'auto':'none'} accessibilityElementsHidden={!active} importantForAccessibility={active?'auto':'no-hide-descendants'}>{active&&<RunPanel run={run} width={max}/>}</Animated.View>
  </Animated.View>;
}
export function InicioScreen() {
  const { width, height } = useWindowDimensions();
  const [frameHeight, setFrameHeight] = useState(0);
  const userId = useSession(x => x.userId);
  const hydrated=useSession(x=>x.hydrated);
  const token=useSession(x=>x.accessToken);
  const pendingCode=useHomeRunUI(x=>x.pendingCode);
  const home = useApi<Home>('/eu/inicio');
  const acts = useApi<HomeActivity[]>('/actividades');
  const notices = useApi<Notice[]>('/avisos');
  const [prepare,setPrepare]=useState(false);
  const [mode,setMode]=useState<PrepareMode>('solo');
  const [draftPeople,setDraftPeople]=useState<GroupPerson[]>([]);
  const [demo,setDemo]=useState<GroupVisual|null>(null);
  const [inviteCode,setInviteCode]=useState<string|null>(null);
  const demoTimer=useRef<ReturnType<typeof setTimeout>|null>(null);
  const endDemo=()=>{if(demoTimer.current)clearTimeout(demoTimer.current);demoTimer.current=null;setDemo(null);};
  const simulate=(people:GroupPerson[])=>{if(!__DEV__&&process.env.EXPO_PUBLIC_MUNTU_DESIGN_PREVIEW!=='1')return;endDemo();const example=people.length?people:[{id:'demo-am',nome:'André Manuel',cor:'#2f6f8f',foto:null}];setDemo({stage:'convidar',people:example,demo:true,label:'A contactar…'});demoTimer.current=setTimeout(()=>setDemo({stage:'aceite',people:example,demo:true,label:'Convite aceite'}),1250);};
  useEffect(()=>()=>{if(demoTimer.current)clearTimeout(demoTimer.current);},[]);
  const [groupRoutes,setGroupRoutes]=useState(false);
  const [target,setTarget]=useState(5);
  const [pick,setPick]=useState(-1);
  const [anchor,setAnchor]=useState<LL|null>(null);
  const [defend,setDefend]=useState(false);
  const [guide,setGuide]=useState<LL[]|null>(null);
  const group=useHomeGroup(prepare&&mode==='group');
  const run=useHomeRun(()=>{setGuide(null);group.leaveAfterRun();});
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
  const request=useHomeRunUI(x=>x.request);
  const seenRequest=useRef(0);
  const params=useLocalSearchParams<{grupo?:string;codigo?:string}>();
  const seenCode=useRef<string|null>(null);
  const seenInvite=useRef<string|null>(null);
  const startPrepare=(territorial=false)=>{endDemo();setInviteCode(null);setDraftPeople([]);setMode('solo');setGroupRoutes(false);setDefend(territorial);setPick(-1);setAnchor(loc.here);setPrepare(true);};
  const openGroup=(id:string)=>{if(runningSurface)return;endDemo();setInviteCode(null);setMode('group');setGroupRoutes(false);setDefend(false);setPick(-1);setAnchor(loc.here);setPrepare(true);group.open(id);};
  useFocusEffect(useCallback(()=>{if(request>seenRequest.current){seenRequest.current=request;if(!runningSurface&&!prepare)startPrepare();}},[request,runningSurface,prepare]));
  useEffect(()=>{const id=params.grupo;if(typeof id==='string'&&id!==seenInvite.current&&!runningSurface){seenInvite.current=id;openGroup(id);}},[params.grupo,runningSurface]);
  useFocusEffect(useCallback(()=>{
    const v=params.codigo??pendingCode;
    if(typeof v!=='string'||!/^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{10}$/i.test(v)||runningSurface||!hydrated)return;
    const code=v.toUpperCase();
    if(!token||!userId){if(seenCode.current!==code){seenCode.current=code;useHomeRunUI.getState().setPendingCode(code);router.push('/conta/numero?entrar=1');}return;}
    if(seenCode.current===code&&!pendingCode)return;
    seenCode.current=code;useHomeRunUI.getState().setPendingCode(null);
    endDemo();setInviteCode(code);setMode('group');setGroupRoutes(false);setDefend(false);setPrepare(true);setAnchor(loc.here);
  },[params.codigo,pendingCode,runningSurface,hydrated,token,userId]));
  useEffect(()=>{useHomeRunUI.getState().setPreparing(prepare);return()=>useHomeRunUI.getState().setPreparing(false);},[prepare]);
  useEffect(()=>{if(prepare&&!anchor&&loc.here)setAnchor(loc.here);},[prepare,anchor,loc.here]);
  const sug=useSugestoes(prepare?anchor:null,target);
  const options=useMemo(()=>sug.data?.sugestoes?.filter(x=>x.pontos.length>1).slice(0,3)??[],[sug.data]);
  const preview=useMemo(()=>sugestaoLinhas(options,pick),[options,pick]);
  const showPreview=prepare&&(mode==="solo"||groupRoutes);
  const peers=useMemo(()=>{
    const real=group.session?.membros.filter(p=>!p.eu&&p.ligado&&p.posicao).map(p=>({id:p.id,nome:p.nome,pos:p.posicao!,demo:false}))??[];
    if(demo?.stage==='aceite'){const base=loc.here??loc.center;return demo.people.slice(0,3).map((p,i)=>({id:'demo-'+p.id,nome:p.nome,pos:{latitude:base.latitude-.00042*(i+1),longitude:base.longitude+.0004*(i+1)},demo:true}));}
    return real;
  },[group.session,demo,loc.here,loc.center]);
  const visual:GroupVisual|null=useMemo(()=>{
    if(demo)return demo;
    const g=group.session;
    if(g&&g.estado==='aceite'){
      const others=g.membros.filter(p=>!p.eu),me=g.membros.find(p=>p.eu),live=others.filter(p=>p.ligado),accepted=others.filter(p=>p.estado==='aceite');
      if(me?.ligado&&live.length)return{stage:'ligado',people:[me,...live],label:(live.length+1)+' ligados no mapa'};
      if(accepted.length)return{stage:'aceite',people:accepted,label:accepted.length===1?'Convite aceite':'Convites aceites'};
      return{stage:'convidar',people:others,label:others.length?'A aguardar resposta':'Convite privado pronto'};
    }
    if(prepare&&mode==='group')return{stage:group.busy?'convidar':'preparar',people:draftPeople,label:group.busy?'A contactar…':draftPeople.length?draftPeople.length+(draftPeople.length===1?' selecionado':' selecionados'):'Preparar grupo'};
    return null;
  },[demo,group.session,group.busy,prepare,mode,draftPeople]);
  const prepareHeight=Math.min(mode==="solo"?365:demo?318:group.session?470:500,Math.max(250,(frameHeight||height)-165));
  const closePrep=async()=>{if(group.busy)return;if(group.id)group.leaveAfterRun();endDemo();setDraftPeople([]);setInviteCode(null);setPrepare(false);setGuide(null);setAnchor(null);};
  const beginPrepared=()=>{const route=options[pick];setGuide(route?toCoords(route):null);setPrepare(false);setAnchor(null);run.open(defend?'territorio':'livre');};
  useFocusEffect(useCallback(()=>{if(!prepare)return;const back=BackHandler.addEventListener('hardwareBackPress',()=>{void closePrep();return true;});return()=>back.remove();},[prepare,group.id,group.busy]));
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
      <RealMap dark={runningSurface} bottomPadding={runningSurface ? Math.min(352, Math.max(296, Math.min(width,640) * .78 + 42)) * .85 : prepare ? prepareHeight+23 : 0} height={frameHeight || height} style={StyleSheet.absoluteFill} center={LUANDA} zoom={14} me={runningSurface ? run.tr.pos ?? loc.here : loc.here} positionDot follow={runningSurface ? run.tr.pos ?? loc.camera : showPreview && options.length ? null : loc.camera} recenterKey={loc.recenterKey} territory={territory.data} start={runningSurface ? run.tr.startPoint : null} route={runningSurface ? run.tr.route : showPreview ? preview.route : prepare&&pick>=0&&options[pick]?toCoords(options[pick]!):undefined} routes={runningSurface&&guide?[{coords:guide,color:"#8a857a"}]:showPreview?preview.routes:undefined} fit={showPreview?(pick>=0&&options[pick]?toCoords(options[pick]!):preview.fit):undefined} peers={peers} territoryLabels interactive onRegion={loc.region} />
      <View pointerEvents="box-none" style={s.overlayTop}>
        <NoticeIsland notices={notices.data} unreadCount={notices.data ? notices.data.filter(n=>!n.lido).length : home.data?.avisosPorLer ?? 0} loading={notices.loading} error={!!notices.error} width={Math.min(width,640)} frameHeight={frameHeight || height} running={runningSurface} onReload={notices.reload} onRead={onNoticeRead} group={group.session} onOpenGroup={openGroup} reservedHeight={prepare?prepareHeight:undefined} onShareGroup={v=>void group.share(v)} groupError={group.error} groupBusy={group.busy} visual={visual} />
        <View pointerEvents="none" style={[s.locationChip,runningSurface&&{backgroundColor:C.ink,borderColor:C.dkLine}]}>
          {runningSurface ? <View style={s.gps}><View style={[s.gpsDot,{backgroundColor:run.tr.acc !== null && run.tr.acc <=25 ? C.okDk : C.warnDk}]} /><Text style={[T.tab,{color:run.tr.acc !== null && run.tr.acc <=25 ? C.okDk : C.warnDk,letterSpacing:.4}]}>{run.tr.acc === null ? 'GPS A PROCURAR' : 'GPS ±'+Math.round(run.tr.acc)+' M'}</Text></View> : <><Icon name="pin" size={13} color={C.ink}/><Text style={s.location} numberOfLines={1}>{locationText}</Text></>}
        </View>
        {!runningSurface && !prepare && (offline || home.error || territory.error) ? <Pressable accessibilityRole="button" onPress={() => { home.reload(); acts.reload(); notices.reload(); territory.reload(); }} style={s.info}>
          <Icon name="warn" size={16} color={C.ink} /><Text style={s.infoText}>{offline ? 'Sem rede · GPS disponível' : 'Dados indisponíveis · tentar de novo'}</Text>
        </Pressable> : null}
        {!runningSurface && !prepare && !!pending && <Pressable accessibilityRole="button" onPress={() => openRoute('/sincronizar')} style={s.info}><Icon name="clock" size={16} /><Text style={s.infoText}>{pending} corrida{pending > 1 ? 's' : ''} por sincronizar</Text></Pressable>}
      </View>
      <View pointerEvents="box-none" style={s.overlayBottom}>
        <Animated.View pointerEvents={runningSurface||prepare ? "none" : "box-none"} accessibilityElementsHidden={runningSurface||prepare} importantForAccessibility={runningSurface||prepare ? "no-hide-descendants" : "auto"} style={[s.utilityRow, utilityStyle,prepare&&{display:"none"}]}>
          <Pressable onPress={() => openRoute('/territorio/meu')} accessibilityRole="button" accessibilityLabel="O teu território" style={s.territoryChip}>
            <View style={s.territoryGlyph}><Icon name="territory" size={22} color={C.ink} /></View>
            <View><Text style={s.territoryLabel}>O teu território</Text><Text style={s.territoryValue}>{area}</Text></View>
          </Pressable>
          <RoundControl icon="target" label="Localizar-me" onPress={loc.locate} />
        </Animated.View>
        <CommandIsland command={command} width={Math.min(width,640)} run={run} prepare={prepare} prepareHeight={prepareHeight} open={()=>startPrepare(command.kind==="defend")}><PreparePanel mode={mode} setMode={m=>{if(m==='solo'){endDemo();setDraftPeople([]);setInviteCode(null);}setMode(m);setGroupRoutes(false);}} showRoutes={groupRoutes} setShowRoutes={setGroupRoutes} target={target} setTarget={n=>{setTarget(n);setPick(-1);}} options={options} pick={pick} setPick={setPick} loading={sug.loading} error={!!sug.error} group={group} groupId={group.id} onClose={()=>void closePrep()} onStart={beginPrepared} locate={loc.locate} hasLocation={!!anchor} initialCode={inviteCode} onDraftPeople={setDraftPeople} onSimulate={simulate} demo={demo} onEndDemo={endDemo}/></CommandIsland>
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
  commandRow: { flexDirection: 'row', height: 76, alignItems: 'center', paddingLeft: 12, paddingRight: 7,gap:10 },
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
