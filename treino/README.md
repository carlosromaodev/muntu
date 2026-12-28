# MUNTU Treinos

A app desportiva do ecossistema MUNTU: monitorizar, competir, conectar e participar.
O MUNTU Ginásio gere o estabelecimento; o MUNTU Treinos acompanha a pessoa, dentro e fora do ginásio.

Só mobile (iOS, Android e web mobile), feita com a mesma stack do MUNTU: Expo SDK 58, Expo Router,
React Native 0.88, Reanimated 4, react-native-svg, zustand, expo-haptics, expo-audio e a fonte Outfit.

A referência visual são os desenhos `MUNTU Treinos.html` e `MUNTU Treinos Guia de Marca.dc.html`.

## Pasta isolada

Esta pasta não faz parte dos workspaces do MUNTU (`apps/*` e `packages/*`) e não importa nada de
`packages/shared`. Para não instalar tudo outra vez, usa as mesmas versões já instaladas em
`../node_modules`; o `metro.config.js` aponta o Metro para lá. As dependências que o MUNTU não tem ficam em
`treino/node_modules`: `expo-audio` (sons), `expo-location` (GPS), `expo-notifications` (lembretes),
`react-native-maps` (mapa no telemóvel), `leaflet` (mapa na web), `@react-native-async-storage/async-storage`
(sessão e actividades por enviar), `expo-clipboard` e `qrcode-generator` (convites). Todas funcionam no Expo Go.

## Arrancar no Windows

Depois de o MUNTU estar instalado (`scripts\instalar.cmd` na pasta de cima):

| Ficheiro | O que faz |
|---|---|
| `abrir-web.cmd` | Abre no navegador: http://localhost:8083 |
| `abrir-expo-go.cmd` | Servidor para a app Expo Go (leia o QR com o telemóvel na mesma rede). |
| `backend-instalar.cmd` | Instala a API do Treinos, compila, corre os 37 testes e cria os dados de exemplo (registo em `backend.log`). |
| `backend-arrancar.cmd` | Arranca a API em http://localhost:3100/v1 (PostgreSQL embutido) e mostra o endereço para o telemóvel. |
| `..\scripts\treinos-tudo.cmd` | Arranca a API numa janela e o Expo Go noutra. |

## Testar a sério (sem modo de demonstração)

A app já não tem dados inventados: tudo vem da API. Para testar do registo até cada função:

1. Uma vez: `backend-instalar.cmd`. Depois, sempre: `..\scripts\treinos-tudo.cmd` (ou `backend-arrancar.cmd` e
   `..\scripts\treinos-expo-go.cmd`). Se o Windows perguntar, permita o Node.js em redes privadas: é assim que
   o telemóvel chega à API.
2. Telemóvel e PC na mesma rede Wi-Fi. A app descobre a API sozinha pelo endereço do Expo
   (`http://<IP do PC>:3100/v1`). Se não conseguir (por exemplo com `tunel`), em **Perfil · Servidor** escreve
   o endereço que o `backend-arrancar.cmd` mostra e toca em Testar.
3. **Criar conta:** escreve qualquer número angolano (9 dígitos a começar por 9). Em desenvolvimento não se
   envia SMS: o código aparece no ecrã com o botão "Usar este código". Máximo de 5 códigos por hora por número.
4. **Ginásio de teste:** qualquer número é membro do *Mwangolé Fit* (Talatona), com plano do PT Paulo Manuel.
   Códigos das máquinas: `MW-LP01` (leg press), `MW-CE02`, `MW-PU03`, `MW-SU04`, `MW-RE05`.
5. **Permissões:** no fim do registo a app pede a localização (para gravar com o GPS e mostrar o mapa) e
   as notificações (lembrete diário e avisos). Ler as notificações de outras apps não é possível nem
   necessário, e a app explica isso no ecrã.
6. **Contas de exemplo** (já com corridas, território e marcas em Luanda): `923 100 001` (Ana Domingos) a
   `923 100 012`. Entra com uma delas para ver uma conta cheia; com a tua, segue-as em Comunidade · Procurar.

