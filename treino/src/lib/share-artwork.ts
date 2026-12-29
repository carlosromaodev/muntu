import type {LL} from './geo';
export type ArtworkStat={label:string;value:string};
export type ArtworkInput={title:string;kicker:string;sub?:string;route?:LL[];stats?:ArtworkStat[];photo?:string|null;story?:boolean;demo?:boolean;hideEnds?:boolean;start?:string;end?:string};
export type ArtworkModel={title:string;kicker:string;sub:string;points:[number,number][];stats:ArtworkStat[];photo:string;w:number;h:number;demo:boolean;privateEnds:boolean;start:string;end:string};
const metres=(a:LL,b:LL)=>Math.hypot((b.latitude-a.latitude)*111132,(b.longitude-a.longitude)*111320*Math.cos((a.latitude+b.latitude)*Math.PI/360));
/** Relative GPS geometry. The first and last 200m are omitted by default. */
export function artworkModel(input:ArtworkInput):ArtworkModel{
 const raw=(input.route??[]).filter(p=>Number.isFinite(p.latitude)&&Number.isFinite(p.longitude)&&Math.abs(p.latitude)<=90&&Math.abs(p.longitude)<=180);
 const accum=[0];for(let i=1;i<raw.length;i++)accum.push(accum[i-1]!+metres(raw[i-1]!,raw[i]!));
 const total=accum.at(-1)??0,hideEnds=input.hideEnds!==false;
 const filtered=hideEnds?raw.filter((_,i)=>accum[i]!>=200&&accum[i]!<=total-200):raw;
 const pts=filtered.length>900?filtered.filter((_,i)=>i%Math.ceil(filtered.length/900)===0||i===filtered.length-1):filtered;
 const ref=pts[0],cos=Math.cos((ref?.latitude??0)*Math.PI/180);
 const xy=ref?pts.map(p=>[(p.longitude-ref.longitude)*cos,-(p.latitude-ref.latitude)] as [number,number]):[];
 const xs=xy.map(p=>p[0]),ys=xy.map(p=>p[1]),minX=Math.min(...xs),maxX=Math.max(...xs),minY=Math.min(...ys),maxY=Math.max(...ys);
 const scale=Math.max(maxX-minX,maxY-minY,1e-9);
 const points=xy.map(p=>[(p[0]-(minX+maxX)/2)/scale,(p[1]-(minY+maxY)/2)/scale] as [number,number]);
 const photo=input.photo&&/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(input.photo)?input.photo:'';
 return{title:String(input.title).slice(0,180),kicker:String(input.kicker).slice(0,80),sub:String(input.sub??'').slice(0,180),points,stats:(input.stats??[]).slice(0,3),photo,w:1080,h:input.story?1920:1350,demo:!!input.demo,privateEnds:hideEnds,start:String(input.start??'').slice(0,24),end:String(input.end??'').slice(0,24)};
}
/** Self-contained canvas renderer; the same function runs in web and a tiny,
 * offline native WebView. No external fonts, map tiles or URLs are fetched. */
