/** Isolated preview data. Never calls a server or stores real personal data. */
import { DEMO_ID } from './demo-config';
import { DEMO_ME, DEMO_PEOPLE, demoId } from './demo-community';
import { TERRITORY } from './territory-palette';
import type { TerritoryFC } from '../realmap.types';

const now=Date.now(), ago=(days:number)=>new Date(now-days*86400000).toISOString();
const season=new Date(now).toISOString().slice(0,7);
let name='O teu território', color:string=DEMO_ME.cor, report=0;
const blocks=new Map<string,string>();
const wrap=(data:unknown)=>({handled:true,data}),miss={handled:false};
const normal=(v:string)=>v.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
export function demoTerritoryProfileRequest(path:string,method:string,body:unknown,territory:TerritoryFC,activities:{id:string}[]):{handled:boolean;data?:unknown}{
 const [p,qs='']=path.split('?'),params=new URLSearchParams(qs),b=body as any,verb=method.toUpperCase();
 const mine=()=>({nome:name,cor:color,km2:.07,celulas:10,circulos:3,zonas:1,defesas:1,desde:ago(5),temporada:season,zonaPrivada:true});
 const map=()=>({...territory,features:territory.features.map(f=>f.properties.eu?{...f,properties:{...f.properties,nome:name,cor:color}}:f)});
 const occupied=territory.features.filter(f=>!f.properties.eu).map(f=>f.properties.cor.toLowerCase());
 if(verb==='GET'){
  if(p==='/territorio/meu')return wrap(mine());
  if(p==='/territorio')return wrap({...map(),temporada:season});
  if(p==='/territorio/classificacao')return wrap({lista:map().features.map((f,i)=>({...f.properties,pos:i+1}))});
  if(p==='/territorio/cores')return wrap({ocupadas:[...new Set(occupied)]});
  if(p==='/territorio/historico'){
   const gain=(i:number,km2:number,at:number)=>({id:demoId(940+i),tipo:'ganho',em:ago(at),temporada:season,km2,perimetroM:1900+i*350,actividadeId:activities[i]?.id,tiraste:[]});
   const rival=DEMO_PEOPLE[0]!;
   return wrap({ganhos:3,perdidos:1,maiorKm2:.06,lista:[gain(0,.03,0.2),{id:demoId(945),tipo:'perdido',em:ago(1),temporada:season,km2:.02,por:{atletaId:rival.id,nome:rival.nome,cor:rival.cor}},gain(1,.06,2),gain(2,.03,5)]});
  }
  const kit=p?.match(/^\/atletas\/([^/]+)\/media-kit$/);
  if(kit){const person=kit[1]===DEMO_ID?DEMO_ME:DEMO_PEOPLE.find(x=>x.id===kit[1]);if(person)return wrap({atletaId:person.id,nome:person.nome,cor:person.cor,foto:null,cidade:'Luanda',aceita:true,seguidores:286,corridasMes:12,eventosAno:6,vitorias:2,pacotes:[{t:'Corrida de marca',s:'Participação e publicação de demonstração',valorKz:12000},{t:'Desafio da comunidade',s:'Atividade mensal e resultado visual fictícios',valorKz:26000}],publicoLuandaPct:78,entregas:'Simulação de entregas por GPS · sem operação financeira',comissaoMuntu:0});}
  if(p==='/eu/bloqueios')return wrap([...blocks].map(([id,tipo])=>({...DEMO_PEOPLE.find(x=>x.id===id),atletaId:id,tipo})));
  const follow=p?.match(/^\/atletas\/([^/]+)\/seguidores$/);
  if(follow){const owner=follow[1],kind=params.get('lista')??'seguidores',query=normal(params.get('q')??'');if(owner!==DEMO_ID&&!DEMO_PEOPLE.some(x=>x.id===owner))return miss;
   const people=DEMO_PEOPLE.filter(x=>x.id!==owner&&!blocks.has(x.id));
   const follows=people.filter(x=>x.segueTe),following=people.filter(x=>x.segues),unreturned=follows.filter(x=>!x.segues);
   const members=(kind==='seguindo'?following:kind==='pedidos'?unreturned:follows).filter(x=>!query||normal(x.nome+' '+x.utilizador).includes(query)).map(x=>({...x,atletaId:x.id,eu:false,sub:x.cidade}));
   return wrap({contagem:{seguidores:follows.length,seguindo:following.length,pedidos:unreturned.length},lista:members,seguesDeVolta:members.filter(x=>x.segues),aindaNao:members.filter(x=>!x.segues)});
  }
 }
 if(verb==='PUT'&&p==='/territorio/nome'&&typeof b?.nome==='string'&&b.nome.trim().length>=2&&b.nome.trim().length<=40){name=b.nome.trim();return wrap(mine());}
 if(verb==='PATCH'&&p==='/eu/perfil'&&b&&Object.keys(b).length===1&&TERRITORY.some(x=>x.hex===b.cor)&&!occupied.includes(b.cor.toLowerCase())){color=b.cor;DEMO_ME.cor=color;return wrap({...DEMO_ME,cor:color});}
 const follow=p?.match(/^\/atletas\/([^/]+)\/seguir$/);
 if(follow&&(verb==='POST'||verb==='DELETE')){const athlete=DEMO_PEOPLE.find(x=>x.id===follow[1]);if(athlete){athlete.segues=verb==='POST';return wrap({ok:true});}}
 const block=p?.match(/^\/bloqueios\/([^/]+)$/);
 if(block&&DEMO_PEOPLE.some(x=>x.id===block[1])){if(verb==='POST'&&['bloqueio','silencio'].includes(b?.tipo)){blocks.set(block[1]!,b.tipo);return wrap({ok:true});}if(verb==='DELETE'){blocks.delete(block[1]!);return wrap({ok:true});}}
 if(verb==='POST'&&p==='/denuncias'&&typeof b?.id==='string'&&['atleta','publicacao','mensagem'].includes(b.alvo)&&typeof b.motivo==='string'){
  // Simulated report only; no notification or real moderation action.
  const athlete=b.alvo==='atleta'&&DEMO_PEOPLE.find(x=>x.id===b.id);
  if(athlete&&b.bloquear)blocks.set(b.id,'bloqueio');
  return wrap({ref:'DEMO-'+String(++report).padStart(4,'0'),bloqueado:!!(athlete&&b.bloquear),desafiosSuspensos:false});
 }
 return miss;
}
