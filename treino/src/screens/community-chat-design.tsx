import React,{useState,useRef} from 'react';
import {Pressable,StyleSheet,Text,TextInput,View} from 'react-native';
import {router} from 'expo-router';
import Svg,{Path} from 'react-native-svg';
import {Icon,Mark,type IconName} from '../brand';
import {C,type} from '../theme';
import {Face} from '../ui';
import type {Msg} from '../kit';

const t=(size:number,weight:400|500|600=400,color:string=C.ink)=>({...type(size,weight),color});
export function ConversationTexture(){
 return <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={StyleSheet.absoluteFill}>
  <Svg width="100%" height="100%" viewBox="0 0 320 660" preserveAspectRatio="xMidYMid slice">
    <Path d="M-70 98 C40 0 107 20 170 90 S287 183 390 103 M-70 118 C40 20 103 40 166 110 S284 203 390 123 M-70 138 C40 40 100 60 162 130 S281 223 390 143 M-70 158 C40 60 97 80 158 150 S278 243 390 163" stroke={C.lineStrong} strokeOpacity=".23" strokeWidth="1" fill="none"/>
    <Path d="M-30 425 C24 348 114 344 168 396 S262 510 375 435 M-30 445 C24 368 111 364 165 416 S259 530 375 455 M-30 465 C24 388 109 384 163 436 S257 550 375 475 M-30 485 C24 408 106 404 160 456 S254 570 375 495" stroke={C.lineStrong} strokeOpacity=".22" strokeWidth="1" fill="none"/>
  </Svg>
 </View>
}
export function MessageDate({value}:{value:string}){
 const today=new Date().toLocaleDateString('pt-PT'),d=new Date();d.setDate(d.getDate()-1);
 const day=value===today?'Hoje':value===d.toLocaleDateString('pt-PT')?'Ontem':value;
 return <View style={a.dateRow}><View style={a.rule}/><Text style={t(10,500,C.muted)}>{day}</Text><View style={a.rule}/></View>;
}
export function TextMessage({m,first,last,group}:{m:Msg;first:boolean;last:boolean;group:boolean}){
 const tm=m.em?new Date(m.em).toLocaleTimeString('pt-PT',{hour:'2-digit',minute:'2-digit'}):'';
 const extra=m as Msg&{foto?:string|null;autorId?:string};
 return <View style={[a.messageRow,m.eu?a.outgoing:a.incoming,first&&{marginTop:8},!last&&{marginBottom:0}]}>
  {!m.eu&&group?<View style={a.avatarSlot}>{first?<Pressable accessibilityRole="button" accessibilityLabel={'Perfil de '+m.nome} disabled={!extra.autorId} onPress={()=>router.push(('/atleta?id='+extra.autorId) as never)}><Face size={30} name={m.nome} color={m.cor} uri={extra.foto}/></Pressable>:null}</View>:null}
  <View style={[a.bubble,m.eu?a.own:a.other,!first&&(m.eu?{borderTopRightRadius:8}:{borderTopLeftRadius:8}),!last&&(m.eu?{borderBottomRightRadius:9}:{borderBottomLeftRadius:9})]}>
   {first&&group&&!m.eu?<Text numberOfLines={1} style={t(11,600,C.earth)}>{m.nome}</Text>:null}
   <Text selectable style={[t(15,400,m.eu?C.paper:C.ink),{lineHeight:21}]}>{m.texto}</Text>
   {last&&!!tm?<View style={a.time}><Text style={t(10,400,m.eu?C.dkMuted:C.muted)}>{tm}</Text>{m.eu?<><Icon name={m.dados?.localPending?'clock':'check'} size={13} color="#e8bd93"/>{m.dados?.localPending?<Text style={t(10,400,C.dkMuted)}>A enviar</Text>:null}</>:null}</View>:null}
  </View>
 </View>;
}
export function SystemMessage({m}:{m:Msg}){
 return <View style={a.system}><Mark size={14} color={C.earth}/><Text style={[t(11,400,C.muted),{flexShrink:1,textAlign:'center'}]}>{m.texto}</Text></View>;
}
export function RichMessage({m,onAction}:{m:Msg;onAction:(m:Msg,label:string)=>void}){
 const alert=m.tipo==='alerta',training=m.tipo==='treino',proposal=m.tipo==='proposta';
 const icon:IconName=alert?'warn':training?'calendar':proposal?'flag':'message';
 const title=alert?'Aviso do grupo':training?'Treino partilhado':proposal?'Proposta de corrida':'Mensagem';
 const actions=Array.isArray(m.dados?.accoes)?m.dados?.accoes.filter((x:any)=>typeof x==='string') as string[]:[];
 return <View style={[a.rich,{borderColor:alert?C.bad:C.lineStrong}]}>
  <View style={a.richHeader}><View style={[a.symbol,{backgroundColor:alert?C.badBg:C.sand}]}><Icon name={icon} size={21} color={alert?C.bad:C.earth}/></View><View style={{flex:1,minWidth:0,gap:2}}><Text style={t(10,600,alert?C.bad:C.earth)}>{title.toUpperCase()}</Text><Text style={t(13,500,C.muted)} numberOfLines={1}>{m.eu?'Tu':m.nome}</Text></View></View>
  <Text style={[t(16,500),{lineHeight:22}]}>{m.texto}</Text>
  {m.dados?.detalhe?<Text style={[t(13,400,C.muted),{lineHeight:19}]}>{String(m.dados.detalhe)}</Text>:null}
  {m.dados?.local?<View style={{flexDirection:'row',alignItems:'center',gap:6}}><Icon name="pin" size={16} color={C.earth}/><Text style={t(12,400,C.muted)}>{typeof m.dados.local==='string'?m.dados.local:String(m.dados.local.nome??'Local combinado')}</Text></View>:null}
  {actions.length>0?<View style={{flexDirection:'row',flexWrap:'wrap',gap:8}}>{actions.map(label=><Pressable accessibilityRole="button" key={label} onPress={()=>onAction(m,label)} style={a.action}><Text style={t(13,600,C.paper)}>{label}</Text><Icon name="chevron" size={15} color={C.paper}/></Pressable>)}</View>:null}
 </View>;
}
export function CommentRows({items}:{items:Msg[]}){
 return <View style={{gap:14}}>{items.map(m=><View key={m.id} style={{flexDirection:'row',alignItems:'flex-start',gap:10,paddingTop:8,borderTopWidth:1,borderTopColor:C.line}}><Face name={m.nome} color={m.cor} size={35}/><View style={{flex:1,minWidth:0,gap:4}}><View style={{flexDirection:'row',alignItems:'center',gap:7}}><Text style={t(13,600)}>{m.eu?'Tu':m.nome}</Text>{m.em?<Text style={t(10,400,C.muted)}>{new Date(m.em).toLocaleTimeString('pt-PT',{hour:'2-digit',minute:'2-digit'})}</Text>:null}</View><Text style={[t(14,400),{lineHeight:20}]} selectable>{m.texto}</Text></View></View>)}</View>
}
export function CommentComposer({onSend}:{onSend:(value:string)=>Promise<unknown>}){
 const [value,setValue]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');const mutex=useRef(false);
 const send=async()=>{const text=value.trim();if(!text||mutex.current)return;mutex.current=true;setBusy(true);setError('');try{await onSend(text);setValue('');}catch(e){setError(e instanceof Error?e.message:'Não foi possível comentar.');}finally{mutex.current=false;setBusy(false);}};
 return <View style={{gap:5}}>{error?<Text accessibilityRole="alert" style={t(11,500,'#ffd5cd')}>{error}</Text>:null}<View style={{flexDirection:'row',alignItems:'center',gap:8}}><TextInput accessibilityLabel="Escreve um comentário" placeholder="Escreve um comentário" placeholderTextColor={C.dkMuted} value={value} onChangeText={setValue} maxLength={2000} multiline editable={!busy} style={{flex:1,minHeight:43,maxHeight:70,borderRadius:22,backgroundColor:C.dk2,paddingHorizontal:13,paddingVertical:10,color:C.paper,...type(14)}}/><Pressable accessibilityRole="button" accessibilityLabel="Enviar comentário" disabled={busy||!value.trim()} onPress={()=>void send()} style={{width:44,height:44,borderRadius:22,backgroundColor:C.accent,alignItems:'center',justifyContent:'center',opacity:busy||!value.trim()? .45:1}}><Icon name={busy?'clock':'send'} size={20} color={C.paper}/></Pressable></View></View>
}
const a=StyleSheet.create({
 dateRow:{flexDirection:'row',alignItems:'center',alignSelf:'center',gap:12,width:'80%',marginTop:14,marginBottom:8},rule:{height:1,backgroundColor:C.lineStrong,flex:1},
 messageRow:{flexDirection:'row',alignItems:'flex-start',gap:7,paddingVertical:1},outgoing:{justifyContent:'flex-end'},incoming:{justifyContent:'flex-start'},avatarSlot:{width:30,paddingTop:1},
 bubble:{maxWidth:'82%',minWidth:58,paddingHorizontal:13,paddingVertical:9,gap:4,borderRadius:20},own:{backgroundColor:C.ink,borderBottomRightRadius:9},other:{backgroundColor:'#fffefd',borderColor:C.line,borderWidth:1,borderBottomLeftRadius:9},
 time:{flexDirection:'row',alignItems:'center',gap:4,alignSelf:'flex-end',marginTop:1},system:{alignSelf:'center',alignItems:'center',flexDirection:'row',gap:5,paddingVertical:7,paddingHorizontal:12,maxWidth:'95%',borderRadius:16,backgroundColor:C.paper,borderWidth:1,borderColor:C.line},
 rich:{backgroundColor:C.paper,borderWidth:1,borderRadius:24,padding:14,gap:10,marginVertical:5,marginLeft:10,marginRight:10},richHeader:{flexDirection:'row',alignItems:'center',gap:10},symbol:{width:43,height:43,borderRadius:15,alignItems:'center',justifyContent:'center'},action:{flexDirection:'row',alignItems:'center',justifyContent:'center',gap:8,backgroundColor:C.ink,minHeight:44,borderRadius:20,paddingHorizontal:14}
});