const RASTER_SCRIPT=String.raw`
"use strict";
async function rasterArtwork(canvas,m) {
 canvas.width=m.w;canvas.height=m.h;
 const ctx=canvas.getContext('2d');if(!ctx)throw Error('Canvas indisponível');
 const W=m.w,H=m.h,P=60,ink='#1d1c1a',paper='#fbfaf7',orange='#c8640c',muted='#b5b0a5';
 function font(s,b=false){ctx.font=(b?'700 ':'400 ')+s+'px sans-serif';}
 function text(t,x,y,s,color,b=false,max=W-P-x){font(s,b);ctx.fillStyle=color;let v=String(t??'');while(v.length>1&&ctx.measureText(v).width>max)v=v.slice(0,-1);if(v!==String(t??''))v=v.slice(0,-1)+'…';ctx.fillText(v,x,y,max);}
 function line(x,y,x2,y2,c,w=2){ctx.strokeStyle=c;ctx.lineWidth=w;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x2,y2);ctx.stroke();}
 function round(x,y,w,h,r,c){ctx.fillStyle=c;ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fill();}
 function mark(x,y,k){ctx.strokeStyle=orange;ctx.lineWidth=8*k;ctx.beginPath();ctx.arc(x,y,17*k,0,2*Math.PI);ctx.stroke();for(let i=0;i<8;i++){const a=i*Math.PI/4-Math.PI/2,p=r=>[x+Math.cos(a)*r*k,y+Math.sin(a)*r*k],q=p(28),r=p(38);line(q[0],q[1],r[0],r[1],orange,7*k);for(const o of [-.6,.6])line(r[0],r[1],r[0]+9*Math.cos(a+o)*k,r[1]+9*Math.sin(a+o)*k,orange,6*k);}}
 function trace(x,y,w,h){if(m.points.length<2)return false;const scale=Math.min(w-56,h-56),cx=x+w/2,cy=y+h/2;const path=()=>{ctx.beginPath();m.points.forEach((p,i)=>i?ctx.lineTo(cx+p[0]*scale,cy+p[1]*scale):ctx.moveTo(cx+p[0]*scale,cy+p[1]*scale));};ctx.lineJoin='round';ctx.lineCap='round';path();ctx.strokeStyle=ink;ctx.lineWidth=19;ctx.stroke();path();ctx.strokeStyle='#e99143';ctx.lineWidth=11;ctx.stroke();for(const [p,c] of [[m.points[0],paper],[m.points.at(-1),orange]]){ctx.fillStyle=c;ctx.beginPath();ctx.arc(cx+p[0]*scale,cy+p[1]*scale,11,0,2*Math.PI);ctx.fill();}return true;}
 ctx.fillStyle=ink;ctx.fillRect(0,0,W,H);
 // Full-bleed photo, then the same editorial hierarchy as the intro preview.
 const visualH=Math.round(H*(m.stats.length?.53:.58));
 if(m.photo){const img=new Image();await new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=()=>reject(Error('Foto indisponível'));img.src=m.photo;});const k=Math.max(W/img.width,visualH/img.height),iw=img.width*k,ih=img.height*k;ctx.save();ctx.beginPath();ctx.rect(0,0,W,visualH);ctx.clip();ctx.drawImage(img,(W-iw)/2,(visualH-ih)/2,iw,ih);ctx.restore();}
 else {ctx.fillStyle='#2a2926';ctx.fillRect(0,0,W,visualH);
  for(let x=-80;x<W;x+=130)line(x,0,x+220,visualH,'#34322f',3);
  for(let y=100;y<visualH;y+=110)line(0,y,W,y-80,'#34322f',3);
  if(!trace(P,80,W-2*P,visualH-120)){mark(W/2,visualH/2,2.4);text('SEM TRAÇADO GPS',P,visualH-40,26,muted,true);}
 }
 round(P,40,340,68,34,ink);ctx.fillStyle='#5fb37f';ctx.beginPath();ctx.arc(P+30,74,8,0,2*Math.PI);ctx.fill();text(m.stats.length?'Corrida concluída':m.kicker,P+52,85,29,paper,true,280);
 const y=visualH+64;
 text(m.kicker.toUpperCase(),P,y,30,'#e7a46f',true,W-2*P);
 if(m.stats.length){
  const dist=m.stats[0];text(dist.value+(dist.label.toLowerCase().includes('quil')?' km':''),P,y+116,86,paper,true,m.photo&&m.points.length>1?590:W-2*P);
  if(m.photo)trace(W-385,y-18,320,155);
  line(P,y+150,W-P,y+150,'#3a3834',3);
  const rest=m.stats.slice(1),cw=(W-2*P)/Math.max(1,rest.length);
  rest.forEach((s,i)=>{const x=P+i*cw;text(s.value,x,y+218,52,paper,true,cw-24);text(s.label,x,y+259,29,muted,false,cw-24);});
  text(m.start||m.end?['Início '+(m.start||'—'),'Fim '+(m.end||'—')].join('  ·  '):m.sub||m.title,P,y+320,30,paper,false,W-2*P);
 }else{ text(m.title,P,y+95,56,paper,true);text(m.sub,P,y+155,34,muted);}
 const footer=H-70;line(P,footer-70,W-P,footer-70,'#3a3834',3);mark(P+34,footer-6,.76);text('MUNTU RUN',P+86,footer+10,38,paper,true,430);text(m.demo?'DEMO · DADOS FICTÍCIOS':m.privateEnds?'GPS · PONTAS OCULTAS':'CORRIDA',W-420,footer+5,23,muted,true,360);
 return canvas.toDataURL('image/png');
}
`;
export function artworkHtml(m:ArtworkModel,token:string){
 const data=JSON.stringify(m).replace(/</g,"\\u003c");
 return '<!doctype html><meta charset="utf-8"><canvas id="c"></canvas><script>'+RASTER_SCRIPT+'\nrasterArtwork(document.getElementById("c"),'+data+').then(x=>{if(window.ReactNativeWebView)window.ReactNativeWebView.postMessage(x);else parent.postMessage({token:'+JSON.stringify(token)+',image:x},"*");}).catch(()=>{if(window.ReactNativeWebView)window.ReactNativeWebView.postMessage("error");else parent.postMessage({token:'+JSON.stringify(token)+',image:"error"},"*");})</script>';
}
