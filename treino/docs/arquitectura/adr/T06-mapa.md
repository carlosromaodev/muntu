# ADR-T06 · Mapa: MapLibre com mosaicos OpenStreetMap e estilo MUNTU

**Estado:** aceite · 1 Nov 2026

Ver o detalhe em [mapa.md](../mapa.md).

## Contexto

O desenho mostra mapas em tons de areia, sem o ruído de um mapa genérico: ruas claras, o percurso em laranja,
o atleta como um quadrado, território em cores próprias. Hoje a app desenha um mapa vectorial à mão
(`src/map.tsx`), bonito mas sem ruas reais.

## Opções

| Opção | A favor | Contra |
|---|---|---|
| **MapLibre + mosaicos vectoriais OSM (Protomaps PMTiles) + estilo próprio** | Código aberto; estilo 100 % nosso; um ficheiro de Angola alojado num bucket, sem custo por visita; funciona offline | Gerar e alojar os mosaicos e as fontes |
| Mapbox | Estúdio de estilos excelente | Custo por carregamento; licença |
| Google Maps | Conhecido | Estilização limitada; custo; não parece MUNTU |
| MapTiler / Stadia (OSM gerido) | Rápido de pôr a funcionar | Custo por visita; menos controlo |

## Decisão

- **Motor:** `@maplibre/maplibre-react-native` no iOS e Android (precisa de *development build*, não corre no
  Expo Go) e `maplibre-gl` na web.
- **Dados:** OpenStreetMap no esquema Protomaps (basemap v4), um ficheiro `angola.pmtiles` (Luanda primeiro)
  alojado num bucket com CDN.
- **Estilo:** dois estilos MUNTU, claro (repouso) e escuro (em actividade), em `treino/mapa/`.
- **Expo Go e falhas de rede:** o mapa vectorial actual continua como reserva.

## Consequências

- O território vem da API como GeoJSON e desenha-se por cima com a cor de cada atleta.
- As fontes do mapa têm de ser geradas em PBF a partir da Outfit (ver `mapa.md`).
