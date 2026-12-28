import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { sql } from 'drizzle-orm';
import { uuidv7 } from '../src/common/ids.js';
import { one } from '../src/db/database.js';
import { athlete, key, line, run, setup, TALATONA, type T } from './helpers.js';

let t: T;
before(async () => (t = await setup()));
after(async () => t.close());

const activity = () => ({
  id: uuidv7(), desporto: 'corrida',
  inicio: '2026-11-05T06:00:00+01:00', fim: '2026-11-05T06:30:00+01:00',
  tempoMovimentoS: 1800,
});

test('só corrida no registo individual, lote, interesses e objectivo', async () => {
  const { token } = await athlete(t, 'Lina Corre', { interesses: [0], objectivo: 'primeira_prova' });
  for (const desporto of ['caminhada', 'bicicleta', 'musculacao', 'outro', 'trail', '']) {
    const wrong = { ...activity(), desporto };
    assert.equal((await t.call('POST', '/actividades', wrong, token)).status, 400);
    assert.equal((await t.call('POST', '/actividades/lote', { actividades: [activity(), wrong] }, token)).status, 400);
  }
  assert.deepEqual((await t.call('GET', '/actividades', undefined, token)).body, []);
  assert.equal((await t.call('POST', '/actividades', { ...activity(), series: [1, 2] }, token)).status, 400);
  for (const data of [{ interesses: [0, 2] }, { objectivo: 'forca' }]) {
    assert.equal((await t.call('PATCH', '/eu/perfil', data, token)).status, 400);
  }
  assert.equal((await t.call('POST', '/actividades', activity(), token)).status, 201);
});

test('histórico misto não altera a semana, as tabelas, os recordes, o território nem as estafetas', async () => {
  const a = await athlete(t, 'Katia João');
  const b = await athlete(t, 'Tina Ferreira');
  const db = t.database.db;
  const old = uuidv7(), pub = uuidv7(), claim = uuidv7();
  const get = async (url: string, token = a.token) => t.call('GET', url, undefined, token);
  await db.execute(sql`UPDATE users SET interests = '{0,2,3}', goal = 'forca' WHERE id = ${a.id}`);
  await db.execute(sql`INSERT INTO activities (id,user_id,sport,started_at,ended_at,day,moving_s,distance_m,valid_distance_m,status,visibility,track)
    VALUES (${old},${a.id},'caminhada','2026-11-04 05:00Z','2026-11-04 06:00Z','2026-11-04',3600,12000,12000,'valida','todos',${JSON.stringify(line(TALATONA, 1, 500))}::jsonb)`);
  await db.execute(sql`INSERT INTO records (id,user_id,metric,seconds,activity_id,official,achieved_at)
    VALUES (${uuidv7()},${a.id},'5k',60,${old},true,'2026-11-04 06:00Z')`);
  await db.execute(sql`INSERT INTO posts (id,user_id,kind,activity_id,visibility) VALUES (${pub},${a.id},'corrida',${old},'todos')`);
  await db.execute(sql`INSERT INTO achievements (user_id,code) VALUES (${a.id},'10-km')`);
  await db.execute(sql`INSERT INTO territory_claims (id,user_id,activity_id,season,zone,cells,area_m2,perimeter_m)
    VALUES (${claim},${a.id},${old},'2026-11','zona',1,1000000,12000)`);
  await db.execute(sql`INSERT INTO territory_cells (season,cell,zone,owner_id,claim_id,area_m2,claimed_at)
    VALUES ('2026-11','celula','zona',${a.id},${claim},1000000,'2026-11-04 06:00Z')`);
  const me = (await get('/eu')).body;
  assert.equal(me.objectivo, null);
  assert.deepEqual(me.interesses, [0]);
  assert.deepEqual(me.marcas, {});
  for (const url of [`/actividades/${old}`, `/actividades/${old}/sombra`, `/segmentos/${old}`, `/publicacoes/${pub}`, `/conversas/act:${old}/mensagens`, `/conversas/pub:${pub}/mensagens`]) {
    assert.equal((await get(url)).status, 404, url);
    assert.equal((await get(url, b.token)).status, 404, url);
  }
  assert.equal((await t.call('POST', '/actividades', { ...activity(), id: old }, a.token)).status, 409);
  assert.equal((await t.call('POST', '/actividades', { ...activity(), sombraDe: old }, a.token)).status, 404);
  assert.equal((await t.call('POST', '/publicacoes', { tipo: 'corrida', actividadeId: old }, a.token)).status, 404);
  assert.equal((await t.call('POST', `/actividades/${old}/aplausos`, {}, a.token)).status, 404);
  await t.call('PATCH', '/eu/privacidade', { actividades: 'todos' }, a.token);
  await t.call('POST', `/atletas/${a.id}/seguir`, {}, b.token);
  const real = await run(t, a, line(TALATONA, 5, 300));
  assert.equal(real.status, 201);
  const history = (await get('/actividades')).body;
  assert.equal(history.length, 1);
  assert.equal(history[0].id, real.body.id);
  assert.equal(history[0].recorde, true);
  assert.deepEqual((await get('/feed', b.token)).body.lista.map((x: any) => x.actividadeId), [real.body.id]);
  const home = (await get('/eu/inicio')).body;
  assert.equal(home.semana.feitos, 1);
  assert.equal(home.territorio.km2, 0);
  assert.equal((await get('/eu')).body.marcas['5k'], 1500);
  assert.equal((await get('/conquistas')).body.lista.find((x: any) => x.codigo === '10-km').feita, false);
  const evolution = (await get('/evolucao')).body;
  assert.equal(evolution.corridasSemana, 1);
  assert.equal(evolution.estaSemanaKm, 5);
  assert.ok(!('treinosForcaSemana' in evolution));
  assert.equal((await get('/rankings?tipo=consistencia')).body.lista[0].valor, 1);
  const relay = await t.call('POST', '/estafetas', { nome: 'Equipa 20 km', metaKm: 20, inicio: '2026-11-01T00:00:00Z', prazo: '2026-11-15T00:00:00Z', membros: [b.id] }, a.token);
  assert.equal(relay.body.feitosKm, 5);
  assert.equal((await one(db, sql`SELECT sport FROM activities WHERE id = ${old}`))?.sport, 'caminhada');
});

