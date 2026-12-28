import { Body, Controller, Get, HttpCode, Param, Post, Query, Req, Res } from '@nestjs/common';
import { z } from 'zod';
import { parse, phone } from '../common/zod.js';
import { AuthService } from './auth.service.js';
import { SocialService, type Provider } from './social.service.js';
import { Public } from './context.js';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly social: SocialService,
  ) {}

  @Public()
  @Post('codigo')
  code(@Body() body: unknown) {
    const b = parse(z.object({ telefone: phone }), body);
    return this.auth.requestCode(b.telefone);
  }

  @Public()
  @Post('verificar')
  @HttpCode(200)
  verify(@Body() body: unknown) {
    const b = parse(z.object({ telefone: phone, codigo: z.string().regex(/^\d{6}$/, 'O código tem 6 números.'), dispositivo: z.string().max(80).optional(), ligar: z.string().max(4000).optional() }), body);
    return this.auth.verify(b.telefone, b.codigo, b.dispositivo, b.ligar);
  }

  /* ───────── Continuar com Google / Apple (A2, A2b) ───────── */

  @Public()
  @Get('social')
  socialStatus() {
    return { google: this.social.enabled('google'), apple: this.social.enabled('apple') };
  }

  @Public()
  @Get('social/:provedor/iniciar')
  start(@Param('provedor') p: string, @Query('volta') volta: string, @Req() req: Req0, @Res() res: Res0) {
    const url = this.social.start(provider(p), parse(z.string().min(4).max(500), volta), base(req));
    res.status(302).header('location', url).send();
  }

  @Public()
  @Get('social/:provedor/retorno')
  async backGet(@Param('provedor') p: string, @Query() q: Record<string, string>, @Req() req: Req0, @Res() res: Res0) {
    res.status(302).header('location', await this.social.finish(provider(p), q, base(req))).send();
  }

  /** A Apple devolve por formulário (response_mode=form_post). */
  @Public()
  @Post('social/:provedor/retorno')
  async backPost(@Param('provedor') p: string, @Body() body: Record<string, string>, @Req() req: Req0, @Res() res: Res0) {
    res.status(302).header('location', await this.social.finish(provider(p), body ?? {}, base(req))).send();
  }

  @Public()
  @Post('social/entrar')
  @HttpCode(200)
  socialLogin(@Body() body: unknown) {
    const b = parse(z.object({ codigo: z.string().min(20).max(100), dispositivo: z.string().max(80).optional() }), body);
    return this.auth.socialLogin(b.codigo, b.dispositivo);
  }

  @Public()
  @Post('renovar')
  @HttpCode(200)
  refresh(@Body() body: unknown) {
    return this.auth.refresh(parse(z.object({ refreshToken: z.string().min(20) }), body).refreshToken);
  }

  @Public()
  @Post('sair')
  @HttpCode(200)
  logout(@Body() body: unknown) {
    return this.auth.logout(parse(z.object({ refreshToken: z.string().min(20) }), body).refreshToken);
  }
}

type Req0 = { protocol: string; hostname: string; headers: Record<string, string | string[] | undefined> };
type Res0 = { status: (n: number) => Res0; header: (k: string, v: string) => Res0; send: () => void };
const provider = (p: string): Provider => parse(z.enum(['google', 'apple']), p);
/** Endereço desta API como o navegador a vê (atrás do proxy, com trustProxy). */
const base = (req: Req0) => `${req.protocol}://${req.headers['x-forwarded-host'] ?? req.hostname}/v1`;
