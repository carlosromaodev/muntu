import {islandWidth,islandHeight} from '../lib/island-layout';
import React,{useCallback,useEffect,useMemo,useState} from 'react';
import {AppState,BackHandler,Pressable,ScrollView,StyleSheet,Text,View} from 'react-native';
import {router,useFocusEffect} from 'expo-router';
import Animated,{FadeInDown,useReducedMotion} from 'react-native-reanimated';
import {C,T,type} from '../theme';
import {Icon,Mark,type IconName} from '../brand';
import {haptic} from '../motion';
import type {RealMapProps,TerritoryFC} from '../realmap.types';
import {useMapLocation} from '../lib/map-location';
import {useApi} from '../lib/query';
import {LUANDA,type LL} from '../lib/geo';
import {dec,dur,when} from '../lib/fmt';
import {NoticeIsland,type IslandContext} from './home-notice-island';
import {InviteList,InviteDetail,useCompetitionInvites} from './compete-invites';
import {useHomeRunUI} from '../lib/home-run-ui';

type Game='despique'|'foge'|'revezamento'|'race'|'sombra'|'territorio'|'gvg'|'marcas'|'rankings';
type Where='presencial'|'distancia';
type CatalogGroup='jogos'|'equipas'|'provas';
const GROUPS:{id:CatalogGroup;label:string;games:Game[];hint:string}[]=[{id:'jogos',label:'Jogos',games:['despique','foge','sombra'],hint:'Disputa uma corrida ou desafia a tua marca.'},{id:'equipas',label:'Equipas',games:['revezamento','gvg','territorio'],hint:'Corre em equipa ou conquista a cidade.'},{id:'provas',label:'Provas',games:['race','marcas','rankings'],hint:'Compete por resultados, marcas e prémios.'}];
type Stage='compact'|'catalog'|'game'|'events'|'event'|'invites'|'invite';
type Mode={id:Game;title:string;icon:IconName;tag:string;accent:string;bg:string;line:string;caption:string;description:string};
const MODES:Mode[]=[
 {id:'despique',title:'Despique',icon:'flag',tag:'1v1',accent:'#ec9a55',bg:'#743808',line:'#a45a25',caption:'Duelo e corrida',description:'Desafia amigos ou outros corredores. Ganha quem cumprir a meta de distância ou tempo.'},
 {id:'foge',title:'Foge!',icon:'run',tag:'FG',accent:'#f4a879',bg:'#753d2c',line:'#a66c48',caption:'Perseguição',description:'Um corredor foge, os restantes perseguem. Escolhe a zona e combina as regras antes de partir.'},
 {id:'revezamento',title:'Revezamento',icon:'relay',tag:'RV',accent:'#8fc5dc',bg:'#254c62',line:'#43768e',caption:'Corrida em equipa',description:'Equipas completam etapas e passam a tocha ao próximo corredor. Organiza a ordem e a partida.'},
 {id:'race',title:'Race',icon:'clock',tag:'RC',accent:'#8fc5dc',bg:'#254c62',line:'#43768e',caption:'Dentro do prazo',description:'Inscreve-te numa prova e corre uma vez, onde e quando te convier, dentro da janela.'},
 {id:'sombra',title:'Sombra',icon:'ghost',tag:'SM',accent:'#c8a9df',bg:'#4c375e',line:'#76558c',caption:'Supera a tua marca',description:'Corre contra uma marca anterior, a tua melhor corrida ou a de um amigo.'},
 {id:'territorio',title:'Território',icon:'territory',tag:'TR',accent:'#edaa69',bg:'#743808',line:'#a45a25',caption:'Conquista zonas',description:'Fecha o percurso a menos de 50 m da partida. O perímetro mínimo é 800 m.'},
 {id:'gvg',title:'Grupo vs Grupo',icon:'community',tag:'GV',accent:'#9ce5b9',bg:'#24523b',line:'#3d7958',caption:'Duelo entre grupos',description:'Representa o teu grupo em desafios e ligas. Cada equipa define a sua participação.'},
 {id:'marcas',title:'Marcas',icon:'gift',tag:'MC',accent:'#f7dfa1',bg:'#605018',line:'#94803b',caption:'Desafios e prémios',description:'Descobre desafios de empresas e acompanha os prémios e as condições de cada um.'},
 {id:'rankings',title:'Rankings',icon:'trophy',tag:'RK',accent:'#f7dfa1',bg:'#605018',line:'#94803b',caption:'A tua classificação',description:'Compara tempo, evolução e consistência com os amigos, ou a classificação da equipa.'},
];
const modeFor=(id:Game)=>MODES.find(x=>x.id===id)!;
type PublicEvent={id:string;tipo:string;titulo:string;jogo:string;formato?:string|null;onde:string;local?:string|null;ponto?:LL|null;distanciaM?:number|null;comeca?:string|null;inscritos?:number;vagas?:number|null;entradaKz?:number;eu?:string|null;organizador?:{nome:string};next?:boolean;linha?:string;sub?:string;dono?:boolean};
type Hub={proximo?:PublicEvent|null;aoVivo:number;aoVivoId?:string|null;aoVivoTipo?:string|null;organizar:number;marcas:number};
type Race={id:string;nome:string;distanciaM:number;estado:string;inscrito?:boolean;inscritos:number;segundosParaFechar?:number};
type Room={id:string;titulo:string;estado:string;participantes:number;dados?:Record<string,unknown>};
const navigate=(route:string)=>{haptic('select');router.push(route as never);};
function gameOf(e:PublicEvent):Game|null{
 if(e.tipo==='corrida-grupo')return null;
 if(e.jogo==='foge')return'foge';if(e.jogo==='revezamento')return'revezamento';if(e.jogo==='sombra')return'sombra';
 if(['corrida','percurso'].includes(e.jogo))return'despique';return null;
}
function point(e:PublicEvent):LL|null{
 const p=e.onde!=='distancia'?e.ponto:null;
 return p&&Number.isFinite(p.latitude)&&Number.isFinite(p.longitude)&&Math.abs(p.latitude)<=90&&Math.abs(p.longitude)<=180?p:null;
}
const eventLink=(e:PublicEvent)=>e.next&&e.dono?'/desafio/convites?id='+e.id:e.next||e.eu&&['aceite','inscrito','pago','pronto'].includes(e.eu)?'/sala?id='+e.id:'/desafio/aberto?id='+e.id;
const dateText=(e:PublicEvent)=>e.comeca?when(e.comeca):'Horário a combinar';
const compactCount=(n:number)=>n===1?'1 desafio aberto':n+' desafios abertos';
function PressAction({label,icon,onPress,primary=false,disabled=false}:{label:string;icon?:IconName;onPress:()=>void;primary?:boolean;disabled?:boolean}){
 return <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={()=>{haptic('select');onPress();}} style={({pressed})=>[s.action,primary&&s.primary,disabled&&{opacity:.45},pressed&&{opacity:.75}]}>
  {icon&&<Icon name={icon} size={18} color={primary?C.ink:C.paper}/>}<Text numberOfLines={2} style={[s.actionText,{color:primary?C.ink:C.paper}]}>{label}</Text>
 </Pressable>;
}
function EventRow({event,onPress}:{event:PublicEvent;onPress:()=>void}){
 const mode=gameOf(event)?modeFor(gameOf(event)!):modeFor('despique');
 return <Pressable testID={'compete-event-'+event.id} accessibilityRole="button" accessibilityLabel={event.titulo} onPress={onPress} style={s.row}>
  <View style={[s.smallGlyph,{backgroundColor:mode.bg}]}><Icon name={mode.icon} color={mode.accent} size={20}/></View>
  <View style={s.fill}><Text style={s.name} numberOfLines={1}>{event.titulo}</Text><Text style={s.small} numberOfLines={2}>{[event.onde==='distancia'?'À distância':event.local??'Local a combinar',event.distanciaM?dec(event.distanciaM/1000,1)+' km':null,event.comeca?dateText(event):null].filter(Boolean).join(' · ')}</Text></View>
  <Icon name="chevron" size={18} color={C.dkMuted}/>
 </Pressable>;
}
function Metric({value,label}:{value:string;label:string}){return <View style={s.metric}><Text style={s.metricValue}>{value}</Text><Text style={s.lab}>{label}</Text></View>;}
function SectionHead({mode,title,subtitle,onBack,onClose}:{mode?:Mode|null;title:string;subtitle:string;onBack?:()=>void;onClose:()=>void}){
 return <View style={s.head}>
  {onBack?<Pressable accessibilityRole="button" accessibilityLabel="Voltar aos jogos" onPress={onBack} style={s.circle}><View style={{transform:[{rotate:'180deg'}]}}><Icon name="chevron" color={C.paper} size={20}/></View></Pressable>:<View style={[s.mark,{backgroundColor:mode?.bg??C.accent}]}>{mode?<Icon name={mode.icon} size={24} color={mode.accent}/>:<Mark size={26} color={C.ink}/>}</View>}
  <View style={s.fill}><Text style={s.lab} numberOfLines={1}>{subtitle}</Text><Text style={s.heading} numberOfLines={2}>{title}</Text></View>
  <Pressable accessibilityRole="button" accessibilityLabel="Recolher painel Competir" onPress={onClose} style={s.circle}><Icon name="down" size={19} color={C.paper}/></Pressable>
 </View>;
}
export function useCompeteScene(active:boolean,loc:ReturnType<typeof useMapLocation>,frameHeight:number,deviceWidth:number,height:number){
 const width=Math.min(deviceWidth,640);
 const [category,setCategory]=useState<CatalogGroup>('jogos'),[despiqueKind,setDespiqueKind]=useState<'corrida'|'percurso'>('corrida');
 const currentGroup=GROUPS.find(g=>g.id===category)!;
 const [stage,setStage]=useState<Stage>('catalog'),[modeId,setModeId]=useState<Game|null>(null),[where,setWhere]=useState<Where>('presencial'),[selected,setSelected]=useState<PublicEvent|null>(null),[cluster,setCluster]=useState<PublicEvent[]>([]),[listTitle,setListTitle]=useState('Desafios neste ponto'),[focus,setFocus]=useState<LL|null>(null),[fit,setFit]=useState<LL[]|undefined>(),[collapseSignal,setCollapseSignal]=useState(0);
 const coord=`lat=${loc.center.latitude.toFixed(3)}&lng=${loc.center.longitude.toFixed(3)}`;
 const [inviteId,setInviteId]=useState<string|null>(null);
 const invites=useCompetitionInvites(active);
 const showInvites=()=>{setStage('invites');setInviteId(null);hideTop();invites.reload();};
 const openInvite=(id:string)=>{setInviteId(id);setStage('invite');hideTop();};
 const hub=useApi<Hub>(active?'/competir':null);
 const open=useApi<PublicEvent[]>(active?`/desafios/abertos?km=10&${coord}`:null);
 const home=useApi<{territorio:{km2:number;celulas:number};avisosPorLer:number}>(active?'/eu/inicio':null,{refocus:false});
 const place=useApi<{cidade?:string;zona?:string}>(`/lugar?${coord}`,{refocus:false});
 const territory=useApi<TerritoryFC>(modeId==='territorio'?`/territorio?${coord}`:null);
 const races=useApi<Race[]>(modeId==='race'?'/corridas':null);
 const me=useApi<{marcas?:Record<string,number>}>(modeId==='sombra'?'/eu':null);
 const groups=useApi<Room[]>(modeId==='gvg'?'/salas?tipo=gvg':null);
 const brands=useApi<Room[]>(modeId==='marcas'?'/salas?tipo=desafio-marca':null);
 const ranks=useApi<{eu?:{posicao?:number};lista?:Array<{atletaId:string;nome:string;valor:number;pos:number}>}>(modeId==='rankings'?'/rankings?tipo=evolucao&metrica=5k':null);
 const all=useMemo(()=>(Array.isArray(open.data)?open.data:[]).filter(e=>gameOf(e)!==null),[open.data]);
 const mode=modeId?modeFor(modeId):null;
 const shown=useMemo(()=>all.filter(e=>!modeId||(gameOf(e)===modeId&&(modeId!=='despique'||e.onde===where))),[all,modeId,where]);
 const mapGroups=useMemo(()=>{
   if(modeId&&['race','territorio','gvg','marcas','rankings'].includes(modeId))return[];
   const items=stage==='event'&&selected?.next?[selected]:shown;
   const grouped=new Map<string,{id:string;pos:LL;events:PublicEvent[]}>();
   for(const e of items){const p=point(e);if(!p)continue;const id=p.latitude.toFixed(4)+':'+p.longitude.toFixed(4);const g=grouped.get(id);if(g)g.events.push(e);else grouped.set(id,{id,pos:p,events:[e]});}return [...grouped.values()];
 },[shown,selected,stage,modeId]);
 const pins:RealMapProps['places']=useMemo(()=>mapGroups.map(g=>{
   const e=g.events[0]!,m=modeFor(gameOf(e)??'despique');
   return{id:g.id,label:g.events.length>1?g.events.length+' desafios':e.titulo,tag:g.events.length>1?String(g.events.length):m.tag,color:m.bg,pos:g.pos,selected:g.events.some(e=>e.id===selected?.id)};
 }),[mapGroups,selected?.id]);
 useFocusEffect(useCallback(()=>{
   if(!active)return;
   const timer=setInterval(()=>{if(AppState.currentState==='active'){hub.reload();open.reload();invites.reload();}},15000);return()=>clearInterval(timer);
 },[active,hub.reload,open.reload,invites.reload]));
 const hideTop=()=>setCollapseSignal(x=>x+1);
 const catalog=()=>{setModeId(null);setSelected(null);setCluster([]);setFit(undefined);setStage('catalog');hideTop();};
 const collapse=()=>{setStage('compact');hideTop();};
 const game=(id:Game)=>{haptic('select');setModeId(id);setCategory(GROUPS.find(g=>g.games.includes(id))?.id??'jogos');setWhere('presencial');setDespiqueKind('corrida');setSelected(null);setStage('game');hideTop();
   const ps=all.filter(e=>gameOf(e)===id&&e.onde!=='distancia').map(point).filter((p):p is LL=>!!p).slice(0,5);
   setFit(ps.length>0&&loc.here?[loc.here,...ps]:ps.length>1?ps:undefined);
 };
 const selectEvent=(e:PublicEvent)=>{haptic('select');setSelected(e);setModeId(gameOf(e));setWhere(e.onde==='distancia'?'distancia':'presencial');setFit(undefined);setFocus(point(e));setStage('event');hideTop();};
 const mapClick=(id:string)=>{const g=mapGroups.find(x=>x.id===id);if(!g)return;if(g.events.length===1){selectEvent(g.events[0]!);return;}haptic('select');setCluster(g.events);setListTitle('Desafios neste ponto');setFocus(g.pos);setStage('events');hideTop();};
 useEffect(()=>{if(!active){setFocus(null);setFit(undefined);}},[active]);
 const chooseWhere=(w:Where)=>{setWhere(w);setFit(undefined);};
 const back=()=>{if(stage==='invite'){showInvites();}else if(stage==='invites'){catalog();}else if(stage==='event'){setSelected(null);if(modeId)setStage('game');else catalog();}else if(stage==='events'){setCluster([]);if(modeId)setStage('game');else catalog();}else if(stage==='game')catalog();else if(stage==='catalog')collapse();};
 useFocusEffect(useCallback(()=>{if(!active||stage==='compact')return;const sub=BackHandler.addEventListener('hardwareBackPress',()=>{back();return true;});return()=>sub.remove();},[active,stage,modeId]));
 const liveRoute=hub.data?.aoVivoId?((hub.data.aoVivoTipo==='gvg'?'/gvg/espectador':hub.data.aoVivoTipo==='despique-vivo'?'/despique-vivo/espectador':hub.data.aoVivoTipo==='corrida-grupo'?'/corrida-grupo':'/desafio/espectador')+'?id='+hub.data.aoVivoId):null;
 const context:IslandContext={
   eyebrow:mode?'MUNTU · COMPETIR':'MUNTU RUN',
   label:mode?mode.title:'Competir',
   detail:hub.data?.proximo?hub.data.proximo.linha??hub.data.proximo.titulo:hub.data?.aoVivo?hub.data.aoVivo+' desafios ao vivo':'Os teus desafios, convites e organização.',
   bg:mode?.bg,line:mode?.line,icon:mode?.icon??'compete',
   actions:[
    {label:'Convites'+(invites.received.length?' · '+invites.received.length:''),icon:'flag',onPress:showInvites},
    ...(hub.data?.proximo?[{label:'Próximo desafio',icon:'flag' as const,onPress:()=>selectEvent({...hub.data!.proximo!,next:true})}]:[]),
    {label:liveRoute?'Assistir ao vivo':'Sem desafios ao vivo',icon:'play',onPress:()=>liveRoute&&navigate(liveRoute),disabled:!liveRoute},
    {label:'A organizar'+(hub.data?.organizar?' · '+hub.data.organizar:''),icon:'calendar',onPress:()=>navigate('/organizar')},
   ]
 };
 const usable=frameHeight||height-60, maxH=islandHeight(usable,520,145,.76);
 const compactH=76, targetHeight=Math.min(maxH,stage==='compact'?compactH:stage==='catalog'?Math.min(500,155+currentGroup.games.length*82):stage==='invite'?480:stage==='invites'?Math.min(390,130+(invites.received.length+invites.sent.length)*78):stage==='event'?278:stage==='events'?Math.min(380,110+cluster.length*76):modeId==='despique'?372:344);
 const maxWidth=islandWidth(width,440,true),compactWidth=islandWidth(width,mode?190+mode.title.length*5:254);
 const reduced=useReducedMotion();
 const clickCompact=()=>{hideTop();setStage(modeId?'game':'catalog');};
 const goTerritory=()=>{useHomeRunUI.getState().requestPrepare('territorio');router.navigate('/inicio');};
 const physical=modeId==='despique'||modeId==='foge'||modeId==='revezamento';
 const gameCreate=()=>{if(modeId==='despique')navigate('/desafio?direct=1&jogo='+despiqueKind+'&onde='+where);else if(modeId==='foge')navigate('/desafio?direct=1&jogo=foge&onde=presencial');else if(modeId==='revezamento')navigate('/desafio?direct=1&jogo=revezamento&onde=presencial');};
 const territoryArea=home.data?.territorio?.km2;
 const rank=ranks.data?.eu?.posicao;
 const historyMode=modeId==='race'?races:modeId==='gvg'?groups:modeId==='marcas'?brands:null;
 const openRows=physical?shown.slice(0,4):modeId==='sombra'?shown.slice(0,2):[];
 const labelPlace=loc.status==='permission'?'Ativa a localização':loc.status==='unavailable'?'GPS indisponível':place.data?.zona?`${place.data.cidade??'Luanda'} · ${place.data.zona}`:place.data?.cidade??'Explora o mapa';
 const map:RealMapProps={height:frameHeight||height,center:LUANDA,zoom:14,style:StyleSheet.absoluteFill,me:loc.here,positionDot:true,follow:focus??loc.camera,recenterKey:loc.recenterKey,fit,bottomPadding:stage==='compact'?100:targetHeight+18,places:pins,territory:modeId==='territorio'?territory.data:null,territoryLabels:true,interactive:true,onRegion:p=>{setFit(undefined);loc.region(p);},onPlace:mapClick};
 const notice:Partial<React.ComponentProps<typeof NoticeIsland>>={reservedHeight:targetHeight,context,collapseSignal,onExpandedChange:v=>{if(v)setStage('compact');}};
 const top=<>
    <Pressable accessibilityRole="button" accessibilityLabel="Centrar mapa na minha localização" onPress={()=>{setFocus(null);setFit(undefined);void loc.locate();}} style={s.location}><Icon name="pin" size={14}/><Text style={s.locationText} numberOfLines={1}>{labelPlace}</Text></Pressable>
    {open.error?<Pressable accessibilityRole="button" style={s.location} onPress={open.reload}><Icon name="warn" size={15}/><Text style={s.locationText}>Sem ligação · atualizar desafios</Text></Pressable>:null}
 </>;
 const utility=stage==='compact'?<View pointerEvents="box-none" style={s.floating}><View style={s.legend}><View style={[s.legendDot,{backgroundColor:mode?.accent??C.accent}]}/><Text style={s.locationText}>{open.loading&&!open.data?'A procurar desafios…':pins?.length?pins.length+(pins.length===1?' ponto no mapa':' pontos no mapa'):'Sem pontos nesta zona'}</Text></View><Pressable accessibilityRole="button" accessibilityLabel="Localizar-me" onPress={()=>{setFocus(null);setFit(undefined);void loc.locate();}} style={s.locate}><Icon name="target" size={21}/></Pressable></View>:null;
 const content=<Animated.View key={stage+':'+(modeId??'')+':'+(selected?.id??'')} entering={reduced?undefined:FadeInDown.duration(210)} style={[StyleSheet.absoluteFill,stage==='compact'?undefined:s.inner]}>
        {stage==='compact'?<Pressable testID="compete-open-games" accessibilityRole="button" accessibilityLabel="Escolher jogo" onPress={clickCompact} style={s.compact}>
          <View style={[s.mark,{backgroundColor:mode?.bg??C.accent}]}>{mode?<Icon name={mode.icon} color={mode.accent} size={24}/>:<Mark color={C.ink} size={29}/>}</View>
          <View style={s.fill}><Text style={s.heading}>{mode?mode.title:'Escolher jogo'}</Text><Text style={s.small} numberOfLines={1}>{mode?mode.caption:open.data?compactCount(all.length):'Descobre como competir'}</Text></View><Icon name="up" color={C.paper} size={21}/>
        </Pressable>:stage==='catalog'?<>
          <SectionHead title="Escolhe o teu jogo" subtitle="MUNTU · COMPETIR" onClose={collapse}/>
          <Pressable testID="compete-invitations" accessibilityRole="button" onPress={showInvites} style={[s.row,{minHeight:44}]}><Icon name="flag" size={18} color={C.accent}/><Text style={[s.name,s.fill]}>Convites{invites.received.length?" · "+invites.received.length+" por responder":""}</Text><Icon name="chevron" color={C.dkMuted} size={16}/></Pressable>
          <View style={s.categoryBar}>{GROUPS.map(g=><Pressable key={g.id} testID={'compete-category-'+g.id} accessibilityRole="button" accessibilityState={{selected:g.id===category}} onPress={()=>{haptic('select');setCategory(g.id);}} style={[s.category,g.id===category&&s.categoryActive]}><Text style={[s.categoryText,{color:g.id===category?C.ink:C.dkMuted}]} numberOfLines={1}>{g.label}</Text></Pressable>)}</View>
          <ScrollView showsVerticalScrollIndicator={false} style={s.fill} contentContainerStyle={{gap:12,paddingBottom:5}} key={category}>
            {currentGroup.games.map((id,i)=>{const m=modeFor(id);return <Animated.View key={m.id} entering={reduced?undefined:FadeInDown.duration(220).delay(i*35)}><Pressable testID={'compete-mode-'+m.id} accessibilityRole="button" accessibilityLabel={m.title} onPress={()=>game(m.id)} style={({pressed})=>[s.catalogCard,pressed&&{borderColor:m.line,backgroundColor:m.bg}]}>
              <View style={[s.catalogGlyph,{backgroundColor:m.bg}]}><Icon name={m.icon} size={26} color={m.accent}/></View><View style={s.fill}><Text style={s.catalogTitle}>{m.title}</Text><Text style={s.catalogCaption} numberOfLines={2}>{m.caption}</Text></View><View style={s.catalogArrow}><Icon name="chevron" color={m.accent} size={18}/></View>
            </Pressable></Animated.View>})}
          </ScrollView>
        </>:stage==='invites'?<>
          <SectionHead title="Convites" subtitle="MUNTU · COMPETIR" onBack={back} onClose={collapse}/>
          <InviteList query={invites} onOpen={openInvite}/>
        </>:stage==='invite'&&inviteId?<>
          <SectionHead title="Convite" subtitle="MUNTU · COMPETIR" onBack={back} onClose={collapse}/>
          <InviteDetail key={inviteId} id={inviteId} onDone={showInvites}/>
        </>:stage==='events'?<>
          <SectionHead title={listTitle} subtitle="MUNTU · MAPA" onBack={back} onClose={collapse}/>
          <ScrollView style={s.fill} contentContainerStyle={{gap:7}}>{cluster.length?cluster.map(e=><EventRow key={e.id} event={e} onPress={()=>selectEvent(e)}/>):<Text style={s.small}>Ainda não há desafios abertos para esta modalidade.</Text>}</ScrollView>
        </>:stage==='event'&&selected?<>
          <SectionHead mode={mode} title={selected.titulo} subtitle={selected.next?'O TEU PRÓXIMO DESAFIO':(mode?.title??'DESAFIO')+' · '+(selected.onde==='distancia'?'À DISTÂNCIA':'PRESENCIAL')} onBack={back} onClose={collapse}/>
          <ScrollView style={s.fill} contentContainerStyle={{gap:8}}>
            <Text style={s.body}>{selected.sub??[selected.local??(selected.onde==='distancia'?'Cada um onde está':'Local a combinar'),dateText(selected),selected.organizador?.nome?('Organiza '+selected.organizador.nome):null].filter(Boolean).join(' · ')}</Text>
            <View style={s.metrics}>
              <Metric value={selected.distanciaM?dec(selected.distanciaM/1000,1)+' km':'—'} label="Distância"/>
              <Metric value={selected.inscritos!==undefined?String(selected.inscritos)+(selected.vagas?'/'+selected.vagas:''):'—'} label="Inscritos"/>
              <Metric value={selected.entradaKz!==undefined?(selected.entradaKz?selected.entradaKz.toLocaleString('pt-PT')+' Kz':'Grátis'):'—'} label="Entrada"/>
            </View>{selected.linha?<Text style={s.small}>{selected.linha}</Text>:null}
          </ScrollView>
          <PressAction label={selected.next||selected.eu?'Abrir desafio':'Ver desafio e regras'} icon="flag" primary onPress={()=>selected.next&&selected.dono?openInvite(selected.id):navigate(eventLink(selected))}/>
        </>:mode?<>
          <SectionHead mode={mode} title={mode.title} subtitle={mode.caption.toUpperCase()} onBack={back} onClose={collapse}/>
          <ScrollView style={s.fill} showsVerticalScrollIndicator={false} contentContainerStyle={{gap:12,paddingBottom:5}}>
            <View style={[s.description,{borderColor:mode.line,backgroundColor:mode.bg}]}><Icon name={mode.icon} size={24} color={mode.accent}/><Text style={[s.body,s.fill]}>{mode.description}</Text></View>
            {modeId==='despique'?<View style={s.segment}>{(['presencial','distancia'] as const).map(v=><Pressable key={v} testID={'compete-where-'+v} accessibilityRole="button" accessibilityState={{selected:where===v}} onPress={()=>chooseWhere(v)} style={[s.segmentButton,where===v&&s.segmentOn]}><Icon name={v==='presencial'?'pin':'globe'} color={where===v?C.ink:C.dkMuted} size={16}/><Text style={[s.name,{color:where===v?C.ink:C.dkMuted}]}>{v==='presencial'?'Presencial':'À distância'}</Text></Pressable>)}</View>:null}
            {modeId==='despique'?<View style={s.segment}>{(['corrida','percurso'] as const).map(v=><Pressable key={v} accessibilityRole="button" accessibilityState={{selected:despiqueKind===v}} onPress={()=>setDespiqueKind(v)} style={[s.segmentButton,despiqueKind===v&&s.segmentOn]}><Text style={[s.name,{color:despiqueKind===v?C.ink:C.dkMuted}]}>{v==='corrida'?'Corrida':'Percurso'}</Text></Pressable>)}</View>:null}
            {modeId==='foge'||modeId==='revezamento'?<Pressable accessibilityRole="button" onPress={()=>navigate(modeId==='foge'?'/foge':'/despique-vivo')} style={s.row}><Icon name="play" size={20} color={mode.accent}/><View style={s.fill}><Text style={s.name}>Partidas e organização ao vivo</Text><Text style={s.small}>Salas, equipas e resultados</Text></View><Icon name="chevron" color={C.dkMuted} size={17}/></Pressable>:null}
            {modeId==='sombra'?<Pressable accessibilityRole="button" onPress={()=>navigate('/sombra')} style={s.row}><Icon name="community" size={20} color={mode.accent}/><View style={s.fill}><Text style={s.name}>Sombra entre amigos</Text><Text style={s.small}>Convites e desafios de marca</Text></View><Icon name="chevron" color={C.dkMuted} size={17}/></Pressable>:null}
            {physical?<>
              <View style={s.rowHead}><Text style={s.lab}>{modeId==='despique'&&where==='distancia'?'DESAFIOS À DISTÂNCIA':'DESAFIOS NESTA ZONA'}</Text><Text style={s.small}>{open.data?compactCount(shown.length):open.error?'Indisponível':'A procurar…'}</Text></View>
              {openRows.map(e=><EventRow key={e.id} event={e} onPress={()=>selectEvent(e)}/>)}
              {!openRows.length?<Text style={s.small}>{open.error?'Não foi possível atualizar.':open.loading?'A carregar desafios…':'Ainda não há desafios deste tipo aqui. Cria um ou explora outras zonas.'}</Text>:null}
            </>:modeId==='territorio'?<View style={s.metrics}><Metric value={territoryArea===undefined?'—':dec(territoryArea,2)+' km²'} label="O teu território"/><Metric value={territory.data?String(territory.data.features.length):'—'} label="Zonas no mapa"/></View>:modeId==='sombra'?<View style={s.metrics}><Metric value={me.data?.marcas?.['5k']?dur(me.data.marcas['5k']):'—'} label="Melhor 5 km"/><Metric value={me.data?.marcas?.['10k']?dur(me.data.marcas['10k']):'—'} label="Melhor 10 km"/></View>:modeId==='rankings'?<View style={s.metrics}><Metric value={rank?rank+'.º':'—'} label="A tua evolução"/><Metric value={ranks.data?.lista?String(ranks.data.lista.length):'—'} label="Na classificação"/></View>:historyMode?<><Text style={s.lab}>{modeId==='race'?'PROVAS DISPONÍVEIS':modeId==='gvg'?'DESAFIOS DE GRUPOS':'DESAFIOS DE MARCAS'}</Text>
              {historyMode.error?<Text style={s.small}>Não foi possível carregar a lista.</Text>:Array.isArray(historyMode.data)&&historyMode.data.filter(x=>x.estado==='aberta'||x.estado==='a_decorrer').length?historyMode.data.filter(x=>x.estado==='aberta'||x.estado==='a_decorrer').slice(0,3).map(item=><Pressable key={item.id} accessibilityRole="button" onPress={()=>navigate((modeId==='race'?'/race':modeId==='gvg'?'/gvg':'/marca')+'?id='+item.id)} style={s.row}><Icon name={mode.icon} size={20} color={mode.accent}/><View style={s.fill}><Text style={s.name} numberOfLines={1}>{'nome' in item?item.nome:item.titulo}</Text><Text style={s.small}>{'distanciaM' in item?dec(item.distanciaM/1000,1)+' km':item.participantes+' participantes'}</Text></View><Icon name="chevron" size={17} color={C.dkMuted}/></Pressable>):<Text style={s.small}>{historyMode.loading?'A carregar…':'Sem provas abertas neste momento.'}</Text>}
            </>:null}
          </ScrollView>
          {physical?<View style={s.actions}><PressAction label="Ver abertos" icon="list" onPress={()=>{setCluster(shown);setListTitle(where==='distancia'?'Desafios à distância':'Desafios nesta zona');setStage('events');hideTop();}}/><PressAction label={modeId==='foge'?'Criar Foge!':modeId==='revezamento'?'Criar revezamento':'Criar despique'} primary icon="plus" onPress={gameCreate}/></View>:modeId==='race'?<View style={s.actions}><PressAction label="Ver provas" onPress={()=>navigate('/race')} /><PressAction label="Criar Race" icon="plus" primary onPress={()=>navigate('/race?criar=1')}/></View>:modeId==='sombra'?<PressAction label="Escolher sombra" icon="ghost" primary onPress={()=>navigate('/shadow')}/>:modeId==='territorio'?<View style={s.actions}><PressAction label="Regras" onPress={()=>navigate('/territorio/regras')}/><PressAction label="Conquistar" icon="territory" primary onPress={goTerritory}/></View>:modeId==='gvg'?<View style={s.actions}><PressAction label="Ver liga" onPress={()=>navigate('/gvg/liga')}/><PressAction label="Desafiar grupo" icon="community" primary onPress={()=>navigate('/gvg')}/></View>:modeId==='marcas'?<PressAction label="Ver desafios de marca" icon="gift" primary onPress={()=>navigate('/patrocinado')}/>:<PressAction label="Abrir rankings" primary icon="trophy" onPress={()=>navigate('/rankings')}/>}
        </>:null}
      </Animated.View>;
 return {map,notice,top,utility,content,width:stage==='compact'?compactWidth:maxWidth,height:targetHeight,radius:stage==='compact'?compactH/2:28,running:false,openInvite,showInvites,catalog};
}
const s=StyleSheet.create({
 frame:{flex:1,backgroundColor:C.sand},top:{position:'absolute',top:12,left:16,right:16,alignItems:'center',gap:8},location:{alignSelf:'center',flexDirection:'row',alignItems:'center',gap:5,borderRadius:16,minHeight:28,maxWidth:'100%',paddingHorizontal:10,backgroundColor:C.paper,borderWidth:1,borderColor:C.line},locationText:{...type(11,400),color:C.ink,flexShrink:1},bottom:{position:'absolute',bottom:23,left:16,right:16,alignItems:'center',gap:10},floating:{alignSelf:'stretch',flexDirection:'row',alignItems:'center',justifyContent:'space-between'},legend:{flexDirection:'row',gap:7,alignItems:'center',backgroundColor:C.paper,borderRadius:21,paddingHorizontal:12,minHeight:37,borderWidth:1,borderColor:C.line},legendDot:{width:8,height:8,borderRadius:4},locate:{width:46,height:46,borderRadius:23,backgroundColor:C.paper,borderWidth:1,borderColor:C.line,alignItems:'center',justifyContent:'center'},
 island:{backgroundColor:C.ink,overflow:'hidden',alignSelf:'center',shadowColor:C.ink,shadowOpacity:.24,shadowRadius:16,shadowOffset:{width:0,height:6},elevation:8},inner:{padding:14,gap:10},compact:{height:76,paddingHorizontal:12,flexDirection:'row',alignItems:'center',gap:11},head:{flexDirection:'row',alignItems:'center',gap:9},fill:{flex:1,minWidth:0},mark:{width:46,height:46,borderRadius:23,alignItems:'center',justifyContent:'center'},circle:{width:40,height:40,borderRadius:20,alignItems:'center',justifyContent:'center',backgroundColor:C.dk2},heading:{...type(16,500),color:C.paper},lab:{...T.tab,color:C.dkMuted,letterSpacing:.6},body:{...T.p,color:C.paper},small:{...type(11),color:C.dkMuted},name:{...type(13,500),color:C.paper},hint:{...type(10),color:C.dkMuted,textAlign:'center'},grid:{flexDirection:'row',flexWrap:'wrap',gap:6},tile:{width:'31.55%',flexGrow:1,minHeight:64,borderRadius:16,backgroundColor:C.dk2,borderWidth:1,borderColor:C.dkLine,alignItems:'center',justifyContent:'center',gap:4,paddingVertical:5,paddingHorizontal:3},tileGlyph:{width:30,height:30,borderRadius:15,alignItems:'center',justifyContent:'center'},tileTitle:{...type(11,500),color:C.paper,textAlign:'center'},
 categoryBar:{flexDirection:"row",backgroundColor:C.dk2,borderRadius:24,padding:4,gap:4},category:{flex:1,minHeight:36,justifyContent:"center",alignItems:"center",borderRadius:20,paddingHorizontal:3},categoryActive:{backgroundColor:C.paper},categoryText:{...type(11,500)},catalogCard:{flexDirection:"row",gap:13,padding:13,minHeight:78,alignItems:"center",backgroundColor:C.dk2,borderWidth:1,borderColor:C.dkLine,borderRadius:20},catalogGlyph:{height:44,width:44,borderRadius:22,alignItems:"center",justifyContent:"center"},catalogTitle:{...type(15,500),color:C.paper},catalogCaption:{...type(11),color:C.dkMuted,marginTop:3},catalogArrow:{width:34,height:34,borderRadius:17,backgroundColor:C.dk3,alignItems:"center",justifyContent:"center"},
 description:{padding:10,borderWidth:1,borderRadius:17,flexDirection:'row',alignItems:'center',gap:9},row:{flexDirection:'row',alignItems:'center',gap:9,minHeight:52,borderRadius:14,borderWidth:1,borderColor:C.dkLine,padding:8},smallGlyph:{width:33,height:33,borderRadius:16,alignItems:'center',justifyContent:'center'},rowHead:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:5},segment:{flexDirection:'row',backgroundColor:C.dk2,borderRadius:20,padding:3,gap:4},segmentButton:{flex:1,minHeight:38,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:5,borderRadius:19},segmentOn:{backgroundColor:C.paper},metrics:{flexDirection:'row',gap:6},metric:{flex:1,minWidth:0,backgroundColor:C.dk2,borderRadius:13,padding:9,gap:4},metricValue:{...type(18,300),color:C.paper,fontVariant:['tabular-nums']},actions:{flexDirection:'row',gap:7},action:{flex:1,minHeight:46,paddingHorizontal:8,borderRadius:24,alignItems:'center',justifyContent:'center',flexDirection:'row',gap:5,borderWidth:1,borderColor:C.dkLine},primary:{backgroundColor:C.accent,borderColor:C.accent},actionText:{...type(12,500),textAlign:'center'}
});

export function CompetirScreen(){return null;}
