/*
 * Estilo MapLibre do MUNTU RUN sobre o OpenFreeMap (OpenStreetMap, esquema OpenMapTiles).
 * Gratuito e sem chave: https://openfreemap.org. Areia e papel em repouso, grafite em actividade.
 */
export const OFM = {
  tiles: 'https://tiles.openfreemap.org/planet',
  glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
};
export const MAP_ATTRIBUTION = '© OpenFreeMap · © OpenStreetMap';
export const LARANJA = '#c8640c';
export const PAPEL = '#fbfaf7';
export const GRAFITE = '#1d1c1a';

const PALETAS = {
  claro: { fundo: '#ebe6d6', agua: '#d6d2c2', parque: '#dfe2cd', edificio: '#e3ded2', rua: '#f6f2e6', principal: PAPEL, borda: '#ddd5bf', caminho: '#d8d2c0', texto: '#6b675f', forte: GRAFITE, halo: '#ebe6d6' },
  escuro: { fundo: '#2a2926', agua: GRAFITE, parque: '#2f3a30', edificio: '#34322f', rua: '#45423d', principal: '#57534c', borda: '#3a3834', caminho: '#4a4741', texto: '#b5b0a5', forte: PAPEL, halo: '#2a2926' },
};

const z = (pares: [number, number][]) => ['interpolate', ['exponential', 1.6], ['zoom'], ...pares.flat()];
const linha = ['==', ['geometry-type'], 'LineString'];
const classe = (...c: string[]) => ['in', ['get', 'class'], ['literal', c]];
const vazio = { type: 'geojson', data: { type: 'FeatureCollection', features: [] } };
const FONTE = ['Noto Sans Regular'];
const FONTE_FORTE = ['Noto Sans Bold'];

