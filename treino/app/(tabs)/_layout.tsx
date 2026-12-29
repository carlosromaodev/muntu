import React,{useEffect,useRef,useState} from 'react';
import {View,StyleSheet} from 'react-native';
import {Tabs} from 'expo-router/tabs';
import {usePathname} from 'expo-router';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import Animated,{useAnimatedStyle,useReducedMotion,useSharedValue,withSpring,withTiming} from 'react-native-reanimated';
import {C} from '../../src/theme';
import {TabBar,TABS} from '../../src/TabBar';
import {MapWorkspace} from '../../src/screens/map-workspace';
import {useHomeRunUI} from '../../src/lib/home-run-ui';
export default function TabsLayout(){
 const path=usePathname(),ins=useSafeAreaInsets(),hidden=useHomeRunUI(s=>s.active||s.preparing)&&path==='/inicio';
 const visible=path==='/inicio'||path==='/competir',mode=path==='/competir'?'compete':'home';
 const last=useRef<'home'|'compete'>(mode);if(visible)last.current=mode;
 const [renderMap,setRenderMap]=useState(visible);
 const reduce=useReducedMotion(),dock=useSharedValue(hidden?0:60),mapFade=useSharedValue(visible?1:0);
 useEffect(()=>{if(visible){setRenderMap(true);mapFade.value=reduce?1:withTiming(1,{duration:220});return;}mapFade.value=reduce?0:withTiming(0,{duration:220});const timer=setTimeout(()=>setRenderMap(false),reduce?0:230);return()=>clearTimeout(timer);},[visible,reduce,mapFade]);
 useEffect(()=>{dock.value=reduce?(hidden?0:60):withSpring(hidden?0:60,{stiffness:280,damping:29,mass:.85,overshootClamping:true});},[hidden,reduce]);
 const panel=useAnimatedStyle(()=>({bottom:ins.bottom+dock.value,opacity:mapFade.value}));
 return <View style={{flex:1,backgroundColor:C.ink}}>
  <Tabs tabBar={()=> <TabBar/>} screenOptions={{headerShown:false,animation:'fade',sceneStyle:{backgroundColor:C.paper,borderBottomLeftRadius:24,borderBottomRightRadius:24,overflow:'hidden'}}}>
   {TABS.map(t=><Tabs.Screen key={t.route} name={t.route} options={{title:t.label,...(['inicio','competir'].includes(t.route)?{animation:'none' as const}:t.route==='comunidade'?{animation:'fade' as const}:{})}}/>)}
   <Tabs.Screen name="treinar" options={{href:null}}/>
  </Tabs>
  <Animated.View pointerEvents={visible?'auto':'none'} accessibilityElementsHidden={!visible} importantForAccessibility={visible?'auto':'no-hide-descendants'} style={[s.map,panel,!visible&&!renderMap&&{display:'none'}]}><MapWorkspace mode={last.current} visible={visible}/></Animated.View>
 </View>;
}
const s=StyleSheet.create({map:{position:'absolute',top:0,left:0,right:0,borderBottomLeftRadius:24,borderBottomRightRadius:24,overflow:'hidden',zIndex:5}});
