import {useFrame} from '../responsive';
import {islandWidth,islandHeight,topIslandGap} from '../lib/island-layout';
import React,{useEffect,useState} from 'react';
import {Platform,Keyboard,Pressable,ScrollView,StyleSheet,Text,View,useWindowDimensions} from 'react-native';
import {router} from 'expo-router';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import Animated,{useAnimatedStyle,useReducedMotion,useSharedValue,withSpring,FadeIn} from 'react-native-reanimated';
import {Icon,Mark} from '../brand';
import {C,type} from '../theme';
import {RealMap} from '../realmap';
import type {RealMapProps} from '../realmap.types';
import {LUANDA,toLL,type LL} from '../lib/geo';
import {useMapLocation} from '../lib/map-location';
import {haptic} from '../motion';
import {StatusIsland} from '../status-island';
import {Screen,Lab,Stats,Mini,Note} from '../ui';
import {rotaLen,type Rota} from '../desenhar';
import {km} from '../lib/fmt';
import {DEMO_WORLD,DEMO_CENTER} from '../lib/demo-config';
export function zoneRing(center: LL, metres: number): LL[] {
 const lonScale=111320*Math.max(.05,Math.cos(center.latitude*Math.PI/180));
 return Array.from({length:73},(_,i)=>{const a=i*Math.PI/36;return {latitude:center.latitude+Math.cos(a)*metres/111320,longitude:center.longitude+Math.sin(a)*metres/lonScale};});
}
/** Same map-led surface at every step. Collapse the form without losing state. */
export function GameCreationMap({title='Novo jogo',eyebrow,back,footer,children,map,drawing=false,contextLabel='COMPETIR'}: {
 title?:string;eyebrow?:string;back?:boolean|(()=>void);footer?:React.ReactNode;children:React.ReactNode;map?:RealMapProps;drawing?:boolean;contextLabel?:string;
}) {
 const {width,height}=useFrame(),ins=useSafeAreaInsets(),loc=useMapLocation(!map?.center);
 const [frame,setFrame]=useState(0),[expanded,setExpanded]=useState(true),[keyboard,setKeyboard]=useState(false);
 const reduce=useReducedMotion(),available=frame||height;
 const [measured,setMeasured]=useState(0);
 const openHeight=islandHeight(available,Math.max(160,(measured||240)+96),92,drawing?.49:.66);
 const panelHeight=expanded?(keyboard?Math.max(175,available-60):openHeight):64;
 const targetWidth=islandWidth(width,174+title.length*5,expanded);
 const h=useSharedValue(panelHeight),w=useSharedValue(targetWidth);
 useEffect(()=>{h.value=reduce?panelHeight:withSpring(panelHeight,{damping:26,stiffness:250,mass:.86,overshootClamping:true});w.value=reduce?targetWidth:withSpring(targetWidth,{damping:26,stiffness:250,mass:.86,overshootClamping:true});},[panelHeight,targetWidth,reduce]);
 useEffect(()=>{const a=Keyboard.addListener('keyboardDidShow',()=>{setKeyboard(true);setExpanded(true)}),b=Keyboard.addListener('keyboardDidHide',()=>setKeyboard(false));return()=>{a.remove();b.remove();};},[]);
 const motion=useAnimatedStyle(()=>({height:h.value,width:w.value}));
 const goBack=()=>{haptic('tap');if(typeof back==='function'){back();return;}if(router.canGoBack())router.back();else router.replace(contextLabel==='CORRER'?'/inicio':'/competir');};
 const toggle=()=>{haptic('select');if(expanded)Keyboard.dismiss();setExpanded(v=>!v);};
 const pad=Math.min(available*.65,panelHeight+ins.bottom+10);
 const center=map?.center??(DEMO_WORLD?DEMO_CENTER:loc.center??LUANDA);
 return <Screen bare flush edgeTop scroll={false}><View style={{flex:1,backgroundColor:C.sand}} onLayout={e=>setFrame(e.nativeEvent.layout.height)}>
 <RealMap center={center} zoom={14} bottomPadding={pad} follow={map?.center&&!map.onRegion?map.center:loc.camera} recenterKey={loc.recenterKey} me={map?.me??(DEMO_WORLD?DEMO_CENTER:loc.here)} {...map} height={available} interactive={map?.interactive??true}/>
 <>{drawing?<View pointerEvents="none" style={{position:'absolute',top:(available-pad)/2-13,left:width/2-13,width:26,height:26,borderRadius:13,borderColor:C.accent,borderWidth:2,alignItems:'center',justifyContent:'center'}}><View style={{width:4,height:4,borderRadius:2,backgroundColor:C.accent}}/></View>:null}</>
 <View pointerEvents="box-none" style={{position:'absolute',top:ins.top+topIslandGap(Platform.OS,10),left:16,right:16,alignItems:'center',gap:7}}>
 <StatusIsland label="MUNTU RUN" detail={DEMO_WORLD?'SIMULAÇÃO':contextLabel} />
 <Pressable accessibilityRole="button" accessibilityLabel="Voltar" onPress={goBack} style={s.back}><View style={{transform:[{rotate:'180deg'}]}}><Icon name="chevron" color={C.ink} size={22}/></View></Pressable></View>
 <Animated.View testID="game-creation-island" style={[s.surface,{maxWidth:520,alignSelf:'center',bottom:ins.bottom+10},motion]}>
 <Pressable accessibilityRole="button" accessibilityLabel={expanded?'Recolher opções':'Expandir opções'} accessibilityState={{expanded}} onPress={toggle} style={s.head}>
 <View style={s.glyph}><Mark size={23} color={C.ink}/></View>
 <Animated.View key={title} entering={reduce?undefined:FadeIn.duration(180)} style={{flex:1,minWidth:0,gap:2}}><Text numberOfLines={1} style={{...type(9,600,.07,true),color:C.dkMuted}}>{eyebrow??'NOVO DESAFIO'}</Text><Text numberOfLines={1} style={{...type(18,500),color:C.paper}}>{title}</Text></Animated.View>
 <View style={s.round}><Icon name={expanded?'down':'up'} color={C.paper} size={18}/></View></Pressable>
 <View style={{flex:1}} pointerEvents={expanded?'auto':'none'} accessibilityElementsHidden={!expanded} importantForAccessibility={expanded?'auto':'no-hide-descendants'}>
 <View style={s.body}><ScrollView style={{flex:1}} onContentSizeChange={(_,h)=>setMeasured(h)} contentContainerStyle={{padding:16,gap:15}} nestedScrollEnabled keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator>{children}</ScrollView>
 {footer?<View style={s.footer}>{footer}</View>:null}</View></View></Animated.View></View></Screen>;
}
const s=StyleSheet.create({surface:{position:'absolute',borderRadius:28,backgroundColor:C.ink,overflow:'hidden',padding:8,elevation:10,shadowColor:C.ink,shadowOpacity:.28,shadowRadius:16,shadowOffset:{width:0,height:7}},head:{height:48,flexDirection:'row',alignItems:'center',gap:10,paddingHorizontal:4},glyph:{width:35,height:35,borderRadius:18,backgroundColor:C.accent,alignItems:'center',justifyContent:'center'},round:{width:36,height:36,borderRadius:18,backgroundColor:C.dk2,alignItems:'center',justifyContent:'center'},body:{flex:1,backgroundColor:C.paper,borderRadius:20,overflow:'hidden',marginTop:7},footer:{borderTopWidth:1,borderColor:C.line,padding:10,gap:6,backgroundColor:C.paper},back:{position:'absolute',left:0,top:0,width:44,height:44,borderRadius:22,backgroundColor:C.paper,alignItems:'center',justifyContent:'center',elevation:3}});

