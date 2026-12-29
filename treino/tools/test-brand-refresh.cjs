const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('fs'),http=require('http'),path=require('path'),assert=require('node:assert/strict');
const root=path.resolve(process.env.WEB_ROOT||'dist'),port=19036,mime={'.js':'text/javascript','.html':'text/html','.png':'image/png','.jpg':'image/jpeg','.ttf':'font/ttf','.css':'text/css','.mp4':'video/mp4'};
const server=http.createServer((req,res)=>{let f=path.join(root,decodeURIComponent(new URL(req.url,'http://localhost').pathname));if(!fs.existsSync(f)||!fs.statSync(f).isFile())f=path.join(root,'index.html');res.setHeader('Content-Type',mime[path.extname(f)]||'application/octet-stream');fs.createReadStream(f).pipe(res);});
(async()=>{await new Promise(r=>server.listen(port,'127.0.0.1',r));const b=await chromium.launch({...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{}),headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});try{
 const p=await b.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1});const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.route('**/*',r=>{const u=r.request().url();if(u.includes('127.0.0.1:'+port)||u.startsWith('data:')||u.startsWith('blob:'))return r.continue();return r.abort()});
 await p.goto('http://127.0.0.1:'+port+'/comunidade?section=messages');const body=p.getByTestId('community-list-body'),indicator=p.getByTestId('muntu-brand-refresh');await body.waitFor();await p.waitForTimeout(550);
 const alpha=()=>indicator.evaluate(x=>Number(getComputedStyle(x).opacity));const box=await body.boundingBox();const x=box.x+box.width/2,y=box.y+90;
 console.log('initial',await alpha(),box);assert.equal(await alpha(),0);
 // Mouse gesture exercises the exact RNGH handler; native touch uses the same callbacks.
 await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x,y+172,{steps:16});await p.waitForTimeout(300);
 console.log('pulled',await alpha());if(process.env.QA_SCREENSHOTS)await p.screenshot({path:'/tmp/muntu-refresh-pull.png'});assert(await alpha()>.8,'custom glyph must appear while pulling');
 await p.mouse.up();await p.waitForTimeout(1000);console.log('released',await alpha());assert(await alpha()<.05);
 assert.equal(await body.count(),1,'pull must not open a conversation');assert.equal(await body.evaluate(e=>e.scrollTop),0);await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x,y+68,{steps:12});await p.waitForTimeout(150);console.log("short",await alpha());assert(await alpha()>0);await p.mouse.up();await p.waitForTimeout(700);assert(await alpha()<.05);
 assert.equal(errors.length,0);console.log('PASS full pull, short cancelled pull and brand-only indicator',errors);
 }finally{await b.close();server.close()}})().catch(e=>{console.error(e);server.close();process.exit(1)});
