import {useFrame} from '../responsive';
import {islandWidth} from '../lib/island-layout';
import React,{useState,useEffect} from 'react';
import {Pressable,Text,View,StyleSheet} from 'react-native';
import Animated,{FadeInDown,useReducedMotion,useSharedValue,useAnimatedStyle,withSpring} from 'react-native-reanimated';
import {router} from 'expo-router';
import {Icon,Mark,type IconName} from '../brand';
import {C,type} from '../theme';
import {Face,Loading,Problem} from '../ui';
import {useApi} from '../lib/query';
import {FeedCard,type FeedEntry} from './community-feed';
import {DEMO_WORLD} from '../lib/demo-config';
import {shareText} from '../kit';
const text=(size:number,weight:400|500|600=400,color:string=C.ink)=>({...type(size,weight),color});
const count=(n:unknown)=>typeof n==='number'&&Number.isFinite(n)?n.toLocaleString('pt-PT'):'—';
export function GroupSocialHeader({g,member,title=false,description=true}:{g:any;member:boolean;title?:boolean;description?:boolean}){
 const people=Array.isArray(g.rostos)?g.rostos.slice(0,4):[];
 return <View testID="group-identity" style={s.identity}>
  <View style={s.row}><View style={s.signature}><Mark size={23} color={C.paper}/></View><View style={{flex:1,minWidth:0,gap:3}}>{title?<Text style={[text(22,600),{lineHeight:25}]} numberOfLines={2}>{g.nome}</Text>:<Text style={text(10,600,C.earth)}>{DEMO_WORLD?'COMUNIDADE · SIMULAÇÃO':'COMUNIDADE DE CORRIDA'}</Text>}<Text style={text(11,400,C.muted)} numberOfLines={1}>{[g.base,g.cidade].filter(Boolean).join(' · ')||'MUNTU RUN'}</Text></View><View style={s.state}><Icon name={member?'check':g.privado?'lock':'community'} size={14} color={member?C.ok:C.earth}/><Text style={text(11,600,member?C.ok:C.earth)}>{member?'Membro':g.privado?'Privado':'Comunidade'}</Text></View></View>
  {description&&g.descricao?<Text style={[text(14,400),{lineHeight:20}]}>{g.descricao}</Text>:null}
  <View style={s.info}><Pressable accessibilityRole="button" accessibilityLabel="Membros do grupo" disabled={!member} onPress={()=>router.push(('/grupo-membros?id='+g.id)as never)} style={[s.row,{flex:1,minWidth:0,gap:7}]}>
    {people.length?<View style={{flexDirection:'row'}}>{people.map((p:any,i:number)=><View key={p.id??i} style={{marginLeft:i?-10:0,borderRadius:20,padding:2,backgroundColor:C.paper}}><Face name={p.nome} color={p.cor} uri={p.foto} size={28}/></View>)}</View>:null}
    <View style={{flex:1,minWidth:0,gap:2}}><Text style={text(14,600)} numberOfLines={1}>{count(g.membros)} membros</Text><View style={{flexDirection:'row',alignItems:'center',gap:5}}><View style={{width:7,height:7,borderRadius:4,backgroundColor:C.ok}}/><Text style={text(11,400,C.muted)} numberOfLines={1}>{count(g.online)} correram hoje</Text></View></View>
   </Pressable>{!g.privado?<Pressable accessibilityRole="button" accessibilityLabel="Partilhar perfil do grupo" onPress={()=>shareText(g.nome+' · MUNTU RUN\nmuntu-treinos://grupo?id='+encodeURIComponent(g.id))} style={s.round}><Icon name="share" size={19} color={C.ink}/></Pressable>:null}</View>
 </View>;
}
export function GroupWall({id,name}:{id:string;name:string}){
 const posts=useApi<FeedEntry[]>('/grupos/'+encodeURIComponent(id)+'/publicacoes'),me=useApi<any>('/eu');
 const [sort,setSort]=useState<'recentes'|'principais'>('recentes'),reduce=useReducedMotion();
 const entries=Array.isArray(posts.data)?posts.data.slice():[];
 entries.sort((a,b)=>sort==='principais'?((b.aplausos?.total??0)+(b.comentarios??0)*2)-((a.aplausos?.total??0)+(a.comentarios??0)*2)||Date.parse(b.em??'')-Date.parse(a.em??''):Date.parse(b.em??'')-Date.parse(a.em??''));
 const compose=(kind?:string)=>router.push(('/publicar?grupo='+encodeURIComponent(id)+'&tipo='+(kind??'texto')) as never);
 return <Animated.View testID="group-wall" entering={reduce?undefined:FadeInDown.duration(180)} style={{gap:8}}>
  <View style={s.composer}><Pressable accessibilityRole="button" accessibilityLabel={'Publicar em '+name} onPress={()=>compose()} style={[s.row,{gap:10}]}><Face name={me.data?.nome??'Tu'} uri={me.data?.foto} color={me.data?.cor} size={40}/><Text style={[text(15,400,C.muted),{flex:1}]} numberOfLines={2}>Publicar em {name}…</Text><View style={s.publish}><Icon name="plus" size={22} color={C.paper}/></View></Pressable>
   <View style={{flexDirection:'row',gap:5,marginLeft:3,marginTop:5}}>{([{kind:'foto',icon:'image',label:'Foto'},{kind:'video',icon:'video',label:'Vídeo'},{kind:'corrida',icon:'run',label:'Corrida'}]as const).map(item=><Pressable key={item.kind} accessibilityRole="button" accessibilityLabel={'Publicar '+item.label+' no grupo'} onPress={()=>compose(item.kind)} style={s.shortcut}><Icon name={item.icon} size={16} color={C.earth}/><Text style={text(12,500)}>{item.label}</Text></Pressable>)}</View>
  </View>
  <View style={[s.row,{justifyContent:'space-between'}]}><View style={{flex:1,minWidth:0}}><Text style={text(18,600)}>Publicações</Text><Text style={text(11,400,C.muted)}>Mural dos membros</Text></View><Pressable accessibilityRole="button" accessibilityLabel={'Ordenar: '+(sort==='recentes'?'Recentes':'Principais')} onPress={()=>setSort(s=>s==='recentes'?'principais':'recentes')} style={s.sort}><Text style={text(12,500)}>{sort==='recentes'?'Recentes':'Principais'}</Text><Icon name="down" size={15} color={C.ink}/></Pressable></View>
  {posts.error?<Problem error={posts.error} onRetry={posts.reload}/>:!posts.data&&posts.loading?<Loading/>:!entries.length?<View style={{alignItems:'center',padding:20,gap:6}}><Icon name="message" color={C.earth} size={24}/><Text style={text(16,600)}>A primeira partilha é tua</Text><Text style={text(12,400,C.muted)}>Conta como foi a corrida ou combina o próximo treino.</Text></View>:entries.map(post=><FeedCard key={post.id} entry={post} post flat/>)}
 </Animated.View>
}
export function GroupDock({tab,onTab,id,unread}:{tab:number;onTab:(v:number)=>void;id:string;unread?:number}){
 const {width}=useFrame(),reduce=useReducedMotion();const target=islandWidth(width,tab===1?340:292);const w=useSharedValue(target);
 useEffect(()=>{w.value=reduce?target:withSpring(target,{stiffness:260,damping:28,mass:.85,overshootClamping:true});},[target,reduce]);const size=useAnimatedStyle(()=>({width:w.value}));
 const items:{label:string;icon:IconName|'mark';active?:boolean;onPress:()=>void}[]=[
  {label:'Mural',icon:'mark',active:tab===0,onPress:()=>onTab(0)},
  {label:'Chat',icon:'message',onPress:()=>router.push(('/grupo-chat?id='+id)as never)},
  {label:'Gestão',icon:'settings',active:tab===1,onPress:()=>onTab(1)},
  {label:'Publicar',icon:'plus',onPress:()=>router.push(('/publicar?grupo='+id+'&tipo=texto')as never)}
 ];
 return <Animated.View testID="group-community-island" style={[s.dock,size]}>{items.map(item=><Pressable key={item.label} accessibilityRole="button" accessibilityLabel={item.label==='Chat'?'Chat do grupo':item.label} accessibilityState={{selected:!!item.active}} onPress={item.onPress} style={[s.dockItem,item.active&&{backgroundColor:C.earth}]}><View>{item.icon==='mark'?<Mark size={20} color={item.active?C.paper:C.accent}/>:<Icon name={item.icon} color={item.active?C.paper:item.icon==='plus'?C.accent:C.dkMuted} size={21}/>}
 {item.label==='Chat'&&unread? <View style={{position:'absolute',right:-6,top:-4,minWidth:14,height:14,borderRadius:7,backgroundColor:C.accent,alignItems:'center',justifyContent:'center',paddingHorizontal:2}}><Text style={text(8,600,C.paper)}>{unread>99?'99+':unread}</Text></View>:null}</View><Text numberOfLines={1} style={text(11,item.active?600:400,item.active?C.paper:C.dkMuted)}>{item.label}</Text></Pressable>)}</Animated.View>
}
const s=StyleSheet.create({
 dock:{alignSelf:'center',backgroundColor:C.ink,borderRadius:34,padding:6,flexDirection:'row',gap:3,elevation:8,shadowColor:C.ink,shadowRadius:11,shadowOpacity:.2,shadowOffset:{width:0,height:4}},dockItem:{flex:1,minWidth:0,height:53,borderRadius:26,alignItems:'center',justifyContent:'center',gap:4},
 identity:{gap:9,paddingBottom:9,borderBottomWidth:1,borderBottomColor:C.line},row:{flexDirection:'row',alignItems:'center',gap:8},signature:{width:39,height:39,borderRadius:14,backgroundColor:C.ink,alignItems:'center',justifyContent:'center'},state:{flexDirection:'row',alignItems:'center',gap:4,paddingHorizontal:8,paddingVertical:7,borderRadius:17,backgroundColor:C.sand},info:{flexDirection:'row',alignItems:'center',gap:8},round:{width:40,height:40,borderRadius:20,borderWidth:1,borderColor:C.line,alignItems:'center',justifyContent:'center'},
 composer:{padding:9,borderRadius:18,backgroundColor:C.paper,borderWidth:1,borderColor:C.line,gap:2},publish:{width:37,height:37,borderRadius:19,backgroundColor:C.accent,alignItems:'center',justifyContent:'center'},shortcut:{flex:1,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:5,minHeight:34,borderRadius:17,backgroundColor:C.sand},sort:{flexDirection:'row',alignItems:'center',gap:6,backgroundColor:C.sand,borderRadius:17,minHeight:36,paddingHorizontal:11}
});
