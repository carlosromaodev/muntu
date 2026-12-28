/**
 * Migração 0006 · o que as telas do desenho (3 Nov 2026) pedem a mais.
 *
 *  - gyms.lat / gyms.lng / gyms.area: A6 mostra a distância de cada ginásio e filtra por cidade.
 */
export default `
ALTER TABLE gyms ADD COLUMN lat double precision;
ALTER TABLE gyms ADD COLUMN lng double precision;
ALTER TABLE gyms ADD COLUMN area text;
`;