O que cada função usa: corrida ao vivo com o GPS real (filtra pontos imprecisos, avisa a cada km, guarda sem
rede e envia depois); Race com uma tentativa gravada; Shadow contra a tua melhor marca ou uma corrida de
quem segues; território fechado com o GPS; estafetas, Chase, rankings, Gym vs Gym, grupos, convites com QR,
avisos, privacidade, pontos e troca no catálogo; plano do treinador, séries e cargas por máquina e
temporizadores guardados na conta. Arena e corridas patrocinadas dizem "em breve": dependem do módulo do
ginásio e de parceiros.

Ou, a partir desta pasta:

```bash
../node_modules/.bin/expo start --web --port 8083   # web
../node_modules/.bin/expo export --platform web     # build para dist/
../node_modules/.bin/tsc -p . --noEmit              # verificação de tipos
node tools/gen-routes.mjs                           # volta a gerar app/ a partir do mapa de rotas
```

## Estrutura

```
treino/
├─ app/                 rotas do Expo Router (geradas por tools/gen-routes.mjs, menos os _layout)
│  ├─ index.tsx         A0 · intro animada
│  ├─ boas-vindas.tsx   A1 · carrossel "Tudo num só lugar"
│  ├─ conta/            A2 a A7 · criação de conta em seis passos
│  └─ (tabs)/           Início, Treinar, Competir, Comunidade, Perfil
├─ backend/             API do Treinos: NestJS + PostgreSQL + H3 (ver backend/README.md)
├─ docs/                requisitos funcionais e não funcionais, regras de negócio, arquitectura, ADR
├─ mapa/                estilos MapLibre claro e escuro com a identidade do Treinos
├─ assets/sons/         cinco sons curtos (tools/gen-sons.mjs)
├─ src/
│  ├─ theme.ts          cores (grafite, laranja, terra, areia, papel), cores de dados e de território, tipografia
│  ├─ motion.ts         curva, durações e vibração
│  ├─ sound.ts          sons (expo-audio), com interruptor no Perfil
│  ├─ responsive.ts     escala dos números grandes e coluna central em ecrãs largos
│  ├─ ui.tsx            componentes do desenho: Screen, Btn, Card, Row, KV, Seg, Chips, Toggle, Bar, Spark…
│  ├─ brand.tsx         símbolo, logotipo com a etiqueta TREINOS e ícones (grelha 24, traço 1,6)
│  ├─ map.tsx           mapa de território vectorial e anel de progresso
│  ├─ activity.tsx      controlos de actividade (pausa 96 px, terminar a manter 2 s), relógio, métricas
│  ├─ TabBar.tsx        barra de separadores com o traço laranja a deslizar
│  ├─ store.ts          preferências guardadas (som, vibração, lembrete) e rascunho do registo
│  ├─ lib/              api (sessão e renovação), GPS, permissões, actividades por enviar, formatos
│  ├─ realmap.tsx       mapa real: react-native-maps com mosaicos OpenStreetMap (CARTO); realmap.web.tsx com Leaflet
│  └─ screens/          intro, conta, tabs, monitorizar, treinar, competir, social
└─ tools/gen-routes.mjs mapa de rotas
```

## Intro e movimento

- **A0 · Intro (7 s, como no desenho).** Fundo grafite; um traço laranja dá a volta a um círculo com um
  quadrado papel a marcar o atleta. Quando o círculo fecha (30 %), o telemóvel vibra e o laranja enche o
  ecrã: o território conquistado. Depois o anel do símbolo desenha-se, os oito raios aparecem um a um com
  um pequeno ressalto, as letras M-U-N-T-U sobem e a etiqueta TREINOS entra da esquerda. Aos 90 % passa
  ao A1. Tocar salta a intro.
- **A1.** Quatro cartões que deslizam sozinhos (3,5 s cada, curva `cubic-bezier(.7,0,.2,1)`), cada um com a
  sua animação: barras a respirar, duelo de barras, mapa de território e avatares a flutuar.
- **No resto.** A curva do MUNTU (`cubic-bezier(.2,.7,.2,1)`); blocos que aparecem e sobem 18 px em 500 ms
  com atraso em cascata; botões a 97 % ao premir; selectores e interruptores que deslizam; barras que
  enchem; números Light com algarismos tabulares para não saltarem.
- **Em actividade** o fundo passa a grafite e a barra de separadores desaparece. Terminar exige premir
  2 segundos (um anel enche-se à volta do botão).
