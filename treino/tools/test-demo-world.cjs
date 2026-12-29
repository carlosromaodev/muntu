const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');const ts=require('typescript');
global.__DEV__=false;const cache=new Map();
function load(file){if(cache.has(file))return cache.get(file).exports;const m={exports:{}};cache.set(file,m);
 const js=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 new Function('module','exports','require',js)(m,m.exports,n=>n.startsWith('.')?load(path.resolve(path.dirname(file),n+'.ts')):require(n));return m.exports;}
const root=path.join(__dirname,'../src/lib');const d=load(path.join(root,'demo-world.ts'));const c=load(path.join(root,'demo-community.ts'));
const me=d.demoWorldRequest('/eu','GET');assert.equal(me.id,c.DEMO_ME.id);assert(me.privacidade);
assert.equal(d.DEMO_TERRITORY.features.length,15);assert.equal(d.demoRunners(0).length,14);assert.notDeepEqual(d.demoRunners(0),d.demoRunners(15));
for(const f of d.DEMO_TERRITORY.features){const r=f.geometry.coordinates[0][0];assert.deepEqual(r[0],r.at(-1));}
const conv=d.demoWorldRequest('/conversas','GET');assert(conv.length>=19);assert.equal(d.demoWorldRequest('/grupos','GET').length,6);
const thread=conv.find(x=>x.tipo==='dm');const p='/conversas/'+thread.chave+'/mensagens';const count=d.demoWorldRequest(p,'GET').length;d.demoWorldRequest(p,'POST',{texto:'Mensagem de teste local'});assert.equal(d.demoWorldRequest(p,'GET').length,count+1);
assert.throws(()=>d.demoWorldRequest('/pagamentos','POST',{valorKz:999}),/demonstração/i);assert.throws(()=>d.demoWorldRequest('/auth/codigo','POST',{telefone:'999999999'}),/Nenhum SMS/);
assert(d.demoWorldRequest('/desafios/abertos','GET').length>=6);assert(d.demoWorldRequest('/salas','GET').some(r=>r.euEstado==='convidado'));
console.log('PASS demo only: 14 moving runners, 15 polygons, 19 conversations, local send, blocked real payments/SMS, challenge data');

const group=c.DEMO_GROUPS[0].id;const groupPath='/conversas/grupo:'+group+'/mensagens';const existing=d.demoWorldRequest(groupPath,'GET').filter(m=>m.tipo==='cobranca');assert(existing.length>=2);
const created=d.demoWorldRequest('/grupos/'+group+'/cobrancas','POST',{tipo:'inscricao',prova:'Corrida teste',valorKz:1200,prazo:new Date(Date.now()+86400000).toISOString()});assert(created.id);assert(d.demoWorldRequest(groupPath,'GET').some(m=>m.dados?.cobrancaId===created.id));assert.equal(d.demoWorldRequest('/pagamentos/orcamento','POST',{para:'cobranca',alvo:created.id}).montante,1200);
const game=d.demoWorldRequest('/desafios','POST',{jogo:'foge',titulo:'Foge · teste local',dados:{entradaKz:0,raio:1200}});assert.equal(game.estado,'rascunho');assert.equal(d.demoWorldRequest('/salas/'+game.id+'/enviar','POST',{}).estado,'aberta');assert(d.demoWorldRequest('/salas','GET').some(r=>r.id===game.id));
const publicFeed=d.demoWorldRequest('/feed?ambito=publico','GET');assert(publicFeed.lista.length);assert(publicFeed.publicacoes.length);
(async()=>{const payments=load(path.join(root,'demo-payment.ts'));const quote=d.demoWorldRequest('/pagamentos/orcamento','POST',{para:'cobranca',alvo:payments.DEMO_CHARGE,meses:1});assert.equal(quote.montante,2500);const pending=d.demoWorldRequest('/pagamentos','POST',{para:'cobranca',alvo:payments.DEMO_CHARGE,meses:1,metodo:'express'});assert.equal(pending.estado,'pendente');await new Promise(r=>setTimeout(r,3000));assert.equal(d.demoWorldRequest('/pagamentos/'+pending.id,'GET').estado,'recusado');const paid=d.demoWorldRequest('/pagamentos','POST',{para:'cobranca',alvo:payments.DEMO_CHARGE,meses:1,metodo:'carteira'});assert.equal(paid.estado,'confirmado');assert.equal(paid.recibo,null);assert(payments.demoQuota(payments.DEMO_QUOTA_GROUP).emDia);console.log('PASS simulated pending→declined and confirmed payment, no real receipt');})().catch(e=>{console.error(e);process.exitCode=1});
