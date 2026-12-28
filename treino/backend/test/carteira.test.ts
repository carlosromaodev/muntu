import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { athlete, line, run, setup, TALATONA, type T } from './helpers.js';

let t: T;
before(async () => (t = await setup()));
after(async () => t.close());

const kz = (body: any) => body.disponivel as number;
/** Carrega a carteira pelo Express simulado (confirma ao ler o pagamento). */
async function topUp(token: string, valor: number) {
  const p = await t.call('POST', '/pagamentos', { para: 'carregamento', metodo: 'express', valor }, token);
  assert.equal(p.status, 201, JSON.stringify(p.body));
  assert.equal(p.body.estado, 'pendente');
  const c = await t.call('GET', `/pagamentos/${p.body.id}`, undefined, token);
  assert.equal(c.body.estado, 'confirmado');
  assert.match(c.body.recibo, /^FR 2026\/\d+$/);
  return c.body;
}

test('carteira: carregar, limite sem BI, levantar com código SMS e recibo (CT1, CT2, CT3, CT5, VB1)', async () => {
  const a = await athlete(t, 'Celma Bento');
  assert.equal(kz((await t.call('GET', '/carteira', undefined, a.token)).body), 0);
  await topUp(a.token, 150_000);
  const over = await t.call('POST', '/pagamentos', { para: 'carregamento', metodo: 'referencia', valor: 60_000 }, a.token);
  assert.equal(over.status, 409, 'mais de 200 000 Kz por mês sem BI');
  assert.equal(over.body.code, 'LIMITE_SEM_BI');
  const ref = await t.call('POST', '/pagamentos', { para: 'carregamento', metodo: 'referencia', valor: 20_000 }, a.token);
  assert.equal(ref.body.entidade, '11223');
  assert.match(ref.body.referencia, /^\d{9}$/);
  assert.equal((await t.call('GET', `/pagamentos/${ref.body.id}`, undefined, a.token)).body.estado, 'confirmado');
  const w = await t.call('GET', '/carteira', undefined, a.token);
  assert.equal(kz(w.body), 170_000);
  assert.equal(w.body.movimentos[0].tipo, 'carregamento');

  // Levantar: código por SMS, depois sai da carteira.
  const lev = await t.call('POST', '/carteira/levantar', { valor: 40_000, destino: 'express' }, a.token);
  assert.equal(lev.status, 201);
  assert.match(lev.body.codigoDev, /^\d{6}$/);
  assert.equal((await t.call('POST', `/carteira/levantar/${lev.body.id}/confirmar`, { codigo: '000000' }, a.token)).status, 400);
  const ok = await t.call('POST', `/carteira/levantar/${lev.body.id}/confirmar`, { codigo: lev.body.codigoDev }, a.token);
  assert.equal(ok.status, 200, JSON.stringify(ok.body));
  assert.equal(ok.body.montante, -40_000);
  assert.equal(ok.body.estado, 'Concluído');
  assert.equal(ok.body.saldoDepois, 130_000);
  assert.equal(kz((await t.call('GET', '/carteira', undefined, a.token)).body), 130_000);
  assert.equal((await t.call('POST', '/carteira/levantar', { valor: 500_000, destino: 'express' }, a.token)).status, 409);
  assert.equal((await t.call('POST', '/carteira/levantar', { valor: 10_000, destino: 'iban' }, a.token)).body.code, 'SEM_IBAN');

  // IBAN em nome de outra pessoa é recusado; BI validado tira o limite.
  assert.equal((await t.call('POST', '/eu/metodos/iban', { iban: 'AO06 0040 0000 1234 5678 1018 3', titular: 'Outra Pessoa', banco: 'BAI' }, a.token)).body.code, 'TITULAR_DIFERENTE');
  const m = await t.call('POST', '/eu/metodos/iban', { iban: 'AO06 0040 0000 1234 5678 1018 3', titular: 'Celma Bento', banco: 'BAI' }, a.token);
  assert.equal(m.body.iban[0].iban, 'AO06 ••• 0183');
  const img = 'data:image/jpeg;base64,/9j/4AAQSkZJRg==';
  const bi = await t.call('PUT', '/eu/bi', { nome: 'Celma Maria Bento', numero: '004512345LA041', validade: '2031-08-01', frente: img, verso: img, selfie: img }, a.token);
  assert.equal(bi.body.estado, 'validado');
  assert.equal(bi.body.numero, '00•••••LA041');
  assert.equal((await t.call('POST', '/pagamentos', { para: 'carregamento', metodo: 'express', valor: 100_000 }, a.token)).status, 201, 'sem limite com BI');
});

