# 2. Requisitos funcionais

Formato: **ID · requisito · prioridade (M/S/C/W) · fase · origem (ecrã) · estado**. As regras que limitam cada
função estão em [04-regras-de-negocio.md](04-regras-de-negocio.md). Os endpoints estão em
[../arquitectura/backend.md](../arquitectura/backend.md#api-v1).

Estado: ✅ feito no backend · 🟡 parcial · ⬜ por fazer.

---

## CON · Conta e entrada

| ID | Requisito | P | F | Origem | Estado |
|---|---|---|---|---|---|
| RF-T-CON-01 | Entrar com o número de telefone (+244, 9 dígitos a começar por 9) e um código de 6 números por SMS. O número não aparece no perfil. | M | 1 | A2, A3 | ✅ |
| RF-T-CON-02 | Reenviar o código só depois de 60 s, com a contagem visível ("Reenviar em 0:42"). | M | 1 | A3 | ✅ |
| RF-T-CON-03 | Criar a conta automaticamente na primeira entrada e indicar se o perfil ainda está por completar. | M | 1 | A2–A7 | ✅ |
| RF-T-CON-04 | Continuar com Google ou Apple (o número é pedido a seguir, para ligar ao Ginásio). | S | 2 | A2 | ⬜ |
| RF-T-CON-05 | Encontrar o ginásio MUNTU onde o número está inscrito e mostrá-lo logo na confirmação ("Encontrámos a tua conta do Mwangolé Fit"). | M | 1 | A3, A6 | ✅ |
| RF-T-CON-06 | Sessão por dispositivo com renovação e terminar sessão. | M | 1 | — | ✅ |

## PER · Perfil desportivo e preferências

| ID | Requisito | P | F | Origem | Estado |
|---|---|---|---|---|---|
| RF-T-PER-01 | Escolher vários interesses entre 8 (correr, ginásio, competir, território, amigos, desafios, Arena, recompensas) e mudá-los depois no Perfil. | M | 1 | A4 | ✅ |
| RF-T-PER-02 | Definir nome no perfil, nível (começar, regular, competitivo) e objectivo semanal (2, 3, 4, 5+ dias). | M | 1 | A5 | ✅ |
| RF-T-PER-03 | Declarar marcas actuais (5 km, 10 km) para equilibrar Chase e Shadow; ficam como não oficiais. | S | 1 | A5 | ✅ |
| RF-T-PER-04 | Escolher a cor do território entre as 8 do guia de marca. | M | 1 | A7 | ✅ |
| RF-T-PER-05 | Indicar sexo e ano de nascimento (opcionais) para as categorias das corridas (Feminino, 40+). | S | 1 | RC3 | ✅ |
| RF-T-PER-06 | Ligar ou não a conta ao ginásio encontrado e escolher o que o ginásio vê: treinos e cargas, corridas e território, saúde e localização. | M | 1 | A6 | ✅ |
| RF-T-PER-07 | Ecrã Início numa só chamada: semana (feitos de objectivo), semanas seguidas, território da temporada, pontos e avisos por ler. | M | 1 | N1 | ✅ |

## PRV · Privacidade e localização

| ID | Requisito | P | F | Origem | Estado |
|---|---|---|---|---|---|
| RF-T-PRV-01 | Escolher quem vê as actividades: todos, seguidores, amigos (por omissão) ou só eu. | M | 1 | FU9 | ✅ |
| RF-T-PRV-02 | Escolher o nome nos rankings: nome, iniciais ou anónimo. | M | 1 | FU9 | ✅ |
| RF-T-PRV-03 | Definir a zona privada (500 m à volta de casa): pontos dentro dela nunca aparecem a outras pessoas nem contam para território. | M | 1 | A7, FU9, TE9 | ✅ |
| RF-T-PRV-04 | Ligar ou desligar a localização ao vivo (só nas competições em que entra) e os espectadores (amigos a seguir a corrida e a mandar incentivos). | M | 1 | FU9 | ✅ |
| RF-T-PRV-05 | Esconder o início e o fim no cartão partilhado. | S | 1 | FU8 | ⬜ (a app gera o cartão; o servidor já devolve o percurso sem a zona privada) |

## ACT · Actividades e monitorização

| ID | Requisito | P | F | Origem | Estado |
|---|---|---|---|---|---|
| RF-T-ACT-01 | Gravar uma actividade (corrida, caminhada, bicicleta, musculação, outro) com percurso GPS, ritmo cardíaco opcional e fonte (telefone, relógio, cinta). | M | 1 | MO1 | ✅ |
| RF-T-ACT-02 | Calcular distância, tempo em movimento (pausa automática), ritmo, parciais por km e FC média. | M | 1 | MO1, MO2 | ✅ |
| RF-T-ACT-03 | Marcar troços impossíveis para o desporto e mostrar o que conta e o que não conta (sequência, rankings, território, recompensas). | M | 1 | FU14 | ✅ |
| RF-T-ACT-04 | Pedir revisão de uma actividade marcada; resposta em 48 h. | M | 1 | FU14 | 🟡 (pedido feito; a decisão da equipa MUNTU é da fase 2) |
| RF-T-ACT-05 | Enviar várias actividades de uma vez depois de estar sem rede, sem duplicar. | M | 1 | EQ1 | ✅ |
| RF-T-ACT-06 | Detectar marcas pessoais (1, 5, 10, 21 e 42 km) em qualquer troço da corrida; oficiais só com GPS válido e ritmo cardíaco. | M | 1 | MO3, MO6, RW2 | ✅ |
| RF-T-ACT-07 | Evolução: km por semana nas últimas 8, comparação com a média, semanas seguidas, distribuição por desporto, marcas. | M | 1 | MO3 | ✅ |
| RF-T-ACT-08 | Percursos sugeridos perto de mim (iluminados, passeio largo, que fecham círculo, planos). | S | 2 | MO4 | ⬜ |
| RF-T-ACT-09 | Dispositivos ligados (relógio GPS, cinta, balança) e sincronização. | S | 2 | MO6 | ⬜ (recebe já a fonte e a FC; ligação a Health Connect / HealthKit é na app) |
| RF-T-ACT-10 | Recuperação (prontidão de 0 a 100) calculada no telefone com sono, FC em repouso e carga; o servidor só a recebe se a pessoa partilhar. | S | 2 | MO7 | ⬜ (decisão: cálculo no telefone, ver RNF-T12) |
| RF-T-ACT-11 | Cartão de resultado para partilhar (quadrado, story, sem mapa). | S | 1 | FU8 | ⬜ (gerado na app) |

## TER · Território

| ID | Requisito | P | F | Origem | Estado |
|---|---|---|---|---|---|
| RF-T-TER-01 | Ao terminar uma corrida ou caminhada que fecha um círculo, conquistar a área dentro dele com a cor da pessoa. | M | 1 | TE3, TE4 | ✅ |
| RF-T-TER-02 | Dizer porque é que um percurso não conquistou (não fechou, perímetro curto, área grande, velocidade, horário, zona que não conta). | M | 1 | MO2, TE2 | ✅ |
| RF-T-TER-03 | Mapa do bairro com o território de cada atleta (contornos e cor), por temporada mensal. | M | 1 | TE1, N1 | ✅ |
| RF-T-TER-04 | Ao conquistar: área, a quem se tirou e quanto, pontos e mudança na classificação ("5.º → 3.º"). | M | 1 | TE4 | ✅ |
| RF-T-TER-05 | Avisar quem perdeu território. | M | 1 | FU10 | ✅ |
| RF-T-TER-06 | Classificação do bairro por atletas e por ginásios (soma dos membros). | M | 1 | TE8 | ✅ (por equipas: ⬜) |
| RF-T-TER-07 | Regras e segurança servidas pela API, para a app mostrar sempre as que valem. | M | 1 | TE2, TE9 | ✅ |
| RF-T-TER-08 | Avisar quando alguém corre dentro do meu território ("O Nelson está a 200 m"). | C | 2 | N1, FU10 | ⬜ (precisa de localização ao vivo fora de competições) |
| RF-T-TER-09 | Histórico do meu território e mudar a cor entre temporadas. | S | 2 | Perfil | ⬜ |

## RACE · Corrida (Race)

| ID | Requisito | P | F | Origem | Estado |
|---|---|---|---|---|---|
| RF-T-RACE-01 | Criar uma corrida assíncrona: nome, distância, janela (abre e fecha), vagas, categorias, opcionalmente só para um grupo. | M | 1 | RC1, RC2 | ✅ |
| RF-T-RACE-02 | Página da corrida: tempo para fechar, inscritos e vagas, já correram, a minha marca na distância, categorias e regras. | M | 1 | RC3 | ✅ |
| RF-T-RACE-03 | Inscrever-me; lembrete às 08:00 do dia em que fecha para quem ainda não correu. | M | 1 | RC4 | ✅ (lembrete na fila de envio) |
| RF-T-RACE-04 | Submeter a tentativa com uma corrida gravada; uma só tentativa. | M | 1 | RC3 | ✅ |
| RF-T-RACE-05 | Classificação por categoria (geral, feminino, 40+, amigos), quantos faltam correr e pontos de controlo contra o 1.º. | M | 1 | RC4 | ✅ |
| RF-T-RACE-06 | Resultado com posição, tempo, recorde e Race Moments (ultrapassagem, recuperação, aproximação, recorde). | M | 1 | RC5 | ✅ |
| RF-T-RACE-07 | Ao vivo: uma barra por participante, posição, distância e diferença em segundos para quem vai à frente. | M | 1 | RL1 | ✅ |
| RF-T-RACE-08 | Incentivos curtos durante a corrida, só para quem aceita espectadores. | S | 1 | RL1 | ✅ |
| RF-T-RACE-09 | Inscrições com aprovação e convites para corridas privadas. | S | 2 | — (em falta no desenho) | ⬜ |

## SHA · Shadow

| ID | Requisito | P | F | Origem | Estado |
|---|---|---|---|---|---|
| RF-T-SHA-01 | Escolher a sombra: o meu melhor, uma corrida minha, ou a de um amigo que a deixa ver. | M | 1 | SH1 | ✅ |
| RF-T-SHA-02 | Série tempo-distância da sombra a cada 50 m, para a app comparar metro a metro sem rede. | M | 1 | SH2 | ✅ |
| RF-T-SHA-03 | Voz a cada 500 m e vibrar quando fica atrás (na app). | S | 1 | SH1, SH2 | ⬜ (app) |
| RF-T-SHA-04 | Resultado: diferença final, venceu ou não, e evolução nas tentativas. | M | 1 | SH3 | ✅ |
| RF-T-SHA-05 | Receber desafios Shadow de amigos. | S | 2 | — (em falta no desenho) | ⬜ |

## EST · Estafeta

| ID | Requisito | P | F | Origem | Estado |
|---|---|---|---|---|---|
| RF-T-EST-01 | Criar uma estafeta: nome, meta em km, prazo, de 2 a 12 membros com ordem de etapas. | M | 2 | ES1 | ✅ |
| RF-T-EST-02 | Progresso da equipa, km em falta, tempo até ao prazo e contribuição de cada um (km, ritmo, %). | M | 2 | ES4 | ✅ |
| RF-T-EST-03 | Saber de quem é a vez ("Estafeta Kanzala · a tua vez"). | S | 2 | N1, FU11 | ✅ |
| RF-T-EST-04 | Incentivar um membro. | S | 2 | ES4 | ✅ |
| RF-T-EST-05 | Classificação entre equipas na mesma estafeta da cidade. | C | 2 | ES4 | ⬜ |
| RF-T-EST-06 | Substituir um membro e redistribuir etapas. | S | 2 | — (em falta no desenho) | ⬜ |

## CHA · Chase

| ID | Requisito | P | F | Origem | Estado |
|---|---|---|---|---|---|
| RF-T-CHA-01 | Escolher adversário e distância (3, 5, 10 km); quem é mais rápido persegue. | M | 2 | CH1 | ✅ |
| RF-T-CHA-02 | Sugerir a vantagem (1, 2, 3 min ou 400 m) com a hipótese de cada um a partir das marcas. | M | 2 | CH1 | ✅ |
| RF-T-CHA-03 | Enviar o desafio, aceitar ou recusar. | M | 2 | CH1 | ✅ |
| RF-T-CHA-04 | Chase ao vivo: distância entre os dois e "apanhado". | S | 2 | — (em falta no desenho) | ⬜ |

## ARE · Arena

| ID | Requisito | P | F | Origem | Estado |
|---|---|---|---|---|---|
| RF-T-ARE-01 | Ver arenas do ginásio a decorrer e as próximas, com vagas. | S | 2 | AR2 | ⬜ (dados vêm do Ginásio) |
| RF-T-ARE-02 | Inscrever-me numa eliminatória; entrar por QR no ecrã da sala ou mostrando o meu ao treinador. | S | 2 | AR2 | ⬜ |
| RF-T-ARE-03 | Resultado validado pelo treinador no Ginásio, que entra nos recordes ("registado pelo PT"). | S | 2 | AR2, RW2 | ⬜ |

## RNK · Rankings e Gym vs Gym

| ID | Requisito | P | F | Origem | Estado |
|---|---|---|---|---|---|
| RF-T-RNK-01 | Rankings do mês por tempo, consistência, evolução e equipa, entre amigos ou num grupo. | M | 2 | RK1 | ✅ |
| RF-T-RNK-02 | "O meu lugar em cada ranking". | S | 2 | RK1 | ⬜ (cada ranking já marca "eu") |
| RF-T-RNK-03 | Gym vs Gym da semana: divisão pelo número de membros, pontuação ponderada, e quantos membros com uma actividade faltam para passar o da frente. | S | 2 | GG1 | ✅ |
| RF-T-RNK-04 | Segmentos (ex.: "Subida da Via AL") com classificação própria. | C | 3 | MO4, FU10 | ⬜ |

## SOC · Comunidade

| ID | Requisito | P | F | Origem | Estado |
|---|---|---|---|---|---|
| RF-T-SOC-01 | Seguir e deixar de seguir; amigos são quem se segue mutuamente. | M | 1 | FU1 | ✅ |
| RF-T-SOC-02 | Perfil de atleta: seguidores, corridas, melhores marcas (se públicas), corridas juntos e grupos em comum. Nunca a localização. | M | 1 | FU1 | ✅ |
| RF-T-SOC-03 | Convidar por QR, código ou link; quem entra fica amigo; contar enviados e aceites. | M | 1 | FU2 | ✅ |
| RF-T-SOC-04 | Criar grupo: nome, tipos (cidade, ginásio, modalidade, interesse), entrada pública, com aprovação ou só convite, ranking interno, membros criam desafios. | M | 1 | FU3 | ✅ |
| RF-T-SOC-05 | Pedidos de entrada e aprovação por quem gere o grupo. | M | 1 | FU3 | ✅ |
| RF-T-SOC-06 | Feed de amigos, grupos e ginásio, com aplausos e destaque de recordes, respeitando a visibilidade de cada um. | M | 1 | FU6 | ✅ |
| RF-T-SOC-07 | Comentários nas actividades. | S | 2 | — (em falta no desenho) | ⬜ |
| RF-T-SOC-08 | Calendário: corridas, estafetas, treinos do grupo, arenas e eventos (semana, mês, lista). | S | 2 | FU11 | ⬜ (as corridas e estafetas já têm datas) |
| RF-T-SOC-09 | Eventos da comunidade e parceiros. | C | 3 | — | ⬜ |

## AVI · Avisos

| ID | Requisito | P | F | Origem | Estado |
|---|---|---|---|---|---|
| RF-T-AVI-01 | Lista de avisos na app, com lidos e por ler. | M | 1 | FU10 | ✅ |
| RF-T-AVI-02 | Preferências: máximo 3 por dia (o resto num resumo às 20:00) e silêncio das 22:00 às 06:00. | M | 1 | FU10 | ✅ |
| RF-T-AVI-03 | Enviar push e SMS a partir da fila, com repetição. | M | 2 | — | ⬜ (a fila `outbox` está pronta) |

## REC · Pontos, níveis e recompensas

| ID | Requisito | P | F | Origem | Estado |
|---|---|---|---|---|---|
| RF-T-REC-01 | Pontos por: semana com 3 actividades (+120), melhorar uma marca (+200), completar um desafio (+150), ajudar a equipa numa meta (+180), conquistar território (+100), convite aceite (+50). | M | 1 | RW1 | ✅ |
| RF-T-REC-02 | Nível e quanto falta para o seguinte. | M | 1 | RW1 | ✅ |
| RF-T-REC-03 | Catálogo do meu ginásio e dos parceiros, com custo e stock. | M | 1 | RW3 | ✅ |
| RF-T-REC-04 | Trocar pontos por um código válido 30 dias, para mostrar na recepção ou na loja. | M | 1 | RW3 | ✅ |
| RF-T-REC-05 | Conquistas: quadrados com número (nunca medalhas), por categoria, e a próxima. | M | 1 | RW2 | ✅ (11 das 48 do desenho) |
| RF-T-REC-06 | Corridas patrocinadas: meta colectiva da cidade, inscrição grátis, prémio ao terminar, ofertas da marca opcionais. | S | 3 | PA1 | ⬜ |

## GIN · Treino no ginásio (ligação ao MUNTU Ginásio)

| ID | Requisito | P | F | Origem | Estado |
|---|---|---|---|---|---|
| RF-T-GIN-01 | Ver o plano do PT da semana (feitos, hoje, por fazer). | M | 2 | TR4 | 🟡 (porta pronta; o Ginásio tem de expor o plano) |
| RF-T-GIN-02 | Treinador digital: sugerir ajustes ao plano; ao aceitar, a sugestão vai para o PT, que pode recusar. | S | 2 | TR5 | 🟡 (envio pronto; a sugestão é calculada na app nesta fase) |
| RF-T-GIN-03 | Ler o QR da máquina e ver como se usa, músculos, posição e erros comuns. Funciona sem rede. | M | 2 | EQ1, EQ2 | 🟡 (porta pronta) |
| RF-T-GIN-04 | Registar séries e cargas, retomar a sessão de ontem, evolução da carga por exercício. | M | 1 | EQ3, EQ4 | ✅ |
| RF-T-GIN-05 | Temporizadores (Tabata, EMOM, HIIT, descanso) e os meus temporizadores guardados. | S | 1 | TR1, TR2 | ✅ (os guardados; a contagem é na app) |
| RF-T-GIN-06 | Biblioteca de exercícios (420) com pesquisa e filtros. | S | 2 | TR3 | ⬜ |
