import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { athlete, line, run, setup, TALATONA, type T } from './helpers.js';

let t: T;
before(async () => (t = await setup()));
after(async () => t.close());

const hours = (h: number) => new Date(t.clock.now().getTime() + h * 3600_000).toISOString();

test('Race assíncrona: inscrever, uma tentativa, categorias e Race Moments (RC3 a RC5, RN-T30 a RN-T34)', async () => {
  const celma = await athlete(t, 'Celma Bento', { sexo: 'f', anoNascimento: 1990 });
  const ana = await athlete(t, 'Ana Domingos', { sexo: 'f', anoNascimento: 1980 });
  const nelson = await athlete(t, 'Nelson Kapinga', { sexo: 'm', anoNascimento: 1995 });
  const race = await t.call('POST', '/corridas', { nome: 'Desafio da Marginal', distanciaM: 5000, abre: hours(-3), fecha: hours(36), vagas: 3, categorias: ['geral', 'feminino', '40+'] }, celma.token);
  assert.equal(race.status, 201, JSON.stringify(race.body));
  assert.equal(race.body.inscrito, true);
  const id = race.body.id;
  for (const p of [ana, nelson]) assert.equal((await t.call('POST', `/corridas/${id}/inscricao`, {}, p.token)).status, 200);
  const extra = await athlete(t, 'Bruno Tavares');
  assert.equal((await t.call('POST', `/corridas/${id}/inscricao`, {}, extra.token)).body.code, 'SEM_VAGAS');

  const short = await run(t, nelson, line(TALATONA, 4, 300));
  assert.equal((await t.call('POST', `/corridas/${id}/tentativa`, { actividadeId: short.body.id }, nelson.token)).body.code, 'DISTANCIA_CURTA');

  const anaRun = await run(t, ana, line(TALATONA, 5, [290, 290, 290, 290, 290]));
  const celmaRun = await run(t, celma, line(TALATONA, 5, [300, 300, 280, 285, 290]));
  const nelRun = await run(t, nelson, line(TALATONA, 5, [295, 295, 300, 300, 300]));
  const a1 = await t.call('POST', `/corridas/${id}/tentativa`, { actividadeId: celmaRun.body.id }, celma.token);
  assert.equal(a1.status, 200, JSON.stringify(a1.body));
  assert.equal(a1.body.pontosGanhos, 150);
  const again = await t.call('POST', `/corridas/${id}/tentativa`, { actividadeId: anaRun.body.id }, celma.token);
  assert.equal(again.body.code, 'TENTATIVA_USADA');
  await t.call('POST', `/corridas/${id}/tentativa`, { actividadeId: anaRun.body.id }, ana.token);
  await t.call('POST', `/corridas/${id}/tentativa`, { actividadeId: nelRun.body.id }, nelson.token);

  const geral = await t.call('GET', `/corridas/${id}/classificacao`, undefined, celma.token);
  assert.deepEqual(geral.body.lista.map((x: any) => x.nome), ['Ana Domingos', 'Celma Bento (tu)', 'Nelson Kapinga']);
  const fem = await t.call('GET', `/corridas/${id}/classificacao?categoria=feminino`, undefined, celma.token);
  assert.equal(fem.body.lista.length, 2);
  const over40 = await t.call('GET', `/corridas/${id}/classificacao?categoria=40%2B`, undefined, celma.token);
  assert.deepEqual(over40.body.lista.map((x: any) => x.nome), ['Ana Domingos']);

  const res = await t.call('GET', `/corridas/${id}/resultado`, undefined, celma.token);
  assert.equal(res.body.posicao, 2);
  assert.ok(res.body.momentos.some((m: any) => m.tipo === 'ultrapassagem' && m.titulo.includes('Nelson')), JSON.stringify(res.body.momentos));
});

test('ao vivo: posições, privacidade dos espectadores e incentivos (RL1)', async () => {
  const a = await athlete(t, 'Ana Domingos');
  const b = await athlete(t, 'Celma Bento');
  const race = await t.call('POST', '/corridas', { nome: 'Race 10 km', distanciaM: 10000, abre: hours(-1), fecha: hours(10) }, a.token);
  await t.call('POST', `/corridas/${race.body.id}/inscricao`, {}, b.token);
  await t.call('POST', `/corridas/${race.body.id}/ao-vivo`, { distanciaM: 6331, tempoS: 1850 }, a.token);
  const board = await t.call('POST', `/corridas/${race.body.id}/ao-vivo`, { distanciaM: 6300, tempoS: 1841 }, b.token);
  assert.equal(board.body.lista[0].nome, 'Ana Domingos');
  assert.equal(board.body.lista[1].eu, true);
  assert.ok(board.body.lista[1].diferencaS > 0 && board.body.lista[1].diferencaS < 20);
  await t.call('PATCH', '/eu/privacidade', { espectadores: false }, a.token);
  const hidden = await t.call('GET', `/corridas/${race.body.id}/ao-vivo`, undefined, b.token);
  assert.equal(hidden.body.lista.length, 1, 'quem desligou espectadores não aparece aos outros');
  assert.equal((await t.call('POST', `/corridas/${race.body.id}/incentivos`, { para: a.id, texto: 'Vai!' }, b.token)).body.code, 'SEM_ESPECTADORES');
  await t.call('PATCH', '/eu/privacidade', { localizacaoAoVivo: false }, b.token);
  assert.equal((await t.call('POST', `/corridas/${race.body.id}/ao-vivo`, { distanciaM: 6400, tempoS: 1870 }, b.token)).body.code, 'AO_VIVO_DESLIGADO');
});