test('Express recusado conta tentativas e mostra o motivo (PG4)', async () => {
  const a = await athlete(t, 'Bruno Tavares');
  const p = await t.call('POST', '/pagamentos', { para: 'carregamento', metodo: 'express', valor: 5000, telefone: '923450000' }, a.token);
  const r = await t.call('GET', `/pagamentos/${p.body.id}`, undefined, a.token);
  assert.equal(r.body.estado, 'recusado');
  assert.match(r.body.motivo, /saldo insuficiente/);
  assert.equal(r.body.tentativasHoje, 1);
  assert.equal(kz((await t.call('GET', '/carteira', undefined, a.token)).body), 0);
});

test('desafio: rascunho, pagar e enviar, convite por link, pagar por outro, resultados e prémio cativo 24 h (CP, OR, CT1)', async () => {
  const celma = await athlete(t, 'Celma Bento');
  const ana = await athlete(t, 'Ana Domingos');
  const nelson = await athlete(t, 'Nelson Kapinga');
  await topUp(celma.token, 20_000);
  await topUp(ana.token, 10_000);
  const comeca = new Date(t.clock.now().getTime() + 3 * 86_400_000).toISOString();
  const d = await t.call('POST', '/desafios', { jogo: 'corrida', titulo: 'Desafio da Marginal', comeca, convidados: [ana.id, nelson.id], dados: { onde: 'presencial', formato: 'trio', distanciaM: 5000, entradaKz: 2000, premios: [70, 30], vagas: 3 } }, celma.token);
  assert.equal(d.status, 201, JSON.stringify(d.body));
  assert.equal(d.body.estado, 'rascunho');
  assert.equal(d.body.membros.length, 1, 'os convites só saem ao enviar');
  assert.equal((await t.call('POST', `/salas/${d.body.id}/enviar`, {}, celma.token)).body.code, 'PAGA_PRIMEIRO');
  const q = await t.call('POST', '/pagamentos/orcamento', { para: 'sala', alvo: d.body.id }, celma.token);
  assert.equal(q.body.montante, 2000);
  assert.deepEqual(q.body.metodos, ['carteira', 'express', 'referencia']);
  const pay = await t.call('POST', '/pagamentos', { para: 'sala', alvo: d.body.id, metodo: 'carteira' }, celma.token);
  assert.equal(pay.body.estado, 'confirmado');
  const room = await t.call('GET', `/salas/${d.body.id}`, undefined, celma.token);
  assert.equal(room.body.estado, 'aberta', 'pagar abre e envia');
  assert.equal(room.body.membros.length, 3);
  const w = await t.call('GET', '/carteira', undefined, celma.token);
  assert.equal(w.body.disponivel, 18_000);
  assert.equal(w.body.cativo, 2000);

  // Link: a página web e o resumo funcionam sem sessão.
  const link = await t.call('POST', `/salas/${d.body.id}/link`, {}, celma.token);
  assert.match(link.body.link, /^https:\/\/muntu\.ao\/d\/[A-Z0-9]{4}$/);
  const pub = await t.call('GET', `/convites/d/${link.body.codigo}`);
  assert.equal(pub.status, 200);
  assert.equal(pub.body.organizador, 'Celma');
  assert.equal(pub.body.entradaKz, 2000);
  const html = await t.app.inject({ method: 'GET', url: `/v1/d/${link.body.codigo}` });
  assert.match(html.headers['content-type'] as string, /text\/html/);
  assert.match(html.body, /Celma desafia-te/);

  // A Ana paga a dela e a do Nelson (pagar por outro).
  assert.equal((await t.call('POST', '/pagamentos', { para: 'sala', alvo: d.body.id, metodo: 'carteira', por: [ana.id, nelson.id] }, ana.token)).body.estado, 'confirmado');
  assert.equal((await t.call('POST', '/pagamentos', { para: 'sala', alvo: d.body.id, metodo: 'carteira' }, nelson.token)).body.code, 'JA_PAGO');
  const panel = await t.call('GET', `/salas/${d.body.id}/painel`, undefined, celma.token);
  assert.equal(panel.body.pagaram, 3);
  assert.equal(panel.body.cativo, 6000);
  assert.equal(panel.body.taxa, 600);
  assert.deepEqual(panel.body.lugares, [3780, 1620]);
  assert.equal((await t.call('GET', `/salas/${d.body.id}/painel`, undefined, ana.token)).status, 403);

  // Corrida e resultados: Ana 1.ª, Celma 2.ª, Nelson 3.º.
  await t.call('PATCH', `/salas/${d.body.id}`, { estado: 'a_decorrer' }, celma.token);
  const r1 = await run(t, ana, line(TALATONA, 5, 280));
  const r2 = await run(t, celma, line(TALATONA, 5, 290));
  const r3 = await run(t, nelson, line(TALATONA, 5, 300));
  for (const [who, r] of [[ana, r1], [celma, r2], [nelson, r3]] as const) assert.equal((await t.call('POST', `/salas/${d.body.id}/resultado`, { actividadeId: r.body.id }, who.token)).status, 200);
  const prov = await t.call('GET', `/salas/${d.body.id}/resultados`, undefined, nelson.token);
  assert.equal(prov.body.provisorio, true);
  assert.deepEqual(prov.body.classificacao.map((x: any) => x.nome), ['Ana Domingos', 'Celma Bento', 'Nelson Kapinga']);
  assert.equal(prov.body.classificacao[0].premio, 3780);
  const published = await t.call('POST', `/salas/${d.body.id}/resultados/publicar`, {}, celma.token);
  assert.equal(published.status, 200, JSON.stringify(published.body));
  assert.equal(published.body.provisorio, false);
  const wa = await t.call('GET', '/carteira', undefined, ana.token);
  assert.equal(wa.body.cativo, 3780, 'prémio cativo até passar o prazo das contestações');
  assert.equal(wa.body.cativos[0].tipo, 'premio');

  // Contestação do Nelson mantém o prémio cativo até ser decidida.
  const disp = await t.call('POST', `/salas/${d.body.id}/contestacoes`, { motivo: 'batota', texto: 'Cortou caminho no km 3', contra: ana.id }, nelson.token);
  assert.equal(disp.status, 201);
  t.clock.set(new Date(t.clock.now().getTime() + 25 * 3600_000));
  assert.equal((await t.call('GET', '/carteira', undefined, ana.token)).body.cativo, 3780, 'contestação aberta trava o prémio');
  const dec = await t.call('POST', `/contestacoes/${disp.body.id}/decisao`, { decisao: 'rejeitar', motivo: 'Passou dentro do limite.' }, celma.token);
  assert.equal(dec.body.estado, 'rejeitada');
  const after = await t.call('GET', '/carteira', undefined, ana.token);
  assert.equal(after.body.cativo, 0);
  assert.equal(after.body.disponivel, 10_000 - 4000 + 3780);
  t.clock.set(new Date('2026-11-05T07:30:00+01:00'));
});

