import assert from 'node:assert/strict';
import { test } from 'node:test';
import { analyseTrack, bestEfforts, haversine, shadowSeries, trimPrivate } from '../src/domain/geo.js';
import { chaseChance, chaseSuggestion, decideDelivery, levelOf, raceMoments, weekStreak } from '../src/domain/rules.js';
import { evaluateLoop } from '../src/domain/territory.js';
import { line, loop, TALATONA } from './helpers.js';

const morning = new Date('2026-11-05T07:30:00+01:00');

test('haversine: 1 grau de latitude ≈ 111 km', () => {
  assert.ok(Math.abs(haversine(0, 0, 1, 0) - 111_195) < 50);
});

test('percurso: distância, parciais e marcas por troço', () => {
  const a = analyseTrack(line(TALATONA, 5, [320, 310, 300, 290, 280]), 'corrida');
  assert.ok(Math.abs(a.distanceM - 5000) < 5);
  assert.deepEqual(a.splits.length, 5);
  assert.ok(Math.abs(a.splits[0]! - 320) <= 1 && Math.abs(a.splits[4]! - 280) <= 1, `parciais ${a.splits}`);
  assert.equal(a.flags.length, 0);
  assert.equal(a.validDistanceM, a.distanceM);
  const be = bestEfforts(a.cumulative);
  assert.ok(Math.abs(be['1k']! - 280) <= 1, 'o melhor km é o último');
  assert.ok(Math.abs(be['5k']! - 1500) <= 2);
});

test('percurso: troço a 40 km/h numa corrida fica marcado e não conta (RN-T05)', () => {
  const slow = line(TALATONA, 2, 300);
  const t0 = slow[slow.length - 1]![2];
  const lat0 = slow[slow.length - 1]![0];
  // 1 km de carro (90 s = 40 km/h) e depois mais 1 km a correr
  const car = Array.from({ length: 19 }, (_, i) => [lat0 + ((i + 1) * 1000) / 19 / 110_574, TALATONA[1], t0 + ((i + 1) * 90) / 19, 150] as [number, number, number, number]);
  const tail = line([car[car.length - 1]![0], TALATONA[1]], 1, 300).slice(1).map((p) => [p[0], p[1], p[2] + car[car.length - 1]![2], 150] as [number, number, number, number]);
  const a = analyseTrack([...slow, ...car, ...tail], 'corrida');
  assert.equal(a.flags.length, 1);
  assert.ok(a.flags[0]!.maxKmh >= 25);
  assert.ok(a.validDistanceM < a.distanceM - 900);
});

test('zona privada: pontos a menos de 500 m de casa desaparecem (RN-T12)', () => {
  const pts = line(TALATONA, 2, 300);
  const kept = trimPrivate(pts, { lat: TALATONA[0], lng: TALATONA[1], radiusM: 500 });
  assert.ok(kept.length < pts.length);
  assert.ok(kept.every((p) => haversine(p[0], p[1], TALATONA[0], TALATONA[1]) > 500));
});

test('sombra: série a cada 50 m', () => {
  const s = shadowSeries(analyseTrack(line(TALATONA, 1, 300), 'corrida').cumulative, 1000);
  assert.equal(s.length, 21);
  assert.ok(Math.abs(s[20]![1] - 300) < 1);
});

test('território: um círculo de 300 m de raio conquista ~0,28 km² (TE4)', () => {
  const r = evaluateLoop(loop(TALATONA, 300), morning);
  assert.equal(r.ok, true);
  if (r.ok) {
    assert.ok(r.areaM2 > 230_000 && r.areaM2 < 330_000, `área ${r.areaM2}`);
    assert.ok(r.perimeterM > 1800 && r.perimeterM < 1950);
  }
});

test('território: recusas pelas regras (RN-T20 a RN-T26)', () => {
  const open = line(TALATONA, 2, 300);
  assert.deepEqual(evaluateLoop(open, morning), { ok: false, reason: 'NAO_FECHOU' });
  assert.deepEqual(evaluateLoop(loop(TALATONA, 100), morning), { ok: false, reason: 'PERIMETRO_CURTO' });
  assert.deepEqual(evaluateLoop(loop(TALATONA, 700), morning), { ok: false, reason: 'AREA_GRANDE' });
  assert.deepEqual(evaluateLoop(loop(TALATONA, 300, 150), morning), { ok: false, reason: 'VELOCIDADE' });
  assert.deepEqual(evaluateLoop(loop(TALATONA, 300), new Date('2026-11-05T23:10:00+01:00')), { ok: false, reason: 'HORARIO' });
  assert.deepEqual(evaluateLoop(loop(TALATONA, 300), new Date('2026-11-05T04:59:00+01:00')), { ok: false, reason: 'HORARIO' });
  const withHome = evaluateLoop(loop(TALATONA, 300), morning, { privateZone: { lat: TALATONA[0], lng: TALATONA[1], radiusM: 500 } });
  assert.deepEqual(withHome, { ok: false, reason: 'SEM_AREA' }, 'casa no meio: nada conta');
});

