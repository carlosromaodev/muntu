/**
 * Fictional, in-memory interactions for the isolated design preview. No API,
 * network, contact lookup or real account data is used by this module.
 */
export const demoId=(n:number)=>'019a0000-0000-7000-8000-'+String(n).padStart(12,'0');
export const DEMO_ME={id:demoId(1),nome:'Carlos Demo',name:'Carlos Demo',utilizador:'carlos.demo',cor:'#c8640c',foto:null,telefone:'923100001'};
export type DemoPerson={id:string;nome:string;cor:string;utilizador:string;foto:null;segues:boolean;segueTe:boolean;cidade:string};
const athletes:readonly [string,string,string][]=[
 ['André Manuel','andre.run','#2f6f8f'],['Ana Domingos','ana.corre','#b5536f'],['Nelson Kiala','nelson.kiala','#477a52'],
 ['Joana Mateus','joana.pace','#7a4f9a'],['Bruno Lopes','bruno.5k','#a8842a'],['Edna Cardoso','edna.run','#2f8f86'],
 ['Mário Neto','mario.marginal','#b76348'],['Luísa Gaspar','luisa.gaspar','#8257a8'],['Paulo Manuel','paulo.km','#527a91'],
 ['Rosa Fernandes','rosa.camama','#be5d83'],['Kátia Neves','katia.run','#947c38'],['Hélder Tavares','helder.t','#486d69'],
 ['Marta Joaquim','marta.pace','#456599'],['Dário Mateus','dario.run','#76624c']
];
export const DEMO_PEOPLE:DemoPerson[]=athletes.map(([nome,utilizador,cor],i)=>({id:demoId(101+i),nome,utilizador,cor,foto:null,segues:i<11,segueTe:i!==12,cidade:'Luanda'}));
type GroupSpec={nome:string;descricao:string;base:string;lat:number;lng:number;owners:number[];members:number[];estado:'activo'|'pendente'|'publico';cor:string;horarios:{dia:string;hora:string;local:string;treino:string}[]};
const specs:GroupSpec[]=[
 {nome:'Corredores da Marginal',descricao:'Nascer do sol, corrida junto à baía e café depois. Recebemos todos os ritmos; ninguém fica para trás.',base:'Marginal de Luanda',lat:-8.813,lng:13.235,owners:[0,1],members:[0,1,2,3,5,6,8,10],estado:'activo',cor:'#2f6f8f',horarios:[{dia:'Ter',hora:'06:00',local:'Marginal',treino:'5 km · ritmo livre'},{dia:'Sáb',hora:'06:15',local:'Baía de Luanda',treino:'Longão · 12 km'}]},
 {nome:'Talatona 6 AM',descricao:'Treinamos cedo antes do trabalho. Corridas progressivas, intervalos e longões ao fim de semana.',base:'Belas Shopping',lat:-8.917,lng:13.183,owners:[2,4],members:[0,2,3,4,6,8,11,12],estado:'activo',cor:'#477a52',horarios:[{dia:'Seg',hora:'06:00',local:'Talatona',treino:'6 km · Z2'},{dia:'Qui',hora:'06:00',local:'Belas Shopping',treino:'6 × 800 m'}]},
 {nome:'Kilamba Run Club',descricao:'Circuitos urbanos, constância e amizades. Entra no teu grupo de ritmo e conquista novos quarteirões.',base:'Centralidade do Kilamba',lat:-8.997,lng:13.273,owners:[4,10],members:[1,2,4,7,9,10,12,13],estado:'activo',cor:'#a8842a',horarios:[{dia:'Qua',hora:'06:15',local:'Kilamba',treino:'5 km · circuito'},{dia:'Dom',hora:'07:00',local:'Praça central',treino:'10 km'}]},
 {nome:'Camama em Movimento',descricao:'Uma comunidade do bairro para os primeiros quilómetros e para quem quer melhorar a marca dos 5 km.',base:'Camama',lat:-8.937,lng:13.233,owners:[9,7],members:[0,3,5,7,9,11,12,13],estado:'activo',cor:'#be5d83',horarios:[{dia:'Ter',hora:'17:30',local:'Camama',treino:'4 km + técnica'},{dia:'Sáb',hora:'06:30',local:'Ponto de encontro',treino:'6 km · social'}]},
 {nome:'Ilha Pace Crew',descricao:'Sessões junto à praia, vento, resistência e boas conversas. O ritmo importa menos que a presença.',base:'Ilha de Luanda',lat:-8.792,lng:13.218,owners:[5,6],members:[1,3,5,6,7,8,10,12],estado:'activo',cor:'#2f8f86',horarios:[{dia:'Sex',hora:'06:00',local:'Ilha',treino:'8 km · leve'},{dia:'Dom',hora:'06:30',local:'Ilha',treino:'Progressivo de 10 km'}]},
 {nome:'Benfica Endurance',descricao:'Longões e preparação para os 21 km, com três níveis de ritmo.',base:'Benfica',lat:-8.950,lng:13.164,owners:[11,8],members:[0,2,6,8,10,11,13],estado:'pendente',cor:'#486d69',horarios:[{dia:'Dom',hora:'05:45',local:'Benfica',treino:'14 km · resistência'}]},
 {nome:'Mulheres que Correm',descricao:'Corridas de convívio, técnica e acompanhamento de iniciantes por mulheres de Luanda.',base:'Alvalade',lat:-8.833,lng:13.240,owners:[1,3],members:[1,3,5,7,9,10,12],estado:'publico',cor:'#b5536f',horarios:[{dia:'Sáb',hora:'07:00',local:'Alvalade',treino:'5 km · convívio'}]}
];
const paceGroups=[{nome:'A',de:'4:30',ate:'5:15'},{nome:'B',de:'5:15',ate:'6:00'},{nome:'C',de:'6:00',ate:'7:00'}];
const since=new Date(Date.now()-110*86400000).toISOString().slice(0,10);
const groupPeople=(g:GroupSpec)=>g.estado==='activo'?[DEMO_ME,...g.members.map(n=>DEMO_PEOPLE[n]!)]:g.members.map(n=>DEMO_PEOPLE[n]!);
const rules=[{t:'Pontualidade',s:'Chega dez minutos antes do início.'},{t:'Segurança',s:'Segue pelo passeio, sinaliza travessias e usa água.'},{t:'Ritmos',s:'Respeita cada pessoa; ninguém fica para trás.'},{t:'Respeito',s:'O chat é um espaço de ajuda e boa convivência.'}];
export const DEMO_GROUPS=specs.map((g,i)=>({
 id:demoId(201+i),nome:g.nome,descricao:g.descricao,cor:g.cor,foto:null,base:g.base,cidade:'Luanda',lat:g.lat,lng:g.lng,
 membros:groupPeople(g).length,estado:g.estado,modalidade:'corrida',tipos:['corrida'],entrada:g.estado==='pendente'?'aprovacao':'publica',
 desde:since,ownerId:DEMO_PEOPLE[g.owners[0]!]!.id,donoId:DEMO_PEOPLE[g.owners[0]!]!.id,rankingInterno:true,membrosCriamDesafios:true,
 horarios:g.horarios,gruposRitmo:paceGroups,treinosSemana:g.horarios.length,online:Math.max(2,groupPeople(g).length-3),
 quotaKz:0,quota:null,regulamento:{regras:rules.length,actualizado:since,mudou:[]},rostos:groupPeople(g).slice(0,5),
 eu:{estado:g.estado==='publico'?null:g.estado,papel:i===0?'admin':'membro',grupoRitmo:'B',permissoes:i===0?['aprovar','cobrar','caixa','pagarFornecedores','isentar','treinos','planos','moderar','gerir']:[]},pedidosPendentes:0,
 codigoConvite:'DEMO'+(i+1),link:'https://example.invalid/demo-grupo/'+(i+1),
}));
type DemoMsg={id:string;autorId:string;nome:string;cor:string;foto:null;tipo:string;texto:string;dados:Record<string,unknown>;em:string;eu:boolean};
const now=Date.now(), ago=(minutes:number)=>new Date(now-minutes*60000).toISOString();
const dm=(id:string)=>[DEMO_ME.id,id].sort().join(':');
type ChatLine=[number|'me',string];
type DemoThread={chave:string;tipo:'dm'|'grupo'|'sala';titulo:string;atletaId:string|null;cor:string|null;foto:null;porLer:number;mensagens:DemoMsg[]};
let serial=1000;
const mkMessage=(who:number|'me',texto:string,mins:number):DemoMsg=>{
 const person=who==='me'?DEMO_ME:DEMO_PEOPLE[who]!;
 return{id:demoId(serial++),autorId:person.id,nome:person.nome,cor:person.cor,foto:null,tipo:'texto',texto,dados:{},em:ago(mins),eu:who==='me'};
};
const threads:DemoThread[]=[];
function addDM(index:number,lines:ChatLine[],last:number,unread:number){
 const p=DEMO_PEOPLE[index]!;
 threads.push({chave:'dm:'+dm(p.id),tipo:'dm',titulo:p.nome,atletaId:p.id,cor:p.cor,foto:null,porLer:unread,mensagens:lines.map(([who,text],i)=>mkMessage(who,text,last+(lines.length-1-i)*3))});
}
addDM(0,[[0,'Bom dia, Carlos! Já fechaste a volta de 5 km?'],['me','Sim, 28 minutos. Hoje vou treinar mais leve.'],[0,'Top! O nosso grupo vai correr na Marginal sábado.'],['me','Contem comigo. Que horas?'],[0,'6h15, junto à baía. Vou levar água.'],[0,'Já deixei o desafio dos 5 km pronto, aceita lá.']],1,2);
addDM(1,[[1,'Vi a tua corrida ontem. Boa evolução!'],['me','Obrigado! Estou a trabalhar o ritmo.'],[1,'O treino progressivo ajudou-me muito.'],['me','Vamos fazer juntos na quinta?'],[1,'Combinado, Talatona às seis.']],4,1);
addDM(2,[[2,'Estamos quase a completar os 50 km da estafeta.'],['me','Quanto falta?'],[2,'Só 8,4 km. A Joana vai fechar 5 hoje.'],[2,'Se fizeres 3,5 km amanhã, fechamos a meta.']],7,2);
addDM(3,[[3,'Hoje testei o percurso novo do Camama.'],['me','É seguro ir cedo?'],[3,'Sim, pelo passeio principal. Vou enviar o ponto de encontro.'],[3,'Ritmo 6:10/km, sem pressa 😊']],12,1);
addDM(4,[[4,'O Kilamba está animado hoje. Já viste a classificação?'],['me','Estás em primeiro de novo?'],[4,'Segundo! A Kátia passou-me nos 10 km.'],[4,'Domingo temos revanche.']],22,1);
addDM(5,[[5,'Estou na Ilha, o vento está forte.'],['me','Faz o regresso mais leve.'],[5,'Boa dica. Já fiz 7 km e estou quase a terminar.']],30,0);
addDM(6,[[6,'Treino de amanhã confirmado?'],['me','Confirmado. Vou chegar cedo.'],[6,'Excelente, vamos juntos até à primeira curva.']],48,0);
addDM(7,[[7,'Finalmente fiz os meus primeiros 5 km sem parar!'],['me','Parabéns, Luísa! Consistência é tudo.'],[7,'Obrigada! Próxima meta: 30 minutos.']],70,0);
addDM(8,[[8,'Queres correr os 10 km da Race?'],['me','Vou inscrever-me esta semana.'],[8,'Boa! Temos até domingo para submeter o tempo.']],105,0);
addDM(9,[[9,'Organizei a corrida do Camama para sábado.'],['me','Vi no grupo. Vou tentar ir.'],[9,'Vem! Temos dois grupos de ritmo e água na chegada.']],126,0);
addDM(10,[[10,'Aquele desafio foi renhido!'],['me','Por segundos mesmo 😂'],[10,'Próxima semana temos revanche.']],166,0);
addDM(11,[[11,'Treino fácil amanhã para recuperar?'],['me','Sim, 5 km em zona 2.'],[11,'Óptimo. Até lá!']],240,0);
const groupLines:ChatLine[][]=[
 [[0,'Pessoal, sábado às 06:15, ponto de encontro na baía.'],[1,'Eu levo água para o grupo B.'],[2,'Confirmado, já tenho o percurso guardado.'],['me','Estarei lá! Faço os 8 km.'],[6,'Quem está a começar fica comigo no ritmo C.'],[5,'Boa equipa! Não esqueçam a hidratação.'],[0,'Temos oito confirmados. Até sábado, família!']],
 [[2,'Treino de quinta: 6 × 800 m.'],[4,'Capitão, qual é o tempo de recuperação?'],[2,'Dois minutos de trote, sem exagerar.'],[8,'Vou no grupo B.'],['me','Também. Chego às 05:55.'],[12,'Boa! Já fiz o meu aquecimento.']],
 [[4,'Bom dia! O ranking do mês está renhido.'],[10,'Fiz 10 km ontem, melhor marca pessoal.'],[7,'Parabéns! Vou tentar o circuito pequeno.'],['me','Boa sessão, equipa.'],[9,'Domingo começamos às 07:00.'],[13,'Confirmado no mapa.']],
 [[9,'Sábado teremos corrida social de 6 km.'],[7,'Posso levar uma amiga iniciante?'],[9,'Claro, grupo C é para todos.'],[3,'Vou marcar o percurso e partilhar o ponto.'],['me','Excelente!'],[12,'Já estou a treinar para completar os 6 km.']],
 [[5,'A Ilha está linda hoje.'],[6,'Vento contra na ida, a favor na volta.'],[1,'Levem água, está calor mesmo.'],['me','Boa corrida, equipa!'],[10,'Domingo temos 10 km progressivos.'],[8,'Confirmo presença.']]
];
groupLines.forEach((lines,i)=>{
 const g=DEMO_GROUPS[i]!;
 threads.push({chave:'grupo:'+g.id,tipo:'grupo',titulo:g.nome,atletaId:null,cor:g.cor,foto:null,porLer:[5,3,2,4,1][i]!,mensagens:lines.map(([who,text],j)=>mkMessage(who,text,[2,5,14,20,35][i]!+(lines.length-1-j)*4))});
});
/** The room IDs are shared with the demo competition data. */
export function appendDemoCharge(groupId:string,title:string,chargeId:string,tipo:string,valorKz:number,seed=false){
 const t=threads.find(t=>t.chave==='grupo:'+groupId);if(!t)return false;
 t.mensagens.push({...mkMessage(seed?0:'me',title,seed?1:0),tipo:'cobranca',dados:{cobrancaId:chargeId,tipo,valorKz},em:new Date().toISOString()});return true;
}
const roomSpecs=[
 {id:demoId(301),tipo:'foge' as const,titulo:'Foge na Baía',donoId:DEMO_PEOPLE[0]!.id,people:[DEMO_ME,...[0,1,3,6].map(i=>DEMO_PEOPLE[i]!)],grupoId:DEMO_GROUPS[0]!.id,distanciaM:5000,local:'Marginal de Luanda'},
 {id:demoId(302),tipo:'corrida-grupo' as const,titulo:'Longão da Marginal · domingo',donoId:DEMO_PEOPLE[2]!.id,people:[DEMO_ME,...[0,1,2,5,6].map(i=>DEMO_PEOPLE[i]!)],grupoId:DEMO_GROUPS[0]!.id,distanciaM:12000,local:'Baía de Luanda'}
];
export const DEMO_SOCIAL_ROOMS=roomSpecs.map((r,i)=>({
 ...r,estado:'aberta' as const,visibilidade:'grupo',comeca:new Date(now+(i+1)*86400000).toISOString(),criadaEm:ago(320),gerir:false,dono:false,euEstado:'aceite',participantes:r.people.length,
 dados:{jogo:i===0?'foge':'corrida',onde:'presencial',distanciaM:r.distanciaM,local:{nome:r.local,lat:-8.813,lng:13.235},valorKz:0,entradaKz:0,vagas:8,modo:'livre',duracaoS:1200,raio:1100,vantagemS:60,formato:'grupo'},
 eu:{papel:'atleta',estado:'aceite',equipa:null,dados:{}},
 membros:r.people.map(p=>({atletaId:p.id,nome:p.nome,cor:p.cor,foto:null,papel:p.id===r.donoId?'organizador':'atleta',estado:p.id===DEMO_ME.id?'aceite':'pronto',equipa:null,dados:{},eu:p.id===DEMO_ME.id})),
}));
const roomLines:ChatLine[][]=[
 [[0,'Foge na Baía começa sábado às 07:00. Zona marcada no mapa.'],[1,'Qual é a duração?'],[0,'20 minutos. O fugitivo tem 60 segundos de vantagem.'],[3,'Estou pronta!'],['me','Contem comigo.'],[6,'Boa, até sábado!']],
 [[2,'Domingo: 12 km com água aos 6 km.'],[0,'Eu fico responsável pelo grupo B.'],[1,'Estou confirmada.'],['me','Também vou.'],[5,'Levo as garrafas extras.']]
];
DEMO_SOCIAL_ROOMS.forEach((r,i)=>threads.push({chave:'sala:'+r.id,tipo:'sala',titulo:r.titulo,atletaId:null,cor:null,foto:null,porLer:2-i,mensagens:roomLines[i]!.map(([who,text],j)=>mkMessage(who,text,8+i*11+(roomLines[i]!.length-1-j)*4))}));
const profile=(person:typeof DEMO_ME|DemoPerson)=>{
 const i=Math.max(0,DEMO_PEOPLE.findIndex(p=>p.id===person.id));
 const me=person.id===DEMO_ME.id;
 return {...person,bio:me?'Corredor de Luanda · perfil de demonstração.':'Corridas em Luanda, evolução e boa companhia.',cidade:'Luanda',nivel:me?4:2+i%5,grupoPrincipal:DEMO_GROUPS[i%5]!.nome,
 seguidores:me?286:92+i*17,aSeguir:me?184:70+i*9,kmAno:me?487:126+i*42,melhor10k:me?3024:2700+i*56,grupos:me?5:2+i%3,contratos:0,vitorias:2+i,
 mes:{km:me?84:35+i*6,corridas:me?16:7+i,ritmoSKm:me?337:280+i*9,desafios:3+i%7},marcas:{'5k':me?1598:1390+i*37,'10k':2700+i*56,'21k':6200+i*112},
 aceitaPatrocinios:false,aCorrerAgoraKm:me?null:i%3===0?2.4+i*.31:null,relacao:{aSeguir:!me&&i<11,segueTe:!me&&i!==12,amigos:!me&&i<11,emComum:3+i%5,frenteAFrente:(i%4)+'–'+(i%3)}};
};
export const DEMO_FEED=DEMO_PEOPLE.flatMap((p,i)=>[0,1].map(j=>{
 const distance=4500+500*((i+j*2)%15),pace=290+i*8+j*11,stamp=ago(35+i*67+j*1420);
 return{actividadeId:demoId(400+i*2+j),id:demoId(400+i*2+j),atletaId:p.id,nome:p.nome,cor:p.cor,foto:null,desporto:'corrida',inicio:stamp,distanciaM:distance,tempoS:Math.round(distance*pace/1000),ritmoSKm:pace,recorde:(i+j)%6===0,aplausos:{total:8+i*3+j,meu:false},comentarios:2+i%4};
})).sort((a,b)=>b.inicio.localeCompare(a.inicio));
const normalized=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const wrap=(data:unknown)=>({handled:true,data});
const miss={handled:false};
const personOf=(id:string)=>id===DEMO_ME.id?DEMO_ME:DEMO_PEOPLE.find(p=>p.id===id);
const groupOf=(id:string)=>DEMO_GROUPS.find(g=>g.id===id);
function membersOf(id:string){
 const i=DEMO_GROUPS.findIndex(g=>g.id===id);if(i<0)return [];
 const spec=specs[i]!;
 return groupPeople(spec).map((p,j)=>({atletaId:p.id,id:p.id,nome:p.nome,cor:p.cor,foto:null,papel:p.id===DEMO_PEOPLE[spec.owners[0]!]!.id?'dono':p.id===DEMO_PEOPLE[spec.owners[1]!]!.id?'capitao':'membro',estado:'activo',desde:since,actividadesSemana:2+j%5,eu:p.id===DEMO_ME.id,grupoRitmo:['A','B','C'][j%3]}));
}
export function demoSocialRequest(path:string,method:string,body?:unknown):{handled:boolean;data?:unknown}{
 const [endpoint,qs='']=path.split('?'), params=new URLSearchParams(qs), verb=method.toUpperCase();
 if(endpoint==='/conversas'&&verb==='GET')return wrap(threads.map(t=>{const last=t.mensagens.at(-1)!;return{chave:t.chave,tipo:t.tipo,titulo:t.titulo,ultima:last.texto,autor:last.nome,em:last.em,porLer:t.porLer,atletaId:t.atletaId,cor:t.cor,foto:null};}).sort((a,b)=>b.em.localeCompare(a.em)));
 const chat=endpoint?.match(/^\/conversas\/(.+)\/mensagens$/);
 if(chat){const key=decodeURIComponent(chat[1]!),t=threads.find(t=>t.chave===key);
  if(verb==='GET'){if(t){t.porLer=0;return wrap(t.mensagens.slice(-60));}return wrap([]);}
  if(verb==='POST'){
   const b=body as {texto?:unknown;tipo?:unknown;dados?:unknown}|null;
   if(typeof b?.texto!=='string'||!b.texto.trim()||b.texto.length>2000||b.tipo&&b.tipo!=='texto')return miss;
   let target=t;
   if(!target&&key.startsWith('dm:')){const ids=key.slice(3).split(':');if(ids.length===2&&ids.includes(DEMO_ME.id)){const p=DEMO_PEOPLE.find(p=>ids.includes(p.id));if(p){target={chave:key,tipo:'dm',titulo:p.nome,atletaId:p.id,cor:p.cor,foto:null,porLer:0,mensagens:[]};threads.push(target);}}}
   if(!target)return miss;
   const message={...mkMessage('me',b.texto.trim(),0),em:new Date().toISOString()};target.mensagens.push(message);target.porLer=0;return wrap({id:message.id,em:message.em});
  }
 }
 if(verb!=='GET')return miss;
 if(endpoint==='/grupos')return wrap(DEMO_GROUPS.filter(g=>g.estado!=='publico'));
 if(endpoint==='/grupos/descobrir')return wrap(DEMO_GROUPS);
 if(endpoint==='/grupos/explorar')return wrap({lista:DEMO_GROUPS.filter(g=>!params.get('q')||normalized(g.nome).includes(normalized(params.get('q')!))).map(g=>({...g,eu:g.estado==='publico'?null:g.estado,aKm:2.2,horarios:g.horarios.map(h=>h.dia+' '+h.hora).join(' · '),ritmos:'4:30–7:00'}))});
 const group=endpoint?.match(/^\/grupos\/([^/]+)(?:\/([^/]+))?$/);
 if(group){const g=groupOf(group[1]!);if(!g)return miss;
  if(!group[2]||group[2]==='pagina')return wrap({...g,chatPorLer:threads.find(t=>t.chave==='grupo:'+g.id)?.porLer??0});
  if(group[2]==='membros')return wrap(membersOf(g.id));
  if(group[2]==='pedidos'||group[2]==='denuncias')return wrap([]);
  if(group[2]==='regulamento')return wrap({regras:rules,versao:1,actualizado:since,aceite:true,mudou:[]});
 }
 if(endpoint==='/corridas-mapa/amigos')return wrap(DEMO_PEOPLE.filter(p=>p.segues&&p.segueTe));
 if(endpoint==='/atletas'){const q=normalized(params.get('q')??'');return wrap(DEMO_PEOPLE.filter(p=>!q||normalized(p.nome+' '+p.utilizador).includes(q)));}
 const person=endpoint?.match(/^\/atletas\/([^/]+)(?:\/([^/]+))?$/);
 if(person){const p=personOf(person[1]!);if(!p)return miss;
  if(!person[2]||person[2]==='perfil')return wrap(profile(p));
  if(person[2]==='seguidores'){const list=DEMO_PEOPLE.filter(a=>a.id!==p.id),kind=params.get('lista'),query=normalized(params.get('q')??'');const chosen=list.filter(a=>(kind==='seguidores'?a.segueTe:kind==='aseguir'||kind==='seguidos'?a.segues:true)&&(!query||normalized(a.nome+' '+a.utilizador).includes(query)));return wrap({contagem:chosen.length,lista:chosen.map(a=>({...a,atletaId:a.id})),seguidores:list.filter(a=>a.segueTe).length,aSeguir:list.filter(a=>a.segues).length,seguesDeVolta:list.filter(a=>a.segueTe&&a.segues).length,aindaNao:list.filter(a=>a.segueTe&&!a.segues).length});}
  if(person[2]==='grupos')return wrap(DEMO_GROUPS.filter(g=>membersOf(g.id).some(m=>m.id===p.id)));
 }
 if(endpoint==='/feed'){const ambito=params.get('ambito')??'amigos';return wrap({ambito,lista:DEMO_FEED});}
 if(endpoint==='/publicacoes'){const id=params.get('atleta'),kind=params.get('tipo');return wrap(kind==='video'?[]:DEMO_FEED.filter(f=>!id||f.atletaId===id).map(f=>({id:demoId(Number(f.id.slice(-12))+400),tipo:'corrida',media:[],actividade:f,aplausos:f.aplausos,atletaId:f.atletaId,nome:f.nome,texto:'Mais quilómetros em Luanda!',em:f.inicio})));}
 return miss;
}
