# Documentação do MUNTU Treinos

A app desportiva do ecossistema MUNTU: monitorizar, competir, conectar e participar. O MUNTU Ginásio gere o
estabelecimento; o MUNTU Treinos acompanha a pessoa, dentro e fora do ginásio.

Esta documentação descreve **o backend do Treinos** (`treino/backend`), derivado das opções que as 57 telas
da app mostram. A documentação do Ginásio continua em `../../docs`.

## Como está organizada

| Documento | Para quê |
|---|---|
| [requisitos/01-visao-actores-e-ambito.md](requisitos/01-visao-actores-e-ambito.md) | Visão, quem usa, o que fica no Treinos e o que fica no Ginásio, fases |
| [requisitos/02-requisitos-funcionais.md](requisitos/02-requisitos-funcionais.md) | O que o sistema faz, módulo a módulo (RF-T), com o ecrã de origem e o estado |
| [requisitos/03-requisitos-nao-funcionais.md](requisitos/03-requisitos-nao-funcionais.md) | Privacidade, segurança, desempenho, sem rede, GPS, tempo real (RNF-T) |
| [requisitos/04-regras-de-negocio.md](requisitos/04-regras-de-negocio.md) | As regras que o servidor faz cumprir (RN-T): território, competições, pontos, avisos |
| [requisitos/05-glossario.md](requisitos/05-glossario.md) | Termos do domínio |
| [requisitos/06-questoes-em-aberto.md](requisitos/06-questoes-em-aberto.md) | Decisões por tomar |
| [arquitectura/backend.md](arquitectura/backend.md) | Módulos, dados, API, fluxos e como correr |
| [arquitectura/mapa.md](arquitectura/mapa.md) | O mapa com a identidade do Treinos: estilo, mosaicos, território e privacidade |
| [arquitectura/app-movimento-som.md](arquitectura/app-movimento-som.md) | Responsividade, animação, som e vibração na app |
| [arquitectura/adr/](arquitectura/adr/) | Decisões de arquitectura (ADR-T01 a ADR-T06) |

## Convenções

- **Identificadores.** Têm o sufixo **T** para não se confundirem com os do Ginásio: `RF-T-TER-03` = requisito
  funcional 3 do módulo Território; `RNF-T11`; `RN-T22`. Um requisito retirado fica marcado como *Retirado*.
- **Prioridade (MoSCoW).** **M** obrigatório no MVP · **S** deve ter · **C** pode ter · **W** fica para depois.
- **Fase.** 1 MVP (conta, correr, território, Race, comunidade básica) · 2 competições completas e ginásio ·
  3 eventos, patrocínios e escala.
- **Origem.** O código do ecrã no desenho "MUNTU Treinos" (`A2`, `MO1`, `TE3`, `RC5`…), o mesmo que aparece nos
  comentários de `treino/src/screens`.
- **Estado.** ✅ feito no backend · 🟡 parcial · ⬜ por fazer.
- **Fonte de verdade.** As regras vivem no servidor. A app mostra, mede e pede; o servidor valida e decide.
