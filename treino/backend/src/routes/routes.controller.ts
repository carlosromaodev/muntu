import { Body, Controller, Delete, Get, Inject, Param, Post, Query } from '@nestjs/common';
import { z } from 'zod';
import { Ctx, type AuthCtx } from '../auth/context.js';
import { parse } from '../common/zod.js';
import { LoopRouter } from './suggest.js';
import { DATABASE, type Database } from '../db/database.js';
import { nearbyRoutes } from './nearby.js';
import { deleteRoute, myRoutes, savedRoutes, saveRoute, segment } from './mine.js';
import { Clock, luandaDate } from '../common/clock.js';
import { uuid } from '../common/zod.js';

export const ROUTER = Symbol('ROUTER');

@Controller()
export class RoutesController {
  constructor(
    @Inject(ROUTER) private readonly router: LoopRouter,
    @Inject(DATABASE) private readonly database: Database,
    private readonly clock: Clock,
  ) {}

  /** MO4 · Os meus percursos (agrupados) e o mês em números. */
  @Get('percursos/meus')
  mine(@Ctx() ctx: AuthCtx) {
    return myRoutes(this.database.db, ctx.userId, `${luandaDate(this.clock.now()).slice(0, 7)}-01`);
  }
  /** MO5 · Segmento: classificação de quem correu esta volta. */
  @Get('segmentos/:actividade')
  segment(@Ctx() ctx: AuthCtx, @Param('actividade') id: string) {
    return segment(this.database.db, ctx.userId, parse(uuid, id));
  }
  /** MO4 · Guardados: os percursos desenhados com o lápis. */
  @Get('percursos/guardados')
  saved(@Ctx() ctx: AuthCtx) {
    return savedRoutes(this.database.db, ctx.userId);
  }
  @Post('percursos/guardados')
  save(@Ctx() ctx: AuthCtx, @Body() body: unknown) {
    const b = parse(z.object({ nome: z.string().trim().min(1).max(60), distanciaM: z.number().int().min(100).max(100_000), pontos: z.array(z.tuple([z.number().min(-90).max(90), z.number().min(-180).max(180)])).min(2).max(5000) }), body);
    return saveRoute(this.database.db, ctx.userId, b);
  }
  @Delete('percursos/guardados/:id')
  remove(@Ctx() ctx: AuthCtx, @Param('id') id: string) {
    return deleteRoute(this.database.db, ctx.userId, parse(uuid, id));
  }

  /** CR0 · Percursos que começam à tua volta (500 m a 5 km). */
  @Get('percursos/perto')
  nearby(@Ctx() ctx: AuthCtx, @Query() q: unknown) {
    const p = parse(z.object({ lat: z.coerce.number().min(-90).max(90), lng: z.coerce.number().min(-180).max(180), raio: z.coerce.number().int().min(200).max(10_000).default(1000) }), q);
    return nearbyRoutes(this.database.db, ctx.userId, p.lat, p.lng, p.raio);
  }

  /** Voltas sugeridas pelas ruas a partir de um ponto (corrida sozinho ou em grupo). */
  @Get('percursos/sugestoes')
  suggest(@Ctx() _ctx: AuthCtx, @Query() q: unknown) {
    const p = parse(z.object({ lat: z.coerce.number().min(-90).max(90), lng: z.coerce.number().min(-180).max(180), km: z.coerce.number().min(1).max(42).default(5), n: z.coerce.number().int().min(1).max(3).default(3) }), q);
    return this.router.suggest([p.lat, p.lng], p.km * 1000, p.n).then((sugestoes) => ({ sugestoes }));
  }
}
