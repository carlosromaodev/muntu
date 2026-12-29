import React, { useState, useSyncExternalStore } from 'react';
import { Image, Linking, Platform, Pressable, Text, View, StyleSheet, Share } from 'react-native';
import { router } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import Svg,{Path} from 'react-native-svg';
import { DEMO_WORLD } from '../lib/demo-config';
import { C, type } from '../theme';
import { Icon, Mark, type IconName } from '../brand';
import { useAction, useApi } from '../lib/query';
import { api, apiUrl } from '../lib/api';
import { dur, km, pace, when } from '../lib/fmt';
import { RunnerAvatar, RunnerSegment } from './athlete-ui';
import { Empty, Loading, Problem } from '../ui';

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
export const muntulink=(path:string)=>'muntu-treinos://'+path.replace(/^\//,'');
export async function shareMuntu(path:string,message:string){
 const value=message+'\n'+muntulink(path);
 if(Platform.OS==='web'){await Clipboard.setStringAsync(value);return 'Link copiado.';}
 await Share.share({message:value});return null;
}
function Action({icon,label,onPress,active,disabled,count}:{icon:IconName|'repost';label:string;onPress:()=>void;active?:boolean;disabled?:boolean;count?:number|string}){
 return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} disabled={disabled} style={({pressed})=>[s.action,active&&s.actionOn,(pressed||disabled)&&{opacity:.55}]}>{icon==='repost'?<RepostGlyph color={active?C.accent:C.muted}/>:<Icon name={icon} size={20} color={active?C.accent:C.muted}/>}<Text numberOfLines={1} adjustsFontSizeToFit style={[s.actionText,active&&{color:C.accent}]}>{count??label}</Text></Pressable>;
}
export function FeedCard({entry,post=false,detail=false,onClap}:{entry:FeedEntry;post?:boolean;detail?:boolean;onClap?:(c:Clap)=>void}){
 const id=post?entry.id:entry.actividadeId??entry.id;
 const running=post?entry.actividade:entry;
 const photo=post?entry.media?.[0]:undefined;
 const [clap,setClap]=useState<Clap|null>(null),[notice,setNotice]=useState<string|null>(null);
 const current=clap??entry.aplausos??{total:0,meu:false};
 const reposted=useDemoReposts().some(x=>x.id===entry.id);
 const clapAction=useAction(async()=>{
   if(!id)return;
   const result=await api<Clap>((post?'/publicacoes/':'/actividades/')+id+'/aplausos',{method:current.meu?'DELETE':'POST'});
   if(result&&typeof result.total==='number'){setClap(result);onClap?.(result);}
 });
 const path=post?'/publicacao?id='+id:'/actividade?id='+id;
 const comments=post?path:'/comentarios?id='+id;
 const share=useAction(async()=>setNotice(await shareMuntu(path,entry.nome+' no MUNTU RUN'+(running?.distanciaM?' · '+km(running.distanciaM,1)+' km':''))));
 const label=post?entry.tipo==='video'?'Vídeo':entry.tipo==='foto'?'Fotografia':'Corrida partilhada':'Corrida concluída';
 return <View style={s.card}>
  <View style={s.heading}>
   <Pressable accessibilityRole="button" accessibilityLabel={'Abrir perfil de '+entry.nome} onPress={()=>router.push(('/atleta?id='+entry.atletaId)as never)} style={s.author}><RunnerAvatar person={entry} size={44}/><View style={{flex:1,minWidth:0}}><Text style={s.name} numberOfLines={1}>{entry.nome}</Text><Text style={s.sub}>{label} · {entry.em||entry.inicio?when((entry.em||entry.inicio)!):''}</Text></View></Pressable>
   {entry.recorde||running?.recorde?<View style={s.record}><Icon name="trophy" size={13} color={C.ink}/><Text style={s.recordText}>Recorde</Text></View>:null}
  </View>
  {entry.legenda||entry.texto?<Text style={s.caption}>{entry.legenda||entry.texto}</Text>:null}
  {photo?.tipo==='foto'?<Image accessibilityLabel="Fotografia da publicação" source={{uri:mediaUrl(photo.url)}} style={s.photo} resizeMode="cover"/>:photo?.tipo==='video'?(Platform.OS==='web'?React.createElement('video',{src:mediaUrl(photo.url),controls:true,style:{width:'100%',height:220,backgroundColor:C.ink,borderRadius:18}}):<Pressable accessibilityLabel="Vídeo da publicação" onPress={()=>void Linking.openURL(mediaUrl(photo.url)).catch(()=>setNotice('Não foi possível abrir o vídeo.'))} style={s.video}><Icon name="video" color={C.paper} size={30}/><Text style={s.brand}>Vídeo {photo.duracaoS?dur(photo.duracaoS):''}</Text></Pressable>):null}
  {running?<Pressable accessibilityRole="button" accessibilityLabel="Ver corrida" onPress={()=>router.push(path as never)} style={({pressed})=>[s.run,pressed&&{opacity:.8}]}>
    <View style={s.runTop}><View style={s.brandRow}><Mark size={19} color={C.accent}/><Text style={s.brand}>MUNTU RUN</Text></View><Icon name="chevron" color={C.dkMuted} size={16}/></View>
    <View style={s.stats}><View style={s.metric}><Text style={s.value} numberOfLines={1} adjustsFontSizeToFit>{km(running.distanciaM??0,1)}</Text><Text style={s.metricLabel}>QUILÓMETROS</Text></View><View style={s.metric}><Text style={s.value} numberOfLines={1} adjustsFontSizeToFit>{dur(running.tempoS??running.tempoMovimentoS??0)}</Text><Text style={s.metricLabel}>TEMPO</Text></View><View style={s.metric}><Text style={s.value} numberOfLines={1} adjustsFontSizeToFit>{pace(running.ritmoSKm??null)}</Text><Text style={s.metricLabel}>RITMO / KM</Text></View></View>
  </Pressable>:null}
  <View style={s.actions}>
   <Action icon="clap" label={(current.meu?'Retirar aplauso':'Aplaudir')+' · '+current.total} count={current.total} active={current.meu} disabled={clapAction.busy} onPress={clapAction.run}/>
   {!detail?<Action icon="message" label={entry.comentarios==null?'Comentar':String(entry.comentarios)+' comentários'} count={entry.comentarios??'Comentar'} onPress={()=>router.push(comments as never)}/>:null}
   {post&&entry.visibilidade==='todos'&&!entry.eu?<Action icon="repost" label={reposted?'Desfazer republicação':'Republicar'} count={reposted?'1':'—'} active={reposted} onPress={()=>{if(DEMO_WORLD){toggleRepost(entry);setNotice(reposted?'Republicação de demonstração removida.':'Republicado no teu perfil de demonstração.');}else setNotice('A republicação ainda não está disponível no servidor.');}}/>:null}
   {entry.visibilidade==='todos'?<Action icon="share" label="Partilhar" count="Enviar" disabled={share.busy} onPress={share.run}/>:null}
  </View>
  {notice?<Text accessibilityLiveRegion="polite" style={s.sub}>{notice}</Text>:null}
  {clapAction.error||share.error?<Problem error={clapAction.error||share.error}/>:null}
 </View>;
}
export function CommunityFeed({compact=false}:{compact?:boolean}){
 const opts:Scope[]=['publico','amigos','grupos'];
 const [tab,setTab]=useState(0);const scope=opts[tab];
 const q=useApi<{ambito:Scope;lista:FeedEntry[];publicacoes?:FeedEntry[]}>( '/feed?ambito='+scope);
 const list=q.data?.ambito===scope?[...(q.data.lista??[]).map(entry=>({entry,post:false})),...(q.data.publicacoes??[]).map(entry=>({entry,post:true}))].sort((a,b)=>Date.parse(b.entry.em??b.entry.inicio??'')-Date.parse(a.entry.em??a.entry.inicio??'')):[];
 return <View style={{gap:14,paddingBottom:compact?8:20}}>
   <View style={s.feedHeading}><View style={{flex:1,minWidth:0}}><Text style={s.title}>Na comunidade</Text><Text style={s.sub}>Corridas e momentos partilhados.</Text></View><Pressable accessibilityRole="button" accessibilityLabel="Nova publicação" onPress={()=>router.push('/publicar')} style={s.compose}><Icon name="plus" size={22} color={C.paper}/></Pressable></View>
   <RunnerSegment items={['Público','Quem sigo','Grupos']} selected={tab} onChange={setTab}/>
   <Text style={s.sub}>{['Publicações que os atletas escolheram tornar públicas.','Corridas e publicações de quem segues.','Actividade dos grupos de que fazes parte.'][tab]}</Text>
   {q.error?<Problem error={q.error} onRetry={q.reload}/>:q.data?.ambito!==scope||q.loading&&!q.data?<Loading/>:!list.length?<Empty title="Ainda sem partilhas" sub="As novidades aparecem aqui quando forem partilhadas."/>:list.map(({entry,post})=><FeedCard key={(post?'post':'act')+(post?entry.id:entry.actividadeId??entry.id)} entry={entry} post={post}/>)}
 </View>;
}
const s=StyleSheet.create({
 feedHeading:{flexDirection:'row',alignItems:'center',gap:12},title:{...type(23,500),color:C.ink},compose:{width:46,height:46,borderRadius:23,alignItems:'center',justifyContent:'center',backgroundColor:C.ink},
 card:{padding:14,borderRadius:25,backgroundColor:C.paper,borderColor:C.line,borderWidth:1,gap:13},heading:{flexDirection:'row',alignItems:'center',gap:8},author:{flex:1,minWidth:0,flexDirection:'row',alignItems:'center',gap:10},name:{...type(15,600),color:C.ink},sub:{...type(12),color:C.muted,lineHeight:18},record:{backgroundColor:C.sand,padding:7,borderRadius:14,flexDirection:'row',gap:4,alignItems:'center'},recordText:{...type(10,600),color:C.ink},caption:{...type(15),lineHeight:22,color:C.ink},photo:{width:'100%',aspectRatio:1.35,borderRadius:18,backgroundColor:C.sand},video:{height:140,alignItems:'center',justifyContent:'center',gap:8,backgroundColor:C.ink,borderRadius:18},
 run:{backgroundColor:C.ink,borderRadius:20,padding:14,gap:16},runTop:{flexDirection:'row',justifyContent:'space-between',alignItems:'center'},brandRow:{flexDirection:'row',alignItems:'center',gap:6},brand:{...type(11,500,.1),color:C.paper},stats:{flexDirection:'row',gap:7},metric:{flex:1,minWidth:0},value:{...type(23,500),color:C.paper},metricLabel:{...type(8,500,.06),color:C.dkMuted},actions:{flexDirection:'row',gap:4,borderTopWidth:1,borderColor:C.line,paddingTop:4},action:{flex:1,minWidth:0,backgroundColor:'transparent',minHeight:44,borderRadius:17,flexDirection:'row',gap:4,paddingHorizontal:6,alignItems:'center',justifyContent:'center'},actionOn:{backgroundColor:C.sand},actionText:{...type(10,500),color:C.muted,flexShrink:1},
});