test('estafeta: contribuição de cada um e +180 quando a meta é cumprida (ES4)', async () => {
  const a = await athlete(t, 'Ana Domingos');
  const b = await athlete(t, 'Celma Bento');
  const c = await athlete(t, 'Mário Sebastião');
  const r = await t.call('POST', '/estafetas', { nome: 'Kanzala', metaKm: 6, inicio: hours(-5), prazo: hours(48), membros: [b.id, c.id] }, a.token);
  assert.equal(r.status, 201, JSON.stringify(r.body));
  await run(t, a, line(TALATONA, 3, 300));
  const mid = await t.call('GET', `/estafetas/${r.body.id}`, undefined, b.token);
  assert.equal(mid.body.feitosKm, 3);
  assert.equal(mid.body.aVezDe.nome, 'Celma Bento (tu)');
  const done = await run(t, b, line(TALATONA, 3, 300));
  assert.ok(done.body.pontosGanhos >= 0);
  const fin = await t.call('GET', `/estafetas/${r.body.id}`, undefined, b.token);
  assert.equal(fin.body.cumprida, true);
  assert.equal(fin.body.contribuicao[0].pct, 50);
  const pa = await t.call('GET', '/recompensas', undefined, a.token);
  const pc = await t.call('GET', '/recompensas', undefined, c.token);
  assert.equal(pa.body.pontos, 180);
  assert.equal(pc.body.pontos, 0, 'quem não contribuiu não ganha');
  assert.equal((await t.call('GET', `/estafetas/${r.body.id}`, undefined, (await athlete(t, 'Fora')).token)).status, 403);
});

test('Chase: papéis pelas marcas e hipótese de cada vantagem (CH1, RN-T41)', async () => {
  const celma = await athlete(t, 'Celma Bento', { marcas: { '5k': 25 * 60 + 40 } });
  const joao = await athlete(t, 'João Manuel', { marcas: { '5k': 31 * 60 + 20 } });
  const s = await t.call('GET', `/chase/sugestao?adversarioId=${joao.id}&distanciaM=5000`, undefined, celma.token);
  assert.equal(s.body.perseguidor.atletaId, celma.id);
  assert.equal(s.body.vantagemJustaS, 340);
  const c = await t.call('POST', '/chase', { adversarioId: joao.id, distanciaM: 5000, vantagem: { tipo: 'tempo', valor: 340 } }, celma.token);
  assert.ok(Math.abs(c.body.hipotesePerseguidor - 0.5) < 0.02);
  const ok = await t.call('POST', `/chase/${c.body.id}/resposta`, { aceitar: true }, joao.token);
  assert.equal(ok.body.estado, 'aceite');
  const none = await athlete(t, 'Sem Marcas');
  assert.equal((await t.call('GET', `/chase/sugestao?adversarioId=${none.id}&distanciaM=5000`, undefined, celma.token)).body.code, 'SEM_MARCAS');
});

test('rankings de evolução: conta quanto cada um melhorou (RK1, RN-T40)', async () => {
  const a = await athlete(t, 'Ana Domingos');
  const j = await athlete(t, 'Joana Kiala');
  for (const [x, y] of [[a, j], [j, a]] as const) await t.call('POST', `/atletas/${y.id}/seguir`, {}, x.token);
  await run(t, a, line(TALATONA, 5, 240), {}, new Date('2026-10-10T07:00:00+01:00'));
  await run(t, a, line(TALATONA, 5, 238));
  await run(t, j, line(TALATONA, 5, 330), {}, new Date('2026-10-10T07:00:00+01:00'));
  await run(t, j, line(TALATONA, 5, 300));
  const r = await t.call('GET', '/rankings?tipo=evolucao&metrica=5k', undefined, a.token);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.deepEqual(r.body.lista.map((x: any) => x.nome), ['Joana Kiala', 'Ana Domingos (tu)']);
  assert.ok(r.body.lista[0].valor < -8);
  const tempo = await t.call('GET', '/rankings?tipo=tempo&metrica=5k', undefined, a.token);
  assert.equal(tempo.body.lista[0].nome, 'Ana Domingos (tu)');
});

test('competição entre ginásios não faz parte do MUNTU RUN', async () => {
  const a = await athlete(t, 'Camila');
  assert.equal((await t.call('GET', '/gym-vs-gym', undefined, a.token)).status, 404);
  assert.equal((await t.call('GET', '/territorio/classificacao?tipo=ginasios', undefined, a.token)).status, 400);
});
