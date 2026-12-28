# Movimento, som e vibração na app

A regra: **a app mexe-se quando alguma coisa acontece, não para se mostrar.** Cada animação, som ou
vibração responde a um facto (tocaste, completaste um km, mudou a fase, fechaste o círculo). Nada pisca,
nada salta em ciclo, nada toca ao navegar.

## Movimento

Tudo usa a curva do MUNTU, `cubic-bezier(.2,.7,.2,1)`, sem molas (`src/motion.ts`).

| Onde | O quê | Duração |
|---|---|---|
| Botões e cartões | encolhem para 97 % (cartões 98,5 %) ao premir | 110 ms |
| Blocos de cada ecrã | aparecem e sobem 18 px, em cascata de 80 ms | 500 ms |
| Números grandes (`Big`) | **contam de 0 até ao valor** na primeira vez que aparecem (0,28 km², 2 480 pontos) | 700 ms |
| Interruptores e selectores | o botão desliza | 200 ms |
| Barras e anel | enchem até ao valor | 600 a 800 ms |
| Km completo (corrida) | a faixa do parcial fica laranja 4 s com o tempo do km | 500 ms a entrar |
| Terminar | anel à volta do botão enche em 2 s; ao largar volta atrás | 2 s |
| Território conquistado | a área nova enche de 0 a 34 % de opacidade | 800 ms |

O que **não** se anima: tempos que mudam a cada segundo (5:01, 29:12), listas a fazer scroll, a troca
de separadores (só o traço laranja desliza). Com "reduzir movimento" ligado no telemóvel, as entradas e a
contagem desligam-se e os números aparecem logo com o valor final.

## Som

Cinco sons curtos (0,1 a 0,7 s), gerados por `tools/gen-sons.mjs` em `assets/sons/`, tocados com o
`expo-audio` (`src/sound.ts`). Tons puros com ataque e fim suaves, para não cansar numa hora de treino.

| Som | Quando | Volume |
|---|---|---|
| `tick` | 3, 2, 1 no fim de cada fase do temporizador | 50 % |
| `go` | começa uma fase do temporizador | 70 % |
| `km` | cada km completo numa corrida | 70 % |
| `sucesso` | círculo fechado, actividade terminada, troca de pontos | 80 % |
| `aviso` | ficaste atrás da sombra (Shadow) | 70 % |

- **Nunca ao tocar em botões ou navegar.**
- A música da pessoa não pára: baixa um instante (*duck*) e volta.
- No iPhone respeita o botão de silêncio.
- Desliga-se em **Perfil · Som e vibração · Sons**.
- Falta tocar com o ecrã bloqueado (modo de fundo de áudio no `app.json`, junto com a localização em fundo).

## Voz

A voz fala nos momentos em que a pessoa não pode olhar para o ecrã. Liga-se e desliga-se em
**Perfil · Som e vibração · Voz**, onde também se ouve e corrige como se diz o nome.

| Onde | O que diz | Tipo |
|---|---|---|
| Começar a gravar | "Vamos lá, Ana. Bom treino!" | pessoal |
| Cada km | "Quilómetro 3." "Ritmo de 5 e 10 por quilómetro." "Mais rápido que o anterior." | números |
| Pausa e retoma | "Pausa." "Continuamos." | fixa |
| GPS fraco (no máximo a cada 3 min) | "Perdi o sinal do GPS. Continua, eu guardo o percurso." | fixa |
| Fim | "Terminaste, Ana!" "5,2 quilómetros em 28 minutos." e, se houver, "Novo recorde, Ana!" | pessoal + números |
| Shadow | no km, "Estás 8 segundos à frente da tua sombra"; ao mudar, "A sombra apanhou-te" / "Passaste a sombra!" | números |
| Race | "Subiste para segundo lugar!", "O João passou-te", "Últimos quinhentos metros!", resultado | números + nome do outro |
| Território | "Faltam 100 metros para fechares o círculo", "Círculo fechado!", "Território conquistado, Ana!" | |
| Temporizador | "Três, dois, um" (troca o tick), "Trabalho!", "Descanso. Ronda 5 de 8. A seguir: burpees.", "Última ronda!", "Treino feito, Ana!" | |
| Força | "Série 3 feita." | números |
| Estafeta, troca de pontos, boas-vindas (uma vez) | "É a tua vez, Ana!", "Trocaste 500 pontos", "Olá, Ana. Bem-vinda ao MUNTU." | pessoal |

