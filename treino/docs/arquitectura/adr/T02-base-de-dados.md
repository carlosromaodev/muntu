# ADR-T02 · PostgreSQL com Drizzle como SQL tipado

**Estado:** aceite · 1 Nov 2026

## Contexto

Os dados do Treinos são relacionais (pessoas, seguidores, grupos, inscrições) com partes semi-estruturadas
(percursos, preferências) e regras que têm de ser atómicas: dar pontos uma só vez, trocar com saldo e stock,
uma célula de território com um só dono, uma tentativa por corrida.

## Opções

| Opção | A favor | Contra |
|---|---|---|
| **PostgreSQL** | Transacções e bloqueios, JSONB, arrays, triggers, índices parciais; PostGIS e TimescaleDB se for preciso; o Ginásio já usa | Precisa de quem o opere (ou serviço gerido) |
| MongoDB | Percursos como documentos | Pior em transacções entre colecções e em consultas de rankings; segunda base para a equipa |
| Firestore | Tempo real incluído | Consultas de rankings e de território caras e limitadas; preso ao Google |
| PostgreSQL + base de séries temporais para o GPS | Óptimo para milhões de pontos | Cedo demais: um percurso por actividade cabe em JSONB |

## Decisão

PostgreSQL 16+. Em desenvolvimento e testes, PGlite (PostgreSQL compilado para WebAssembly, embutido, sem
instalar nada). As migrações SQL são a fonte de verdade. O Drizzle é usado como **SQL tipado e
parametrizado** (`sql\`…\``): as consultas lêem-se como SQL e os valores vão sempre como parâmetros.

- Percurso em `activities.track` (JSONB `[lat, lng, t, fc?]`). Quando o volume pedir, passa para um
  armazenamento de objectos (S3/R2) com o caminho na tabela.
- Registos que não se alteram (livro de pontos, marcas, conquistas de território) têm um trigger que recusa
  UPDATE e DELETE.

## Consequências

- O Ginásio usa o esquema Drizzle completo; aqui não há `schema.ts`, para não duplicar a migração. Se a equipa
  preferir o construtor de consultas do Drizzle, acrescenta-se o esquema sem mudar a base.
- PostGIS fica disponível mas não é preciso: o território usa H3 ([ADR-T03](T03-territorio-h3.md)).
