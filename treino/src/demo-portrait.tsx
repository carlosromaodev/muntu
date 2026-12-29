import React from 'react';
import {Image,View} from 'react-native';
import {DEMO_WORLD} from './lib/demo-config';
/** Fictional portraits from the existing running illustration assets.
 * Only the isolated demonstration uses these, never an actual user profile. */
export function DemoPortrait({name,size}:{name?:string|null;size:number}){
 if(!DEMO_WORLD)return null;
 const sample=name==='André Manuel'?{source:require('../assets/run-despique.jpg'),w:416,h:244,x:300,y:38,crop:83}
 :name==='Ana Domingos'?{source:require('../assets/run-selfie.jpg'),w:420,h:210,x:236,y:88,crop:115}:null;
 if(!sample)return null;
 const f=size/sample.crop,left=-Math.max(0,Math.min(sample.w-sample.crop,sample.x-sample.crop/2))*f,top=-Math.max(0,Math.min(sample.h-sample.crop,sample.y-sample.crop/2))*f;
 return <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" pointerEvents="none" style={{position:'absolute',width:size,height:size,borderRadius:size/2,overflow:'hidden'}}><Image source={sample.source} style={{position:'absolute',width:sample.w*f,height:sample.h*f,left,top}} resizeMode="stretch"/></View>;
}
