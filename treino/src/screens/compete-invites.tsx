import React,{useState} from 'react';
import {Image,Pressable,ScrollView,StyleSheet,Text,View} from 'react-native';
import {router} from 'expo-router';
import Animated,{FadeInDown,useReducedMotion} from 'react-native-reanimated';
import * as Clipboard from 'expo-clipboard';
import {C,T,type} from '../theme';
import {Icon,type IconName} from '../brand';
import {api} from '../lib/api';
import {useApi} from '../lib/query';
import {RoomSummary,useRoom,joinRoom,leaveRoom} from '../lib/rooms';
import {initials} from './group-visual';
import {PayFlow} from '../pay';
import {QR,shareText} from '../kit';
import {when} from '../lib/fmt';
const eligible=['desafio','foge','despique-vivo','gvg','sombra-dupla'];
export function useCompetitionInvites(active:boolean){
 const q=useApi<RoomSummary[]>(active?'/salas':null);
 const rooms=(Array.isArray(q.data)?q.data:[]).filter(r=>eligible.includes(r.tipo)&&r.estado==='aberta');
 return {...q,received:rooms.filter(r=>!r.dono&&['convidado','aceite','inscrito'].includes(r.euEstado??'')),sent:rooms.filter(r=>r.dono)};
}
function Avatar({nome,cor,foto}:{nome:string;cor?:string;foto?:string|null}){
 const [failed,setFailed]=useState(false);
 return <View style={[s.avatar,{backgroundColor:cor||'#6d675f'}]}><Text style={s.initials}>{initials(nome)}</Text>{foto&&!failed?<Image source={{uri:foto}} onError={()=>setFailed(true)} style={StyleSheet.absoluteFill}/>:null}</View>;
}
function Action({label,icon,onPress,primary,disabled}:{label:string;icon?:IconName;onPress:()=>void;primary?:boolean;disabled?:boolean}){
 return <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress} style={[s.action,primary&&s.primary,disabled&&{opacity:.45}]}>{icon?<Icon name={icon} size={16} color={primary?C.ink:C.paper}/>:null}<Text style={[s.actionText,{color:primary?C.ink:C.paper}]}>{label}</Text></Pressable>;
}
export function InviteList({query,onOpen}:{query:ReturnType<typeof useCompetitionInvites>;onOpen:(id:string)=>void}){
 const [tab,setTab]=useState<'received'|'sent'>('received'),reduce=useReducedMotion(),rows=query[tab];
 return <><View style={s.switch}>{(['received','sent'] as const).map(k=><Pressable key={k} accessibilityRole="button" accessibilityState={{selected:tab===k}} onPress={()=>setTab(k)} style={[s.switchItem,tab===k&&s.switchOn]}><Text style={[s.actionText,{color:tab===k?C.ink:C.dkMuted}]}>{k==='received'?'Recebidos':'Enviados'} · {query[k].length}</Text></Pressable>)}</View>
 <ScrollView style={{flex:1}} contentContainerStyle={{gap:9,paddingBottom:4}} showsVerticalScrollIndicator={false}>
 {query.error?<Action label="Tentar novamente" onPress={query.reload}/>:null}
 {rows.map((r,i)=><Animated.View key={r.id} entering={reduce?undefined:FadeInDown.duration(190).delay(Math.min(i,4)*35)}><Pressable accessibilityRole="button" onPress={()=>onOpen(r.id)} style={s.card}><View style={s.row}><View style={[s.avatar,{backgroundColor:r.dono?'#24523b':'#743808'}]}><Icon name={r.dono?'community':'flag'} color={C.paper} size={20}/></View><View style={s.flex}><Text style={s.tag}>{r.dono?'ORGANIZAS':'CONVITE RECEBIDO'}</Text><Text style={s.title}>{r.titulo}</Text><Text style={s.sub}>{r.comeca?when(r.comeca):'Horário a combinar'} · {r.participantes} participantes</Text></View><Icon name="chevron" color={C.dkMuted} size={18}/></View></Pressable></Animated.View>)}
 {!rows.length&&!query.error?<View style={s.empty}><Icon name="flag" color={C.dkMuted} size={30}/><Text style={s.title}>{query.loading?'A procurar…':tab==='received'?'Sem convites por responder':'Sem desafios enviados'}</Text><Text style={s.sub}>Os teus convites e as respostas aparecem aqui.</Text></View>:null}
 </ScrollView></>;
}
export function InviteDetail({id,onDone}:{id:string;onDone:()=>void}){
 const q=useRoom(id,6000),r=q.data,[busy,setBusy]=useState(false),[error,setError]=useState(''),[pay,setPay]=useState(false),[link,setLink]=useState(''),[showQR,setShowQR]=useState(false);
 const perform=async(fn:()=>Promise<void>)=>{if(busy)return;setBusy(true);setError('');try{await fn();}catch(e){setError(e instanceof Error?e.message:'Não foi possível concluir.');}finally{setBusy(false);}};
 if(!r)return <View style={s.empty}><Text style={s.title}>{q.error?'Convite indisponível':'A abrir convite…'}</Text>{q.error?<Action label="Tentar de novo" onPress={q.reload}/>:null}</View>;
 const owner=r.membros.find(m=>m.papel==='organizador'),fee=Number(r.dados.entradaKz??0),paid=r.eu&&['pago','pronto'].includes(r.eu.estado),accepted=r.eu&&['aceite','inscrito'].includes(r.eu.estado),manage=r.gerir&&r.donoId===r.membros.find(m=>m.eu)?.atletaId;
 const standard=r.tipo==='desafio',enter=()=>router.push((standard?'/desafio/sala':r.tipo==='foge'?'/foge':r.tipo==='gvg'?'/gvg':r.tipo==='sombra-dupla'?'/sombra/desafio':'/despique-vivo')+'?id='+id as never);
 const accept=()=>{if(paid||accepted&&!fee){enter();return;} if(!standard){enter();return;}if(fee>0){setPay(true);return;}void perform(async()=>{await joinRoom(id);q.reload();onDone();enter();});};
 const state=(v:string)=>({convidado:'À espera',aceite:'Aceitou',inscrito:'Inscrito',pago:'Pago',pronto:'Pronto',recusado:'Recusou',pedido:'Pedido'} as Record<string,string>)[v]??v;
 return <>
  <ScrollView style={{flex:1}} contentContainerStyle={{gap:10,paddingBottom:6}} showsVerticalScrollIndicator={false}>
   <View style={s.card}><View style={s.row}><Avatar nome={owner?.nome??'MUNTU'} cor={owner?.cor} foto={owner?.foto}/><View style={s.flex}><Text style={s.tag}>{manage?'O TEU DESAFIO':'CONVITE DE '+(owner?.nome??'MUNTU').toUpperCase()}</Text><Text style={s.title}>{r.titulo}</Text><Text style={s.sub}>{r.dados.onde==='distancia'?'À distância':'Presencial'} · {r.comeca?when(r.comeca):'Horário a combinar'}</Text></View></View><View style={s.row}>{[['Distância',r.dados.distanciaM?Number(r.dados.distanciaM)/1000+' km':'—'],['Entrada',fee?fee.toLocaleString('pt-PT')+' Kz':'Grátis'],['Pessoas',String(r.membros.length)]].map(([l,v])=><View key={l} style={s.metric}><Text style={s.title}>{v}</Text><Text style={s.sub}>{l}</Text></View>)}</View>{r.dados.local?.nome?<Text style={s.sub}>Local · {r.dados.local.nome}</Text>:null}</View>
   <Text style={s.tag}>PARTICIPANTES</Text>
   {r.membros.map(m=><View key={m.atletaId} style={s.member}><Avatar nome={m.nome} cor={m.cor} foto={m.foto}/><View style={s.flex}><Text style={s.title}>{m.nome}{m.eu?' · tu':''}</Text><Text style={[s.sub,['aceite','pago','pronto','inscrito'].includes(m.estado)&&{color:'#a3e0be'}]}>{m.papel==='organizador'?'Organiza':state(m.estado)}</Text></View>{manage&&!m.eu&&m.estado==='convidado'&&standard?<Action label="Lembrar" disabled={busy} onPress={()=>void perform(async()=>{await api('/salas/'+id+'/lembrar',{method:'POST',body:{atletas:[m.atletaId]}});q.reload();})}/>:null}</View>)}
   {manage&&standard?<Action label={link?'Partilhar link':'Gerar link privado'} icon="link" disabled={busy} onPress={()=>void perform(async()=>{let value=link;if(!value){const result=await api<{link:string}>('/salas/'+id+'/link',{method:'POST'});value=result.link;setLink(value);}await shareText(r.titulo+' · '+value);})}/>:null}
   {link?<><View style={s.row}><Action label="Copiar link" icon="link" onPress={()=>void Clipboard.setStringAsync(link)}/><Action label={showQR?"Ocultar QR":"Mostrar QR"} onPress={()=>setShowQR(v=>!v)}/></View>{showQR?<View style={{alignItems:"center",backgroundColor:C.paper,borderRadius:16,padding:12}}><QR text={link} size={146}/></View>:null}</>:null}
   {error?<Text accessibilityRole="alert" style={{color:C.badDk,...T.small}}>{error}</Text>:null}
  </ScrollView>
  {manage?standard?<View style={s.row}><Action label="Cancelar desafio" onPress={()=>router.push(('/organizar/cancelar?id='+id) as never)}/><Action label="Abrir sala" primary onPress={enter}/></View>:<Action label="Gerir partida" primary onPress={enter}/>:<>{r.eu?.estado==='convidado'&&standard?<View style={s.row}><Action label="Recusar" disabled={busy} onPress={()=>void perform(async()=>{await leaveRoom(id,true);onDone();})}/><Action label="Contrapropor" disabled={busy} onPress={()=>router.push(('/desafio/contraproposta?id='+id) as never)}/></View>:null}<Action label={paid||accepted&&!fee?'Abrir sala':!standard?'Ver regras e responder':fee?'Aceitar e pagar':'Aceitar convite'} primary disabled={busy||r.estado!=='aberta'||!r.eu} onPress={accept}/></>}
  <PayFlow open={pay} target={{para:'sala',alvo:id}} titulo={r.titulo} onClose={()=>setPay(false)} onPaid={()=>{setPay(false);q.reload();onDone();enter();}}/>
 </>;
}
const s=StyleSheet.create({flex:{flex:1,minWidth:0},row:{flexDirection:'row',alignItems:'center',gap:9},card:{padding:12,borderRadius:18,backgroundColor:C.dk2,borderWidth:1,borderColor:C.dkLine,gap:10},avatar:{width:42,height:42,borderRadius:21,overflow:'hidden',alignItems:'center',justifyContent:'center'},initials:{...type(13,600),color:C.paper},tag:{...type(10,600,.3,true),color:C.dkMuted},title:{...type(14,500),color:C.paper},sub:{...type(11),color:C.dkMuted},member:{flexDirection:'row',alignItems:'center',gap:10,padding:8,borderRadius:14,backgroundColor:C.dk2},metric:{flex:1,minWidth:0,gap:3,padding:8,borderRadius:12,backgroundColor:C.dk3},switch:{flexDirection:'row',padding:3,gap:4,borderRadius:24,backgroundColor:C.dk2},switchItem:{flex:1,minHeight:39,justifyContent:'center',alignItems:'center',borderRadius:21},switchOn:{backgroundColor:C.paper},action:{flexGrow:1,flexShrink:1,minHeight:44,maxHeight:48,paddingHorizontal:10,borderRadius:24,borderWidth:1,borderColor:C.dkLine,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:6},primary:{backgroundColor:C.accent,borderColor:C.accent},actionText:{...type(12,500),textAlign:'center'},empty:{alignItems:'center',justifyContent:'center',gap:10,padding:18}});
