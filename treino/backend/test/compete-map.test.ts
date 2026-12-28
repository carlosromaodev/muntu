import assert from 'node:assert/strict';
import {after,before,test} from 'node:test';
import {athlete,setup,type T} from './helpers.js';
let t:T;
before(async()=>{t=await setup()});after(async()=>t.close());
test('mapa Competir: pontos de encontro reais, só desafios públicos; modo remoto sem pino',async()=>{
 const a=await athlete(t,'Organizador'),b=await athlete(t,'Corredora');
 const loc={nome:'Marginal',lat:-8.91,lng:13.18};
 const create=async(titulo:string,visibilidade:'publica'|'convite',onde:'presencial'|'distancia')=>{
  const d=await t.call('POST','/desafios',{jogo:'corrida',titulo,visibilidade,dados:{onde,local:loc,formato:'duelo',vagas:2,entradaKz:0}},a.token);
  assert.equal(d.status,201,JSON.stringify(d.body));
  assert.equal((await t.call('POST','/salas/'+d.body.id+'/enviar',{},a.token)).status,200);
  return d.body.id;
 };
 const publicId=await create('Duelo público','publica','presencial');
 const privateId=await create('Duelo privado','convite','presencial');
 const remoteId=await create('Duelo à distância','publica','distancia');
 const list=await t.call('GET','/desafios/abertos?lat=-8.91&lng=13.18&km=10',undefined,b.token);
 assert.equal(list.status,200);
 assert.deepEqual(list.body.find((e:any)=>e.id===publicId).ponto,{latitude:loc.lat,longitude:loc.lng});
 assert.equal(list.body.find((e:any)=>e.id===remoteId).ponto,null);
 assert.equal(list.body.some((e:any)=>e.id===privateId),false);
 const own=await t.call('GET','/competir',undefined,a.token);
 assert.ok(own.body.proximo);
 assert.equal(own.body.proximo.tipo,'desafio');
 assert.equal(own.body.proximo.jogo,'corrida');
 assert.equal((await t.call('GET','/competir',undefined,b.token)).body.proximo,null);
});