/** The actual drawing cursor remains on the full map, not an embedded map tile. */
export function GameRouteEditor({value,onChange,center,title,eyebrow,footer,children}: {value:Rota|null;onChange:(r:Rota|null)=>void;center:LL|null;title:string;eyebrow?:string;footer:React.ReactNode;children?:React.ReactNode}){
 const [aim,setAim]=useState<LL>(center??LUANDA),[mode,setMode]=useState<'partida'|'desenhar'|'pontos'|'meta'>(value?.pontos.length?'desenhar':'partida');
 const pts=value?.pontos??[],must=value?.obrigatorios??[],route=pts.map(toLL),len=rotaLen(pts);
 const update=(p:[number,number][],m:[number,number][]=must)=>onChange(p.length?{nome:value?.nome||'Percurso desenhado',distanciaM:Math.round(rotaLen(p)),pontos:p,obrigatorios:m,local:{nome:value?.local?.nome??'Partida',lat:p[0]![0],lng:p[0]![1]}}:null);
 const add=()=>{haptic('select');const p:[number,number]=[aim.latitude,aim.longitude];if(mode==='partida'){update([p,...pts.slice(1)]);setMode('desenhar');}else if(mode==='pontos'){update([...pts,p],[...must,p]);}else update([...pts,p]);};
 const undo=()=>{haptic('tap');const last=pts[pts.length-1];update(pts.slice(0,-1),last?must.filter(m=>m[0]!==last[0]||m[1]!==last[1]):must);};
 return <GameCreationMap title={title} eyebrow={eyebrow} back footer={footer} drawing map={{center:route[0]??center??LUANDA,zoom:15,route,start:route[0]??null,me:center,onRegion:setAim}}>
 <Lab>Arrasta o mapa para mover a mira</Lab>
 <View style={{flexDirection:'row',flexWrap:'wrap',gap:6}}>{([['partida','flag','Partida'],['desenhar','pencil','Traçar'],['pontos','target','Pontos'],['meta','crown','Meta']] as const).map(([id,ic,t])=><Pressable key={id} accessibilityRole="button" accessibilityLabel={t} accessibilityState={{selected:mode===id}} onPress={()=>{haptic('select');setMode(id)}} style={{flexBasis:'23%',flexGrow:1,minHeight:44,borderRadius:14,backgroundColor:mode===id?C.ink:C.sand,alignItems:'center',justifyContent:'center',gap:2}}><Icon name={ic} color={mode===id?C.paper:C.ink} size={17}/><Text style={{...type(10,500),color:mode===id?C.paper:C.ink}}>{t}</Text></Pressable>)}</View>
 <View style={{flexDirection:'row',gap:8,alignItems:'center'}}><Pressable onPress={add} accessibilityRole="button" style={{flex:1,minHeight:48,borderRadius:24,backgroundColor:C.accent,alignItems:'center',justifyContent:'center'}}><Text style={{...type(14,600),color:C.ink}}>{mode==='partida'?'Marcar partida':mode==='desenhar'?'Juntar ponto':mode==='pontos'?'Ponto obrigatório':'Marcar meta'}</Text></Pressable><Mini label="Desfazer" onPress={()=>{if(pts.length)undo()}}/></View>
 <Stats items={[[km(len,1)+' km','Distância'],[String(pts.length),'Pontos'],[String(must.length),'Obrigatórios']]}/>
 {children}
 </GameCreationMap>;
}
