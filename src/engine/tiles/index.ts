import { centerPoint, sideOf, type Side } from '../geometry';
import { BASE_TILES } from './base';
import { RIVER_TILES } from './river';
import { INNS_TILES, TRADERS_TILES } from './expansions';
import type { EdgeType, TileDef } from './types';

export * from './types';
export { BASE_TILES, BASE_START_TILE } from './base';
export { RIVER_TILES, RIVER_SOURCE, RIVER_LAKE } from './river';
export { INNS_TILES, TRADERS_TILES } from './expansions';

/** Información precalculada de una loseta. */
export interface TileInfo {
  def: TileDef;
  /** Para cada punto de borde (0..11, orientación canónica): índice de segmento. */
  pointSeg: number[];
  /** Tipo de borde de cada lado (orientación canónica). */
  edges: [EdgeType, EdgeType, EdgeType, EdgeType];
}

const registry = new Map<string, TileInfo>();

export function registerTiles(defs: TileDef[]): void {
  for (const def of defs) {
    if (registry.has(def.id)) throw new Error(`Loseta duplicada: ${def.id}`);
    registry.set(def.id, buildInfo(def));
  }
}

export function getTile(id: string): TileInfo {
  const t = registry.get(id);
  if (!t) throw new Error(`Loseta desconocida: ${id}`);
  return t;
}

export function allTiles(): TileInfo[] {
  return [...registry.values()];
}

function buildInfo(def: TileDef): TileInfo {
  const pointSeg = new Array<number>(12).fill(-1);
  def.segments.forEach((seg, i) => {
    for (const p of seg.points) {
      if (p < 0 || p > 11) throw new Error(`${def.id}: punto inválido ${p}`);
      if (pointSeg[p] !== -1) throw new Error(`${def.id}: el punto ${p} está en dos segmentos`);
      pointSeg[p] = i;
    }
  });
  const missing = pointSeg.findIndex((s) => s === -1);
  if (missing !== -1) throw new Error(`${def.id}: el punto ${missing} no tiene segmento`);

  const edges = ([0, 1, 2, 3] as Side[]).map((side) => {
    const types = [0, 1, 2].map((q) => def.segments[pointSeg[side * 3 + q]].type);
    const mid = types[1];
    if (mid === 'city') {
      if (types[0] !== 'city' || types[2] !== 'city') throw new Error(`${def.id}: lado ${side} con ciudad incompleta`);
      return 'city' as const;
    }
    if (mid === 'road' || mid === 'river') {
      if (types[0] !== 'field' || types[2] !== 'field') throw new Error(`${def.id}: lado ${side} con ${mid} sin campos a los costados`);
      return mid;
    }
    if (types.some((t) => t !== 'field')) throw new Error(`${def.id}: lado ${side} mezclado`);
    return 'field' as const;
  }) as TileInfo['edges'];

  // Coherencia de adjCities
  def.segments.forEach((seg, i) => {
    for (const c of seg.adjCities ?? []) {
      if (def.segments[c]?.type !== 'city') throw new Error(`${def.id}: el campo ${i} apunta a ${c}, que no es ciudad`);
    }
    if ((seg.type === 'road' || seg.type === 'river') && seg.points.some((p) => p !== centerPoint(sideOf(p)))) {
      throw new Error(`${def.id}: ${seg.type} fuera del centro de un lado`);
    }
  });

  return { def, pointSeg, edges };
}

/** Tipo de borde del lado `side` del tablero, para una loseta rotada `rot`. */
export function edgeAt(info: TileInfo, side: Side, rot: number): EdgeType {
  return info.edges[(side - (rot % 4) + 4) % 4];
}

registerTiles(BASE_TILES);
registerTiles(RIVER_TILES);
registerTiles(INNS_TILES);
registerTiles(TRADERS_TILES);
