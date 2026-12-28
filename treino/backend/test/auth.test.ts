import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { phone, setup, type T } from './helpers.js';

let t: T;
before(async () => (t = await setup()));
after(async () => t.close());

test('conta por SMS: código, reenviar só após 60 s, código errado e conta nova (A2/A3, RN-T01)', async () => {
  const tel = phone();
  const c = await t.call('POST', '/auth/codigo', { telefone: `+244 ${tel}` });
  assert.equal(c.status, 201);
  assert.match(c.body.codigoDev, /^\d{6}$/);
  const again = await t.call('POST', '/auth/codigo', { telefone: tel });
  assert.equal(again.status, 429);
  assert.equal(again.body.code, 'AGUARDA');
  const wrong = await t.call('POST', '/auth/verificar', { telefone: tel, codigo: c.body.codigoDev === '000000' ? '111111' : '000000' });
  assert.equal(wrong.status, 400);
  assert.equal(wrong.body.code, 'CODIGO_ERRADO');
  assert.equal(wrong.body.details.tentativasRestantes, 4);
  const ok = await t.call('POST', '/auth/verificar', { telefone: tel, codigo: c.body.codigoDev });
  assert.equal(ok.status, 200);
  assert.equal(ok.body.novo, true);
  assert.equal(ok.body.perfilCompleto, false);
  const reuse = await t.call('POST', '/auth/verificar', { telefone: tel, codigo: c.body.codigoDev });
  assert.equal(reuse.status, 400, 'um código só se usa uma vez');
});

test('entrada independente de ginásio e sem partilha de dados', async () => {
  const tel = phone();
  const c = await t.call('POST', '/auth/codigo', { telefone: tel });
  const v = await t.call('POST', '/auth/verificar', { telefone: tel, codigo: c.body.codigoDev });
  assert.equal(v.status, 200);
  assert.ok(!('ginasioEncontrado' in v.body));
  const me = await t.call('GET', '/eu', undefined, v.body.accessToken);
  assert.ok(!('ginasio' in me.body) && !('partilhaGinasio' in me.body));
  assert.equal((await t.call('POST', '/eu/ginasio', { ligar: true }, v.body.accessToken)).status, 404);
});

test('renovar roda o token; reutilizar um antigo revoga a sessão', async () => {
  const tel = phone();
  const c = await t.call('POST', '/auth/codigo', { telefone: tel });
  const v = await t.call('POST', '/auth/verificar', { telefone: tel, codigo: c.body.codigoDev });
  const r1 = await t.call('POST', '/auth/renovar', { refreshToken: v.body.refreshToken });
  assert.equal(r1.status, 200);
  const reuse = await t.call('POST', '/auth/renovar', { refreshToken: v.body.refreshToken });
  assert.equal(reuse.status, 401);
  const r2 = await t.call('POST', '/auth/renovar', { refreshToken: r1.body.refreshToken });
  assert.equal(r2.status, 401, 'a família inteira foi revogada');
});

test('sem sessão não entra; a zona privada nunca volta nas respostas (RN-T12)', async () => {
  assert.equal((await t.call('GET', '/eu')).status, 401);
  const tel = phone();
  const c = await t.call('POST', '/auth/codigo', { telefone: tel });
  const v = await t.call('POST', '/auth/verificar', { telefone: tel, codigo: c.body.codigoDev });
  const z = await t.call('PUT', '/eu/zona-privada', { lat: -8.91, lng: 13.18 }, v.body.accessToken);
  assert.deepEqual(z.body, { zonaPrivadaDefinida: true, raioM: 500 });
  const me = await t.call('GET', '/eu', undefined, v.body.accessToken);
  assert.equal(me.body.zonaPrivadaDefinida, true);
  assert.ok(!JSON.stringify(me.body).includes('-8.91'));
  const bad = await t.call('PATCH', '/eu/perfil', { cor: '#ff0000' }, v.body.accessToken);
  assert.equal(bad.body.code, 'COR_INVALIDA');
});
