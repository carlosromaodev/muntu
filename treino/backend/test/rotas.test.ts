import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { LoopRouter, offset } from '../src/routes/suggest.js';
import { athlete, setup, type T } from './helpers.js';

/** OSRM falso: devolve a volta pelos pontos pedidos, com as ruas 30% mais longas do que a linha recta. */
function fakeOsrm(calls: string[]) {
  const R = 6_371_008.8;
  const hav = (a: number[], b: number[]) => {
    const r = (x: number) => (x * Math.PI) / 180;
    const h = Math.sin(r(b[1]! - a[1]!) / 2) ** 2 + Math.cos(r(a[1]!)) * Math.cos(r(b[1]!)) * Math.sin(r(b[0]! - a[0]!) / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
  };
  return async (url: string) => {
    calls.push(url);
    const pts = url.split('/driving/')[1]!.split('?')[0]!.split(';').map((p) => p.split(',').map(Number));
    let d = 0;
    for (let i = 1; i < pts.length; i++) d += hav(pts[i - 1]!, pts[i]!);
    return { ok: true, status: 200, json: async () => ({ code: 'Ok', routes: [{ distance: d * 1.3, duration: d * 1.3 * 0.8, geometry: { coordinates: pts } }] }) };
  };
}

test('voltas sugeridas: começam e acabam na partida e ficam perto da distância pedida', async () => {
  const calls: string[] = [];
  const r = new LoopRouter('https://rotas.exemplo/routed-foot', fakeOsrm(calls));
  const start: [number, number] = [-8.917, 13.183];
  const v = await r.suggest(start, 5000);
  assert.equal(v.length, 3);
  for (const s of v) {
    assert.ok(Math.abs(s.distanciaM - 5000) < 700, `distância ${s.distanciaM}`);
    assert.deepEqual(s.pontos[0], start);
    assert.deepEqual(s.pontos[s.pontos.length - 1], start);
  }
  assert.ok(calls[0]!.startsWith('https://rotas.exemplo/routed-foot/route/v1/driving/13.183,-8.917;'));
  const n = calls.length;
  await r.suggest(start, 5000);
  assert.equal(calls.length, n, 'a segunda vez vem da cache');
  const p = offset(start, 1000, 0);
  assert.ok(p[0] > start[0] && Math.abs(p[1] - start[1]) < 1e-6);
});

test('sem serviço de rotas: erro claro em vez de mapa vazio', async () => {
  const r = new LoopRouter('https://rotas.exemplo', async () => ({ ok: false, status: 502, json: async () => ({}) }));
  await assert.rejects(r.suggest([-8.9, 13.2], 5000), (e: any) => e.code === 'ROTAS_INDISPONIVEL' && e.status === 503);
});

let t: T;
before(async () => (t = await setup()));
after(async () => t.close());
test('GET /percursos/sugestoes responde com as voltas', async () => {
  const real = globalThis.fetch;
  globalThis.fetch = fakeOsrm([]) as never;
  try {
    const a = await athlete(t, 'Rotas Teste');
    const r = await t.call('GET', '/percursos/sugestoes?lat=-8.92&lng=13.18&km=3', undefined, a.token);
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(r.body.sugestoes.length, 3);
    assert.ok(r.body.sugestoes[0].pontos.length > 3);
    assert.equal((await t.call('GET', '/percursos/sugestoes?lat=-8.92&lng=13.18&km=3')).status, 401);
  } finally {
    globalThis.fetch = real;
  }
});
