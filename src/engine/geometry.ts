/**
 * Geometría de las losetas.
 *
 * Cada loseta tiene 4 lados (0=N, 1=E, 2=S, 3=O) y cada lado 3 "puntos" de borde,
 * numerados en sentido horario empezando en la esquina noroeste:
 *
 *        0  1  2
 *     11         3
 *     10         4
 *      9         5
 *        8  7  6
 *
 * El punto central de cada lado (1, 4, 7, 10) es donde llegan caminos y ríos.
 * Los puntos de las puntas separan los campos a cada lado de un camino.
 *
 * Coordenadas del tablero: x crece hacia el Este, y crece hacia el Sur.
 */

export type Side = 0 | 1 | 2 | 3;
export const N: Side = 0;
export const E: Side = 1;
export const S: Side = 2;
export const W: Side = 3;

export const SIDE_NAMES = ['N', 'E', 'S', 'O'] as const;

/** Desplazamiento (dx, dy) hacia el vecino de cada lado. */
export const DIRS: readonly (readonly [number, number])[] = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
];

export const point = (side: Side, pos: 0 | 1 | 2): number => side * 3 + pos;
export const sideOf = (p: number): Side => Math.floor(p / 3) as Side;
export const centerPoint = (side: Side): number => side * 3 + 1;

/** Rota un punto `rot` cuartos de vuelta en sentido horario. */
export const rotatePoint = (p: number, rot: number): number => (p + 3 * rot) % 12;
/** Inverso de rotatePoint: qué punto de la loseta original quedó en `p` del tablero. */
export const unrotatePoint = (p: number, rot: number): number => (p - 3 * (rot % 4) + 12) % 12;

/** Punto del vecino que toca al punto `p` (lado opuesto, orden invertido). */
export const oppositePoint = (p: number): number => {
  const s = sideOf(p);
  const q = p % 3;
  return ((s + 2) % 4) * 3 + (2 - q);
};

export const key = (x: number, y: number): string => `${x},${y}`;
export const parseKey = (k: string): [number, number] => {
  const [x, y] = k.split(',').map(Number);
  return [x, y];
};
