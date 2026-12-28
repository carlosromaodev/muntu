import { Body, Controller, Get, HttpCode, Param, Patch, Post, Put, Query } from '@nestjs/common';
import { z } from 'zod';
import { Ctx, type AuthCtx } from '../auth/context.js';
import { parse, uuid } from '../common/zod.js';
import { MEMBER_STATUS, ROOM_KINDS, ROOM_STATUS, RoomsService } from './rooms.service.js';

const dados = z.record(z.string(), z.unknown()).refine((d) => JSON.stringify(d).length <= 20_000, 'Dados demasiado grandes.');
const conv = z.string().regex(/^(grupo|sala|act|pub):[0-9a-f-]{36}$|^dm:[0-9a-f-]{36}:[0-9a-f-]{36}$/i);

/** Salas (corrida em grupo, despique ao vivo, Foge!, Grupo vs Grupo, eventos, cobranças, propostas) e conversas. */
@Controller()
export class RoomsController {
  constructor(private readonly rooms: RoomsService) {}

  @Get('salas')
  list(@Ctx() ctx: AuthCtx, @Query() q: unknown) {
    const b = parse(z.object({ tipo: z.enum(ROOM_KINDS).optional(), grupoId: uuid.optional() }), q);
    return this.rooms.list(ctx.userId, b.tipo, b.grupoId);
  }
  @Post('salas')
  create(@Ctx() ctx: AuthCtx, @Body() body: unknown) {
    const b = parse(
      z.object({
        tipo: z.enum(ROOM_KINDS),
        titulo: z.string().trim().min(3).max(80),
        dados: dados.default({}),
        visibilidade: z.enum(['publica', 'grupo', 'convite']).default('convite'),
        grupoId: uuid.optional(),
        comeca: z.string().datetime({ offset: true }).optional(),
        convidados: z.array(uuid).max(200).default([]),
        estado: z.enum(['rascunho', 'aberta']).optional(),
      }),
      body,
    );
    return this.rooms.create(ctx.userId, b);
  }
  @Get('salas/:id')
  get(@Ctx() ctx: AuthCtx, @Param('id') id: string) {
    return this.rooms.get(ctx.userId, parse(uuid, id));
  }
  @Patch('salas/:id')
  update(@Ctx() ctx: AuthCtx, @Param('id') id: string, @Body() body: unknown) {
    const b = parse(z.object({ titulo: z.string().trim().min(3).max(80).optional(), dados: dados.optional(), estado: z.enum(ROOM_STATUS).optional(), comeca: z.string().datetime({ offset: true }).nullable().optional() }), body);
    return this.rooms.update(ctx.userId, parse(uuid, id), b);
  }
  @Post('salas/:id/entrar')
  @HttpCode(200)
  join(@Ctx() ctx: AuthCtx, @Param('id') id: string, @Body() body: unknown) {
    return this.rooms.join(ctx.userId, parse(uuid, id), parse(z.object({ equipa: z.string().trim().max(40).optional(), codigo: z.string().max(20).optional() }), body ?? {}));
  }
  @Post('salas/:id/sair')
  @HttpCode(200)
  leave(@Ctx() ctx: AuthCtx, @Param('id') id: string, @Body() body: unknown) {
    return this.rooms.leave(ctx.userId, parse(uuid, id), parse(z.object({ recusar: z.boolean().default(false) }), body ?? {}).recusar);
  }
  @Post('salas/:id/convidar')
  @HttpCode(200)
  invite(@Ctx() ctx: AuthCtx, @Param('id') id: string, @Body() body: unknown) {
    const b = parse(z.object({ atletas: z.array(uuid).min(1).max(200), equipa: uuid.optional() }), body);
    return this.rooms.invite(ctx.userId, parse(uuid, id), b.atletas, b.equipa);
  }
  @Post('salas/:id/convidar-grupos')
  @HttpCode(200)
  inviteGroups(@Ctx() ctx: AuthCtx, @Param('id') id: string, @Body() body: unknown) {
    return this.rooms.inviteGroups(ctx.userId, parse(uuid, id), parse(z.object({ grupos: z.array(uuid).min(1).max(32) }), body).grupos);
  }
  @Post('salas/:id/grupos/:grupo/resposta')
  @HttpCode(200)
  groupAnswer(@Ctx() ctx: AuthCtx, @Param('id') id: string, @Param('grupo') grupo: string, @Body() body: unknown) {
    return this.rooms.groupAnswer(ctx.userId, parse(uuid, id), parse(uuid, grupo), parse(z.object({ resposta: z.enum(['aceite', 'recusado', 'contraproposta']), proposta: z.record(z.string(), z.unknown()).optional() }), body));
  }
  @Patch('salas/:id/membros/:atleta')
  member(@Ctx() ctx: AuthCtx, @Param('id') id: string, @Param('atleta') atleta: string, @Body() body: unknown) {
    const b = parse(z.object({ papel: z.string().trim().min(2).max(30).optional(), estado: z.enum(MEMBER_STATUS).optional(), equipa: z.string().trim().max(40).nullable().optional(), dados: dados.optional() }), body);
    return this.rooms.member(ctx.userId, parse(uuid, id), parse(uuid, atleta), b);
  }

  @Get('conversas')
  conversations(@Ctx() ctx: AuthCtx) {
    return this.rooms.conversations(ctx.userId);
  }
  @Get('conversas/por-ler')
  unread(@Ctx() ctx: AuthCtx) {
    return this.rooms.unread(ctx.userId);
  }
  @Get('conversas/:chave/mensagens')
  messages(@Ctx() ctx: AuthCtx, @Param('chave') chave: string, @Query('antes') antes?: string) {
    return this.rooms.messages(ctx.userId, parse(conv, chave), antes ? parse(z.string().datetime({ offset: true }), antes) : undefined);
  }
  @Post('conversas/:chave/mensagens')
  send(@Ctx() ctx: AuthCtx, @Param('chave') chave: string, @Body() body: unknown) {
    const b = parse(z.object({ tipo: z.enum(['texto', 'alerta', 'cobranca', 'proposta', 'treino', 'sistema']).default('texto'), texto: z.string().max(2000).default(''), dados: dados.default({}) }), body);
    return this.rooms.send(ctx.userId, parse(conv, chave), b);
  }

  @Get('grupos/:id/membros')
  groupMembers(@Ctx() ctx: AuthCtx, @Param('id') id: string) {
    return this.rooms.groupMembers(ctx.userId, parse(uuid, id));
  }
  @Patch('grupos/:id/membros/:atleta')
  groupRole(@Ctx() ctx: AuthCtx, @Param('id') id: string, @Param('atleta') atleta: string, @Body() body: unknown) {
    return this.rooms.setGroupRole(ctx.userId, parse(uuid, id), parse(uuid, atleta), parse(z.object({ papel: z.enum(['admin', 'membro']) }), body).papel);
  }

  @Get('eu/pagamentos')
  payout(@Ctx() ctx: AuthCtx) {
    return this.rooms.payout(ctx.userId);
  }
  @Put('eu/pagamentos')
  setPayout(@Ctx() ctx: AuthCtx, @Body() body: unknown) {
    const b = parse(z.object({ iban: z.string().trim().transform((s) => s.replace(/\s/g, '').toUpperCase()).refine((s) => /^AO\d{23}$/.test(s), 'O IBAN angolano tem AO e 23 algarismos.'), titular: z.string().trim().min(3).max(80), banco: z.string().trim().min(2).max(40) }), body);
    return this.rooms.setPayout(ctx.userId, b);
  }
}
