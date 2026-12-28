import { Body, Controller, Get, Header, HttpCode, Param, Patch, Post, Put, Query } from '@nestjs/common';
import { z } from 'zod';
import { Ctx, type AuthCtx } from '../auth/context.js';
import { lat, lng, parse, phone, uuid } from '../common/zod.js';
import { GroupsService, MODULES } from './groups.service.js';
import { PERMS } from './roles.js';

const hhmm = z.string().regex(/^\d{2}:\d{2}$/);
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}/);
const Update = z
  .object({
    nome: z.string().trim().min(3).max(60),
    modalidade: z.enum(['corrida', 'trail']),
    cidade: z.string().trim().max(60),
    base: z.string().trim().max(80),
    lat,
    lng,
    niveis: z.array(z.enum(['iniciante', 'intermedio', 'avancado'])).max(3),
    descricao: z.string().trim().max(400),
    horarios: z.array(z.object({ dia: z.string().max(10), hora: hhmm, local: z.string().max(60), treino: z.string().max(60) })).max(14),
    gruposRitmo: z.array(z.object({ nome: z.string().max(10), de: z.string().max(8), ate: z.string().max(8), capitao: z.string().max(60).optional() })).max(8),
    entrada: z.enum(['publica', 'aprovacao', 'convite']),
    limite: z.number().int().min(2).max(5000).nullable(),
    idadeMinima: z.number().int().min(12).max(99),
    quotaKz: z.number().int().min(0).max(500_000),
    semanasGratis: z.number().int().min(0).max(12),
    termo: z.boolean(),
    privado: z.boolean(),
    link: z.string().trim().toLowerCase().regex(/^[a-z0-9-]{3,30}$/, 'Usa 3 a 30 letras, números ou hífen.'),
  })
  .partial();
const Charge = z.discriminatedUnion('tipo', [
  z.object({
    tipo: z.literal('quota'),
    valorKz: z.number().int().min(100).max(500_000),
    dia: z.number().int().min(1).max(28).default(5),
    ciclo: z.enum(['mensal', 'trimestral', 'anual']).default('mensal'),
    multaKz: z.number().int().min(0).max(100_000).default(0),
    multaDia: z.number().int().min(1).max(28).default(10),
    suspenderDias: z.number().int().min(0).max(365).default(30),
    isencoes: z.object({ capitaes: z.boolean(), estudantes: z.boolean(), lesionados: z.boolean() }).partial().default({}),
    semanasGratis: z.number().int().min(0).max(12).default(0),
  }),
  z.object({
    tipo: z.literal('inscricao'),
    prova: z.string().trim().min(3).max(80),
    data: day.optional(),
    valorKz: z.number().int().min(100).max(1_000_000),
    prazo: z.string().datetime({ offset: true }),
    para: z.enum(['todos', 'escolher']).default('todos'),
    atletas: z.array(uuid).max(500).optional(),
    aceitar: z.array(z.enum(['carteira', 'express', 'referencia', 'transferencia', 'numerario'])).min(1).default(['carteira', 'express', 'referencia']),
    inscreverAoPagar: z.boolean().default(true),
    lembretes: z.boolean().default(true),
  }),
  z.object({
    tipo: z.literal('compra'),
    artigo: z.string().trim().min(3).max(80),
    fornecedor: z.string().trim().max(80).default(''),
    precoKz: z.number().int().min(100).max(1_000_000),
    fecha: z.string().datetime({ offset: true }),
    tamanhos: z.array(z.string().max(6)).max(10).default([]),
    minimo: z.number().int().min(1).max(5000).default(1),
    pagarNaEntrega: z.boolean().default(true),
    entrega: z.string().max(80).optional(),
  }),
  z.object({
    tipo: z.literal('meta'),
    objectivo: z.string().trim().min(3).max(80),
    descricao: z.string().trim().max(400).default(''),
    metaKz: z.number().int().min(1000).max(50_000_000),
    ate: z.string().datetime({ offset: true }),
    contribuicao: z.enum(['livre', 'fixa', 'sugerida']).default('livre'),
    sugeridaKz: z.number().int().min(100).max(1_000_000).optional(),
    mostrarNomes: z.boolean().default(true),
    comprovativo: z.boolean().default(true),
    seFalhar: z.enum(['devolver', 'caixa']).default('devolver'),
    orcamento: z.array(z.object({ t: z.string().max(60), s: z.string().max(60).default(''), kz: z.number().int().min(0) })).max(20).default([]),
  }),
]);

