import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import type { OmbalaSms } from './core/sms.js';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { AppModule } from './app.module.js';
import { Clock } from './common/clock.js';
import { ErrorFilter } from './common/error.filter.js';
import type { Env } from './config/env.js';
import { Database } from './db/database.js';
import type { VoiceProvider } from './voice/providers.js';
import type { ClipStore } from './voice/store.js';

/** Cria a aplicação (usado pelo arranque e pelos testes). */
export async function createApp(env: Env, opts: { database?: Database; clock?: Clock; sms?: OmbalaSms | null; voice?: VoiceProvider[]; clips?: ClipStore; logger?: boolean } = {}) {
  const database = opts.database ?? (await Database.connect(env.DATABASE_URL));
  await database.migrate();
  // Percursos longos (uma maratona com um ponto por segundo) e vídeos curtos das publicações (até 12 MB).
  const app = await NestFactory.create<NestFastifyApplication>(AppModule.forRoot({ env, database, clock: opts.clock, sms: opts.sms, voice: opts.voice, clips: opts.clips }), new FastifyAdapter({ trustProxy: true, bodyLimit: 17 * 1_048_576 }), {
    logger: opts.logger === false ? false : ['log', 'warn', 'error'],
    rawBody: true,
  });
  app.setGlobalPrefix('v1');
  app.useGlobalFilters(new ErrorFilter());
  app.enableCors({ origin: true, credentials: false, methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'] });
  app.enableShutdownHooks();
  await app.init();
  await app.getHttpAdapter().getInstance().ready();
  return { app, database };
}
