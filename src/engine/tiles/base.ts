import type { SegmentDef, TileDef } from './types';

/**
 * Juego base: 72 losetas (A–X). Cantidades confirmadas con la tabla de
 * distribución de WikiCarpedia (edición C2/C3).
 *
 * Puntos de borde (ver geometry.ts):
 *   N = 0 1 2   E = 3 4 5   S = 6 7 8   O = 9 10 11
 * Orientación canónica: la ciudad, si hay, mira al Norte.
 *
 * Los jardines (para el Abad) aparecen en 1 copia de E, H, I, M, N, R, U y V.
 */

const Np = [0, 1, 2];
const Ep = [3, 4, 5];
const Sp = [6, 7, 8];
const Wp = [9, 10, 11];

const city = (points: number[], shield = false): SegmentDef =>
  shield ? { type: 'city', points, shield: true } : { type: 'city', points };
const road = (...points: number[]): SegmentDef => ({ type: 'road', points });
const field = (points: number[], adjCities: number[] = []): SegmentDef =>
  adjCities.length ? { type: 'field', points, adjCities } : { type: 'field', points };
const monastery = (): SegmentDef => ({ type: 'monastery', points: [] });
const garden = (): SegmentDef => ({ type: 'garden', points: [] });

interface Spec {
  letter: string;
  name: string;
  count: number;
  /** Cuántas de esas copias tienen jardín. */
  gardens?: number;
  segments: SegmentDef[];
}

const specs: Spec[] = [
  { letter: 'A', name: 'Monasterio con camino', count: 2,
    segments: [monastery(), road(7), field([0, 1, 2, 3, 4, 5, 6, 8, 9, 10, 11])] },
  { letter: 'B', name: 'Monasterio', count: 4,
    segments: [monastery(), field([...Np, ...Ep, ...Sp, ...Wp])] },
  { letter: 'C', name: 'Ciudad completa con escudo', count: 1,
    segments: [city([...Np, ...Ep, ...Sp, ...Wp], true)] },
  { letter: 'D', name: 'Ciudad y camino recto (loseta inicial)', count: 4,
    segments: [city(Np), road(4, 10), field([3, 11], [0]), field([5, 6, 7, 8, 9])] },
  { letter: 'E', name: 'Ciudad en un lado', count: 5, gardens: 1,
    segments: [city(Np), field([...Ep, ...Sp, ...Wp], [0])] },
  { letter: 'F', name: 'Ciudad que cruza con escudo', count: 2,
    segments: [city([...Ep, ...Wp], true), field(Np, [0]), field(Sp, [0])] },
  { letter: 'G', name: 'Ciudad que cruza', count: 1,
    segments: [city([...Np, ...Sp]), field(Ep, [0]), field(Wp, [0])] },
  { letter: 'H', name: 'Dos ciudades enfrentadas', count: 3, gardens: 1,
    segments: [city(Ep), city(Wp), field([...Np, ...Sp], [0, 1])] },
  { letter: 'I', name: 'Dos ciudades en esquina', count: 2, gardens: 1,
    segments: [city(Np), city(Ep), field([...Sp, ...Wp], [0, 1])] },
  { letter: 'J', name: 'Ciudad y curva a la derecha', count: 3,
    segments: [city(Np), road(4, 7), field([5, 6]), field([3, 8, 9, 10, 11], [0])] },
  { letter: 'K', name: 'Ciudad y curva a la izquierda', count: 3,
    segments: [city(Np), road(7, 10), field([8, 9]), field([3, 4, 5, 6, 11], [0])] },
  { letter: 'L', name: 'Ciudad y cruce de tres', count: 3,
    segments: [city(Np), road(4), road(7), road(10), field([3, 11], [0]), field([5, 6]), field([8, 9])] },
  { letter: 'M', name: 'Ciudad en esquina con escudo', count: 2, gardens: 1,
    segments: [city([...Np, ...Wp], true), field([...Ep, ...Sp], [0])] },
  { letter: 'N', name: 'Ciudad en esquina', count: 3, gardens: 1,
    segments: [city([...Np, ...Wp]), field([...Ep, ...Sp], [0])] },
  { letter: 'O', name: 'Ciudad en esquina con escudo y curva', count: 2,
    segments: [city([...Np, ...Wp], true), road(4, 7), field([5, 6]), field([3, 8], [0])] },
  { letter: 'P', name: 'Ciudad en esquina y curva', count: 3,
    segments: [city([...Np, ...Wp]), road(4, 7), field([5, 6]), field([3, 8], [0])] },
  { letter: 'Q', name: 'Ciudad en tres lados con escudo', count: 1,
    segments: [city([...Np, ...Ep, ...Wp], true), field(Sp, [0])] },
  { letter: 'R', name: 'Ciudad en tres lados', count: 3, gardens: 1,
    segments: [city([...Np, ...Ep, ...Wp]), field(Sp, [0])] },
  { letter: 'S', name: 'Ciudad en tres lados con escudo y camino', count: 2,
    segments: [city([...Np, ...Ep, ...Wp], true), road(7), field([6], [0]), field([8], [0])] },
  { letter: 'T', name: 'Ciudad en tres lados y camino', count: 1,
    segments: [city([...Np, ...Ep, ...Wp]), road(7), field([6], [0]), field([8], [0])] },
  { letter: 'U', name: 'Camino recto', count: 8, gardens: 1,
    segments: [road(1, 7), field([2, 3, 4, 5, 6]), field([8, 9, 10, 11, 0])] },
  { letter: 'V', name: 'Camino en curva', count: 9, gardens: 1,
    segments: [road(7, 10), field([8, 9]), field([0, 1, 2, 3, 4, 5, 6, 11])] },
  { letter: 'W', name: 'Cruce de tres caminos', count: 4,
    segments: [road(4), road(7), road(10), field([11, 0, 1, 2, 3]), field([5, 6]), field([8, 9])] },
  { letter: 'X', name: 'Cruce de cuatro caminos', count: 1,
    segments: [road(1), road(4), road(7), road(10), field([2, 3]), field([5, 6]), field([8, 9]), field([11, 0])] },
];

export const BASE_TILES: TileDef[] = specs.flatMap((s) => {
  const out: TileDef[] = [];
  const gardens = s.gardens ?? 0;
  if (s.count - gardens > 0) {
    out.push({ id: `base.${s.letter}`, expansion: 'base', letter: s.letter, name: s.name,
      count: s.count - gardens, segments: s.segments });
  }
  if (gardens > 0) {
    out.push({ id: `base.${s.letter}.jardin`, expansion: 'base', letter: s.letter,
      name: `${s.name} (con jardín)`, count: gardens, segments: [...s.segments, garden()] });
  }
  return out;
});

/** Loseta inicial del juego base (una de las D). */
export const BASE_START_TILE = 'base.D';
