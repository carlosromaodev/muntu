import { Body, Controller, Delete, Get, Param, Post } from '@nestjs/common';
import { z } from 'zod';
import { Ctx, type AuthCtx } from '../auth/context.js';
import { parse, uuid } from '../common/zod.js';
import { TrainingService } from './training.service.js';

const Timer = z.strictObject({
  nome: z.string().trim().min(2).max(40),
  tipo: z.literal('livre'),
  trabalhoS: z.number().int().min(5).max(3600),
  descansoS: z.number().int().min(0).max(3600),
  rondas: z.number().int().min(1).max(100),
});

@Controller()
export class TrainingController {
  constructor(private readonly training: TrainingService) {}

  @Get('temporizadores')
  timers(@Ctx() ctx: AuthCtx) {
    return this.training.timers(ctx.userId);
  }
  @Post('temporizadores')
  createTimer(@Ctx() ctx: AuthCtx, @Body() body: unknown) {
    return this.training.createTimer(ctx.userId, parse(Timer, body));
  }
  @Delete('temporizadores/:id')
  deleteTimer(@Ctx() ctx: AuthCtx, @Param('id') id: string) {
    return this.training.deleteTimer(ctx.userId, parse(uuid, id));
  }
}
