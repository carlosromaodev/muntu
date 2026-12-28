# API do MUNTU RUN

NestJS 11 + Fastify, PostgreSQL (PGlite embutido em desenvolvimento e nos testes), Drizzle, zod e H3.
Porta 3100, prefixo `/v1`.

```bash
npm install
npm test        # PostgreSQL embutido em memória e relógio fixo
npm run dev     # http://localhost:3100/v1/saude
```

No Windows: `..\backend-instalar.cmd` e `..\backend-arrancar.cmd`. Variáveis em `.env.example`.

Requisitos, regras de negócio e arquitectura: [`../docs`](../docs/README.md).

## Contrato de corrida

- `POST /actividades` e `POST /actividades/lote` aceitam exclusivamente `desporto: "corrida"`. O lote é validado antes da primeira escrita. O identificador continua a ser gerado pela aplicação e permite repetir a sincronização em segurança.
- `GET /actividades` inclui `recorde` para marcas oficiais. `GET /evolucao` inclui `corridasSemana`. A contagem da meta semanal em `/eu/inicio` continua a representar dias distintos com corrida.
- `GET/POST /temporizadores` e `DELETE /temporizadores/:id` usam intervalos do tipo `livre`, sem lista de exercícios. Os intervalos têm nome, duração do esforço, recuperação e número de rondas.
- Os grupos usam `corrida` ou `trail`. O feed permite `amigos` e `grupos`, o território classifica atletas e o catálogo contém apenas parceiros.
- A autenticação e os identificadores técnicos são compatíveis com as sessões existentes. O serviço não consulta nem associa contas de ginásio.

As consultas de leitura usam `src/db/running.ts` para separar as modalidades antes das somas, classificações e limites. Não há migração destrutiva nem conversão dos dados antigos. Os saldos e movimentos já registados mantêm-se. Os testes de `test/running.test.ts` usam uma base em memória com dados mistos.

## Voz (ElevenLabs e outros)

Módulo `src/voice`: catálogo de frases (`catalog.ts`, pt, en, fr, es), provedores atrás de uma interface
(`providers.ts`, hoje ElevenLabs) e cache persistente (`voice_clips` + ficheiros em `VOICE_CACHE_DIR`).

| Endpoint | O quê |
|---|---|
| `POST /v1/voz/falas` | `{ lingua, falas: [{ chave, v?, vars? }] }` → texto e endereço do áudio de cada frase (gera só o que falta) |
| `GET /v1/voz/audio/:id.mp3` | o áudio (público, imutável) |
| `GET/PUT /v1/voz/nome` | como se diz o nome da pessoa, só para a voz |
| `GET /v1/voz/estado` | provedores activos e frases |

Variáveis no `.env`: `ELEVENLABS_API_KEY` (obrigatória para gerar), `ELEVENLABS_MODEL`, `ELEVENLABS_VOICE_ID`
e `ELEVENLABS_VOICE_PT/EN/FR/ES`, `VOICE_PROVIDERS`, `VOICE_DAILY_PERSONAL`, `VOICE_DAILY_TOTAL` (ver `.env.example`).
Pré-gerar as frases comuns: `node dist/src/voice/pregen.js [pt en fr es]`.

## Carteira, desafios, grupos e conta (desenho de 3 Nov 2026)

| Módulo | Endpoints principais |
|---|---|
| `src/wallet` | `GET /carteira`, `GET /carteira/movimentos/:id`, `POST /pagamentos/orcamento`, `POST /pagamentos`, `GET /pagamentos/:id`, `POST /pagamentos/:id/cancelar`, `POST /pagamentos/notificacao` (gateway, assinada), `POST /carteira/levantar` + `/:id/confirmar`, `GET/POST/DELETE /eu/metodos…`, `GET/PUT /eu/bi` |
| `src/challenges` | `POST /desafios`, `GET /desafios/abertos`, `GET /organizar`, `POST /salas/:id/enviar · link · convidar-sms · pedir · lembrar · avisar · adiar · cancelar · resultado · resultados/publicar · contestacoes`, `GET /salas/:id/painel · inscritos · dinheiro(.csv) · ocorrencias · resultados`, `POST /contestacoes/:id/decisao`, `GET /convites/d/:codigo` e `GET /d/:codigo` (página web) |
| `src/groups` | `GET /grupos/explorar`, `GET /grupos/:id/pagina`, `PATCH /grupos/:id`, `POST /grupos/:id/pedir · convidar · cobrancas · delegar`, `GET/PATCH /grupos/:id/pessoas…`, `/funcoes`, `/modulos`, `/regulamento`, `/caixa(.csv)`, `/quota`, `GET /cobrancas/:id` e `POST /cobrancas/:id/lembrar · fechar · estado · devolver/:atleta` |
| `src/moderation` | `POST/DELETE /bloqueios/:atleta`, `POST /denuncias`, `GET /grupos/:id/denuncias`, `POST /denuncias/:id/decisao` |
| `src/posts` | `POST /media`, `GET /media/:ficheiro`, `POST/GET /publicacoes`, `GET/DELETE /publicacoes/:id`, aplausos; comentários em `/conversas/pub:<id>/mensagens` |
| `src/profile` (conta) | `PUT /eu/termos`, `GET /eu/definicoes`, `/eu/emergencia`, `/eu/preferencias`, `PATCH /eu/mensagens`, `GET/POST /eu/apagar`, `GET /eu/dados`, `PUT /eu/media-kit`, `GET /atletas/:id/perfil · seguidores · grupos · media-kit`, `GET /avisos?categoria=` |

Regras do dinheiro: taxa de 10% nas bolsas, 1,5% nas cobranças do grupo (paga pelo grupo), 0,5% no
levantamento para IBAN; 200 000 Kz por mês sem BI validado; prémios cativos 24 h e enquanto houver
contestação aberta; cancelar devolve tudo sem taxa; sair a menos de 24 h devolve metade.

**Pagamentos** (`PAGAMENTOS_MODO` no `.env`): `simulado` por omissão em desenvolvimento (o Express aprova
ao fim de `PAGAMENTOS_ATRASO_S` segundos; números acabados em `0000` recusam por saldo insuficiente);
`gateway` envia para `PAGAMENTOS_GATEWAY_URL` e espera a confirmação assinada com `PAGAMENTOS_SEGREDO`;
`desligado` (omissão em produção) deixa só a carteira. O adaptador do gateway é genérico: falta ligá-lo
ao contrato real (EMIS/agregador) quando existir. O BI fica validado logo em desenvolvimento; em produção
fica "pendente" até a equipa MUNTU o confirmar.

`npm run seed` acrescenta às contas de exemplo 50 000 Kz na carteira e o grupo de Talatona com quota,
horários e regulamento, também numa base já criada antes.
