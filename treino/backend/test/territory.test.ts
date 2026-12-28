import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { sql } from 'drizzle-orm';
import { athlete, loop, run, setup, TALATONA, type T } from './helpers.js';

let t: T;
before(async () => (t = await setup()));
after(async () => t.close());

test('fechar um círculo conquista território e dá +100 (TE3, TE4)', async () => {
  const celma = await athlete(t, 'Celma Bento');
  const r = await run(t, celma, loop(TALATONA, 300));
  assert.equal(r.body.territorio.conquistado, true, JSON.stringify(r.body.territorio));
  assert.ok(r.body.territorio.km2 >= 0.23 && r.body.territorio.km2 <= 0.33);
  assert.equal(r.body.territorio.classificacao.depois, 1);
  assert.ok(r.body.pontosGanhos >= 100);
  assert.ok(r.body.conquistas.includes('primeiro-territorio'));
  const mine = await t.call('GET', '/territorio/meu', undefined, celma.token);
  assert.equal(mine.body.circulos, 1);
});

test('quem fecha por cima fica com a parte em comum; o outro é avisado (RN-T22)', async () => {
  const ana = await athlete(t, 'Ana Domingos', { cor: '#2f6f8f' });
  const nelson = await athlete(t, 'Nelson Kapinga', { cor: '#7a4f9a' });
  const c = [TALATONA[0] + 0.02, TALATONA[1]] as [number, number];
  await run(t, ana, loop(c, 300));
  const shifted = [c[0], c[1] + 0.003] as [number, number];
  const r = await run(t, nelson, loop(shifted, 300));
  assert.equal(r.body.territorio.conquistado, true);
  const took = r.body.territorio.tiraste[0];
  assert.equal(took.nome, 'Ana Domingos');
  assert.ok(took.km2 > 0.05 && took.km2 < 0.28, `tirou ${took.km2}`);
  const map = await t.call('GET', `/territorio?zona=${r.body.territorio.zona}`, undefined, ana.token);
  const anaF = map.body.features.find((f: any) => f.properties.eu);
  const nelF = map.body.features.find((f: any) => f.properties.nome === 'Nelson Kapinga');
  assert.equal(anaF.properties.cor, '#2f6f8f');
  assert.equal(nelF.geometry.type, 'MultiPolygon');
  assert.ok(anaF.properties.km2 < 0.28);
  const notices = await t.call('GET', '/avisos', undefined, ana.token);
  assert.ok(notices.body.some((n: any) => n.tipo === 'territorio_perdido'));
  const lb = await t.call('GET', `/territorio/classificacao?zona=${r.body.territorio.zona}`, undefined, ana.token);
  assert.equal(lb.body.lista[0].nome, 'Nelson Kapinga');
  const h = await t.call('GET', '/territorio/historico', undefined, ana.token);
  assert.equal(h.body.ganhos, 1);
  assert.equal(h.body.perdidos, 1);
  assert.equal(h.body.lista.find((x: any) => x.tipo === 'perdido').por.nome, 'Nelson Kapinga');
  const cores = await t.call('GET', `/territorio/cores?zona=${r.body.territorio.zona}`, undefined, ana.token);
  assert.deepEqual(cores.body.ocupadas, ['#7a4f9a']);
  assert.equal((await t.call('PUT', '/territorio/nome', { nome: 'Recanto 6AM' }, ana.token)).body.nome, 'Recanto 6AM');
});

test('recusas: não fechou, à noite, células excluídas e zona privada (RN-T20 a RN-T26)', async () => {
  const a = await athlete(t, 'Bruno Tavares');
  const c = [TALATONA[0] - 0.03, TALATONA[1]] as [number, number];
  const pts = loop(c, 300);
  const open = await run(t, a, pts.slice(0, -40));
  assert.equal(open.body.territorio.motivo, 'NAO_FECHOU');
  const night = await run(t, a, pts, {}, new Date('2026-11-04T23:30:00+01:00'));
  assert.equal(night.body.territorio.motivo, 'HORARIO');
  await t.call('PUT', '/eu/zona-privada', { lat: c[0], lng: c[1] }, a.token);
  const home = await run(t, a, pts);
  assert.equal(home.body.territorio.motivo, 'SEM_AREA');
  await t.call('DELETE', '/eu/zona-privada', undefined, a.token);
  const anchor = await run(t, a, loop([c[0] + 0.05, c[1]], 300), {}, new Date('2026-11-05T06:00:00+01:00'));
  assert.equal(anchor.body.territorio.conquistado, true);
  // A equipa MUNTU exclui uma via rápida: essas células deixam de contar.
  const before = anchor.body.territorio.celulas;
  const cells = (await t.database.db.execute(sql`SELECT cell FROM territory_cells WHERE claim_id = (SELECT id FROM territory_claims WHERE activity_id = ${anchor.body.id})`)) as any;
  const list = (cells.rows ?? cells).slice(0, 20).map((x: any) => x.cell);
  for (const cell of list) await t.database.db.execute(sql`INSERT INTO excluded_cells (cell, reason) VALUES (${cell}, 'via rápida')`);
  const again = await run(t, a, loop([c[0] + 0.05, c[1]], 300));
  assert.equal(again.body.territorio.celulas, before - 20);
});

test('as regras vêm do servidor (TE2/TE9)', async () => {
  const a = await athlete(t, 'Joana Kiala');
  const r = await t.call('GET', '/territorio/regras', undefined, a.token);
  assert.equal(r.body.perimetroMinimoM, 800);
  assert.equal(r.body.areaMaximaKm2, 1);
});
