import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';
import { useFocusEffect } from 'expo-router';
import * as Location from 'expo-location';
import { api, useSession, uuidv7, ApiError } from './api';
import { useApi } from './query';
import type { LL } from './geo';

export type GroupPerson={id:string;nome:string;cor:string;foto:string|null};
export type GroupMember=GroupPerson&{estado:'convidado'|'aceite';partilha?:boolean;ligado:boolean;eu:boolean;posicao:LL|null};
export type MapGroup={id:string;estado:'convidado'|'aceite';dono:string;partilha:boolean;expira:string;codigoEntrada?:string|null;membros:GroupMember[]};
type Invite=GroupPerson&{estado:'convidado'|'aceite';dono:string};
export function useHomeGroup(enabled:boolean){
 const userId=useSession(s=>s.userId);
 const [id,setId]=useState<string|null>(null), [session,setSession]=useState<MapGroup|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const generation=useRef(0), key=useRef<string|null>(null), current=useRef<MapGroup|null>(null), lock=useRef(false), createId=useRef<string|null>(null);
 const friends=useApi<GroupPerson[]>(enabled?'/corridas-mapa/amigos':null);
 const invites=useApi<Invite[]>(enabled?'/corridas-mapa':null);
 const apply=(s:MapGroup)=>{current.current=s;setSession(s);};
 const open=(target:string)=>{if(key.current===target&&current.current)return;if(!/^[0-9a-f-]{36}$/i.test(target))return;generation.current++;key.current=target;current.current=null;setSession(null);setError('');setId(target);};
 const clear=()=>{generation.current++;key.current=null;current.current=null;setSession(null);setId(null);setError('');createId.current=null;};
 useEffect(()=>{clear();},[userId]);
 const action=async(fn:()=>Promise<MapGroup|{ok:boolean}>, success:(r:MapGroup|{ok:boolean})=>void)=>{
  if(lock.current)return false;const gen=++generation.current;lock.current=true;setBusy(true);setError('');
  try{const r=await fn();if(gen===generation.current&&useSession.getState().userId===userId)success(r);return true;}
  catch(e){if(gen===generation.current)setError(e instanceof Error?e.message:'Não foi possível atualizar o grupo.');return false;}
  finally{lock.current=false;setBusy(false);}
 };
 const create=(ids:string[],sharing:boolean,viaCodigo=false)=>{
   createId.current??=uuidv7();
   return action(()=>api<MapGroup>('/corridas-mapa',{method:'POST',body:{id:createId.current,atletas:ids,partilhar:sharing,viaCodigo}}),r=>{if('membros' in r){generation.current++;key.current=r.id;setId(r.id);apply(r);invites.reload();}});
 };
 const enableCode=()=>id?action(()=>api<MapGroup>('/corridas-mapa/'+id+'/codigo',{method:'POST'}),r=>{if('membros' in r)apply(r);}):Promise.resolve(false);
 const joinCode=(codigo:string,partilhar:boolean)=>action(()=>api<MapGroup>('/corridas-mapa/juntar',{method:'POST',body:{codigo,partilhar}}),r=>{if('membros' in r){generation.current++;key.current=r.id;setId(r.id);apply(r);invites.reload();}});
 const respond=(accept:boolean,sharing:boolean)=>id?action(()=>api<MapGroup|{ok:boolean}>('/corridas-mapa/'+id+'/resposta',{method:'POST',body:{aceitar:accept,partilhar:sharing}}),r=>{if('membros' in r)apply(r);else clear();invites.reload();}):Promise.resolve(false);
 const share=(sharing:boolean)=>id?action(()=>api<MapGroup>('/corridas-mapa/'+id+'/partilha',{method:'POST',body:{partilhar:sharing}}),r=>{if('membros' in r)apply(r);}):Promise.resolve(false);
 const leave=()=>id?action(()=>api<{ok:boolean}>('/corridas-mapa/'+id+'/sair',{method:'POST'}),()=>{clear();invites.reload();}):Promise.resolve(true);
 // When the recorder ends, stop immediately on the device. Server-side points
 // expire after 20 seconds even if the phone cannot reach the server.
 const leaveAfterRun=()=>{const target=key.current;clear();if(target)void api('/corridas-mapa/'+target+'/sair',{method:'POST'}).catch(()=>{});};
 useFocusEffect(useCallback(()=>{
   if(!enabled)return;const timer=setInterval(()=>{if(AppState.currentState==='active')invites.reload();},8000);return()=>clearInterval(timer);
 },[enabled,invites.reload]));
 useFocusEffect(useCallback(()=>{
   if(!id||!userId)return;
   let alive=true,work=false;
   const valid=()=>alive&&key.current===id&&useSession.getState().userId===userId&&AppState.currentState==='active';
   const poll=async()=>{
     if(work||lock.current||!valid())return;work=true;const gen=generation.current;
     try{
       let next:MapGroup;
       if(current.current?.estado==='aceite'&&current.current.partilha){
         let coords:LL|null=null;
         if((await Location.getForegroundPermissionsAsync()).status==='granted'){
           const p=await Location.getLastKnownPositionAsync({maxAge:12000,requiredAccuracy:100}).catch(()=>null);
           const fresh=p??await Promise.race([Location.getCurrentPositionAsync({accuracy:Location.Accuracy.Balanced,...(Platform.OS==="web"?{maximumAge:0}:{})}).catch(()=>null),new Promise<null>(r=>setTimeout(()=>r(null),3500))]);
           if(fresh&&Date.now()-fresh.timestamp<=12000&&(fresh.coords.accuracy??100)<=100)coords={latitude:fresh.coords.latitude,longitude:fresh.coords.longitude};
         }
         if(!valid()||gen!==generation.current||lock.current)return;
         next=coords?await api<MapGroup>('/corridas-mapa/'+id+'/posicao',{method:'POST',body:coords,timeoutMs:5000}):await api<MapGroup>('/corridas-mapa/'+id,{timeoutMs:5000});
       }else next=await api<MapGroup>('/corridas-mapa/'+id,{timeoutMs:5000});
       if(valid()&&gen===generation.current&&!lock.current){apply(next);setError('');}
     }catch(e){
       if(!valid()||gen!==generation.current)return;
       if(e instanceof ApiError&&[401,404].includes(e.status)){clear();setError('A sessão já não está disponível.');return;}
       if(current.current)apply({...current.current,membros:current.current.membros.map(p=>({...p,ligado:false,posicao:null}))});
       setError('Ligação ao grupo indisponível. A tua corrida continua no GPS.');
     }finally{work=false;}
   };
   const stale=()=>{if(current.current)apply({...current.current,membros:current.current.membros.map(p=>({...p,ligado:false,posicao:null}))});};
   const app=AppState.addEventListener("change",state=>{if(state==="active")void poll();else stale();});
   void poll();const timer=setInterval(poll,5000);
   return()=>{alive=false;clearInterval(timer);app.remove();stale();};
 },[id,userId]));
 return {id,session,error,busy,friends,invites,open,create,enableCode,joinCode,respond,share,leave,leaveAfterRun};
}
export type HomeGroup=ReturnType<typeof useHomeGroup>;
