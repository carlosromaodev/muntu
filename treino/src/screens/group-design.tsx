import React, {useState} from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Icon, type IconName, Mark } from '../brand';
import { C, type } from '../theme';
import { Face, Toggle } from '../ui';
import { haptic } from '../motion';

const txt = (n: number, weight: 300 | 400 | 500 | 600 = 400, color: string = C.ink) => ({ ...type(n, weight), color });
export const GROUP_ENTRY: Record<string, string> = { publica:'Entrada livre', aprovacao:'Com aprovação', convite:'Só por convite' };
export const GROUP_ROLE: Record<string, string> = { dono:'Fundador', admin:'Administrador', capitao:'Capitão', tesoureiro:'Tesoureiro', treinador:'Treinador', membro:'Membro' };
export function GroupSection({ title, detail, children, action }: { title: string; detail?: string; children: React.ReactNode; action?: { label: string; onPress:()=>void } }) {
 return <View style={{gap:9,marginTop:6}}><View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:10}}><View style={{flex:1,minWidth:0,gap:2}}><Text style={txt(20,500)}>{title}</Text>{detail?<Text style={txt(12,400,C.muted)}>{detail}</Text>:null}</View>{action?<Pressable accessibilityRole="button" onPress={action.onPress} style={{paddingHorizontal:11,minHeight:42,justifyContent:'center',borderRadius:20,backgroundColor:C.sand}}><Text style={txt(12,500)}>{action.label}</Text></Pressable>:null}</View>{children}</View>;
}
export function GroupAction({ title, subtitle, icon, href, onPress, badge, danger, primary, disabled }: { title:string;subtitle?:string;icon:IconName;href?:string;onPress?:()=>void;badge?:string|number;danger?:boolean;primary?:boolean;disabled?:boolean }) {
 return <Pressable accessibilityRole="button" accessibilityLabel={title} disabled={disabled} onPress={()=>{haptic('select');if(href)router.push(href as never);else onPress?.();}} style={({pressed})=>[s.action,primary&&{backgroundColor:C.ink,borderColor:C.ink},danger&&{borderColor:C.badBg},disabled&&{opacity:.5},pressed&&{opacity:.8}]}>
  <View style={[s.actionIcon,{backgroundColor:primary?C.dk3:danger?C.badBg:C.sand}]}><Icon name={icon} size={22} color={primary?C.accent:danger?C.bad:C.ink}/></View>
  <View style={{flex:1,minWidth:0,gap:4}}><Text style={txt(15,500,primary?C.paper:danger?C.bad:C.ink)}>{title}</Text>{subtitle?<Text style={txt(12,400,primary?C.dkMuted:C.muted)} numberOfLines={2}>{subtitle}</Text>:null}</View>
  {badge!==undefined&&badge!==0&&badge!==''?<View style={s.badge}><Text style={txt(11,600)}>{badge}</Text></View>:null}<Icon name="chevron" size={18} color={primary?C.dkMuted:C.faint}/>
 </Pressable>;
}
export function GroupIdentity({ g, member }: { g:any;member:boolean }) {
 const faces=Array.isArray(g.rostos)?g.rostos:[];
 return <View style={s.identity} testID="group-identity">
  <View style={s.row}><View style={s.mark}><Mark size={31} color={C.ink}/></View><View style={{flex:1,minWidth:0,gap:4}}><Text style={txt(10,600,C.accent)}>{String(g.modalidade??'Corrida').toUpperCase()} · {GROUP_ENTRY[g.entrada]??'Grupo'}</Text><Text style={txt(16,500,C.paper)}>{g.base||g.cidade||'Comunidade de corredores'}{g.cidade&&g.base?' · '+g.cidade:''}</Text></View>{member?<View style={s.darkBadge}><Text style={txt(11,500,C.paper)}>{GROUP_ROLE[g.eu?.papel]??g.eu?.funcao??'Membro'}</Text></View>:null}</View>
  {g.descricao?<Text style={{...txt(14,400,C.paper),lineHeight:21}}>{g.descricao}</Text>:null}
  <View style={{borderTopWidth:1,borderColor:C.dkLine,paddingTop:14,gap:12}}>
   <View style={{flexDirection:'row',alignItems:'center',gap:9}}>{faces.length?<View style={{flexDirection:'row'}}>{faces.slice(0,4).map((f:any,i:number)=><View key={i} style={{marginLeft:i?-9:0,backgroundColor:C.ink,borderRadius:21,padding:2}}><Face name={f.nome} color={f.cor} uri={f.foto} size={34}/></View>)}</View>:null}<Text style={txt(13,400,C.dkMuted)}>{g.desde?'Desde '+g.desde:'Equipa de corrida'}</Text></View>
   <View style={{flexDirection:'row',gap:8,flexWrap:'wrap'}}><Stat label="Membros" value={g.membros} dark/><Stat label="Correram hoje" value={g.online} dark/><Stat label="Treinos semana" value={g.treinosSemana} dark/></View>
  </View>
 </View>;
}
export function Stat({ label,value,dark }: {label:string;value:unknown;dark?:boolean}) {
 return <View style={{flex:1,minWidth:72,backgroundColor:dark?C.dk2:C.sand,borderRadius:16,paddingVertical:12,paddingHorizontal:9,gap:4}}><Text style={txt(19,500,dark?C.paper:C.ink)} numberOfLines={2}>{value===undefined||value===null?'—':String(value)}</Text><Text style={txt(11,400,dark?C.dkMuted:C.muted)} numberOfLines={2}>{label}</Text></View>;
}
export function GroupRowCard({name,subtitle,photo,color,status,href,onPress,tail}: {name:string;subtitle?:string;photo?:string|null;color?:string;status?:string;href?:string;onPress?:()=>void;tail?:React.ReactNode}) {
 const body=<><Face name={name} uri={photo} color={color} size={48}/><View style={{flex:1,minWidth:0,gap:4}}><Text style={txt(15,500)} numberOfLines={2}>{name}</Text>{subtitle?<Text style={txt(12,400,C.muted)} numberOfLines={2}>{subtitle}</Text>:null}</View>{status?<View style={[s.softBadge,{backgroundColor:status==='Atraso'?C.badBg:status==='Em dia'||status==='Membro'?C.okBg:C.sand}]}><Text style={txt(10,500,status==='Atraso'?C.bad:status==='Em dia'||status==='Membro'?C.ok:C.grey)}>{status}</Text></View>:null}{(href||onPress)&&!tail?<Icon name="chevron" color={C.faint} size={16}/>:null}</>;
 if(tail)return <View style={[s.action,{alignItems:'stretch',flexDirection:'column'}]}><View style={s.row}>{body}</View>{tail}</View>;
 if(href||onPress)return <Pressable accessibilityRole="button" accessibilityLabel={name} onPress={()=>{haptic('select');href?router.push(href as never):onPress?.()}} style={s.action}>{body}</Pressable>;
 return <View style={s.action}>{body}</View>;
}
export const groupText = txt;
const s=StyleSheet.create({
 row:{flexDirection:'row',alignItems:'center',gap:10},identity:{backgroundColor:C.ink,borderRadius:25,padding:15,gap:15},mark:{width:49,height:49,borderRadius:26,backgroundColor:C.accent,alignItems:'center',justifyContent:'center'},darkBadge:{maxWidth:102,borderWidth:1,borderColor:C.dkLine,paddingHorizontal:9,paddingVertical:6,borderRadius:16},
 action:{minHeight:73,padding:11,borderRadius:19,backgroundColor:C.paper,borderWidth:1,borderColor:C.line,flexDirection:'row',alignItems:'center',gap:11},actionIcon:{width:46,height:46,borderRadius:23,alignItems:'center',justifyContent:'center'},badge:{minWidth:25,minHeight:25,borderRadius:13,paddingHorizontal:6,backgroundColor:C.accent,alignItems:'center',justifyContent:'center'},softBadge:{maxWidth:78,paddingHorizontal:9,paddingVertical:6,borderRadius:13}
});

