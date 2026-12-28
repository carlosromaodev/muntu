import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { sql } from 'drizzle-orm';
import { uuidv7 } from '../src/common/ids.js';
import { athlete, key, setup, type T } from './helpers.js';

let t: T;
before(async () => (t = await setup()));
after(async () => t.close());

test('convite: quem entra fica amigo e quem convidou ganha +50 uma vez (FU2)', async () => {
  const a = await athlete(t, 'Celma Bento');
  const b = await athlete(t, 'Bruno Tavares');
  const inv = await t.call('GET', '/convites/meu', undefined, a.token);
  assert.match(inv.body.codigo, /^[A-Z2-9]{6}$/);
  const acc = await t.call('POST', `/convites/${inv.body.codigo}/aceitar`, {}, b.token);
  assert.equal(acc.status, 200);
  assert.equal((await t.call('POST', `/convites/${inv.body.codigo}/aceitar`, {}, b.token)).body.code, 'CONVITE_USADO');
  const prof = await t.call('GET', `/atletas/${a.id}`, undefined, b.token);
  assert.equal(prof.body.amigos, true);
  assert.equal((await t.call('GET', '/recompensas', undefined, a.token)).body.pontos, 50);
  assert.equal((await t.call('GET', '/convites/meu', undefined, a.token)).body.aceites, 1);
});

test('grupo com aprovação: pedido pendente, decisão de quem gere (FU3, RN-T45)', async () => {
  const owner = await athlete(t, 'Celma Bento');
  const x = await athlete(t, 'Joana Kiala');
  const g = await t.call('POST', '/grupos', { nome: 'Corredores de Talatona', tipos: ['corrida'], entrada: 'aprovacao' }, owner.token);
  assert.equal(g.status, 201);
  assert.ok(g.body.codigoConvite);
  const j = await t.call('POST', `/grupos/${g.body.id}/entrar`, {}, x.token);
  assert.equal(j.body.estado, 'pendente');
  assert.equal((await t.call('GET', `/grupos/${g.body.id}/pedidos`, undefined, x.token)).status, 403);
  const p = await t.call('GET', `/grupos/${g.body.id}/pedidos`, undefined, owner.token);
  assert.equal(p.body[0].nome, 'Joana Kiala');
  const d = await t.call('POST', `/grupos/${g.body.id}/pedidos/${x.id}/decisao`, { aprovar: true }, owner.token);
  assert.equal(d.body.estado, 'activo');
  const view = await t.call('GET', `/grupos/${g.body.id}`, undefined, x.token);
  assert.equal(view.body.membros, 2);
  assert.equal(view.body.codigoConvite, undefined, 'o código só aparece a quem gere');
  const closed = await t.call('POST', '/grupos', { nome: 'Só convite', entrada: 'convite' }, owner.token);
  assert.equal((await t.call('POST', `/grupos/${closed.body.id}/entrar`, {}, x.token)).status, 403);
  assert.equal((await t.call('POST', `/grupos/${closed.body.id}/entrar`, { codigo: closed.body.codigoConvite }, x.token)).body.estado, 'activo');
});

test('trocar pontos: idempotente, saldo e stock verificados (RW3, RN-T64, RN-T65)', async () => {
  const a = await athlete(t, 'Celma Bento');
  const friends = await Promise.all([1, 2, 3].map((i) => athlete(t, `Amigo ${i}`)));
  const inv = await t.call('GET', '/convites/meu', undefined, a.token);
  for (const f of friends) await t.call('POST', `/convites/${inv.body.codigo}/aceitar`, {}, f.token);
  const item = uuidv7();
  const cheap = uuidv7();
  await t.database.db.execute(sql`INSERT INTO reward_items (id, partner, title, scope, cost, stock) VALUES (${item}, 'MUNTU', 'Garrafa MUNTU', 'parceiro', 120, 1), (${cheap}, 'Água Pura', 'Pack 6 águas', 'parceiro', 600, NULL)`);
  const cat = await t.call('GET', '/recompensas/catalogo', undefined, a.token);
  assert.equal(cat.body.length, 2);
  const k = key();
  const r1 = await t.call('POST', '/recompensas/trocas', { itemId: item, chaveIdempotencia: k }, a.token);
  assert.equal(r1.status, 201, JSON.stringify(r1.body));
  assert.match(r1.body.codigo, /^R-[0-9A-F]{6}$/);
  assert.equal(r1.body.saldo, 30);
  const r2 = await t.call('POST', '/recompensas/trocas', { itemId: item, chaveIdempotencia: k }, a.token);
  assert.equal(r2.body.repetido, true);
  assert.equal(r2.body.codigo, r1.body.codigo);
  const other = await athlete(t, 'Outra');
  assert.equal((await t.call('POST', '/recompensas/trocas', { itemId: item, chaveIdempotencia: key() }, other.token)).body.code, 'ESGOTADO');
  const poor = await t.call('POST', '/recompensas/trocas', { itemId: cheap, chaveIdempotencia: key() }, a.token);
  assert.equal(poor.body.code, 'PONTOS_INSUFICIENTES');
  assert.equal(poor.body.details.faltam, 570);
  // O livro de pontos não se altera.
  await assert.rejects(t.database.db.execute(sql`UPDATE points_ledger SET delta = 9999`));
});

test('avisos: o quarto do dia vai para o resumo das 20:00 (FU10, RN-T70)', async () => {
  const a = await athlete(t, 'Celma Bento');
  const fs = await Promise.all([1, 2, 3, 4].map((i) => athlete(t, `Seguidor ${i}`)));
  for (const f of fs) await t.call('POST', `/atletas/${a.id}/seguir`, {}, f.token);
  const rows = (await t.database.db.execute(sql`SELECT delivery FROM notices WHERE user_id = ${a.id} ORDER BY created_at`)) as any;
  assert.deepEqual((rows.rows ?? rows).map((r: any) => r.delivery), ['push', 'push', 'push', 'resumo']);
  const visible = await t.call('GET', '/avisos', undefined, a.token);
  assert.equal(visible.body.length, 3, 'o do resumo só aparece às 20:00');
});