test('cancelar devolve tudo sem taxa; sair a menos de 24 h devolve metade (OR10, GV10)', async () => {
  const o = await athlete(t, 'Paulo Lemos');
  const b = await athlete(t, 'Inês Neto');
  const c = await athlete(t, 'Rui Faria');
  await topUp(o.token, 10_000);
  await topUp(b.token, 10_000);
  await topUp(c.token, 10_000);
  const soon = new Date(t.clock.now().getTime() + 6 * 3600_000).toISOString();
  const d = await t.call('POST', '/desafios', { jogo: 'percurso', titulo: 'Volta do Kilamba', comeca: soon, convidados: [b.id, c.id], dados: { entradaKz: 3000 } }, o.token);
  await t.call('POST', '/pagamentos', { para: 'sala', alvo: d.body.id, metodo: 'carteira' }, o.token);
  await t.call('POST', '/pagamentos', { para: 'sala', alvo: d.body.id, metodo: 'carteira' }, b.token);
  await t.call('POST', '/pagamentos', { para: 'sala', alvo: d.body.id, metodo: 'carteira' }, c.token);
  const leave = await t.call('POST', `/salas/${d.body.id}/sair`, {}, c.token);
  assert.equal(leave.body.devolvido, 1500, 'menos de 24 h antes: metade');
  const can = await t.call('POST', `/salas/${d.body.id}/cancelar`, { motivo: 'Chuva' }, o.token);
  assert.equal(can.body.estado, 'cancelada');
  assert.equal(can.body.devolvido, 3000 + 3000 + 1500);
  assert.equal(can.body.tardio, false);
  assert.equal((await t.call('GET', '/carteira', undefined, b.token)).body.disponivel, 10_000);
  assert.equal((await t.call('GET', '/carteira', undefined, c.token)).body.disponivel, 10_000);
  assert.equal((await t.call('GET', '/organizar', undefined, o.token)).body.terminados[0].estado, 'cancelada');
});

