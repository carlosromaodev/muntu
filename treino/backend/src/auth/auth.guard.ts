import { CanActivate, ExecutionContext, Inject, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { FastifyRequest } from 'fastify';
import { Clock } from '../common/clock.js';
import { DomainError } from '../common/errors.js';
import { ENV, type Env } from '../config/env.js';
import { PUBLIC } from './context.js';
import { verifyAccess } from './tokens.js';

/** Valida o token de acesso em todos os endpoints que não são públicos. */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    @Inject(ENV) private readonly env: Env,
    private readonly clock: Clock,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(PUBLIC, targets)) return true;
    const req = context.switchToHttp().getRequest<FastifyRequest>();
    const auth = req.headers.authorization ?? '';
    // O EventSource da web não envia cabeçalhos: o fluxo ao vivo aceita ?token=.
    const query = (req.query as Record<string, string> | undefined)?.token ?? '';
    const token = auth.startsWith('Bearer ') ? auth.slice(7) : query;
    const claims = token ? verifyAccess(token, this.env.JWT_SECRET, this.clock.now().getTime()) : null;
    if (!claims) throw new DomainError('SESSAO_INVALIDA', 'Sessão inválida ou expirada. Entra de novo.', 401);
    req.ctx = { userId: claims.sub };
    return true;
  }
}
