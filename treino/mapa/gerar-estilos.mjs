// Gera os estilos MapLibre do MUNTU Treinos (claro e escuro) a partir das cores da marca.
// Uso: node gerar-estilos.mjs  →  estilo-claro.json e estilo-escuro.json
// Dados: OpenStreetMap no esquema Protomaps basemap v4 (camadas earth, water, landuse, roads, buildings, places).
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));

/** Cores do guia de marca (src/theme.ts). Sem tons novos: o mapa é areia, papel e grafite. */
const PALETAS = {
  claro: {
    fundo: '#ebe6d6', // areia
    agua: '#d9d4c4',
    parque: '#dfe3cf',
    edificio: '#e4e0d6',
    rua: '#f6f2e6',
    ruaPrincipal: '#fbfaf7', // papel
    ruaBorda: '#e0d9c5',
    caminho: '#e4e0d6',
    texto: '#6b675f',
    textoForte: '#1d1c1a',
    halo: '#ebe6d6',
  },
  escuro: {
    fundo: '#2a2926',
    agua: '#1d1c1a', // grafite
    parque: '#2f3a30',
    edificio: '#34322f',
    rua: '#45423d',
    ruaPrincipal: '#57534c',
    ruaBorda: '#3a3834',
    caminho: '#3a3834',
    texto: '#b5b0a5',
    textoForte: '#fbfaf7',
    halo: '#2a2926',
  },
};
const LARANJA = '#c8640c';
const PAPEL = '#fbfaf7';
const GRAFITE = '#1d1c1a';

const z = (pares) => ['interpolate', ['exponential', 1.6], ['zoom'], ...pares.flat()];
const vazio = { type: 'geojson', data: { type: 'FeatureCollection', features: [] } };

