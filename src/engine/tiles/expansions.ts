import type { SegmentDef, TileDef } from './types';

/**
 * Losetas de las expansiones de la Big Box 2022 (edición C3), transcriptas de las imágenes
 * de referencia de WikiCarpedia. Orientación canónica; puntos: N 0 1 2 · E 3 4 5 · S 6 7 8 · O 9 10 11.
 */

const N = [0, 1, 2], E = [3, 4, 5], S = [6, 7, 8], W = [9, 10, 11];
const city = (points: number[], extra: Partial<SegmentDef> = {}): SegmentDef => ({ type: 'city', points, ...extra });
const road = (points: number[], extra: Partial<SegmentDef> = {}): SegmentDef => ({ type: 'road', points, ...extra });
const field = (points: number[], adjCities: number[] = []): SegmentDef =>
  adjCities.length ? { type: 'field', points, adjCities } : { type: 'field', points };
const monastery = (): SegmentDef => ({ type: 'monastery', points: [] });
const garden = (): SegmentDef => ({ type: 'garden', points: [] });

const tile = (exp: string, prefix: string) => (letter: string, name: string, segments: SegmentDef[]): TileDef => ({
  id: `${prefix}.${letter}`, expansion: exp, letter, name, count: 1, segments,
});

// ───────────────────── Exp. 1 · Posadas y Catedrales (18) ─────────────────────
const ic = tile('innsCathedrals', 'ic');
export const INNS_TILES: TileDef[] = [
  ic('A', 'Posada junto a camino en curva', [road([10, 7], { inn: true }), field([8, 9]), field([11, 0, 1, 2, 3, 4, 5, 6])]),
  ic('B', 'Posada junto a camino recto, con jardín', [road([10, 4], { inn: true }), field([11, 0, 1, 2, 3]), field([5, 6, 7, 8, 9]), garden()]),
  ic('C', 'Posada en un cruce de tres', [road([10], { inn: true }), road([4]), road([7]), field([11, 0, 1, 2, 3]), field([5, 6]), field([8, 9])]),
  ic('D', 'Monasterio con camino', [monastery(), road([10]), field([11, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9])]),
  ic('E', 'Dos caminos en curva', [road([1, 10]), road([4, 7]), field([11, 0]), field([2, 3, 8, 9]), field([5, 6])]),
  ic('F', 'Ciudad en esquina y camino hasta la puerta', [city([...N, ...W]), road([4]), field([3], [0]), field([5, 6, 7, 8], [0])]),
  ic('G', 'Ciudad en esquina', [city([...N, ...W]), field([...E, ...S], [0])]),
  ic('H', 'Ciudad en anillo con campo interior y jardín', [city([...N, ...E, ...S, ...W]), field([], [0]), garden()]),
  ic('I', 'Dos ciudades y aldea en el medio', [city(N), city(S), road([10]), road([4]), field([11], [0]), field([3], [0]), field([5], [1]), field([9], [1])]),
  ic('J', 'Ciudad y camino hasta la puerta', [city(N), road([7]), field([3, 4, 5, 6], [0]), field([8, 9, 10, 11], [0])]),
  ic('Ka', 'Catedral', [city([...N, ...E, ...S, ...W], { cathedral: true })]),
  ic('Kb', 'Catedral', [city([...N, ...E, ...S, ...W], { cathedral: true })]),
  ic('L', 'Ciudad en esquina con escudo, posada y curva', [city([...N, ...W], { shield: true }), road([4, 7], { inn: true }), field([5, 6]), field([3, 8], [0])]),
  ic('M', 'Ciudad, posada y curva', [city(N), road([10, 7], { inn: true }), field([8, 9]), field([3, 4, 5, 6, 11], [0])]),
  ic('N', 'Ciudad en esquina, posada y camino', [city([...N, ...W]), road([7], { inn: true }), field([3, 4, 5, 6], [0]), field([8], [0])]),
  ic('O', 'Ciudad en tres lados', [city([...N, ...E, ...W]), field(S, [0])]),
  ic('P', 'Ciudad en esquina con escudo y otra ciudad', [city([...N, ...W], { shield: true }), city(S), field(E, [0, 1])]),
  ic('Q', 'Ciudad en tres lados con escudo y camino', [city([...E, ...S, ...W], { shield: true }), road([1]), field([0], [0]), field([2], [0])]),
];

