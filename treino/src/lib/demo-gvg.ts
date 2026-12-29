/** Explicitly local fictional group-v-group competitions. No contacts, payments,
 * GPS claims or backend writes leave the simulation. */
import {DEMO_ME,DEMO_PEOPLE,DEMO_GROUPS,demoId} from './demo-community';
import type {Room,RoomMember} from './rooms';
type FixtureRoom=Room&{dono:boolean;participantes:number;euEstado:string|null};
const team=(i:number,estado='aceite')=>({id:DEMO_GROUPS[i]!.id,nome:DEMO_GROUPS[i]!.nome,cor:DEMO_GROUPS[i]!.cor,estado});
const teams=[team(0),team(1)];
const date=(m:number)=>new Date(Date.now()+m*60000).toISOString();
const roster=(a:number|'me',i:number,papel='titular',estado='aceite',dados:Record<string,unknown>={}):RoomMember=>{
 const p=a==='me'?DEMO_ME:DEMO_PEOPLE[a]!;
 return{atletaId:p.id,nome:p.nome,cor:p.cor,foto:null,papel,estado,equipa:teams[i]!.id,dados:{...dados,simulacao:true},eu:a==='me'};
};
const base=(id:number,titulo:string,estado:Room['estado'],groups:any[],members:RoomMember[],gerir:boolean):FixtureRoom=>{
 const eu=members.find(m=>m.eu);
 return{id:demoId(id),tipo:'gvg',titulo,estado,dados:{formato:'Duelo',modalidade:'piloto',config:{remoto:true,copilotoObrigatorio:false},grupos:groups,porGrupo:5,local:'Marginal de Luanda',partida:[-8.813,13.235],distanciaM:5000,checkpoints:3,valorKz:0,quemPaga:'cada',versao:1,versoes:[{v:1,em:date(-60),t:'Publicada pelo organizador fictício'}],pontos:{posicao:[25,18,15,12],checkpoint:5,penalizacao:10},ocorrencias:[],decisoes:{},simulacao:true},visibilidade:'publica',grupoId:null,comeca:date(1200),criadaEm:date(-240),donoId:gerir?DEMO_ME.id:DEMO_PEOPLE[2]!.id,gerir,dono:gerir,eu:eu?{papel:eu.papel,estado:eu.estado,equipa:eu.equipa,dados:eu.dados}:null,euEstado:eu?.estado??null,participantes:members.length,membros:members};
};
const ready={checkin:date(-30)},activeData={checkin:date(-40),pos:[-8.813,13.237,Date.now()],acc:12,em:date(0),distanciaM:1700,ritmo:330};
const lobby=base(430,'Marginal × Talatona','aberta',[team(0),team(1)],[
 {...roster('me',0,'organizador'),equipa:null},roster(0,0,'piloto','pronto',ready),roster(1,0,'copiloto','pronto',ready),roster(5,0,'titular','convidado'),roster(2,1,'piloto','pronto',ready),roster(4,1,'copiloto','aceite')],true);
