import {demoSocialAccountRequest,demoAccountProfile,demoAccountPoints} from './demo-social-account';
import {demoOrganizerRooms,demoOrganizerRequest} from './demo-organizer';
import {demoRunningRequest} from './demo-running-routes';
import {demoTerritoryProfileRequest} from './demo-territory-profile';
import {demoGvgRooms,demoGvgRequest} from './demo-gvg';
import {demoGameCreationRequest,demoCreatedRooms} from './demo-game-creation';
import {demoGroupSettingsRequest,demoGroupPage} from './demo-group-settings';
import {demoFeedRequest} from './demo-feed';
/** Fictional, isolated, read-only city preview. No request here touches the real API. */
import {DEMO_CENTER,DEMO_ID,DEMO_SESSION} from './demo-config';
import {DEMO_ME,DEMO_PEOPLE,DEMO_GROUPS,DEMO_SOCIAL_ROOMS,DEMO_FEED,demoSocialRequest} from './demo-community';
import type {TerritoryFC,RealMapProps} from '../realmap.types';
import {dist,type LL} from './geo';
import {demoPaymentRequest,demoQuota,DEMO_QUOTA_GROUP,DEMO_CHARGE,demoCharges} from './demo-payment';
const now=Date.now(),ago=(m:number)=>new Date(now-m*60000).toISOString(),future=(m:number)=>ago(-m);
const id=(n:number)=>'019a0000-0000-7000-8000-'+String(n).padStart(12,'0');
const colors=['#2f6f8f','#7953ad','#a36c22','#328777','#ba537d','#597cba','#5c8b35','#a94d42'];
const loc=(x:number,y:number):LL=>({latitude:DEMO_CENTER.latitude+y*.009/1000,longitude:DEMO_CENTER.longitude+x*.0091/1000});
const centers=[[-275,190],[150,250],[335,-20],[-155,-240],[370,380],[-450,-235],[630,90],[-560,450],[75,610],[-700,10],[570,-380],[-80,-580],[-315,670],[810,520]];
const at=(i:number)=>loc(...(centers[i%centers.length] as [number,number]));
const people=DEMO_PEOPLE.slice(0,14);
function ring(c:LL,i:number,r:number){
 const angles=[0,.57,1.25,1.91,2.61,3.24,3.87,4.58,5.31,5.77];
 const poly=angles.map((a,j)=>{const radius=r*(.82+((i*13+j*7)%9)*.035);return[c.longitude+Math.cos(a)*radius*.0000091,c.latitude+Math.sin(a)*radius*.000009]});
 poly.push(poly[0]!);return poly;
}
export const DEMO_TERRITORY:TerritoryFC={type:'FeatureCollection',features:[
 {type:'Feature',properties:{atletaId:DEMO_ID,nome:'O teu território',cor:'#c8640c',eu:true,km2:.07},geometry:{type:'MultiPolygon',coordinates:[[ring(loc(-30,0),0,155)]]}},
 ...people.map((p,i)=>({type:'Feature' as const,properties:{atletaId:p.id,nome:p.nome.split(' ')[0]+' · território',cor:p.cor||colors[i%colors.length]!,eu:false,km2:.04+(i%4)*.01},geometry:{type:'MultiPolygon' as const,coordinates:[[ring(at(i),i,110+(i%4)*8)]]}})),
]};
export function demoRunners(seconds:number):NonNullable<RealMapProps['peers']>{
 return people.map((p,i)=>{
  const c=at(i),phase=(seconds*(.012+(i%3)*.003)+i*.81);
  const r=45+(i%4)*12;
  return{id:p.id,nome:p.nome,pos:{latitude:c.latitude+Math.sin(phase)*r*.000009,longitude:c.longitude+Math.cos(phase)*r*.0000091},demo:true,world:true,color:p.cor||colors[i%colors.length]};
 });
}
function routeAround(c:LL,r:number,n=20){return Array.from({length:n+1},(_,i)=>({latitude:c.latitude+Math.sin(i/n*Math.PI*2)*r*.000009,longitude:c.longitude+Math.cos(i/n*Math.PI*2)*r*.0000091}));}
const photo=null;
const profile={...(demoSocialRequest('/atletas/'+DEMO_ID,'GET').data as Record<string,unknown>),...DEMO_ME,utilizador:'carlos.demo',cidade:'Luanda',cor:'#c8640c',foto:photo,sexo:'m',nivel:2,objectivoSemanal:4,marcas:{'5k':1424,'10k':3060},seguidores:48,seguidos:35,biografia:'Demonstração fictícia · corredor de Luanda',privacidade:{actividades:'todos',zonaPrivada:false,perfil:'todos'},actividades:[]};
const activities:any[]=Array.from({length:12},(_,i)=>({id:id(500+i),desporto:'corrida',inicio:ago((i+1)*1260),fim:ago((i+1)*1260-33),distanciaM:6300+i%4*1100,segundos:1900+i%4*370,duracaoS:1900+i%4*370,ritmoS:302+i*3,titulo:['Volta matinal','Ritmo constante','Longão do sábado','Marginal ao nascer do sol'][i%4],atletaId:DEMO_ID,tempoMovimentoS:1900+i%4*370,ritmoSKm:302+i*3,aplausos:{meu:false,total:5+i},percurso:routeAround(DEMO_CENTER,350+i*20).map(p=>[p.latitude,p.longitude]),pontos:routeAround(DEMO_CENTER,350+i*20).map((p,j)=>[p.latitude,p.longitude,j*30]),fonte:'telefone',visibilidade:'todos'}));
let notices=[
 {id:id(700),tipo:'convite',categoria:'desafios',titulo:'André lançou um desafio',texto:'5 km na Marginal, domingo às 06h30.',quando:ago(5),lido:false,quem:people[0]?{atletaId:people[0].id,...people[0]}:null,link:'/desafio/convite?id='+id(401)},
 {id:id(701),tipo:'recorde',categoria:'desafios',titulo:'Novo melhor tempo nos 5 km',texto:'23 min 44 s. Continua assim!',quando:ago(27),lido:false,link:'/evolucao'},
 {id:id(702),tipo:'grupo',categoria:'grupo',titulo:'Treino do grupo confirmado',texto:'A equipa combinou a volta de sábado.',quando:ago(66),lido:false,link:'/comunidade'},
 {id:id(703),tipo:'territorio_conquistado',categoria:'desafios',titulo:'Conquistaste uma nova zona',texto:'O teu território cresceu 0,07 km².',quando:ago(160),lido:true,link:'/territorio/meu'},
];
const names=['Despique da Marginal','Foge na Baía','Revezamento do bairro','Sombra dos 5 km','Duelo à distância','Volta em equipas'];
const games=['corrida','foge','revezamento','sombra','percurso','corrida'];
const eventRooms=names.map((titulo,i)=>{
 const p=at(i+1),dono=i===2,owner=dono?profile:people[i%people.length]??profile;
 const members=[{atletaId:owner.id,nome:owner.nome,cor:owner.cor,foto:null,papel:'organizador',estado:'aceite',eu:dono,dados:{},equipa:null},...people.slice(i+2,i+5).map(p=>({atletaId:p.id,nome:p.nome,cor:p.cor,foto:null,papel:'atleta',estado:'aceite',eu:false,equipa:null,dados:{}})),...(!dono&&i===0?[{atletaId:DEMO_ID,nome:profile.nome,cor:profile.cor,foto:null,papel:'atleta',estado:'convidado',eu:true,dados:{},equipa:null}]:[])];
 const onde=i===3||i===4?'distancia':'presencial' as const;
 const dados={jogo:games[i],onde,formato:i===2?'equipas':i===1?'grupo':'duelo',distanciaM:i===2?10000:5000,entradaKz:0,vagas:i===2?8:6,local:onde==='presencial'?{nome:'Talatona · ponto de encontro',lat:p.latitude,lng:p.longitude}:null,respostasAte:future(1440),premios:[],publico:true,regras:{gps:true}};
 return{id:id(401+i),tipo:'desafio',titulo,dados,estado:'aberta',dono,donoId:owner.id,gerir:dono,euEstado:dono?'aceite':i===0?'convidado':null,eu:dono||i===0?{papel:dono?'organizador':'atleta',estado:dono?'aceite':'convidado',dados:{},equipa:null}:null,comeca:future(220+i*480),criadaEm:ago(480),visibilidade:'publica',grupoId:null,participantes:members.length,membros:members};
});
const open=eventRooms.map((r,i)=>({id:r.id,tipo:r.tipo,titulo:r.titulo,jogo:r.dados.jogo,formato:r.dados.formato,onde:r.dados.onde,local:r.dados.local?.nome??null,ponto:r.dados.local?{latitude:r.dados.local.lat,longitude:r.dados.local.lng}:null,distanciaM:r.dados.distanciaM,inscritos:r.participantes,vagas:r.dados.vagas,entradaKz:0,comeca:r.comeca,eu:r.euEstado,organizador:{nome:r.membros[0]?.nome??'MUNTU'}}));
const next={...open[2],dono:true,linha:'Ana e Nelson confirmaram · faltam 2 vagas',sub:'Revezamento · Talatona · sábado 06h00'};
const races=['5 km ao nascer do sol','10 km da Marginal','Corrida de fim de semana'].map((nome,i)=>({id:id(610+i),nome,distanciaM:i===1?10000:5000,estado:'aberta',inscrito:i===0,jaCorri:false,inscritos:18+i*12,jaCorreram:4+i*3,segundosParaFechar:86400*(i+1),organizador:people[i]?.nome??'MUNTU',vagas:60,abre:ago(1000),fecha:future(1440*(i+1)),categorias:['geral','feminino','masculino'],regras:['GPS obrigatório','Uma tentativa por corredor'],minhaMarcaS:1424}));
const leaderboard={eu:{posicao:4},lista:people.slice(0,10).map((p,i)=>({atletaId:p.id,nome:p.nome,cor:p.cor,pos:i+1,valor:1300+i*33,tempoS:1300+i*33,distanciaM:5000,eu:false}))};
const extraRooms=[

 {...eventRooms[2],id:id(431),tipo:'desafio-marca',titulo:'Desafio Mês em Movimento',estado:'aberta',grupoId:null,dados:{...eventRooms[2]!.dados,marca:'MUNTU · parceiro fictício',meta:50,distanciaM:50000,premio:'Medalha de demonstração',descricao:'Acumula 50 km neste mês. Participação de demonstração.'}}
];
const finishedDuel={...eventRooms[0]!,id:id(409),titulo:'Duelo dos 5 km · concluído',estado:'terminada',dono:true,gerir:true,euEstado:'pronto',eu:{papel:'organizador',estado:'pronto',dados:{},equipa:null},comeca:ago(90),dados:{...eventRooms[0]!.dados,percurso:activities[0].percurso},membros:[{atletaId:DEMO_ID,nome:profile.nome,cor:profile.cor,foto:null,papel:'organizador',estado:'pronto',eu:true,dados:{},equipa:null},{atletaId:people[0]!.id,nome:people[0]!.nome,cor:people[0]!.cor,foto:null,papel:'atleta',estado:'pronto',eu:false,dados:{},equipa:null}]};
const relayRoster=[profile,...people.slice(0,5)].map((p,i)=>({atletaId:p.id,nome:p.nome,cor:p.cor,foto:null,papel:i===0||i===3?'capitao':'atleta',estado:'pronto',eu:i===0,equipa:i<3?'Marginal':'Talatona',dados:{checkin:ago(40),etapa:i%3+1,etapaFeita:false}}));
const relayRoom={...eventRooms[2]!,id:id(410),tipo:'despique-vivo',titulo:'Estafeta da Marginal · DEMO',estado:'a_decorrer',euEstado:'pronto',eu:{papel:'capitao',estado:'pronto',dados:relayRoster[0]!.dados,equipa:'Marginal'},membros:relayRoster,participantes:relayRoster.length,comeca:ago(12),dados:{...eventRooms[2]!.dados,equipas:['Marginal','Talatona'],porEquipa:3,etapas:3,kmEtapa:2,valorKz:0,ordem:{Marginal:relayRoster.slice(0,3).map(x=>x.atletaId),Talatona:relayRoster.slice(3).map(x=>x.atletaId)},inicioEm:ago(12)}};
const duelResults={titulo:finishedDuel.titulo,provisorio:false,classificacao:finishedDuel.membros.map((m,i)=>({...m,lugar:i+1,totalS:1424+i*53,distanciaM:5000,penalizacaoS:0,premio:0,actividadeId:i===0?activities[0].id:null})),momentos:[]};
const groupRooms=[...DEMO_SOCIAL_ROOMS,...eventRooms,...extraRooms,finishedDuel,relayRoom];
const ownPosts:any[]=activities.slice(0,6).map((a,i)=>({id:id(810+i),tipo:'corrida',media:[{tipo:'foto',url:'demo:runprint:'+a.id}],actividade:a,aplausos:{meu:false,total:14+i*3},atletaId:DEMO_ID,nome:profile.nome,cor:profile.cor,foto:null,legenda:['Corrida de manhã em Talatona.','Mais quilómetros, mais energia.','Longão com a equipa.'][i%3],em:a.inicio,eu:true,sobreposicao:false}));

