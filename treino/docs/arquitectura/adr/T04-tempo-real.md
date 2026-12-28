# ADR-T04 · Ao vivo com Server-Sent Events

**Estado:** aceite · 1 Nov 2026

## Contexto

Race ao vivo (RL1): cada participante envia a posição; quem corre e quem assiste vê a classificação e recebe
incentivos. O tráfego é quase todo do servidor para a app; a app envia uma posição a cada 5–10 s.

## Opções

| Opção | A favor | Contra |
|---|---|---|
| **SSE para receber + POST para enviar** | HTTP normal: passa em proxies e redes móveis, reconecta sozinho, sem bibliotecas | Só servidor → cliente (chega) |
| WebSockets | Dois sentidos | Mais peças (heartbeats, reconexão, proxies); não precisamos de dois sentidos |
| Consultar de X em X segundos | O mais simples | Mais tráfego e bateria; atraso |
| Serviço gerido (Ably, Pusher) | Escala sem esforço | Custo por mensagem e mais um fornecedor |

## Decisão

`POST /corridas/:id/ao-vivo` recebe a posição; `GET /corridas/:id/ao-vivo/fluxo` é um fluxo SSE com eventos
`posicoes` e `incentivo`. O estado está num `LiveHub` em memória.

## Consequências

- Uma instância chega para milhares de ligações. Com várias instâncias, o `LiveHub` passa a publicar em Redis
  (pub/sub) e a guardar as posições num hash com expiração; os serviços não mudam.
- No React Native o SSE usa `react-native-sse` (ou `fetch` com leitura do corpo); na web, `EventSource` com
  `?token=`, porque não envia cabeçalhos.
