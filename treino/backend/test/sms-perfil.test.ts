import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createApp } from '../src/app.js';
import { Clock } from '../src/common/clock.js';
import { loadDotEnv, loadEnv } from '../src/config/env.js';
import { OmbalaSms } from '../src/core/sms.js';
import { athlete, phone, setup, type T } from './helpers.js';

let t: T;
before(async () => (t = await setup()));
after(async () => t.close());

test('SMS pela Ombala: Token, remetente e número de 9 dígitos; o código não volta na resposta', async () => {
  const sent: { url: string; headers: Record<string, string>; body: any }[] = [];
  let fail = false;
  const fakeFetch = (async (url: string, init: RequestInit) => {
    sent.push({ url, headers: init.headers as Record<string, string>, body: JSON.parse(String(init.body)) });
    return new Response(fail ? '{"message":"Unauthorized"}' : '{"id":"m1"}', { status: fail ? 401 : 201, headers: { 'content-type': 'application/json' } });
  }) as typeof fetch;
  const env = loadEnv({ NODE_ENV: 'test', DATABASE_URL: 'memory://' });
  const sms = new OmbalaSms('Token abc-123', 'MUNTU', 'https://api.useombala.ao', fakeFetch);
  const { app, database } = await createApp(env, { clock: new Clock(new Date('2026-11-05T07:30:00+01:00')), sms, logger: false });
  try {
    const post = async (tel: string) => {
      const r = await app.inject({ method: 'POST', url: '/v1/auth/codigo', payload: { telefone: tel } });
      return { status: r.statusCode, body: JSON.parse(r.body) };
    };
    const ok = await post('+244 923 456 789');
    assert.equal(ok.status, 201);
    assert.equal(ok.body.enviadoPorSms, true);
    assert.equal(ok.body.codigoDev, undefined, 'com SMS o código não aparece');
    assert.equal(sent[0]!.url, 'https://api.useombala.ao/v1/messages');
    assert.equal(sent[0]!.headers.authorization, 'Token abc-123');
    assert.equal(sent[0]!.body.from, 'MUNTU');
    assert.equal(sent[0]!.body.to, '923456789');
    assert.match(sent[0]!.body.message, /\d{6}/);

    const demo = await post('923100005');
    assert.equal(demo.body.enviadoPorSms, false, 'contas de exemplo nunca recebem SMS');
    assert.match(demo.body.codigoDev, /^\d{6}$/);
    assert.equal(sent.length, 1);

    fail = true;
    const bad = await post('923456700');
    assert.equal(bad.status, 502);
    assert.equal(bad.body.code, 'SMS_FALHOU');
    fail = false;
    const retry = await post('923456700');
    assert.equal(retry.status, 201, 'um SMS que falhou não obriga a esperar 60 s');
  } finally {
    await app.close();
    await database.close();
  }
});

test('.env: lê NOME=valor sem apagar o que já vem do sistema', async () => {
  const { writeFileSync, mkdtempSync } = await import('node:fs');
  const { join } = await import('node:path');
  const { tmpdir } = await import('node:os');
  const f = join(mkdtempSync(join(tmpdir(), 'env-')), '.env');
  writeFileSync(f, '# comentário\r\nOMBALA_TOKEN="xyz"\r\nOMBALA_REMETENTE=MUNTU\r\nPORT=9999\r\n');
  const target: Record<string, string | undefined> = { PORT: '3100' };
  loadDotEnv(f, target);
  assert.equal(target.OMBALA_TOKEN, 'xyz');
  assert.equal(target.OMBALA_REMETENTE, 'MUNTU');
  assert.equal(target.PORT, '3100');
});

test('perfil público: @utilizador único, foto, cidade, data de nascimento e amigos pelos contactos (A4, A8)', async () => {
  const ana = await athlete(t, 'Ana Contacto');
  const r1 = await t.call('PATCH', '/eu/perfil', { utilizador: 'Ana.C', cidade: 'Luanda', dataNascimento: '1994-03-02', foto: 'data:image/jpeg;base64,QUJD' }, ana.token);
  assert.equal(r1.status, 200);
  assert.equal(r1.body.utilizador, 'ana.c');
  assert.equal(r1.body.anoNascimento, 1994);
  assert.equal(r1.body.dataNascimento, '1994-03-02');
  const bia = await athlete(t, 'Bia Contacto');
  const free = await t.call('GET', '/utilizadores/ana.c/livre', undefined, bia.token);
  assert.equal(free.body.livre, false);
  const taken = await t.call('PATCH', '/eu/perfil', { utilizador: 'ANA.C' }, bia.token);
  assert.equal(taken.status, 409);
  const badPhoto = await t.call('PATCH', '/eu/perfil', { foto: 'javascript:alert(1)' }, bia.token);
  assert.equal(badPhoto.status, 400);
  const found = await t.call('POST', '/atletas/contactos', { telefones: [`+244 ${ana.phone}`, '00244 900 000 000', 'abc', phone()] }, bia.token);
  assert.equal(found.status, 200);
  assert.deepEqual(found.body.map((p: any) => p.nome), ['Ana Contacto']);
  assert.equal(found.body[0].utilizador, 'ana.c');
  const gyms = await t.call('GET', '/ginasios', undefined, bia.token);
  assert.equal(gyms.status, 404);
});
