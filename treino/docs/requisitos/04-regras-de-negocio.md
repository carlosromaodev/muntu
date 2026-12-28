# 4. Regras de negócio

As regras que o servidor faz cumprir. Os números estão no código num só sítio (indicado em cada bloco), para
mudar uma regra mudar uma linha e o teste correspondente.

## Conta e perfil

| ID | Regra | Onde |
|---|---|---|
| RN-T01 | O código de entrada tem 6 números, vale 10 minutos e só se usa uma vez. Reenviar só depois de 60 s; no máximo 5 pedidos por hora e 5 tentativas por código. | `auth.service.ts` (`OTP`) |
| RN-T02 | O número de telefone identifica a pessoa em todo o MUNTU. Se o número estiver inscrito num ginásio MUNTU, a app propõe ligar; a pessoa pode dizer "Agora não". | A3, A6 |
| RN-T03 | A cor do território é uma das 8 do guia de marca. Duas pessoas podem ter a mesma cor; no mapa distinguem-se pelo nome. | `profile.service.ts` (`COLORS`) |
| RN-T04 | Objectivo semanal entre 2 e 7 dias com actividade ("5+" guarda-se como 5). | `profile.controller.ts` |

## Actividades e marcas

| ID | Regra | Onde |
|---|---|---|
| RN-T05 | **Troços impossíveis.** Numa janela de 30 s, acima de 25 km/h a correr, 12 km/h a caminhar ou 70 km/h de bicicleta, o troço fica marcado. A actividade fica "em revisão": conta para a sequência de semanas, mas não para rankings, território, competições nem pontos, até ser validada. | `domain/geo.ts` (`MAX_KMH`) |
| RN-T06 | **Marcas pessoais.** Contam 1, 5, 10, 21,1 e 42,2 km, no melhor troço contínuo de uma corrida válida. Só é oficial com ritmo cardíaco (relógio ou cinta); sem FC fica guardada como não oficial. Marcas declaradas no registo nunca são oficiais. | `activities.service.ts`, `geo.ts` (`bestEfforts`) |
| RN-T07 | **Semanas seguidas.** Uma semana conta se o número de dias com actividade atingir o objectivo. A semana em curso só soma quando cumpre, e nunca quebra a sequência antes de acabar. | `domain/rules.ts` (`weekStreak`) |
| RN-T08 | Uma revisão pedida é respondida pela equipa MUNTU em 48 h. Se o troço for validado, a actividade passa a contar para tudo (com efeito na data em que foi feita). | FU14 (decisão: fase 2) |
| RN-T09 | O fim de uma actividade não pode estar mais de 5 minutos no futuro; o fim é sempre depois do início. | `activities.service.ts` |

## Privacidade

| ID | Regra | Onde |
|---|---|---|
| RN-T10 | Por omissão: actividades para amigos, nome nos rankings, localização ao vivo e espectadores ligados (só nas competições em que entra), zona privada ligada. | `people.ts` |
| RN-T11 | **Quem vê uma actividade.** Todos; seguidores (quem me segue); amigos (seguimo-nos os dois); só eu. A visibilidade fica a que estava escolhida quando a actividade foi gravada. | `people.ts` (`canSee`) |
| RN-T12 | **Zona privada.** Os pontos a menos de 500 m da morada nunca aparecem a outras pessoas, e as células de território dentro dela não se conquistam. | `geo.ts` (`trimPrivate`), `territory.ts` |
| RN-T13 | O ginásio vê treinos e cargas e corridas e território só se a pessoa deixar; saúde e localização nunca por omissão. Cada opção desliga-se a qualquer momento. | `people.ts` (`GYM_SHARE_DEFAULTS`) |
| RN-T14 | Nome nos rankings: nome, iniciais ("C. B.") ou "Atleta". A própria pessoa vê sempre "(tu)". | `people.ts` (`rankingName`) |

## Território

