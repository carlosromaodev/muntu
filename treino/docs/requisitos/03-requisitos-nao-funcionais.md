# 3. Requisitos não funcionais

Formato: **ID · requisito · como se verifica**. Onde o backend já o cumpre, aponta-se o ficheiro ou o teste.

## Privacidade (RNF-T10 a RNF-T19)

| ID | Requisito | Como se verifica |
|---|---|---|
| RNF-T10 | **Privado por omissão.** Conta nova: actividades só para amigos, zona privada ligada, saúde não partilhada com o ginásio. | `profile/people.ts` (`PRIVACY_DEFAULTS`, `GYM_SHARE_DEFAULTS`) |
| RNF-T11 | A localização exacta de casa nunca sai da API: está numa tabela à parte (`private_zones`) que nenhuma resposta inclui; só se diz "definida". | `test/auth.test.ts` "zona privada nunca volta" |
| RNF-T12 | Dados de saúde (sono, FC em repouso, prontidão) ficam no telefone. O servidor recebe só a FC das actividades, que serve para validar recordes. | Desenho de MO6/MO7; não há tabelas de saúde |
| RNF-T13 | Patrocinadores e parceiros só recebem números agregados (participantes, km). Nunca nome, percurso ou tempos. | Regra para a fase 3; o catálogo não guarda dados de terceiros |
| RNF-T14 | Uma actividade que não posso ver responde 404, não 403: não revela que existe. | `activities.service.ts` `get` |
| RNF-T15 | Apagar a conta apaga actividades, percursos e zona privada em 30 dias; o livro de pontos fica anonimizado. Cumpre a Lei n.º 22/11 de Angola (protecção de dados pessoais). | ⬜ fase 2 |

## Segurança (RNF-T01 a RNF-T09)

| ID | Requisito | Como se verifica |
|---|---|---|
| RNF-T01 | Todos os endpoints exigem sessão, salvo os explicitamente públicos (`@Public()`: código, verificar, renovar, sair, saúde). | Guarda global `auth/auth.guard.ts` |
| RNF-T02 | Código por SMS: 6 números, 10 min, no máximo 5 tentativas e 5 pedidos por hora, guardado só como HMAC. | `auth/auth.service.ts`, `test/auth.test.ts` |
| RNF-T03 | Token de acesso curto (15 min, HS256); token de renovação opaco (60 dias), guardado como hash, rodado a cada uso; reutilizar um antigo revoga a família. | `auth/tokens.ts`, `test/auth.test.ts` |
| RNF-T04 | Validação de todas as entradas com zod; erros em português no formato `{ code, message, details }`. | `common/zod.ts`, `common/error.filter.ts` |
| RNF-T05 | Consultas sempre parametrizadas (`sql` do Drizzle); nunca texto colado. | Revisão de código |
| RNF-T06 | Em produção a API recusa arrancar com segredos de desenvolvimento ou sem PostgreSQL. | `config/env.ts` |
| RNF-T07 | O fluxo ao vivo aceita o token em `?token=` (o EventSource da web não envia cabeçalhos). O proxy não deve gravar a query string nos registos. | `auth/auth.guard.ts`, nota de operação |
| RNF-T08 | Limite de pedidos por IP e por conta no proxy (ex.: 60/min por conta, 10/min no `/auth/codigo` por IP). | ⬜ configuração do proxy |

## Integridade e justiça (RNF-T20 a RNF-T29)

| ID | Requisito | Como se verifica |
|---|---|---|
| RNF-T20 | O servidor recalcula distância, tempos, parciais e marcas a partir dos pontos de GPS; não confia nos números da app. | `domain/geo.ts` |
| RNF-T21 | Livro de pontos, marcas e conquistas de território só aceitam INSERT (trigger na base de dados). O saldo é sempre a soma do livro. | Migração 0001, `test/social.test.ts` |
| RNF-T22 | Cada facto dá pontos uma vez: chave única (pessoa, motivo, referência). | `core/points.service.ts` |
| RNF-T23 | Trocas idempotentes pela chave da app; saldo e stock verificados com bloqueio na mesma transacção. | `rewards/rewards.service.ts` |
| RNF-T24 | Uma célula de território tem um só dono por temporada (chave primária). | Migração 0001 |

