/** Offline social/account preview. All values, IDs, codes and edits are fictional.
 * No real contact, location storage, rewards, external transfer or network. */
import {DEMO_ME,DEMO_PEOPLE,DEMO_GROUPS,demoId} from './demo-community';

type Context={profile:Record<string,any>;rooms?:any[];races?:any[];territory?:{features:{properties:any}[]}};
const wrap=(data:unknown)=>({handled:true,data});
const miss={handled:false};
const stamp=(days=0)=>new Date(Date.now()+days*86400000).toISOString();
const season=()=>new Date(Date.now()+3600000).toISOString().slice(0,7);
let avisos={max3:true,silencio:true};
let soAmigos=false;
let preferences={lingua:'pt',distancia:'km',ritmo:'minkm',semana:'segunda'};
const emergency={nome:'Contacto de demonstração',telefone:'923100009',relacao:'amigo',sos:false,aoVivo:false,paragem10:false,sangue:null};
let privacidade={actividades:'todos',nomeRankings:'nome',localizacaoAoVivo:false,espectadores:false,zonaPrivada:false};
let zoneDefined=false;
let kit={aceita:false,pacotes:[{t:'Camisola ou equipamento',s:'Visto em todas as corridas do mês',valorKz:25000},{t:'Boné, garrafa ou acessório',s:'Nas corridas em grupo',valorKz:10000},{t:'Fotos e vídeos com o material',s:'Conteúdo de demonstração',valorKz:15000}],eventosAno:4,publicoLuandaPct:80};
export function demoAccountProfile(base:Record<string,any>){
 return {...base,privacidade:{...base.privacidade,...privacidade},avisos:{...avisos},zonaPrivadaDefinida:zoneDefined,aceitaPatrocinios:kit.aceita};
}
const pointRules={semana3:120,recorde:200,desafio:150,metaEquipa:180,territorio:100,convite:50};
let history=[{delta:200,motivo:'recorde',quando:stamp(-1)},{delta:120,motivo:'semana3',quando:stamp(-2)},{delta:100,motivo:'territorio',quando:stamp(-3)},{delta:150,motivo:'desafio',quando:stamp(-5)},{delta:180,motivo:'metaEquipa',quando:stamp(-6)},{delta:50,motivo:'convite',quando:stamp(-8)},...Array.from({length:14},(_,i)=>({delta:120,motivo:'semana3',quando:stamp(-9-i*7)}))];
const earned=history.reduce((sum,h)=>sum+h.delta,0);
const levels=[0,100,300,600,1000,1500,2000,2800,3700,4800,6000,7500,9500,12000];
let points=earned;
export function demoAccountPoints(){const nivel=levels.filter(n=>n<=earned).length,next=levels[nivel]??null;return {pontos:points,ganhos:earned,nivel,proximoNivelEm:next,faltam:next===null?0:next-earned,comoGanhar:pointRules,limiteDiario:'Mais de 2 h de corrida por dia não dão pontos extra.',simulacao:true};}
const catalog=[
 {id:demoId(2101),parceiro:'Parceiro fictício MUNTU',titulo:'Garrafa de treino · demonstração',ambito:'parceiro',pontos:250,restantes:8},
 {id:demoId(2102),parceiro:'Loja fictícia de corrida',titulo:'Desconto ilustrativo · demonstração',ambito:'parceiro',pontos:600,restantes:3},
 {id:demoId(2103),parceiro:'Parceiro fictício MUNTU',titulo:'Medalha digital · demonstração',ambito:'parceiro',pontos:1000,restantes:null},
 {id:demoId(2104),parceiro:'Loja fictícia de corrida',titulo:'Acessório ilustrativo · esgotado',ambito:'parceiro',pontos:300,restantes:0},
];
const redemptions=new Map<string,{codigo:string;validoAte:string;pontosGastos:number;saldo:number;simulacao:boolean}>();
let inviteUsed=false;
const ownCode='DEMO00',friendCode='DEMO01';
const weekdays=['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'];
function calendar(ctx:Context,days:number){
 const now=Date.now(),end=now+days*86400000,items:any[]=[];
 for(const r of ctx.rooms??[]){
  const starts=Date.parse(r.comeca??'');
  if(!Number.isFinite(starts)||starts<now||starts>end||!r.euEstado||['recusado','saiu'].includes(r.euEstado)||!['aberta','a_decorrer','pausada'].includes(r.estado)||['cobranca','proposta'].includes(r.tipo))continue;
  const link=r.tipo==='evento'?'/eventos?id='+r.id:r.tipo==='corrida-grupo'?'/corrida-grupo?id='+r.id:r.tipo==='gvg'?'/gvg/equipa?id='+r.id:'/sala?id='+r.id;
  items.push({id:'sala:'+r.id,tipo:r.tipo,titulo:r.titulo,sub:[r.dados?.local?.nome,r.dados?.distanciaM?Math.round(r.dados.distanciaM/1000)+' km':null].filter(Boolean).join(' · '),quando:new Date(starts).toISOString(),estado:['inscrito','aceite','pago','pronto'].includes(r.euEstado)?'inscrito':r.euEstado==='convidado'?'talvez':'ver',link});
 }
 for(const r of ctx.races??[]){
  const closes=Date.parse(r.fecha??'');if(!Number.isFinite(closes)||closes<now||closes>end)continue;
  items.push({id:'corrida:'+r.id,tipo:'corrida',titulo:r.nome,sub:'Corrida assíncrona · demonstração',quando:new Date(closes).toISOString(),estado:r.inscrito&&!r.jaCorri?'inscrito':'ver',link:'/race?id='+r.id});
 }
 const base=new Date(now+3600000);
 for(const g of DEMO_GROUPS.filter(x=>x.estado==='activo')){
  for(const h of g.horarios){
   const dow=weekdays.indexOf(h.dia);if(dow<0)continue;
   const [hh,mm]=h.hora.split(':').map(Number);if(!Number.isFinite(hh)||!Number.isFinite(mm))continue;
   let at=Date.UTC(base.getUTCFullYear(),base.getUTCMonth(),base.getUTCDate()+((dow-base.getUTCDay()+7)%7),hh,mm)-3600000;
   if(at<now)at+=7*86400000;if(at>end)continue;
   const when=new Date(at).toISOString();
   items.push({id:'treino:'+g.id+':'+when,tipo:'treino',titulo:'Corrida do grupo · '+g.nome,sub:[h.hora,h.local,h.treino].filter(Boolean).join(' · '),quando:when,estado:'talvez',link:'/grupo?id='+g.id});
  }
 }
 const monthEnd=Date.UTC(base.getUTCFullYear(),base.getUTCMonth()+1,1)-3600000-60000;
 if(monthEnd>=now&&monthEnd<=end)items.push({id:'temporada:'+season(),tipo:'territorio',titulo:'Fecho da temporada de território',sub:'Os territórios recomeçam no dia 1',quando:new Date(monthEnd).toISOString(),estado:'ver',link:'/territorio'});
 return items.sort((a,b)=>a.quando.localeCompare(b.quando));
}
function kitOf(id:string,ctx:Context){
 if(id!==DEMO_ME.id)return null; // no invented sponsorship or commercial offers for another person
 const p=ctx.profile;
 return{atletaId:id,nome:p.nome,cor:p.cor,foto:p.foto??null,cidade:p.cidade??'Luanda',aceita:kit.aceita,seguidores:Number(p.seguidores??0),corridasMes:12,eventosAno:kit.eventosAno,vitorias:0,pacotes:kit.pacotes.map(x=>({...x})),publicoLuandaPct:kit.publicoLuandaPct,entregas:'Exemplo fictício',comissaoMuntu:0,simulacao:true};
}
export function demoSocialAccountRequest(path:string,method:string,body:unknown,ctx:Context):{handled:boolean;data?:unknown}{
 const [p,qs='']=path.split('?'),params=new URLSearchParams(qs),b=body as any;
 if(method==='GET'){
  if(p==='/eu/definicoes')return wrap({nome:DEMO_ME.nome,telefone:DEMO_ME.telefone,bi:{estado:'sem_bi'},carteira:50000,emergencia:emergency,soAmigosEscrevem:soAmigos,avisosLigados:3,preferencias:preferences,termos:{aceite:null}});
  if(p==='/termos')return wrap({versao:'DEMO',simulacao:true});
  if(p==='/eu/bi')return wrap({estado:'sem_bi',nome:null,numero:null,validade:null});
  if(p==='/eu/emergencia')return wrap({...emergency});
  if(p==='/eu/preferencias')return wrap({...preferences});
  if(p==='/eu/apagar')return wrap({disponivel:50000,cativo:0,desafios:[],gruposAdmin:DEMO_GROUPS.slice(0,1).map(g=>({id:g.id,nome:g.nome,temOutroAdmin:true}))});
  if(p==='/calendario')return wrap(calendar(ctx,Math.max(1,Math.min(120,Number(params.get('dias'))||45))));
  if(p==='/convites/meu')return wrap({codigo:ownCode,link:'https://example.invalid/demo-convite/'+ownCode,aceites:0,simulacao:true});
  if(p==='/recompensas')return wrap(demoAccountPoints());
  if(p==='/recompensas/historico')return wrap(history.slice(0,50));
  if(p==='/recompensas/catalogo')return wrap(catalog.map(x=>({...x})));
  if(p==='/territorio/classificacao'&&ctx.territory)return wrap({temporada:season(),lista:ctx.territory.features.map(f=>f.properties).sort((a,b)=>Number(b.km2)-Number(a.km2)).map((x,i)=>({...x,pos:i+1})),simulacao:true});
  const m=p?.match(/^\/atletas\/([^/]+)\/media-kit$/);if(m){const data=kitOf(m[1]!,ctx);return data?wrap(data):miss;}
 }
 if(method==='PATCH'&&p==='/eu/mensagens'&&typeof b?.soAmigos==='boolean'){soAmigos=b.soAmigos;return wrap({soAmigosEscrevem:soAmigos});}
 if(method==='PATCH'&&p==='/eu/preferencias'){
  if(!['pt','en','fr'].includes(b?.lingua)||!['km','mi'].includes(b?.distancia)||!['minkm','kmh'].includes(b?.ritmo)||!['segunda','domingo'].includes(b?.semana))return miss;
  preferences={lingua:b.lingua,distancia:b.distancia,ritmo:b.ritmo,semana:b.semana};return wrap({...preferences});
 }
 // Do not retain a real ID, actual emergency contact or account deletion in a demo.
 if(method==='PATCH'&&p==='/eu/privacidade'){
  if(['todos','seguidores','amigos','eu'].includes(b?.actividades))privacidade.actividades=b.actividades;
  if(['nome','iniciais','anonimo'].includes(b?.nomeRankings))privacidade.nomeRankings=b.nomeRankings;
  for(const k of ['localizacaoAoVivo','espectadores','zonaPrivada'] as const)if(typeof b?.[k]==='boolean')privacidade[k]=b[k];
  return wrap(demoAccountProfile(ctx.profile));
 }
 if(method==='PATCH'&&p==='/eu/avisos'){
  for(const k of ['max3','silencio'] as const)if(typeof b?.[k]==='boolean')avisos[k]=b[k];
  return wrap(demoAccountProfile(ctx.profile));
 }
 // Never retain real GPS coordinates from a demonstration.
 if(p==='/eu/zona-privada'&&method==='PUT'){zoneDefined=true;return wrap({zonaPrivadaDefinida:true,raioM:500,simulacao:true});}
 if(p==='/eu/zona-privada'&&method==='DELETE'){zoneDefined=false;return wrap({zonaPrivadaDefinida:false,simulacao:true});}
 if(method==='PUT'&&p==='/eu/media-kit'){
  if(typeof b?.aceita!=='boolean'||!Array.isArray(b?.pacotes)||b.pacotes.length>8||b.pacotes.some((x:any)=>typeof x.t!=='string'||x.t.trim().length<2||x.t.length>60||typeof x.s!=='string'||x.s.length>80||!Number.isInteger(x.valorKz)||x.valorKz<0||x.valorKz>10000000))return miss;
  kit={...kit,aceita:b.aceita,pacotes:b.pacotes.map((x:any)=>({t:x.t,s:x.s,valorKz:x.valorKz}))};
  for(const k of ['eventosAno','publicoLuandaPct']as const)if(Number.isInteger(b[k])&&b[k]>=0&&b[k]<=(k==='eventosAno'?500:100))kit[k]=b[k];
  return wrap(kitOf(DEMO_ME.id,ctx));
 }
 if(method==='POST'&&p?.startsWith('/convites/')&&p.endsWith('/aceitar')){
  const code=p.split('/')[2]?.toUpperCase();
  if(code!==friendCode||inviteUsed)return miss;
  inviteUsed=true;
  const friend=DEMO_PEOPLE.at(-1)!;friend.segues=true;friend.segueTe=true;
  return wrap({amigoDe:friend.id,simulacao:true});
 }
 if(method==='POST'&&p==='/recompensas/trocas'){
  const x=catalog.find(r=>r.id===b?.itemId),key=b?.chaveIdempotencia;
  if(!x||typeof key!=='string'||key.length<8||key.length>80)return miss;
  const k=x.id+':'+key,prev=redemptions.get(k);if(prev)return wrap({...prev,repetido:true});
  if(x.restantes===0||points<x.pontos)return miss;
  if(x.restantes!==null)x.restantes--;
  points-=x.pontos;history.unshift({delta:-x.pontos,motivo:'troca',quando:stamp()});
  const result={codigo:'DEMO-NÃO-UTILIZAR-'+String(redemptions.size+1).padStart(3,'0'),validoAte:stamp(30),pontosGastos:x.pontos,saldo:points,simulacao:true};
  redemptions.set(k,result);return wrap(result);
 }
 return miss;
}
