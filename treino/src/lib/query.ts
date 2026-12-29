import {useCallback,useEffect,useRef,useState} from 'react';
import {useFocusEffect} from 'expo-router';
import {api,ApiError,useSession} from './api';

const focusedReads=new Set<()=>Promise<void>>();
export const refreshFocusedQueries=async()=>{await Promise.allSettled([...focusedReads].map(read=>read()));};
type Result<T>={key:string|null;data:T|null;error:ApiError|null;loading:boolean;started:number|null;updated:number|null};
/** Stale-while-revalidate only inside the same identity. A navigation to
 * another person or logout never renders an old account's private data. */
export function useApi<T=any>(path:string|null,opts:{refocus?:boolean}={}){
 const owner=useSession(s=>s.userId);const host=useSession(s=>s.apiOverride);const key=path?JSON.stringify([owner,host,path]):null;
 const [state,setState]=useState<Result<T>>({key,data:null,error:null,loading:!!path,started:path?Date.now():null,updated:null});
 const alive=useRef(true),revision=useRef(0),inflight=useRef<{key:string;promise:Promise<void>}|null>(null),activeKey=useRef(key);activeKey.current=key;
 const load=useCallback(async()=>{
  if(!key||!path)return;
  if(inflight.current?.key===key)return inflight.current.promise;
  const id=++revision.current;
  setState(old=>({key,data:old.key===key?old.data:null,error:null,loading:true,started:Date.now(),updated:old.key===key?old.updated:null}));
  const promise=(async()=>{try{const data=await api<T>(path);if(alive.current&&activeKey.current===key&&id===revision.current)setState({key,data,error:null,loading:false,started:null,updated:Date.now()});}
  catch(e){if(alive.current&&activeKey.current===key&&id===revision.current)setState(old=>({...old,key,loading:false,started:null,error:e instanceof ApiError?e:new ApiError('ERRO',String(e),0)}));}
  finally{if(inflight.current?.key===key&&id===revision.current)inflight.current=null;}})();
  inflight.current={key,promise};return promise;
 },[key,path]);
 useEffect(()=>{alive.current=true;return()=>{revision.current++;alive.current=false;inflight.current=null;first.current=null;};},[]);
 const first=useRef<string|null>(null);
 useFocusEffect(useCallback(()=>{if(first.current!==key||opts.refocus!==false)void load();first.current=key;if(key)focusedReads.add(load);return()=>{focusedReads.delete(load);};},[key,load,opts.refocus]));
 const setData=useCallback((action:T|null|((old:T|null)=>T|null))=>{if(activeKey.current!==key)return;revision.current++;inflight.current=null;setState(old=>old.key!==key?old:{...old,loading:false,started:null,data:typeof action==='function'?(action as (x:T|null)=>T|null)(old.data):action});},[key]);
 const matching=state.key===key;
 return {data:matching?state.data:null,error:matching?state.error:null,loading:!!key&&(!matching||state.loading),refreshing:!!key&&matching&&state.loading&&state.data!==null,startedAt:matching?state.started:null,updatedAt:matching?state.updated:null,reload:load,setData};
}
/** Lock before the first await, to avoid two mutations from a rapid double tap. */
export function useAction<A extends unknown[],R>(fn:(...a:A)=>Promise<R>){
 const [busy,setBusy]=useState(false),[error,setError]=useState<string|null>(null),[startedAt,setStartedAt]=useState<number|null>(null);
 const lock=useRef(false),handler=useRef(fn),alive=useRef(true);handler.current=fn;
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
 const run=useCallback(async(...a:A):Promise<R|undefined>=>{
  if(lock.current)return undefined;lock.current=true;setBusy(true);setError(null);setStartedAt(Date.now());
  try{return await handler.current(...a);}catch(e){if(alive.current)setError(e instanceof Error?e.message:String(e));return undefined;}
  finally{lock.current=false;if(alive.current){setBusy(false);setStartedAt(null);}}
 },[]);
 return {run,busy,error,setError,startedAt};
}
