/** Fictitious organizer/brand/partner data; only dispatched inside DEMO_WORLD. */
import {DEMO_ID,DEMO_CENTER} from './demo-config';
import {DEMO_PEOPLE,DEMO_ME} from './demo-community';
const id=(n:number)=>'019a0000-0000-7000-8000-'+String(n).padStart(12,'0');
const date=(m:number)=>new Date(Date.now()+m*60_000).toISOString();
const own={atletaId:DEMO_ID,nome:DEMO_ME.nome,cor:'#c8640c',foto:null,papel:'organizador',estado:'aceite',eu:true,equipa:null,dados:{}};
const members=()=>DEMO_PEOPLE.slice(0,5).map((p,i)=>({atletaId:p.id,nome:p.nome,cor:p.cor,foto:p.foto??null,papel:'atleta',estado:['pago','pronto','aceite','pedido','pago'][i]!,eu:false,equipa:null,dados:{checkin:i<2?date(-20):null,desde:date(-800),categoria:'5 km',dorsal:101+i}}));
const route=Array.from({length:12},(_,i)=>[DEMO_CENTER.latitude+Math.sin(i/11*Math.PI*2)*.004,DEMO_CENTER.longitude+Math.cos(i/11*Math.PI*2)*.004]);
const base=(n:number,titulo:string,tipo:string,estado:string,gerir=true,dados:Record<string,any>={})=>({id:id(n),titulo,tipo,estado,gerir,dono:gerir,donoId:gerir?DEMO_ID:DEMO_PEOPLE[0]!.id,eu:gerir?{papel:'organizador',estado:'aceite',dados:{}}:null,euEstado:gerir?'aceite':null,participantes:5,visibilidade:'publica',grupoId:null,comeca:date(480),criadaEm:date(-1440),dados:{simulacao:true,jogo:'corrida',distanciaM:5000,vagas:20,entradaKz:2000,percurso:route,local:{nome:'Talatona · demonstração',lat:DEMO_CENTER.latitude,lng:DEMO_CENTER.longitude},...dados},membros:gerir?[own,...members()]:members()});
const ongoing=base(810,'Volta da comunidade · DEMO','desafio','aberta');
const draft=base(811,'Prova do bairro · DEMO','desafio','rascunho');
const completed=base(812,'Corrida de sábado · DEMO','desafio','terminada');
const brand=base(813,'30 km em janeiro · DEMO','desafio-marca','aberta',false,{marca:'Parceiro fictício',tipo:'km',meta:30,premio:'Medalha de simulação',ate:date(20000),descricao:'Desafio de demonstração; prémio não tem valor real.'});
const brandMine=base(814,'Ritmo colectivo · DEMO','desafio-marca','rascunho',true,{marca:'Marca fictícia MUNTU',tipo:'km',meta:30,premio:'Prémio de simulação',ate:date(20000)});
const eventMine=base(815,'Corrida da comunidade · DEMO','evento','aberta',true,{local:'Talatona',categorias:['5 km','10 km'],inscricao:'paga',valorKz:2000,dorsal:100,voluntarios:4});
const event=base(816,'Corrida ao nascer do sol · DEMO','evento','aberta',false,{local:'Talatona',categorias:['5 km','10 km'],inscricao:'gratis',valorKz:0,dorsal:100,voluntarios:3});
const rooms=[ongoing,draft,completed,brand,brandMine,eventMine,event];
const occurrences=[{id:id(818),estado:'aberta',nome:DEMO_PEOPLE[0]!.nome,tipo:'ritmo',km:2.5,detalhe:'Troço de demonstração a rever',penalizacaoS:30}];
const contest={id:id(819),estado:'aberta',de:{nome:DEMO_PEOPLE[1]!.nome},contra:{nome:DEMO_PEOPLE[0]!.nome},texto:'O GPS marcou um ponto incorrecto durante a prova simulada.',motivo:'GPS',km:2.5,provas:[{titulo:'Precisão indicada',valor:'18 m',ok:false}],sugestao:'rejeitar'};
const catalog=[{id:id(820),ambito:'parceiro',parceiro:'Loja de corrida fictícia',titulo:'Meias de corrida · DEMO',pontos:300,restantes:12},{id:id(821),ambito:'parceiro',parceiro:'Nutrição fictícia',titulo:'Pack de água · DEMO',pontos:100,restantes:4}];
const ok=(data:unknown)=>({handled:true,data:JSON.parse(JSON.stringify(data))});
export const demoOrganizerRooms=()=>rooms;
export function demoOrganizerRequest(path:string,method:string,body?:unknown):{handled:boolean;data?:unknown}{
 const [p,q='']=path.split('?'),params=new URLSearchParams(q),b=(body??{}) as any;
 if(method==='GET'&&p==='/organizar'){
  const summaries=[ongoing,draft,completed].map(r=>({...r,tipo:'desafio',jogo:'corrida',inscritos:4,vagas:20,pedidos:1,porPagar:1,ocorrencias:1}));
  return ok({activos:[summaries[0]],rascunhos:[summaries[1]],terminados:[summaries[2]]});
 }
 if(method==='GET'&&p==='/recompensas/catalogo'&&params.get('ambito')==='parceiro')return ok(catalog);
 if(method==='GET'&&p==='/contestacoes/'+contest.id)return ok(contest);
 const match=p?.match(/^\/salas\/([^/]+)(?:\/(.*))?$/),r=rooms.find(r=>r.id===match?.[1]);if(!r)return{handled:false};
 const action=match?.[2]??'',ath=r.membros.filter(m=>!m.eu),pending=ath.filter(m=>m.estado==='pedido'),accepted=ath.filter(m=>['aceite','pago','pronto'].includes(m.estado)),paid=ath.filter(m=>['pago','pronto'].includes(m.estado)),unpaid=ath.filter(m=>m.estado==='aceite');
 if(method==='GET'){
  if(action==='')return ok(r);
  if(action==='painel')return ok({...r,jogo:r.dados.jogo,inscritos:accepted.length,vagas:20,pagaram:paid.length,pedidos:pending.length,porPagar:unpaid,bolsa:accepted.length*2000,taxa:accepted.length*200,cativo:paid.length*2000,premios:['1.º lugar'],regulamento:{aceites:accepted.length,total:accepted.length},percurso:{distanciaM:5000,pontos:2},respostasAte:date(120),adiada:false});
  if(action==='inscritos')return ok({aEspera:pending,aceites:accepted,recusados:ath.filter(m=>m.estado==='recusado'),vagas:20,porPagar:unpaid,entradaKz:2000});
  if(action==='dinheiro')return ok({bolsaPrevista:accepted.length*2000,inscritos:accepted.length,entradaKz:2000,pagas:{n:paid.length,total:paid.length*2000},porPagar:{n:unpaid.length,total:unpaid.length*2000},taxa:paid.length*200,seCancelar:'100% devolvido',aDistribuir:paid.length*1800,premios:[{lugar:1,pct:100,valor:paid.length*1800}],movimentos:paid.map(m=>({nome:m.nome,metodo:'Simulação',em:date(-300),montante:2000}))});
  if(action==='ocorrencias')return ok({aCorrer:2,terminaram:2,ocorrencias:occurrences,contestacoes:[contest]});
  if(action==='resultados')return ok({titulo:r.titulo,provisorio:true,podePublicar:false,ocorrenciasAbertas:1,terminaram:accepted.length,inscritos:accepted.length,classificacao:accepted.map((m,i)=>({...m,lugar:i+1,totalS:1800+i*75,distanciaM:5000,ritmoSKm:360+i*15,estado:'valido',premio:i?0:3600}))});
 }
 // No payment, prize fulfilment or irreversible organizer action is simulated as a real success.
 return {handled:false};
}
