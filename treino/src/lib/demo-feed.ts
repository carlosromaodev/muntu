import { DEMO_FEED, DEMO_ME, DEMO_PEOPLE, DEMO_GROUPS, demoId } from './demo-community';
const captions=['Mais uma manhã na Marginal. Cada quilómetro conta.','Ritmo constante e boa companhia.','Nova marca pessoal!','A constância começa no primeiro passo.'];
const activities=DEMO_FEED.map((a,i)=>({...a,visibilidade:i%5===0?'amigos':'todos',aplausos:{...a.aplausos}}));
const posts:any[]=activities.slice(0,12).map((a,i)=>({id:demoId(2600+i),atletaId:a.atletaId,nome:a.nome,cor:a.cor,foto:a.foto,tipo:'corrida',legenda:captions[i%4],media:[{tipo:'foto',url:'demo:runprint:'+a.id}],actividade:a,visibilidade:a.visibilidade,em:new Date(Date.parse(a.inicio)+1000*60).toISOString(),aplausos:{...a.aplausos},comentarios:0,eu:false,sobreposicao:false}));
// A real social timeline: fictional coaches, post-run photos, updates and a
// locally bundled silent motion clip. Asset keys never identify real people.
const editorial=[
 {person:1,tipo:'foto',legenda:'Treino feito! 6 km leves antes do calor. A melhor parte foi aquela água de coco no fim 🥥',key:'selfie',mins:8,likes:42,comments:5},
 {person:2,tipo:'texto',legenda:'Pessoal da Talatona: amanhã saímos às 06h00, junto ao Belas Shopping. Ritmo de conversa, 5–7 km. Quem vem?',mins:22,likes:18,comments:7},
 {person:0,tipo:'video',legenda:'Momentos do nosso treino em grupo. Boa energia e ninguém ficou para trás. Clipe ilustrativo da demonstração.',key:'grupo',mins:39,likes:63,comments:11},
 {person:3,tipo:'foto',legenda:'A Marginal estava perfeita esta manhã. Há dias em que correr vale mais pela vista do que pelo cronómetro.',key:'marginal',mins:62,likes:37,comments:4},
 {person:7,tipo:'texto',legenda:'Primeiros 5 km sem parar! Há três semanas mal fazia 2 km. Se estás a começar, vai ao teu ritmo. Vale a pena.',mins:102,likes:51,comments:9},
 {person:4,tipo:'foto',legenda:'Desafio do fim de semana aceite. Mais constância, menos pressa.',key:'despique',mins:141,likes:23,comments:3},
 {person:10,tipo:'texto',legenda:'Hoje foi dia de recuperação. Amanhã voltamos ao ritmo. Descansar também faz parte do treino.',mins:211,likes:29,comments:3},
 {person:6,tipo:'foto',legenda:'Grupo unido, objetivo cumprido. Domingo repetimos o longão da Marginal!',key:'grupo',mins:282,likes:54,comments:8},
];
for(const [i,e] of editorial.entries()){
 const p=DEMO_PEOPLE[e.person]!;
 const media=e.key?[{tipo:e.tipo,url:e.tipo==='video'?'demo:video:grupo':'demo:photo:'+e.key,...(e.tipo==='video'?{duracaoS:4}:{})}]:[];
 const related=e.tipo==='foto'?activities.find(a=>a.atletaId===p.id):undefined;
 if(e.key==='selfie'&&related)media.splice(0,media.length,{tipo:'foto',url:'demo:runprint:'+related.id});
 posts.unshift({id:demoId(2650+i),atletaId:p.id,nome:p.nome,cor:p.cor,foto:null,tipo:e.tipo,legenda:e.legenda,media,actividade:related??null,visibilidade:'todos',em:new Date(Date.now()-e.mins*60000).toISOString(),aplausos:{total:e.likes,meu:false},comentarios:e.comments,eu:false,sobreposicao:false});
}
// A separate mural per fictional group; never duplicate these into personal/public feeds.
const groupPosts:any[]=DEMO_GROUPS.filter(g=>g.estado==='activo').flatMap((g,i)=>{
 const members=g.rostos.filter(p=>p.id!==DEMO_ME.id),one=members[0]??DEMO_PEOPLE[0]!,two=members[1]??one;
 const items=[{person:one,tipo:'texto',legenda:'Equipa, a próxima corrida está confirmada! Cheguem 10 minutos antes. Vamos manter o ritmo que permite conversar.',media:[],mins:5,claps:12,comments:4},
 {person:two,tipo:'foto',legenda:'Mais um treino juntos. A melhor parte da corrida é chegar com a equipa. 🧡',media:[{tipo:'foto',url:'demo:photo:grupo'}],mins:36,claps:23,comments:6},
 {person:one,tipo:'texto',legenda:'Quem está a começar: vamos ter um grupo de ritmo leve este fim de semana. Todos são bem-vindos!',media:[],mins:105,claps:8,comments:2}];
 return items.map((x,j)=>({id:demoId(3500+i*10+j),grupoId:g.id,atletaId:x.person.id,nome:x.person.nome,cor:x.person.cor,foto:null,tipo:x.tipo,legenda:x.legenda,media:x.media,actividade:null,visibilidade:'grupo',em:new Date(Date.now()-x.mins*60000).toISOString(),aplausos:{total:x.claps,meu:false},comentarios:x.comments,eu:false,sobreposicao:false}));
});
const canGroup=(id:unknown)=>typeof id==='string'&&DEMO_GROUPS.some(g=>g.id===id&&g.estado==='activo');
const mediaUploads=new Map<string,{url:string;tipo:'foto'|'video'}>();
let uploadSequence=1;
const messageStore=new Map<string,any[]>();let sequence=2100;
const ok=(data:unknown)=>({handled:true,data});
export function demoFeedRequest(path:string,method:string,body?:unknown,own: any[]=[],ownActivities:any[]=[]):{handled:boolean;data?:unknown}{
 const [p,search]=path.split('?');const params=new URLSearchParams(search);const scope=params.get('ambito')??'amigos';
 const group=p?.match(/^[/]grupos[/]([^/]+)[/]publicacoes$/);if(method==='GET'&&group){if(!canGroup(group[1]))return{handled:false};return ok(groupPosts.filter(x=>x.grupoId===group[1]));}
 if(method==='GET'&&p==='/feed'){
  const allowed=(x:{atletaId:string;visibilidade:string})=>scope==='publico'?x.visibilidade==='todos':x.atletaId===DEMO_ME.id||(scope==='amigos'?DEMO_PEOPLE.some(a=>a.id===x.atletaId&&a.segues):DEMO_PEOPLE.slice(0,8).some(a=>a.id===x.atletaId));
  return ok({ambito:scope,lista:[...activities,...ownActivities.map(a=>({...a,nome:DEMO_ME.nome,cor:DEMO_ME.cor,foto:null,tempoS:a.tempoMovimentoS??a.tempoS,eu:true}))].filter(allowed),publicacoes:[...posts,...own].filter(allowed)});
 }
 if(method==='GET'&&p==='/publicacoes'&&params.get('atleta')===DEMO_ME.id)return ok(own.filter(a=>!params.has('tipo')||a.tipo===params.get('tipo')));
 if(method==='POST'&&p==='/media'){
  const data=(body as any)?.dados;if(typeof data!=='string'||data.length>17_000_000||!/^data:(image\/(jpeg|png|webp)|video\/(mp4|quicktime|webm));base64,[A-Za-z0-9+/=]+$/.test(data))return{handled:false};
  const tipo=data.startsWith('data:image/')?'foto':'video',key='demo:upload:'+uploadSequence++;
  mediaUploads.set(key,{url:data,tipo});
  // Transport token only; actual file stays in memory within this isolated demo.
  return ok({url:key,tipo,bytes:Math.floor(data.length*.75)});
 }
 if(method==='POST'&&p==='/publicacoes'){
  const b=body as any,a=ownActivities.find(a=>a.id===b?.actividadeId);
  if(b?.grupoId&&!canGroup(b.grupoId)||!['corrida','foto','video','texto'].includes(b?.tipo)||b?.actividadeId&&!a||!['todos','seguidores','amigos'].includes(b.visibilidade??'seguidores'))return{handled:false};
  const legenda=typeof b.legenda==='string'?b.legenda.trim().slice(0,500):'';
  const media=(Array.isArray(b.media)?b.media:[]).slice(0,10).map((m:any)=>{const item=mediaUploads.get(m.url);return item&&item.tipo===m.tipo?{...item,duracaoS:m.duracaoS}:null;});
  if(media.some((m:any)=>!m)||b.tipo==='corrida'&&!a||b.tipo==='texto'&&(!legenda||media.length)||['foto','video'].includes(b.tipo)&&!media.some((m:any)=>m.tipo===b.tipo))return{handled:false};
  const post={id:demoId(sequence++),grupoId:b.grupoId??null,atletaId:DEMO_ME.id,nome:DEMO_ME.nome,cor:DEMO_ME.cor,foto:null,tipo:b.tipo,legenda,media,actividade:a??null,visibilidade:b.grupoId?'grupo':b.visibilidade??'seguidores',em:new Date().toISOString(),aplausos:{total:0,meu:false},comentarios:0,eu:true,sobreposicao:b.sobreposicao,esconderPontas:b.esconderPontas};
  (b.grupoId?groupPosts:own).unshift(post);return ok(post);
 }
 if(method==='GET'&&p==='/publicacoes'&&params.get('atleta')&&params.get('atleta')!==DEMO_ME.id)return ok(posts.filter(a=>a.atletaId===params.get('atleta')&&(!params.has('tipo')||a.tipo===params.get('tipo'))));
 const pub=p?.match(/^\/publicacoes\/([^/]+)(\/aplausos)?$/);
 const act=p?.match(/^\/actividades\/([^/]+)\/aplausos$/);
 const item=pub?[...posts,...own,...groupPosts].find(a=>a.id===pub[1]):act?[...activities,...ownActivities].find(a=>a.id===act[1]):undefined;
 if(item){
  if(pub&&!pub[2]&&method==='GET')return ok(item);
  if(pub&&!pub[2]&&method==='DELETE'&&item.eu){const target=item.grupoId?groupPosts:own;const at=target.findIndex(x=>x.id===item.id);if(at>=0){target.splice(at,1);return ok({ok:true});}}
  if(['POST','DELETE'].includes(method)&&(act||pub?.[2])){const on=method==='POST';if(item.aplausos.meu!==on)item.aplausos.total+=on?1:-1;item.aplausos.meu=on;return ok({...item.aplausos});}
 }
 const comment=p?.match(/^\/conversas\/(pub|act):([^/]+)\/mensagens$/);
 const target=comment?.[1]==='pub'?[...posts,...own,...groupPosts].find(a=>a.id===comment[2]):[...activities,...ownActivities].find(a=>a.id===comment?.[2]);
 if(comment&&target){
  const key=comment[0];const messages=messageStore.get(key)??(target.comentarios>0&&!target.eu?Array.from({length:Math.min(target.comentarios,12)},(_,i)=>{const person=DEMO_PEOPLE[(i+3)%DEMO_PEOPLE.length]!;return{id:demoId(sequence++),autorId:person.id,nome:person.nome,cor:person.cor,foto:null,tipo:'texto',texto:['Boa corrida! 👏','Bora repetir no próximo fim de semana!','A consistência faz toda a diferença.','Excelente ritmo, parabéns!','Já estou a preparar o próximo treino.'][i%5],em:new Date(Date.now()-(i+1)*60000).toISOString(),eu:false,dados:{}};}):[]);
  if(!messageStore.has(key))messageStore.set(key,messages);
  if(method==='GET')return ok(messages);
  if(method==='POST'){const texto=(body as any)?.texto;if(typeof texto==='string'&&texto.trim()){const m={id:demoId(sequence++),autorId:DEMO_ME.id,nome:DEMO_ME.nome,cor:DEMO_ME.cor,foto:null,tipo:'texto',texto,em:new Date().toISOString(),eu:true,dados:{}};messages.push(m);target.comentarios=Math.max(messages.length,(target.comentarios??0)+1);messageStore.set(key,messages);return ok(m);}}
 }
 return{handled:false};
}
