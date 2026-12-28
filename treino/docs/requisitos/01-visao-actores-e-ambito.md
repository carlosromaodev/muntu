# 1. Visão, actores e âmbito

## Visão

"Cada quilómetro conta, e conta para alguém." O Treinos transforma o treino de cada pessoa em algo que se
vê evoluir (monitorizar), em jogo (competir e território), em grupo (comunidade) e em benefício real
(recompensas), sem expor a casa nem a saúde de ninguém.

## Princípios que guiam os requisitos

1. **Privado por omissão.** Actividades só para amigos, zona privada de 500 m ligada, saúde nunca sai do
   telefone sem a pessoa pedir, patrocinadores só vêem totais.
2. **Justo.** Cada competição tem regras que o servidor verifica: GPS validado, troços impossíveis fora,
   rankings de evolução para quem não é o mais rápido, Gym vs Gym relativo ao tamanho.
3. **Funciona com rede fraca.** Gravar, contar séries e ler a máquina funcionam sem rede; tudo sincroniza
   depois sem duplicar.
4. **Calmo.** No máximo 3 avisos por dia, silêncio à noite, sem mudanças de território entre as 22:00 e as 05:00.
5. **Um só MUNTU.** O mesmo número de telefone é a mesma pessoa no Ginásio e no Treinos.

## Actores

| Actor | O que faz no Treinos |
|---|---|
| **Atleta** | Grava actividades, compete, conquista território, segue amigos, troca pontos. É o utilizador da app. |
| **Organizador** | Um atleta que cria uma corrida, uma estafeta ou um grupo. Não é um perfil à parte. |
| **Gestor de grupo** | Dono ou admin de um grupo: aprova pedidos de entrada e vê o código de convite. |
| **Personal trainer (PT)** | Está no MUNTU Ginásio. Faz o plano, recebe as sugestões do treinador digital e valida a Arena. |
| **Ginásio** | Sistema MUNTU Ginásio: identifica o membro pelo número, fornece plano e máquinas. |
| **Parceiro / patrocinador** | Oferece recompensas ou patrocina uma corrida. Recebe só números agregados. |
| **Equipa MUNTU** | Revê actividades marcadas (48 h), exclui zonas perigosas do território, gere o catálogo. |

## O que fica onde

| No Treinos | No Ginásio |
|---|---|
| Conta desportiva, perfil, privacidade, zona privada | Membros, planos pagos, pagamentos, facturas, acessos |
| Actividades com GPS, marcas, evolução | Plano do PT, máquinas e os QR das máquinas |
| Território, Race, Shadow, estafeta, Chase, rankings | Arena (sala, horário, validação pelo treinador) |
| Feed, amigos, grupos, convites | Avisos à equipa, gestão do ginásio |
| Pontos, conquistas, catálogo e trocas | Recompensas do próprio ginásio (aula grátis, desconto) entram no catálogo |

As duas APIs falam por uma porta com token de serviço ([ADR-T05](../arquitectura/adr/T05-ligacao-ao-ginasio.md)).
O Treinos nunca lê a base de dados do Ginásio.

## Fases

| Fase | Inclui |
|---|---|
| **1 · MVP** | Conta por SMS, perfil e privacidade, gravar actividades, evolução, território, Race assíncrona, Shadow, feed, seguir, convites, grupos, pontos e catálogo, avisos. **Está feito no backend.** |
| **2 · Competições e ginásio** | Estafeta e Chase completos (ao vivo), rankings, Gym vs Gym, ligação real ao Ginásio (plano, máquinas, sugestões ao PT), Arena, revisão de actividades pela equipa MUNTU, envio de push e SMS. |
| **3 · Eventos e escala** | Corridas patrocinadas, eventos da cidade e parceiros, mapas offline, PostGIS e Redis quando o volume pedir. |