## Sem rede e dispositivos (RNF-T30 a RNF-T39)

| ID | Requisito | Como se verifica |
|---|---|---|
| RNF-T30 | Ids UUID v7 gerados na app; criar actividades e séries é idempotente pelo id, por isso a app pode repetir o envio sem duplicar. | `POST /actividades/lote`, `POST /treino/series` |
| RNF-T31 | A app grava a actividade inteira no telefone e só envia no fim (ou em lote depois). Uma corrida perdida a meio por falta de rede não existe. | App (fase 2: fila local) |
| RNF-T32 | Percursos até 60 000 pontos (uma maratona a 1 ponto/s) e pedidos até 4 MB. | `activities.controller.ts`, `app.ts` |
| RNF-T33 | A app reduz os pontos antes de enviar (1 ponto a cada 3–5 s ou 10 m) para poupar dados móveis. | App |
| RNF-T34 | A sombra é descarregada antes de começar e comparada no telefone: Shadow funciona sem rede. | `GET /actividades/:id/sombra` |

## Desempenho e tempo real (RNF-T40 a RNF-T49)

| ID | Requisito | Como se verifica |
|---|---|---|
| RNF-T40 | Mensagens (SMS, push) gravadas na mesma transacção que o facto e enviadas por um processo à parte, com repetição: uma integração em baixo nunca falha o pedido. | `core/outbox.service.ts` |
| RNF-T41 | O Ginásio em baixo nunca impede de entrar nem de gravar; o plano e as máquinas respondem "indisponível". | `auth.service.ts` `verify`, `training.service.ts` |
| RNF-T42 | Gravar uma actividade de 10 km com território responde em menos de 500 ms (p95) num servidor de 2 vCPU. | Medir na fase 2 |
| RNF-T43 | Ao vivo: posições a cada 5–10 s por participante; o servidor envia a classificação por Server-Sent Events. Até 2 000 ligações por instância. | `competitions.controller.ts` `stream`, `live/live.hub.ts` |
| RNF-T44 | Com mais de uma instância da API, o hub ao vivo passa para Redis pub/sub sem mudar os serviços. | [ADR-T04](../arquitectura/adr/T04-tempo-real.md) |
| RNF-T45 | O mapa de um bairro devolve no máximo 20 000 células; a app pede por bairro (H3 resolução 6, ~36 km²). | `territory.service.ts` `map` |

## Hora, língua e formato (RNF-T50 a RNF-T59)

| ID | Requisito | Como se verifica |
|---|---|---|
| RNF-T50 | A hora oficial é a do servidor; "dia", "semana" e "mês" contam em Africa/Luanda (UTC+1, sem hora de Verão). Semanas começam à segunda. | `common/clock.ts` |
| RNF-T51 | Mensagens ao utilizador em português, tratando por "tu", como a app. | Mensagens de erro e avisos |
| RNF-T52 | Datas em ISO 8601 com fuso; distâncias em metros e tempos em segundos inteiros na API; a app formata. | Contrato da API |

## Manutenção (RNF-T60 a RNF-T69)

| ID | Requisito | Como se verifica |
|---|---|---|
| RNF-T60 | Módulos por domínio; cada um só fala com os outros pelos seus serviços. | `app.module.ts` |
| RNF-T61 | Regras puras (GPS, território, Chase, Race Moments, Gym vs Gym, pontos, avisos) separadas da base de dados e testadas à parte. | `src/domain`, `test/unit.test.ts` |
| RNF-T62 | Migrações SQL numeradas; nunca se altera uma já aplicada. | `db/migrations` |
| RNF-T63 | Só dependências em JavaScript puro: a mesma instalação corre em Windows, Linux e na nuvem. | `package.json` (o h3-js é a biblioteca C da Uber compilada para JavaScript: sem compilar nada na instalação) |
| RNF-T64 | `npm test` corre a API real com PostgreSQL embutido em memória e relógio fixo. | 37 testes |
