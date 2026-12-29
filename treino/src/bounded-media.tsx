import React,{useState} from 'react';
import {Image,View,StyleSheet,type ImageSourcePropType} from 'react-native';
import {feedMediaSize} from './lib/feed-media';
import {C} from './theme';
/** Explicit point dimensions protect Yoga/native Image from large intrinsic source sizes. */
export function BoundedMedia({source,ratio,background=C.ink,maxHeight=460,label,testID,onLoad}:{source?:ImageSourcePropType;ratio:number;background?:string;maxHeight?:number;label?:string;testID?:string;onLoad?:React.ComponentProps<typeof Image>['onLoad'] }){
 const [width,setWidth]=useState(0);
 const size=feedMediaSize(width,ratio,maxHeight);
 return <View onLayout={e=>{const next=Math.floor(e.nativeEvent.layout.width);setWidth(old=>old===next?old:next)}} style={{width:'100%',alignSelf:'stretch',minWidth:0,height:width?size.height:Math.min(maxHeight,180),borderRadius:16,overflow:'hidden',backgroundColor:background}}>
 {source&&width>0?<Image source={source} testID={testID} accessibilityLabel={label} resizeMode="contain" onLoad={onLoad} style={[StyleSheet.absoluteFill,{width:size.width,height:size.height}]}/>:null}
 </View>;
}
