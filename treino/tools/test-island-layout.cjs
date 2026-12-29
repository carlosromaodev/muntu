const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const source=fs.readFileSync(path.join(__dirname,'../src/lib/island-layout.ts'),'utf8');
const moduleBox={exports:{}};new Function('module','exports',ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText)(moduleBox,moduleBox.exports);
const {islandWidth,islandHeight}=moduleBox.exports;
for(const [w,h] of [[320,640],[360,700],[390,844],[412,915],[520,1100]]){
 for(const n of [132,190,260,400,520,1000]){
  assert(islandWidth(w,n)<=w-24);
  assert(islandWidth(w,n)<=520);
  assert(islandWidth(w,n,true)>=islandWidth(w,n));
  assert(islandHeight(h,n,160)<=h-160);
  assert(islandHeight(h,n,160)<=Math.round(h*.62));
 }
 assert(islandWidth(w,180)<islandWidth(w,420,true));
}
const feed=fs.readFileSync(path.join(__dirname,'../src/screens/community-feed.tsx'),'utf8');
assert(feed.includes("!media.some(m=>m.tipo==='foto')"),'Do not render a second share image under a published photo');
assert(feed.includes('DEMO_RUN_PRINTS'));
const payment=fs.readFileSync(path.join(__dirname,'../src/screens/community-workspace.tsx'),'utf8');assert(payment.includes('<PayFlow inline open'));
console.log('PASS responsive island dimensions at 5 screen sizes; shared media and inline payment wiring');
