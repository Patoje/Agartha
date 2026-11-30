import { DIRS, key, oppositePoint, rotatePoint, unrotatePoint, type Side } from './geometry';
import { getTile, type SegType } from './tiles';

/** Una loseta colocada en el tablero. */
export interface PlacedTile {
  tileId: string;
  rot: number;
}

export type Board = Record<string, PlacedTile>;

/** Referencia a un segmento concreto del tablero. */
export interface SegRef {
  x: number;
  y: number;
  seg: number;
}

export const segKey = (r: SegRef): string => `${r.x},${r.y}#${r.seg}`;

/** Una construcción: camino, ciudad, campo, monasterio, jardín o río. */
export interface Feature {
  id: string;
  type: SegType;
  segs: SegRef[];
  /** Losetas distintas que forman la construcción ("x,y"). */
  tiles: Set<string>;
  /** Lados abiertos (caminos/ciudades/ríos). 0 = cerrada. */
  openSides: number;
  shields: number;
  inns: number;
  cathedrals: number;
  /** Para campos: ids de las ciudades que toca. */
  adjCities: Set<string>;
  /** Monasterio/jardín: cantidad de losetas alrededor (0..8). */
  neighbors: number;
  complete: boolean;
}

export interface FeatureMap {
  features: Map<string, Feature>;
  /** segKey -> id de construcción */
  bySeg: Map<string, string>;
}

class UnionFind {
  parent = new Map<string, string>();
  find(a: string): string {
    let p = this.parent.get(a) ?? a;
    if (p === a) return a;
    p = this.find(p);
    this.parent.set(a, p);
    return p;
  }
  union(a: string, b: string): void {
    const ra = this.find(a);
    const rb = this.find(b);
    if (ra !== rb) this.parent.set(ra, rb);
  }
}

/** Segmento que ocupa el punto de borde `p` (coordenadas del tablero) de una loseta colocada. */
export function segAtPoint(pt: PlacedTile, p: number): number {
  return getTile(pt.tileId).pointSeg[unrotatePoint(p, pt.rot)];
}

/** Puntos de borde (coordenadas del tablero) de un segmento de una loseta colocada. */
export function segPoints(pt: PlacedTile, seg: number): number[] {
  return getTile(pt.tileId).def.segments[seg].points.map((p) => rotatePoint(p, pt.rot));
}

/**
 * Calcula todas las construcciones del tablero.
 * El tablero de una partida tiene unos pocos cientos de losetas, así que
 * recalcular desde cero en cada jugada es instantáneo y evita errores de estado.
 */
export function computeFeatures(board: Board): FeatureMap {
  const uf = new UnionFind();
  const entries = Object.entries(board).map(([k, pt]) => {
    const [x, y] = k.split(',').map(Number);
    return { x, y, pt, info: getTile(pt.tileId) };
  });

  // 1. Unir segmentos que se tocan a través de los bordes.
  for (const { x, y, pt, info } of entries) {
    info.def.segments.forEach((_, i) => uf.find(segKey({ x, y, seg: i })));
    for (let side = 0 as Side; side < 4; side = (side + 1) as Side) {
      const [dx, dy] = DIRS[side];
      const nb = board[key(x + dx, y + dy)];
      if (!nb) continue;
      for (let q = 0; q < 3; q++) {
        const p = side * 3 + q;
        const a = segKey({ x, y, seg: segAtPoint(pt, p) });
        const b = segKey({ x: x + dx, y: y + dy, seg: segAtPoint(nb, oppositePoint(p)) });
        uf.union(a, b);
      }
    }
  }

  // 2. Armar las construcciones.
  const features = new Map<string, Feature>();
  const bySeg = new Map<string, string>();
  for (const { x, y, pt, info } of entries) {
    info.def.segments.forEach((seg, i) => {
      const sk = segKey({ x, y, seg: i });
      const id = uf.find(sk);
      bySeg.set(sk, id);
      let f = features.get(id);
      if (!f) {
        f = { id, type: seg.type, segs: [], tiles: new Set(), openSides: 0, shields: 0, inns: 0,
          cathedrals: 0, adjCities: new Set(), neighbors: 0, complete: false };
        features.set(id, f);
      }
      f.segs.push({ x, y, seg: i });
      f.tiles.add(key(x, y));
      if (seg.shield) f.shields++;
      if (seg.inn) f.inns++;
      if (seg.cathedral) f.cathedrals++;

      if (seg.type === 'city' || seg.type === 'road' || seg.type === 'river') {
        for (const p of segPoints(pt, i)) {
          if (p % 3 !== 1) continue; // un lado se cuenta una sola vez, por su punto central
          const [dx, dy] = DIRS[Math.floor(p / 3)];
          if (!board[key(x + dx, y + dy)]) f.openSides++;
        }
      }
      if (seg.type === 'monastery' || seg.type === 'garden') {
        let n = 0;
        for (let dx = -1; dx <= 1; dx++)
          for (let dy = -1; dy <= 1; dy++)
            if ((dx || dy) && board[key(x + dx, y + dy)]) n++;
        f.neighbors = n;
      }
    });
  }

  // 3. Ciudades vecinas de cada campo.
  for (const { x, y, info } of entries) {
    info.def.segments.forEach((seg, i) => {
      if (seg.type !== 'field' || !seg.adjCities) return;
      const f = features.get(bySeg.get(segKey({ x, y, seg: i }))!)!;
      for (const c of seg.adjCities) f.adjCities.add(bySeg.get(segKey({ x, y, seg: c }))!);
    });
  }

  for (const f of features.values()) {
    if (f.type === 'monastery' || f.type === 'garden') f.complete = f.neighbors === 8;
    else if (f.type === 'field') f.complete = false;
    else f.complete = f.openSides === 0;
  }

  return { features, bySeg };
}
