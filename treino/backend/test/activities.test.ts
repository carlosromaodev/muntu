import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { uuidv7 } from '../src/common/ids.js';
import { athlete, line, run, setup, TALATONA, type T } from './helpers.js';

let t: T;
before(async () => (t = await setup()));
after(async () => t.close());

test('corrida gravada: parciais, idempotência e recorde oficial só com FC (MO2, RN-T06)', async () => {
  const a = await athlete(t, 'Celma Bento');
  const r = await run(t, a, line(TALATONA, 5, 300, 5, false));
  assert.equal(r.status, 201, JSON.stringify(r.body));
  assert.equal(r.body.estado, 'valida');
  assert.equal(r.body.parciais.length, 5);
  assert.ok(r.body.recordes.every((x: any) => x.oficial === false), 'sem FC não é oficial');
  const again = await t.call('POST', '/actividades', { id: r.body.id, desporto: 'corrida', inicio: r.body.inicio, fim: r.body.fim, pontos: line(TALATONA, 5, 300, 5, false) }, a.token);
  assert.equal(again.body.repetido, true);
  const withHr = await run(t, a, line(TALATONA, 5, 290));
  assert.ok(withHr.body.recordes.some((x: any) => x.metrica === '5k' && x.oficial));
  assert.equal(withHr.body.pontosGanhos, 0, 'a primeira marca oficial não é melhoria');
  const faster = await run(t, a, line(TALATONA, 5, 280));
  assert.ok(faster.body.pontosGanhos >= 200, 'melhorar a marca dá +200');
  const me = await t.call('GET', '/eu', undefined, a.token);
  assert.equal(me.body.marcas['5k'], 1400);
});

test('troço de carro: actividade em revisão, conta para a sequência mas não para rankings (FU14, RN-T05)', async () => {
  const a = await athlete(t, 'Nelson Kapinga');
  const pts = line(TALATONA, 3, [300, 90, 300]);
  const r = await run(t, a, pts);
  assert.equal(r.body.estado, 'revisao');
  assert.equal(r.body.troçosInvalidos.length, 1);
  assert.ok(r.body.distanciaValidaM < r.body.distanciaM);
  assert.deepEqual(r.body.contaPara, { sequencia: true, rankings: false, territorio: false, recompensas: false });
  const rev = await t.call('POST', `/actividades/${r.body.id}/revisao`, {}, a.token);
  assert.equal(rev.body.estado, 'em_analise');
  const twice = await t.call('POST', `/actividades/${r.body.id}/revisao`, {}, a.token);
  assert.equal(twice.status, 409);
});

test('semana com 3 actividades dá +120 uma vez; mais de 2 h no dia não dá pontos (RN-T62)', async () => {
  const a = await athlete(t, 'Joana Kiala');
  const end = t.clock.now();
  const at = (h: number) => new Date(end.getTime() - h * 3600_000);
  const mk = (h: number, km: number) => run(t, a, line(TALATONA, km, 360, 10, false), {}, at(h));
  await mk(6, 2);
  await mk(5, 2);
  const third = await mk(4, 2);
  assert.equal(third.body.pontosGanhos, 120);
  const fourth = await mk(3, 2);
  assert.equal(fourth.body.pontosGanhos, 0);
  const pts = await t.call('GET', '/recompensas', undefined, a.token);
  assert.equal(pts.body.pontos, 120);
});

test('visibilidade: "só amigos" esconde de quem não é amigo; percurso sem a zona privada (FU9, RN-T11)', async () => {
  const ana = await athlete(t, 'Ana Domingos');
  const bruno = await athlete(t, 'Bruno Tavares');
  await t.call('PUT', '/eu/zona-privada', { lat: TALATONA[0], lng: TALATONA[1] }, ana.token);
  const r = await run(t, ana, line(TALATONA, 2, 300));
  assert.equal(r.body.visibilidade, 'amigos');
  assert.equal((await t.call('GET', `/actividades/${r.body.id}`, undefined, bruno.token)).status, 404);
  await t.call('POST', `/atletas/${ana.id}/seguir`, {}, bruno.token);
  assert.equal((await t.call('GET', `/actividades/${r.body.id}`, undefined, bruno.token)).status, 404, 'seguir não chega');
  await t.call('POST', `/atletas/${bruno.id}/seguir`, {}, ana.token);
  const seen = await t.call('GET', `/actividades/${r.body.id}`, undefined, bruno.token);
  assert.equal(seen.status, 200);
  assert.ok(seen.body.percurso.length < r.body.percurso.length, 'sem os pontos perto de casa');
  const clap = await t.call('POST', `/actividades/${r.body.id}/aplausos`, {}, bruno.token);
  assert.deepEqual(clap.body, { total: 1, meu: true });
  const feed = await t.call('GET', '/feed', undefined, bruno.token);
  assert.equal(feed.body.lista[0].actividadeId, r.body.id);
});

