import React,{useEffect} from 'react';
import {View,Text,StyleSheet,Pressable,useWindowDimensions} from 'react-native';
import Animated,{useSharedValue,useAnimatedStyle,withSpring,withTiming,useReducedMotion} from 'react-native-reanimated';
import {C,type} from './theme';
import {Icon,Mark,type IconName} from './brand';
import {useInteractionStatus,feedbackTone,clearStatus} from './lib/interaction-status';
import {DEMO_WORLD} from './lib/demo-config';
const spring={stiffness:265,damping:28,mass:.85,overshootClamping:true};
/** Compact when idle; semantic, measured and interruptible on a confirmed action. */
export function StatusIsland({label='MUNTU RUN',detail,icon='bell',onPress,onlyActive=false,width:widthProp}:{label?:string;detail?:string;icon?:IconName;onPress?:()=>void;onlyActive?:boolean;width?:number}){
 const status=useInteractionStatus(s=>s.current),{width:win}=useWindowDimensions(),width=Math.min(widthProp??win,640),reduce=useReducedMotion();
 const tone=status?feedbackTone[status.phase]:null,max=Math.min(width-32,402);
 const title=status?.title??label,sub=status?(DEMO_WORLD?'SIMULAÇÃO':tone?.label):detail;
 const target=Math.min(max,Math.max(status?224:142,94+Math.max(title.length*7.2,(sub?.length??0)*5.3))),height=sub?54:44;
 const w=useSharedValue(target),h=useSharedValue(height),bg=useSharedValue(tone?.bg??C.ink),line=useSharedValue(tone?.line??C.dkLine);
 useEffect(()=>{w.value=reduce?target:withSpring(target,spring);h.value=reduce?height:withSpring(height,spring);bg.value=reduce?(tone?.bg??C.ink):withTiming(tone?.bg??C.ink,{duration:220});line.value=reduce?(tone?.line??C.dkLine):withTiming(tone?.line??C.dkLine,{duration:220});},[target,height,tone?.bg,tone?.line,reduce]);
 const style=useAnimatedStyle(()=>({width:w.value,height:h.value,borderRadius:h.value/2,backgroundColor:bg.value,borderColor:line.value}));
 if(onlyActive&&!status)return null;
 return <Animated.View testID="action-status-island" accessibilityLiveRegion="polite" style={[s.surface,style]}><Pressable accessibilityRole="button" accessibilityLabel={title+(sub?', '+sub:'')} onPress={()=>{if(status&&status.phase!=='waiting')clearStatus(status.id);else onPress?.();}} style={s.row}>
 <View style={[s.glyph,{backgroundColor:tone?.accent??C.accent}]}>{status?<Icon name={tone!.icon} size={19} color={C.ink}/>:icon==='bell'?<Mark size={21} color={C.ink}/>:<Icon name={icon} color={C.ink} size={18}/>}</View>
 <View style={{flex:1,minWidth:0,gap:2}}>{sub?<Text style={{...type(9,600),color:tone?.accent??C.dkMuted}} numberOfLines={1}>{sub.toUpperCase()}</Text>:null}<Text style={{...type(13,500),color:C.paper}} numberOfLines={1}>{title}</Text></View>
 {status?.phase==='waiting'?<Icon name="clock" size={18} color={tone?.accent??C.dkMuted}/>:<Icon name={status?'close':'down'} size={18} color={tone?.accent??C.dkMuted}/>}
 </Pressable></Animated.View>;
}
const s=StyleSheet.create({surface:{alignSelf:'center',overflow:'hidden',borderWidth:1,elevation:4,shadowColor:C.ink,shadowRadius:9,shadowOpacity:.2,shadowOffset:{width:0,height:3}},row:{flex:1,flexDirection:'row',alignItems:'center',gap:8,paddingHorizontal:8},glyph:{width:34,height:34,borderRadius:17,alignItems:'center',justifyContent:'center'}});
