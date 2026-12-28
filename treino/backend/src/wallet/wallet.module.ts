import { Global, Module } from '@nestjs/common';
import { ENV, type Env } from '../config/env.js';
import { paymentsFrom, PAYMENTS } from './provider.js';
import { WalletController } from './wallet.controller.js';
import { WalletService } from './wallet.service.js';

/** Global: as salas e os grupos registam o que acontece quando um pagamento é confirmado. */
@Global()
@Module({
  controllers: [WalletController],
  providers: [{ provide: PAYMENTS, useFactory: (env: Env) => paymentsFrom(env), inject: [ENV] }, WalletService],
  exports: [WalletService],
})
export class WalletModule {}
