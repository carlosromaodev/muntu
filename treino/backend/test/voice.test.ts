import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { createApp } from '../src/app.js';
import { Clock } from '../src/common/clock.js';
import { loadEnv } from '../src/config/env.js';
import { CATALOG } from '../src/voice/catalog.js';
import { ElevenLabsProvider, LANGS, type SpeechRequest, type VoiceProvider } from '../src/voice/providers.js';
import { MemoryClipStore } from '../src/voice/store.js';
import { VoiceService } from '../src/voice/voice.service.js';
import { athlete, type T } from './helpers.js';

class FakeVoice implements VoiceProvider {
  readonly id = 'fake';
  calls: SpeechRequest[] = [];
  fail = false;
  describe() {
    return { voice: 'v1', model: 'm1' };
  }
  async synthesize(r: SpeechRequest) {
    if (this.fail) throw new Error('sem créditos');
    this.calls.push(r);
    return { audio: Buffer.from(`mp3:${r.text}`), mime: 'audio/mpeg' };
  }
}

let t: T;
const fake = new FakeVoice();
const clips = new MemoryClipStore();
before(async () => {
  const env = loadEnv({ NODE_ENV: 'test', DATABASE_URL: 'memory://', ACCESS_TOKEN_MINUTES: String(60 * 24 * 365), VOICE_DAILY_PERSONAL: '3' });
  const clock = new Clock(new Date('2026-11-05T07:30:00+01:00'));
  const { app, database } = await createApp(env, { clock, logger: false, voice: [fake], clips });
  const call = async (method: any, url: string, body?: unknown, token?: string) => {
    const r = await app.inject({ method, url: `/v1${url}`, payload: body as any, headers: token ? { authorization: `Bearer ${token}` } : {} });
    return { status: r.statusCode, body: r.headers['content-type']?.toString().includes('json') && r.body ? JSON.parse(r.body) : r.rawPayload };
  };
  t = { app, database, clock, env, call, close: async () => (await app.close(), await database.close()) } as unknown as T;
});
after(() => t.close());

test('voz: frase com nome e número, e a cache não volta a gerar', async () => {
  const ana = await athlete(t, 'Ana Domingos', { sexo: 'f' });
  const r = await t.call('POST', '/voz/falas', { lingua: 'pt-AO', falas: [{ chave: 'fim' }, { chave: 'km', vars: { n: 3 } }, { chave: 'ritmo', vars: { min: 5, s: 12 } }] }, ana.token);
  assert.equal(r.status, 200);
  assert.equal(r.body.lingua, 'pt');
  assert.deepEqual(r.body.falas.map((f: any) => f.texto), ['Terminaste, Ana!', 'Quilómetro 3.', 'Ritmo de 5 e 10 por quilómetro.']);
  assert.ok(r.body.falas.every((f: any) => f.audio?.startsWith('/voz/audio/')));
  assert.equal(fake.calls.length, 3);
  assert.equal(fake.calls[0]!.style, 'animado');

  // Outra pessoa: o km 3 e o ritmo já existem; só o nome dela é novo.
  const rui = await athlete(t, 'Rui');
  const r2 = await t.call('POST', '/voz/falas', { lingua: 'pt', falas: [{ chave: 'fim' }, { chave: 'km', vars: { n: 3 } }, { chave: 'ritmo', vars: { min: 5, s: 11 } }] }, rui.token);
  assert.equal(r2.body.falas[0].texto, 'Terminaste, Rui!');
  assert.equal(r2.body.falas[1].id, r.body.falas[1].id);
  assert.equal(r2.body.falas[2].id, r.body.falas[2].id, 'ritmo arredondado a 5 s partilha o áudio');
  assert.equal(fake.calls.length, 4);

  const a = await t.call('GET', r.body.falas[0].audio);
  assert.equal(a.status, 200);
  assert.equal(String(a.body), 'mp3:Terminaste, Ana!');
});

test('voz: língua do dispositivo, género, nome falado e quota pessoal', async () => {
  const z = await athlete(t, 'Nzinga Ndala', { sexo: 'f' });
  // A voz fala sempre português, seja qual for a língua do telemóvel (VOICE_LANGUAGE=pt).
  const en = await t.call('POST', '/voz/falas', { lingua: 'en-GB', falas: [{ chave: 'sombra-frente', vars: { seg: 8 } }] }, z.token);
  assert.equal(en.body.lingua, 'pt');
  assert.equal(en.body.falas[0].texto, 'Estás 8 segundos à frente da tua sombra.');
  const de = await t.call('POST', '/voz/falas', { lingua: 'de', falas: [{ chave: 'pausa' }] }, z.token);
  assert.equal(de.body.lingua, 'pt');

  assert.equal((await t.call('PUT', '/voz/nome', { nomeFalado: 'Nzínga' }, z.token)).body.nomeFalado, 'Nzínga');
  const bv = await t.call('POST', '/voz/falas', { lingua: 'pt', falas: [{ chave: 'boas-vindas' }] }, z.token);
  assert.equal(bv.body.falas[0].texto, 'Olá, Nzínga. Bem-vinda ao MUNTU RUN. Vamos correr juntos.');

  // Quota de 3 pessoais por dia: a 4.ª fica sem áudio (a app usa a voz do telemóvel).
  const q = await t.call('POST', '/voz/falas', { lingua: 'pt', falas: [{ chave: 'inicio' }, { chave: 'recorde' }, { chave: 'treino-feito' }] }, z.token);
  assert.deepEqual(q.body.falas.map((f: any) => !!f.audio), [true, true, false]);
  assert.equal(q.body.falas[2].texto, 'Corrida concluída, Nzínga! Orgulho.');
});

