import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';

/** Quem faz o pedido (vem do token de acesso). */
export type AuthCtx = { userId: string };

declare module 'fastify' {
  interface FastifyRequest {
    ctx?: AuthCtx;
  }
}

export const PUBLIC = 'treinos:public';
/** Endpoint sem sessão (entrar, saúde). */
export const Public = () => SetMetadata(PUBLIC, true);
export const Ctx = createParamDecorator((_: unknown, host: ExecutionContext): AuthCtx => host.switchToHttp().getRequest().ctx);
