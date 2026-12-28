# ADR-T05 · Ligação ao MUNTU Ginásio por uma porta HTTP

**Estado:** aceite · 1 Nov 2026

## Contexto

O Treinos precisa de dados que são do Ginásio: se um número é membro (A3, A6), o plano do PT (TR4), as
máquinas (EQ1, EQ2), e de lhe enviar as sugestões do treinador digital (TR5). O Ginásio vai querer, por sua
vez, ver os treinos que o membro deixar partilhar.

## Decisão

Uma interface `GymPort` (`src/gym/gym.port.ts`) com duas implementações:

- `HttpGymPort`: chama a API do Ginásio em `/v1/integracoes/treinos/...` com um token de serviço
  (`GINASIO_API_URL`, `GINASIO_API_TOKEN`), com tempo limite de 4 s.
- `MemoryGymPort`: para desenvolvimento e testes, ou quando a ligação não está configurada.

Endpoints que o Ginásio tem de expor (próximo passo do lado do Ginásio):

| Método | Rota | Devolve |
|---|---|---|
| GET | `/v1/integracoes/treinos/membros?telefone=` | `{ gymId, gymName, city, membersCount, plan, trainer }` ou 404 |
| GET | `/v1/integracoes/treinos/planos?telefone=` | `{ treinador, semana, semanas, dias[] }` ou 404 |
| GET | `/v1/integracoes/treinos/ginasios/:id/maquinas/:codigo` | `{ codigo, nome, zona, musculos[], dicas[], erros[] }` ou 404 |
| POST | `/v1/integracoes/treinos/sugestoes` | Regista a sugestão para o PT aceitar ou recusar |

## Consequências

- Nenhum sistema lê a base de dados do outro; cada um pode mudar o seu esquema.
- O Ginásio em baixo nunca impede de entrar, correr ou competir (RNF-T41).
- O que o Ginásio vê do Treinos segue a partilha escolhida pela pessoa (RN-T13); essa direcção (Treinos →
  Ginásio) faz-se na fase 2 com um webhook assinado por actividade partilhada.