/** A consistent, responsive settings surface; retains the Screen's contextual islands. */
export function GroupPanel({children, dark=false}: {children:React.ReactNode;dark?:boolean}) {
 return <View style={{padding:14,gap:12,borderRadius:22,borderWidth:1,borderColor:dark?C.dkLine:C.line,backgroundColor:dark?C.ink:C.paper}}>{children}</View>;
}
export function GroupMetric({title,value,detail,icon='wallet',children}: {title:string;value:string;detail?:string;icon?:IconName;children?:React.ReactNode}) {
 return <View style={{backgroundColor:C.ink,padding:18,borderRadius:25,gap:12}}><View style={{flexDirection:'row',alignItems:'center',gap:8}}><View style={{backgroundColor:C.dk3,borderRadius:20,width:38,height:38,alignItems:'center',justifyContent:'center'}}><Icon name={icon} color={C.accent} size={21}/></View><Text style={txt(12,500,C.dkMuted)}>{title}</Text></View><Text style={txt(34,400,C.paper)}>{value}</Text>{detail?<Text style={txt(13,400,C.dkMuted)}>{detail}</Text>:null}{children}</View>;
}
export function GroupToggle({title,sub,initial=false,value,onChange,disabled}:React.ComponentProps<typeof Toggle>){
 const [local,setLocal]=useState(initial),on=value??local;
 return <Pressable accessibilityRole="switch" accessibilityLabel={title} accessibilityHint={sub} accessibilityState={{checked:on,disabled:!!disabled}} disabled={disabled} onPress={()=>{haptic('select');setLocal(!on);onChange?.(!on)}} style={{backgroundColor:C.paper,borderWidth:1,borderColor:C.line,borderRadius:17,padding:13,minHeight:66,flexDirection:'row',alignItems:'center',gap:14,opacity:disabled?.58:1}}><View style={{flex:1,minWidth:0,gap:4}}><Text style={txt(14,500)}>{title}</Text>{sub?<Text style={txt(12,400,C.muted)}>{sub}</Text>:null}</View><View style={{width:44,height:26,borderRadius:15,backgroundColor:on?C.accent:C.line,padding:3,justifyContent:'center',alignItems:on?'flex-end':'flex-start'}}><View style={{width:20,height:20,borderRadius:11,backgroundColor:on?C.ink:C.paper}}/></View></Pressable>
}
export function GroupChoice({t,s,on,onPress}:{t:string;s?:string;on:boolean;onPress:()=>void}){
 return <Pressable accessibilityRole="radio" accessibilityState={{selected:on}} onPress={()=>{haptic('select');onPress()}} style={{borderRadius:17,borderWidth:1.5,borderColor:on?C.ink:C.line,backgroundColor:on?C.sand:C.paper,padding:13,minHeight:49,flexDirection:'row',alignItems:'center',gap:10,flexGrow:1}}><View style={{width:21,height:21,borderRadius:12,borderWidth:1,borderColor:on?C.ink:C.faint,backgroundColor:on?C.accent:C.paper,alignItems:'center',justifyContent:'center'}}>{on?<Icon name="check" size={14}/>:null}</View><View style={{flex:1,minWidth:0,gap:3}}><Text style={txt(14,500)}>{t}</Text>{s?<Text style={txt(12,400,C.muted)}>{s}</Text>:null}</View></Pressable>
}
export function GroupDetails({rows}:{rows:[string,string][]}){
 return <GroupPanel>{rows.map(([k,v],i)=><View key={i} style={{flexDirection:'row',alignItems:'flex-start',gap:12,paddingTop:i?9:0,borderTopWidth:i?1:0,borderColor:C.line}}><Text style={{...txt(13,400,C.muted),flex:1}}>{k}</Text><Text style={{...txt(13,500),flex:1,textAlign:'right'}}>{v}</Text></View>)}</GroupPanel>
}
