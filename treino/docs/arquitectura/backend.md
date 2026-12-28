# Backend do MUNTU Treinos

API única da app Treinos (iOS, Android e web mobile). Vive em `treino/backend`, isolada como a app: tem o seu
`package.json`, a sua base de dados e não importa nada do backend do Ginásio.

## Stack, numa linha cada

| Camada | Escolha | Porquê (ADR) |
|---|---|---|
| Linguagem e runtime | TypeScript · Node 22.13+ / 24 LTS | A mesma da app e do Ginásio ([T01](adr/T01-stack.md)) |
| Framework HTTP | NestJS 11 sobre Fastify | Módulos, guardas e filtros; Fastify rápido ([T01](adr/T01-stack.md)) |
| Base de dados | PostgreSQL 16+ (PGlite em desenvolvimento e testes) | Transacções, JSONB, arrays, triggers ([T02](adr/T02-base-de-dados.md)) |
| Acesso a dados | Drizzle ORM como SQL tipado e parametrizado | Sem magia, SQL legível ([T02](adr/T02-base-de-dados.md)) |
| Território | H3 (h3-js), células de resolução 11 | Sobreposições, áreas e rankings como conjuntos ([T03](adr/T03-territorio-h3.md)) |
| Tempo real | Server-Sent Events + hub em memória (Redis quando houver várias instâncias) | Simples, passa em qualquer proxy ([T04](adr/T04-tempo-real.md)) |
| Ligação ao Ginásio | Porta HTTP com token de serviço | Cada sistema dono dos seus dados ([T05](adr/T05-ligacao-ao-ginasio.md)) |
| Mapa | MapLibre + mosaicos vectoriais OpenStreetMap (Protomaps) com estilo MUNTU | Identidade própria, sem custo por visita ([T06](adr/T06-mapa.md)) |
| Validação | zod com mensagens em português | Igual ao Ginásio |
| Testes | `node --test` contra a app real, PostgreSQL em memória, relógio fixo | Sem binários nativos |

## Estrutura

```
treino/backend/
├─ src/
│  ├─ main.ts, app.ts, app.module.ts   arranque e composição
│  ├─ config/        variáveis de ambiente validadas (env.ts)
│  ├─ common/        erros em português, relógio de Luanda, UUID v7, zod
│  ├─ db/            ligação (PostgreSQL ou PGlite), migrações SQL
│  ├─ domain/        REGRAS PURAS, sem base de dados:
│  │   ├─ geo.ts         distância, troços impossíveis, parciais, marcas, sombra, zona privada
│  │   ├─ territory.ts   círculo fechado → células H3, recusas
│  │   └─ rules.ts       Chase, Race Moments, categorias, Gym vs Gym, pontos e níveis, sequência, avisos
│  ├─ core/          fila de mensagens (outbox), avisos, livro de pontos
│  ├─ live/          hub ao vivo (posições e incentivos)
│  ├─ gym/           porta para o MUNTU Ginásio (HTTP e em memória)
│  ├─ auth/          código por SMS, tokens, guarda global
│  ├─ profile/       perfil, privacidade, zona privada, ligação ao ginásio, Início, avisos
│  ├─ activities/    gravar e ler actividades, sombra, aplausos, evolução, conquistas
│  ├─ territory/     conquistar, mapa, classificação, regras
│  ├─ competitions/  Race (e ao vivo), estafeta, Chase, rankings, Gym vs Gym
│  ├─ social/        seguir, perfil de atleta, convites, grupos, feed
│  ├─ rewards/       pontos, catálogo, trocas
│  └─ training/      séries e cargas, plano, máquinas, temporizadores
└─ test/             unit (regras) + auth, actividades, território, competições, comunidade
```

## Dados

Tabelas principais (migração `0001_inicial.ts`):

