import { Body, Controller, Delete, Get, Headers, HttpCode, Param, Post, Put, Query, Req, type RawBodyRequest } from '@nestjs/common';
import type { FastifyRequest } from 'fastify';
import { z } from 'zod';
import { Ctx, Public, type AuthCtx } from '../auth/context.js';
import { parse, phone, uuid } from '../common/zod.js';
import { WalletService } from './wallet.service.js';

const Pay = z
  .object({
    para: z.enum(['sala', 'cobranca', 'carregamento']),
    alvo: uuid.optional(),
    metodo: z.enum(['carteira', 'express', 'referencia', 'caixa']),
    telefone: z.string().max(20).optional(),
  })
  .catchall(z.unknown());
const Quote = Pay.omit({ metodo: true }).catchall(z.unknown());
const img = z.string().max(900_000).regex(/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/, 'Imagem inválida.');
const Iban = z.object({
  iban: z.string().trim().transform((s) => s.replace(/\s/g, '').toUpperCase()).refine((s) => /^AO\d{23}$/.test(s), 'O IBAN angolano tem AO e 23 algarismos.'),
  titular: z.string().trim().min(3).max(80),
  banco: z.string().trim().min(2).max(40),
});

/** Carteira, pagamentos, levantamentos, métodos e BI (CT1–CT5, MP1, MP2, PG2–PG4, VB1). */
@Controller()
export class WalletController {
  constructor(private readonly wallet: WalletService) {}

  @Get('carteira')
  get(@Ctx() ctx: AuthCtx, @Query('filtro') filtro?: string) {
    return this.wallet.wallet(ctx.userId, parse(z.enum(['tudo', 'entradas', 'saidas']).default('tudo'), filtro));
  }
  @Get('carteira/movimentos/:id')
  movement(@Ctx() ctx: AuthCtx, @Param('id') id: string) {
    return this.wallet.movement(ctx.userId, parse(uuid, id));
  }
  @Post('carteira/levantar')
  withdraw(@Ctx() ctx: AuthCtx, @Body() body: unknown) {
    return this.wallet.withdraw(ctx.userId, parse(z.object({ valor: z.number().int().positive().max(5_000_000), destino: z.enum(['express', 'iban']) }), body));
  }
  @Post('carteira/levantar/:id/confirmar')
  @HttpCode(200)
  confirmWithdraw(@Ctx() ctx: AuthCtx, @Param('id') id: string, @Body() body: unknown) {
    return this.wallet.confirmWithdraw(ctx.userId, parse(uuid, id), parse(z.object({ codigo: z.string().regex(/^\d{6}$/, 'O código tem 6 números.') }), body).codigo);
  }

  @Post('pagamentos/orcamento')
  @HttpCode(200)
  quote(@Ctx() ctx: AuthCtx, @Body() body: unknown) {
    return this.wallet.quote(ctx.userId, parse(Quote, body) as never);
  }
  @Post('pagamentos')
  pay(@Ctx() ctx: AuthCtx, @Body() body: unknown) {
    return this.wallet.pay(ctx.userId, parse(Pay, body) as never);
  }
  @Get('pagamentos/:id')
  payment(@Ctx() ctx: AuthCtx, @Param('id') id: string) {
    return this.wallet.payment(ctx.userId, parse(uuid, id));
  }
  @Post('pagamentos/:id/cancelar')
  @HttpCode(200)
  cancel(@Ctx() ctx: AuthCtx, @Param('id') id: string) {
    return this.wallet.cancelPayment(ctx.userId, parse(uuid, id));
  }
  /** Confirmação do gateway (assinada). */
  @Public()
  @Post('pagamentos/notificacao')
  @HttpCode(200)
  notice(@Req() req: RawBodyRequest<FastifyRequest>, @Headers('x-muntu-assinatura') sig?: string) {
    return this.wallet.gatewayNotice(req.rawBody?.toString('utf8') ?? JSON.stringify(req.body ?? {}), sig);
  }

  @Get('eu/metodos')
  methods(@Ctx() ctx: AuthCtx) {
    return this.wallet.methods(ctx.userId);
  }
  @Post('eu/metodos/express')
  addExpress(@Ctx() ctx: AuthCtx, @Body() body: unknown) {
    return this.wallet.addExpress(ctx.userId, parse(z.object({ telefone: phone }), body).telefone);
  }
  @Post('eu/metodos/express/:id/confirmar')
  @HttpCode(200)
  confirmExpress(@Ctx() ctx: AuthCtx, @Param('id') id: string, @Body() body: unknown) {
    return this.wallet.confirmExpress(ctx.userId, parse(uuid, id), parse(z.object({ codigo: z.string().regex(/^\d{6}$/) }), body).codigo);
  }
  @Post('eu/metodos/iban')
  @HttpCode(200)
  addIban(@Ctx() ctx: AuthCtx, @Body() body: unknown) {
    return this.wallet.addIban(ctx.userId, parse(Iban, body));
  }
  @Post('eu/metodos/:id/principal')
  @HttpCode(200)
  main(@Ctx() ctx: AuthCtx, @Param('id') id: string) {
    return this.wallet.setMain(ctx.userId, parse(uuid, id));
  }
  @Delete('eu/metodos/:id')
  remove(@Ctx() ctx: AuthCtx, @Param('id') id: string) {
    return this.wallet.removeMethod(ctx.userId, parse(uuid, id));
  }

  @Get('eu/bi')
  id(@Ctx() ctx: AuthCtx) {
    return this.wallet.idStatus(ctx.userId);
  }
  @Put('eu/bi')
  submitId(@Ctx() ctx: AuthCtx, @Body() body: unknown) {
    const b = parse(z.object({ nome: z.string().trim().min(5).max(100), numero: z.string().trim().regex(/^\d{9}[A-Z]{2}\d{3}$/i, 'O número do BI tem 9 algarismos, 2 letras e 3 algarismos.'), validade: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), frente: img, verso: img, selfie: img }), body);
    return this.wallet.submitId(ctx.userId, b);
  }
}
