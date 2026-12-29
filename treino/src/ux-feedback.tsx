import React,{useEffect,useState} from 'react';
import {Text,View} from 'react-native';
import Animated,{cancelAnimation,useAnimatedStyle,useReducedMotion,useSharedValue,withRepeat,withTiming,withSequence,Easing} from 'react-native-reanimated';
import {Mark} from './brand';
import {C,type} from './theme';
import {waitState} from './lib/ux-rules';
export function useElapsed(active:boolean,startedAt?:number|null){
 const [elapsed,setElapsed]=useState(0);
 useEffect(()=>{if(!active){setElapsed(0);return;}const origin=startedAt??Date.now();const update=()=>setElapsed(Date.now()-origin);update();const timer=setInterval(update,250);return()=>clearInterval(timer);},[active,startedAt]);return elapsed;
}
export function WorkFeedback({label='A carregar',dark=false,variant='skeleton',startedAt,deadlineMs}:{label?:string;dark?:boolean;variant?:'skeleton'|'work';startedAt?:number|null;deadlineMs?:number}){
 const elapsed=useElapsed(true,startedAt),stage=waitState(elapsed),reduced=useReducedMotion(),pulse=useSharedValue(1),rotation=useSharedValue(0);
 useEffect(()=>{if(!reduced){pulse.value=withRepeat(withSequence(withTiming(.55,{duration:700}),withTiming(1,{duration:700})),-1);rotation.value=withRepeat(withTiming(360,{duration:1300,easing:Easing.linear}),-1);}return()=>{cancelAnimation(pulse);cancelAnimation(rotation);};},[reduced,pulse,rotation]);
 const fade=useAnimatedStyle(()=>({opacity:pulse.value})),spin=useAnimatedStyle(()=>({transform:[{rotate:rotation.value+'deg'}]}));
 const fg=dark?C.dkMuted:C.muted,bg=dark?C.dk2:C.sand,bar=dark?C.dk3:C.lineStrong;
 const remaining=deadlineMs==null?null:Math.max(0,Math.ceil((deadlineMs-elapsed)/1000));
 return <View accessibilityRole="progressbar" accessibilityLabel={label} style={{gap:12,paddingVertical:8,minHeight:variant==='skeleton'?124:45}}>
  {variant==='skeleton'&&stage!=='immediate'?<Animated.View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[{gap:10},fade]}>
   {[0,1,2].map(i=><View key={i} style={{minHeight:52,gap:10,flexDirection:'row',alignItems:'center',padding:10,borderRadius:17,backgroundColor:bg}}><View style={{width:36,height:36,borderRadius:18,backgroundColor:bar}}/><View style={{flex:1,gap:9}}><View style={{width:i===1?'55%':'75%',height:11,borderRadius:6,backgroundColor:bar}}/><View style={{width:'44%',height:8,borderRadius:4,backgroundColor:bar}}/></View></View>)}
  </Animated.View>:null}
  {stage==='working'||stage==='long'||variant==='work'?<View style={{flexDirection:'row',alignItems:'center',gap:10,padding:10,borderRadius:17,backgroundColor:bg}}><Animated.View style={spin}><Mark size={22} color={C.accent}/></Animated.View><View style={{flex:1,gap:2}}><Text accessibilityLiveRegion="polite" style={{...type(13,500),color:dark?C.paper:C.ink}}>{label}</Text><Text style={{...type(11),color:fg}}>{stage==='long'?remaining!==null?remaining>0?'A aguardar resposta · limite em '+remaining+' s':'A ligação está a demorar.':Math.floor(elapsed/1000)+' s · ainda sem confirmação':remaining!==null?'Limite de espera: '+remaining+' s':'O pedido está em curso.'}</Text></View></View>:null}
 </View>;
}
/** Exact phases, no invented progress or ETA. */
export function WorkSteps({steps,active,dark=false}:{steps:string[];active:number;dark?:boolean}){
 return <View accessibilityRole="progressbar" accessibilityLabel={steps[active]??'Concluído'} accessibilityValue={{min:0,max:steps.length,now:Math.min(active,steps.length)}} style={{gap:9,padding:12,borderRadius:20,backgroundColor:dark?C.dk2:C.sand}}>
 {steps.map((label,i)=><View key={label} style={{flexDirection:'row',gap:9,alignItems:'center'}}><View style={{width:24,height:24,borderRadius:12,backgroundColor:i<active?C.ok:i===active?C.accent:dark?C.dk3:C.lineStrong,alignItems:'center',justifyContent:'center'}}><Text style={{...type(11,600),color:i<=active?C.paper:dark?C.dkMuted:C.muted}}>{i<active?'✓':i+1}</Text></View><Text style={{...type(13,i===active?600:400),color:dark?C.paper:C.ink,flex:1}}>{label}</Text></View>)}
 </View>;
}