| Tabela | Guarda | Notas |
|---|---|---|
| `users` | Conta, perfil, cor, privacidade, avisos, ginásio e partilha | Telefone único |
| `private_zones` | Morada aproximada (zona de 500 m) | Nunca sai da API |
| `otp_codes`, `refresh_tokens` | Entrada por SMS e sessões | Só hashes |
| `activities` | Actividade, percurso (JSONB), parciais, troços marcados, estado, visibilidade | Id da app (UUID v7) |
| `records` | Cada melhoria de marca (oficial ou não) | Só INSERT |
| `territory_claims` | Cada conquista: área, perímetro, a quem tirou | Só INSERT |
| `territory_cells` | Dono actual de cada célula por temporada | PK (temporada, célula) |
| `excluded_cells` | Células que não contam (vias rápidas…) | Mantida pela equipa MUNTU |
| `races`, `race_entries`, `race_cheers` | Race, inscrições, tentativa, pontos de controlo, incentivos | Uma tentativa por pessoa |
| `relays`, `relay_members` | Estafetas e etapas | Progresso calculado das actividades |
| `chases` | Desafios Chase | |
| `follows`, `invite_codes`, `invite_uses`, `groups`, `group_members`, `claps` | Comunidade | |
| `points_ledger` | Livro de pontos | Só INSERT, único por facto |
| `reward_items`, `redemptions` | Catálogo e trocas | Idempotente pela chave da app |
| `strength_sets`, `timers` | Séries e cargas, temporizadores | |
| `notices`, `outbox` | Avisos na app e mensagens a enviar | |
| `gyms` | Cópia mínima dos ginásios (nome, cidade, membros) vinda do Ginásio | Para Gym vs Gym e catálogo |

## O que acontece ao gravar uma actividade

`POST /actividades` faz tudo numa transacção:

1. **Idempotência.** Se o id já existe para esta pessoa, devolve a actividade gravada (`repetido: true`).
2. **Análise do GPS** (`domain/geo.ts`): distância, tempo em movimento, parciais, pontos de controlo,
   FC média e troços impossíveis (RN-T05). Com troços marcados, estado `revisao`.
3. **Grava** com a visibilidade escolhida no perfil nesse momento.
4. **Limite diário** de 2 h para pontos (RN-T62).
5. **Marcas pessoais** no melhor troço; +200 se melhorar uma oficial; aviso "Recorde pessoal confirmado".
6. **Semana com 3 actividades** → +120 uma vez por semana.
7. **Território** (`domain/territory.ts` → `territory.service.ts`): avalia o círculo, tira zona privada e
   células excluídas, troca o dono das células, guarda a conquista, avisa quem perdeu, +100.
8. **Estafetas** abertas da pessoa: se a meta foi atingida, fecha-a e dá +180 a quem contribuiu.
9. **Sombra** (se `sombraDe`): diferença no fim, metro a metro.
10. **Conquistas** novas.

A resposta traz a actividade e o que mudou: `territorio`, `recordes`, `pontosGanhos`, `sombra`, `conquistas`.
É isto que a app usa para o resumo (MO2), o "Território teu" (TE4) e a vibração e o som de sucesso.

## API (v1)

Prefixo `/v1`. Todas exigem `Authorization: Bearer <token>`, salvo as marcadas como públicas. Erros sempre
como `{ code, message, details }`, com `message` em português para mostrar. Distâncias em metros, tempos em
segundos, datas ISO 8601.