test('desafio público: pedir para entrar, aceitar, abertos perto de ti (LS1, DS5O, OR2)', async () => {
  const p = await athlete(t, 'Paulo Lemos');
  const x = await athlete(t, 'Marta Sousa');
  const d = await t.call('POST', '/desafios', { jogo: 'corrida', titulo: 'Paulo procura rival', visibilidade: 'publica', dados: { entradaKz: 0, aprovacao: true, vagas: 2, formato: 'duelo', local: { nome: 'Kilamba', lat: -8.99, lng: 13.27 } } }, p.token);
  await t.call('POST', `/salas/${d.body.id}/enviar`, {}, p.token);
  const open = await t.call('GET', `/desafios/abertos?lat=-8.98&lng=13.26&km=10`, undefined, x.token);
  assert.ok(open.body.some((r: any) => r.id === d.body.id));
  assert.equal((await t.call('GET', `/desafios/abertos?lat=-8.5&lng=13.2&km=10`, undefined, x.token)).body.some((r: any) => r.id === d.body.id), false, 'longe demais');
  const req = await t.call('POST', `/salas/${d.body.id}/pedir`, {}, x.token);
  assert.equal(req.body.eu.estado, 'pedido');
  const ins = await t.call('GET', `/salas/${d.body.id}/inscritos`, undefined, p.token);
  assert.equal(ins.body.aEspera.length, 1);
  const ok = await t.call('POST', `/salas/${d.body.id}/pedidos/${x.id}`, { aceitar: true }, p.token);
  assert.equal(ok.body.aceites.length, 1);
  assert.equal((await t.call('GET', `/salas/${d.body.id}`, undefined, x.token)).body.eu.estado, 'aceite');
});

