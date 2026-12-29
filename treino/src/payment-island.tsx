import React,{createContext,useCallback,useEffect,useRef,useState} from 'react';
import Animated,{interpolate,useAnimatedStyle,useReducedMotion,useSharedValue,withSpring} from 'react-native-reanimated';
export type IslandPayment={width:number;height:number;bg:string;line:string;content:React.ReactNode};
type Update=(owner:string,payment:IslandPayment|null)=>void;
export const PaymentIslandContext=createContext<Update|null>(null);
export const islandMorphSpring={stiffness:280,damping:30,mass:.85,overshootClamping:true};
/** A stable host accepts payment content without opening or replacing a screen. */
export function usePaymentIslandHost(){
 const [slot,setSlot]=useState<{owner:string;payment:IslandPayment}|null>(null);
 const publish=useCallback<Update>((owner,payment)=>setSlot(old=>payment?{owner,payment}:old?.owner===owner?null:old),[]);
 return {publish,payment:slot?.payment??null};
}
/** Retain the final card just long enough to fade out during the reverse morph. */
export function usePaymentLayer(payment:IslandPayment|null|undefined){
 const active=!!payment,reduce=useReducedMotion(),last=useRef<IslandPayment|null>(null);
 const [,refresh]=useState(0);
 if(payment)last.current=payment;
 const progress=useSharedValue(active?1:0);
 useEffect(()=>{
  progress.value=reduce?Number(active):withSpring(Number(active),islandMorphSpring);
  if(!active&&last.current){const timer=setTimeout(()=>{last.current=null;refresh(n=>n+1)},reduce?0:360);return()=>clearTimeout(timer);}
 },[active,reduce,progress]);
 const style=useAnimatedStyle(()=>({opacity:interpolate(progress.value,[0,.30,.82,1],[0,0,1,1]),transform:[{translateY:4*(1-progress.value)}]}));
 return {active,progress,style,retained:payment??last.current};
}
export function PaymentIslandLayer({layer}:{layer:ReturnType<typeof usePaymentLayer>}){
 const p=layer.retained;if(!p)return null;
 return <Animated.View testID="payment-island-content" pointerEvents={layer.active?'auto':'none'} accessibilityElementsHidden={!layer.active} importantForAccessibility={layer.active?'auto':'no-hide-descendants'} style={[{position:'absolute',alignSelf:'center',top:0,width:p.width,height:p.height,overflow:'hidden'},layer.style]}>{p.content}</Animated.View>;
}