test('sombra: corrida contra a melhor marca guarda a diferença (SH1 a SH3)', async () => {
  const a = await athlete(t, 'Mário Sebastião');
  const best = await run(t, a, line(TALATONA, 5, 336));
  const s = await t.call('GET', '/sombra/melhor?metrica=5k', undefined, a.token);
  assert.equal(s.status, 200);
  assert.equal(s.body.serie.length, 101);
  const r = await run(t, a, line(TALATONA, 5, 337), { sombraDe: best.body.id });
  assert.equal(r.body.sombra.venceu, false);
  assert.ok(Math.abs(r.body.sombra.diferencaS + 5) <= 1, JSON.stringify(r.body.sombra));
});

test('lote sem rede: cada actividade é aceite uma vez', async () => {
  const a = await athlete(t, 'Rui Manuel');
  const id = uuidv7();
  const now = t.clock.now();
  const body = { actividades: [{ id, desporto: 'corrida', inicio: new Date(now.getTime() - 3600_000).toISOString(), fim: now.toISOString(), tempoMovimentoS: 3000 }] };
  const r1 = await t.call('POST', '/actividades/lote', body, a.token);
  const r2 = await t.call('POST', '/actividades/lote', body, a.token);
  assert.equal(r1.body.resultados[0].ok, true);
  assert.equal(r2.body.resultados[0].ok, true);
  assert.equal((await t.call('GET', '/actividades', undefined, a.token)).body.length, 1);
});

test('feed publico: apenas corridas e publicações explicitamente públicas, respeita silêncio', async () => {
  const author = await athlete(t, 'Feed Público Autor');
  const viewer = await athlete(t, 'Feed Público Leitor');
  const hidden = await run(t, author, line(TALATONA, 2, 320));
  assert.equal(hidden.body.visibilidade, 'amigos');
  await t.call('PATCH', '/eu/privacidade', { actividades: 'todos' }, author.token);
  const open = await run(t, author, line(TALATONA, 3, 310));
  assert.equal(open.body.visibilidade, 'todos');
  const pub = await t.call('POST','/publicacoes',{tipo:'corrida',actividadeId:open.body.id,legenda:'Volta pública',visibilidade:'todos'},author.token);
  const restricted = await t.call('POST','/publicacoes',{tipo:'corrida',actividadeId:hidden.body.id,legenda:'Privada',visibilidade:'amigos'},author.token);
  assert.equal(pub.status,201); assert.equal(restricted.status,201);
  const future = encodeURIComponent(new Date(t.clock.now().getTime()+1000).toISOString());
  const path='/feed?ambito=publico&antes='+future;
  const feed = await t.call('GET',path,undefined,viewer.token);
  assert.equal(feed.status,200,JSON.stringify(feed.body));
  assert.ok(feed.body.lista.some((x:any)=>x.actividadeId===open.body.id));
  assert.ok(!feed.body.lista.some((x:any)=>x.actividadeId===hidden.body.id));
  assert.ok(feed.body.publicacoes.some((x:any)=>x.id===pub.body.id));
  assert.ok(!feed.body.publicacoes.some((x:any)=>x.id===restricted.body.id));
  await t.call('POST','/bloqueios/'+author.id,{tipo:'silencio'},viewer.token);
  const muted = await t.call('GET',path,undefined,viewer.token);
  assert.ok(!muted.body.lista.some((x:any)=>x.atletaId===author.id));
  assert.ok(!muted.body.publicacoes.some((x:any)=>x.atletaId===author.id));
});