Nunca ao navegar, em botões, listas, erros ou avisos push.

**Como funciona** (`src/voice.ts` na app, `backend/src/voice` na API):

1. A app pede pela chave e pelos valores: `say([{ chave: 'km', vars: { n: 3 } }, { chave: 'ritmo', vars: paceVars(310) }])`.
2. A API monta o texto sempre em português (`VOICE_LANGUAGE=pt`; o catálogo também tem en, fr e es para `device`), com o primeiro nome
   (ou como se diz, `users.voice_name`) e o género do perfil (sem género usa formas neutras). Os valores são
   arredondados (ritmo a 5 s, distância a 100 m, tempos longos ao minuto) para frases quase iguais partilharem
   o mesmo áudio. Cada frase tem 1 a 4 variantes e a app não repete a mesma duas vezes seguidas.
3. A chave do áudio é o hash de provedor, voz, modelo, língua, expressão e texto (`voice_clips`). Se já existe,
   devolve-o; se não, pede ao primeiro provedor de `VOICE_PROVIDERS` que responder e guarda-o para sempre.
   O mesmo texto nunca se paga duas vezes, venha de quem vier: o "Quilómetro 3" gerado para a Ana serve o Rui.
4. A app guarda o texto e o ficheiro no telemóvel. Antes de cada actividade descarrega o pacote dela
   (`runPack`, `timerPack`), por isso durante a corrida toca sem rede e sem atraso.
5. Sem áudio (sem chave, sem créditos, quota do dia esgotada, provedor em baixo) fala a voz do telemóvel
   (`expo-speech`) com o mesmo texto.

Não é preciso ter milhares de áudios prontos à partida: cada frase gera-se a primeira vez que alguém precisa
dela. Para a primeira corrida de cada pessoa não esperar, `node dist/src/voice/pregen.js` (na pasta backend)
pré-gera as cerca de 330 frases comuns por língua (fixas, km 1 a 42, ritmos, sombra, posições, rondas). As frases pessoais (com o nome) geram-se uma vez por nome.

Expressões: cada frase tem uma (animado, calmo, firme, caloroso). Com o `eleven_v3` vão como tags no texto
(`[excited] Novo recorde, Ana!`); nos outros modelos, pela estabilidade e estilo da voz.

Sotaque: a voz pt é escolhida ao arrancar a API, se `ELEVENLABS_VOICE_PT` estiver vazio: procura na Voice Library
do ElevenLabs uma voz angolana; sem nenhuma, uma de África lusófona; e por fim português europeu, o mais próximo
do de Angola (as do Brasil ficam de fora). Junta-a à conta e guarda em `VOICE_CACHE_DIR/voz-pt.json`. A voz do
telemóvel, de reserva, usa pt-PT. As frases usam "tu" e algumas expressões de Luanda ("bué de bom", "bora lá").

Provedores: interface `VoiceProvider` (`describe` + `synthesize`). Hoje há o ElevenLabs; outro (Azure, Google,
OpenAI) entra com uma classe nova e o nome em `VOICE_PROVIDERS`. A chave fica só no backend.

## Vibração

`expo-haptics`, só no telemóvel (`haptic()` em `src/motion.ts`).

| Tipo | Quando |
|---|---|
| leve (`tap`) | botões de acção, terminar (ao começar a premir), 3-2-1 do temporizador |
| selecção (`select`) | interruptores, selectores, separadores, + e − das cargas |
| `success` | km completo, círculo fechado, actividade terminada, recompensa trocada, série registada |
| `warn` | ficaste atrás da sombra, pontos insuficientes |
| `heavy` | muda a fase do temporizador, pausa |

Não vibram: linhas de lista, cartões e o botão de voltar (navegar não é um acontecimento). Desliga-se em
**Perfil · Som e vibração · Vibração**.

## Responsividade

`src/responsive.ts`. O desenho é para 390 × 844.

- **Ecrãs pequenos** (iPhone SE, Android de 5"): os números enormes das actividades (distância 140,
  temporizador 120, Shadow 120, Race e território 96, anel 220) encolhem até 72 %, para os controlos
  caberem sem scroll. O texto normal fica igual e segue o tamanho de letra do sistema.
- **Ecrãs grandes** (tablet, web de computador): a app fica numa coluna de 520 px ao centro, com
  grafite à volta, como no desenho. Os números grandes crescem até 110 %.
- A intro e o carrossel usam o tamanho da coluna, não o da janela.
