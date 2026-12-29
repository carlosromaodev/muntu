import {toggleCount} from '../lib/ux-rules';
import React, { useEffect,useState, useSyncExternalStore } from 'react';
import { Image, Platform, Pressable, ScrollView, Text, View, StyleSheet, Share, type ImageSourcePropType } from 'react-native';
import { router } from 'expo-router';
import Animated,{useSharedValue,useAnimatedStyle,useReducedMotion,withSequence,withSpring,withTiming} from 'react-native-reanimated';
import {haptic} from '../motion';
import * as Clipboard from 'expo-clipboard';
import {WebView as NativeWebView} from 'react-native-webview';
import Svg,{Path} from 'react-native-svg';
import { DEMO_WORLD } from '../lib/demo-config';
import { C, type } from '../theme';
import { Icon, Mark, type IconName } from '../brand';
import { useAction, useApi } from '../lib/query';
import { api, apiUrl } from '../lib/api';
import { dur, km, pace, when, dayMonth, hhmm,weekday } from '../lib/fmt';
import { RunnerAvatar, RunnerSegment } from './athlete-ui';
import { Empty, Loading, Problem } from '../ui';
import {ShareArtwork} from '../share-artwork';
import {BoundedMedia} from '../bounded-media';
import {DEMO_RUN_PRINTS} from '../lib/demo-run-prints';
import {toLL} from '../lib/geo';

