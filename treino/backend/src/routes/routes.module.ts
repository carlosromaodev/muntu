import { Module } from '@nestjs/common';
import { RoutesController, ROUTER } from './routes.controller.js';
import { LoopRouter } from './suggest.js';

@Module({ controllers: [RoutesController], providers: [{ provide: ROUTER, useFactory: () => new LoopRouter() }] })
export class RoutesModule {}
