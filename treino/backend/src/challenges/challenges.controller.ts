import { Body, Controller, Get, Header, HttpCode, Param, Post, Query } from '@nestjs/common';
import { z } from 'zod';
import { Ctx, Public, type AuthCtx } from '../auth/context.js';
import { lat, lng, parse, uuid } from '../common/zod.js';
import { ChallengesService } from './challenges.service.js';

const dados = z.record(z.string(), z.unknown()).refine((d) => JSON.stringify(d).length <= 40_000, 'Dados demasiado grandes.');
const code = z.string().regex(/^[A-Za-z0-9]{4,8}$/, 'Código inválido.');
const date = z.string().datetime({ offset: true });

/** Motor comum dos desafios e painel do organizador (CP, LS1, DS5O, OR0–OR10, CT4). */
@Controller()
export class ChallengesController {
  constructor(private readonly c: ChallengesService) {}

  @Post('desafios')
  create(@Ctx() ctx: AuthCtx, @Body() body: unknown) {
    const b = parse(
      z.object({
        jogo: z.enum(['corrida', 'percurso', 'sombra', 'foge', 'revezamento']),
        titulo: z.string().trim().min(3).max(80),
        dados: dados.default({}),
        visibilidade: z.enum(['publica', 'convite', 'grupo']).default('convite'),
        grupoId: uuid.optional(),
        comeca: date.optional(),
        convidados: z.array(uuid).max(200).default([]),
      }),
      body,
    );
    return this.c.create(ctx.userId, b);
  }
  @Get('desafios/abertos')
  open(@Ctx() ctx: AuthCtx, @Query() q: unknown) {
    const b = parse(
      z.object({
        lat: z.coerce.number().pipe(lat).optional(),
        lng: z.coerce.number().pipe(lng).optional(),
        km: z.coerce.number().min(1).max(500).default(10),
        jogo: z.enum(['corrida', 'despique', 'percurso', 'sombra', 'foge', 'revezamento', 'gvg']).optional(),
        formato: z.string().max(20).optional(),
      }),
      q,
    );
    return this.c.open(ctx.userId, b);
  }
  @Get('competir')
  hub(@Ctx() ctx: AuthCtx) {
    return this.c.hub(ctx.userId);
  }
  @Get('organizar')
  organizing(@Ctx() ctx: AuthCtx) {
    return this.c.organizing(ctx.userId);
  }

