import { Body, Controller, Delete, Get, Param, Post, Query, Res } from '@nestjs/common';
import type { FastifyReply } from 'fastify';
import { z } from 'zod';
import { Ctx, Public, type AuthCtx } from '../auth/context.js';
import { parse, uuid } from '../common/zod.js';
import { PostsService } from './posts.service.js';

/** PF2, PF9, PF10 · Publicações e ficheiros. */
@Controller()
export class PostsController {
  constructor(private readonly posts: PostsService) {}

  @Post('media')
  upload(@Ctx() ctx: AuthCtx, @Body() body: unknown) {
    return this.posts.upload(ctx.userId, parse(z.object({ dados: z.string().max(17_000_000) }), body).dados);
  }
  @Public()
  @Get('media/:file')
  async file(@Param('file') file: string, @Res() res: FastifyReply) {
    const f = await this.posts.file(file);
    return res.header('content-type', f.type).header('cache-control', 'public, max-age=31536000, immutable').send(f.body);
  }

  @Post('publicacoes')
  create(@Ctx() ctx: AuthCtx, @Body() body: unknown) {
    const b = parse(
      z.object({
        tipo: z.enum(['foto', 'video', 'corrida', 'texto']),
        legenda: z.string().trim().max(500).default(''),
        media: z.array(z.object({ url: z.string().max(80), tipo: z.enum(['foto', 'video']), duracaoS: z.number().min(0).max(600).optional() })).max(10).default([]),
        actividadeId: uuid.optional(),
        grupoId: uuid.optional(),
        sobreposicao: z.boolean().default(true),
        esconderPontas: z.boolean().default(true),
        visibilidade: z.enum(['todos', 'seguidores', 'amigos']).default('seguidores'),
      }),
      body,
    );
    return this.posts.create(ctx.userId, b);
  }
  @Get('publicacoes')
  list(@Ctx() ctx: AuthCtx, @Query() q: unknown) {
    const b = parse(z.object({ atleta: uuid.optional(), tipo: z.enum(['foto', 'video', 'corrida', 'texto']).optional() }), q);
    return this.posts.list(ctx.userId, b.atleta ?? ctx.userId, b.tipo);
  }
  @Get('grupos/:id/publicacoes')
  groupList(@Ctx() ctx: AuthCtx, @Param('id') id: string) {
    return this.posts.groupList(ctx.userId, parse(uuid, id));
  }
  @Get('publicacoes/:id')
  get(@Ctx() ctx: AuthCtx, @Param('id') id: string) {
    return this.posts.get(ctx.userId, parse(uuid, id));
  }
  @Delete('publicacoes/:id')
  remove(@Ctx() ctx: AuthCtx, @Param('id') id: string) {
    return this.posts.remove(ctx.userId, parse(uuid, id));
  }
  @Post('publicacoes/:id/aplausos')
  clap(@Ctx() ctx: AuthCtx, @Param('id') id: string) {
    return this.posts.clap(ctx.userId, parse(uuid, id), true);
  }
  @Delete('publicacoes/:id/aplausos')
  unclap(@Ctx() ctx: AuthCtx, @Param('id') id: string) {
    return this.posts.clap(ctx.userId, parse(uuid, id), false);
  }
}
