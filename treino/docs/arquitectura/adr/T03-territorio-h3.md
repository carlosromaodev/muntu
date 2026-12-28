# ADR-T03 · Território em células H3

**Estado:** aceite · 1 Nov 2026

## Contexto

As regras do território (TE1 a TE9) pedem: transformar um percurso fechado numa área, saber de quem é cada
parte do mapa, dar a parte em comum a quem fecha por cima, somar áreas por pessoa, por ginásio e por bairro,
excluir vias rápidas e a zona privada. Tudo isto acontece a cada corrida, em transacção.

## Opções

| Opção | A favor | Contra |
|---|---|---|
| **Grelha H3 (resolução 11, ~2 100 m²)** | Cada célula é uma linha com dono: sobreposição = trocar o dono; área = somar; ranking = `GROUP BY`; exclusões = lista de células. Funciona em PGlite, testável, rápido | A borda do círculo fica "em hexágonos" (~25 m); um círculo de 1 km² tem ~480 células |
| Polígonos com PostGIS (`ST_Difference`, `ST_Union`) | Contornos exactos | Polígonos partidos a cada sobreposição, difíceis de manter consistentes; não corre em PGlite; testes mais lentos e frágeis |
| Grelha quadrada própria | Simples | Distorção com a latitude; reinventar o que o H3 já faz |

## Decisão

Células H3 de resolução 11 por temporada (`territory_cells`, chave primária temporada + célula). O bairro das
classificações é a célula-mãe de resolução 6 (~36 km²). A biblioteca é `h3-js` (a mesma corre na app, se
quisermos mostrar a área prevista antes de terminar).

Regras em `src/domain/territory.ts`: fechar a menos de 50 m, perímetro ≥ 800 m, área ≤ 1 km², nada acima de
20 km/h, nada entre as 22:00 e as 05:00, sem zona privada nem células excluídas.

## Consequências

- O mapa recebe GeoJSON (MultiPolygon por atleta) gerado das células; a app desenha com a cor de cada um.
- A borda em hexágonos de 25 m não se nota ao nível de um bairro e combina com a linguagem geométrica da marca.
- Mudar o tamanho das células é mudar uma constante e recomeçar a temporada seguinte.
