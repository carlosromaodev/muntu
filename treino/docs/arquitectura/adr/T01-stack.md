# ADR-T01 · Um serviço próprio em TypeScript, NestJS sobre Fastify

**Estado:** aceite · 1 Nov 2026

## Contexto

O Treinos precisa de um backend para: contas por SMS, actividades com GPS, território num mapa, competições
assíncronas e ao vivo, comunidade, pontos e uma ligação ao MUNTU Ginásio. A app é Expo/React Native em
TypeScript, isolada numa pasta própria. O Ginásio já tem uma API em NestJS + Fastify + Drizzle + PostgreSQL
([ADR 0001 do Ginásio](../../../../docs/arquitectura/adr/0001-typescript-nestjs-fastify.md)).

## Opções

| Opção | A favor | Contra |
|---|---|---|
| **Serviço novo com a mesma stack do Ginásio** | Uma só forma de trabalhar; a equipa já a conhece; regras puras partilháveis com a app | Dois serviços para operar |
| Módulos novos dentro da API do Ginásio | Um só deploy | Mistura dados de saúde e localização com facturas e caixa; o Treinos cresce com outro ritmo (picos ao fim-de-semana, tempo real) e outro público (qualquer pessoa, não só membros) |
| Backend-as-a-service (Supabase, Firebase) | Rápido para começar | Regras do território e das competições acabam espalhadas por funções e políticas; preso ao fornecedor; difícil testar as regras |
| Go ou Elixir | Concorrência para o ao vivo | Segunda linguagem; o ao vivo cabe bem em Node com SSE |

## Decisão

Um serviço próprio, `treino/backend`, com a mesma stack do Ginásio: Node 22.13+/24 LTS, TypeScript,
NestJS 11 sobre Fastify, zod, Drizzle, PostgreSQL. Base de dados própria.

## Consequências

- Isolado como a app: `package.json` próprio, não entra nos workspaces do MUNTU.
- Regras puras em `src/domain` (sem base de dados), fáceis de testar e de levar para a app se for preciso
  validar no telefone antes de enviar (ex.: "faltam 140 m para fechar o círculo").
- Só dependências em JavaScript puro (h3-js é C compilado para JavaScript): corre igual em Windows, Linux e na nuvem.
- Os dois serviços falam por HTTP ([ADR-T05](T05-ligacao-ao-ginasio.md)).