test('grupos e eventos com modalidades mistas, ligação directa e avisos', async () => {
  const a = await athlete(t, 'Joana Alberto');
  const b = await athlete(t, 'Ester Neto');
  const db = t.database.db;
  const id = uuidv7(), arena = uuidv7(), event = uuidv7(), notice = uuidv7();
  const get = (url: string) => t.call('GET', url, undefined, a.token);
  await db.execute(sql`INSERT INTO groups (id,name,kinds,entry,invite_code,owner_id) VALUES (${id},'Passeios','{Caminhada}','publica','PASS01',${a.id})`);
  await db.execute(sql`INSERT INTO group_members (group_id,user_id,role,status) VALUES (${id},${a.id},'dono','activo')`);
  await db.execute(sql`INSERT INTO rooms (id,kind,owner_id,title,data,visibility,starts_at) VALUES
    (${arena},'arena',${a.id},'Arena','{}','publica','2026-11-06 06:00Z'),
    (${event},'evento',${a.id},'Provas','{"categorias":["5 km","Caminhada","10 km"]}','publica','2026-11-06 06:00Z')`);
  await db.execute(sql`INSERT INTO room_members (room_id,user_id,role,status,data) VALUES
    (${arena},${a.id},'organizador','inscrito','{}'),
    (${event},${a.id},'organizador','inscrito','{"categoria":"5 km"}'),
    (${event},${b.id},'participante','inscrito','{"categoria":"Caminhada"}')`);
  await db.execute(sql`INSERT INTO notices (id,user_id,kind,title,link,delivery,deliver_at,day) VALUES
    (${notice},${a.id},'sala','Arena',${`/sala?id=${arena}`},'so_app','2026-11-04 06:00Z','2026-11-04')`);
  assert.equal((await get(`/grupos/${id}`)).status, 404);
  assert.equal((await get(`/grupos/${id}/pagina`)).status, 404);
  assert.deepEqual((await get('/grupos')).body, []);
  assert.equal((await t.call('POST', '/grupos/codigo/PASS01/entrar', {}, b.token)).status, 404);
  assert.equal((await get(`/salas/${arena}`)).status, 404);
  assert.equal((await get(`/conversas/sala:${arena}/mensagens`)).status, 404);
  assert.equal((await get('/eu/inicio')).body.avisosPorLer, 0);
  assert.deepEqual((await get('/avisos')).body, []);
  assert.equal((await t.call('POST', '/avisos/lidos', {}, a.token)).status, 200);
  assert.equal((await one(db, sql`SELECT read_at FROM notices WHERE id = ${notice}`))?.read_at, null);
  const sala = (await get(`/salas/${event}`)).body;
  assert.deepEqual(sala.dados.categorias, ['5 km', '10 km']);
  assert.equal(sala.membros.length, 1);
  // Um resultado antigo pode não ter actividade associada. A inscrição ainda identifica a prova.
  await db.execute(sql`INSERT INTO room_results (room_id,user_id,time_s) VALUES (${event},${a.id},1300),(${event},${b.id},4500)`);
  const results = (await get(`/salas/${event}/resultados`)).body;
  assert.equal(results.terminaram, 1);
  assert.deepEqual(results.classificacao.map((x: any) => x.atletaId), [a.id]);
  assert.equal((await get('/salas')).body.some((x: any) => x.id === arena), false);
  const calendar = (await get('/calendario')).body;
  assert.ok(calendar.some((x: any) => x.link === `/eventos?id=${event}`));
  assert.ok(!JSON.stringify(calendar).includes(arena));
  assert.equal((await t.call('PATCH', `/salas/${event}/membros/${a.id}`, { dados: { categoria: 'Caminhada' } }, a.token)).status, 400);
  assert.equal((await t.call('PATCH', `/salas/${event}`, { dados: { categorias: ['5 km', 'Caminhada'] } }, a.token)).status, 400);
  assert.equal((await t.call('POST', '/salas', { tipo: 'arena', titulo: 'Arena' }, a.token)).status, 400);
  assert.equal((await t.call('POST', '/salas', { tipo: 'desafio', titulo: 'Desafio', dados: { jogo: 'ciclismo' } }, a.token)).status, 400);
  assert.equal((await t.call('POST', '/grupos', { nome: 'Passeio', tipos: ['ciclismo'], entrada: 'publica' }, a.token)).status, 400);
  const trail = await t.call('POST', '/grupos', { nome: 'Trilhos', tipos: ['trail'], entrada: 'publica' }, a.token);
  assert.equal(trail.body.modalidade, 'trail');
  assert.equal((await t.call('PATCH', `/grupos/${trail.body.id}`, { modalidade: 'funcional' }, a.token)).status, 400);
});

