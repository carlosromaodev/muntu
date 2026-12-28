import { Body, Controller, Get, HttpCode, Param, Patch, Post, Put, Query } from '@nestjs/common';
import { z } from 'zod';
import { Ctx, type AuthCtx } from '../auth/context.js';
import { parse, phone, uuid } from '../common/zod.js';
import { AccountService, TERMS_VERSION } from './account.service.js';

/** Conta, definições e perfil público (TM1, DF1, EC1, LG1, AC1, AC2, PB0, PB1, N5, AP1, SG1, GL1). */
@Controller()
export class AccountController {
  constructor(private readonly a: AccountService) {}

  @Get('termos')
  terms() {
    return { versao: TERMS_VERSION };
  }
  @Put('eu/termos')
  acceptTerms(@Ctx() ctx: AuthCtx, @Body() body: unknown) {
    const b = parse(z.object({ versao: z.string(), tenho16: z.boolean() }), body);
    return this.a.acceptTerms(ctx.userId, b.versao, b.tenho16);
  }
  @Get('eu/definicoes')
  settings(@Ctx() ctx: AuthCtx) {
    return this.a.settings(ctx.userId);
  }
  @Get('eu/emergencia')
  emergency(@Ctx() ctx: AuthCtx) {
    return this.a.emergency(ctx.userId);
  }
  @Put('eu/emergencia')
  setEmergency(@Ctx() ctx: AuthCtx, @Body() body: unknown) {
    const b = parse(
      z.object({
        nome: z.string().trim().min(2).max(60),
        telefone: phone,
        relacao: z.enum(['irmao', 'pai_mae', 'conjuge', 'amigo', 'outro']).optional(),
        sos: z.boolean().default(true),
        aoVivo: z.boolean().default(true),
        paragem10: z.boolean().default(false),
        sangue: z.enum(['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-']).nullable().optional(),
      }),
      body,
    );
    return this.a.setEmergency(ctx.userId, b);
  }
  @Get('eu/preferencias')
  prefs(@Ctx() ctx: AuthCtx) {
    return this.a.prefs(ctx.userId);
  }
  @Patch('eu/preferencias')
  setPrefs(@Ctx() ctx: AuthCtx, @Body() body: unknown) {
    return this.a.setPrefs(ctx.userId, parse(z.object({ lingua: z.enum(['pt', 'en', 'fr']), distancia: z.enum(['km', 'mi']), ritmo: z.enum(['minkm', 'kmh']), semana: z.enum(['segunda', 'domingo']) }).partial(), body));
  }
  @Patch('eu/mensagens')
  dm(@Ctx() ctx: AuthCtx, @Body() body: unknown) {
    return this.a.setDmFriendsOnly(ctx.userId, parse(z.object({ soAmigos: z.boolean() }), body).soAmigos);
  }
  @Get('eu/apagar')
  deletePreview(@Ctx() ctx: AuthCtx) {
    return this.a.deletePreview(ctx.userId);
  }
  @Post('eu/apagar')
  @HttpCode(200)
  delete(@Ctx() ctx: AuthCtx, @Body() body: unknown) {
    return this.a.deleteAccount(ctx.userId, parse(z.object({ confirmacao: z.string() }), body).confirmacao);
  }
  @Get('eu/dados')
  data(@Ctx() ctx: AuthCtx) {
    return this.a.exportData(ctx.userId);
  }
  @Put('eu/media-kit')
  setKit(@Ctx() ctx: AuthCtx, @Body() body: unknown) {
    const b = parse(
      z.object({
        aceita: z.boolean(),
        pacotes: z.array(z.object({ t: z.string().trim().min(2).max(60), s: z.string().trim().max(80).default(''), valorKz: z.number().int().min(0).max(10_000_000) })).max(8),
        publicoLuandaPct: z.number().int().min(0).max(100).optional(),
        eventosAno: z.number().int().min(0).max(500).optional(),
      }),
      body,
    );
    return this.a.setMediaKit(ctx.userId, b);
  }
  @Get('atletas/:id/media-kit')
  kit(@Ctx() ctx: AuthCtx, @Param('id') id: string) {
    return this.a.mediaKit(ctx.userId, parse(uuid, id));
  }
  @Get('atletas/:id/perfil')
  profile(@Ctx() ctx: AuthCtx, @Param('id') id: string) {
    return this.a.profile(ctx.userId, parse(uuid, id));
  }
  @Get('atletas/:id/seguidores')
  follows(@Ctx() ctx: AuthCtx, @Param('id') id: string, @Query() q: unknown) {
    const b = parse(z.object({ lista: z.enum(['seguidores', 'seguindo', 'pedidos']).default('seguidores'), q: z.string().max(60).optional() }), q);
    return this.a.follows(ctx.userId, parse(uuid, id), b.lista, b.q);
  }
  @Get('atletas/:id/grupos')
  groups(@Ctx() ctx: AuthCtx, @Param('id') id: string) {
    return this.a.groups(ctx.userId, parse(uuid, id));
  }
}
