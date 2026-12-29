import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {topIslandGap} from '../lib/island-layout';
import {useFrame} from '../responsive';
import React,{useEffect,useRef,useState} from 'react';
import {Platform,View,StyleSheet,useWindowDimensions,Text,AppState} from 'react-native';
import Animated,{FadeIn,useAnimatedStyle,useReducedMotion,useSharedValue,withSpring} from 'react-native-reanimated';
import {router,useGlobalSearchParams} from 'expo-router';
import {Screen} from '../ui';
import {C,type} from '../theme';
import {DEMO_WORLD,DEMO_CENTER} from '../lib/demo-config';
import {DEMO_TERRITORY,demoRunners} from '../lib/demo-world';
import {RealMap} from '../realmap';
import {useMapLocation} from '../lib/map-location';
import {useHomeRunUI} from '../lib/home-run-ui';
import {useHomeScene} from './home';
import {useCompeteScene} from './compete-map';
import {NoticeIsland} from './home-notice-island';
const demoEpoch=Date.now();
const spring={stiffness:250,damping:27,mass:.9,overshootClamping:true};
/** One map and two persistent surfaces. Tabs change context, never the WebView. */
export function MapWorkspace({mode,visible}:{mode:'home'|'compete';visible:boolean}){
 const {width,height}=useFrame(),ins=useSafeAreaInsets(),[frameHeight,setFrameHeight]=useState(0);
 const activeRun=useHomeRunUI(s=>s.active);
 const loc=useMapLocation(visible&&!activeRun);
 const home=useHomeScene(visible&&mode==='home',loc,frameHeight,Math.min(width,640),height,visible);
 const compete=useCompeteScene(visible&&mode==='compete',loc,frameHeight,width,height);
 const params=useGlobalSearchParams<{convite?:string;painel?:string}>(),seenInvite=useRef<string|null>(null),seenPanel=useRef<string|null>(null);
 useEffect(()=>{if(!params.convite){seenInvite.current=null;return;}if(visible&&mode==='compete'&&params.convite!==seenInvite.current&&/^[0-9a-f-]{36}$/i.test(params.convite)){seenInvite.current=params.convite;compete.openInvite(params.convite);}},[params.convite,visible,mode]);
 useEffect(()=>{if(!params.painel){seenPanel.current=null;return;}if(visible&&mode==='compete'&&params.painel!==seenPanel.current){seenPanel.current=params.painel;if(params.painel==='convites')compete.showInvites();else if(params.painel==='jogos')compete.catalog();}},[params.painel,visible,mode]);
 const scene=mode==='home'?home:compete;
 // Keep the geographic viewport through a context change. Only GPS recenter,
 // a selected point, or live activity can request a camera movement.
 const focus=scene.map.follow;
 const isExplicit=mode==='compete'&&focus!==null&&focus!==undefined&&(focus.latitude!==loc.camera?.latitude||focus.longitude!==loc.camera?.longitude);
 const [recenter,setRecenter]=useState<typeof loc.camera>(null);
 useEffect(()=>{setRecenter(loc.camera);},[loc.recenterKey]);
 useEffect(()=>{if(isExplicit||scene.running||scene.map.fit?.length)setRecenter(null);},[isExplicit,scene.running,scene.map.fit?.length]);
 const [demoTime,setDemoTime]=useState(0);
 useEffect(()=>{if(!DEMO_WORLD||!visible)return;setDemoTime((Date.now()-demoEpoch)/1000);const timer=setInterval(()=>{if(AppState.currentState==='active')setDemoTime((Date.now()-demoEpoch)/1000);},1800);return()=>clearInterval(timer);},[visible]);
 const sample=DEMO_WORLD?demoRunners(demoTime):[];
 const map={...scene.map,follow:scene.running||isExplicit?focus:scene.map.fit?null:recenter,...(DEMO_WORLD?{center:DEMO_CENTER,zoom:15.1,territory:DEMO_TERRITORY,peers:[...sample,...(scene.map.peers??[])],onPeer:(id:string)=>router.push(('/atleta?id='+id)as never)}:{})};
 const reduce=useReducedMotion(),w=useSharedValue(scene.width),h=useSharedValue(scene.height),r=useSharedValue(scene.radius);
 useEffect(()=>{w.value=reduce?scene.width:withSpring(scene.width,spring);h.value=reduce?scene.height:withSpring(scene.height,spring);r.value=reduce?scene.radius:withSpring(scene.radius,spring);},[scene.width,scene.height,scene.radius,reduce]);
 const surface=useAnimatedStyle(()=>({width:w.value,height:h.value,borderRadius:r.value}));
 const notice=mode==='home'?home.notice:{...home.notice,...compete.notice,group:null,visual:null,onOpenGroup:undefined,onShareGroup:undefined,running:false};
 return <Screen dark={scene.running} bare flush edgeTop scroll={false}><View testID={mode==='home'?'home-map-frame':'compete-map-frame'} style={s.frame} onLayout={e=>setFrameHeight(e.nativeEvent.layout.height)}>
  <RealMap {...map}/>
  <View pointerEvents="box-none" style={[s.top,{top:ins.top+topIslandGap(Platform.OS,12)}]}>
   <NoticeIsland {...notice} onOpenInvite={id=>{compete.openInvite(id);router.navigate("/competir");}}/>
   <Animated.View key={mode+'-location'} entering={reduce?undefined:FadeIn.duration(160)} pointerEvents="box-none" style={{gap:8}}>{scene.top}{DEMO_WORLD?<View testID="demo-map-label" style={s.demo}><View style={s.live}/><Text style={{...type(10,600),color:C.ink}}>SIMULAÇÃO · {sample.length} CORREDORES</Text></View>:null}</Animated.View>
  </View>
  <View pointerEvents="box-none" style={s.bottom}>
   {scene.utility}
   <Animated.View testID={mode==='home'?'home-command-island':'compete-command-island'} style={[s.island,surface]}>
    <Animated.View key={mode} entering={reduce?undefined:FadeIn.duration(210)} style={StyleSheet.absoluteFill}>{scene.content}</Animated.View>
   </Animated.View>
  </View>
 </View></Screen>;
}
const s=StyleSheet.create({demo:{alignSelf:'center',flexDirection:'row',alignItems:'center',gap:6,backgroundColor:C.paper,borderWidth:1,borderColor:C.line,borderRadius:18,paddingHorizontal:10,minHeight:25},live:{width:7,height:7,borderRadius:4,backgroundColor:C.accent},frame:{flex:1,backgroundColor:C.sand},top:{position:'absolute',top:12,left:16,right:16,gap:8},bottom:{position:'absolute',bottom:23,left:16,right:16,gap:10,alignItems:'center'},island:{alignSelf:'center',backgroundColor:C.ink,overflow:'hidden',elevation:8,shadowColor:C.ink,shadowOpacity:.24,shadowRadius:16,shadowOffset:{width:0,height:6}}});
