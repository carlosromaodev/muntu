import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Put, Query } from '@nestjs/common';
import { z } from 'zod';
import { Ctx, type AuthCtx } from '../auth/context.js';
import { lat, lng, parse, uuid } from '../common/zod.js';
import { ProfileService } from './profile.service.js';
import { placeAt } from '../domain/places.js';

const secs = z.number().int().positive().max(24 * 3600);
const Profile = z.object({
  nome: z.string().trim().min(2).max(60).optional(),
  interesses: z.array(z.literal(0)).max(1).optional(),
  nivel: z.number().int().min(0).max(2).optional(),
  objectivoSemanal: z.number().int().min(1).max(7).optional(),
  sexo: z.enum(['f', 'm']).nullable().optional(),
  anoNascimento: z.number().int().min(1920).max(2020).nullable().optional(),
  cor: z.string().optional(),
  marcas: z.object({ '5k': secs, '10k': secs, '21k': secs, '42k': secs }).partial().optional(),
  utilizador: z.string().trim().toLowerCase().regex(/^[a-z0-9._]{3,24}$/, 'Usa 3 a 24 letras, números, ponto ou _.').nullable().optional(),
  // Foto pequena escolhida pela pessoa (a app reduz para 320 px antes de enviar).
  foto: z.string().max(600_000).regex(/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/, 'Foto inválida.').nullable().optional(),
  cidade: z.string().trim().max(60).nullable().optional(),
  dataNascimento: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  // A5 · objectivo principal e dias por semana; N5 · a frase do perfil.
  objectivo: z.enum(['primeira_prova', 'baixar_tempos', 'saude']).nullable().optional(),
  diasSemana: z.number().int().min(1).max(7).nullable().optional(),
  bio: z.string().trim().max(160).optional(),
});
const Privacy = z
  .object({
    actividades: z.enum(['todos', 'seguidores', 'amigos', 'eu']),
    nomeRankings: z.enum(['nome', 'iniciais', 'anonimo']),
    localizacaoAoVivo: z.boolean(),
    espectadores: z.boolean(),
    zonaPrivada: z.boolean(),
  })
  .partial();

@Controller()
export class ProfileController {
  constructor(private readonly profile: ProfileService) {}

  @Get('eu')
  me(@Ctx() ctx: AuthCtx) {
    return this.profile.me(ctx.userId);
  }
  @Get('eu/inicio')
  home(@Ctx() ctx: AuthCtx) {
    return this.profile.home(ctx.userId);
  }
  @Get('utilizadores/:nome/livre')
  free(@Ctx() ctx: AuthCtx, @Param('nome') nome: string) {
    return this.profile.usernameFree(ctx.userId, nome);
  }
  @Patch('eu/perfil')
  update(@Ctx() ctx: AuthCtx, @Body() body: unknown) {
    return this.profile.update(ctx.userId, parse(Profile, body));
  }
  @Patch('eu/privacidade')
  privacy(@Ctx() ctx: AuthCtx, @Body() body: unknown) {
    return this.profile.setPrivacy(ctx.userId, parse(Privacy, body));
  }
  @Patch('eu/avisos')
  notify(@Ctx() ctx: AuthCtx, @Body() body: unknown) {
    return this.profile.setNotify(ctx.userId, parse(z.object({ max3: z.boolean(), silencio: z.boolean() }).partial(), body));
  }
  @Put('eu/zona-privada')
  zone(@Ctx() ctx: AuthCtx, @Body() body: unknown) {
    const b = parse(z.object({ lat, lng }), body);
    return this.profile.setPrivateZone(ctx.userId, b.lat, b.lng);
  }
  @Delete('eu/zona-privada')
  clearZone(@Ctx() ctx: AuthCtx) {
    return this.profile.clearPrivateZone(ctx.userId);
  }
  /** MO3 · Saúde dos últimos 7 dias (FC em repouso, VO2 máx., sono, passos). */
  @Get('eu/saude')
  health(@Ctx() ctx: AuthCtx) {
    return this.profile.healthSummary(ctx.userId);
  }
  /** MO8 · O telemóvel (Apple Saúde, Health Connect) ou o relógio manda os dias. */
  @Put('eu/saude')
  saveHealth(@Ctx() ctx: AuthCtx, @Body() body: unknown) {
    const day = z.object({ dia: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), fcRepouso: z.number().int().min(25).max(140).nullish(), vo2: z.number().min(10).max(95).nullish(), sonoMin: z.number().int().min(0).max(1440).nullish(), passos: z.number().int().min(0).max(200_000).nullish() });
    const b = parse(z.object({ fonte: z.enum(['apple', 'health_connect', 'relogio', 'telefone']).default('telefone'), dias: z.array(day).min(1).max(60) }), body);
    return this.profile.saveHealth(ctx.userId, b.dias, b.fonte);
  }
  /** Nome do sítio ("Luanda · Talatona"): o bairro conhecido mais perto. */
  @Get('lugar')
  place(@Query() q: unknown) {
    const b = parse(z.object({ lat: z.coerce.number().min(-90).max(90), lng: z.coerce.number().min(-180).max(180) }), q);
    return placeAt(b.lat, b.lng);
  }
  /** FU11 · Calendário: o que tens marcado nas próximas semanas. */
  @Get('calendario')
  calendar(@Ctx() ctx: AuthCtx, @Query('dias') dias?: string) {
    return this.profile.calendar(ctx.userId, dias ? parse(z.coerce.number().int().min(1).max(120), dias) : 45);
  }
  @Get('avisos')
  notices(@Ctx() ctx: AuthCtx, @Query('categoria') categoria?: string) {
    return this.profile.notices(ctx.userId, parse(z.enum(['desafios', 'grupo', 'dinheiro']).optional(), categoria || undefined));
  }
  @Post('avisos/lidos')
  @HttpCode(200)
  readAll(@Ctx() ctx: AuthCtx) {
    return this.profile.readAll(ctx.userId);
  }
  @Post('avisos/:id/lido')
  @HttpCode(200)
  read(@Ctx() ctx: AuthCtx, @Param('id') id: string) {
    return this.profile.readNotice(ctx.userId, parse(uuid, id));
  }
}
