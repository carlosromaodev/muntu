import { Body, Controller, Get, HttpCode, Param, Post, Query, Res } from '@nestjs/common';
import type { FastifyReply } from 'fastify';
import { z } from 'zod';
import { Ctx, type AuthCtx } from '../auth/context.js';
import { parse, uuid } from '../common/zod.js';
import { LiveHub } from '../live/live.hub.js';
import { ChallengesService } from './challenges.service.js';
import { RacesService } from './races.service.js';
import { RelaysService } from './relays.service.js';

const dt = z.string().datetime({ offset: true });
const category = z.string().regex(/^(geral|feminino|masculino|amigos|\d{2}\+)$/);

@Controller()
export class CompetitionsController {
  constructor(
    private readonly races: RacesService,
    private readonly relays: RelaysService,
    private readonly challenges: ChallengesService,
    private readonly live: LiveHub,
  ) {}

  /* ───────── Race ───────── */
  @Post('corridas')
  createRace(@Ctx() ctx: AuthCtx, @Body() body: unknown) {
    const b = parse(z.object({ nome: z.string().trim().min(3).max(60), distanciaM: z.number().int().min(1000).max(100000), abre: dt, fecha: dt, vagas: z.number().int().min(2).max(10000).optional(), categorias: z.array(category).max(6).optional(), grupoId: uuid.optional() }), body);
    return this.races.create(ctx.userId, b);
  }
  @Get('corridas')
  races_(@Ctx() ctx: AuthCtx) {
    return this.races.list(ctx.userId);
  }
  @Get('estafetas')
  relays_(@Ctx() ctx: AuthCtx) {
    return this.relays.list(ctx.userId);
  }
  @Get('chase')
  chases(@Ctx() ctx: AuthCtx) {
    return this.challenges.chaseList(ctx.userId);
  }
  @Get('corridas/:id')
  race(@Ctx() ctx: AuthCtx, @Param('id') id: string) {
    return this.races.get(ctx.userId, parse(uuid, id));
  }
  @Post('corridas/:id/inscricao')
  @HttpCode(200)
  enroll(@Ctx() ctx: AuthCtx, @Param('id') id: string) {
    return this.races.enroll(ctx.userId, parse(uuid, id));
  }
  @Post('corridas/:id/tentativa')
  @HttpCode(200)
  attempt(@Ctx() ctx: AuthCtx, @Param('id') id: string, @Body() body: unknown) {
    return this.races.attempt(ctx.userId, parse(uuid, id), parse(z.object({ actividadeId: uuid }), body).actividadeId);
  }
  @Get('corridas/:id/classificacao')
  leaderboard(@Ctx() ctx: AuthCtx, @Param('id') id: string, @Query('categoria') c?: string) {
    return this.races.leaderboard(ctx.userId, parse(uuid, id), c ? parse(category, c) : 'geral');
  }
  @Get('corridas/:id/resultado')
  result(@Ctx() ctx: AuthCtx, @Param('id') id: string) {
    return this.races.result(ctx.userId, parse(uuid, id));
  }
  @Post('corridas/:id/ao-vivo')
  @HttpCode(200)
  livePos(@Ctx() ctx: AuthCtx, @Param('id') id: string, @Body() body: unknown) {
    const b = parse(z.object({ distanciaM: z.number().min(0).max(100000), tempoS: z.number().min(0).max(86400) }), body);
    return this.races.livePosition(ctx.userId, parse(uuid, id), b.distanciaM, b.tempoS);
  }
  @Get('corridas/:id/ao-vivo')
  liveBoard(@Ctx() ctx: AuthCtx, @Param('id') id: string) {
    return this.races.liveBoard(ctx.userId, parse(uuid, id));
  }
  /** Fluxo ao vivo (Server-Sent Events): posições e incentivos, sem pedir de novo. */
  @Get('corridas/:id/ao-vivo/fluxo')
  async stream(@Ctx() ctx: AuthCtx, @Param('id') id: string, @Res() reply: FastifyReply) {
    const raceId = parse(uuid, id);
    const first = await this.races.liveBoard(ctx.userId, raceId);
    reply.hijack();
    const res = reply.raw;
    res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache', connection: 'keep-alive', 'access-control-allow-origin': '*' });
    const send = (event: string, data: unknown) => res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    send('posicoes', first);
    const off = this.live.subscribe(raceId, async (e) => {
      if (e.type === 'posicoes') send('posicoes', await this.races.liveBoard(ctx.userId, raceId));
      else if (e.to === ctx.userId) send('incentivo', { de: e.from, texto: e.text });
    });
    const ping = setInterval(() => res.write(': ping\n\n'), 20_000);
    res.on('close', () => {
      off();
      clearInterval(ping);
    });
  }
  @Post('corridas/:id/incentivos')
  @HttpCode(200)
  cheer(@Ctx() ctx: AuthCtx, @Param('id') id: string, @Body() body: unknown) {
    const b = parse(z.object({ para: uuid, texto: z.string().trim().min(1).max(80) }), body);
    return this.races.cheer(ctx.userId, parse(uuid, id), b.para, b.texto);
  }

