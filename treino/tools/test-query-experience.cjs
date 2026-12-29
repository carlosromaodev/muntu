const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),ts=require('typescript');
let slots=[],cursor=0,effects=[],account='a',pending=[];
const depsEqual=(a,b)=>a&&b&&a.length===b.length&&a.every((v,i)=>Object.is(v,b[i]));
const hooks={
 useState(initial){const i=cursor++;if(!(i in slots))slots[i]=typeof initial==='function'?initial():initial;return[slots[i],v=>{slots[i]=typeof v==='function'?v(slots[i]):v;}]},
 useRef(value){const i=cursor++;return slots[i]??(slots[i]={current:value})},
 useEffect(fn,deps){const i=cursor++,old=slots[i];if(!old||!depsEqual(deps,old.deps)){effects.push(()=>{old?.stop?.();slots[i]={deps,stop:fn()};})}},
 useCallback(fn,deps){const i=cursor++,old=slots[i];if(!old||!depsEqual(deps,old.deps))slots[i]={deps,fn};return slots[i].fn;}
};
class ApiError extends Error{}
const apiMock={ApiError,useSession:fn=>fn({userId:account,apiOverride:''}),api:p=>new Promise((resolve,reject)=>pending.push({p,resolve,reject}))};
const m={exports:{}};new Function('module','exports','require',ts.transpileModule(fs.readFileSync(path.join(__dirname,'../src/lib/query.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(m,m.exports,n=>n==='react'?hooks:n==='expo-router'?{useFocusEffect:fn=>hooks.useEffect(fn,[fn])}:apiMock);
const {useApi,useAction}=m.exports;
function render(f){cursor=0;effects=[];const q=f();effects.forEach(fn=>fn());return q;}
const tick=()=>new Promise(r=>setImmediate(r));
(async()=>{
 let q=render(()=>useApi('/atletas/a'));assert.equal(pending.length,1);
 // Concurrent reads dedupe instead of queueing another network request.
 const refresh=q.reload();assert.equal(pending.length,1);
 pending[0].resolve({name:'A'});await refresh;await tick();q=render(()=>useApi('/atletas/a'));assert.equal(q.data.name,'A');
 // Refresh preserves confirmed data; new identity never sees it.
 void q.reload();q=render(()=>useApi('/atletas/a'));assert.equal(q.data.name,'A');assert.equal(q.refreshing,true);
 q=render(()=>useApi('/atletas/b'));assert.equal(q.data,null);assert.equal(q.loading,true);
 pending[1].resolve({name:'OLD'});pending[2].resolve({name:'B'});await tick();q=render(()=>useApi('/atletas/b'));assert.equal(q.data.name,'B');
 account='b';q=render(()=>useApi('/atletas/b'));assert.equal(q.data,null);
 pending[3].resolve({name:'private-b'});await tick();q=render(()=>useApi('/atletas/b'));assert.equal(q.data.name,'private-b');
 // A mutation's verified result cannot be overwritten by a stale poll.
 void q.reload();q.setData({name:'updated'});pending[4].resolve({name:'old-poll'});await tick();q=render(()=>useApi('/atletas/b'));assert.equal(q.data.name,'updated');
 slots=[];pending=[];let runs=0,finish;let action=render(()=>useAction(()=>{runs++;return new Promise(r=>finish=r)}));
 const first=action.run();const second=action.run();assert.equal(await second,undefined);assert.equal(runs,1);finish('done');assert.equal(await first,'done');
 console.log('PASS query deduplication, no account/path leakage, stale-poll protection and synchronous mutation lock');
})().catch(e=>{console.error(e);process.exitCode=1});
