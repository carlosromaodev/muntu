import { Body, Controller, Delete, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { z } from 'zod';
import { Ctx, type AuthCtx } from '../auth/context.js';
import { parse, uuid } from '../common/zod.js';
import { ModerationService, REASONS } from './moderation.service.js';

const kind = z.enum(['bloqueio', 'silencio']).default('bloqueio');

/** RP0–RP3 · Bloquear, silenciar e denunciar. */
@Controller()
export class ModerationController {
  constructor(private readonly m: ModerationService) {}

  @Get('eu/bloqueios')
  blocks(@Ctx() ctx: AuthCtx) {
    return this.m.blocks(ctx.userId);
  }
  @Post('bloqueios/:atleta')
  @HttpCode(200)
  block(@Ctx() ctx: AuthCtx, @Param('atleta') atleta: string, @Body() body: unknown) {
    return this.m.block(ctx.userId, parse(uuid, atleta), parse(z.object({ tipo: kind }), body ?? {}).tipo);
  }
  @Delete('bloqueios/:atleta')
  unblock(@Ctx() ctx: AuthCtx, @Param('atleta') atleta: string, @Query('tipo') tipo?: string) {
    return this.m.unblock(ctx.userId, parse(uuid, atleta), parse(kind, tipo));
  }
  @Post('denuncias')
  report(@Ctx() ctx: AuthCtx, @Body() body: unknown) {
    const b = parse(
      z.object({
        alvo: z.enum(['atleta', 'mensagem', 'publicacao']),
        id: uuid,
        motivo: z.enum(REASONS),
        texto: z.string().trim().max(1000).default(''),
        anexarMensagens: z.boolean().default(false),
        bloquear: z.boolean().default(false),
      }),
      body,
    );
    return this.m.report(ctx.userId, b);
  }
  @Get('grupos/:id/denuncias')
  groupReports(@Ctx() ctx: AuthCtx, @Param('id') id: string) {
    return this.m.groupReports(ctx.userId, parse(uuid, id));
  }
  @Post('denuncias/:id/decisao')
  @HttpCode(200)
  decide(@Ctx() ctx: AuthCtx, @Param('id') id: string, @Body() body: unknown) {
    return this.m.decide(ctx.userId, parse(uuid, id), parse(z.object({ accao: z.enum(['apagar', 'suspender', 'remover', 'arquivar']) }), body).accao);
  }
}