test('Chase: a vantagem justa dá 50 % e mais vantagem baixa a hipótese de quem persegue (RN-T41)', () => {
  const chaser = 25 * 60 + 40; // Celma, mais rápida, persegue
  const runner = 31 * 60 + 20; // João foge
  const s = chaseSuggestion(chaser, runner, 5000);
  assert.equal(s.vantagemJustaS, runner - chaser);
  assert.ok(Math.abs(chaseChance(chaser, runner, s.vantagemJustaS) - 0.5) < 0.01);
  assert.ok(chaseChance(chaser, runner, 0) > 0.95);
  assert.ok(s.opcoes[0]!.hipotesePerseguidor > s.opcoes[2]!.hipotesePerseguidor);
});

test('Race Moments: ultrapassagem, recuperação, aproximação e recorde (RN-T34)', () => {
  const cum = (paces: number[]) => paces.reduce<number[]>((a, p) => [...a, (a[a.length - 1] ?? 0) + p], []);
  const ana = { userId: 'ana', name: 'Ana Domingos', checkpoints: cum(Array(10).fill(290)) };
  const joana = { userId: 'joana', name: 'Joana Kiala', checkpoints: cum([292, 292, 292, 300, 300, 300, 300, 300, 300, 300]) };
  const me = { userId: 'me', name: 'Celma Bento', checkpoints: cum([295, 295, 280, 280, 300, 310, 280, 280, 271, 270]) };
  const m = raceMoments([ana, joana, me], 'me', 3000);
  assert.ok(m.some((x) => x.tipo === 'ultrapassagem' && x.titulo.includes('Joana')));
  assert.ok(m.some((x) => x.tipo === 'recuperacao' && x.km === 9));
  assert.ok(m.some((x) => x.tipo === 'recorde'));
  const closing = { userId: 'me', name: 'Celma Bento', checkpoints: cum([295, 295, 295, 295, 295, 295, 295, 295, 280, 280]) };
  const m2 = raceMoments([ana, closing], 'me');
  assert.ok(m2.some((x) => x.tipo === 'aproximacao' && x.titulo === 'A 20 s de Ana'));
});

test('pontos e níveis: 2 480 pontos = nível 7, faltam 320 para o 8 (RW1)', () => {
  assert.deepEqual(levelOf(2480), { nivel: 7, proximoNivelEm: 2800, faltam: 320 });
  assert.equal(levelOf(0).nivel, 1);
});

test('sequência: semanas seguidas a cumprir o objectivo; a semana em curso não quebra', () => {
  // objectivo 2 dias; semanas de 19 Out, 26 Out cumpridas; semana de 2 Nov com 1 dia (em curso)
  const days = ['2026-10-20', '2026-10-22', '2026-10-27', '2026-10-29', '2026-11-03'];
  assert.equal(weekStreak(days, 2, '2026-11-05'), 2);
  assert.equal(weekStreak([...days, '2026-11-05'], 2, '2026-11-05'), 3);
  assert.equal(weekStreak(['2026-10-20', '2026-10-22', '2026-11-03', '2026-11-04'], 2, '2026-11-05'), 1, 'semana de 26 Out falhou');
});

test('avisos: no máximo 3 push por dia, o resto às 20:00; silêncio até às 06:00 (RN-T70 a RN-T72)', () => {
  const at = (s: string) => new Date(s);
  assert.equal(decideDelivery(at('2026-11-05T10:00:00+01:00'), {}, 2).delivery, 'push');
  const d = decideDelivery(at('2026-11-05T10:00:00+01:00'), {}, 3);
  assert.equal(d.delivery, 'resumo');
  assert.equal(d.at.toISOString(), '2026-11-05T19:00:00.000Z');
  assert.equal(decideDelivery(at('2026-11-05T10:00:00+01:00'), {}, 3, true).delivery, 'push', 'urgente passa o limite');
  const q = decideDelivery(at('2026-11-05T23:30:00+01:00'), {}, 0);
  assert.equal(q.at.toISOString(), '2026-11-06T05:00:00.000Z');
  assert.equal(decideDelivery(at('2026-11-05T23:30:00+01:00'), { silencio: false }, 0).at.toISOString(), '2026-11-05T22:30:00.000Z');
});
