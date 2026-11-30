/**
 * Geometría de dibujo de las losetas (coordenadas 0..100, orientación canónica).
 * Todo el arte de Agartha se genera por código a partir de los datos de cada loseta.
 */
import { getTile, type SegmentDef, type TileInfo } from '../../engine';

export type Pt = [number, number];

/** Posición de cada punto de borde. */
export const EDGE_PT: Pt[] = [
  [25, 0], [50, 0], [75, 0],
  [100, 25], [100, 50], [100, 75],
  [75, 100], [50, 100], [25, 100],
  [0, 75], [0, 50], [0, 25],
];
/** Esquina donde empieza cada lado (en sentido horario). */
export const SIDE_START: Pt[] = [[0, 0], [100, 0], [100, 100], [0, 100]];
export const SIDE_MID: Pt[] = [[50, 0], [100, 50], [50, 100], [0, 50]];
const C: Pt = [50, 50];

const add = (a: Pt, b: Pt): Pt => [a[0] + b[0], a[1] + b[1]];
const sub = (a: Pt, b: Pt): Pt => [a[0] - b[0], a[1] - b[1]];
const mul = (a: Pt, k: number): Pt => [a[0] * k, a[1] * k];
const avg = (ps: Pt[]): Pt => mul(ps.reduce(add, [0, 0]), 1 / ps.length);
const lerp = (a: Pt, b: Pt, t: number): Pt => add(a, mul(sub(b, a), t));
const f = (p: Pt) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`;

/** Lados que ocupa un segmento (por su punto central). */
export const segSides = (seg: SegmentDef): number[] =>
  [0, 1, 2, 3].filter((s) => seg.points.includes(s * 3 + 1));

/** Trazo SVG de una ciudad que ocupa los lados `sides`. */
export function cityPath(sides: number[]): string {
  if (sides.length === 4) return 'M0 0 H100 V100 H0 Z';
  const set = new Set(sides);
  // Tramos de lados consecutivos (cíclicos)
  const runs: number[][] = [];
  const start = [0, 1, 2, 3].find((s) => set.has(s) && !set.has((s + 3) % 4))!;
  let cur: number[] = [];
  for (let i = 0; i < 4; i++) {
    const s = (start + i) % 4;
    if (set.has(s)) cur.push(s);
    else if (cur.length) { runs.push(cur); cur = []; }
  }
  if (cur.length) runs.push(cur);

  let d = '';
  runs.forEach((run, i) => {
    const from = SIDE_START[run[0]];
    const to = SIDE_START[(run[run.length - 1] + 1) % 4];
    if (i === 0) d += `M${f(from)} `;
    for (const s of run) d += `L${f(SIDE_START[(s + 1) % 4])} `;
    const next = runs[(i + 1) % runs.length];
    const nextStart = SIDE_START[next[0]];
    let ctrl: Pt;
    if (runs.length === 1) {
      const runMid = avg(run.map((s) => SIDE_MID[s]));
      ctrl = add(C, mul(sub(C, runMid), run.length === 1 ? 0.2 : run.length === 2 ? 0.55 : 0.25));
    } else {
      // hueco de un lado entre dos tramos: curva hacia adentro
      const gapSide = (run[run.length - 1] + 1) % 4;
      ctrl = lerp(SIDE_MID[gapSide], C, 0.75);
    }
    d += `Q${f(ctrl)} ${f(nextStart)} `;
    void to;
  });
  return d + 'Z';
}

/** Trazo de un camino o río. */
export function linePath(points: number[], end: Pt = C): string {
  if (points.length === 2) return `M${f(EDGE_PT[points[0]])} Q${f(C)} ${f(EDGE_PT[points[1]])}`;
  return `M${f(EDGE_PT[points[0]])} L${f(end)}`;
}

export interface TileLayout {
  /** Punto donde se dibuja un seguidor en cada segmento. */
  anchors: Pt[];
  /** Posición del monasterio y del jardín. */
  monastery: Pt;
  garden: Pt;
  /** Si los caminos que terminan en el centro forman un cruce/aldea. */
  village: boolean;
}

/** Ajustes manuales para losetas donde el cálculo automático no queda bien. */
const OVERRIDES: Record<string, { monastery?: Pt; garden?: Pt; anchors?: Record<number, Pt>; village?: boolean }> = {
  'ic.I': { village: true },
  'ic.H': { garden: [50, 58], anchors: { 0: [20, 20], 1: [50, 40] } },
  'tb.M': { anchors: { 0: [20, 20] } },
  'tb.N': { anchors: { 0: [20, 50] } },
  'tb.X': { anchors: { 0: [22, 22], 1: [78, 78], 2: [50, 50] } },
  'tb.K': { garden: [24, 70] },
  'tb.U': { garden: [70, 74] },
  'ic.B': { garden: [50, 76] },
  'base.A': { anchors: { 2: [22, 22] } },
  'base.B': { anchors: { 1: [20, 20] } },
  'river.A': { anchors: { 2: [84, 16], 3: [22, 72] } },
  'river.H': { monastery: [50, 24], anchors: { 0: [50, 24], 3: [16, 18] } },
  'river.L': { monastery: [70, 72], anchors: { 1: [70, 72], 2: [18, 82], 0: [45, 40] } },
  'river.J': { garden: [26, 28] },
};

const cache = new Map<string, TileLayout>();

export function tileLayout(tileId: string): TileLayout {
  const hit = cache.get(tileId);
  if (hit) return hit;
  const info: TileInfo = getTile(tileId);
  const segs = info.def.segments;
  const ov = OVERRIDES[tileId] ?? {};
  const hasCenterLine = segs.some((s) => (s.type === 'road' || s.type === 'river') && s.points.length === 2);
  const monastery: Pt = ov.monastery ?? (hasCenterLine ? [50, 32] : [50, 48]);

  const roadEnds = segs.filter((s) => s.type === 'road' && s.points.length === 1).length;
  const village = ov.village ?? roadEnds >= 3;

  const anchors: Pt[] = segs.map((seg) => {
    switch (seg.type) {
      case 'city': {
        const sides = segSides(seg);
        if (sides.length === 4) return [50, 50];
        return lerp(avg(sides.map((s) => SIDE_MID[s])), C, sides.length === 1 ? 0.36 : 0.45);
      }
      case 'road':
      case 'river': {
        const pts = seg.points.map((p) => EDGE_PT[p]);
        if (pts.length === 2) return add(add(mul(pts[0], 0.25), mul(C, 0.5)), mul(pts[1], 0.25));
        return lerp(pts[0], C, 0.45);
      }
      case 'monastery':
        return monastery;
      case 'garden':
        return [0, 0]; // se calcula abajo
      case 'field':
      default: {
        if (!seg.points.length) {
          // campo interior (rodeado de ciudad)
          const inner = segs.filter((s) => s.type === 'field' && !s.points.length);
          const k = inner.indexOf(seg);
          return inner.length === 1 ? [50, 55] : k === 0 ? [50, 27] : [50, 73];
        }
        return avg(seg.points.map((p) => EDGE_PT[p]));
      }
    }
  });

  // Separar campos de lo demás (empujarlos lejos de ciudades, caminos y monasterios)
  const obstacles = anchors.filter((_, i) => segs[i].type !== 'field' && segs[i].type !== 'garden');
  segs.forEach((seg, i) => {
    if (seg.type !== 'field' || !seg.points.length) return;
    let p = anchors[i];
    // campos en los bordes: llevarlos un poco hacia adentro
    p = lerp(p, C, 0.15);
    for (let it = 0; it < 30; it++) {
      for (const o of obstacles) {
        const d = sub(p, o);
        const dist = Math.hypot(d[0], d[1]) || 0.01;
        if (dist < 22) p = add(p, mul(d, (22 - dist) / dist / 2));
      }
      p = [Math.min(90, Math.max(10, p[0])), Math.min(90, Math.max(10, p[1]))];
    }
    anchors[i] = p;
  });

  // Jardín: en el campo más grande, hacia una esquina libre
  let garden: Pt = ov.garden ?? [24, 76];
  if (!ov.garden) {
    const fields = segs.map((s, i) => ({ s, i })).filter(({ s }) => s.type === 'field').sort((a, b) => b.s.points.length - a.s.points.length);
    if (fields.length) {
      const a = anchors[fields[0].i];
      garden = lerp(a, C, -0.25);
      garden = [Math.min(84, Math.max(16, garden[0])), Math.min(84, Math.max(16, garden[1]))];
      // el seguidor del campo se corre para no tapar el jardín
      anchors[fields[0].i] = lerp(a, C, 0.35);
    }
  }
  segs.forEach((s, i) => { if (s.type === 'garden') anchors[i] = garden; });

  for (const [k, v] of Object.entries(ov.anchors ?? {})) anchors[Number(k)] = v;

  const layout = { anchors, monastery, garden, village };
  cache.set(tileId, layout);
  return layout;
}
