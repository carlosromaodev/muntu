import {DemoPortrait} from '../demo-portrait';
import React, { useEffect, useState } from 'react';
import { Image, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import Animated, { FadeInDown, useReducedMotion } from 'react-native-reanimated';
import { router } from 'expo-router';
import { C, type } from '../theme';
import { Icon, Mark, type IconName } from '../brand';
import { haptic } from '../motion';
import { apiUrl } from '../lib/api';
import { DEMO_WORLD } from '../lib/demo-config';
import Svg,{Path,Defs,LinearGradient,Stop,Rect} from 'react-native-svg';
import { initials } from './group-visual';

export type Runner = {id:string;nome:string;foto?:string|null;cor?:string|null;utilizador?:string|null;cidade?:string|null;nivel?:number|null;grupoPrincipal?:string|null;bio?:string|null;capa?:string|null;fotoCapa?:string|null;aCorrerAgoraKm?:number|null};
export function displayNumber(value:unknown){const n=Number(value);return value==null||!Number.isFinite(n)?'—':n.toLocaleString('pt-PT',{maximumFractionDigits:1});}
export const normalizedName=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
export function RunnerAvatar({person,size=48}:{person:Pick<Runner,'nome'|'foto'|'cor'>;size?:number}){
 const [broken,setBroken]=useState(false); useEffect(()=>setBroken(false),[person.foto]);
 const photo=person.foto?.startsWith('/v1/')?apiUrl().replace(/\/v1$/,'')+person.foto:person.foto;
 return <View style={[s.avatar,{width:size,height:size,borderRadius:size/2,backgroundColor:person.cor||'#655f54'}]}><Text style={[s.initials,{fontSize:size*.31}]}>{initials(person.nome||'MUNTU')}</Text>{photo&&!broken?<Image source={{uri:photo}} onError={()=>setBroken(true)} accessibilityIgnoresInvertColors style={StyleSheet.absoluteFill}/>:<DemoPortrait name={person.nome} size={size}/>}</View>;
}
export function RunnerHero({person,mine=false,relation,children}:{person:Runner;mine?:boolean;relation?:string;children?:React.ReactNode}){
 const live=typeof person.aCorrerAgoraKm==='number'&&Number.isFinite(person.aCorrerAgoraKm);
 const reduce=useReducedMotion();
 return <Animated.View entering={reduce?undefined:FadeInDown.duration(240)} style={s.hero}>
  <View style={s.heroTop}><View style={s.brand}><Mark color={C.accent} size={24}/><Text style={s.heroTag}>MUNTU RUN</Text></View><View style={[s.darkPill,live&&{backgroundColor:'#314739',borderColor:'#507b60'}]}><View style={[s.dot,{backgroundColor:live?C.okDk:C.accent}]}/><Text style={s.darkPillText}>{live?'A correr agora':mine?'O teu perfil':'Atleta'}</Text></View></View>
  <View style={s.identity}><View style={s.ring}><RunnerAvatar person={person} size={70}/></View><View style={s.fill}><Text testID="runner-profile-name" style={s.name} numberOfLines={3}>{person.nome}</Text>{person.utilizador?<Text style={s.handle} numberOfLines={1}>@{person.utilizador}</Text>:null}<View style={{flexDirection:'row',flexWrap:'wrap',gap:8,alignItems:'center'}}>{person.cidade?<View style={s.inline}><Icon name="pin" color={C.dkMuted} size={13}/><Text style={s.handle}>{person.cidade}</Text></View>:null}{person.nivel!=null?<Text style={[s.handle,{color:'#f5ad61'}]}>Nível {person.nivel}</Text>:null}</View></View></View>
  {person.bio?<Text style={s.bio}>{person.bio}</Text>:null}
  {relation||person.grupoPrincipal||live?<View style={s.heroBottom}>{relation?<Text style={s.handle}>{relation}</Text>:null}{person.grupoPrincipal?<View style={s.inline}><Icon name="community" size={15} color={C.dkMuted}/><Text style={s.handle}>{person.grupoPrincipal}</Text></View>:null}{live?<View style={s.inline}><Icon name="run" color={C.okDk} size={18}/><Text style={[s.handle,{color:'#a7deb6'}]}>{displayNumber(person.aCorrerAgoraKm)} km nesta corrida</Text></View>:null}</View>:null}
  {children}
 </Animated.View>;
}
export function RunnerMetrics({items}:{items:{value:string|number;label:string;icon?:IconName;href?:string}[]}){
 return <View style={s.metrics}>{items.map(item=>{
  const body=<>{item.icon?<Icon name={item.icon} size={18} color={C.accent}/>:null}<Text style={s.metricNumber} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={.6}>{item.value}</Text><View style={s.inline}><Text style={s.metricLabel} numberOfLines={2}>{item.label}</Text>{item.href?<Icon name="chevron" color={C.muted} size={12}/>:null}</View></>;
  return item.href?<Pressable key={item.label} accessibilityRole="button" accessibilityLabel={item.label+' '+item.value} onPress={()=>{haptic('tap');router.push(item.href as never);}} style={({pressed})=>[s.metric,pressed&&{opacity:.7}]}>{body}</Pressable>:<View key={item.label} style={s.metric}>{body}</View>;
 })}</View>;
}
/** Cover image belongs to the athlete when the API returns it. The demo uses
 * fictional running artwork, while real accounts without a cover get brand art. */
export function RunnerCover({person,height=144}:{person?:Runner|null;height?:number}){
 const url=person?.capa||person?.fotoCapa, [broken,setBroken]=useState(false);
 useEffect(()=>setBroken(false),[url]);
 const image=DEMO_WORLD?require('../../assets/run-marginal.jpg'):url&&!broken?{uri:url.startsWith('/v1/')?apiUrl().replace(/\/v1$/,'')+url:url}:null;
 return <View testID="runner-cover" style={{height,width:'100%',backgroundColor:C.ink,overflow:'hidden'}}>
   {image?<Image accessibilityLabel={DEMO_WORLD?'Capa de corrida de demonstração':'Capa do perfil'} source={image} onError={()=>setBroken(true)} resizeMode="cover" style={{position:'absolute',width:'100%',height:'100%'}}/>:
   <Svg width="100%" height="100%" viewBox="0 0 420 160" preserveAspectRatio="xMidYMid slice">
    <Defs><LinearGradient id="coverGradient" x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor="#1d1c1a"/><Stop offset="1" stopColor="#7c3a11"/></LinearGradient></Defs><Rect width="420" height="160" fill="url(#coverGradient)"/>
    <Path d="M-24 140 C50 64 91 186 160 90 S250 -13 444 35 M-24 155 C55 81 106 198 174 103 S264 0 444 50 M-30 119 C42 38 82 158 150 70 S248 -30 444 14 M-30 98 C40 19 72 136 140 50 S242 -46 444 -6" stroke="#ed9447" strokeWidth="1.3" opacity=".48" fill="none"/>
    <Path d="M-14 128 C56 51 100 174 166 82 S262 -9 440 28" stroke="#f5ab67" strokeWidth="3" opacity=".76" fill="none"/>
   </Svg>}
   {image?<View pointerEvents="none" style={{position:'absolute',left:0,right:0,top:0,bottom:0,backgroundColor:'#21170d24'}}/>:null}
   {!image?<View pointerEvents="none" style={{position:'absolute',bottom:12,right:15,flexDirection:'row',alignItems:'center',gap:5}}><Mark size={22} color="#f7a75f"/><Text style={{...type(11,600,.1),color:C.paper}}>MUNTU RUN</Text></View>:null}
 </View>;
}
/** Social identity overlaps the lower-left edge of the cover, in normal flow. */
export function OwnRunnerIdentity({person,onEdit,onShare,relation,actionLabel='Editar perfil',actionIcon='edit',busy=false}:{person:Runner;onEdit:()=>void;onShare:()=>void;relation?:string;actionLabel?:string;actionIcon?:IconName;busy?:boolean}){
 const live=typeof person.aCorrerAgoraKm==='number'&&Number.isFinite(person.aCorrerAgoraKm);
 return <View style={{gap:5,paddingHorizontal:15}}>
  <View style={{flexDirection:'row',alignItems:'flex-end',gap:9,marginTop:-32}}>
   <View style={{padding:3,borderRadius:45,backgroundColor:C.paper,borderWidth:1,borderColor:C.line}}><RunnerAvatar person={person} size={66}/></View>
   <View style={{flex:1}}/>
   <Pressable accessibilityRole="button" accessibilityLabel="Partilhar perfil" hitSlop={4} onPress={onShare} style={{width:37,height:37,borderRadius:20,borderWidth:1,borderColor:C.line,alignItems:'center',justifyContent:'center',backgroundColor:C.paper}}><Icon name="share" size={18} color={C.ink}/></Pressable>
   <Pressable accessibilityRole="button" accessibilityLabel={actionLabel} disabled={busy} onPress={onEdit} style={({pressed})=>({minHeight:37,paddingHorizontal:13,borderRadius:20,alignItems:'center',justifyContent:'center',borderWidth:1,borderColor:C.line,backgroundColor:pressed?C.sand:C.paper,flexDirection:'row',gap:5,opacity:busy?.55:1})}><Icon name={actionIcon} size={15} color={C.ink}/><Text style={{...type(12,600),color:C.ink}} numberOfLines={1}>{actionLabel}</Text></Pressable>
  </View>
  <Text testID="runner-profile-name" style={{...type(23,600),lineHeight:27,color:C.ink}} numberOfLines={2}>{person.nome}</Text>
  <View style={{flexDirection:'row',alignItems:'center',gap:8,flexWrap:'wrap'}}>{person.utilizador?<Text style={{...type(13),color:C.muted}} numberOfLines={1}>@{person.utilizador}</Text>:null}{person.cidade?<Text style={{...type(11),color:C.muted}}>{person.cidade}</Text>:null}{live?<Text style={{...type(11,600),color:C.ok}}>A correr · {displayNumber(person.aCorrerAgoraKm)} km</Text>:person.nivel!=null?<Text style={{...type(11,600),color:C.accent}}>Nível {person.nivel}</Text>:null}</View>
  {person.bio?<Text style={{...type(13),color:C.ink,lineHeight:18}} numberOfLines={2}>{person.bio}</Text>:null}
  {relation?<Text style={{...type(12),color:C.muted}} numberOfLines={1}>{relation}</Text>:null}
 </View>;
}
export function RunnerProfileCounts({items}:{items:{value:string|number;label:string;href?:string}[]}){
 return <View style={{flexDirection:'row',gap:17,flexWrap:'wrap'}}>{items.map(item=><Pressable accessibilityRole={item.href?'button':undefined} accessibilityLabel={item.label+' '+item.value} key={item.label} onPress={()=>item.href&&router.push(item.href as never)} disabled={!item.href} style={{minHeight:29,flexDirection:'row',alignItems:'center',gap:5}}><Text style={{...type(15,600),color:C.ink}}>{item.value}</Text><Text style={{...type(12),color:C.muted}}>{item.label}</Text></Pressable>)}</View>;
}
/** Compact identity statistics; links are part of the profile, not a dashboard. */
export function RunnerSocialMetrics({items}:{items:{value:string|number;label:string;href?:string}[]}){
 return <View style={{flexDirection:'row',borderRadius:23,borderWidth:1,borderColor:C.line,backgroundColor:C.paper,paddingVertical:8,paddingHorizontal:7}}>
  {items.map((item,i)=>{const body=<><Text style={{...type(21,600),color:C.ink}} adjustsFontSizeToFit numberOfLines={1}>{item.value}</Text><Text numberOfLines={2} style={{...type(10,500),color:C.muted,textAlign:'center'}}>{item.label}</Text></>;const style={flex:1,minWidth:0,minHeight:44,justifyContent:'center' as const,alignItems:'center' as const,paddingHorizontal:4,borderLeftWidth:i?1:0,borderColor:C.line,gap:4};return item.href?<Pressable key={item.label} accessibilityRole="button" accessibilityLabel={item.label+' '+item.value} style={style} onPress={()=>{haptic('tap');router.push(item.href as never);}}>{body}</Pressable>:<View key={item.label} style={style}>{body}</View>;})}
 </View>;
}
export function RunnerTile({label,desc,icon,href,onPress,badge}:{label:string;desc?:string;icon:IconName;href?:string;onPress?:()=>void;badge?:string}){
 return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={()=>{haptic('tap');if(href)router.push(href as never);else onPress?.();}} style={({pressed})=>[s.tile,pressed&&{opacity:.72}]}><View style={s.tileIcon}><Icon name={icon} color={C.ink} size={22}/></View><View style={s.fill}><Text style={s.tileTitle}>{label}</Text>{desc?<Text style={s.tileSub}>{desc}</Text>:null}</View>{badge?<View style={s.lightBadge}><Text style={s.lightBadgeText}>{badge}</Text></View>:null}<Icon name="chevron" color={C.muted} size={18}/></Pressable>;
}
export function RunnerSection({title,eyebrow,children,right}:{title:string;eyebrow?:string;children:React.ReactNode;right?:React.ReactNode}){
 return <View style={{gap:10}}><View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:10}}><View style={s.fill}>{eyebrow?<Text style={s.sectionTag}>{eyebrow}</Text>:null}<Text style={s.sectionTitle}>{title}</Text></View>{right}</View>{children}</View>;
}
export function RunnerSearch({value,onChange,placeholder='Nome ou @utilizador'}:{value:string;onChange:(v:string)=>void;placeholder?:string}){
 return <View style={s.search}><Icon name="search" color={C.muted} size={20}/><TextInput accessibilityLabel="Procurar atletas" value={value} onChangeText={onChange} placeholder={placeholder} placeholderTextColor={C.muted} autoCapitalize="none" returnKeyType="search" style={[s.searchInput,Platform.OS==='web'?{outlineStyle:'none'}as any:null]}/>{value?<Pressable accessibilityRole="button" accessibilityLabel="Limpar procura" onPress={()=>onChange('')} hitSlop={10}><Icon name="close" size={19} color={C.muted}/></Pressable>:null}</View>;
}
export function AthleteListRow({person,sub,following,busy,onFollow,onOpen}:{person:Runner;sub?:string;following?:boolean;busy?:boolean;onFollow?:()=>void;onOpen:()=>void}){
 return <View style={s.athleteRow}><Pressable testID={'runner-open-'+person.id} accessibilityRole="button" accessibilityLabel={'Abrir perfil de '+person.nome} onPress={()=>{haptic('tap');onOpen();}} style={({pressed})=>[s.athleteMain,pressed&&{opacity:.68}]}><RunnerAvatar person={person} size={48}/><View style={s.fill}><Text style={s.tileTitle} numberOfLines={2}>{person.nome}</Text>{person.utilizador?<Text style={s.tileSub} numberOfLines={1}>@{person.utilizador}</Text>:null}{sub?<Text style={s.tileSub} numberOfLines={2}>{sub}</Text>:null}</View></Pressable>{onFollow?<Pressable testID={'runner-follow-'+person.id} accessibilityRole="button" accessibilityLabel={(following?'Deixar de seguir ':'Seguir ')+person.nome} accessibilityState={{disabled:!!busy}} disabled={busy} onPress={onFollow} style={({pressed})=>[s.follow,following?s.followOn:null,(pressed||busy)&&{opacity:.65}]}><Text style={[s.followText,following&&{color:C.ink}]}>{busy?'Aguarda…':following?'A seguir':'Seguir'}</Text></Pressable>:<Icon name="chevron" color={C.muted} size={18}/>}</View>;
}
export function RunnerSegment({items,selected,onChange}:{items:string[];selected:number;onChange:(i:number)=>void}){
 return <View style={s.segment}>{items.map((label,i)=><Pressable key={i} accessibilityRole="tab" accessibilityState={{selected:i===selected}} onPress={()=>{haptic('select');onChange(i);}} style={[s.segmentItem,i===selected&&s.segmentOn]}><Text style={[s.segmentLabel,i===selected&&{color:C.paper}]} numberOfLines={2} adjustsFontSizeToFit>{label}</Text></Pressable>)}</View>;
}
export function RunnerAction({label,icon,primary,onPress,disabled}:{label:string;icon:IconName;primary?:boolean;onPress:()=>void;disabled?:boolean}){
 return <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={()=>{haptic('tap');onPress();}} style={({pressed})=>[s.action,primary&&s.actionPrimary,(pressed||disabled)&&{opacity:.45}]}><Icon name={icon} color={primary?C.ink:C.paper} size={18}/><Text style={[s.actionText,primary&&{color:C.ink}]} numberOfLines={1} adjustsFontSizeToFit>{label}</Text></Pressable>;
}
const s=StyleSheet.create({
 fill:{flex:1,minWidth:0},inline:{flexDirection:'row',alignItems:'center',gap:4},avatar:{overflow:'hidden',alignItems:'center',justifyContent:'center'},initials:{...type(14,600),color:C.paper},
 hero:{borderRadius:28,backgroundColor:C.ink,padding:18,gap:15},heroTop:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8},brand:{flexDirection:'row',alignItems:'center',gap:7},heroTag:{...type(11,600,.1),color:C.dkMuted},darkPill:{minHeight:30,flexDirection:'row',alignItems:'center',gap:6,borderRadius:18,backgroundColor:C.dk2,borderColor:C.dkLine,borderWidth:1,paddingHorizontal:9},dot:{width:7,height:7,borderRadius:4},darkPillText:{...type(11,500),color:C.paper},identity:{flexDirection:'row',gap:14,alignItems:'center'},ring:{padding:4,borderRadius:41,borderWidth:1.5,borderColor:C.dkLine},name:{...type(23,500),lineHeight:28,color:C.paper},handle:{...type(12),color:C.dkMuted},bio:{...type(14),lineHeight:20,color:C.paper},heroBottom:{borderTopWidth:1,borderColor:C.dkLine,paddingTop:11,gap:7},
 metrics:{flexDirection:'row',flexWrap:'wrap',gap:8},metric:{flexBasis:'46%',flexGrow:1,minHeight:96,minWidth:0,gap:4,padding:13,borderRadius:18,backgroundColor:C.paper,borderWidth:1,borderColor:C.line},metricNumber:{...type(23,500),color:C.ink},metricLabel:{...type(12,500),color:C.muted,flexShrink:1},
 sectionTag:{...type(10,600,.075,true),color:C.muted},sectionTitle:{...type(19,500),color:C.ink},tile:{backgroundColor:C.paper,borderColor:C.line,borderWidth:1,borderRadius:19,padding:11,minHeight:64,flexDirection:'row',alignItems:'center',gap:10},tileIcon:{width:42,height:42,borderRadius:21,backgroundColor:C.sand,alignItems:'center',justifyContent:'center'},tileTitle:{...type(15,500),color:C.ink},tileSub:{...type(12),color:C.muted},lightBadge:{backgroundColor:C.sand,borderRadius:12,paddingHorizontal:8,paddingVertical:5},lightBadgeText:{...type(11,600),color:C.ink},
 search:{flexDirection:'row',alignItems:'center',gap:11,backgroundColor:C.paper,borderRadius:25,borderWidth:1,borderColor:C.line,paddingHorizontal:14,minHeight:50},searchInput:{...type(15),color:C.ink,flex:1,minHeight:48,minWidth:0},
 athleteRow:{flexDirection:'row',alignItems:'center',gap:8,borderRadius:20,borderColor:C.line,borderWidth:1,backgroundColor:C.paper,padding:10,minHeight:72},athleteMain:{flex:1,minWidth:0,flexDirection:'row',alignItems:'center',gap:10},follow:{paddingHorizontal:13,minHeight:38,borderRadius:19,backgroundColor:C.ink,alignItems:'center',justifyContent:'center'},followOn:{backgroundColor:C.sand},followText:{...type(11,600),color:C.paper},
 segment:{flexDirection:'row',backgroundColor:C.sand,borderRadius:21,padding:4,gap:3},segmentItem:{flex:1,minHeight:42,borderRadius:18,paddingHorizontal:4,alignItems:'center',justifyContent:'center'},segmentOn:{backgroundColor:C.ink},segmentLabel:{...type(11,500),color:C.muted,textAlign:'center'},
 action:{flexGrow:1,flexBasis:'44%',minWidth:0,minHeight:46,borderRadius:24,borderWidth:1,borderColor:C.dkLine,alignItems:'center',justifyContent:'center',flexDirection:'row',gap:7,paddingHorizontal:9},actionPrimary:{backgroundColor:C.accent,borderColor:C.accent},actionText:{...type(13,600),color:C.paper,flexShrink:1},
});