const invite=base(432,'Desafio da Baía','aberta',[team(1),team(0,'convidado')],[roster(2,1,'organizador')],false);
const live=base(433,'Duelo ao vivo na Marginal','a_decorrer',[team(0),team(1)],[roster('me',0,'copiloto','pronto',activeData),roster(0,0,'piloto','pronto',activeData),roster(2,1,'piloto','pronto',{...activeData,distanciaM:1850,ritmo:315,pos:[-8.814,13.239,Date.now()]})],true);live.dados.inicioEm=date(-8);live.comeca=date(-8);
const final=base(434,'Final da Liga de Luanda','terminada',[team(0),team(1)],[roster('me',0,'titular','pronto',{...ready,chegadaS:1540,distanciaM:5000,terminou:true}),roster(0,0,'piloto','pronto',{...ready,chegadaS:1410,distanciaM:5000,terminou:true}),roster(2,1,'piloto','pronto',{...ready,chegadaS:1510,distanciaM:5000,terminou:true})],false);final.dados.formato='Liga';final.dados.resultado=[{id:teams[0]!.id,nome:teams[0]!.nome,pts:100},{id:teams[1]!.id,nome:teams[1]!.nome,pts:93.4}];final.comeca=date(-1440);
const memberInvite=base(435,'Preparação do duelo','aberta',[team(0),team(1)],[roster('me',0,'titular','convidado'),roster(0,0,'piloto','pronto',ready)],false);
const rooms=new Map([lobby,invite,live,final,memberInvite].map(r=>[r.id,r] as const));let seq=28000;
const chats=new Map<string,any[]>();
const copy=<T,>(x:T):T=>JSON.parse(JSON.stringify(x));
const ok=(r:unknown)=>({handled:true,data:copy(r)});
export const demoGvgRooms=()=>[...rooms.values()].map(copy);
const refresh=(r:FixtureRoom)=>{const m=r.membros.find(x=>x.eu);r.eu=m?{papel:m.papel,estado:m.estado,equipa:m.equipa,dados:m.dados}:null;r.euEstado=m?.estado??null;r.participantes=r.membros.length;return r;};
export function demoGvgRequest(path:string,method:string,body?:unknown):{handled:boolean;data?:unknown}{
 const [p,q='']=path.split('?'),params=new URLSearchParams(q),b=(body??{}) as Record<string,any>;
 if(method==='GET'&&p==='/salas'&&params.get('tipo')==='gvg')return ok(demoGvgRooms());
 if(method==='POST'&&p==='/salas'&&b.tipo==='gvg'&&typeof b.titulo==='string'&&b.titulo.trim().length>=3){
  const groups=Array.isArray(b.dados?.grupos)?b.dados.grupos.filter((g:any)=>DEMO_GROUPS.some(x=>x.id===g.id)):[],r=base(seq++,b.titulo,'aberta',groups,[{...roster('me',0,'organizador'),equipa:null}],true);
  r.dados={...r.dados,...copy(b.dados),simulacao:true,grupos:groups};r.comeca=b.comeca??null;rooms.set(r.id,r);return ok(r);
 }
 const chat=p?.match(/^\/conversas\/sala:([^/]+)\/mensagens$/);
 if(chat&&rooms.has(chat[1]!)){
  const list=chats.get(chat[1]!)??[];
  if(method==='GET')return ok(list);
  if(method==='POST'&&typeof b.texto==='string'&&b.texto.trim()){const m={id:demoId(seq++),autorId:DEMO_ME.id,nome:DEMO_ME.nome,cor:DEMO_ME.cor,foto:null,tipo:b.tipo??'texto',texto:b.texto,em:date(0),eu:true,dados:{}};list.push(m);chats.set(chat[1]!,list);return ok(m);}
 }
 const match=p?.match(/^\/salas\/([^/]+)(?:\/(.*))?$/),r=match?rooms.get(match[1]!):undefined;
 if(!r)return{handled:false};
 const action=match?.[2]??'';
 if(method==='GET'&&!action)return ok(refresh(r));
 if(method==='PATCH'&&!action&&r.gerir){if(b.estado)r.estado=b.estado;if(b.dados)r.dados={...r.dados,...copy(b.dados),simulacao:true};return ok(refresh(r));}
 if(method==='POST'&&action==='entrar'){const m=r.membros.find(x=>x.eu);if(m){if(b.equipa)m.equipa=b.equipa;m.estado='aceite';}else r.membros.push({...roster('me',0),equipa:b.equipa??null});return ok(refresh(r));}
 if(method==='POST'&&action==='sair'){const m=r.membros.find(x=>x.eu);if(m)m.estado=b.recusar?'recusado':'saiu';return ok(refresh(r));}
 if(method==='POST'&&action==='convidar-grupos'&&r.gerir){for(const gid of Array.isArray(b.grupos)?b.grupos:[]){const i=DEMO_GROUPS.findIndex(g=>g.id===gid);if(i>=0&&!r.dados.grupos.some((g:any)=>g.id===gid))r.dados.grupos.push(team(i,'convidado'));}return ok(refresh(r));}
 const groupAction=action.match(/^grupos\/([^/]+)\/resposta$/);
 if(method==='POST'&&groupAction){const g=r.dados.grupos.find((x:any)=>x.id===groupAction[1]);if(g&&['aceite','recusado','contraproposta'].includes(b.resposta)){g.estado=b.resposta;g.proposta=b.proposta;return ok(refresh(r));}}
 if(method==='POST'&&action==='convidar'){for(const pid of Array.isArray(b.atletas)?b.atletas:[]){const i=DEMO_PEOPLE.findIndex(x=>x.id===pid);if(i>=0&&!r.membros.some(m=>m.atletaId===pid))r.membros.push({...roster(i,0,'titular','convidado'),equipa:b.equipa??null});}return ok(refresh(r));}
 const memberAction=action.match(/^membros\/([^/]+)$/);
 if(method==='PATCH'&&memberAction){const m=r.membros.find(x=>x.atletaId===memberAction[1]);if(m){if(b.papel)m.papel=b.papel;if(b.estado)m.estado=b.estado;if(b.equipa)m.equipa=b.equipa;if(b.dados)m.dados={...m.dados,...copy(b.dados),simulacao:true};return ok(refresh(r));}}
 return{handled:false};
}
