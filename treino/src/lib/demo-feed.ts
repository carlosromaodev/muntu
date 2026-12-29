import { DEMO_FEED, DEMO_ME, DEMO_PEOPLE, demoId } from './demo-community';
const captions=['Mais uma manhã na Marginal. Cada quilómetro conta.','Ritmo constante e boa companhia.','Nova marca pessoal!','A constância começa no primeiro passo.'];
const activities=DEMO_FEED.map((a,i)=>({...a,visibilidade:i%5===0?'amigos':'todos',aplausos:{...a.aplausos}}));
const posts=activities.slice(0,12).map((a,i)=>({id:demoId(2600+i),atletaId:a.atletaId,nome:a.nome,cor:a.cor,foto:a.foto,tipo:'corrida',legenda:captions[i%4],media:[],actividade:a,visibilidade:a.visibilidade,em:new Date(Date.parse(a.inicio)+1000*60).toISOString(),aplausos:{...a.aplausos},comentarios:0,eu:false,sobreposicao:true}));
const messageStore=new Map<string,any[]>();let sequence=2100;
const ok=(data:unknown)=>({handled:true,data});
export function demoFeedRequest(path:string,method:string,body?:unknown,own: any[]=[],ownActivities:any[]=[]):{handled:boolean;data?:unknown}{
 const [p,search]=path.split('?');const params=new URLSearchParams(search);const scope=params.get('ambito')??'amigos';
 if(method==='GET'&&p==='/feed'){
  const allowed=(x:{atletaId:string;visibilidade:string})=>scope==='publico'?x.visibilidade==='todos':scope==='amigos'?DEMO_PEOPLE.some(a=>a.id===x.atletaId&&a.segues):DEMO_PEOPLE.slice(0,8).some(a=>a.id===x.atletaId);
  return ok({ambito:scope,lista:activities.filter(allowed),publicacoes:[...posts,...own].filter(allowed)});
 }
 if(method==='GET'&&p==='/publicacoes'&&params.get('atleta')===DEMO_ME.id)return ok(own.filter(a=>!params.has('tipo')||a.tipo===params.get('tipo')));
 if(method==='POST'&&p==='/publicacoes'){const b=body as any;const a=ownActivities.find(a=>a.id===b?.actividadeId);if(b?.tipo==='corrida'&&a){const post={id:demoId(sequence++),atletaId:DEMO_ME.id,nome:DEMO_ME.nome,cor:DEMO_ME.cor,foto:null,tipo:'corrida',legenda:b.legenda??'',media:[],actividade:a,visibilidade:b.visibilidade??'seguidores',em:new Date().toISOString(),aplausos:{total:0,meu:false},comentarios:0,eu:true,sobreposicao:b.sobreposicao};own.unshift(post);return ok(post);}}
 if(method==='GET'&&p==='/publicacoes'&&params.get('atleta')&&params.get('atleta')!==DEMO_ME.id)return ok(posts.filter(a=>a.atletaId===params.get('atleta')&&(!params.has('tipo')||a.tipo===params.get('tipo'))));
 const pub=p?.match(/^\/publicacoes\/([^/]+)(\/aplausos)?$/);
 const act=p?.match(/^\/actividades\/([^/]+)\/aplausos$/);
 const item=pub?[...posts,...own].find(a=>a.id===pub[1]):act?[...activities,...ownActivities].find(a=>a.id===act[1]):undefined;
 if(item){
  if(pub&&!pub[2]&&method==='GET')return ok(item);
  if(pub&&!pub[2]&&method==='DELETE'&&own.some(x=>x.id===item.id)){own.splice(own.findIndex(x=>x.id===item.id),1);return ok({ok:true});}
  if(['POST','DELETE'].includes(method)&&(act||pub?.[2])){const on=method==='POST';if(item.aplausos.meu!==on)item.aplausos.total+=on?1:-1;item.aplausos.meu=on;return ok({...item.aplausos});}
 }
 const comment=p?.match(/^\/conversas\/(pub|act):([^/]+)\/mensagens$/);
 const target=comment?.[1]==='pub'?[...posts,...own].find(a=>a.id===comment[2]):[...activities,...ownActivities].find(a=>a.id===comment?.[2]);
 if(comment&&target){
  const key=comment[0];const messages=messageStore.get(key)??[];
  if(method==='GET')return ok(messages);
  if(method==='POST'){const texto=(body as any)?.texto;if(typeof texto==='string'&&texto.trim()){const m={id:demoId(sequence++),autorId:DEMO_ME.id,nome:DEMO_ME.nome,cor:DEMO_ME.cor,foto:null,tipo:'texto',texto,em:new Date().toISOString(),eu:true,dados:{}};messages.push(m);target.comentarios=messages.length;messageStore.set(key,messages);return ok(m);}}
 }
 return{handled:false};
}
