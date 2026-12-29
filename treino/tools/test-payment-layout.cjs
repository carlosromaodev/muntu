const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const root=path.join(__dirname,'../src');
const box={exports:{}};new Function('module','exports',ts.transpileModule(fs.readFileSync(path.join(root,'lib/payment-layout.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText)(box,box.exports);
const {paymentGeometry}=box.exports;
for(const [w,h,t,b] of [[320,568,20,0],[360,640,24,24],[390,844,59,34],[412,915,25,24],[430,932,59,34],[768,1024,24,20]])for(const body of [54,160,260,570,1200]){
 const g=paymentGeometry(w,h,t,b,body,48);assert(g.width<=w-28&&g.width<=372);assert(g.height<=380&&g.height<=h-t-b-100);assert(g.height<=(h-t-b)*.53);assert(g.bodyMax>=54);
}
const pay=fs.readFileSync(path.join(root,'pay.tsx'),'utf8');
const community=fs.readFileSync(path.join(root,'screens/community-workspace.tsx'),'utf8');
assert(pay.includes('testID="payment-fixed-actions"')&&pay.includes('testID="payment-options-scroll"'));
assert(pay.indexOf('payment-fixed-actions')>pay.indexOf('</ScrollView>',pay.indexOf('payment-options-scroll')));
assert(pay.includes('if(host)return null')&&pay.includes('PaymentIslandContext'));
const notices=fs.readFileSync(path.join(root,'screens/home-notice-island.tsx'),'utf8');
const status=fs.readFileSync(path.join(root,'status-island.tsx'),'utf8');
assert(community.includes('<NoticeIsland payment={paymentHost.payment} flowReserve={flowReserve} inFlow')&&community.includes('community-top-island-overlay')&&community.includes('reservedTop'));
assert(notices.includes('withSpring(islandW,islandMorphSpring)')&&notices.includes('<PaymentIslandLayer'));
assert(status.includes('withSpring(destW,islandMorphSpring)')&&status.includes('<PaymentIslandLayer'));
assert(!community.includes('chargePay?<PayFlow inline open target={chargePay.target} titulo={chargePay.title} onClose={()=>setChargePay(null)} onPaid={p=>{chargePay.onPaid(p);messages.reload();conv.reload();}}/>:<View'));
assert(pay.includes('if(x.estado===\'confirmado\')')&&pay.includes('if(!p||p.estado!==\'confirmado\')return'));
assert(community.includes('payment-bottom-status')&&community.includes('chargePay||topExpanded?48'));
console.log('PASS compact payment geometry: 30 viewport/body cases, pinned confirmation, coordinated status and server verification');