  @Post('salas/:id/enviar')
  @HttpCode(200)
  send(@Ctx() ctx: AuthCtx, @Param('id') id: string) {
    return this.c.send(ctx.userId, parse(uuid, id));
  }
  @Post('salas/:id/link')
  @HttpCode(200)
  link(@Ctx() ctx: AuthCtx, @Param('id') id: string) {
    return this.c.link(ctx.userId, parse(uuid, id));
  }
  @Post('salas/:id/convidar-sms')
  @HttpCode(200)
  sms(@Ctx() ctx: AuthCtx, @Param('id') id: string, @Body() body: unknown) {
    return this.c.inviteSms(ctx.userId, parse(uuid, id), parse(z.object({ telefones: z.array(z.string().max(30)).min(1).max(50) }), body).telefones);
  }
  @Post('salas/:id/pedir')
  @HttpCode(200)
  request(@Ctx() ctx: AuthCtx, @Param('id') id: string) {
    return this.c.request(ctx.userId, parse(uuid, id));
  }
  @Get('salas/:id/inscritos')
  registrations(@Ctx() ctx: AuthCtx, @Param('id') id: string) {
    return this.c.registrations(ctx.userId, parse(uuid, id));
  }
  @Post('salas/:id/pedidos/:atleta')
  @HttpCode(200)
  decide(@Ctx() ctx: AuthCtx, @Param('id') id: string, @Param('atleta') atleta: string, @Body() body: unknown) {
    return this.c.decide(ctx.userId, parse(uuid, id), parse(uuid, atleta), parse(z.object({ aceitar: z.boolean() }), body).aceitar);
  }
  @Post('salas/:id/contraproposta')
  @HttpCode(200)
  counter(@Ctx() ctx: AuthCtx, @Param('id') id: string, @Body() body: unknown) {
    const b = parse(
      z.object({
        mudancas: z.object({
          distanciaM: z.number().int().min(100).max(100_000).optional(),
          entradaKz: z.number().int().min(0).max(1_000_000).optional(),
          comeca: date.optional(),
          partida: z.string().max(20).optional(),
        }),
        mensagem: z.string().trim().max(500).default(''),
      }),
      body,
    );
    return this.c.counter(ctx.userId, parse(uuid, id), b);
  }
  @Post('salas/:id/contraproposta/:atleta/aceitar')
  @HttpCode(200)
  acceptCounter(@Ctx() ctx: AuthCtx, @Param('id') id: string, @Param('atleta') atleta: string) {
    return this.c.acceptCounter(ctx.userId, parse(uuid, id), parse(uuid, atleta));
  }
  @Get('salas/:id/painel')
  panel(@Ctx() ctx: AuthCtx, @Param('id') id: string) {
    return this.c.panel(ctx.userId, parse(uuid, id));
  }
  @Get('salas/:id/dinheiro')
  money(@Ctx() ctx: AuthCtx, @Param('id') id: string) {
    return this.c.money(ctx.userId, parse(uuid, id));
  }
  @Get('salas/:id/dinheiro.csv')
  @Header('content-type', 'text/csv; charset=utf-8')
  moneyCsv(@Ctx() ctx: AuthCtx, @Param('id') id: string) {
    return this.c.moneyCsv(ctx.userId, parse(uuid, id));
  }
  @Post('salas/:id/lembrar')
  @HttpCode(200)
  remind(@Ctx() ctx: AuthCtx, @Param('id') id: string, @Body() body: unknown) {
    return this.c.remind(ctx.userId, parse(uuid, id), parse(z.object({ atletas: z.array(uuid).max(200).optional() }).default({}), body ?? {}).atletas);
  }
  @Post('salas/:id/avisar')
  @HttpCode(200)
  announce(@Ctx() ctx: AuthCtx, @Param('id') id: string, @Body() body: unknown) {
    const b = parse(
      z.object({
        tipo: z.enum(['aviso', 'local', 'pausa', 'adiamento']).default('aviso'),
        texto: z.string().trim().min(3).max(400),
        para: z.enum(['todos', 'por_pagar', 'presentes']).default('todos'),
        sms: z.boolean().default(false),
        fixar: z.boolean().default(false),
      }),
      body,
    );
    return this.c.announce(ctx.userId, parse(uuid, id), b);
  }
  @Post('salas/:id/adiar')
  @HttpCode(200)
  postpone(@Ctx() ctx: AuthCtx, @Param('id') id: string, @Body() body: unknown) {
    return this.c.postpone(ctx.userId, parse(uuid, id), parse(z.object({ comeca: date, motivo: z.string().trim().min(2).max(80), sairAte: date.optional() }), body));
  }
  @Post('salas/:id/cancelar')
  @HttpCode(200)
  cancel(@Ctx() ctx: AuthCtx, @Param('id') id: string, @Body() body: unknown) {
    return this.c.cancel(ctx.userId, parse(uuid, id), parse(z.object({ motivo: z.string().trim().min(2).max(120), prioridade: z.boolean().optional() }), body));
  }
  @Post('salas/:id/resultado')
  @HttpCode(200)
  submit(@Ctx() ctx: AuthCtx, @Param('id') id: string, @Body() body: unknown) {
    return this.c.submit(ctx.userId, parse(uuid, id), parse(z.object({ actividadeId: uuid }), body).actividadeId);
  }
  @Get('salas/:id/resultados')
  results(@Ctx() ctx: AuthCtx, @Param('id') id: string) {
    return this.c.results(ctx.userId, parse(uuid, id));
  }
  @Post('salas/:id/resultados/publicar')
  @HttpCode(200)
  publish(@Ctx() ctx: AuthCtx, @Param('id') id: string) {
    return this.c.publish(ctx.userId, parse(uuid, id));
  }
  @Get('salas/:id/ocorrencias')
  incidents(@Ctx() ctx: AuthCtx, @Param('id') id: string) {
    return this.c.incidents(ctx.userId, parse(uuid, id));
  }
  @Post('salas/:id/ocorrencias/:oid')
  @HttpCode(200)
  decideIncident(@Ctx() ctx: AuthCtx, @Param('id') id: string, @Param('oid') oid: string, @Body() body: unknown) {
    return this.c.decideIncident(ctx.userId, parse(uuid, id), parse(uuid, oid), parse(z.object({ decisao: z.enum(['mantida', 'reposta', 'retirada']) }), body).decisao);
  }
  @Post('salas/:id/contestacoes')
  dispute(@Ctx() ctx: AuthCtx, @Param('id') id: string, @Body() body: unknown) {
    const b = parse(
      z.object({
        motivo: z.enum(['captura', 'gps', 'batota', 'outro']),
        texto: z.string().trim().max(1000).default(''),
        contra: uuid.optional(),
        km: z.number().min(0).max(500).optional(),
        anexarGps: z.boolean().default(true),
      }),
      body,
    );
    return this.c.dispute(ctx.userId, parse(uuid, id), b);
  }
  @Get('salas/:id/contestacoes')
  disputes(@Ctx() ctx: AuthCtx, @Param('id') id: string) {
    return this.c.disputes(ctx.userId, parse(uuid, id));
  }
  @Get('contestacoes/:id')
  disputeDetail(@Ctx() ctx: AuthCtx, @Param('id') id: string) {
    return this.c.disputeDetail(ctx.userId, parse(uuid, id));
  }
  @Post('contestacoes/:id/decisao')
  @HttpCode(200)
  decideDispute(@Ctx() ctx: AuthCtx, @Param('id') id: string, @Body() body: unknown) {
    return this.c.decideDispute(ctx.userId, parse(uuid, id), parse(z.object({ decisao: z.enum(['rejeitar', 'penalizar', 'desclassificar', 'fiscal']), motivo: z.string().trim().min(3).max(400) }), body));
  }

  /** Convite por link (CP9): o resumo em JSON e a página para quem não tem a app. */
  @Public()
  @Get('convites/d/:codigo')
  invite(@Param('codigo') codigo: string) {
    return this.c.publicInvite(parse(code, codigo));
  }
  @Public()
  @Get('d/:codigo')
  @Header('content-type', 'text/html; charset=utf-8')
  page(@Param('codigo') codigo: string) {
    return this.c.invitePage(String(codigo).slice(0, 8));
  }
  @Post('convites/d/:codigo/entrar')
  @HttpCode(200)
  join(@Ctx() ctx: AuthCtx, @Param('codigo') codigo: string) {
    return this.c.joinByToken(ctx.userId, parse(code, codigo));
  }
}