// ───────────────── Exp. 2 · Comerciantes y Constructores (24) ─────────────────
const tb = tile('tradersBuilders', 'tb');
const wheat = { goods: 'grain' as const };
const cloth = { goods: 'cloth' as const };
const wine = { goods: 'wine' as const };
export const TRADERS_TILES: TileDef[] = [
  tb('A', 'Ciudad y camino hasta la puerta', [city(N), road([4]), field([3], [0]), field([5, 6, 7, 8, 9, 10, 11], [0])]),
  tb('B', 'Caminos que se cruzan por un puente', [road([1, 7]), road([10, 4]), field([11, 0]), field([2, 3]), field([5, 6]), field([8, 9])]),
  tb('C', 'Ciudad, camino y puente', [city(N), road([7]), road([10, 4]), field([11], [0]), field([3], [0]), field([5, 6]), field([8, 9])]),
  tb('D', 'Trigo: dos ciudades y camino', [city(W), city([...N, ...E], wheat), road([7]), field([8], [0, 1]), field([6], [1])]),
  tb('E', 'Trigo: ciudad que cruza y camino', [city([...E, ...W], wheat), road([7]), field(N, [0]), field([6], [0]), field([8], [0])]),
  tb('F', 'Trigo: ciudad en esquina y camino', [city([...N, ...W], wheat), road([7]), field([3, 4, 5, 6], [0]), field([8], [0])]),
  tb('G', 'Trigo: ciudad en esquina', [city([...N, ...W], wheat), field([...E, ...S], [0])]),
  tb('H', 'Trigo: ciudad en tres lados', [city([...N, ...E, ...W], wheat), field(S, [0])]),
  tb('I', 'Trigo: ciudad en esquina y camino', [city([...N, ...W], wheat), road([7]), field([3, 4, 5, 6], [0]), field([8], [0])]),
  tb('J', 'Monasterio entre dos caminos', [monastery(), road([10]), road([4]), field([11, 0, 1, 2, 3]), field([5, 6, 7, 8, 9])]),
  tb('K', 'Tela: ciudad en esquina, camino y jardín', [city([...N, ...E], cloth), road([7]), field([8, 9, 10, 11], [0]), field([6], [0]), garden()]),
  tb('L', 'Tela: ciudad en esquina y camino', [city([...N, ...E], cloth), road([7]), field([8, 9, 10, 11], [0]), field([6], [0])]),
  tb('M', 'Tela: ciudad en anillo con campo interior', [city([...N, ...E, ...S, ...W], cloth), field([], [0])]),
  tb('N', 'Tela: ciudad con dos campos interiores', [city([...N, ...E, ...S, ...W], cloth), field([], [0]), field([], [0])]),
  tb('O', 'Tela: ciudad en esquina y camino', [city([...N, ...W], cloth), road([7]), field([3, 4, 5, 6], [0]), field([8], [0])]),
  tb('P', 'Vino: ciudad en tres lados con campo interior', [city([...E, ...S, ...W], wine), field(N, [0]), field([], [0])]),
  tb('Q', 'Vino: ciudad que cruza', [city([...E, ...W], wine), field(N, [0]), field(S, [0])]),
  tb('R', 'Vino: ciudad que cruza con dos caminos', [city([...E, ...W], wine), road([1]), road([7]), field([0], [0]), field([2], [0]), field([6], [0]), field([8], [0])]),
  tb('S', 'Vino: ciudad que cruza y camino', [city([...E, ...W], wine), field(N, [0]), road([7]), field([6], [0]), field([8], [0])]),
  tb('T', 'Vino: ciudad en esquina', [city([...N, ...W], wine), field([...E, ...S], [0])]),
  tb('U', 'Vino: ciudad en esquina, curva y jardín', [city([...N, ...W], wine), road([4, 7]), field([5, 6]), field([3, 8], [0]), garden()]),
  tb('V', 'Vino: ciudad en tres lados y camino', [city([...N, ...E, ...W], wine), road([7]), field([6], [0]), field([8], [0])]),
  tb('W', 'Vino: ciudad en tres lados', [city([...N, ...S, ...W], wine), field(E, [0])]),
  tb('X', 'Vino: dos ciudades en diagonal con campo interior', [city([...N, ...W], wine), city([...E, ...S]), field([], [0, 1])]),
];
