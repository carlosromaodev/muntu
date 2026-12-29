const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const mod={exports:{}};new Function('module','exports',ts.transpileModule(fs.readFileSync(path.join(__dirname,'../src/lib/request-deadline.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(mod,mod.exports);
const {boundedFetchText,DeadlineError}=mod.exports;
(async()=>{
 let abortSignal;const now=Date.now();
 // A server sends headers immediately but fails to complete the body.
 await assert.rejects(boundedFetchText('https://example.invalid',{},now+30,async(_url,init)=>{abortSignal=init.signal;return{text:()=>new Promise(()=>{})};}),DeadlineError);
 assert(abortSignal.aborted);assert(Date.now()-now<250);
 await assert.rejects(boundedFetchText('https://example.invalid',{},Date.now()-1,async()=>{throw Error('must not contact');}),DeadlineError);
 const r=await boundedFetchText('https://example.invalid',{},Date.now()+500,async()=>({status:200,text:async()=>'{ "ok": true }'}));assert.equal(r.response.status,200);assert.equal(JSON.parse(r.body).ok,true);
 await assert.rejects(boundedFetchText('https://example.invalid',{},Date.now()+500,async()=>{throw Error('network');}),/network/);
 console.log('PASS real deadline for stalled body, no late retry, successful response and network error');
})().catch(e=>{console.error(e);process.exitCode=1});
