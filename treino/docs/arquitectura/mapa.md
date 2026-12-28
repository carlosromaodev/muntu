# O mapa com a identidade do Treinos

O mapa é onde a marca mais se vê: território, percursos, corridas ao vivo. Um mapa genérico (amarelo das
estradas, ícones de lojas, azul vivo da água) apagava a identidade. A decisão está no
[ADR-T06](adr/T06-mapa.md); aqui fica o como.

## O que o mapa mostra (e o que não mostra)

| Mostra | Não mostra |
|---|---|
| Ruas pela largura (hierarquia sem cor), água, parques, edifícios de perto | Lojas, ícones de pontos de interesse, trânsito, relevo |
| Nomes de bairros e ruas em Outfit, maiúsculas espaçadas, cinza | Fronteiras administrativas finas |
| Território de cada atleta na sua cor (o teu mais forte) | A tua zona privada (nunca aparece a ninguém) |
| O teu percurso em laranja, pontas quadradas | Início e fim de outros perto de casa |
| Tu como quadrado laranja com borda papel; o início como quadrado papel | Círculos e pins de mapa genéricos |

Regra de cor da marca: **o laranja é tu, o ao vivo e a meta.** Nada mais no mapa é laranja.

## Dois estilos

Gerados por `treino/mapa/gerar-estilos.mjs` a partir das cores de `src/theme.ts`, validados com o
`@maplibre/maplibre-gl-style-spec`:

| Estilo | Quando | Fundo · ruas · água · parques |
|---|---|---|
| `estilo-claro.json` | Repouso (Início, Território, resumos) | areia `#ebe6d6` · papel `#fbfaf7`/`#f6f2e6` · `#d9d4c4` · `#dfe3cf` |
| `estilo-escuro.json` | Em actividade (correr, fechar o círculo, Race ao vivo) | `#2a2926` · `#57534c`/`#45423d` · grafite `#1d1c1a` · `#2f3a30` |

Os estilos já trazem três fontes vazias que a app preenche: `territorio` (GeoJSON da API
`GET /territorio`), `percurso` (a linha da actividade) e `atletas` (posições ao vivo). Assim o desenho do
território e do percurso fica no estilo, num só sítio, e a app só troca os dados.

## Dados do mapa (mosaicos)

1. **Fonte:** OpenStreetMap. Em Luanda, Talatona e Kilamba a cobertura de ruas é boa; vale a pena a equipa
   MUNTU (e a comunidade de corredores) completar passeios e vias pedonais no OSM.
2. **Gerar:** com o Protomaps (`pmtiles extract` sobre o build diário mundial, recortado a Angola), sai um
   ficheiro `angola.pmtiles` (ordem de grandeza: algumas centenas de MB para o país, dezenas para Luanda).
3. **Servir:** num bucket (Cloudflare R2, S3) atrás de CDN, com `pmtiles serve` (ou o Worker do Protomaps)
   a expor `https://mapas.muntu.ao/angola/{z}/{x}/{y}.mvt`. Custo fixo, sem contagem por visita.
4. **Fontes do mapa:** gerar os glifos PBF da Outfit (Medium e SemiBold) com `fontnik`/`build_pbf_glyphs`
   e servir em `https://mapas.muntu.ao/fontes/{fontstack}/{range}.pbf`.
5. **Actualizar:** uma vez por mês, junto com a temporada de território.

## Na app

| Plataforma | Biblioteca | Notas |
|---|---|---|
| iOS e Android | `@maplibre/maplibre-react-native` | Precisa de *development build* (`eas build --profile development`); não corre no Expo Go |
| Web mobile | `maplibre-gl` | Com o protocolo `pmtiles` ou o mesmo URL de mosaicos |
| Expo Go, sem rede ou erro | `src/map.tsx` (mapa vectorial actual) | Continua como reserva: mesmas cores, sem ruas reais |

Comportamento:

- **Em repouso** o mapa não roda nem inclina (`pitchEnabled=false`, `rotateEnabled=false`): é um mapa de
  leitura, plano como o desenho.
- **Em actividade** segue o atleta com o norte para cima; zoom 16. A câmara anima com a curva do MUNTU
  (`cubic-bezier(.2,.7,.2,1)`), 600 ms.
- **Território a fechar (TE3):** o percurso desenha-se e o quadrado papel do início fica sempre visível;
  quando faltam menos de 50 m, a vibração `heavy` e o som "fechar" (ver
  [app-movimento-som.md](app-movimento-som.md)).
- **Território conquistado (TE4):** a nova área aparece com um enchimento de 0 a 34 % de opacidade em 800 ms.
- **Mapas offline (fase 3):** descarregar o bairro (célula H3 de resolução 6) com o `OfflineManager` do
  MapLibre antes de uma corrida.

## Território na API

`GET /v1/territorio?lat=-8.917&lng=13.183` devolve um `FeatureCollection` com um `MultiPolygon` por atleta,
já com `cor`, `nome` (como a pessoa escolheu aparecer), `eu` e `km2`. Vai directamente para a fonte
`territorio` do estilo.

## Privacidade no mapa

- A zona privada (500 m) nunca sai da API e nunca é conquistável: no mapa, é um buraco no território do
  próprio, sem nada que diga porquê.
- Percursos de outras pessoas chegam já sem os pontos da zona privada delas.
- O feed e o cartão partilhado usam o mesmo percurso cortado.