test('grupo: quota com desconto, caixa com taxa, compra cativa até à entrega e meta (GR4, GR5, GR5B)', async () => {
  const adm = await athlete(t, 'Celma Bento');
  const m = await athlete(t, 'Joana Kiala');
  const g = await t.call('POST', '/grupos', { nome: 'Corredores de Talatona', entrada: 'publica' }, adm.token);
  assert.equal((await t.call('PATCH', `/grupos/${g.body.id}`, { modalidade: 'corrida', cidade: 'Luanda', horarios: [{ dia: 'Ter', hora: '06:00', local: 'Belas Shopping', treino: '8 km Z2' }] }, adm.token)).status, 200);
  await t.call('PUT', `/grupos/${g.body.id}/regulamento`, { regras: [{ t: 'Pontualidade', s: 'Saída às 06:00 em ponto.' }] }, adm.token);
  assert.equal((await t.call('POST', `/grupos/${g.body.id}/pedir`, { aceitaRegulamento: false }, m.token)).body.code, 'REGULAMENTO');
  assert.equal((await t.call('POST', `/grupos/${g.body.id}/pedir`, { aceitaRegulamento: true }, m.token)).body.estado, 'activo');
  assert.equal((await t.call('POST', `/grupos/${g.body.id}/cobrancas`, { tipo: 'quota', valorKz: 5000 }, m.token)).status, 403);
  await t.call('POST', `/grupos/${g.body.id}/cobrancas`, { tipo: 'quota', valorKz: 5000, multaKz: 500 }, adm.token);
  const quota = await t.call('GET', `/grupos/${g.body.id}/quota`, undefined, m.token);
  const six = quota.body.opcoes.find((o: any) => o.meses === 6);
  assert.equal(six.total, 27_000);
  await topUp(m.token, 50_000);
  const p = await t.call('POST', '/pagamentos', { para: 'cobranca', alvo: quota.body.cobrancaId, metodo: 'carteira', meses: 6 }, m.token);
  assert.equal(p.body.montante, 27_000);
  assert.equal(p.body.estado, 'confirmado');
  const q2 = await t.call('GET', `/grupos/${g.body.id}/quota`, undefined, m.token);
  assert.equal(q2.body.pagaAte, '2027-04-30');
  assert.equal(q2.body.emDia, true);
  const cx = await t.call('GET', `/grupos/${g.body.id}/caixa`, undefined, adm.token);
  assert.equal(cx.body.saldo, 27_000 - 405, 'taxa de 1,5% paga pelo grupo');

  // Compra: o dinheiro fica cativo até a entrega ser confirmada.
  const c = await t.call('POST', `/grupos/${g.body.id}/cobrancas`, { tipo: 'compra', artigo: 'Camisola oficial 2026', fornecedor: 'Kanzala Sport', precoKz: 6500, fecha: '2026-11-20T23:59:00+01:00', tamanhos: ['S', 'M', 'L'], minimo: 1 }, adm.token);
  assert.equal((await t.call('POST', '/pagamentos', { para: 'cobranca', alvo: c.body.id, metodo: 'carteira', tamanho: 'XL' }, m.token)).body.code, 'TAMANHO');
  await t.call('POST', '/pagamentos', { para: 'cobranca', alvo: c.body.id, metodo: 'carteira', tamanho: 'M' }, m.token);
  assert.equal((await t.call('GET', '/carteira', undefined, m.token)).body.cativo, 6500);
  const det = await t.call('GET', `/cobrancas/${c.body.id}`, undefined, adm.token);
  assert.deepEqual(det.body.porTamanho, { M: 1 });
  await t.call('POST', `/cobrancas/${c.body.id}/estado`, { estado: 'entregue' }, adm.token);
  assert.equal((await t.call('GET', '/carteira', undefined, m.token)).body.cativo, 0);

  // Meta: ao atingir, entra na caixa.
  const meta = await t.call('POST', `/grupos/${g.body.id}/cobrancas`, { tipo: 'meta', objectivo: 'Tenda de apoio', metaKz: 10_000, ate: '2026-12-31T23:59:00+01:00' }, adm.token);
  await t.call('POST', '/pagamentos', { para: 'cobranca', alvo: meta.body.id, metodo: 'carteira', valor: 10_000, mostrarNome: true }, m.token);
  const md = await t.call('GET', `/cobrancas/${meta.body.id}`, undefined, m.token);
  assert.equal(md.body.estado, 'terminada');
  assert.equal(md.body.ultimas[0].nome, 'Joana Kiala');
  const people = await t.call('GET', `/grupos/${g.body.id}/pessoas`, undefined, adm.token);
  assert.equal(people.body.contagem.todos, 2);
  assert.equal((await t.call('PATCH', `/grupos/${g.body.id}/pessoas/${m.id}`, { papel: 'tesoureiro' }, adm.token)).body.papel, 'tesoureiro');
  assert.equal((await t.call('GET', `/grupos/${g.body.id}/funcoes`, undefined, m.token)).body.funcoes.find((f: any) => f.papel === 'tesoureiro').pessoas, 1);
});

