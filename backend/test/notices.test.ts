import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { and, count, eq } from 'drizzle-orm';
import { auditLog, noticeDeliveries, notices, outbox, staff } from '../src/db/schema.js';
import { gym, phone, setup, type Gym, type T } from './helpers.js';

describe('Avisos internos', () => {
  let t: T, a: Gym, b: Gym;
  let dt: string, pt: string, member: string;
  const login = async (telefone: string, senha: string) => {
    const res = await t.call('POST', '/auth/entrar', { telefone, senha });
    assert.equal(res.status, 200);
    return res.body.accessToken as string;
  };
  const invite = async (perfil: 'pt' | 'dt', telefone = phone()) => {
    const res = await t.call('POST', '/equipa', { nome: 'Pessoa de teste', telefone, perfil }, a.dono);
    assert.equal(res.status, 201);
    return res.body.tempPassword ? login(telefone, res.body.tempPassword) : '';
  };
  const send = async (destino: string, contexto?: string, token = a.dono) =>
    t.call('POST', '/avisos', { destino, prioridade: 'urgente', texto: '  Um aviso de teste.  ', contexto }, token);
  const list = (token: string, perfil: string) => t.call('GET', '/avisos?perfil=' + perfil, undefined, token);
  const sent = (token = a.dono) => t.call('GET', '/avisos/enviados', undefined, token);
  const detail = (token: string, perfil: string, id: string) => t.call('GET', '/avisos/' + id + '?perfil=' + perfil, undefined, token);
  const mark = (token: string, perfil: string, id: string) => t.call('PATCH', '/avisos/' + id + '/lido?perfil=' + perfil, {}, token);
  const markAll = (token: string, perfil: string) => t.call('PATCH', '/avisos/lidos?perfil=' + perfil, {}, token);
  const inOrg = <R>(fn: (tx: import('../src/db/database.js').Tx) => Promise<R>) =>
    t.database.withOrg({ orgId: a.orgId, userId: a.rececao.userId }, fn);

  before(async () => {
    t = await setup();
    a = await gym(t, 'Ginásio A');
    b = await gym(t, 'Ginásio B');
    dt = await invite('dt');
    pt = await invite('pt');
    const tel = phone();
    const m = await t.call('POST', '/membros', {
      nome: 'Membro com conta', telefone: tel, filialId: a.talatona, consentimento: true, criarConta: true,
    }, a.rececao.token);
    member = await login(tel, m.body.tempPassword);
    const noAccount = await t.call('POST', '/membros', {
      nome: 'Membro sem conta', telefone: phone(), filialId: a.talatona, consentimento: true, criarConta: false,
    }, a.rececao.token);
    assert.equal(noAccount.status, 201);
  });
  after(() => t.close());

  it('valida sessão, perfil explícito e privilégio do dono', async () => {
    assert.equal((await t.call('GET', '/avisos?perfil=pt')).status, 401);
    assert.equal((await t.call('GET', '/avisos', undefined, pt)).status, 400);
    assert.equal((await list(pt, 'gerente')).status, 400);
    assert.equal((await list(a.gerente.token, 'dt')).status, 403);
    assert.equal((await list(a.dono, 'rececao')).status, 403);
    assert.equal((await markAll(a.rececao.token, 'financas')).status, 403);
    for (const token of [dt, member, pt, a.gerente.token, a.financas.token, a.rececao.token]) {
      assert.equal((await send('equipa', undefined, token)).status, 403);
      assert.equal((await sent(token)).status, 403);
    }
    assert.equal((await t.call('POST', '/equipa', { nome: 'DT', telefone: phone(), perfil: 'dt' }, a.gerente.token)).status, 403);
    assert.deepEqual((await t.call('GET', '/auth/eu', undefined, dt)).body.roles, ['dt']);
    for (const url of [
      '/filiais', '/ocorrencias', '/membros', '/aprovacoes', '/planos', '/caixa/turnos', '/facturas',
      '/acessos/lotacao/' + a.talatona, '/acessos/presentes', '/acessos/qr', '/pagamentos?filialId=' + a.talatona,
    ]) {
      assert.equal((await t.call('GET', url, undefined, dt)).status, 403);
    }
  });

  it('rejeita destinos vazios, texto inválido, links arbitrários e combinações sem autorização', async () => {
    assert.equal((await send('membro', 'plano', b.dono)).body.code, 'SEM_DESTINATARIOS');
    assert.deepEqual((await sent(b.dono)).body, []);
    for (const invalid of [
      { destino: 'gerente' }, { texto: '  ' }, { texto: 'x'.repeat(1001) }, { prioridade: 'alta' },
      { contexto: 'https://example.org' }, { contexto: 'entradas' }, { destino: 'equipa', contexto: 'agenda' },
      { autor: 'Outro' }, { orgId: b.orgId }, { userId: a.rececao.userId },
    ]) {
      const r = await t.call('POST', '/avisos', { destino: 'pt', texto: 'Teste', prioridade: 'normal', ...invalid }, a.dono);
      assert.equal(r.status, 400);
    }
  });

  it('entrega nos seis perfis, aceita os contextos previstos e mantém a auditoria sem SMS ou push', async () => {
    const outboxCount = async () => (await inOrg((tx) => tx.select({ n: count() }).from(outbox)))[0].n;
    const before = await outboxCount();
    for (const [role, token, context, total] of [
      ['rececao', a.rececao.token, 'entradas', 2], ['financas', a.financas.token, 'cobrancas', 1],
      ['pt', pt, 'agenda', 1], ['dt', dt, 'casos', 1], ['membro', member, 'plano', 1],
      ['membro', member, 'actividades', 1], ['dono', a.dono, 'aprovacoes', 1],
    ] as const) {
      const res = await send(role, context);
      assert.equal(res.status, 201, JSON.stringify(res.body));
      const item = res.body;
      assert.equal(item.total, total);
      assert.equal(item.lidos, 0);
      assert.equal(item.autor, 'Paulo Neto');
      assert.equal(item.texto, 'Um aviso de teste.');
      assert.equal(item.contexto, context);
      assert.equal(item.destino, role);
      assert.equal(item.criadoEm, t.clock.now().toISOString());
      const inbox = (await list(token, role)).body;
      assert.ok(inbox.avisos.some((x: any) => x.id === item.id && x.lidoEm === null));
      assert.equal((await detail(token, role, item.id)).body.contexto, context);
      assert.equal((await detail(b.dono, 'dono', item.id)).status, 404);
      assert.equal((await mark(b.dono, 'dono', item.id)).status, 404);
    }
    assert.equal(await outboxCount(), before);
    const log = await inOrg((tx) => tx.select().from(auditLog).where(eq(auditLog.action, 'aviso.enviado')));
    assert.ok(log.length >= 7);
    assert.ok(!JSON.stringify(log).includes('Um aviso de teste.'));
  });

  it('separa destinatários e organizações tanto nos controladores como por RLS', async () => {
    const n = (await send('rececao', 'entradas')).body;
    assert.equal((await detail(a.financas.token, 'financas', n.id)).status, 404);
    assert.equal((await detail(a.dono, 'dono', n.id)).status, 404);
    assert.equal((await mark(member, 'membro', n.id)).status, 404);
    assert.equal((await detail(b.rececao.token, 'rececao', n.id)).status, 404);
    assert.equal((await mark(b.rececao.token, 'rececao', n.id)).status, 404);
    const orgB = { orgId: b.orgId, userId: b.rececao.userId };
    assert.deepEqual(await t.database.withOrg(orgB, (tx) => tx.select().from(notices).where(eq(notices.id, n.id))), []);
    const own = await inOrg((tx) => tx.select().from(noticeDeliveries).where(eq(noticeDeliveries.noticeId, n.id)));
    assert.deepEqual(own.map((d) => d.userId), [a.rececao.userId]);
    const changed = await inOrg((tx) => tx.update(noticeDeliveries).set({ readAt: t.clock.now() })
      .where(eq(noticeDeliveries.userId, a.rececao2.userId)).returning());
    assert.deepEqual(changed, []);
    const privateId = (await send('membro')).body.id;
    assert.deepEqual(await inOrg((tx) => tx.select().from(notices).where(eq(notices.id, privateId))), []);
  });

  it('mantém a primeira data de leitura e marca apenas a caixa de quem fez o pedido', async () => {
    const user = a.rececao.token;
    await markAll(user, 'rececao');
    const n = (await send('rececao')).body;
    await send('rececao');
    assert.equal((await list(user, 'rececao')).body.naoLidos, 2);
    const read = (await mark(user, 'rececao', n.id)).body;
    assert.equal(read.lidoEm, t.clock.now().toISOString());
    t.clock.set(new Date(t.clock.now().getTime() + 120_000));
    assert.deepEqual((await mark(user, 'rececao', n.id)).body, read);
    assert.equal((await list(user, 'rececao')).body.naoLidos, 1);
    assert.equal((await markAll(user, 'rececao')).body.marcados, 1);
    assert.equal((await markAll(user, 'rececao')).body.marcados, 0);
    const fresh = await login(a.rececao.phone, a.rececao.password);
    assert.equal((await list(fresh, 'rececao')).body.naoLidos, 0);
    assert.equal((await detail(a.rececao2.token, 'rececao', n.id)).body.lidoEm, null);
    const status = (await sent()).body.find((x: any) => x.id === n.id);
    assert.equal(status.lidos, 1);
    assert.equal(status.total, 2);
  });

  it('materializa a equipa no envio e não amplia as filiais de um segundo perfil', async () => {
    const old = (await send('equipa')).body;
    assert.equal(old.total, 5);
    assert.equal(old.contexto, null);
    assert.equal((await detail(member, 'membro', old.id)).status, 404);
    assert.equal((await detail(a.dono, 'dono', old.id)).status, 404);
    for (const [token, profile] of [[pt, 'pt'], [dt, 'dt'], [a.rececao.token, 'rececao'], [a.financas.token, 'financas']]) {
      assert.equal((await detail(token, profile, old.id)).status, 200);
    }
    await invite('dt', a.rececao.phone);
    const both = await login(a.rececao.phone, a.rececao.password);
    assert.deepEqual((await t.call('GET', '/auth/eu', undefined, both)).body.branchIds, [a.talatona]);
    assert.equal((await t.call('GET', '/filiais', undefined, both)).status, 200);
    assert.equal((await t.call('GET', '/ocorrencias', undefined, both)).status, 200);
    assert.equal((await detail(both, 'dt', old.id)).status, 404);
    const next = (await send('equipa')).body;
    assert.equal(next.total, 5);
    assert.equal((await mark(both, 'dt', next.id)).status, 200);
    assert.equal((await detail(both, 'rececao', next.id)).body.lidoEm, null);
    await mark(both, 'rececao', next.id);
    assert.equal((await sent()).body.find((x: any) => x.id === next.id).lidos, 1);
    await inOrg((tx) => tx.update(staff).set({ active: false }).where(and(eq(staff.userId, a.rececao.userId), eq(staff.role, 'dt'))));
    assert.equal((await list(both, 'dt')).status, 403);
    assert.equal((await list(both, 'rececao')).status, 200);
    const newPT = await invite('pt');
    assert.equal((await detail(newPT, 'pt', old.id)).status, 404);
  });
});
