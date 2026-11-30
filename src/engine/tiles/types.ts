export type SegType = 'city' | 'road' | 'field' | 'monastery' | 'garden' | 'river';

export interface SegmentDef {
  type: SegType;
  /** Puntos de borde (0..11) que ocupa este segmento. Monasterio y jardín: []. */
  points: number[];
  /** Escudo / estandarte (ciudades). */
  shield?: boolean;
  /** Para campos: índices de los segmentos de ciudad de esta loseta que toca. */
  adjCities?: number[];
  /** Expansiones futuras. */
  inn?: boolean;
  cathedral?: boolean;
  goods?: 'wine' | 'grain' | 'cloth';
}

export interface TileDef {
  /** Identificador único, por ejemplo "base.E" o "base.E.jardin". */
  id: string;
  /** Módulo / expansión al que pertenece. */
  expansion: string;
  /** Letra de referencia (A–X en el juego base). */
  letter: string;
  count: number;
  segments: SegmentDef[];
  /** Descripción corta en castellano. */
  name: string;
}

/** Tipo de borde de un lado, derivado de los segmentos. */
export type EdgeType = 'city' | 'road' | 'field' | 'river';