export function mapStyle(dark?: boolean, territoryLabels = false) {
  const c = dark ? PALETAS.escuro : PALETAS.claro;
  return {
    version: 8,
    name: `MUNTU RUN · ${dark ? 'escuro' : 'claro'}`,
    glyphs: OFM.glyphs,
    sources: {
      osm: { type: 'vector', url: OFM.tiles },
      territorio: vazio,
      rotas: vazio,
      percurso: vazio,
    },
    layers: [
      { id: 'fundo', type: 'background', paint: { 'background-color': c.fundo } },
      { id: 'verde', type: 'fill', source: 'osm', 'source-layer': 'landcover', filter: classe('grass', 'wood', 'farmland'), paint: { 'fill-color': c.parque, 'fill-opacity': 0.7 } },
      { id: 'parques', type: 'fill', source: 'osm', 'source-layer': 'park', paint: { 'fill-color': c.parque } },
      { id: 'usos', type: 'fill', source: 'osm', 'source-layer': 'landuse', filter: classe('cemetery', 'stadium', 'pitch', 'park'), paint: { 'fill-color': c.parque } },
      { id: 'agua', type: 'fill', source: 'osm', 'source-layer': 'water', paint: { 'fill-color': c.agua } },
      { id: 'edificios', type: 'fill', source: 'osm', 'source-layer': 'building', minzoom: 14, paint: { 'fill-color': c.edificio, 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 14, 0, 15, 1] } },
      // Ruas sem cores de trânsito: a hierarquia vê-se pela largura.
      { id: 'caminhos', type: 'line', source: 'osm', 'source-layer': 'transportation', minzoom: 14, filter: ['all', linha, classe('path', 'track')], paint: { 'line-color': c.caminho, 'line-width': z([[14, 0.6], [18, 2]]), 'line-dasharray': [2, 1] } },
      { id: 'ruas-borda', type: 'line', source: 'osm', 'source-layer': 'transportation', minzoom: 13, filter: ['all', linha, classe('minor', 'service', 'tertiary', 'secondary', 'primary')], layout: { 'line-join': 'miter' }, paint: { 'line-color': c.borda, 'line-width': z([[13, 2], [18, 18]]) } },
      { id: 'ruas', type: 'line', source: 'osm', 'source-layer': 'transportation', minzoom: 11, filter: ['all', linha, classe('minor', 'service')], layout: { 'line-join': 'miter' }, paint: { 'line-color': c.rua, 'line-width': z([[12, 0.5], [18, 14]]) } },
      { id: 'ruas-principais', type: 'line', source: 'osm', 'source-layer': 'transportation', filter: ['all', linha, classe('tertiary', 'secondary', 'primary')], layout: { 'line-join': 'miter' }, paint: { 'line-color': c.principal, 'line-width': z([[9, 0.8], [18, 18]]) } },
      { id: 'vias-rapidas', type: 'line', source: 'osm', 'source-layer': 'transportation', filter: ['all', linha, classe('motorway', 'trunk')], layout: { 'line-join': 'miter' }, paint: { 'line-color': c.principal, 'line-width': z([[7, 1.2], [18, 24]]) } },

      // Território: o teu mais forte, os outros mais leves.
      { id: 'territorio-area', type: 'fill', source: 'territorio', paint: { 'fill-color': ['get', 'cor'], 'fill-opacity': ['case', ['boolean', ['get', 'eu'], false], 0.38, 0.26] } },
      { id: 'territorio-borda', type: 'line', source: 'territorio', layout: { 'line-join': 'miter' }, paint: { 'line-color': ['get', 'cor'], 'line-width': ['case', ['boolean', ['get', 'eu'], false], 2.5, 1.2] } },
      ...(territoryLabels ? [{ id: 'territorio-nomes', type: 'symbol', source: 'territorio', layout: { 'text-field': ['get', 'nome'], 'text-font': FONTE_FORTE, 'text-size': 12, 'text-padding': 3, 'text-max-width': 9 }, paint: { 'text-color': c.forte, 'text-halo-color': c.halo, 'text-halo-width': 2 } }] : []),
      { id: 'rotas', type: 'line', source: 'rotas', layout: { 'line-join': 'miter' }, paint: { 'line-color': ['get', 'cor'], 'line-width': 3 } },
      // O teu percurso: laranja, pontas quadradas.
      { id: 'percurso', type: 'line', source: 'percurso', layout: { 'line-cap': 'square', 'line-join': 'miter' }, paint: { 'line-color': LARANJA, 'line-width': z([[12, 3.5], [18, 6]]) } },

      { id: 'nomes-ruas', type: 'symbol', source: 'osm', 'source-layer': 'transportation_name', minzoom: 15, filter: classe('minor', 'tertiary', 'secondary', 'primary'), layout: { 'symbol-placement': 'line', 'text-field': ['get', 'name'], 'text-font': FONTE, 'text-size': 10, 'text-letter-spacing': 0.1, 'text-transform': 'uppercase' }, paint: { 'text-color': c.texto, 'text-halo-color': c.halo, 'text-halo-width': 1.5 } },
      { id: 'nomes-bairros', type: 'symbol', source: 'osm', 'source-layer': 'place', minzoom: 11, filter: classe('suburb', 'neighbourhood', 'quarter'), layout: { 'text-field': ['get', 'name'], 'text-font': FONTE_FORTE, 'text-size': z([[11, 9.5], [16, 12]]), 'text-letter-spacing': 0.2, 'text-transform': 'uppercase', 'text-max-width': 8 }, paint: { 'text-color': c.texto, 'text-halo-color': c.halo, 'text-halo-width': 1.5 } },
      { id: 'nomes-cidades', type: 'symbol', source: 'osm', 'source-layer': 'place', maxzoom: 12, filter: classe('city', 'town'), layout: { 'text-field': ['get', 'name'], 'text-font': FONTE_FORTE, 'text-size': 13, 'text-letter-spacing': 0.2, 'text-transform': 'uppercase' }, paint: { 'text-color': c.forte, 'text-halo-color': c.halo, 'text-halo-width': 2 } },
    ],
  };
}
