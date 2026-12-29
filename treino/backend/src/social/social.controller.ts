import { Body, Controller, Delete, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { z } from 'zod';
import { Ctx, type AuthCtx } from '../auth/context.js';
import { parse, uuid } from '../common/zod.js';
import { SocialService } from './social.service.js';

@Controller()
export class SocialController {
  constructor(private readonly social: SocialService) {}

  @Get('atletas')
  search(@Ctx() ctx: AuthCtx, @Query('q') q?: string) {
    return this.social.search(ctx.userId, q);
  }
  @Post('atletas/contactos')
  @HttpCode(200)
  contacts(@Ctx() ctx: AuthCtx, @Body() body: unknown) {
    return this.social.fromContacts(ctx.userId, parse(z.object({ telefones: z.array(z.string().max(40)).max(3000) }), body).telefones);
  }
  @Get('atletas/:id')
  athlete(@Ctx() ctx: AuthCtx, @Param('id') id: string) {
    return this.social.athlete(ctx.userId, parse(uuid, id));
  }
  @Post('atletas/:id/seguir')
  @HttpCode(200)
  follow(@Ctx() ctx: AuthCtx, @Param('id') id: string) {
    return this.social.follow(ctx.userId, parse(uuid, id), true);
  }
  @Delete('atletas/:id/seguir')
  unfollow(@Ctx() ctx: AuthCtx, @Param('id') id: string) {
    return this.social.follow(ctx.userId, parse(uuid, id), false);
  }
  @Get('convites/meu')
  invite(@Ctx() ctx: AuthCtx) {
    return this.social.myInvite(ctx.userId);
  }
  @Post('convites/:codigo/aceitar')
  @HttpCode(200)
  accept(@Ctx() ctx: AuthCtx, @Param('codigo') code: string) {
    return this.social.acceptInvite(ctx.userId, parse(z.string().regex(/^[A-Za-z0-9]{6}$/), code));
  }
  @Get('feed')
  feed(@Ctx() ctx: AuthCtx, @Query() q: unknown) {
    const b = parse(z.object({ ambito: z.enum(['publico', 'amigos', 'grupos']).default('amigos'), antes: z.string().datetime({ offset: true }).optional() }), q);
    return this.social.feed(ctx.userId, b.ambito, b.antes);
  }
  @Get('grupos')
  groups(@Ctx() ctx: AuthCtx) {
    return this.social.myGroups(ctx.userId);
  }
  @Post('grupos')
  createGroup(@Ctx() ctx: AuthCtx, @Body() body: unknown) {
    const b = parse(z.object({ nome: z.string().trim().min(3).max(60), tipos: z.array(z.enum(['corrida', 'trail'])).min(1).max(2).default(['corrida']), modalidade: z.enum(['corrida', 'trail']).optional(), entrada: z.enum(['publica', 'aprovacao', 'convite']), rankingInterno: z.boolean().optional(), membrosCriamDesafios: z.boolean().optional() }), body);
    return this.social.createGroup(ctx.userId, b);
  }
  @Get('grupos/:id')
  group(@Ctx() ctx: AuthCtx, @Param('id') id: string) {
    return this.social.group(ctx.userId, parse(uuid, id));
  }
  @Get('grupos/descobrir')
  discover(@Ctx() ctx: AuthCtx) {
    return this.social.discover(ctx.userId);
  }
  @Post('grupos/codigo/:codigo/entrar')
  @HttpCode(200)
  joinByCode(@Ctx() ctx: AuthCtx, @Param('codigo') code: string) {
    return this.social.joinByCode(ctx.userId, parse(z.string().regex(/^[A-Za-z0-9]{4,12}$/, 'Código inválido.'), code));
  }
  @Post('grupos/:id/entrar')
  @HttpCode(200)
  join(@Ctx() ctx: AuthCtx, @Param('id') id: string, @Body() body: unknown) {
    return this.social.joinGroup(ctx.userId, parse(uuid, id), parse(z.object({ codigo: z.string().optional() }).default({}), body ?? {}).codigo);
  }
  @Get('grupos/:id/pedidos')
  pending(@Ctx() ctx: AuthCtx, @Param('id') id: string) {
    return this.social.pending(ctx.userId, parse(uuid, id));
  }
  @Post('grupos/:id/pedidos/:atletaId/decisao')
  @HttpCode(200)
  decide(@Ctx() ctx: AuthCtx, @Param('id') id: string, @Param('atletaId') other: string, @Body() body: unknown) {
    return this.social.decide(ctx.userId, parse(uuid, id), parse(uuid, other), parse(z.object({ aprovar: z.boolean() }), body).aprovar);
  }
}