- **Números que contam** de 0 até ao valor ao aparecer; **km completo** com faixa laranja, vibração e som;
  sons curtos no temporizador, no Shadow e ao terminar; nada vibra ao navegar em listas. Detalhe em
  [docs/arquitectura/app-movimento-som.md](docs/arquitectura/app-movimento-som.md).
- Respeita "reduzir movimento" no telemóvel. Na web anima sempre, como o MUNTU.
- Usa valores partilhados e `withTiming` em vez de animações de layout, que no Expo Go do iOS são a
  parte mais frágil do Reanimated.

## Telas feitas

Desenho de 3 Nov 2026 (*MUNTU Treinos design updates (3)*, 11 ficheiros, 320 telas), em 233 rotas.

**Novo nesta versão**
- **Motor comum de desafios** (`src/screens/desafiar.tsx`): Jogo → Quem → Onde e quando → Regras do jogo → Entrada → Rever e pagar → Convites (amigos, SMS, link `muntu.ao/d/XXXX` com página web) → Sala → Ao vivo → Resultado. Regras próprias de cada jogo: Corrida (JC1, JC2), Percurso (RC1b, RC1C), Bater a marca (JS1), Foge! (CP1F, FG2–FG4, sorteio FG7S na sala) e Revezamento (DV2–DV4). Desafios abertos perto de ti (LS1) e pedidos para entrar (DS5O). Substitui RC1–RC5, SH4–SH6, DV1, DV5–DV9 e FG1, FG5, FG9.
- **Organizar** (`organizar.tsx`, OR0–OR10): lista, resumo, inscritos, dinheiro (extracto CSV), partida com "pagar por", ao vivo com ocorrências, contestações, resultados provisórios e publicação, avisar todos (com SMS), adiar uma vez, cancelar com devolução.
- **Carteira e pagamentos** (`pay.tsx`, `carteira.tsx`): o mesmo fluxo em todas as telas de pagamento (carteira, Multicaixa Express com aprovação, referência com copiar, caixa do grupo); carregar, levantar com código SMS, recibos, contestar, métodos (Express e IBAN), BI.
- **Grupo** (`grupo2.tsx`): página nova (GR1), quota com desconto por adiantar, cobranças de inscrição, compra em grupo e meta, caixa, membros com filtros, acções do membro, funções e permissões, módulos, regulamento com versões, denúncias, criar grupo em 3 passos, explorar, o teu ginásio (GY1).
- **Perfil** (`perfil2.tsx`): perfil com estatísticas, seguidores, grupos, publicações com foto ou vídeo, perfil de outro atleta com "Tu vs …", desafiar, silenciar, bloquear e denunciar, media kit e proposta de patrocínio, notificações por separador.
- **Definições** (`definicoes.tsx`): termos (aceites no registo), BI, emergência, idioma e unidades, terminar sessão, apagar conta (30 dias para voltar atrás).
- **Desenhar com lápis** (`desenhar.tsx`): partida, pontos, pontos obrigatórios e meta com a mira no centro do mapa; "Sugeridos · Desenhar · Os meus" no passo Onde.
- **Estados**: erro do servidor (EV5), sem rede no Início (EV3), feed vazio (EV1), grupos sem resultados (EV6).
- **Actualizadas**: A2 (aceitar termos, 16 anos), A5 (objectivo, nível, 1 a 7 dias), A8/A14 (criar grupo no fim), N1 (Agenda, Notificações), N3 Competir, N4 Comunidade, CR1 (desenhar), CG8 (pagamento real e cativo), GV14A (pagar pelo grupo com a caixa), CO2A (dorsal à mão), FU9 (dispositivos), PF4 (media kit guardado).

**Por fazer:** o EV4 (GPS fraco antes de correr) não entrou porque `src/screens/monitorizar.tsx` está marcado só de leitura no disco.

Antes desta versão: todas as telas do guia *MUNTU Treinos* (210), em 157 rotas. As rotas vêm de `tools/gen-routes.mjs`
(fases 0 a 3) e de `tools/rotas-novas.json` (as que faltavam); correr `node tools/gen-routes.mjs` depois
de mudar uma delas.