  /* ───────── Estafeta ───────── */
  @Post('estafetas')
  createRelay(@Ctx() ctx: AuthCtx, @Body() body: unknown) {
    const b = parse(z.object({ nome: z.string().trim().min(3).max(60), metaKm: z.number().positive().max(10000), inicio: dt.optional(), prazo: dt, membros: z.array(uuid).min(1).max(11) }), body);
    return this.relays.create(ctx.userId, b);
  }
  @Get('estafetas/:id')
  relay(@Ctx() ctx: AuthCtx, @Param('id') id: string) {
    return this.relays.get(ctx.userId, parse(uuid, id));
  }
  @Post('estafetas/:id/incentivar')
  @HttpCode(200)
  encourage(@Ctx() ctx: AuthCtx, @Param('id') id: string, @Body() body: unknown) {
    return this.relays.encourage(ctx.userId, parse(uuid, id), parse(z.object({ para: uuid }), body).para);
  }

  /* ───────── Chase ───────── */
  @Get('chase/sugestao')
  chaseSuggest(@Ctx() ctx: AuthCtx, @Query() q: unknown) {
    const b = parse(z.object({ adversarioId: uuid, distanciaM: z.coerce.number().int().min(1000).max(42195) }), q);
    return this.challenges.chaseSuggest(ctx.userId, b.adversarioId, b.distanciaM);
  }
  @Post('chase')
  chaseCreate(@Ctx() ctx: AuthCtx, @Body() body: unknown) {
    const b = parse(z.object({ adversarioId: uuid, distanciaM: z.number().int().min(1000).max(42195), vantagem: z.object({ tipo: z.enum(['tempo', 'distancia']), valor: z.number().int().min(0).max(3600) }) }), body);
    return this.challenges.chaseCreate(ctx.userId, b);
  }
  @Post('chase/:id/resposta')
  @HttpCode(200)
  chaseRespond(@Ctx() ctx: AuthCtx, @Param('id') id: string, @Body() body: unknown) {
    return this.challenges.chaseRespond(ctx.userId, parse(uuid, id), parse(z.object({ aceitar: z.boolean() }), body).aceitar);
  }

  /* ───────── Rankings ───────── */
  @Get('rankings')
  rankings(@Ctx() ctx: AuthCtx, @Query() q: unknown) {
    const b = parse(z.object({ tipo: z.enum(['tempo', 'consistencia', 'evolucao', 'equipa']).default('tempo'), grupoId: uuid.optional(), mes: z.string().regex(/^\d{4}-\d{2}$/).optional(), metrica: z.enum(['1k', '5k', '10k', '21k', '42k']).optional() }), q);
    return this.challenges.rankings(ctx.userId, b);
  }
}
