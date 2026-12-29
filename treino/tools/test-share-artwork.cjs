const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const cache=new Map();global.__DEV__=false;
function load(file){if(cache.has(file))return cache.get(file).exports;const m={exports:{}};cache.set(file,m);const js=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;new Function('module','exports','require',js)(m,m.exports,n=>n.startsWith('.')?load(path.resolve(path.dirname(file),n+'.ts')):require(n));return m.exports;}
const root=path.resolve(__dirname,'..');
(async()=>{
 const a=load(path.join(root,'src/lib/share-artwork.ts')),s=load(path.join(root,'src/lib/share-draft.ts')),d=load(path.join(root,'src/lib/demo-world.ts'));
 const r=d.demoWorldRequest,act=r('/actividades','GET')[0];
 const route=act.percurso.map(([latitude,longitude])=>({latitude,longitude}));
 const model=a.artworkModel({title:'A corrida da Marginal está concluída!',kicker:'Corrida · Luanda',sub:'5:22 /km',stats:[{label:'Distância',value:'6,3 km'},{label:'Tempo',value:'31:40'},{label:'Ritmo',value:'5:22'}],route,photo:'data:image/jpeg;base64,'+fs.readFileSync(path.join(root,'assets/run-selfie.jpg')).toString('base64'),demo:true});
 assert(model.points.length>1);assert(model.privateEnds);assert(model.points.length<route.length);
 const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
 const server=require('node:http').createServer((_req,res)=>{res.setHeader('content-type','text/html');res.end('<!doctype html><iframe id="frame" sandbox="allow-scripts"></iframe>')});await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const browser=await chromium.launch({...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{}),headless:true,args:['--no-sandbox']});
 try{
 const page=await browser.newPage();await page.goto('http://127.0.0.1:'+server.address().port);
 const img=await page.evaluate(html=>new Promise((res,rej)=>{window.addEventListener('message',e=>{if(e.source!==document.getElementById('frame').contentWindow)return;res(e.data.image)},{once:true});document.getElementById('frame').srcdoc=html;setTimeout(()=>rej(new Error('render timeout')),10000);}),a.artworkHtml(model,'test'));
 assert(img.startsWith('data:image/png;base64,'),String(img).slice(0,100));
 const png=Buffer.from(img.split(',')[1],'base64');assert.equal(png.readUInt32BE(16),1080);assert.equal(png.readUInt32BE(20),1350);
 const key=s.putShareDraft({image:img,width:1080,height:1350,caption:'Corrida concluída',activityId:act.id});
 const draft=s.getShareDraft(key);assert.equal(draft.image,img);
 const up=r('/media','POST',{dados:draft.image});const post=r('/publicacoes','POST',{tipo:'foto',legenda:draft.caption,media:[{url:up.url,tipo:'foto'}],actividadeId:act.id,visibilidade:'todos',sobreposicao:false,esconderPontas:true});
 assert.equal(post.media[0].url,img);assert.equal(post.sobreposicao,false);
 const feed=r('/feed?ambito=publico','GET').publicacoes.find(p=>p.id===post.id);assert.equal(feed.media[0].url,img);assert.equal(feed.actividade.id,act.id);
 s.removeShareDraft(key);assert.equal(s.getShareDraft(key),undefined);
 console.log('PASS raster render, privacy crop, actual PNG dimensions, local draft, upload and feed byte-for-byte identical, no duplicate overlay. PNG bytes',png.length);
 }finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);process.exit(1)})
