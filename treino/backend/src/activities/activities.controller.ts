import { Body, Controller, Delete, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { z } from 'zod';
import { Ctx, type AuthCtx } from '../auth/context.js';
import { parse, uuid } from '../common/zod.js';
import { ActivitiesService } from './activities.service.js';

/** Ponto de GPS: [lat, lng, segundos desde o início, fc?]. */
const Point = z.union([z.tuple([z.number().min(-90).max(90), z.number().min(-180).max(180), z.number().min(0)]), z.tuple([z.number().min(-90).max(90), z.number().min(-180).max(180), z.number().min(0), z.number().min(0).max(250)])]);
const Create = z.strictObject({
  id: uuid,
  desporto: z.literal('corrida'),
  inicio: z.string().datetime({ offset: true }),
  fim: z.string().datetime({ offset: true }),
  pontos: z.array(Point).max(60_000).optional(),
  tempoMovimentoS: z.number().int().min(0).max(24 * 3600).optional(),
  fcMedia: z.number().int().min(30).max(230).optional(),
  fonte: z.enum(['telefone', 'relogio', 'cinta']).optional(),
  sombraDe: uuid.optional(),
});

@Controller()
export class ActivitiesController {
  constructor(private readonly activities: ActivitiesService) {}

  @Post('actividades')
  create(@Ctx() ctx: AuthCtx, @Body() body: unknown) {
    return this.activities.create(ctx.userId, parse(Create, body));
  }

  /** Sincronização sem rede: várias actividades de uma vez, cada uma idempotente. */
  @Post('actividades/lote')
  @HttpCode(200)
  async batch(@Ctx() ctx: AuthCtx, @Body() body: unknown) {
    const b = parse(z.object({ actividades: z.array(Create).min(1).max(50) }), body);
    const out = [];
    for (const a of b.actividades) {
      try {
        const r = await this.activities.create(ctx.userId, a);
        out.push({ id: a.id, ok: true, estado: r.estado });
      } catch (e) {
        out.push({ id: a.id, ok: false, erro: (e as { code?: string }).code ?? 'ERRO' });
      }
    }
    return { resultados: out };
  }

  @Get('actividades')
  list(@Ctx() ctx: AuthCtx) {
    return this.activities.list(ctx.userId);
  }
  @Get('actividades/:id')
  get(@Ctx() ctx: AuthCtx, @Param('id') id: string) {
    return this.activities.get(ctx.userId, parse(uuid, id));
  }
  @Post('actividades/:id/revisao')
  @HttpCode(200)
  review(@Ctx() ctx: AuthCtx, @Param('id') id: string) {
    return this.activities.requestReview(ctx.userId, parse(uuid, id));
  }
  @Get('actividades/:id/sombra')
  shadow(@Ctx() ctx: AuthCtx, @Param('id') id: string, @Query('distancia') d?: string) {
    return this.activities.shadow(ctx.userId, parse(uuid, id), d ? parse(z.coerce.number().int().positive(), d) : undefined);
  }
  @Get('sombra/melhor')
  best(@Ctx() ctx: AuthCtx, @Query('metrica') m: string) {
    return this.activities.bestShadow(ctx.userId, parse(z.enum(['1k', '5k', '10k', '21k', '42k']), m));
  }
  @Post('actividades/:id/aplausos')
  @HttpCode(200)
  clap(@Ctx() ctx: AuthCtx, @Param('id') id: string) {
    return this.activities.clap(ctx.userId, parse(uuid, id), true);
  }
  @Delete('actividades/:id/aplausos')
  unclap(@Ctx() ctx: AuthCtx, @Param('id') id: string) {
    return this.activities.clap(ctx.userId, parse(uuid, id), false);
  }
  @Get('evolucao')
  evolution(@Ctx() ctx: AuthCtx, @Query('periodo') periodo?: string) {
    return this.activities.evolution(ctx.userId, periodo ? parse(z.enum(['semana', 'mes', 'ano']), periodo) : 'semana');
  }
  @Get('conquistas')
  achievements(@Ctx() ctx: AuthCtx) {
    return this.activities.achievements(ctx.userId);
  }
}