/** O grupo de corrida por dentro (GR1–GR8, FU3B, FU4, EX1). */
@Controller()
export class GroupsController {
  constructor(private readonly g: GroupsService) {}

  @Get('grupos/explorar')
  explore(@Ctx() ctx: AuthCtx, @Query() q: unknown) {
    const b = parse(
      z.object({
        q: z.string().max(60).optional(),
        modalidade: z.enum(['corrida', 'trail']).optional(),
        lat: z.coerce.number().pipe(lat).optional(),
        lng: z.coerce.number().pipe(lng).optional(),
        km: z.coerce.number().min(1).max(500).default(10),
        gratis: z.enum(['1', 'true']).optional(),
        madrugada: z.enum(['1', 'true']).optional(),
      }),
      q,
    );
    return this.g.explore(ctx.userId, { ...b, gratis: !!b.gratis, madrugada: !!b.madrugada });
  }
  @Get('grupos/:id/pagina')
  page(@Ctx() ctx: AuthCtx, @Param('id') id: string) {
    return this.g.page(ctx.userId, parse(uuid, id));
  }
  @Patch('grupos/:id')
  update(@Ctx() ctx: AuthCtx, @Param('id') id: string, @Body() body: unknown) {
    return this.g.update(ctx.userId, parse(uuid, id), parse(Update, body));
  }
  @Post('grupos/:id/pedir')
  @HttpCode(200)
  ask(@Ctx() ctx: AuthCtx, @Param('id') id: string, @Body() body: unknown) {
    const b = parse(z.object({ mensagem: z.string().trim().max(300).optional(), aceitaRegulamento: z.boolean().default(false), emergencia: z.object({ nome: z.string().trim().min(2).max(60), telefone: phone }).optional() }), body ?? {});
    return this.g.ask(ctx.userId, parse(uuid, id), b);
  }

  @Post('grupos/:id/convidar')
  @HttpCode(200)
  invite(@Ctx() ctx: AuthCtx, @Param('id') id: string, @Body() body: unknown) {
    return this.g.invite(ctx.userId, parse(uuid, id), parse(z.object({ atletas: z.array(uuid).min(1).max(200) }), body).atletas);
  }
  @Get('grupos/:id/pessoas')
  people(@Ctx() ctx: AuthCtx, @Param('id') id: string, @Query() q: unknown) {
    const b = parse(z.object({ filtro: z.enum(['todos', 'atraso', 'capitaes', 'novos', 'inactivos']).default('todos'), q: z.string().max(60).optional() }), q);
    return this.g.people(ctx.userId, parse(uuid, id), b.filtro, b.q);
  }
  @Get('grupos/:id/pessoas/:atleta')
  person(@Ctx() ctx: AuthCtx, @Param('id') id: string, @Param('atleta') atleta: string) {
    return this.g.person(ctx.userId, parse(uuid, id), parse(uuid, atleta));
  }
  @Patch('grupos/:id/pessoas/:atleta')
  changePerson(@Ctx() ctx: AuthCtx, @Param('id') id: string, @Param('atleta') atleta: string, @Body() body: unknown) {
    const b = parse(z.object({ papel: z.string().max(20), grupoRitmo: z.string().max(10).nullable(), isentar: z.string().max(30).nullable(), perdoarMeses: z.number().int().min(1).max(12), suspenderDias: z.number().int().min(1).max(365), remover: z.boolean() }).partial(), body);
    return this.g.changePerson(ctx.userId, parse(uuid, id), parse(uuid, atleta), b);
  }