O mapa está dividido em células hexagonais H3 de resolução 11 (~2 100 m², ~25 m de lado). Um círculo fechado
é o conjunto de células dentro dele. Ver [ADR-T03](../arquitectura/adr/T03-territorio-h3.md).

| ID | Regra | Onde |
|---|---|---|
| RN-T20 | **Fechar.** O fim do percurso tem de ficar a menos de 50 m do início. | `domain/territory.ts` (`TERRITORY`) |
| RN-T21 | **Tamanho.** Perímetro mínimo de 800 m; área máxima de 1 km² por círculo. Acima de 1 km² o círculo não conta (não se corta). | idem |
| RN-T22 | **Por cima de outro.** Quem fecha um círculo por cima do de outra pessoa fica com a parte em comum. O resto continua do dono anterior, que é avisado. | `territory.service.ts` |
| RN-T23 | **Temporada.** O território conta por mês civil (hora de Luanda). No dia 1 o mapa recomeça; o histórico fica. | `luandaMonth` |
| RN-T24 | **Só a pé.** Se houver uma janela de 30 s acima de 20 km/h, o percurso não conquista. | `TERRITORY.maxKmh` |
| RN-T25 | **À noite não.** Entre as 22:00 e as 05:00 (Luanda) o território não muda. Conta a hora de fim. | `TERRITORY.lockFrom/lockTo` |
| RN-T26 | **Zonas que não contam.** Vias rápidas, vias sem passeio e zonas perigosas, marcadas pela equipa MUNTU (`excluded_cells`). As células nessas zonas ficam de fora. | `territory.service.ts` |
| RN-T27 | **Bairro.** As classificações contam por bairro (célula H3 de resolução 6, ~36 km², ex.: Talatona), escolhido pelo centro do círculo. | `TERRITORY.zoneRes` |
| RN-T28 | Ginásios no território: soma da área dos membros ligados a esse ginásio. | `leaderboard` |

## Competições

| ID | Regra | Onde |
|---|---|---|
| RN-T30 | **Race assíncrona.** Corre-se quando se quer dentro da janela (no máximo 14 dias), em qualquer cidade. Conta a corrida que **começou** dentro da janela. | `races.service.ts` |
| RN-T31 | **Uma tentativa.** A primeira actividade submetida fica; não se troca. Tem de ser corrida, válida (sem troços em revisão) e ter pelo menos a distância da prova. O tempo é o do início da actividade até passar a distância. | idem (`attempt`) |
| RN-T32 | **Categorias.** Geral, feminino, masculino, idade ("40+": quem faz 40 ou mais no ano da prova) e amigos. | `rules.ts` (`inCategory`) |
| RN-T33 | **Vagas.** Com vagas definidas, a inscrição fecha quando enche. Corridas de grupo são só para membros activos do grupo. | `enroll` |
| RN-T34 | **Race Moments.** Calculados pelos tempos acumulados a cada km de todos os que terminaram: ultrapassagem (subiu de posição), recuperação (voltou à melhor posição depois de perder), aproximação (a menos de 60 s de quem vai à frente e a encurtar nos últimos 2 km) e recorde. | `rules.ts` (`raceMoments`) |
| RN-T35 | **Ao vivo.** Vai à frente quem leva mais distância. A diferença em segundos usa o ritmo de quem vem atrás. Só aparece a outros quem tem "espectadores" ligado; só envia posição quem tem "localização ao vivo" ligada. | `live.hub.ts`, `races.service.ts` |
| RN-T36 | **Estafeta.** Conta a distância válida de corrida e caminhada dos membros feita entre o início e o prazo. De 2 a 12 membros. A vez é do primeiro, pela ordem das etapas, que ainda não contribuiu. | `relays.service.ts` |
| RN-T37 | **Pontos de uma competição.** Completar uma Race dá +150 uma vez por corrida. Cumprir a meta de uma estafeta dá +180 a quem contribuiu. | `races.service.ts`, `relays.service.ts` |

## Chase, rankings e Gym vs Gym

