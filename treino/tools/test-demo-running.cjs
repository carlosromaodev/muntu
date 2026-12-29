const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
global.__DEV__=false;const cache=new Map();function load(file){if(cache.has(file))return cache.get(file).exports;const m={exports:{}};cache.set(file,m);const js=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;new Function('module','exports','require',js)(m,m.exports,n=>n.startsWith('.')?load(path.resolve(path.dirname(file),n+'.ts')):n==='react-native'?{Platform:{OS:'web'}}:require(n));return m.exports;}
const root=path.join(__dirname,'../src/lib'),d=load(path.join(root,'demo-world.ts')),r=d.demoWorldRequest,c=load(path.join(root,'demo-community.ts'));
const get=p=>r(p,'GET'),post=(p,b)=>r(p,'POST',b);
for(const period of ['semana','mes','ano']){const e=get('/evolucao?periodo='+period);assert(Array.isArray(e.marcas));assert(e.kmPorSemana.length===8);if(period!=='semana')assert(e.periodo.km.length)}
assert.equal(get('/eu/saude').ligado,false);
const routes=get('/percursos/meus');assert(routes.percursos.length);assert(routes.mes.corridas);assert(get('/percursos/perto?raio=1000').length);
const p=routes.percursos[0];const saved=post('/percursos/guardados',{nome:'Percurso teste',distanciaM:p.distanciaM,pontos:p.pontos});assert(get('/percursos/guardados').some(v=>v.id===saved.id));
const before=get('/temporizadores').length,timer=post('/temporizadores',{nome:'Teste',tipo:'livre',trabalhoS:15,descansoS:5,rondas:3});assert.equal(get('/temporizadores').length,before+1);r('/temporizadores/'+timer.id,'DELETE');assert.equal(get('/temporizadores').length,before);
const act=get('/actividades')[0];assert(get('/actividades/'+act.id+'/sombra').serie.length>2);assert(get('/sombra/melhor?metrica=5k').distanciaM===5000);
const races=get('/corridas');assert(races.length>2);const done=races.find(x=>x.jaCorri);assert(get('/corridas/'+done.id+'/resultado').tempoS>0);
const newRace=post('/corridas',{nome:'Teste Race',distanciaM:5000,abre:new Date().toISOString(),fecha:new Date(Date.now()+3600000).toISOString()});assert(get('/corridas').some(v=>v.id===newRace.id));assert(get('/corridas/'+newRace.id).inscrito);assert(post('/corridas/'+newRace.id+'/ao-vivo',{distanciaM:100,tempoS:30}).lista[0].distanciaM===100);
const relay=post('/estafetas',{nome:'Teste de equipa',metaKm:50,membros:[c.DEMO_PEOPLE[1].id]});assert.equal(get('/estafetas/'+relay.id).contribuicao.length,2);assert(post('/estafetas/'+relay.id+'/incentivar',{para:c.DEMO_PEOPLE[1].id}).ok);
assert(get('/chase/sugestao?adversarioId='+c.DEMO_PEOPLE[0].id+'&distanciaM=5000').opcoes.length);
const received=get('/chase').find(c=>c.estado==='enviado'&&c.euRecebi);assert.equal(post('/chase/'+received.id+'/resposta',{aceitar:true}).estado,'aceite');
const room=post('/salas',{tipo:'corrida-grupo',titulo:'Corrida local em grupo',dados:{valorKz:0,distanciaM:5000},convidados:[c.DEMO_PEOPLE[0].id]});assert.equal(room.estado,'aberta');assert(get('/salas?tipo=corrida-grupo').some(x=>x.id===room.id));
assert.equal(r('/salas/'+room.id,'PATCH',{estado:'a_decorrer',dados:{inicioEm:new Date().toISOString()}}).estado,'a_decorrer');
r('/salas/'+room.id+'/membros/'+c.DEMO_ME.id,'PATCH',{dados:{distanciaM:150,tempoS:50}});
assert.equal(get('/salas/'+room.id).eu.dados.distanciaM,150);
assert.equal(get('/salas/'+room.id).eu.estado,'aceite'); // no fabricated paid status
assert.throws(()=>r('/salas/'+room.id+'/convidar-sms','POST',{telefones:['923123456']}));
console.log('PASS running demo: evolution/period, GPS routes, saved route, timer create/delete, shadow trace, Race detail/result/create/live, relay, Chase response and local free group state; no SMS/payment.');