test('mantém intervalos de corrida e protege as entradas antigas, inclusive a eliminação por id', async () => {
  const a = await athlete(t, 'Alda Reis');
  const db = t.database.db;
  const timer = uuidv7(), reward = uuidv7();
  await db.execute(sql`INSERT INTO timers (id,user_id,name,kind,work_s,rest_s,rounds,exercises) VALUES (${timer},${a.id},'Carga','livre',30,10,4,'{Agachamento}')`);
  await db.execute(sql`INSERT INTO reward_items (id,partner,title,scope,cost) VALUES (${reward},'Antigo','Aula','ginasio',10)`);
  for (const url of ['/plano', '/plano/ajuste', '/treino/sessao-aberta', '/treino/evolucao', '/maquinas/AA', '/ginasio/hoje', '/eu/ginasio/inscricao']) {
    assert.equal((await t.call('GET', url, undefined, a.token)).status, 404, url);
  }
  assert.equal((await t.call('POST', '/treino/series', {}, a.token)).status, 404);
  assert.equal((await t.call('GET', '/feed?ambito=ginasio', undefined, a.token)).status, 400);
  assert.equal((await t.call('GET', '/recompensas/catalogo?ambito=ginasio', undefined, a.token)).status, 400);
  assert.equal((await t.call('POST', '/recompensas/trocas', { itemId: reward, chaveIdempotencia: key() }, a.token)).status, 404);
  const input = { nome: 'Intervalos 6×400', tipo: 'livre', trabalhoS: 120, descansoS: 30, rondas: 6 };
  for (const data of [{ ...input, tipo: 'emom' }, { ...input, exercicios: ['Agachamento'] }]) {
    assert.equal((await t.call('POST', '/temporizadores', data, a.token)).status, 400);
  }
  const created = await t.call('POST', '/temporizadores', input, a.token);
  assert.equal(created.status, 201);
  assert.deepEqual((await t.call('GET', '/temporizadores', undefined, a.token)).body, [created.body]);
  await t.call('DELETE', `/temporizadores/${timer}`, undefined, a.token);
  assert.ok(await one(db, sql`SELECT 1 FROM timers WHERE id = ${timer}`));
});