| ID | Regra | Onde |
|---|---|---|
| RN-T40 | **Rankings.** Do mês civil, entre amigos (e eu) ou entre os membros activos de um grupo. Tempo: melhor marca oficial do mês. Consistência: dias com actividade. Evolução: melhoria da melhor marca do mês sobre a melhor até ao mês anterior (ou sobre a primeira do mês), em %. Equipa: km em estafetas. | `challenges.service.ts` |
| RN-T41 | **Chase.** Quem tem a previsão mais rápida persegue. A previsão usa a marca mais próxima da distância com a fórmula de Riegel (T₂ = T₁ × (D₂/D₁)^1,06). A vantagem justa é a diferença das previsões; a hipótese de cada opção supõe variação normal de 3 % no tempo de cada um. | `rules.ts` (`chaseSuggestion`) |
| RN-T50 | **Gym vs Gym.** Pontuação de 0 a 100: membros activos a participar 30 %, consistência 25 %, melhorias 20 %, metas colectivas 15 %, eventos 10 %. Tudo relativo ao número de membros: cada membro conta igual, rápido ou devagar. | `rules.ts` (`gymScore`) |
| RN-T51 | **Divisões.** A: mais de 800 membros; B: 300 a 800; C: menos de 300. | `rules.ts` (`division`) |

## Pontos e recompensas

| ID | Regra | Onde |
|---|---|---|
| RN-T60 | Tabela: semana com 3 actividades +120; melhorar uma marca +200; completar um desafio +150; meta da equipa +180; conquistar território +100; convite aceite +50. | `rules.ts` (`POINTS`) |
| RN-T61 | Cada facto dá pontos uma só vez (ex.: a semana pela data de segunda-feira; o território pela actividade). | `points_ledger` único |
| RN-T62 | **Limite diário.** Só as actividades que começam dentro das primeiras 2 h de treino do dia dão pontos. "Mais de 2 h de treino por dia não dá pontos extra." | `DAILY_POINTS_CAP_S` |
| RN-T63 | **Nível.** Conta os pontos ganhos (as trocas não baixam o nível). Níveis em 0, 100, 300, 600, 1 000, 1 500, 2 000, 2 800, 3 700, 4 800… | `rules.ts` (`LEVELS`) |
| RN-T64 | **Troca.** Só com saldo suficiente; o código (R-XXXXXX) vale 30 dias. Recompensas de ginásio só para os membros ligados a esse ginásio. | `rewards.service.ts` |
| RN-T65 | **Stock.** Se a recompensa tem stock, cada troca tira uma unidade; com 0 fica "esgotado". | idem |
| RN-T66 | Os parceiros pagam pelos benefícios trocados, não pela informação de ninguém. | RW3 |

## Avisos

| ID | Regra | Onde |
|---|---|---|
| RN-T70 | **Máximo 3 por dia.** A partir do quarto push do dia, o aviso vai para o resumo das 20:00 (ou das 20:00 do dia seguinte, se já passou). Avisos de segurança passam o limite. | `rules.ts` (`decideDelivery`) |
| RN-T71 | **Silêncio 22:00–06:00.** Um aviso nesse período sai às 06:00. Nem os de segurança quebram o silêncio. | idem |
| RN-T72 | As duas opções vêm ligadas e cada pessoa pode desligá-las. | `NOTIFY_DEFAULTS` |
| RN-T73 | Lembrete da Race às 08:00 do dia em que fecha, só para quem ainda não correu. | `races.service.ts` (`enroll`) |

## Comunidade

| ID | Regra | Onde |
|---|---|---|
| RN-T45 | **Entrada num grupo.** Pública: entra já. Com aprovação: fica pendente até um dono ou admin aprovar (com o código de convite entra já). Só convite: só com o código. | `social.service.ts` |
| RN-T46 | **Convite pessoal.** Quem entra com o código fica amigo de quem convidou (seguem-se os dois). Cada pessoa só usa um convite. Quem convidou ganha +50 por cada pessoa. | idem |
| RN-T47 | Um aplauso por pessoa e por actividade; só em actividades que posso ver. | idem |
