import { haversine } from './geo.js';

/**
 * Bairros e cidades para dar nome a uma posição ("Luanda · Talatona" no CR1, "14.º em Talatona" no N3)
 * sem serviço de mapas: o centro conhecido mais perto, até 6 km; depois disso só a cidade.
 */
const PLACES: { cidade: string; zona: string | null; lat: number; lng: number }[] = [
  { cidade: 'Luanda', zona: 'Talatona', lat: -8.917, lng: 13.183 },
  { cidade: 'Luanda', zona: 'Kilamba', lat: -8.997, lng: 13.273 },
  { cidade: 'Luanda', zona: 'Marginal', lat: -8.812, lng: 13.234 },
  { cidade: 'Luanda', zona: 'Ilha', lat: -8.792, lng: 13.218 },
  { cidade: 'Luanda', zona: 'Morro Bento', lat: -8.896, lng: 13.196 },
  { cidade: 'Luanda', zona: 'Benfica', lat: -8.95, lng: 13.164 },
  { cidade: 'Luanda', zona: 'Miramar', lat: -8.805, lng: 13.223 },
  { cidade: 'Luanda', zona: 'Alvalade', lat: -8.833, lng: 13.24 },
  { cidade: 'Luanda', zona: 'Camama', lat: -8.937, lng: 13.233 },
  { cidade: 'Luanda', zona: 'Maianga', lat: -8.826, lng: 13.226 },
  { cidade: 'Luanda', zona: 'Viana', lat: -8.903, lng: 13.374 },
  { cidade: 'Luanda', zona: 'Cacuaco', lat: -8.777, lng: 13.371 },
  { cidade: 'Luanda', zona: 'Cazenga', lat: -8.822, lng: 13.293 },
  { cidade: 'Luanda', zona: 'Zango', lat: -8.97, lng: 13.42 },
  { cidade: 'Benguela', zona: null, lat: -12.578, lng: 13.405 },
  { cidade: 'Lobito', zona: null, lat: -12.364, lng: 13.536 },
  { cidade: 'Huambo', zona: null, lat: -12.776, lng: 15.739 },
  { cidade: 'Lubango', zona: null, lat: -14.917, lng: 13.493 },
  { cidade: 'Cabinda', zona: null, lat: -5.55, lng: 12.2 },
  { cidade: 'Malanje', zona: null, lat: -9.541, lng: 16.341 },
];

export function placeAt(lat: number, lng: number) {
  let best = PLACES[0]!;
  let d = Infinity;
  for (const p of PLACES) {
    const m = haversine(lat, lng, p.lat, p.lng);
    if (m < d) [best, d] = [p, m];
  }
  return { cidade: best.cidade, zona: best.zona && d <= 6000 ? best.zona : null };
}