| Método | Rota | O quê | Ecrã |
|---|---|---|---|
| GET | `/saude` | Estado (público) | — |
| POST | `/auth/codigo` | Pedir código por SMS (público) | A2 |
| POST | `/auth/verificar` | Código → tokens, `novo`, `ginasioEncontrado` (público) | A3 |
| POST | `/auth/renovar` · `/auth/sair` | Rodar ou revogar a sessão (público) | — |
| GET | `/eu` · `/eu/inicio` | Perfil completo · ecrã Início | N1, N5 |
| PATCH | `/eu/perfil` | Nome, interesses, nível, objectivo, marcas, cor, sexo, ano | A4, A5, A7 |
| PATCH | `/eu/privacidade` · `/eu/avisos` | Privacidade · preferências de avisos | FU9, FU10 |
| PUT · DELETE | `/eu/zona-privada` | Definir ou apagar a zona privada | A7, FU9 |
| POST · PATCH | `/eu/ginasio` · `/eu/ginasio/partilha` | Ligar ao ginásio · o que o ginásio vê | A6 |
| GET · POST | `/avisos` · `/avisos/:id/lido` | Avisos | FU10 |
| POST | `/actividades` · `/actividades/lote` | Gravar uma · várias (sem rede) | MO1 |
| GET | `/actividades` · `/actividades/:id` | As minhas · detalhe | MO2 |
| POST | `/actividades/:id/revisao` | Pedir revisão | FU14 |
| GET | `/actividades/:id/sombra` · `/sombra/melhor?metrica=5k` | Série da sombra | SH1, SH2 |
| POST · DELETE | `/actividades/:id/aplausos` | Aplaudir | FU6 |
| GET | `/evolucao` · `/conquistas` | Evolução · conquistas | MO3, RW2 |
| GET | `/territorio?zona=\|lat,lng` | Mapa do bairro (GeoJSON por atleta) | TE1 |
| GET | `/territorio/classificacao` · `/territorio/meu` · `/territorio/regras` | Classificação · o meu · regras | TE8, TE2 |
| POST · GET | `/corridas` · `/corridas/:id` | Criar · página da corrida | RC1–RC3 |
| POST | `/corridas/:id/inscricao` · `/corridas/:id/tentativa` | Inscrever · submeter | RC3 |
| GET | `/corridas/:id/classificacao?categoria=` · `/corridas/:id/resultado` | Classificação · resultado e momentos | RC4, RC5 |
| POST · GET | `/corridas/:id/ao-vivo` | Enviar posição · ver | RL1 |
| GET | `/corridas/:id/ao-vivo/fluxo` | Fluxo SSE (posições e incentivos) | RL1 |
| POST | `/corridas/:id/incentivos` | Incentivo | RL1 |
| POST · GET | `/estafetas` · `/estafetas/:id` | Criar · progresso | ES1, ES4 |
| POST | `/estafetas/:id/incentivar` | Incentivar | ES4 |
| GET · POST | `/chase/sugestao` · `/chase` · `/chase/:id/resposta` | Equilíbrio · desafiar · responder | CH1 |
| GET | `/rankings?tipo=&grupoId=&mes=&metrica=` | Rankings | RK1 |
| GET | `/gym-vs-gym?divisao=` | Liga de ginásios | GG1 |
| GET · POST · DELETE | `/atletas/:id` · `/atletas/:id/seguir` | Perfil · seguir | FU1 |
| GET · POST | `/convites/meu` · `/convites/:codigo/aceitar` | Convites | FU2 |
| GET · POST | `/grupos` · `/grupos/:id` · `/grupos/:id/entrar` | Grupos | FU3 |
| GET · POST | `/grupos/:id/pedidos` · `/grupos/:id/pedidos/:atletaId/decisao` | Aprovação | FU3 |
| GET | `/feed?ambito=amigos\|grupos\|ginasio` | Feed | FU6 |
| GET | `/recompensas` · `/recompensas/historico` · `/recompensas/catalogo` | Pontos e catálogo | RW1, RW3 |
| POST | `/recompensas/trocas` | Trocar (idempotente) | RW3 |
| POST · GET | `/treino/series` · `/treino/sessao-aberta` · `/treino/evolucao` | Séries e cargas | EQ3, EQ4 |
| GET · POST | `/plano` · `/plano/sugestao` | Plano do PT · enviar ajuste | TR4, TR5 |
| GET | `/maquinas/:codigo` | Máquina pelo QR | EQ1, EQ2 |
| GET · POST · DELETE | `/temporizadores` | Os meus temporizadores | TR1 |
| GET · POST | `/salas?tipo=&grupoId=` · `/salas` | Salas dos modos ao vivo: `corrida-grupo`, `despique-vivo`, `foge`, `gvg`, `arena`, `evento`, `cobranca`, `proposta`, `desafio-marca`, `sombra-dupla` | CG, DV, FG, GV, AR, CO, GR4, PF5, PA, SH4 |
| GET · PATCH | `/salas/:id` | Ver · mudar (só quem organiza: estado, dados) | todos |
| POST | `/salas/:id/entrar` · `/sair` · `/convidar` | Entrar (com equipa) · sair ou recusar · convidar atletas (`equipa` no GvG) | CG2, DV5, FG6 |
| PATCH | `/salas/:id/membros/:atleta` | Papel, estado, equipa, dados. Cada um muda os seus dados e o seu lado; só quem organiza confirma pagamentos; no GvG o admin do grupo gere a sua equipa | todos |
| POST | `/salas/:id/convidar-grupos` · `/salas/:id/grupos/:grupo/resposta` | Convidar grupos (vão os admins) · aceitar, recusar ou contraproposta | GV11 a GV13 |
| GET · POST | `/conversas` · `/conversas/por-ler` · `/conversas/:chave/mensagens` | Conversas `grupo:`, `sala:`, `dm:a:b`, `act:` (comentários) | PF3, GR2, FU7, GV16 |
| GET · PATCH | `/grupos/:id/membros` · `/grupos/:id/membros/:atleta` | Membros e funções (admin ou membro) | GR6 |
| GET · PUT | `/eu/pagamentos` | IBAN para receber bolsas e prémios | A8b |
| GET · PUT | `/territorio/historico` · `/territorio/cores` · `/territorio/nome` | Histórico, cores ocupadas, nome do território | TE10, TE7, TE6 |

