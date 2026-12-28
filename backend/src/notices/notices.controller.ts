import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { z } from 'zod';
import { Ctx, IncludeDT, Roles, type AuthCtx } from '../auth/context.js';
import { parse, uuid } from '../common/zod.js';
import { NoticesService } from './notices.service.js';

const Profile = z.enum(['rececao', 'financas', 'pt', 'dt', 'membro', 'dono']);
const Contexts = {
  equipa: [], rececao: ['entradas'], financas: ['cobrancas'], pt: ['agenda'],
  dt: ['casos'], membro: ['plano', 'actividades'], dono: ['aprovacoes'],
} as const;
const Create = z.strictObject({
  destino: z.enum([...Profile.options, 'equipa']),
  prioridade: z.enum(['normal', 'urgente']),
  texto: z.string().trim().min(1).max(1000),
  contexto: z.string().nullish(),
}).refine((b) => b.contexto == null || (Contexts[b.destino] as readonly string[]).includes(b.contexto), {
  path: ['contexto'], message: 'O destino não permite este contexto.',
});

@IncludeDT()
@Controller('avisos')
export class NoticesController {
  constructor(private readonly notices: NoticesService) {}

  @Roles('dono')
  @Post()
  send(@Ctx() ctx: AuthCtx, @Body() body: unknown) {
    return this.notices.send(ctx, parse(Create, body));
  }

  @Roles('dono')
  @Get('enviados')
  sent(@Ctx() ctx: AuthCtx) {
    return this.notices.sent(ctx);
  }

  @Get()
  list(@Ctx() ctx: AuthCtx, @Query('perfil') profile: unknown) {
    return this.notices.list(ctx, parse(Profile, profile));
  }

  @Get(':id')
  detail(@Ctx() ctx: AuthCtx, @Query('perfil') profile: unknown, @Param('id') id: string) {
    return this.notices.detail(ctx, parse(Profile, profile), parse(uuid, id));
  }

  @Patch('lidos')
  markAll(@Ctx() ctx: AuthCtx, @Query('perfil') profile: unknown) {
    return this.notices.markAll(ctx, parse(Profile, profile));
  }

  @Patch(':id/lido')
  mark(@Ctx() ctx: AuthCtx, @Query('perfil') profile: unknown, @Param('id') id: string) {
    return this.notices.detail(ctx, parse(Profile, profile), parse(uuid, id), true);
  }
}
