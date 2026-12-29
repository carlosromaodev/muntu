/** Isolated local counterparts for the running/history/virtual competition
 * routes. Synthetic identifiers and activities only; no network, payments,
 * SMS or access to physical sensors. */
import {DEMO_ME,DEMO_PEOPLE,DEMO_FEED,demoId} from './demo-community';
const ok=(data:unknown)=>({handled:true,data});
const no={handled:false};
const now=()=>new Date().toISOString(),future=(days:number)=>new Date(Date.now()+days*86400000).toISOString();
let serial=22600;
const users=[DEMO_ME,...DEMO_PEOPLE];
const timers=[{id:demoId(serial++),nome:'Intervalos da manhã',tipo:'livre',trabalhoS:60,descansoS:45,rondas:6},{id:demoId(serial++),nome:'Acelerações leves',tipo:'livre',trabalhoS:20,descansoS:40,rondas:8}];
const storedRoutes:any[]=[];
const relaySample=(nome:string,metaKm:number,ids:string[],feitos=0,id=demoId(serial++))=>({id,nome,metaKm,feitosKm:feitos,pct:Math.round(feitos/metaKm*100),etapas:ids.length,segundosAtePrazo:5*86400,cumprida:feitos>=metaKm,prazo:future(5),contribuicao:ids.map((id,i)=>{const p=users.find(u=>u.id===id)!;return{atletaId:p.id,nome:p.nome,cor:p.cor,eu:id===DEMO_ME.id,km:feitos/ids.length,pct:Math.round(100/ids.length),ritmoSKm:330+i*12}}),aVezDe:{atletaId:ids[0],nome:users.find(u=>u.id===ids[0])?.nome??'Corredor'}});
const relays=[relaySample('100 km em equipa',100,[DEMO_ME.id,...DEMO_PEOPLE.slice(0,3).map(p=>p.id)],64),relaySample('Marginal · 50 km',50,[DEMO_ME.id,...DEMO_PEOPLE.slice(4,7).map(p=>p.id)],32)];
const chases:any[]=[{id:demoId(serial++),adversario:DEMO_PEOPLE[0],papel:'perseguidor',vantagem:{tipo:'tempo',valor:40},hipotesePerseguidor:.52,distanciaM:5000,estado:'enviado',euRecebi:true},{id:demoId(serial++),adversario:DEMO_PEOPLE[1],papel:'perseguido',vantagem:{tipo:'distancia',valor:120},hipotesePerseguidor:.49,distanciaM:3000,estado:'aceite',euRecebi:true}];
const completed=new Map<string,{tempoS:number;activityId?:string}>();
const safeIds=(x:unknown)=>Array.isArray(x)?[...new Set(x.filter((id):id is string=>typeof id==='string'&&DEMO_PEOPLE.some(p=>p.id===id)))]:[];
const validNumber=(x:unknown,min:number,max:number)=>typeof x==='number'&&Number.isFinite(x)&&x>=min&&x<=max;
const routeData=(a:any,i:number)=>({id:a.id,nome:a.titulo??`Volta de Talatona ${i+1}`,distanciaM:a.distanciaM,pontos:a.percurso??[],vezes:i%4+1,melhorS:a.tempoMovimentoS??a.tempoS,criado:a.inicio,zona:'Talatona',aM:90+i*95});
type Context={activities:any[];profile:any;races:any[];leaderboard:any};
let seeded=false;
export function demoRunningRequest(path:string,method:string,body:unknown,ctx:Context):{handled:boolean;data?:unknown}{
 const [p,query='']=path.split('?'),q=new URLSearchParams(query),b=body as any??{}, {activities,profile,races,leaderboard}=ctx;
 if(!seeded){seeded=true;const completedRace=races[2];if(completedRace){completedRace.inscrito=true;completedRace.jaCorri=true;completed.set(completedRace.id,{tempoS:1638,activityId:activities[0]?.id});}}
 if(method==='GET'&&p==='/evolucao'){
  const period=q.get('periodo')??'semana',data=Object.entries(profile.marcas??{}).filter(([,v])=>typeof v==='number').map(([metrica,segundos])=>({metrica,segundos,data:now()}));
  return ok({estaSemanaKm:24.1,kmPorSemana:[11.4,15.8,20.2,17.3,22.8,26.4,19.5,24.1],recuperacao:86,corridasSemana:3,semanasSeguidas:6,vsMediaPct:8,marcas:data,periodo:period==='mes'?{rotulos:['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez'],km:[10,20,38,52,60,71,82,90,74,68,82,96]}:period==='ano'?{rotulos:['2022','2023','2024','2025','2026'],km:[10,80,160,430,690]}:null});
 }
 if(method==='GET'&&p==='/eu/saude')return ok({ligado:false,fonte:null,fcRepouso:null,vo2:null,sonoMin:null,passos:null});
 if(p==='/temporizadores'){
  if(method==='GET')return ok(timers);
  if(method==='POST'&&b.tipo==='livre'&&typeof b.nome==='string'&&b.nome.trim().length>=2&&b.nome.length<=40&&[b.trabalhoS,b.descansoS,b.rondas].every(Number.isInteger)&&validNumber(b.trabalhoS,5,3600)&&validNumber(b.descansoS,0,3600)&&validNumber(b.rondas,1,100)){const t={id:demoId(serial++),nome:b.nome.trim(),tipo:'livre',trabalhoS:b.trabalhoS,descansoS:b.descansoS,rondas:b.rondas};timers.unshift(t);return ok(t);}
 }
 if(method==='DELETE'&&p?.startsWith('/temporizadores/')){const i=timers.findIndex(t=>t.id===p.split('/')[2]);if(i>=0){timers.splice(i,1);return ok({ok:true})}}
 if(method==='GET'&&p==='/percursos/meus')return ok({mes:{corridas:activities.length,km:activities.reduce((n,a)=>n+a.distanciaM,0)/1000,percursos:activities.length},percursos:activities.filter(a=>a.percurso?.length>1).slice(0,8).map(routeData)});
 if(method==='GET'&&p==='/percursos/perto')return ok(activities.filter(a=>a.percurso?.length>1).slice(0,5).map(routeData).filter(r=>r.aM<=Number(q.get('raio')??1000)));
 if(p==='/percursos/guardados'){
  if(method==='GET')return ok(storedRoutes);
  if(method==='POST'&&typeof b.nome==='string'&&Array.isArray(b.pontos)&&b.pontos.length>=2&&b.pontos.length<=500&&b.pontos.every((p:any)=>Array.isArray(p)&&validNumber(p[0],-90,90)&&validNumber(p[1],-180,180))){const route={id:demoId(serial++),nome:b.nome.slice(0,60),pontos:b.pontos,distanciaM:Number(b.distanciaM)||0,criado:now()};storedRoutes.unshift(route);return ok(route)}
 }
 const shadow=p?.match(/^\/actividades\/([^/]+)\/sombra$/);
 if(method==='GET'&&(shadow||p==='/sombra/melhor')){
  const metric=q.get('metrica')??'5k',target=Number(metric.replace('k',''))*1000,all=[...activities,...DEMO_FEED],a=shadow?all.find(a=>a.id===shadow[1]||a.actividadeId===shadow[1]):activities.find(a=>a.distanciaM>=target);
  if(!a)return no;
  const distance=shadow?a.distanciaM:target,tempo=Math.round((a.ritmoSKm??330)*distance/1000);
  return ok({actividadeId:a.id??a.actividadeId,distanciaM:distance,tempoS:tempo,serie:Array.from({length:31},(_,i)=>[Math.round(distance*i/30),Math.round(tempo*i/30)])});
 }
 const review=p?.match(/^\/actividades\/([^/]+)\/revisao$/);
 if(method==='POST'&&review){const a=activities.find(a=>a.id===review[1]);if(a&&['revisao','em_analise'].includes(a.estado)){a.estado='em_analise';return ok({ok:true,estado:a.estado})}}
 if(p==='/estafetas'){
  if(method==='GET')return ok(relays);
  if(method==='POST'&&typeof b.nome==='string'&&b.nome.trim().length>=3&&validNumber(b.metaKm,1,5000)){const ids=safeIds(b.membros);if(ids.length<1||ids.length>11)return no;const r=relaySample(b.nome.trim().slice(0,60),b.metaKm,[DEMO_ME.id,...ids]);relays.unshift(r);return ok(r);}
 }
 const relay=p?.match(/^\/estafetas\/([^/]+)(\/incentivar)?$/);
 if(relay){const r=relays.find(r=>r.id===relay[1]);if(r&&method==='GET'&&!relay[2])return ok(r);if(r&&method==='POST'&&relay[2]&&r.contribuicao.some(c=>!c.eu&&c.atletaId===b.para))return ok({ok:true,simulacao:true});}
 if(p==='/chase/sugestao'&&method==='GET'){const p=DEMO_PEOPLE.find(p=>p.id===q.get('adversarioId')),dist=Number(q.get('distanciaM'));if(p&&validNumber(dist,1000,50000))return ok({perseguidor:{...DEMO_ME,previstoS:Math.round(dist*.30)},perseguido:{...p,previstoS:Math.round(dist*.34)},vantagemJustaS:Math.round(dist*.04),opcoes:[{tipo:'tempo',valor:Math.round(dist*.03),hipotesePerseguidor:.6},{tipo:'tempo',valor:Math.round(dist*.04),hipotesePerseguidor:.5},{tipo:'distancia',valor:Math.round(dist*.10),hipotesePerseguidor:.42}]});}
 if(p==='/chase'){
  if(method==='GET')return ok(chases);
  if(method==='POST'){const p=DEMO_PEOPLE.find(p=>p.id===b.adversarioId);if(p&&validNumber(b.distanciaM,1000,50000)&&['tempo','distancia'].includes(b.vantagem?.tipo)&&validNumber(b.vantagem?.valor,1,5000)){const c={id:demoId(serial++),adversario:p,papel:'perseguidor',vantagem:b.vantagem,hipotesePerseguidor:.5,distanciaM:b.distanciaM,estado:'enviado',euRecebi:false};chases.unshift(c);return ok(c)}}
 }
 const chase=p?.match(/^\/chase\/([^/]+)\/resposta$/);if(chase&&method==='POST'){const r=chases.find(c=>c.id===chase[1]&&c.euRecebi&&c.estado==='enviado');if(r&&typeof b.aceitar==='boolean'){r.estado=b.aceitar?'aceite':'recusado';return ok(r)}}
 if(p==='/corridas'&&method==='POST'&&typeof b.nome==='string'&&b.nome.trim().length>=3&&validNumber(b.distanciaM,1000,100000)){
  const r={id:demoId(serial++),nome:b.nome.trim().slice(0,60),distanciaM:b.distanciaM,estado:'aberta',inscrito:true,jaCorri:false,inscritos:1,jaCorreram:0,segundosParaFechar:Math.max(1,Math.round((Date.parse(b.fecha)-Date.now())/1000)),organizador:DEMO_ME.nome,vagas:null,abre:b.abre??now(),fecha:b.fecha??future(7),categorias:Array.isArray(b.categorias)?b.categorias:['geral'],regras:['GPS obrigatório','Uma tentativa por corredor'],minhaMarcaS:null};races.unshift(r);return ok(r);
 }
 const race=p?.match(/^\/corridas\/([^/]+)\/(inscricao|resultado|ao-vivo|tentativa)$/);
 if(race){const r=races.find(r=>r.id===race[1]);if(!r)return no;
  if(race[2]==='inscricao'&&method==='POST'&&r.estado==='aberta'){if(!r.inscrito){r.inscrito=true;r.inscritos++;}return ok({ok:true});}
  if(race[2]==='tentativa'&&method==='POST'&&r.inscrito&&!r.jaCorri){const a=activities.find(a=>a.id===b.actividadeId&&a.distanciaM>=r.distanciaM);if(!a)return no;r.jaCorri=true;r.jaCorreram++;completed.set(r.id,{tempoS:a.tempoMovimentoS,activityId:a.id});return ok({ok:true});}
  if(race[2]==='resultado'&&method==='GET'){const done=completed.get(r.id);if(!done)return no;return ok({posicao:4,de:Math.max(8,r.jaCorreram),tempoS:done.tempoS,actividadeId:done.activityId,final:r.estado==='terminada',recordePessoal:false,momentos:[{km:1,tipo:'ritmo',titulo:'Ritmo consistente',detalhe:'Primeiro quilómetro simulado'},{km:Math.round(r.distanciaM/1000),tipo:'meta',titulo:'Meta concluída',detalhe:'Resultado de demonstração'}]});}
  if(race[2]==='ao-vivo'&&['GET','POST'].includes(method)&&r.inscrito){return ok({lista:[{atletaId:DEMO_ME.id,nome:DEMO_ME.nome,eu:true,pos:1,distanciaM:Math.min(r.distanciaM,Number(b.distanciaM)||0),tempoS:Number(b.tempoS)||0},...leaderboard.lista.slice(0,3).map((p:any,i:number)=>({...p,pos:i+2,distanciaM:Math.max(0,(Number(b.distanciaM)||0)-35*(i+1))}))]});}
 }
 return no;
}