test('bloquear, denunciar mensagem no grupo e decidir (RP0–RP3)', async () => {
  const a = await athlete(t, 'Celma Bento');
  const b = await athlete(t, 'Paulo Mateus');
  const g = await t.call('POST', '/grupos', { nome: 'Kilamba Runners', entrada: 'publica' }, a.token);
  await t.call('POST', `/grupos/${g.body.id}/entrar`, {}, b.token);
  const msg = await t.call('POST', `/conversas/grupo:${g.body.id}/mensagens`, { texto: 'insulto' }, b.token);
  const r = await t.call('POST', '/denuncias', { alvo: 'mensagem', id: msg.body.id, motivo: 'assedio', texto: 'Insultos no chat' }, a.token);
  assert.match(r.body.ref, /^D-\d+$/);
  assert.equal((await t.call('GET', `/conversas/grupo:${g.body.id}/mensagens`, undefined, a.token)).body.length, 0, 'escondida até decidir');
  const list = await t.call('GET', `/grupos/${g.body.id}/denuncias`, undefined, a.token);
  assert.equal(list.body.abertas.length, 1);
  assert.equal((await t.call('GET', `/grupos/${g.body.id}/denuncias`, undefined, b.token)).status, 403);
  assert.equal((await t.call('POST', `/denuncias/${list.body.abertas[0].id}/decisao`, { accao: 'suspender' }, a.token)).status, 200);
  assert.equal((await t.call('POST', `/conversas/grupo:${g.body.id}/mensagens`, { texto: 'olá' }, b.token)).status, 403, 'suspenso sai do chat');
  const [x, y] = [a.id, b.id].sort();
  await t.call('POST', `/bloqueios/${b.id}`, { tipo: 'bloqueio' }, a.token);
  assert.equal((await t.call('POST', `/conversas/dm:${x}:${y}/mensagens`, { texto: 'olá' }, b.token)).status, 403);
  assert.equal((await t.call('GET', `/atletas/${a.id}/perfil`, undefined, b.token)).status, 404);
});

