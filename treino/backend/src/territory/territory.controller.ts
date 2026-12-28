import { Body, Controller, Get, Put, Query } from '@nestjs/common';
import { z } from 'zod';
import { Ctx, type AuthCtx } from '../auth/context.js';
import { parse } from '../common/zod.js';
import { REFUSAL_TEXT, TERRITORY } from '../domain/territory.js';
import { TerritoryService } from './territory.service.js';

const Where = z.object({
  zona: z.string().regex(/^[0-9a-f]{15}$/).optional(),
  lat: z.coerce.number().min(-90).max(90).optional(),
  lng: z.coerce.number().min(-180).max(180).optional(),
  temporada: z.string().regex(/^\d{4}-\d{2}$/).optional(),
});

@Controller('territorio')
export class TerritoryController {
  constructor(private readonly territory: TerritoryService) {}

  @Get()
  map(@Ctx() ctx: AuthCtx, @Query() q: unknown) {
    return this.territory.map(ctx.userId, parse(Where, q));
  }
  @Get('classificacao')
  leaderboard(@Ctx() ctx: AuthCtx, @Query() q: unknown) {
    return this.territory.leaderboard(ctx.userId, parse(Where.extend({ tipo: z.literal('atletas').default('atletas') }), q));
  }
  @Get('meu')
  mine(@Ctx() ctx: AuthCtx) {
    return this.territory.mine(ctx.userId);
  }
  @Get('historico')
  history(@Ctx() ctx: AuthCtx) {
    return this.territory.history(ctx.userId);
  }
  @Put('nome')
  rename(@Ctx() ctx: AuthCtx, @Body() b: unknown) {
    return this.territory.rename(ctx.userId, parse(z.object({ nome: z.string().trim().min(2).max(40) }), b).nome);
  }
  @Get('cores')
  colors(@Ctx() ctx: AuthCtx, @Query() q: unknown) {
    return this.territory.colors(ctx.userId, parse(Where, q).zona ?? null);
  }
  /** TE2/TE9 · As regras vêm do servidor, para a app mostrar sempre as que valem. */
  @Get('regras')
  rules() {
    return {
      fecharAMenosDeM: TERRITORY.closeWithinM,
      perimetroMinimoM: TERRITORY.minPerimeterM,
      areaMaximaKm2: TERRITORY.maxAreaM2 / 1e6,
      velocidadeMaximaKmh: TERRITORY.maxKmh,
      semMudancas: '22:00–05:00',
      zonaPrivadaM: 500,
      motivos: REFUSAL_TEXT,
    };
  }
}
