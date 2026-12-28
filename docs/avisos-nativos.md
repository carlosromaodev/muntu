# Central de notificações do MUNTU Ginásio

## Teste no Expo Go

Abrir `exp://<IP_LOCAL>:8090` na rede local do MateBook. Esta é a app em `apps/ios-android`. Na primeira abertura, esperar pela receção e tocar em «Vamos começar». Recarregar no Expo Go se estiver aberta uma versão anterior.

O login existente escolhe um perfil pelo prefixo de um número de nove dígitos e aceita uma senha de teste com pelo menos seis caracteres. Não introduzir credenciais pessoais.

| Perfil de exemplo | Número | Entrada |
| --- | --- | --- |
| Dono | 927 220 001 | Sino ou Equipa → Enviar aviso |
| Membro | 923 481 220 | Sino no ecrã de acesso |
| Recepção | 924 310 115 | Sino ou Avisos após a passagem de turno |
| Finanças | 925 700 410 | Sino ou Avisos |
| PT | 926 118 902 | Sino ou Avisos |
| Director técnico | 928 330 210 | Sino ou Avisos |

1. Entrar como dono e abrir o sino. Escolher «Enviar aviso», o grupo Membros e a ligação «Ver o meu plano». Escrever uma mensagem e tocar em «Simular envio».
2. Terminar sessão e entrar como membro no mesmo processo do Expo Go. Confirmar o contador, filtrar «Por ler», abrir a mensagem, marcar como lida e seguir para o plano.
3. Voltar ao dono e confirmar a leitura em Enviados. Testar também «Toda a equipa». Só a recepção, finanças, PT e direcção técnica recebem esse envio. Os membros e a direcção têm destinatários próprios.
4. Abrir outro perfil e verificar que as leituras são independentes. Puxar a lista para atualizar ou usar «Marcar todos como lidos». O filtro «Por ler» apresenta um estado vazio quando não há pendentes.

A demonstração identifica-se nos ecrãs. Há uma conta simulada por perfil. Os exemplos de equipa conservam as mensagens pré-existentes. Para o membro e o dono há exemplos derivados de actividades publicadas e aprovações. As leituras e os envios da demonstração só vivem na memória do processo. Recarregar a app reinicia-os. Não há SMS, push ou envio para outras pessoas.

## Integração real e bloqueio

Em `packages/shared/src/mobile/screens/auth.tsx`, a função de entrada usa `LOGIN_ROLE`, um temporizador e `signIn(role)`. O estado de `packages/shared/src/store/useMuntu.ts` só identifica o papel. Não há pedido a `POST /v1/auth/entrar`, escolha de organização autenticada, token de acesso nem renovação de sessão na app. O cliente de avisos não transmite o telefone, a senha, o perfil ou dados de exemplo como prova de identidade.

O servidor já possui autenticação. Para ativar a central fora da demonstração, a camada de sessão da app precisará de iniciar e gerir a sessão real, confirmar os perfis da organização e fornecer ao cliente uma origem HTTPS de confiança terminada em `/v1`. Após ativar o perfil autenticado, ligar `bindNotices(apiClient(apiV1, obterTokenDaSessao))`. Desligar com `bindNotices(null)` ao sair ou trocar de conta e voltar a ligar após a seleção de outra organização ou perfil. A mudança de papel limpa o estado. O cliente exige Bearer e nunca recorre à demonstração após uma falha da API. A demonstração só é selecionada em desenvolvimento. Sem sessão, uma compilação de produção comunica a indisponibilidade.

A migração `backend/src/db/migrations/0002_avisos.ts` cria avisos, entregas e estado de leitura com isolamento por organização e utilizador. O servidor verifica vínculo e perfil em cada operação. As entregas são determinadas no envio. Os membros precisam de uma conta associada. Uma conta com dois perfis da equipa recebe uma entrega por perfil e conta uma vez nas estatísticas do remetente. A nova função DT, distinta de gerente, permite acesso aos próprios avisos e identidade sem ampliar permissões operacionais. Só o dono pode convidar um DT e enviar avisos.

| Método e rota sob /v1 | Resultado |
| --- | --- |
| POST /avisos | Cria o aviso para o destino e devolve contagens. Apenas dono |
| GET /avisos/enviados | Histórico do remetente autenticado. Apenas dono |
| GET /avisos?perfil=pt | Lista e número de não lidos |
| GET /avisos/:id?perfil=pt | Detalhe da entrega |
| PATCH /avisos/:id/lido?perfil=pt | Regista a primeira leitura de forma idempotente |
| PATCH /avisos/lidos?perfil=pt | Marca as entregas por ler desse utilizador e perfil |

O corpo do envio tem `destino`, `texto` de 1 a 1000 caracteres, `prioridade` normal ou urgente e `contexto` opcional. Os únicos contextos são entradas para recepção, cobranças para finanças, agenda para PT, casos para DT, plano e actividades para membros, aprovações para o dono. O envio colectivo não leva ligações. Não se aceitam URLs livres.

## Verificação e limites

- Tipos em `packages/shared`, `apps/ios-android` e no backend sem erros.
- 54 testes do backend em 8 suítes, incluindo seis de avisos. NestJS, Fastify e PGlite em memória. Migração aplicada apenas nessa base descartável.
- `node tools/test-avisos.cjs` testa o modelo local, os seis perfis, a contagem, os sete destinos, a mudança de sessão, as respostas tardias, a indisponibilidade e os componentes TSX com navegação simulada.
- `node tools/test-avisos.cjs backend/.notice-tests-01` também testa o cliente contra a aplicação Fastify, com autenticação de teste e uma base isolada. A ligação HTTP é injetada no processo de teste.
- Manifesto e pacotes Android do Expo Go e completo em 8090 com HTTP 200. Os pacotes contêm sino, lista, detalhe, envio, turno DT, indicador de atualização, marca e imagens da loja.
- A migração e o novo código do servidor não foram instalados numa instância real. `backend/dist` mantém a compilação anterior. Não foi feita publicação nem teste físico no Samsung ou iPhone. Falta validar visualmente a disposição dos cabeçalhos, gestos, leitor de ecrã e o fluxo com autenticação real.
- As rotas nativas da central podem ser geradas isoladamente com `node tools/gen-routes.mjs --notificacoes`. Os ficheiros originais e a versão final do código ficam fora do projeto em `~/.local/state/muntu-ginasio/snapshots`. A base de dados, credenciais, dependências e o MUNTU RUN ficam excluídos.