### Exemplo: gravar uma corrida

```http
POST /v1/actividades
{ "id": "0193f2b4-…", "desporto": "corrida",
  "inicio": "2026-11-05T06:40:00+01:00", "fim": "2026-11-05T07:21:02+01:00",
  "pontos": [[-8.9170, 13.1830, 0, 142], [-8.9168, 13.1831, 4, 145], …] }
```

Cada ponto é `[lat, lng, segundos desde o início, fc?]`.

## Arrancar

Dentro de `treino/backend` (Node 22.13+):

```bash
npm install
npm test          # compila e corre os 37 testes (PostgreSQL embutido em memória)
npm run dev       # compila e arranca em http://localhost:3100/v1 com a base em .data/treinos
```

No Windows, na pasta `treino`, há `backend-instalar.cmd` (instala, compila e corre os testes) e `backend-arrancar.cmd` (API em http://localhost:3100/v1).
Sem variáveis de ambiente, usa o PostgreSQL embutido; o código por SMS aparece na resposta como `codigoDev`
(nunca em produção).

### Produção

```bash
DATABASE_URL=postgres://treinos_api:…@host:5432/treinos \
JWT_SECRET=… NODE_ENV=production \
GINASIO_API_URL=https://api.muntu.ao GINASIO_API_TOKEN=… \
npm run build && npm run migrate && npm start
```

Base de dados própria (não a do Ginásio), utilizador sem `SUPERUSER`. Atrás de um proxy (Caddy ou Nginx) com
TLS, limites de pedidos e sem registar a query string do fluxo ao vivo.

## Em falta (próximos passos)

- **Processo de envio** do `outbox` (SMS e push via Expo Push), com repetição e o resumo das 20:00.
- **Endpoints do lado do Ginásio** para a porta (`/v1/integracoes/treinos/membros|planos|maquinas|sugestoes`).
- **Revisão de actividades** pela equipa MUNTU e importação inicial de `excluded_cells` a partir do OSM.
- Arena, corridas patrocinadas, comentários, calendário, percursos sugeridos, Chase ao vivo.
- Apagar conta e exportar dados (Lei n.º 22/11).
- Documento OpenAPI gerado.
