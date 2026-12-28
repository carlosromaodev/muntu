import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { athlete, setup, type T } from './helpers.js';
import { sql } from 'drizzle-orm';

let t: T;
before(async () => (t = await setup()));
after(async () => t.close());

test('sala: criar com convite, entrar, marcar pago e começar (CG0, CG1, CG8)', async () => {
  const a = await athlete(t, 'Celma Bento');
  const b = await athlete(t, 'Ana Domingos');
  const c = await athlete(t, 'Bruno Tavares');
  const r = await t.call('POST', '/salas', { tipo: 'corrida-grupo', titulo: 'Marginal ao nascer', dados: { distanciaM: 8000, bolsaKz: 2000 }, convidados: [b.id] }, a.token);
  assert.equal(r.status, 201);
  assert.equal(r.body.membros.length, 2);
  assert.equal((await t.call('GET', `/salas/${r.body.id}`, undefined, c.token)).status, 403, 'só convidados');
  const j = await t.call('POST', `/salas/${r.body.id}/entrar`, {}, b.token);
  assert.equal(j.body.eu.estado, 'inscrito');
  assert.equal((await t.call('PATCH', `/salas/${r.body.id}/membros/${a.id}`, { estado: 'pago' }, b.token)).status, 403);
  assert.equal((await t.call('PATCH', `/salas/${r.body.id}/membros/${b.id}`, { estado: 'pago' }, b.token)).status, 403, 'não se marca como pago');
  assert.equal((await t.call('PATCH', `/salas/${r.body.id}/membros/${b.id}`, { papel: 'organizador' }, b.token)).status, 403);
  assert.equal((await t.call('PATCH', `/salas/${r.body.id}/membros/${b.id}`, { papel: 'perseguidor', dados: { declarou: true } }, b.token)).body.eu.papel, 'perseguidor');
  assert.equal((await t.call('PATCH', `/salas/${r.body.id}/membros/${b.id}`, { estado: 'pago' }, a.token)).body.membros.find((m: any) => m.atletaId === b.id).estado, 'pago');
  const go = await t.call('PATCH', `/salas/${r.body.id}`, { estado: 'a_decorrer', dados: { inicio: 'agora' } }, a.token);
  assert.equal(go.body.estado, 'a_decorrer');
  assert.equal(go.body.dados.distanciaM, 8000);
  assert.equal((await t.call('PATCH', `/salas/${r.body.id}`, { estado: 'terminada' }, b.token)).status, 403);
  const list = await t.call('GET', '/salas?tipo=corrida-grupo', undefined, b.token);
  assert.equal(list.body[0].euEstado, 'pago');
});

test('conversas: grupo, directas e comentários com por ler (GR2, PF3, FU7)', async () => {
  const a = await athlete(t, 'Celma Bento');
  const b = await athlete(t, 'Joana Kiala');
  const g = await t.call('POST', '/grupos', { nome: 'Corredores de Talatona', entrada: 'publica' }, a.token);
  assert.equal((await t.call('GET', `/conversas/grupo:${g.body.id}/mensagens`, undefined, b.token)).status, 403);
  await t.call('POST', `/grupos/${g.body.id}/entrar`, {}, b.token);
  assert.equal((await t.call('POST', `/conversas/grupo:${g.body.id}/mensagens`, { texto: 'Amanhã 06:00 no Belas' }, a.token)).status, 201);
  const conv = await t.call('GET', '/conversas', undefined, b.token);
  assert.equal(conv.body[0].porLer, 1);
  const msgs = await t.call('GET', `/conversas/grupo:${g.body.id}/mensagens`, undefined, b.token);
  assert.equal(msgs.body[0].texto, 'Amanhã 06:00 no Belas');
  assert.equal((await t.call('GET', '/conversas', undefined, b.token)).body[0].porLer, 0);
  const [x, y] = [a.id, b.id].sort();
  assert.equal((await t.call('POST', `/conversas/dm:${y}:${x}/mensagens`, { texto: 'olá' }, a.token)).status, 400, 'chave ordenada');
  assert.equal((await t.call('POST', `/conversas/dm:${x}:${y}/mensagens`, { texto: 'Revanche no sábado?' }, a.token)).status, 201);
  const other = await athlete(t, 'Intruso');
  assert.equal((await t.call('GET', `/conversas/dm:${x}:${y}/mensagens`, undefined, other.token)).status, 403);
  const dm = (await t.call('GET', '/conversas', undefined, b.token)).body.find((c: any) => c.tipo === 'dm');
  assert.equal(dm.titulo, 'Celma Bento');
});

test('conta para receber prémios valida o IBAN (A8b)', async () => {
  const a = await athlete(t, 'Celma Bento');
  assert.equal((await t.call('PUT', '/eu/pagamentos', { iban: 'AO06 123', titular: 'Celma Bento', banco: 'BAI' }, a.token)).status, 400);
  const ok = await t.call('PUT', '/eu/pagamentos', { iban: 'AO06 0040 0000 1234 5678 1018 3', titular: 'Celma Bento', banco: 'BAI' }, a.token);
  assert.equal(ok.status, 200);
  assert.equal((await t.call('GET', '/eu/pagamentos', undefined, a.token)).body.iban, 'AO06004000001234567810183');
});

