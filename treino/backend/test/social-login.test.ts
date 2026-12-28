import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createApp } from '../src/app.js';
import { Clock } from '../src/common/clock.js';
import { loadEnv } from '../src/config/env.js';
import { phone } from './helpers.js';

let app: Awaited<ReturnType<typeof createApp>>['app'];
let database: Awaited<ReturnType<typeof createApp>>['database'];
const realFetch = globalThis.fetch;

before(async () => {
  const env = loadEnv({ NODE_ENV: 'test', DATABASE_URL: 'memory://', API_PUBLIC_URL: 'https://api.exemplo/v1', GOOGLE_CLIENT_ID: 'cliente-google', GOOGLE_CLIENT_SECRET: 'segredo' });
  ({ app, database } = await createApp(env, { clock: new Clock(new Date('2026-11-05T07:30:00+01:00')), logger: false }));
  // O Google troca o código por um id_token (aqui sem rede).
  const idToken = (sub: string) => `x.${Buffer.from(JSON.stringify({ sub, aud: 'cliente-google', email: 'celma@exemplo.ao', name: 'Celma Bento' })).toString('base64url')}.x`;
  globalThis.fetch = (async (url: string | URL, init?: RequestInit) => {
    if (String(url).startsWith('https://oauth2.googleapis.com/token')) {
      const code = new URLSearchParams(String(init?.body)).get('code')!;
      return new Response(JSON.stringify({ id_token: idToken(`g-${code}`) }), { status: 200 });
    }
    return realFetch(url, init);
  }) as typeof fetch;
});
after(async () => {
  globalThis.fetch = realFetch;
  await app.close();
  await database.close();
});

const call = async (method: 'GET' | 'POST', url: string, body?: unknown) => {
  const r = await app.inject({ method, url: `/v1${url}`, payload: body as never });
  return { status: r.statusCode, body: r.body && r.body.startsWith('{') ? JSON.parse(r.body) : r.body, location: r.headers.location as string | undefined };
};

test('Continuar com Google: primeira vez liga ao número (A2 → A3); depois entra directo (A2b → N1)', async () => {
  assert.deepEqual((await call('GET', '/auth/social')).body, { google: true, apple: false });
  assert.equal((await call('GET', '/auth/social/apple/iniciar?volta=muntu-treinos://conta/social')).status, 503, 'Apple sem configurar');
  assert.equal((await call('GET', '/auth/social/google/iniciar?volta=https://outro.site/x')).status, 400, 'volta fora da lista');

  const start = await call('GET', '/auth/social/google/iniciar?volta=muntu-treinos://conta/social');
  assert.equal(start.status, 302);
  const g = new URL(start.location!);
  assert.equal(g.host, 'accounts.google.com');
  assert.equal(g.searchParams.get('redirect_uri'), 'https://api.exemplo/v1/auth/social/google/retorno');
  const state = g.searchParams.get('state')!;

  // Primeira vez: volta com ligar= e o nome.
  const back = await call('GET', `/auth/social/google/retorno?code=abc&state=${encodeURIComponent(state)}`);
  assert.equal(back.status, 302);
  const v1 = new URL(back.location!.replace('muntu-treinos://', 'https://app/'));
  assert.equal(v1.searchParams.get('nome'), 'Celma Bento');
  const ligar = v1.searchParams.get('ligar')!;
  assert.ok(ligar);

  // O número confirma-se por SMS e a identidade fica ligada.
  const tel = phone();
  const c = await call('POST', '/auth/codigo', { telefone: tel });
  const v = await call('POST', '/auth/verificar', { telefone: tel, codigo: c.body.codigoDev, ligar });
  assert.equal(v.status, 200, JSON.stringify(v.body));
  assert.equal(v.body.ligada, 'google');

  // Da segunda vez entra directo com um código de uso único.
  const again = await call('GET', `/auth/social/google/retorno?code=abc&state=${encodeURIComponent(state)}`);
  const entrada = new URL(again.location!.replace('muntu-treinos://', 'https://app/')).searchParams.get('entrada')!;
  assert.ok(entrada);
  const login = await call('POST', '/auth/social/entrar', { codigo: entrada });
  assert.equal(login.status, 200, JSON.stringify(login.body));
  assert.equal(login.body.userId, v.body.userId);
  assert.equal(login.body.telefone, tel);
  assert.equal((await call('POST', '/auth/social/entrar', { codigo: entrada })).status, 400, 'o código só serve uma vez');

  // Estado adulterado ou cancelado.
  assert.equal((await call('GET', '/auth/social/google/retorno?code=abc&state=xx.yy')).status, 400);
  const cancel = await call('GET', `/auth/social/google/retorno?error=access_denied&state=${encodeURIComponent(state)}`);
  assert.match(cancel.location!, /erro=cancelado/);
});
