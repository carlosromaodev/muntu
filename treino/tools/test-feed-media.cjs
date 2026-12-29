const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
function load(file){const box={exports:{}};new Function('module','exports',ts.transpileModule(fs.readFileSync(path.join(__dirname,'../src/lib',file),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText)(box,box.exports);return box.exports;}
const {feedMediaSize}=load('feed-media.ts'),{topIslandGap}=load('island-layout.ts');
for(const w of [180,280,320,360,390,412,520]) for(const r of [.25,.56,.8,1,1.35,2,4,NaN,0]){
 const s=feedMediaSize(w,r);assert.equal(s.width,w);assert(s.height<=460&&s.height>0);
 if(Number.isFinite(r)&&r>0&&w/r<460)assert(Math.abs(s.height-w/r)<=1);
}
assert.equal(topIslandGap('ios',12),0);assert.equal(topIslandGap('android',12),12);
const card=fs.readFileSync(path.join(__dirname,'../src/screens/community-feed.tsx'),'utf8');
const media=fs.readFileSync(path.join(__dirname,'../src/bounded-media.tsx'),'utf8');
assert(card.includes('<BoundedMedia label="Fotografia'));assert(card.includes('if(image)return <BoundedMedia'));assert(media.includes('onLayout')&&media.includes('width:size.width,height:size.height')&&media.includes('resizeMode="contain"')&&media.includes("overflow:'hidden'"));assert(!card.includes('actionOn'));
console.log('PASS bounded media 63 viewport/ratio cases, transparent post actions, iOS safe-area placement');