test('publicação com foto, aplauso e comentário; perfil com seguidores (PF9, PF10, N5, SG1)', async () => {
  const a = await athlete(t, 'Celma Bento');
  const b = await athlete(t, 'Nelson Kapinga');
  const up = await t.call('POST', '/media', { dados: 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQ==' }, a.token);
  assert.match(up.body.url, /^\/v1\/media\/[0-9a-f]{32}\.jpg$/);
  const f = await t.app.inject({ method: 'GET', url: up.body.url });
  assert.equal(f.statusCode, 200);
  const r = await run(t, a, line(TALATONA, 10, 295));
  const p = await t.call('POST', '/publicacoes', { tipo: 'foto', legenda: 'Marginal ao nascer.', media: [{ url: up.body.url, tipo: 'foto' }], actividadeId: r.body.id, visibilidade: 'todos' }, a.token);
  assert.equal(p.status, 201, JSON.stringify(p.body));
  assert.equal(p.body.actividade.distanciaM > 9000, true);
  assert.equal((await t.call('POST', `/publicacoes/${p.body.id}/aplausos`, {}, b.token)).body.total, 1);
  assert.equal((await t.call('POST', `/conversas/pub:${p.body.id}/mensagens`, { texto: 'Sábado vemos isso.' }, b.token)).status, 201);
  assert.equal((await t.call('GET', `/publicacoes/${p.body.id}`, undefined, b.token)).body.comentarios, 1);
  await t.call('POST', `/atletas/${a.id}/seguir`, {}, b.token);
  const prof = await t.call('GET', `/atletas/${a.id}/perfil`, undefined, b.token);
  assert.equal(prof.body.seguidores, 1);
  assert.equal(prof.body.kmAno, 10);
  const sg = await t.call('GET', `/atletas/${a.id}/seguidores?lista=pedidos`, undefined, a.token);
  assert.equal(sg.body.contagem.pedidos, 1);
  assert.equal(sg.body.aindaNao[0].nome, 'Nelson Kapinga');
});

test('conta: termos, emergência, idioma, apagar com saldo e reactivar ao entrar (TM1, EC1, LG1, AC1, AC2)', async () => {
  const a = await athlete(t, 'Celma Bento');
  assert.equal((await t.call('PUT', '/eu/termos', { versao: '2020-01-01', tenho16: true }, a.token)).status, 409);
  assert.equal((await t.call('PUT', '/eu/termos', { versao: (await t.call('GET', '/termos', undefined, a.token)).body.versao, tenho16: true }, a.token)).status, 200);
  assert.equal((await t.call('PUT', '/eu/emergencia', { nome: 'Mário Bento', telefone: '912345678', relacao: 'irmao', sangue: 'O+' }, a.token)).body.sangue, 'O+');
  assert.equal((await t.call('PATCH', '/eu/preferencias', { distancia: 'mi' }, a.token)).body.distancia, 'mi');
  const s = await t.call('GET', '/eu/definicoes', undefined, a.token);
  assert.equal(s.body.emergencia.nome, 'Mário Bento');
  await topUp(a.token, 1000);
  assert.equal((await t.call('POST', '/eu/apagar', { confirmacao: 'APAGAR' }, a.token)).body.code, 'SALDO_POR_LEVANTAR');
  const lev = await t.call('POST', '/carteira/levantar', { valor: 1000, destino: 'express' }, a.token);
  await t.call('POST', `/carteira/levantar/${lev.body.id}/confirmar`, { codigo: lev.body.codigoDev }, a.token);
  assert.equal((await t.call('POST', '/eu/apagar', { confirmacao: 'apagar' }, a.token)).status, 400);
  const del = await t.call('POST', '/eu/apagar', { confirmacao: 'APAGAR' }, a.token);
  assert.equal(del.body.estado, 'desactivada');
  t.clock.set(new Date(t.clock.now().getTime() + 120_000)); // um código por minuto
  const c = await t.call('POST', '/auth/codigo', { telefone: a.phone });
  const v = await t.call('POST', '/auth/verificar', { telefone: a.phone, codigo: c.body.codigoDev });
  t.clock.set(new Date('2026-11-05T07:30:00+01:00'));
  assert.equal(v.body.reactivada, true);
  assert.equal(v.body.userId, a.id);
});

test('corrida em grupo: entrada cativa e bolsa paga a quem chega primeiro (CG8, CG5)', async () => {
  const a = await athlete(t, 'Celma Bento');
  const b = await athlete(t, 'Ana Domingos');
  await topUp(a.token, 5000);
  await topUp(b.token, 5000);
  const r = await t.call('POST', '/salas', { tipo: 'corrida-grupo', titulo: 'Marginal das 6', dados: { distanciaM: 5000, valorKz: 2000 }, convidados: [b.id] }, a.token);
  await t.call('POST', '/pagamentos', { para: 'sala', alvo: r.body.id, metodo: 'carteira' }, a.token);
  assert.equal((await t.call('POST', '/pagamentos', { para: 'sala', alvo: r.body.id, metodo: 'carteira' }, b.token)).body.estado, 'confirmado');
  assert.equal((await t.call('GET', `/salas/${r.body.id}`, undefined, a.token)).body.membros.every((m: any) => m.estado === 'pago'), true);
  await t.call('PATCH', `/salas/${r.body.id}/membros/${b.id}`, { dados: { chegadaS: 1500, terminou: true } }, b.token);
  await t.call('PATCH', `/salas/${r.body.id}/membros/${a.id}`, { dados: { chegadaS: 1600, terminou: true } }, a.token);
  await t.call('PATCH', `/salas/${r.body.id}`, { estado: 'terminada' }, a.token);
  const w = await t.call('GET', '/carteira', undefined, b.token);
  assert.equal(w.body.cativo, 3600, 'bolsa de 4 000 menos 10%');
});

test('grupo: convidar amigos e explorar por distância (FU3C, EX1, EV6)', async () => {
  const a = await athlete(t, 'Celma Bento');
  const b = await athlete(t, 'Marta Sousa');
  const g = await t.call('POST', '/grupos', { nome: 'Serra da Leba Trail', entrada: 'aprovacao' }, a.token);
  await t.call('PATCH', `/grupos/${g.body.id}`, { modalidade: 'trail', lat: -15.07, lng: 13.24 }, a.token);
  assert.equal((await t.call('POST', `/grupos/${g.body.id}/convidar`, { atletas: [b.id] }, a.token)).body.convidados, 1);
  const near = await t.call('GET', '/grupos/explorar?lat=-8.92&lng=13.18&km=10&modalidade=trail', undefined, b.token);
  assert.equal(near.body.lista.length, 0);
  assert.equal(near.body.maisLonge.grupo, 'Serra da Leba Trail');
  assert.equal((await t.call('POST', `/grupos/${g.body.id}/pedir`, { aceitaRegulamento: true }, b.token)).body.estado, 'pendente');
});
