import React,{useEffect,useMemo,useRef,useState} from 'react';
import {Image,Platform,Text,View} from 'react-native';
import {WebView as RNWebView} from 'react-native-webview';
import {artworkModel,artworkHtml,type ArtworkInput} from './lib/share-artwork';
import {C,T} from './theme';
const WebView=RNWebView as unknown as React.ComponentType<Record<string,unknown>>;
export type ArtworkReady={image:string;width:number;height:number};
export function ShareArtwork({input,onReady}:{input:ArtworkInput;onReady:(r:ArtworkReady|null)=>void}){
 const key=JSON.stringify(input),m=useMemo(()=>artworkModel(input),[key]),token=useMemo(()=>Math.random().toString(36).slice(2),[key]);
 const [image,setImage]=useState<{key:string;uri:string}|null>(null),[failed,setFailed]=useState<string|null>(null);
 const frame=useRef<HTMLIFrameElement|null>(null),timer=useRef<ReturnType<typeof setTimeout>|null>(null);
 const accept=(uri:string)=>{if(timer.current)clearTimeout(timer.current);if(/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(uri)){setImage({key,uri});setFailed(null);onReady({image:uri,width:m.w,height:m.h});}else setFailed(key);};
 useEffect(()=>{onReady(null);timer.current=setTimeout(()=>setFailed(key),12000);
  const receive=(e:MessageEvent)=>{if(e.source===frame.current?.contentWindow&&e.data?.token===token&&typeof e.data.image==='string')accept(e.data.image)};
  if(Platform.OS==='web')window.addEventListener('message',receive);
  return()=>{if(timer.current)clearTimeout(timer.current);if(Platform.OS==='web')window.removeEventListener('message',receive);};
 },[key]);
 const uri=image?.key===key?image.uri:null,error=failed===key,html=artworkHtml(m,token);
 return <View style={{gap:7}}>
 {!uri&&!error?(Platform.OS==='web'?React.createElement('iframe',{key:token,ref:frame,srcDoc:html,sandbox:'allow-scripts',title:'Gerador local da imagem',style:{position:'absolute',left:0,top:0,width:2,height:2,opacity:0.01,border:0,pointerEvents:'none'}}):<View pointerEvents="none" style={{position:'absolute',left:0,top:0,width:2,height:2,opacity:0.01,overflow:'hidden'}}><WebView key={token} source={{html}} originWhitelist={['*']} javaScriptEnabled scrollEnabled={false} onShouldStartLoadWithRequest={(r:any)=>r.url==='about:blank'||r.url.startsWith('data:text/html')} onMessage={(e:any)=>accept(e.nativeEvent.data)} onError={()=>setFailed(key)} /></View>):null}
 {uri?<Image testID="share-rendered-image" accessibilityLabel="Imagem exata a publicar" source={{uri}} style={{width:'100%',aspectRatio:m.w/m.h,borderRadius:18,backgroundColor:C.ink}} resizeMode="contain"/>:<View style={{width:'100%',aspectRatio:m.w/m.h,borderRadius:18,backgroundColor:C.ink,alignItems:'center',justifyContent:'center',padding:20}}><Text style={{...T.bodyStrong,color:C.paper,textAlign:'center'}}>{error?'Não foi possível criar a imagem. Volta atrás e tenta novamente.':'A preparar imagem…'}</Text></View>}
 </View>;
}
