import React from 'react';
import {Text,View,StyleSheet,Pressable} from 'react-native';
import {router} from 'expo-router';
import {C,type} from '../theme';
import {Icon,Mark,type IconName} from '../brand';
import {GameCreationMap} from './game-creation-map';
import {RunnerAvatar} from './athlete-ui';
import {LUANDA,toLL,type LL} from '../lib/geo';
import type {Room,RoomSummary,RoomMember} from '../lib/rooms';
import type {RealMapProps} from '../realmap.types';
import {dur,km,dayMonth,hhmm} from '../lib/fmt';

type GvgTeam={id:string;nome:string;estado:string;proposta?:any;cor?:string;foto?:string};
const states:Record<string,string>={aberta:'Inscrições abertas',a_decorrer:'Ao vivo',pausada:'Em pausa',terminada:'Terminado',cancelada:'Cancelado',rascunho:'Rascunho',aceite:'Confirmado',convidado:'Convite pendente',contraproposta:'Contraproposta',recusado:'Recusado'};
const teamColor=(i:number)=>['#386a62','#7c553e','#526991','#88617b'][i%4]!;
const startOf=(room?:Room|null):LL=>{const p=room?.dados.partida,l=room?.dados.local;if(Array.isArray(p)&&p.length>=2&&Number.isFinite(p[0])&&Number.isFinite(p[1]))return toLL(p);if(l&&typeof l==='object'&&Number.isFinite(l.lat)&&Number.isFinite(l.lng))return {latitude:l.lat,longitude:l.lng};return LUANDA;};
export function GvgMap({title,eyebrow,room,children,footer,map,back=true}:{title:string;eyebrow?:string;room?:Room|null;children:React.ReactNode;footer?:React.ReactNode;map?:RealMapProps;back?:boolean|(()=>void)}){
 return <GameCreationMap title={title} eyebrow={eyebrow??'GRUPO VS GRUPO'} back={back} footer={footer} map={{center:startOf(room),start:room?.dados.partida?startOf(room):null,...map}}>{children}</GameCreationMap>;
}
export function GvgTag({state}:{state:string}){
 const good=state==='a_decorrer'||state==='aceite'||state==='terminada',bad=state==='recusado'||state==='cancelada';
 return <View style={[s.tag,{backgroundColor:good?'#dcece1':bad?'#f4e1dc':C.sand}]}><View style={{width:6,height:6,borderRadius:3,backgroundColor:good?C.ok:bad?'#a44836':C.accent}}/><Text style={[s.tagText,{color:good?C.ok:bad?'#9a402c':C.ink}]}>{states[state]??state}</Text></View>;
}
export function GvgVersus({room,mode,compact=false}:{room:Room|RoomSummary;mode:string;compact?:boolean}){
 const groups=(Array.isArray(room.dados.grupos)?room.dados.grupos:[]) as GvgTeam[];
 const first=groups[0],second=groups[1];
 return <View style={s.hero}>
  <View style={s.heroTop}><View style={s.brand}><Mark size={20} color={C.accent}/><Text style={s.heroLabel}>GRUPO VS GRUPO</Text></View><GvgTag state={room.estado}/></View>
  <Text style={s.heroTitle}>{room.titulo}</Text>
  {first?<View style={s.vsRow}>
   <View style={s.vsTeam}><RunnerAvatar person={{nome:first.nome,cor:first.cor??teamColor(0),foto:first.foto}} size={43}/><Text style={s.teamName} numberOfLines={2}>{first.nome}</Text></View>
   <Text style={s.vs}>VS</Text>
   <View style={s.vsTeam}>{second?<><RunnerAvatar person={{nome:second.nome,cor:second.cor??teamColor(1),foto:second.foto}} size={43}/><Text style={s.teamName} numberOfLines={2}>{second.nome}</Text></>:<><View style={s.emptyTeam}><Icon name="addPerson" size={22} color={C.dkMuted}/></View><Text style={s.teamName}>A convidar</Text></>}</View>
  </View>:null}
  {groups.length>2?<Text style={s.detail}>Mais {groups.length-2} grupos · {groups.filter(g=>g.estado==='aceite').length} confirmados</Text>:null}
  <View style={s.stats}><View style={s.stat}><Text style={s.statValue}>{km(Number(room.dados.distanciaM)||0,0)} km</Text><Text style={s.detail}>Distância</Text></View><View style={s.stat}><Text style={s.statValue}>{mode}</Text><Text style={s.detail}>{room.dados.formato??'Duelo'}</Text></View>{room.comeca&&!compact?<View style={s.stat}><Text style={s.statValue}>{dayMonth(room.comeca)}</Text><Text style={s.detail}>{hhmm(room.comeca)}</Text></View>:null}</View>
 </View>;
}
export function GvgEvent({room,mode}:{room:RoomSummary;mode:string}){
 return <Pressable accessibilityRole="button" accessibilityLabel={'Abrir '+room.titulo} onPress={()=>router.push(('/gvg?id='+room.id)as never)} style={({pressed})=>[s.event,pressed&&{opacity:.72}]}><View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8}}><GvgTag state={room.estado}/><Icon name="chevron" color={C.muted} size={18}/></View><GvgVersus room={room} mode={mode} compact/></Pressable>;
}
export function GvgTeamCard({team,members,ready,mine,index}:{team:GvgTeam;members:RoomMember[];ready:number;mine:boolean;index:number}){
 return <View style={[s.team,{borderColor:mine?C.accent:C.line}]}>
  <View style={s.row}><RunnerAvatar person={{nome:team.nome,cor:team.cor??teamColor(index),foto:team.foto}} size={42}/><View style={{flex:1,minWidth:0}}><Text style={s.title}>{team.nome}</Text><Text style={s.sub}>{mine?'A tua equipa':team.estado==='aceite'?ready+'/'+members.length+' prontos':states[team.estado]??team.estado}</Text></View><GvgTag state={team.estado}/></View>
  {members.length?<View style={{gap:7}}><View style={s.track}><View style={{width:Math.round(ready/Math.max(1,members.length)*100)+'%',height:'100%',backgroundColor:C.accent,borderRadius:7} as any}/></View><View style={s.row}>{members.slice(0,5).map(m=><RunnerAvatar key={m.atletaId} person={{nome:m.nome,cor:m.cor,foto:m.foto}} size={30}/>)}{members.length>5?<Text style={s.sub}>+{members.length-5}</Text>:null}<Text style={[s.sub,{marginLeft:'auto'}]}>{ready} prontos</Text></View></View>:null}
 </View>;
}
export function GvgAction({title,desc,icon,href,onPress}:{title:string;desc?:string;icon:IconName;href?:string;onPress?:()=>void}){
 return <Pressable accessibilityRole="button" accessibilityLabel={title} onPress={()=>href?router.push(href as never):onPress?.()} style={({pressed})=>[s.team,s.row,pressed&&{opacity:.7}]}><View style={s.actionGlyph}><Icon name={icon} size={21} color={C.ink}/></View><View style={{flex:1,minWidth:0}}><Text style={s.title}>{title}</Text>{desc?<Text style={s.sub}>{desc}</Text>:null}</View><Icon name="chevron" size={18} color={C.muted}/></Pressable>;
}
export function GvgRanking({name,points,pos,count}:{name:string;points:number;pos:number;count?:number}){
 return <View style={[s.team,s.row,pos===1&&{borderColor:C.accent,backgroundColor:'#f5e9d9'}]}><View style={[s.actionGlyph,pos===1&&{backgroundColor:C.accent}]}>{pos===1?<Icon name="trophy" color={C.ink} size={20}/>:<Text style={s.title}>{pos}</Text>}</View><View style={{flex:1,minWidth:0}}><Text style={s.title}>{name}</Text>{count!=null?<Text style={s.sub}>{count} corredores</Text>:null}</View><View style={{alignItems:'flex-end'}}><Text style={{...type(22,500),color:C.ink}}>{points}</Text><Text style={s.sub}>Pontos</Text></View></View>;
}
export function GvgSection({title,children}:{title:string;children:React.ReactNode}){return <View style={{gap:8}}><Text style={{...type(17,600),color:C.ink}}>{title}</Text>{children}</View>;}
const s=StyleSheet.create({
 hero:{padding:14,borderRadius:22,gap:12,backgroundColor:C.ink},heroTop:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',gap:7},brand:{flexDirection:'row',alignItems:'center',gap:5,flexShrink:1},heroLabel:{...type(10,600,.07),color:C.dkMuted,flexShrink:1},heroTitle:{...type(20,600),color:C.paper,lineHeight:25},tag:{flexDirection:'row',alignItems:'center',gap:5,paddingHorizontal:8,paddingVertical:6,borderRadius:15,flexShrink:1},tagText:{...type(9,600)},vsRow:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:9},vsTeam:{flex:1,minWidth:0,gap:5,flexDirection:'column',alignItems:'center'},teamName:{...type(12,600),color:C.paper,textAlign:'center'},vs:{...type(14,600),color:C.accent},emptyTeam:{width:43,height:43,borderRadius:22,backgroundColor:C.dk2,alignItems:'center',justifyContent:'center'},stats:{flexDirection:'row',gap:9,borderTopWidth:1,borderColor:C.dkLine,paddingTop:10},stat:{flex:1,minWidth:0,gap:4},statValue:{...type(14,600),color:C.paper},detail:{...type(11),color:C.dkMuted},event:{gap:7,borderRadius:20,padding:8,backgroundColor:C.paper,borderWidth:1,borderColor:C.line},
 team:{borderRadius:20,padding:12,borderWidth:1,borderColor:C.line,backgroundColor:C.paper,gap:10},row:{flexDirection:'row',alignItems:'center',gap:8},title:{...type(14,600),color:C.ink,flexShrink:1},sub:{...type(11),color:C.muted,flexShrink:1},track:{height:6,borderRadius:5,backgroundColor:C.sand},actionGlyph:{width:40,height:40,borderRadius:20,backgroundColor:C.sand,alignItems:'center',justifyContent:'center'}
});