  @Get('grupos/:id/funcoes')
  roles(@Ctx() ctx: AuthCtx, @Param('id') id: string) {
    return this.g.roles(ctx.userId, parse(uuid, id));
  }
  @Put('grupos/:id/funcoes/:papel')
  setRole(@Ctx() ctx: AuthCtx, @Param('id') id: string, @Param('papel') papel: string, @Body() body: unknown) {
    return this.g.setRole(ctx.userId, parse(uuid, id), parse(z.enum(['tesoureiro', 'capitao', 'treinador', 'membro']), papel), parse(z.object({ permissoes: z.array(z.enum(PERMS)) }), body).permissoes);
  }
  @Post('grupos/:id/delegar')
  @HttpCode(200)
  delegate(@Ctx() ctx: AuthCtx, @Param('id') id: string, @Body() body: unknown) {
    const b = parse(z.object({ atletaId: uuid, ate: z.string().datetime({ offset: true }) }), body);
    return this.g.delegate(ctx.userId, parse(uuid, id), b.atletaId, b.ate);
  }
  @Get('grupos/:id/modulos')
  modules(@Ctx() ctx: AuthCtx, @Param('id') id: string) {
    return this.g.modules(ctx.userId, parse(uuid, id));
  }
  @Put('grupos/:id/modulos')
  setModules(@Ctx() ctx: AuthCtx, @Param('id') id: string, @Body() body: unknown) {
    return this.g.setModules(ctx.userId, parse(uuid, id), parse(z.record(z.enum(MODULES), z.boolean()), body) as Record<string, boolean>);
  }
  @Get('grupos/:id/regulamento')
  rules(@Ctx() ctx: AuthCtx, @Param('id') id: string) {
    return this.g.rules(ctx.userId, parse(uuid, id));
  }
  @Put('grupos/:id/regulamento')
  setRules(@Ctx() ctx: AuthCtx, @Param('id') id: string, @Body() body: unknown) {
    return this.g.setRules(ctx.userId, parse(uuid, id), parse(z.object({ regras: z.array(z.object({ t: z.string().trim().min(2).max(40), s: z.string().trim().min(2).max(300) })).min(1).max(30) }), body).regras);
  }
  @Post('grupos/:id/regulamento/aceitar')
  @HttpCode(200)
  acceptRules(@Ctx() ctx: AuthCtx, @Param('id') id: string) {
    return this.g.acceptRules(ctx.userId, parse(uuid, id));
  }

  @Get('grupos/:id/caixa')
  cash(@Ctx() ctx: AuthCtx, @Param('id') id: string) {
    return this.g.cash(ctx.userId, parse(uuid, id));
  }
  @Get('grupos/:id/caixa/extracto.csv')
  @Header('content-type', 'text/csv; charset=utf-8')
  cashCsv(@Ctx() ctx: AuthCtx, @Param('id') id: string) {
    return this.g.cashCsv(ctx.userId, parse(uuid, id));
  }
  @Post('grupos/:id/cobrancas')
  createCharge(@Ctx() ctx: AuthCtx, @Param('id') id: string, @Body() body: unknown) {
    return this.g.createCharge(ctx.userId, parse(uuid, id), parse(Charge, body));
  }
  @Get('grupos/:id/quota')
  myQuota(@Ctx() ctx: AuthCtx, @Param('id') id: string) {
    return this.g.myQuota(ctx.userId, parse(uuid, id));
  }
  @Get('cobrancas/:id')
  charge(@Ctx() ctx: AuthCtx, @Param('id') id: string) {
    return this.g.charge(ctx.userId, parse(uuid, id));
  }
  @Post('cobrancas/:id/lembrar')
  @HttpCode(200)
  remind(@Ctx() ctx: AuthCtx, @Param('id') id: string) {
    return this.g.remindCharge(ctx.userId, parse(uuid, id));
  }
  @Post('cobrancas/:id/fechar')
  @HttpCode(200)
  close(@Ctx() ctx: AuthCtx, @Param('id') id: string) {
    return this.g.closeCharge(ctx.userId, parse(uuid, id));
  }
  @Post('cobrancas/:id/estado')
  @HttpCode(200)
  step(@Ctx() ctx: AuthCtx, @Param('id') id: string, @Body() body: unknown) {
    return this.g.purchaseStep(ctx.userId, parse(uuid, id), parse(z.object({ estado: z.enum(['producao', 'entrega', 'entregue']) }), body).estado);
  }
  @Post('cobrancas/:id/devolver/:atleta')
  @HttpCode(200)
  refund(@Ctx() ctx: AuthCtx, @Param('id') id: string, @Param('atleta') atleta: string) {
    return this.g.refundCharge(ctx.userId, parse(uuid, id), parse(uuid, atleta));
  }
}