- **Intro e conta:** A0 a A7, ligar ao ginásio (A6b), pagamentos e IBAN (A8b), criar grupo e convidar (A10, A11).
- **Navegação:** N1 a N5. Os hubs levam a todos os modos: Treinar (correr, força, perto de ti, saúde), Competir (Despique, Despique ao vivo, Foge!, Sombra, Grupo vs Grupo, Arena, marcas…), Comunidade (feed, mensagens, eventos, perto de ti) e Perfil (publicações, mensagens, patrocínio, propostas, pagamentos, sincronizar).
- **Correr:** nova corrida (CR1), perto de ti (CR0), percurso (CR2), partilhar (CR5); corrida em grupo com convite, sala de espera, contagem, ao vivo, pausa, chegada, pagar e partilhar (CG0 a CG9).
- **Treinar força:** escolher músculos, exercícios, técnica, série ao vivo com contagem pelo acelerómetro, descanso, feito e partilhar (TT1 a TT7).
- **Grupo:** hub, chat, alerta (premir 3 s), cobrar, caixa, membros e funções, pedidos (GR1 a GR6, FU4, FU5).
- **Perfil e marcas:** publicações, mensagens, comentários, sincronizar, patrocina-me, propostas, acordo, chat da sala, pagamento recebido (PF2 a PF8, FU7, FU13).
- **Jogos:** Race (inscritos, repetição, partilhar), Sombra a dois, Despique ao vivo com passagem da tocha por QR (DV1 a DV19), Foge! com zona, poderes, rasto com atraso e captura por QR (FG1 a FG20), Arena com contagem e validação do treinador (AR2 a AR5), Grupo vs Grupo com convite a grupos, contraproposta, equipa, piloto e copiloto, fiscal, resultados e liga (GV1 a GV27).
- **Território:** mapa, regras, fechar, conquistado, classificação, disputa, o meu território (nome e prémios), cor, histórico, partilhar (TE1 a TE11).
- **Prémios e parceiros:** pontos, histórico, catálogo, cupão, parceiros e troca (RW1 a RW5, MK1, MK2); desafios de marca e painel da marca (DM1, PA1 a PA4); eventos da comunidade com inscritos e check-in por QR (CO1, CO2).

Os modos ao vivo usam as **salas** da API (`/salas`, `/conversas`, ver
[docs/arquitectura/backend.md](docs/arquitectura/backend.md)). Com o desenho novo o dinheiro passa pela
**carteira**: as entradas ficam cativas até ao resultado e os prémios ficam cativos 24 h (prazo das
contestações). Em desenvolvimento os pagamentos são simulados (ver backend/README.md). O canal de voz e a leitura do Apple Saúde/Health Connect
precisam de uma *development build*; no Expo Go essas telas explicam isso.

## Backend e documentação

- [docs/README.md](docs/README.md): requisitos funcionais, não funcionais, regras de negócio, arquitectura e decisões.
- [backend/](backend/README.md): a API, a correr com `backend-instalar.cmd` e `backend-arrancar.cmd`.


## Ligação, SMS e acessos do telemóvel

- **A app chega à API pelo próprio Expo.** O servidor do Expo (Metro) passa `/v1` para a API em `localhost:3100`, por isso o telemóvel só precisa do endereço do QR (mesma rede ou túnel); não é preciso abrir outra porta no Windows. Se a API não estiver a correr, a app diz "A API do Treinos não está a correr no PC".
- **Backend pronto sem internet.** `backend-arrancar.cmd` desempacota `backend\backend-modulos.tgz` na primeira vez e usa o `dist` já compilado. `backend-instalar.cmd` continua a servir para compilar e testar.
- **SMS real (Ombala).** Em `treino\backend\.env`:
  - `OMBALA_TOKEN=` a chave do painel da Ombala (obrigatória para enviar SMS)
  - `OMBALA_REMETENTE=` o nome de remetente aprovado (por omissão `MUNTU`)
  - `OMBALA_API_URL=` só se a Ombala indicar outro endereço (por omissão `https://api.useombala.ao`)
  Com a chave, o código chega por SMS e deixa de aparecer no ecrã. Os números de exemplo 923 100 001 a 923 100 099 nunca recebem SMS e mostram sempre o código.
- **Acessos.** A app pede ao sistema, só no ecrã onde são usados: localização (corridas, território), movimento (passos), notificações, câmara (foto de perfil e QR das máquinas e convites), fotos e contactos (encontrar amigos; só os números saem do telemóvel). Tudo revisto em Perfil · Acessos do telemóvel.