test('voz: sem provedor devolve só o texto; valores fora do intervalo são recusados', async () => {
  const p = await athlete(t, 'Paulo');
  fake.fail = true;
  const r = await t.call('POST', '/voz/falas', { lingua: 'fr', falas: [{ chave: 'km', vars: { n: 77 } }] }, p.token);
  fake.fail = false;
  assert.equal(r.body.falas[0].audio, null);
  assert.equal(r.body.falas[0].texto, 'Quilómetro 77.');
  assert.equal((await t.call('POST', '/voz/falas', { falas: [{ chave: 'km', vars: { n: -1 } }] }, p.token)).status, 400);
  assert.equal((await t.call('POST', '/voz/falas', { falas: [{ chave: 'nao-existe' }] }, p.token)).status, 400);
  assert.equal((await t.call('GET', '/voz/audio/../../etc')).status, 404);
});

test('voz: catálogo completo em todas as línguas e pré-geração sem frases pessoais', () => {
  for (const [k, e] of Object.entries(CATALOG)) for (const l of LANGS) assert.ok(e.t[l]?.length, `${k} sem ${l}`);
  const all = VoiceService.commonFalas();
  assert.ok(all.length > 300);
  assert.ok(all.every((f) => !CATALOG[f.chave]!.pessoal));
});

test('ElevenLabs: pedido certo, expressão do v3 e nova tentativa sem language_code', async () => {
  const seen: any[] = [];
  const fetchFn = (async (url: string, init: any) => {
    seen.push({ url, headers: init.headers, body: JSON.parse(init.body) });
    if (seen.length === 1) return new Response('bad', { status: 400 });
    return new Response(new Uint8Array([1, 2, 3]), { status: 200 });
  }) as unknown as typeof fetch;
  const p = new ElevenLabsProvider('chave', 'eleven_v3', { pt: 'vpt', en: 'ven', fr: 'vfr', es: 'ves' }, 'https://api.elevenlabs.io', fetchFn);
  const s = await p.synthesize({ text: 'Novo recorde!', lang: 'pt', style: 'animado' });
  assert.equal(s.audio.length, 3);
  assert.match(seen[0].url, /\/v1\/text-to-speech\/vpt\?output_format=mp3_44100_128$/);
  assert.equal(seen[0].headers['xi-api-key'], 'chave');
  assert.equal(seen[0].body.text, '[excited] Novo recorde!');
  assert.equal(seen[0].body.language_code, 'pt');
  assert.equal(seen[1].body.language_code, undefined);
});

test('ElevenLabs: escolhe sozinho uma voz de Angola na Voice Library e guarda a escolha', async () => {
  const urls: string[] = [];
  const fetchFn = (async (url: string) => {
    urls.push(url);
    if (url.includes('/v1/shared-voices')) {
      const q = new URL(url).searchParams;
      const voices = q.get('locale') === 'pt-AO' ? [{ voice_id: 'br1', public_owner_id: 'o0', name: 'Carioca', accent: 'brazilian', cloned_by_count: 999 }, { voice_id: 'ao1', public_owner_id: 'o1', name: 'Kiala', accent: 'angolan', cloned_by_count: 10 }] : [];
      return Response.json({ voices });
    }
    if (url.includes('/v1/voices/add/o1/ao1')) return Response.json({ voice_id: 'minha-ao1' });
    return new Response('x', { status: 404 });
  }) as unknown as typeof fetch;
  const file = join(mkdtempSync(join(tmpdir(), 'voz-')), 'voz-pt.json');
  const p = new ElevenLabsProvider('k', 'eleven_v3', { pt: 'def', en: 'def', fr: 'def', es: 'def' }, 'https://api.elevenlabs.io', fetchFn, file);
  assert.match(String(await p.init()), /Kiala/);
  assert.equal(p.describe('pt').voice, 'minha-ao1');
  assert.equal(JSON.parse(readFileSync(file, 'utf8')).voiceId, 'minha-ao1');
  // Na segunda vez lê a escolha guardada, sem procurar.
  const n = urls.length;
  const p2 = new ElevenLabsProvider('k', 'eleven_v3', { pt: 'def', en: 'def', fr: 'def', es: 'def' }, 'https://api.elevenlabs.io', fetchFn, file);
  await p2.init();
  assert.equal(p2.describe('pt').voice, 'minha-ao1');
  assert.equal(urls.length, n);
});
