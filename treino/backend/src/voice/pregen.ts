/**
 * Pré-gera as frases comuns (fixas e com números) em todas as línguas, para a primeira corrida
 * de cada pessoa já não esperar pelo gerador. Opcional: sem isto, cada frase gera-se a primeira vez
 * que alguém precisa dela e fica guardada.
 *
 *   node dist/src/voice/pregen.js            todas as línguas
 *   node dist/src/voice/pregen.js pt en      só estas
 */
import { sql } from 'drizzle-orm';
import { createApp } from '../app.js';
import { loadDotEnv, loadEnv } from '../config/env.js';
import { LANGS } from './providers.js';
import { VoiceService } from './voice.service.js';

loadDotEnv();
const env = loadEnv();
if (!env.ELEVENLABS_API_KEY) {
  console.error('Falta ELEVENLABS_API_KEY no .env.');
  process.exit(1);
}
const { app, database } = await createApp(env, { logger: false });
const voice = app.get(VoiceService);
// A pré-geração conta como um utilizador de sistema, sem a quota diária.
(env as { VOICE_DAILY_TOTAL: number }).VOICE_DAILY_TOTAL = 1_000_000;
const sys = '00000000-0000-7000-8000-000000000000';
await database.db.execute(sql`INSERT INTO users (id, phone, name) VALUES (${sys}::uuid, 'sistema-voz', '') ON CONFLICT DO NOTHING`);
const langs = process.argv.slice(2).length ? process.argv.slice(2) : env.VOICE_LANGUAGE === 'device' ? [...LANGS] : [env.VOICE_LANGUAGE];
const falas = VoiceService.commonFalas();
for (const l of langs) {
  let done = 0;
  let none = 0;
  for (let i = 0; i < falas.length; i += 100) {
    const r = await voice.speak(sys, l, falas.slice(i, i + 100));
    done += r.falas.filter((f) => f.audio).length;
    none += r.falas.filter((f) => !f.audio).length;
    process.stdout.write(`\r${l}: ${done + none}/${falas.length}`);
  }
  console.log(`\r${l}: ${done} prontos${none ? `, ${none} falharam` : ''}.`);
}
await app.close();
await database.close();
