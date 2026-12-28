import { Body, Controller, Get, HttpCode, Param, Post, Put, Res } from '@nestjs/common';
import type { FastifyReply } from 'fastify';
import { z } from 'zod';
import { Ctx, Public, type AuthCtx } from '../auth/context.js';
import { notFound } from '../common/errors.js';
import { parse } from '../common/zod.js';
import { HASH } from './store.js';
import { VoiceService } from './voice.service.js';

const Fala = z.object({
  chave: z.string().min(1).max(40),
  v: z.number().int().min(0).max(20).optional(),
  vars: z.record(z.string(), z.union([z.number(), z.string().max(60)])).optional(),
});

@Controller('voz')
export class VoiceController {
  constructor(private readonly voice: VoiceService) {}

  @Get('estado')
  status() {
    return this.voice.status();
  }

  /** Texto e áudio de cada frase. Gera só o que ainda não existe. */
  @Post('falas')
  @HttpCode(200)
  speak(@Ctx() ctx: AuthCtx, @Body() body: unknown) {
    const b = parse(z.object({ lingua: z.string().max(20).default('pt'), falas: z.array(Fala).min(1).max(150) }), body);
    return this.voice.speak(ctx.userId, b.lingua, b.falas);
  }

  /** O ficheiro de áudio. Público: o id é o hash do conteúdo e nunca muda, por isso guarda-se para sempre. */
  @Public()
  @Get('audio/:file')
  async audio(@Param('file') file: string, @Res() reply: FastifyReply) {
    const hash = file.replace(/\.mp3$/, '');
    if (!HASH.test(hash)) throw notFound('Áudio');
    const a = await this.voice.audio(hash);
    if (!a) throw notFound('Áudio');
    return reply.header('content-type', 'audio/mpeg').header('cache-control', 'public, max-age=31536000, immutable').send(a);
  }

  @Get('nome')
  name(@Ctx() ctx: AuthCtx) {
    return this.voice.spokenName(ctx.userId);
  }
  /** Como se diz o nome (só para a voz). null volta ao nome normal. */
  @Put('nome')
  setName(@Ctx() ctx: AuthCtx, @Body() body: unknown) {
    return this.voice.setSpokenName(ctx.userId, parse(z.object({ nomeFalado: z.string().trim().max(40).nullable() }), body).nomeFalado);
  }
}
