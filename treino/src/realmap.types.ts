import type { StyleProp, ViewStyle } from 'react-native';
import type { LL } from './lib/geo';

export type TerritoryFC = {
  type: 'FeatureCollection';
  features: { type: 'Feature'; properties: { atletaId: string; nome: string; cor: string; eu: boolean; km2: number }; geometry: { type: 'MultiPolygon'; coordinates: number[][][][] } }[];
};
export type RealMapProps = {
  height?: number;
  style?: StyleProp<ViewStyle>;
  /** Grafite em actividade; areia em repouso. */
  dark?: boolean;
  center?: LL;
  /** Zoom inicial (13 bairro, 16 rua). */
  zoom?: number;
  /** A câmara segue este ponto (actividade). */
  follow?: LL | null;
  /** Permite centrar de novo no mesmo ponto sem reconstruir o mapa. */
  recenterKey?: number;
  /** Espaço ocupado por uma superfície flutuante inferior; mantém o ponto geográfico. */
  bottomPadding?: number;
  /** O teu percurso, em laranja. */
  route?: LL[];
  /** Outros percursos (cinza ou cor do atleta). */
  routes?: { coords: LL[]; color: string }[];
  places?: {id:string;label:string;tag:string;color:string;pos:LL;selected?:boolean}[];
  onPlace?:(id:string)=>void;
  peers?: {id:string;nome:string;pos:LL;demo?:boolean;world?:boolean;color?:string}[];
  onPeer?:(id:string)=>void;
  start?: LL | null;
  me?: LL | null;
  /** Marcador circular com halo, próprio do mapa de início. */
  positionDot?: boolean;
  territory?: TerritoryFC | null;
  /** Mostra os nomes no centro das zonas (apenas nas demonstrações que pedem rótulos). */
  territoryLabels?: boolean;
  /** Enquadra estes pontos. */
  fit?: LL[];
  interactive?: boolean;
  onRegion?: (c: LL) => void;
};


/** Converte o MultiPolygon GeoJSON ([lng, lat]) em anéis {latitude, longitude}. */
export function polygonsOf(t: TerritoryFC | null | undefined) {
  const out: { key: string; outer: LL[]; holes: LL[][]; color: string; me: boolean }[] = [];
  for (const f of t?.features ?? []) {
    f.geometry.coordinates.forEach((poly, i) => {
      const [outer, ...holes] = poly.map((ring) => ring.map(([lng, lat]) => ({ latitude: lat!, longitude: lng! })));
      if (outer) out.push({ key: `${f.properties.atletaId}-${i}`, outer, holes, color: f.properties.cor, me: f.properties.eu });
    });
  }
  return out;
}
