// Generates only fictional preview artwork using the exact share renderer.
const fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=path.resolve(__dirname,'..'),cache=new Map();global.__DEV__=false;
function load(file){if(cache.has(file))return cache.get(file).exports;const m={exports:{}};cache.set(file,m);const js=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;new Function('module','exports','require',js)(m,m.exports,n=>n.startsWith('.')?load(path.resolve(path.dirname(file),n+'.ts')):require(n));return m.exports;}
(async()=>{
 const a=load(path.join(root,'src/lib/share-artwork.ts')),d=load(path.join(root,'src/lib/demo-world.ts')),c=load(path.join(root,'src/lib/demo-community.ts'));
 const server=require('node:http').createServer((_req,res)=>{res.setHeader('content-type','text/html');res.end('<!doctype html><iframe id="frame" sandbox="allow-scripts"></iframe>')});await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const b=await chromium.launch({...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{}),headless:true,args:['--no-sandbox']});const out=path.join(root,'assets/run-prints');fs.mkdirSync(out,{recursive:true});let imports=[];
 const format=s=>Math.floor(s/60)+':'+String(Math.round(s)%60).padStart(2,'0');
 try{const p=await b.newPage();await p.goto('http://127.0.0.1:'+server.address().port);for(const entry of [...c.DEMO_FEED,...d.demoWorldRequest('/actividades','GET')]){
 const run=d.demoWorldRequest('/actividades/'+entry.id,'GET');
 const route=(run?.percurso??[]).map(([latitude,longitude])=>({latitude,longitude}));
 const asset=entry.nome==='Ana Domingos'?'run-selfie@2x.jpg':entry.id.endsWith('0500')?'run-marginal@2x.jpg':null;
 const photo=asset?'data:image/jpeg;base64,'+fs.readFileSync(path.join(root,'assets',asset)).toString('base64'):null;
 const model=a.artworkModel({title:'Corrida concluída',kicker:'Corrida · Luanda',sub:'Corrida concluída',start:'06:15',end:new Date(Date.UTC(2026,0,1,6,15)+(entry.tempoS??entry.tempoMovimentoS)*1000).toISOString().slice(11,16),route,stats:[{label:'Quilómetros',value:(entry.distanciaM/1000).toFixed(2).replace('.',',')},{label:'Tempo',value:format(entry.tempoS??entry.tempoMovimentoS)},{label:'Ritmo / km',value:format(entry.ritmoSKm)}],photo,demo:true});
 const img=await p.evaluate(html=>new Promise((resolve,reject)=>{const f=document.getElementById('frame');const accept=e=>{if(e.source!==f.contentWindow)return;window.removeEventListener('message',accept);resolve(e.data.image);};window.addEventListener('message',accept);f.srcdoc=html;setTimeout(()=>reject(Error('timeout')),10000);}),a.artworkHtml(model,'demo'));
 if(!img.startsWith('data:image/png;base64,'))throw Error('Render failed');const name=entry.id.slice(-4)+'.png';fs.writeFileSync(path.join(out,name),Buffer.from(img.split(',')[1],'base64'));imports.push(" '"+entry.id+"':require('../../assets/run-prints/"+name+"'),");
 }
 fs.writeFileSync(path.join(root,'src/lib/demo-run-prints.ts'),"// Generated fictional illustrations, from the actual share renderer.\nimport type {ImageSourcePropType} from 'react-native';\nexport const DEMO_RUN_PRINTS:Record<string,ImageSourcePropType>={\n"+imports.join('\n')+"\n};\n");console.log('Generated',imports.length,'canonical share PNGs');
 }finally{await b.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