test('grupo: lista de membros e funções só para quem gere (GR6)', async () => {
  const a = await athlete(t, 'Celma Bento');
  const b = await athlete(t, 'Ana Domingos');
  const g = await t.call('POST', '/grupos', { nome: 'Talatona 6AM', entrada: 'publica' }, a.token);
  await t.call('POST', `/grupos/${g.body.id}/entrar`, {}, b.token);
  const l = await t.call('GET', `/grupos/${g.body.id}/membros`, undefined, b.token);
  assert.equal(l.body.length, 2);
  assert.equal(l.body[0].papel, 'dono');
  assert.equal((await t.call('PATCH', `/grupos/${g.body.id}/membros/${a.id}`, { papel: 'membro' }, b.token)).status, 403);
  const r = await t.call('PATCH', `/grupos/${g.body.id}/membros/${b.id}`, { papel: 'admin' }, a.token);
  assert.equal(r.body.find((m: any) => m.atletaId === b.id).papel, 'admin');
});

test('gvg: o admin do grupo gere a sua equipa, não a dos outros', async () => {
  const org = await athlete(t, 'Hélder Pinto');
  const adm = await athlete(t, 'Celma Bento');
  const mem = await athlete(t, 'Ana Domingos');
  const out = await athlete(t, 'Bruno Tavares');
  const g = await t.call('POST', '/grupos', { nome: 'Talatona Corre', entrada: 'publica' }, adm.token);
  await t.call('POST', `/grupos/${g.body.id}/entrar`, {}, mem.token);
  const r = await t.call('POST', '/salas', { tipo: 'gvg', titulo: 'Talatona vs Kilamba', convidados: [mem.id, out.id] }, org.token);
  const inv = await t.call('POST', `/salas/${r.body.id}/convidar-grupos`, { grupos: [g.body.id] }, org.token);
  assert.equal(inv.body.dados.grupos[0].nome, 'Talatona Corre');
  assert.equal((await t.call('POST', `/salas/${r.body.id}/grupos/${g.body.id}/resposta`, { resposta: 'aceite' }, mem.token)).status, 403);
  const ans = await t.call('POST', `/salas/${r.body.id}/grupos/${g.body.id}/resposta`, { resposta: 'aceite' }, adm.token);
  assert.equal(ans.body.dados.grupos[0].estado, 'aceite');
  assert.equal(ans.body.eu.equipa, g.body.id);
  await t.call('POST', `/salas/${r.body.id}/entrar`, { equipa: g.body.id }, mem.token);
  await t.call('POST', `/salas/${r.body.id}/entrar`, { equipa: 'outro' }, out.token);
  const p = await t.call('PATCH', `/salas/${r.body.id}/membros/${mem.id}`, { papel: 'piloto' }, adm.token);
  assert.equal(p.status, 200, JSON.stringify(p.body));
  assert.equal(p.body.membros.find((m: any) => m.atletaId === mem.id).papel, 'piloto');
  assert.equal((await t.call('PATCH', `/salas/${r.body.id}/membros/${mem.id}`, { estado: 'pago' }, adm.token)).status, 403);
  assert.equal((await t.call('PATCH', `/salas/${r.body.id}/membros/${out.id}`, { papel: 'reserva' }, adm.token)).status, 403);
});

test('central: convite contém remetente real, foto e destino; leitura pertence ao destinatário', async () => {
  const sender = await athlete(t, 'André Teste');
  const recipient = await athlete(t, 'Corredora Teste');
  const stranger = await athlete(t, 'Outra Pessoa');
  const photo = 'https://example.test/andre.jpg';
  await t.database.db.execute(sql`UPDATE users SET photo = ${photo} WHERE id = ${sender.id}`);
  const room = await t.call('POST', '/salas', { tipo: 'corrida-grupo', titulo: '5 km ao amanhecer', convidados: [recipient.id] }, sender.token);
  assert.equal(room.status, 201);
  const notices = await t.call('GET', '/avisos', undefined, recipient.token);
  const n = notices.body.find((x: any) => x.link === '/sala?id='+room.body.id);
  assert.ok(n, JSON.stringify(notices.body));
  assert.equal(n.quem.atletaId, sender.id);
  assert.equal(n.quem.nome, 'André Teste');
  assert.equal(n.quem.foto, photo);
  assert.equal(n.lido, false);
  assert.equal((await t.call('GET','/avisos',undefined,stranger.token)).body.some((x: any)=>x.id===n.id),false);
  await t.call('POST','/avisos/'+n.id+'/lido',{},stranger.token);
  assert.equal((await t.call('GET','/avisos',undefined,recipient.token)).body.find((x:any)=>x.id===n.id).lido,false);
  await t.call('POST','/avisos/'+n.id+'/lido',{},recipient.token);
  assert.equal((await t.call('GET','/avisos',undefined,recipient.token)).body.find((x:any)=>x.id===n.id).lido,true);
});
