import React,{useEffect} from 'react';
import {Text,View} from 'react-native';
import Animated,{useAnimatedStyle,useReducedMotion,useSharedValue,withSpring} from 'react-native-reanimated';
import {C,type} from '../theme';
import {Mark} from '../brand';
import type {GroupPerson} from '../lib/home-group';
export type GroupVisual={stage:'preparar'|'convidar'|'aceite'|'ligado';people:GroupPerson[];demo?:boolean;label:string};
export function initials(name:string){
 const names=name.trim().split(/\s+/).filter(Boolean);
 return (names.length>1?(names[0]![0]??'')+(names[names.length-1]![0]??''):(names[0]?.slice(0,2)??'·')).toUpperCase();
}
export function InitialBadge({person,size=36,green=false}:{person:GroupPerson;size?:number;green?:boolean}){
 const reduce=useReducedMotion(),anim=useSharedValue(reduce?1:.6);
 useEffect(()=>{anim.value=reduce?1:withSpring(1,{stiffness:260,damping:18,mass:.72});},[reduce,anim,person.id]);
 const motion=useAnimatedStyle(()=>({transform:[{scale:anim.value}],opacity:Math.min(1,anim.value)}));
 return <Animated.View testID={'group-initial-'+person.id} accessibilityLabel={person.nome} style={[{width:size,height:size,borderRadius:size/2,backgroundColor:person.cor||C.dk3,borderWidth:2,borderColor:green?C.okDk:'#f8dfb2aa',alignItems:'center',justifyContent:'center'},motion]}><Text style={{...type(Math.round(size*.31),600),color:C.paper}}>{initials(person.nome)}</Text></Animated.View>;
}
export function GroupAvatars({people,green}:{people:GroupPerson[];green:boolean}){
 return <View style={{flexDirection:'row',alignItems:'center',flexShrink:0,gap:3}}>
  <View style={{width:27,height:27,borderRadius:14,backgroundColor:'#ffffff20',alignItems:'center',justifyContent:'center'}}><Mark size={18} color={C.paper}/></View>
  {people.slice(0,2).map((p,i)=><View key={p.id} style={{marginLeft:i?-9:1}}><InitialBadge person={p} size={32} green={green}/></View>)}
 </View>;
}
