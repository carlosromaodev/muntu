/** Demo-only local game rooms. No external API, no SMS, no payment and no real
 * contacts. Normal mode never invokes this module. */
import {DEMO_ME,DEMO_PEOPLE,demoId} from './demo-community';
import type {Room,RoomMember,RoomKind,RoomSummary} from './rooms';

const types=['foge','despique-vivo','gvg','desafio','sombra-dupla'] as const;
const games=['corrida','percurso','sombra','foge','revezamento'] as const;
type GameRoom=Room&{dono:boolean;participantes:number;euEstado:string|null};
const rooms=new Map<string,GameRoom>();
const pending=new Map<string,string[]>();
let serial=20000;
const copy=<T,>(x:T):T=>JSON.parse(JSON.stringify(x));
const asRecord=(x:unknown):Record<string,any>=>x&&typeof x==='object'&&!Array.isArray(x)?x as Record<string,any>:{};
const invited=(ids:unknown):string[]=>Array.isArray(ids)?[...new Set(ids.filter((id):id is string=>typeof id==='string'&&DEMO_PEOPLE.some(p=>p.id===id)))]:[];
const member=(person:typeof DEMO_ME|typeof DEMO_PEOPLE[number],eu:boolean,papel:string,estado:string):RoomMember=>({atletaId:person.id,nome:person.nome,cor:person.cor,foto:null,papel,estado,equipa:null,dados:{simulacao:true},eu});
const slots=(r:Room)=>Math.max(0,Number(r.dados.vagas??r.membros.length+5)-r.membros.length);
const open=(r:GameRoom)=>{
 if(r.estado==='aberta')return;
 r.estado='aberta';
 for(const id of pending.get(r.id)??[]){const p=DEMO_PEOPLE.find(x=>x.id===id);if(p&&!r.membros.some(m=>m.atletaId===p.id))r.membros.push(member(p,false,'participante','convidado'));}
 pending.delete(r.id);
 r.participantes=r.membros.length;
};
export function demoCreatedRooms():RoomSummary[]{return [...rooms.values()].map(r=>copy(r));}
export function demoGameCreationRequest(path:string,method:string,body?:unknown):{handled:boolean;data?:unknown}{
 const [p]=path.split('?'),b=asRecord(body);
 if(method==='POST'&&(p==='/desafios'||p==='/salas')){
  const common=p==='/desafios';
  if(common&&!games.some(g=>g===b.jogo)||!common&&!types.some(t=>t===b.tipo))return{handled:false};
  if(typeof b.titulo!=='string'||b.titulo.trim().length<3||b.titulo.length>80)return{handled:false};
  const tipo:RoomKind=common?b.jogo==='foge'?'foge':b.jogo==='revezamento'?'despique-vivo':'desafio':b.tipo;
  const id=demoId(serial++),data=copy(asRecord(b.dados));
  // Deliberately do not store any submitted phone or invite link.
  delete data.telefone;delete data.telefones;delete data.link;
  const dados={...data,...(common?{jogo:b.jogo}:{}),simulacao:true};
  const dono=member(DEMO_ME,true,'organizador','aceite');
  const r:GameRoom={id,tipo,titulo:b.titulo.trim(),dados,estado:'rascunho',visibilidade:b.visibilidade==='publica'?'publica':'convite',grupoId:null,comeca:typeof b.comeca==='string'?b.comeca:null,criadaEm:new Date().toISOString(),donoId:DEMO_ME.id,gerir:true,eu:{papel:dono.papel,estado:dono.estado,equipa:null,dados:dono.dados},membros:[dono],dono:true,participantes:1,euEstado:dono.estado};
  rooms.set(id,r);pending.set(id,invited(b.convidados));
  // Standalone games publish immediately; common challenge drafts publish only
  // when requested (no synthetic balance or paid status is manufactured).
  if(!common&&b.estado!=='rascunho')open(r);
  return{handled:true,data:copy(r)};
 }
 const chat=p?.match(/^\/conversas\/sala:([^/]+)\/mensagens$/);
 if(method==='GET'&&chat&&rooms.has(chat[1]!))return{handled:true,data:[]};
 const match=p?.match(/^\/salas\/([^/]+)(?:\/(.*))?$/),r=match?rooms.get(match[1]!):undefined;
 if(!r)return{handled:false};
 const action=match?.[2];
 if(method==='GET'&&!action)return{handled:true,data:copy(r)};
 if(method==='GET'&&action==='membros')return{handled:true,data:copy(r.membros)};
 if(method==='POST'&&action==='enviar'&&Number(r.dados.entradaKz??0)===0){open(r);return{handled:true,data:copy(r)};}
 if(method==='POST'&&action==='link')return{handled:true,data:{link:'https://example.invalid/muntu-demo/'+r.id,lugaresLivres:slots(r),validoAte:r.comeca??new Date(Date.now()+86400000).toISOString()}};
 // Room chats start empty: not a real conversation.
 if(method==='GET'&&action==='mensagens')return{handled:true,data:[]};
 return{handled:false};
}
