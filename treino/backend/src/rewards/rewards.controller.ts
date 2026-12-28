import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { z } from 'zod';
import { Ctx, type AuthCtx } from '../auth/context.js';
import { parse, uuid } from '../common/zod.js';
import { RewardsService } from './rewards.service.js';

@Controller('recompensas')
export class RewardsController {
  constructor(private readonly rewards: RewardsService) {}

  @Get()
  summary(@Ctx() ctx: AuthCtx) {
    return this.rewards.summary(ctx.userId);
  }
  @Get('historico')
  history(@Ctx() ctx: AuthCtx) {
    return this.rewards.history(ctx.userId);
  }
  @Get('catalogo')
  catalog(@Query('ambito') a?: string) {
    parse(z.literal('parceiro').optional(), a);
    return this.rewards.catalog();
  }
  @Post('trocas')
  redeem(@Ctx() ctx: AuthCtx, @Body() body: unknown) {
    const b = parse(z.object({ itemId: uuid, chaveIdempotencia: z.string().min(8).max(80) }), body);
    return this.rewards.redeem(ctx.userId, b.itemId, b.chaveIdempotencia);
  }
}