// Visible sample entries on the fictional runner's public profile and feed.
ownPosts.unshift({id:id(825),tipo:'texto',media:[],actividade:null,aplausos:{meu:false,total:12},comentarios:3,atletaId:DEMO_ID,nome:profile.nome,cor:profile.cor,foto:null,legenda:'Mais um objetivo: fechar 100 km este mês. Quem vai correr na Marginal sábado?',em:ago(32),eu:true,sobreposicao:false,visibilidade:'todos'});
ownPosts.unshift({id:id(826),tipo:'foto',media:[{tipo:'foto',url:'demo:runprint:'+activities[0].id}],actividade:activities[0],aplausos:{meu:false,total:31},comentarios:7,atletaId:DEMO_ID,nome:profile.nome,cor:profile.cor,foto:null,legenda:'A melhor hora de Luanda. Corrida matinal concluída!',em:ago(14),eu:true,sobreposicao:false,visibilidade:'todos'});
ownPosts.push({id:id(827),tipo:'video',media:[{tipo:'video',url:'demo:video:grupo',duracaoS:4}],actividade:null,aplausos:{meu:false,total:20},comentarios:2,atletaId:DEMO_ID,nome:profile.nome,cor:profile.cor,foto:null,legenda:'Momentos ilustrativos do treino em grupo.',em:ago(1440),eu:true,sobreposicao:false,visibilidade:'todos'});
export class DemoBlocked extends Error{constructor(public code:string,message:string){super(message);}}
const get=(v:unknown)=>v; // all returned data is process-local, never a server response
export function demoWorldRequest(path:string,method:string,body?:unknown):unknown{
 const [p,query='']=path.split('?'),params=new URLSearchParams(query);
 const feed=demoFeedRequest(path,method,body,ownPosts,activities);if(feed.handled)return feed.data;
 const settings=demoGroupSettingsRequest(path,method,body);if(settings.handled)return settings.data;
 const running=demoRunningRequest(path,method,body,{activities,profile,races,leaderboard});if(running.handled)return running.data;
 const account=demoSocialAccountRequest(path,method,body,{profile,rooms:[...demoGvgRooms(),...demoOrganizerRooms(),...demoCreatedRooms(),...groupRooms],races,territory:DEMO_TERRITORY});if(account.handled)return account.data;
 const territoryProfile=demoTerritoryProfileRequest(path,method,body,DEMO_TERRITORY,activities);if(territoryProfile.handled&&'data' in territoryProfile)return territoryProfile.data;
 const gvg=demoGvgRequest(path,method,body);if(gvg.handled)return gvg.data;
 const organizer=demoOrganizerRequest(path,method,body);if(organizer.handled)return organizer.data;
 const created=demoGameCreationRequest(path,method,body);if(created.handled)return created.data;
 const payment=demoPaymentRequest(path,method,body);if(payment.handled)return payment.data;
 // Users never authenticate, contact a real person, or pay through this preview.
 if(p==='/auth/social')return {google:false,apple:false};
 if(p==='/auth/codigo'&&method==='POST'){if((body as any)?.telefone!=='923100001')throw new DemoBlocked('DEMO','Usa o número de demonstração 923 100 001. Nenhum SMS será enviado.');return{codigoDev:'123456',reenviarEm:60};}
 if(p==='/auth/verificar'&&method==='POST'){if((body as any)?.codigo!=='123456'||(body as any)?.telefone!=='923100001')throw new DemoBlocked('DEMO','Usa o código de demonstração 123456.');return{...DEMO_SESSION,novo:false,perfilCompleto:true};}
 if(p==='/auth/renovar')return DEMO_SESSION;
 if(p==='/auth/sair')return{ok:true};
 if(method==='POST'&&(p==='/avisos/lidos'||/^[/]avisos[/][^/]+[/]lido$/.test(p!))){const target=p==='/avisos/lidos'?null:p!.split('/')[2];notices=notices.map(n=>!target||n.id===target?{...n,lido:true}:n);return{ok:true};}
 if(method==='POST'&&p==='/actividades'){
   const b=body as any;const pts=Array.isArray(b?.pontos)?b.pontos:[];if(b?.desporto!=='corrida'||pts.length<2)throw new DemoBlocked('DEMO','Grava uma corrida simulada primeiro.');
   let distance=0;for(let i=1;i<pts.length;i++)distance+=dist({latitude:pts[i-1][0],longitude:pts[i-1][1]},{latitude:pts[i][0],longitude:pts[i][1]});
   const tempo=Math.max(1,Number(b.tempoMovimentoS??pts.at(-1)?.[2]??1)),a={...b,id:b.id??id(599),atletaId:DEMO_ID,distanciaM:Math.round(distance),tempoMovimentoS:tempo,ritmoSKm:Math.round(tempo/Math.max(.01,distance/1000)),percurso:pts.map((p:number[])=>p.slice(0,2)),aplausos:{meu:false,total:0},parciais:[]};activities.unshift(a);return {...a,pontosGanhos:0,recordes:[],conquistas:[],territorio:{conquistado:false}};
 }
 if(method==='GET'){
  if(p==='/eu')return demoAccountProfile({...profile,cor:DEMO_ME.cor});
  if(p==='/eu/inicio')return{nome:profile.nome,semana:{feitos:3,objectivo:4},territorio:{km2:.07,celulas:10},avisosPorLer:notices.filter(n=>!n.lido).length,pontos:{...demoAccountPoints(),saldo:demoAccountPoints().pontos,total:demoAccountPoints().ganhos}};
  if(p==='/actividades')return activities;
  if(p==='/segmentos/'+activities[0].id)return {nome:'Volta matinal · demonstração',distanciaM:activities[0].distanciaM,pontos:activities[0].percurso,eu:{tempoS:activities[0].tempoMovimentoS,posicao:1,vezes:3},lider:{nome:profile.nome,tempoS:activities[0].tempoMovimentoS},total:3,classificacao:[{atletaId:DEMO_ID,nome:profile.nome,cor:profile.cor,posicao:1,tempoS:activities[0].tempoMovimentoS,quando:activities[0].inicio,eu:true}]};
  if(p==='/publicacoes'&&params.get('atleta')===DEMO_ID)return params.get('tipo')==='video'?[]:ownPosts;
  const ownPost=ownPosts.find(post=>p==='/publicacoes/'+post.id);if(ownPost)return ownPost;
  const activity=activities.find(a=>p==='/actividades/'+a.id);if(activity)return activity;
  const shared=DEMO_FEED.find(a=>p==='/actividades/'+a.id);if(shared)return {...shared,tempoMovimentoS:shared.tempoS,percurso:routeAround(at(Math.max(0,people.findIndex(x=>x.id===shared.atletaId))),shared.distanciaM/(2*Math.PI),32).map(p=>[p.latitude,p.longitude]),parciais:[]};
  if(p==='/avisos')return params.has('categoria')?notices.filter(n=>n.categoria===params.get('categoria')):notices;
  if(p==='/territorio')return {...DEMO_TERRITORY,temporada:new Date(now).toISOString().slice(0,7)};
  if(p==='/territorio/classificacao')return{lista:DEMO_TERRITORY.features.map((f,i)=>({...f.properties,pos:i+1}))};
  if(p==='/territorio/meu')return{nome:'O teu território',cor:'#c8640c',km2:.07,celulas:10,temporada:new Date(now).toISOString().slice(0,7)};
  if(p==='/lugar')return{cidade:'Luanda',zona:'Talatona · demonstração'};
  if(p==='/competir')return{proximo:next,aoVivo:0,aoVivoId:null,aoVivoTipo:null,organizar:3,marcas:1};
  if(p==='/desafios/abertos')return open;
  if(p==='/salas/'+finishedDuel.id+'/resultados')return duelResults;
  if(p==='/salas')return [...demoGvgRooms(),...demoOrganizerRooms(),...demoCreatedRooms(),...groupRooms].filter(r=>(!params.has('tipo')||r.tipo===params.get('tipo'))&&(!params.has('grupoId')||r.grupoId===params.get('grupoId')));
  const room=groupRooms.find(r=>p==='/salas/'+r.id);if(room)return room;
  if(p==='/corridas')return races;
  const race=races.find(r=>p==='/corridas/'+r.id);if(race)return race;
  if(p?.startsWith('/corridas/')&&p.endsWith('/classificacao')||p==='/rankings')return leaderboard;
  if(p==='/conquistas')return{feitas:8,total:18,lista:[]};
  if(p==='/evolucao')return{estaSemanaKm:24.1,corridasSemana:3,recuperacao:86,marcas:profile.marcas,semana:[],lista:[]};
  if(p==='/corridas-mapa')return[];
  if(p==='/percursos/sugestoes'){const km=Math.max(3,Math.min(10,Number(params.get('km')??5)));return{sugestoes:[.94,1,1.06].map((f,i)=>({id:'demo-route-'+i,distanciaM:Math.round(km*1000*f),duracaoS:Math.round(km*f*330),pontos:routeAround(loc(80*i,90*i),km*1000*f/(2*Math.PI),32).map(p=>[p.latitude,p.longitude])}))};}
  if(p==='/atletas/'+DEMO_ID||p==='/atletas/'+DEMO_ID+'/perfil')return demoAccountProfile({...profile,cor:DEMO_ME.cor});
  const gmatch=p?.match(/^[/]grupos[/]([^/]+)(?:[/](.*))?$/);
  const g=gmatch&&DEMO_GROUPS.find(g=>g.id===gmatch[1]);if(g){
   const part=gmatch![2]??'',q=demoQuota(g.id);
   if(part==='quota')return q;
   if(part===''||part==='pagina'){const result=demoSocialRequest(path,'GET').data as any;return demoGroupPage(g.id,{...result,modulos:{quotas:g.id===DEMO_QUOTA_GROUP,horarios:true,ritmos:true,sos:true,desafios:true},quota:g.id===DEMO_QUOTA_GROUP?q:null});}
   if(part==='caixa')return{grupo:g.nome,saldo:28000,entrouMes:15000,saiuMes:3500,porReceber:5000,podeCobrar:g.id===DEMO_QUOTA_GROUP,podeGerirCaixa:g.id===DEMO_QUOTA_GROUP,cobrancas:g.id===DEMO_QUOTA_GROUP?[{id:DEMO_CHARGE,tipo:'quota',titulo:'Quota mensal de demonstração',valorKz:q.valorKz,pessoas:g.membros,pago:20000,alvo:25000},...demoCharges()]:[],atraso:{n:2,valorKz:5000}};
   if(part==='pessoas'||part.startsWith('pessoas/')){
    const ms=demoSocialRequest('/grupos/'+g.id+'/membros','GET').data as any[]??[];
    const mapped=ms.map((m,i)=>({...m,sub:m.papel==='capitao'?'Capitão · grupo de ritmo A':'Corredor · grupo de ritmo '+(m.grupoRitmo??'B'),etiqueta:i%4===0?'Capitão':null,treinos:4+i,gruposRitmo:g.gruposRitmo,podeGerir:g.id===DEMO_QUOTA_GROUP,podeCobrar:g.id===DEMO_QUOTA_GROUP,podeIsentar:g.id===DEMO_QUOTA_GROUP}));
    if(part.startsWith('pessoas/')){const x=mapped.find(m=>m.atletaId===part.slice(8));if(x)return x;}
    const search=(params.get('q')??'').toLowerCase(),filter=params.get('filtro')??'todos';
    return{contagem:{todos:mapped.length,atraso:0,capitaes:mapped.filter(m=>m.papel==='capitao').length,novos:2,inactivos:0,pedidos:0},lista:mapped.filter(m=>(!search||m.nome.toLowerCase().includes(search))&&(filter==='todos'||filter==='capitaes'&&m.papel==='capitao'||filter==='novos'&&mapped.indexOf(m)<2)),podeGerir:g.id===DEMO_QUOTA_GROUP,podeCobrar:g.id===DEMO_QUOTA_GROUP};
   }
  }

 }
 const social=demoSocialRequest(path,method,body);
 if(social.handled)return get(social.data);
 // Deliberately fail closed, rather than sending any test action to a real server.
 throw new DemoBlocked('DEMO_APENAS',method==='GET'?'Este detalhe ainda não tem dados de demonstração.':'Modo demonstração: esta operação não altera dados reais.');
}
