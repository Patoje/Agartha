import type { SegmentDef, TileDef } from './types';

/**
 * El Río (versión C3, la de la Big Box 2022): 12 losetas.
 * Transcripto de las imágenes de referencia de WikiCarpedia (River_I_C3_Tile_A..L).
 *
 * A = nacimiento (loseta inicial), L = lago con monasterio (va última).
 * Puntos: N = 0 1 2   E = 3 4 5   S = 6 7 8   O = 9 10 11
 */

const city = (points: number[]): SegmentDef => ({ type: 'city', points });
const road = (...points: number[]): SegmentDef => ({ type: 'road', points });
const river = (...points: number[]): SegmentDef => ({ type: 'river', points });
const field = (points: number[], adjCities: number[] = []): SegmentDef =>
  adjCities.length ? { type: 'field', points, adjCities } : { type: 'field', points };
const monastery = (): SegmentDef => ({ type: 'monastery', points: [] });
const garden = (): SegmentDef => ({ type: 'garden', points: [] });

const t = (letter: string, name: string, segments: SegmentDef[]): TileDef => ({
  id: `river.${letter}`, expansion: 'river', letter, name, count: 1, segments,
});

export const RIVER_TILES: TileDef[] = [
  t('A', 'Nacimiento del río (molino) y camino en curva',
    [river(7), road(1, 4), field([2, 3]), field([5, 6, 8, 9, 10, 11, 0])]),
  t('B', 'Río, ciudad y puente',
    [city([0, 1, 2]), river(4, 10), road(7), field([11], [0]), field([3], [0]), field([5, 6]), field([8, 9])]),
  t('C', 'Río entre dos ciudades',
    [city([0, 1, 2]), city([6, 7, 8]), river(4, 10), field([3, 11], [0]), field([5, 9], [1])]),
  t('D', 'Río recto con isla', [river(1, 7), field([2, 3, 4, 5, 6]), field([8, 9, 10, 11, 0])]),
  t('E', 'Río y ciudad en esquina',
    [city([0, 1, 2, 3, 4, 5]), river(10, 7), field([6, 11], [0]), field([8, 9])]),
  t('F', 'Río serpenteante', [river(1, 7), field([2, 3, 4, 5, 6]), field([8, 9, 10, 11, 0])]),
  t('G', 'Río en curva', [river(1, 10), field([11, 0]), field([2, 3, 4, 5, 6, 7, 8, 9])]),
  t('H', 'Río, monasterio y puente',
    [monastery(), river(4, 10), road(7), field([11, 0, 1, 2, 3]), field([5, 6]), field([8, 9])]),
  t('I', 'Río en curva y camino en curva',
    [road(1, 10), river(7, 4), field([11, 0]), field([2, 3, 8, 9]), field([5, 6])]),
  t('J', 'Río en curva con jardín', [river(7, 4), field([5, 6]), field([8, 9, 10, 11, 0, 1, 2, 3]), garden()]),
  t('K', 'Río y camino con puente', [river(1, 7), road(4, 10), field([11, 0]), field([2, 3]), field([5, 6]), field([8, 9])]),
  t('L', 'Lago con monasterio', [river(1), monastery(), field([2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 0])]),
];

export const RIVER_SOURCE = 'river.A';
export const RIVER_LAKE = 'river.L';
