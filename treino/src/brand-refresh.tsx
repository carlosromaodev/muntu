import React,{useCallback,useEffect,useState} from 'react';
import {RefreshControl,View,StyleSheet} from 'react-native';
import Animated,{cancelAnimation,useAnimatedStyle,useReducedMotion,useSharedValue,withRepeat,withTiming,Easing} from 'react-native-reanimated';
import {Mark} from './brand';
import {C} from './theme';
import {refreshFocusedQueries} from './lib/query';
/** Native gesture and accessibility remain intact; display the actual mark
 * instead of the OS's default circular progress symbol. */
export function useBrandRefresh(reload:()=>Promise<unknown>=refreshFocusedQueries){
 const [refreshing,setRefreshing]=useState(false);
 const refresh=useCallback(async()=>{if(refreshing)return;setRefreshing(true);try{await Promise.allSettled([reload(),new Promise(resolve=>setTimeout(resolve,360))]);}finally{setRefreshing(false);}},[reload,refreshing]);
 return {refreshing,control:<RefreshControl refreshing={refreshing} onRefresh={()=>void refresh()} tintColor="transparent" colors={['transparent']} progressBackgroundColor="transparent" progressViewOffset={10}/>,indicator:<BrandRefreshIndicator active={refreshing}/>};
}
function BrandRefreshIndicator({active}:{active:boolean}){
 const angle=useSharedValue(0),reduce=useReducedMotion();
 useEffect(()=>{if(active&&!reduce){angle.value=withRepeat(withTiming(360,{duration:1100,easing:Easing.linear}),-1,false);}else{cancelAnimation(angle);angle.value=0;}return()=>cancelAnimation(angle);},[active,reduce,angle]);
 const motion=useAnimatedStyle(()=>({transform:[{rotate:angle.value+'deg'}]}));
 if(!active)return null;
 return <View pointerEvents="none" accessibilityRole="progressbar" accessibilityLabel="A atualizar MUNTU RUN" style={s.position}><View style={s.pill}><Animated.View style={motion}><Mark size={25} color={C.accent}/></Animated.View></View></View>;
}
const s=StyleSheet.create({position:{position:'absolute',top:8,left:0,right:0,alignItems:'center',zIndex:15},pill:{width:44,height:44,borderRadius:22,backgroundColor:C.paper,borderWidth:1,borderColor:C.line,justifyContent:'center',alignItems:'center',elevation:3}});