function estilo(nome, c) {
  return {
    version: 8,
    name: `MUNTU Treinos · ${nome}`,
    metadata: { 'muntu:versao': 1, 'muntu:fonte': 'OpenStreetMap (Protomaps basemap v4)' },
    // Servidos pelo nosso CDN: `pmtiles serve` (ou o ficheiro .pmtiles com o protocolo pmtiles://).
    glyphs: 'https://mapas.muntu.ao/fontes/{fontstack}/{range}.pbf',
    sources: {
      osm: {
        type: 'vector',
        tiles: ['https://mapas.muntu.ao/angola/{z}/{x}/{y}.mvt'],
        minzoom: 0,
        maxzoom: 15,
        attribution: '© OpenStreetMap',
      },
      // A app preenche estas fontes com setData / ShapeSource.
      territorio: vazio,
      percurso: vazio,
      atletas: vazio,
    },
    layers: [
      { id: 'fundo', type: 'background', paint: { 'background-color': c.fundo } },
      { id: 'parques', type: 'fill', source: 'osm', 'source-layer': 'landuse', filter: ['in', ['get', 'kind'], ['literal', ['park', 'forest', 'wood', 'grass', 'garden', 'pitch', 'golf_course', 'cemetery']]], paint: { 'fill-color': c.parque } },
      { id: 'agua', type: 'fill', source: 'osm', 'source-layer': 'water', paint: { 'fill-color': c.agua } },
      { id: 'edificios', type: 'fill', source: 'osm', 'source-layer': 'buildings', minzoom: 15, paint: { 'fill-color': c.edificio, 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 15, 0, 16, 1] } },
      // Ruas: sem cores de trânsito; a hierarquia vê-se pela largura.
      { id: 'caminhos', type: 'line', source: 'osm', 'source-layer': 'roads', minzoom: 14, filter: ['==', ['get', 'kind'], 'path'], paint: { 'line-color': c.caminho, 'line-width': z([[14, 0.5], [18, 2]]), 'line-dasharray': [2, 1] } },
      { id: 'ruas-borda', type: 'line', source: 'osm', 'source-layer': 'roads', minzoom: 13, filter: ['in', ['get', 'kind'], ['literal', ['minor_road', 'major_road']]], layout: { 'line-cap': 'butt', 'line-join': 'miter' }, paint: { 'line-color': c.ruaBorda, 'line-width': z([[13, 2], [18, 18]]) } },
      { id: 'ruas', type: 'line', source: 'osm', 'source-layer': 'roads', filter: ['==', ['get', 'kind'], 'minor_road'], layout: { 'line-cap': 'butt', 'line-join': 'miter' }, paint: { 'line-color': c.rua, 'line-width': z([[12, 0.5], [18, 14]]) } },
      { id: 'ruas-principais', type: 'line', source: 'osm', 'source-layer': 'roads', filter: ['==', ['get', 'kind'], 'major_road'], layout: { 'line-cap': 'butt', 'line-join': 'miter' }, paint: { 'line-color': c.ruaPrincipal, 'line-width': z([[10, 1], [18, 18]]) } },
      // Vias rápidas: o território não conta nelas (RN-T26). Mais largas e com a borda à vista.
      { id: 'vias-rapidas', type: 'line', source: 'osm', 'source-layer': 'roads', filter: ['==', ['get', 'kind'], 'highway'], layout: { 'line-cap': 'butt', 'line-join': 'miter' }, paint: { 'line-color': c.ruaPrincipal, 'line-width': z([[8, 1.5], [18, 24]]) } },

      // Território (RN-T22): o teu a cheio com traço mais grosso, os outros mais leves.
      { id: 'territorio-area', type: 'fill', source: 'territorio', paint: { 'fill-color': ['get', 'cor'], 'fill-opacity': ['case', ['boolean', ['get', 'eu'], false], 0.34, 0.24] } },
      { id: 'territorio-borda', type: 'line', source: 'territorio', layout: { 'line-join': 'miter' }, paint: { 'line-color': ['get', 'cor'], 'line-width': ['case', ['boolean', ['get', 'eu'], false], 3, 2] } },

      // Percurso: laranja, pontas quadradas (a marca é geométrica, sem pontas redondas).
      { id: 'percurso', type: 'line', source: 'percurso', layout: { 'line-cap': 'square', 'line-join': 'miter' }, paint: { 'line-color': LARANJA, 'line-width': z([[12, 3], [18, 6]]) } },

      // Nomes de bairros e ruas: Outfit em maiúsculas espaçadas, discretos.
      { id: 'nomes-ruas', type: 'symbol', source: 'osm', 'source-layer': 'roads', minzoom: 15, filter: ['in', ['get', 'kind'], ['literal', ['major_road', 'minor_road']]], layout: { 'symbol-placement': 'line', 'text-field': ['get', 'name'], 'text-font': ['Outfit Medium'], 'text-size': 10, 'text-letter-spacing': 0.12, 'text-transform': 'uppercase' }, paint: { 'text-color': c.texto, 'text-halo-color': c.halo, 'text-halo-width': 1.5 } },
      { id: 'nomes-bairros', type: 'symbol', source: 'osm', 'source-layer': 'places', filter: ['in', ['get', 'kind'], ['literal', ['neighbourhood', 'locality', 'suburb']]], layout: { 'text-field': ['get', 'name'], 'text-font': ['Outfit SemiBold'], 'text-size': z([[11, 10], [16, 13]]), 'text-letter-spacing': 0.22, 'text-transform': 'uppercase', 'text-max-width': 8 }, paint: { 'text-color': c.texto, 'text-halo-color': c.halo, 'text-halo-width': 1.5 } },
      { id: 'nomes-cidades', type: 'symbol', source: 'osm', 'source-layer': 'places', filter: ['==', ['get', 'kind'], 'locality'], maxzoom: 11, layout: { 'text-field': ['get', 'name'], 'text-font': ['Outfit SemiBold'], 'text-size': 13, 'text-letter-spacing': 0.22, 'text-transform': 'uppercase' }, paint: { 'text-color': c.textoForte, 'text-halo-color': c.halo, 'text-halo-width': 2 } },

      // Atletas: o próprio é um quadrado laranja com borda papel; os outros, quadrado na sua cor.
      // (Os quadrados reais são marcadores da app; esta camada é a reserva quando há muitos.)
      { id: 'atletas', type: 'circle', source: 'atletas', paint: { 'circle-radius': ['case', ['boolean', ['get', 'eu'], false], 8, 6], 'circle-color': ['coalesce', ['get', 'cor'], LARANJA], 'circle-stroke-color': PAPEL, 'circle-stroke-width': 3, 'circle-pitch-alignment': 'map' } },
    ],
  };
}

for (const [nome, cores] of Object.entries(PALETAS)) {
  const file = join(here, `estilo-${nome}.json`);
  writeFileSync(file, JSON.stringify(estilo(nome, cores), null, 2) + '\n');
  console.log('escrito', file);
}
// Cores usadas pela app para o início do percurso e a zona privada (não são camadas do estilo).
export const MARCADORES = { eu: LARANJA, inicio: { claro: PAPEL, escuro: GRAFITE } };
