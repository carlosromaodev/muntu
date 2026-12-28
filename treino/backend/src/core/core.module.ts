import { Global, Module, type DynamicModule } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { AuthGuard } from '../auth/auth.guard.js';
import { Clock } from '../common/clock.js';
import { ENV, type Env } from '../config/env.js';
import { DATABASE, type Database } from '../db/database.js';
import { LiveHub } from '../live/live.hub.js';
import { NotifyService } from './notify.service.js';
import { OutboxService } from './outbox.service.js';
import { PointsService } from './points.service.js';
import { OmbalaSms, SMS } from './sms.js';
import { voiceProvidersFrom, VOICE_PROVIDERS, type VoiceProvider } from '../voice/providers.js';
import { CLIP_STORE, FileClipStore, type ClipStore } from '../voice/store.js';

export type CoreOptions = { env: Env; database: Database; clock?: Clock; sms?: OmbalaSms | null; voice?: VoiceProvider[]; clips?: ClipStore };

/** Configuração, base de dados, relógio e serviços transversais, disponíveis a todos os módulos. */
@Global()
@Module({})
export class CoreModule {
  static forRoot(opts: CoreOptions): DynamicModule {
    const providers = [
      { provide: ENV, useValue: opts.env },
      { provide: DATABASE, useValue: opts.database },
      { provide: Clock, useValue: opts.clock ?? new Clock() },
      { provide: SMS, useValue: opts.sms !== undefined ? opts.sms : OmbalaSms.from(opts.env) },
      { provide: VOICE_PROVIDERS, useValue: opts.voice ?? voiceProvidersFrom(opts.env) },
      { provide: CLIP_STORE, useValue: opts.clips ?? new FileClipStore(opts.env.VOICE_CACHE_DIR) },
      OutboxService,
      NotifyService,
      PointsService,
      LiveHub,
    ];
    return {
      module: CoreModule,
      providers: [...providers, { provide: APP_GUARD, useClass: AuthGuard }],
      exports: providers.map((p) => ('provide' in p ? p.provide : p)),
    };
  }
}