type Scope='publico'|'amigos'|'grupos';
type Clap={total:number;meu:boolean};
export type FeedEntry={id?:string;actividadeId?:string;atletaId:string;nome:string;cor?:string;foto?:string|null;inicio?:string;em?:string;distanciaM?:number;tempoS?:number;ritmoSKm?:number;recorde?:boolean;visibilidade?:string;aplausos?:Clap;comentarios?:number;media?:{tipo:string;url:string;duracaoS?:number}[];actividade?:any;legenda?:string;texto?:string;tipo?:string;eu?:boolean;sobreposicao?:boolean};
let demoReposts:FeedEntry[]=[];
const repostListeners=new Set<()=>void>();
function subscribeReposts(cb:()=>void){repostListeners.add(cb);return()=>{repostListeners.delete(cb);};}
export const useDemoReposts=()=>useSyncExternalStore(subscribeReposts,()=>demoReposts,()=>demoReposts);
function toggleRepost(entry:FeedEntry){if(!DEMO_WORLD||entry.visibilidade!=='todos'||!entry.id)return;demoReposts=demoReposts.some(x=>x.id===entry.id)?demoReposts.filter(x=>x.id!==entry.id):[{...entry},...demoReposts];repostListeners.forEach(cb=>cb());}
export function RepostGlyph({color=C.muted,size=19}:{color?:string;size?:number}){return <Svg width={size} height={size} viewBox="0 0 24 24"><Path d="M4 8h13l-3-4m3 4-3 4M20 16H7l3-4m-3 4 3 4M4 8v5m16 3v-5" stroke={color} strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" fill="none"/></Svg>;}
const mediaUrl=(u:string)=>u.startsWith('/v1/')?apiUrl().replace(/\/v1$/,'')+u:u;
const demoPhotos:Record<string,ImageSourcePropType>={
 'demo:photo:selfie':require('../../assets/run-selfie.jpg'),
 'demo:photo:grupo':require('../../assets/run-grupo.jpg'),
 'demo:photo:marginal':require('../../assets/run-marginal.jpg'),
 'demo:photo:despique':require('../../assets/run-despique.jpg'),
};
const demoVideo=require('../../assets/demo-feed-motion.mp4');
export const feedImageSource=(url:string):ImageSourcePropType=>demoPhotos[url]??DEMO_RUN_PRINTS[url.replace(/^demo:runprint:/,'')]??{uri:mediaUrl(url)};
const resolveVideo=(url:string)=>{
 if(url==='demo:video:grupo')return typeof demoVideo==='string'?demoVideo:typeof demoVideo?.uri==='string'?demoVideo.uri:Image.resolveAssetSource?.(demoVideo)?.uri??'';
 const u=mediaUrl(url);return /^(https?:\/\/|data:video\/(mp4|quicktime|webm);base64,)/.test(u)?u:'';
};
const WebVideo=NativeWebView as unknown as React.ComponentType<Record<string,unknown>>;
const escaped=(s:string)=>s.replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
function InlineVideo({media}:{media:{url:string;duracaoS?:number}}){
 const [play,setPlay]=useState(false),[failed,setFailed]=useState(false);
 const demo=media.url.startsWith('demo:video:'),uri=resolveVideo(media.url);
 if(failed||!uri)return <View style={s.video}><Icon name="video" color={C.dkMuted} size={26}/><Text style={s.brand}>Vídeo indisponível neste dispositivo</Text></View>;
 if(!play)return <Pressable accessibilityRole="button" accessibilityLabel="Reproduzir vídeo" onPress={()=>setPlay(true)} style={s.video}>
   {demo?<Image source={demoPhotos['demo:photo:grupo']} resizeMode="cover" style={StyleSheet.absoluteFill}/>:null}
   <View style={s.play}><Icon name="play" color={C.ink} size={26}/></View><View style={s.videoTag}><Icon name="video" color={C.paper} size={15}/><Text style={s.brand}>{demo?'CLIP ILUSTRATIVO':'VÍDEO'}{media.duracaoS?' · '+dur(media.duracaoS):''}</Text></View>
 </Pressable>;
 if(Platform.OS==='web')return React.createElement('video',{src:uri,controls:true,autoPlay:true,onError:()=>setFailed(true),style:{width:'100%',height:220,backgroundColor:C.ink,borderRadius:18}});
 const html='<!DOCTYPE html><html><meta name="viewport" content="width=device-width, initial-scale=1"><body style="margin:0;background:#1d1c1a;display:flex;align-items:center;justify-content:center;height:100vh"><video controls autoplay playsinline style="width:100%;height:100%;object-fit:contain" src="'+escaped(uri)+'" onerror="window.ReactNativeWebView&&window.ReactNativeWebView.postMessage(&quot;error&quot;)"></video></body></html>';
 return <View style={{height:220,borderRadius:18,overflow:'hidden',backgroundColor:C.ink}}><WebVideo source={{html,baseUrl:uri.startsWith('http')||demo&&uri.startsWith('file:')?uri:undefined}} originWhitelist={['*']} javaScriptEnabled allowsInlineMediaPlayback allowFileAccess={demo&&uri.startsWith('file:')} allowFileAccessFromFileURLs={demo&&uri.startsWith('file:')} allowingReadAccessToURL={demo&&uri.startsWith('file:')?uri:undefined} mediaPlaybackRequiresUserAction={false} scrollEnabled={false} onMessage={()=>setFailed(true)} onError={()=>setFailed(true)} onShouldStartLoadWithRequest={(r:any)=>r.url==='about:blank'||r.url===uri||r.url.startsWith('data:text/html')}/></View>;
}
export const muntulink=(path:string)=>'muntu-treinos://'+path.replace(/^\//,'');
export async function shareMuntu(path:string,message:string){
 const value=message+'\n'+muntulink(path);
 if(Platform.OS==='web'){await Clipboard.setStringAsync(value);return 'Link copiado.';}
 await Share.share({message:value});return null;
}
function Action({icon,label,onPress,active,disabled,count}:{icon:IconName|'repost';label:string;onPress:()=>void;active?:boolean;disabled?:boolean;count?:number|string}){
 const scale=useSharedValue(1),reduce=useReducedMotion();
 const motion=useAnimatedStyle(()=>({transform:[{scale:scale.value}]}));
 return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={()=>{if(!reduce)scale.value=withSequence(withTiming(.83,{duration:65}),withSpring(1.16,{stiffness:330,damping:16,mass:.55}),withSpring(1,{stiffness:280,damping:23}));haptic('tap');onPress()}} disabled={disabled} accessibilityState={{selected:!!active,disabled:!!disabled}} style={({pressed})=>[s.action,(pressed||disabled)&&{opacity:.72}]}><Animated.View style={motion}>{icon==='repost'?<RepostGlyph color={active?C.accent:C.muted}/>:<Icon name={icon} size={20} color={active?C.accent:C.muted}/>}</Animated.View>{count!=null?<Text numberOfLines={1} style={[s.actionText,active&&{color:C.earth}]}>{count}</Text>:null}</Pressable>;
}
/** Respect the uploaded image's actual aspect ratio. A Story/post is never
 * cropped into the former landscape placeholder; the same bytes stay visible. */
function FeedPhoto({url}:{url:string}){
 const source=feedImageSource(url),[ratio,setRatio]=useState(1.35);
 useEffect(()=>{let live=true;setRatio(1.35);const src=typeof source==='number'?Image.resolveAssetSource?.(source):source as any;
  if(src?.width&&src?.height)setRatio(src.width/src.height);
  else if(src?.uri)Image.getSize(src.uri,(w,h)=>{if(live&&w>0&&h>0)setRatio(w/h)},()=>{});
  return()=>{live=false};
 },[url]);
 return <BoundedMedia label="Fotografia da publicação" background={C.sand} source={source} ratio={ratio} onLoad={e=>{const d=e.nativeEvent?.source;if(d?.width&&d?.height)setRatio(d.width/d.height)}}/>;
}
/** The same raster renderer is used for historical activities that do not
 * contain an uploaded share image. Never invent a new stat panel in the feed. */
export function RunPrint({run}:{run:any}){
 const image=DEMO_WORLD?DEMO_RUN_PRINTS[run.id??run.actividadeId]:undefined;
 const seconds=run.tempoMovimentoS??run.tempoS??0;
 const route=Array.isArray(run.percurso)?run.percurso.map((p:any)=>Array.isArray(p)?toLL(p):p).filter((p:any)=>p&&Number.isFinite(p.latitude)&&Number.isFinite(p.longitude)):[];
 if(image)return <BoundedMedia label="Imagem de partilha da corrida · demonstração" ratio={.8} source={image}/>;
 return <ShareArtwork input={{title:'Corrida concluída',kicker:run.local?.nome??run.cidade??'Corrida',sub:run.inicio?when(run.inicio):'',start:run.inicio?hhmm(run.inicio):undefined,end:run.fim?hhmm(run.fim):undefined,stats:[{label:'Quilómetros',value:km(run.distanciaM??0,2)},{label:'Tempo',value:dur(seconds)},{label:'Ritmo / km',value:pace(run.ritmoSKm??null)}],route,demo:DEMO_WORLD}} onReady={()=>{}}/>;
}
export function FeedCard({entry,post=false,detail=false,onClap,flat=false}:{entry:FeedEntry;post?:boolean;detail?:boolean;onClap?:(c:Clap)=>void;flat?:boolean}){
 const id=post?entry.id:entry.actividadeId??entry.id;
 const running=post?entry.actividade:entry;
 const media=post?entry.media??[]:[];
 const [clap,setClap]=useState<Clap|null>(null),[notice,setNotice]=useState<string|null>(null);
 const current=clap??entry.aplausos??{total:0,meu:false};
 const reposted=useDemoReposts().some(x=>x.id===entry.id);
 const clapAction=useAction(async()=>{
   if(!id)return;
   const previous=current,next=toggleCount(previous);setClap(next);
   try{const result=await api<Clap>((post?'/publicacoes/':'/actividades/')+id+'/aplausos',{method:previous.meu?'DELETE':'POST'});if(!result||typeof result.total!=='number'||typeof result.meu!=='boolean')throw new Error('O servidor não confirmou o aplauso.');setClap(result);onClap?.(result);}catch(e){setClap(previous);throw e;}
 });
 const path=post?'/publicacao?id='+id:'/actividade?id='+id;
 const comments=post?path:'/comentarios?id='+id;
 const share=useAction(async()=>setNotice(await shareMuntu(path,entry.nome+' no MUNTU RUN'+(running?.distanciaM?' · '+km(running.distanciaM,1)+' km':''))));
 const label=post?entry.tipo==='video'?'Vídeo':entry.tipo==='foto'?'Fotografia':entry.tipo==='texto'?'Publicação':'Corrida partilhada':'Corrida concluída';
 return <View style={[s.card,flat&&{paddingHorizontal:0}]}>
  <View style={s.heading}>
   <Pressable accessibilityRole="button" accessibilityLabel={'Abrir perfil de '+entry.nome} onPress={()=>router.push(('/atleta?id='+entry.atletaId)as never)} style={({pressed})=>[s.author,pressed&&{opacity:.73}]}><View style={{padding:2,borderRadius:26,borderWidth:1,borderColor:C.line}}><RunnerAvatar person={entry} size={42}/></View><View style={{flex:1,minWidth:0}}><Text style={s.name} numberOfLines={1}>{entry.nome}</Text><Text style={s.sub}>{label} · {entry.em||entry.inicio?when((entry.em||entry.inicio)!):''}</Text></View></Pressable>
   {entry.recorde||running?.recorde?<View style={s.record}><Icon name="trophy" size={13} color={C.ink}/><Text style={s.recordText}>Recorde</Text></View>:null}
  </View>
  {entry.legenda||entry.texto?<Text style={s.caption}>{entry.legenda||entry.texto}</Text>:null}
  {media.slice(0,3).map((m,i)=>m.tipo==='foto'?<FeedPhoto key={i} url={m.url}/>:m.tipo==='video'?<InlineVideo key={i} media={m}/>:null)}
  {running&&(!post||entry.sobreposicao!==false||entry.tipo==='corrida')&&!media.some(m=>m.tipo==='foto')?<Pressable accessibilityRole="button" accessibilityLabel="Ver corrida" onPress={()=>router.push((running.id?'/actividade?id='+running.id:path) as never)}><RunPrint run={running}/></Pressable>:null}
  <View style={s.actions}>
   <Action icon="clap" label={(current.meu?'Retirar aplauso':'Aplaudir')+' · '+current.total} count={current.total} active={current.meu} disabled={clapAction.busy} onPress={clapAction.run}/>
   {!detail?<Action icon="message" label={entry.comentarios==null?'Comentar':String(entry.comentarios)+' comentários'} count={entry.comentarios??undefined} onPress={()=>router.push(comments as never)}/>:null}
   {post&&entry.visibilidade==='todos'&&!entry.eu?<Action icon="repost" label={reposted?'Desfazer republicação':'Republicar'} count={reposted?'1':undefined} active={reposted} onPress={()=>{if(DEMO_WORLD){toggleRepost(entry);setNotice(reposted?'Republicação de demonstração removida.':'Republicado no teu perfil de demonstração.');}else setNotice('A republicação ainda não está disponível no servidor.');}}/>:null}
   {entry.visibilidade==='todos'?<Action icon="share" label="Partilhar" disabled={share.busy} onPress={share.run}/>:null}
  </View>
  {notice?<Text accessibilityLiveRegion="polite" style={s.sub}>{notice}</Text>:null}
  {clapAction.error||share.error?<Problem error={clapAction.error||share.error}/>:null}
 </View>;
}
type EventItem={id:string;titulo:string;local?:string|null;comeca?:string|null;distanciaM?:number|null;inscritos?:number;organizador?:{nome:string};jogo?:string;nome?:string;fecha?:string;estado?:string};
type Filter='tudo'|'foto'|'video'|'texto'|'corridas'|'agenda';
const filters:{id:Filter;label:string;icon:IconName}[]=[{id:'tudo',label:'Tudo',icon:'globe'},{id:'foto',label:'Fotos',icon:'image'},{id:'video',label:'Vídeos',icon:'video'},{id:'texto',label:'Texto',icon:'message'},{id:'corridas',label:'Corridas',icon:'run'},{id:'agenda',label:'Agenda',icon:'calendar'}];
function EventCard({event,race=false}:{event:EventItem;race?:boolean}){
 const date=event.comeca??event.fecha;
 return <Pressable accessibilityRole="button" accessibilityLabel={event.titulo??event.nome??'Evento'} onPress={()=>router.push((race?'/race?id=':'/desafio/aberto?id=')+event.id as never)} style={s.eventCard}>
 <View style={{...s.eventDate,backgroundColor:race?C.dk2:C.sand}}><Icon name={race?'flag':'calendar'} color={race?C.accent:C.ink} size={20}/><Text style={{...type(11,600),color:race?C.paper:C.ink}}>{date?dayMonth(date):'A marcar'}</Text></View>
 <View style={{flex:1,minWidth:0,gap:3}}><Text style={s.eventType}>{race?'PROVA COM INSCRIÇÕES':'CORRIDA / EVENTO ABERTO'}</Text><Text style={s.name}>{event.titulo??event.nome}</Text><Text style={s.sub}>{[event.local,date?hhmm(date):null,event.distanciaM?km(event.distanciaM,1)+' km':null,event.inscritos!=null?event.inscritos+' inscritos':null].filter(Boolean).join(' · ')}</Text></View>
 <Icon name="chevron" color={C.muted} size={17}/></Pressable>;
}
export function CommunityFeed({compact=false,hideCompose=false}:{compact?:boolean;hideCompose?:boolean}){
 const opts:Scope[]=['publico','amigos','grupos'];
 const [tab,setTab]=useState(0),[filter,setFilter]=useState<Filter>('tudo'),[pageSize,setPageSize]=useState(8);const scope=opts[tab];
 const q=useApi<{ambito:Scope;lista:FeedEntry[];publicacoes?:FeedEntry[]}>( '/feed?ambito='+scope);
 // The calendar reads public competition/proof records; never invents an event
 // in normal mode and never mixes private friend/group invitations.
 const events=useApi<EventItem[]>(scope==='publico'?'/desafios/abertos?km=100':null);
 const races=useApi<EventItem[]>(scope==='publico'?'/corridas':null);
 const publishedIds=new Set((q.data?.publicacoes??[]).filter(p=>p.actividade).map(p=>p.actividade.id??p.actividade.actividadeId).filter(Boolean));
 const list=q.data?.ambito===scope?[...(q.data.lista??[]).filter(a=>!publishedIds.has(a.actividadeId??a.id)).map(entry=>({entry,post:false})),...(q.data.publicacoes??[]).map(entry=>({entry,post:true}))].sort((a,b)=>Date.parse(b.entry.em??b.entry.inicio??'')-Date.parse(a.entry.em??a.entry.inicio??'')):[];
 const visible=list.filter(({entry,post})=>filter==='tudo'||filter==='corridas'&&(!post||entry.tipo==='corrida'||!!entry.actividade)||post&&entry.tipo===filter);
 const calendar=scope==='publico'?[...(events.data??[]).filter(e=>e.comeca).map(e=>({event:e,race:false})),...(races.data??[]).filter(e=>e.estado==='aberta').map(e=>({event:e,race:true}))].sort((a,b)=>Date.parse(a.event.comeca??a.event.fecha??'')-Date.parse(b.event.comeca??b.event.fecha??'')):[];
 const displayCalendar=scope==='publico'&&filter==='agenda';
 const setScope=(i:number)=>{setPageSize(8);setTab(i);if(i!==0&&filter==='agenda')setFilter('tudo');};
 return <View style={{gap:14,paddingBottom:compact?8:20}}>
   <View style={s.feedHeading}><View style={{flex:1,minWidth:0}}><Text style={s.title}>O mundo corre contigo.</Text><Text style={s.sub} numberOfLines={1}>Histórias de quem corre.</Text></View>{!hideCompose?<Pressable accessibilityRole="button" accessibilityLabel="Nova publicação" onPress={()=>router.push('/publicar')} style={s.compose}><Icon name="plus" size={22} color={C.paper}/></Pressable>:null}</View>
   <RunnerSegment items={['Público','Quem sigo','Grupos']} selected={tab} onChange={setScope}/>
   <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap:7,paddingVertical:2}} keyboardShouldPersistTaps="handled">{filters.filter(f=>f.id!=='agenda'||scope==='publico').map(f=><Pressable key={f.id} accessibilityRole="button" accessibilityState={{selected:filter===f.id}} onPress={()=>{setPageSize(8);setFilter(f.id);}} style={[s.filter,filter===f.id&&s.filterActive]}><Icon name={f.icon} size={16} color={filter===f.id?C.paper:C.muted}/><Text style={{...type(12,500),color:filter===f.id?C.paper:C.ink}}>{f.label}</Text></Pressable>)}</ScrollView>
   {scope==='publico'&&filter==='tudo'?<Pressable accessibilityRole="button" accessibilityLabel="Ver agenda de corridas" onPress={()=>setFilter('agenda')} style={{flexDirection:'row',alignItems:'center',gap:9,paddingVertical:9,paddingHorizontal:11,borderRadius:16,backgroundColor:C.sand}}><Icon name="calendar" size={18} color={C.earth}/><View style={{flex:1,minWidth:0}}><Text style={{...type(12,600),color:C.ink}}>Próximas corridas</Text><Text numberOfLines={1} style={{...type(10),color:C.muted}}>{calendar.length?calendar.length+' eventos abertos':'Ver calendário da comunidade'}</Text></View><Text style={{...type(11,500),color:C.earth}}>Agenda</Text><Icon name="chevron" size={15} color={C.earth}/></Pressable>:null}
   {displayCalendar?<View style={s.calendar}><View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8}}><View style={{flex:1}}><Text style={s.eyebrow}>CALENDÁRIO</Text><Text style={s.sectionTitle}>Próximas corridas</Text></View>{filter!=='agenda'?<Pressable accessibilityRole="button" onPress={()=>setFilter('agenda')} style={s.all}><Text style={{...type(12,500),color:C.ink}}>Ver agenda</Text><Icon name="chevron" color={C.ink} size={15}/></Pressable>:null}</View>{events.loading&&races.loading?<Loading/>:calendar.length?calendar.slice(0,filter==='agenda'?30:2).map(({event,race})=><EventCard key={(race?'r':'e')+event.id} event={event} race={race}/>):events.error||races.error?<Text style={s.sub}>Não foi possível carregar a agenda agora.</Text>:<Text style={s.sub}>Ainda não há eventos abertos.</Text>}</View>:null}
   {filter!=='agenda'?<>{filter==='tudo'?<View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between',paddingTop:3}}><Text style={s.sectionTitle}>Últimas partilhas</Text><Text style={s.eyebrow}>MAIS RECENTES</Text></View>:null}
   {q.error?<Problem error={q.error} onRetry={q.reload}/>:q.data?.ambito!==scope||q.loading&&!q.data?<Loading/>:!visible.length?<Empty title="Ainda sem partilhas" sub="As novidades aparecem aqui quando forem partilhadas."/>:visible.slice(0,pageSize).map(({entry,post})=><FeedCard key={(post?'post':'act')+(post?entry.id:entry.actividadeId??entry.id)} entry={entry} post={post}/>)}{visible.length>pageSize?<Pressable accessibilityRole="button" onPress={()=>setPageSize(n=>n+8)} style={{minHeight:48,borderRadius:24,alignItems:'center',justifyContent:'center',backgroundColor:C.sand}}><Text style={s.name}>Ver mais publicações</Text></Pressable>:null}</>:null}
 </View>;
}
const s=StyleSheet.create({
 eyebrow:{...type(10,600,.08,true),color:C.muted},sectionTitle:{...type(18,600),color:C.ink},filter:{flexDirection:'row',alignItems:'center',gap:5,paddingHorizontal:12,minHeight:41,borderRadius:22,backgroundColor:C.paper,borderColor:C.line,borderWidth:1},filterActive:{backgroundColor:C.ink,borderColor:C.ink},
 calendar:{backgroundColor:C.sand,borderRadius:24,padding:13,gap:10},eventCard:{backgroundColor:C.paper,borderRadius:18,padding:10,gap:10,alignItems:'center',flexDirection:'row'},eventDate:{width:58,minHeight:62,borderRadius:15,alignItems:'center',justifyContent:'center',gap:6},eventType:{...type(9,600,.05,true),color:C.earth},all:{flexDirection:'row',alignItems:'center',gap:4,padding:8},play:{width:58,height:58,borderRadius:29,backgroundColor:C.paper,alignItems:'center',justifyContent:'center'},videoTag:{position:'absolute',bottom:9,left:9,borderRadius:12,backgroundColor:C.ink,paddingHorizontal:9,paddingVertical:6,flexDirection:'row',alignItems:'center',gap:5},

 feedHeading:{flexDirection:'row',alignItems:'center',gap:12},title:{...type(20,600),color:C.ink},compose:{width:46,height:46,borderRadius:23,alignItems:'center',justifyContent:'center',backgroundColor:C.ink},
 card:{width:'100%',minWidth:0,alignSelf:'stretch',paddingHorizontal:0,paddingTop:8,paddingBottom:12,borderBottomWidth:StyleSheet.hairlineWidth,borderBottomColor:C.line,gap:10},heading:{flexDirection:'row',alignItems:'center',gap:8},author:{flex:1,minWidth:0,flexDirection:'row',alignItems:'center',gap:10},name:{...type(15,600),color:C.ink,letterSpacing:-.25},sub:{...type(11),color:C.muted,lineHeight:18},record:{backgroundColor:C.sand,padding:7,borderRadius:14,flexDirection:'row',gap:4,alignItems:'center'},recordText:{...type(10,600),color:C.ink},caption:{...type(15),lineHeight:22,color:C.ink},photo:{width:'100%',aspectRatio:1.35,borderRadius:18,backgroundColor:C.sand},video:{height:220,overflow:'hidden',alignItems:'center',justifyContent:'center',gap:8,backgroundColor:C.ink,borderRadius:18},
 run:{backgroundColor:C.ink,borderRadius:20,padding:14,gap:16},runTop:{flexDirection:'row',justifyContent:'space-between',alignItems:'center'},brandRow:{flexDirection:'row',alignItems:'center',gap:6},brand:{...type(11,500,.1),color:C.paper},stats:{flexDirection:'row',gap:7},metric:{flex:1,minWidth:0},value:{...type(23,500),color:C.paper},metricLabel:{...type(8,500,.06),color:C.dkMuted},actions:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8,paddingHorizontal:2},action:{minWidth:44,minHeight:44,flexDirection:'row',gap:6,paddingHorizontal:7,alignItems:'center',justifyContent:'center'},actionText:{...type(12,500),color:C.muted,flexShrink:1},
});
