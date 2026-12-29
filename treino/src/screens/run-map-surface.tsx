import {IDLE_ISLAND_SURFACE,topIslandGap} from '../lib/island-layout';
import React,{useEffect,useState} from 'react';
import {Platform,Pressable,ScrollView,StyleSheet,Text,View,useWindowDimensions} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import Animated,{useAnimatedStyle,useReducedMotion,useSharedValue,withSpring} from 'react-native-reanimated';
import {Screen,Lab} from '../ui';
import {C,type} from '../theme';
import {Icon,Mark} from '../brand';
import {RealMap} from '../realmap';
import type {RealMapProps} from '../realmap.types';
import {LiveDot} from '../activity';
import {haptic} from '../motion';
import {GameCreationMap} from './game-creation-map';

export function RunMapPage({title,eyebrow,map,footer,back=true,children}:{title:string;eyebrow?:string;map?:RealMapProps;footer?:React.ReactNode;back?:boolean|(()=>void);children:React.ReactNode}){
 return map?<GameCreationMap title={title} eyebrow={eyebrow} map={map} footer={footer} back={back} contextLabel="CORRER">{children}</GameCreationMap>:<Screen title={title} eyebrow={eyebrow} footer={footer} back={back}>{children}</Screen>;
}
/** Only the visual shell changes. All tracker ownership, GPS subscriptions,
 * pause/resume/save and race state remain in the calling recorder. */
export function LiveRunMap({title,detail,map,paused=false,footer,children}:{
 title:string;detail:string;map:RealMapProps;paused?:boolean;footer:React.ReactNode;children:React.ReactNode;
}){
 const {height,width}=useWindowDimensions(),ins=useSafeAreaInsets(),[frame,setFrame]=useState(0),[controlsH,setControlsH]=useState(70),[expanded,setExpanded]=useState(true);
 const available=frame||height;
 const collapsed=Math.min(available*.58,controlsH+68);
 const open=Math.min(available-80,Math.max(collapsed+100,available*.63));
 const target=expanded?open:collapsed,reduce=useReducedMotion(),h=useSharedValue(target);
 useEffect(()=>{h.value=reduce?target:withSpring(target,{stiffness:245,damping:28,mass:.88,overshootClamping:true})},[target,reduce]);
 const animated=useAnimatedStyle(()=>({height:h.value}));
 return <Screen dark bare flush edgeTop scroll={false}><View style={{flex:1,backgroundColor:C.ink}} onLayout={e=>setFrame(e.nativeEvent.layout.height)}>
  <RealMap {...map} dark height={available} bottomPadding={Math.min(available*.65,target+ins.bottom+10)} interactive={true}/>
  <View pointerEvents="none" style={[s.top,{top:ins.top+topIslandGap(Platform.OS,12)}]}><View style={s.live}><LiveDot color={paused?C.warnDk:C.accent}/><View style={{flex:1,minWidth:0}}><Text style={{...type(14,600),color:C.paper}} numberOfLines={1}>{title}</Text><Text style={{...type(10,500),color:C.dkMuted}} numberOfLines={1}>{detail}</Text></View><Mark size={24} color={C.accent}/></View></View>
  <Animated.View testID="live-run-command-island" style={[s.island,{width:Math.min(width-28,600),bottom:ins.bottom+10},animated]}>
   <Pressable accessibilityRole="button" accessibilityLabel={expanded?'Recolher métricas':'Expandir métricas'} accessibilityState={{expanded}} onPress={()=>{haptic('tap');setExpanded(v=>!v)}} style={s.head}><Lab color={C.dkMuted}>{paused?'EM PAUSA':'CORRIDA AO VIVO'}</Lab><View style={{flex:1}}/><Icon name={expanded?'down':'up'} color={C.paper} size={18}/></Pressable>
   <ScrollView style={{flex:1}} contentContainerStyle={{gap:10,paddingHorizontal:7,paddingBottom:7}} pointerEvents={expanded?'auto':'none'} accessibilityElementsHidden={!expanded} importantForAccessibility={expanded?'auto':'no-hide-descendants'} showsVerticalScrollIndicator={false}>{children}</ScrollView>
   <View style={s.footer} onLayout={e=>setControlsH(Math.ceil(e.nativeEvent.layout.height))}>{footer}</View>
  </Animated.View>
 </View></Screen>;
}
const s=StyleSheet.create({top:{position:'absolute',top:12,left:16,right:16,alignItems:'center'},live:{flexDirection:'row',alignItems:'center',gap:9,backgroundColor:IDLE_ISLAND_SURFACE,borderWidth:0,borderRadius:26,minHeight:48,maxWidth:340,width:'90%',paddingHorizontal:12},island:{position:'absolute',alignSelf:'center',borderRadius:29,backgroundColor:C.ink,borderColor:C.dkLine,borderWidth:1,padding:8,overflow:'hidden',elevation:9,shadowColor:C.ink,shadowOpacity:.25,shadowRadius:16,shadowOffset:{width:0,height:5}},head:{flexDirection:'row',alignItems:'center',paddingHorizontal:10,height:36},footer:{gap:7,borderTopWidth:1,borderColor:C.dkLine,paddingTop:7}});
