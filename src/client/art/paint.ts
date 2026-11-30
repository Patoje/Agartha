/**
 * Pintor de losetas: dibuja cada tipo de loseta en un canvas (texturas, árboles, casas,
 * murallas, río con reflejos) y lo guarda como imagen. Se pinta una vez por tipo.
 */
import { getTile } from '../../engine';
import { EDGE_PT, SIDE_MID, SIDE_START, segSides, tileLayout, type Pt } from './layout';

const PX = 320; // resolución de cada loseta
const K = PX / 100;
const C: Pt = [50, 50];

// ───────────────────────── utilidades ─────────────────────────

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}
function rng(seed: number) {
  let s = seed || 1;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const lerp = (a: Pt, b: Pt, t: number): Pt => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const avg = (ps: Pt[]): Pt => [ps.reduce((s, p) => s + p[0], 0) / ps.length, ps.reduce((s, p) => s + p[1], 0) / ps.length];
const dist = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** Textura de ruido (valor suavizado, varias octavas), generada una sola vez. */
let noiseCanvas: HTMLCanvasElement | null = null;
function noise(): HTMLCanvasElement {
  if (noiseCanvas) return noiseCanvas;
  const N = 256;
  const c = document.createElement('canvas');
  c.width = c.height = N;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(N, N);
  const r = rng(12345);
  const octave = (cells: number) => {
    const g: number[] = [];
    for (let i = 0; i < cells * cells; i++) g.push(r());
    return (x: number, y: number) => {
      const fx = (x / N) * cells, fy = (y / N) * cells;
      const x0 = Math.floor(fx), y0 = Math.floor(fy);
      const tx = fx - x0, ty = fy - y0;
      const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
      const at = (i: number, j: number) => g[((j % cells) * cells) + (i % cells)];
      const a = at(x0, y0), b = at(x0 + 1, y0), cc = at(x0, y0 + 1), d = at(x0 + 1, y0 + 1);
      return a + (b - a) * sx + (cc - a) * sy + (a - b - cc + d) * sx * sy;
    };
  };
  const os = [octave(4), octave(8), octave(16), octave(32), octave(64)];
  const ws = [0.35, 0.25, 0.18, 0.12, 0.1];
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      let v = 0;
      os.forEach((o, i) => (v += o(x, y) * ws[i]));
      const k = (y * N + x) * 4;
      img.data[k] = img.data[k + 1] = img.data[k + 2] = Math.round(v * 255);
      img.data[k + 3] = 255;
    }
  ctx.putImageData(img, 0, 0);
  noiseCanvas = c;
  return c;
}

/** Superpone el ruido con un modo de mezcla para dar textura a lo ya pintado (dentro de un clip). */
function texture(ctx: CanvasRenderingContext2D, alpha: number, mode: GlobalCompositeOperation = 'overlay', offset = 0) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.globalCompositeOperation = mode;
  const n = noise();
  const o = offset % 128;
  ctx.drawImage(n, o, o, 128, 128, 0, 0, 100, 100); // grano grueso
  ctx.globalAlpha = alpha * 0.6;
  ctx.drawImage(n, 0, 0, 256, 256, 0, 0, 100, 100); // grano fino
  ctx.restore();
}

// ───────────────────────── formas ─────────────────────────

interface CityShape { fill: Path2D; walls: [Pt, Pt, Pt][] }

function cityShape(sides: number[]): CityShape {
  const fill = new Path2D();
  const walls: [Pt, Pt, Pt][] = [];
  if (sides.length === 4) {
    fill.rect(-1, -1, 102, 102);
    return { fill, walls };
  }
  const set = new Set(sides);
  const start = [0, 1, 2, 3].find((s) => set.has(s) && !set.has((s + 3) % 4))!;
  const runs: number[][] = [];
  let cur: number[] = [];
  for (let i = 0; i < 4; i++) {
    const s = (start + i) % 4;
    if (set.has(s)) cur.push(s);
    else if (cur.length) { runs.push(cur); cur = []; }
  }
  if (cur.length) runs.push(cur);
  runs.forEach((run, i) => {
    const from = SIDE_START[run[0]];
    if (i === 0) fill.moveTo(from[0], from[1]);
    let end: Pt = from;
    for (const s of run) { end = SIDE_START[(s + 1) % 4]; fill.lineTo(end[0], end[1]); }
    const next = runs[(i + 1) % runs.length];
    const nextStart = SIDE_START[next[0]];
    let ctrl: Pt;
    if (runs.length === 1) {
      const runMid = avg(run.map((s) => SIDE_MID[s]));
      const k = run.length === 1 ? 0.2 : run.length === 2 ? 0.55 : 0.25;
      ctrl = [C[0] + (C[0] - runMid[0]) * k, C[1] + (C[1] - runMid[1]) * k];
    } else {
      const gapSide = (run[run.length - 1] + 1) % 4;
      ctrl = lerp(SIDE_MID[gapSide], C, 0.75);
    }
    fill.quadraticCurveTo(ctrl[0], ctrl[1], nextStart[0], nextStart[1]);
    walls.push([end, ctrl, nextStart]);
  });
  fill.closePath();
  return { fill, walls };
}

const qPoint = (a: Pt, c: Pt, b: Pt, t: number): Pt => [
  (1 - t) ** 2 * a[0] + 2 * (1 - t) * t * c[0] + t * t * b[0],
  (1 - t) ** 2 * a[1] + 2 * (1 - t) * t * c[1] + t * t * b[1],
];

function linePath2D(points: number[], end: Pt): { path: Path2D; samples: Pt[] } {
  const path = new Path2D();
  const samples: Pt[] = [];
  const a = EDGE_PT[points[0]];
  if (points.length === 2) {
    const b = EDGE_PT[points[1]];
    path.moveTo(a[0], a[1]);
    path.quadraticCurveTo(50, 50, b[0], b[1]);
    for (let t = 0; t <= 1.0001; t += 0.02) samples.push(qPoint(a, C, b, t));
  } else {
    path.moveTo(a[0], a[1]);
    path.lineTo(end[0], end[1]);
    for (let t = 0; t <= 1.0001; t += 0.04) samples.push(lerp(a, end, t));
  }
  return { path, samples };
}

// ───────────────────────── elementos ─────────────────────────

function tree(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, rand: () => number) {
  // sombra
  ctx.fillStyle = 'rgba(20,40,10,0.35)';
  ctx.beginPath(); ctx.ellipse(x + r * 0.45, y + r * 0.55, r * 1.05, r * 0.8, 0, 0, Math.PI * 2); ctx.fill();
  const hue = 95 + rand() * 25;
  const light = 26 + rand() * 8;
  const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r * 1.1);
  g.addColorStop(0, `hsl(${hue} 45% ${light + 22}%)`);
  g.addColorStop(0.6, `hsl(${hue} 50% ${light + 6}%)`);
  g.addColorStop(1, `hsl(${hue} 55% ${light - 6}%)`);
  ctx.fillStyle = g;
  ctx.beginPath();
  const lobes = 6;
  for (let i = 0; i <= lobes; i++) {
    const a = (i / lobes) * Math.PI * 2;
    const rr = r * (0.85 + rand() * 0.25);
    const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr;
    if (i === 0) ctx.moveTo(px, py); else ctx.quadraticCurveTo(x + Math.cos(a - 0.5) * rr * 1.25, y + Math.sin(a - 0.5) * rr * 1.25, px, py);
  }
  ctx.fill();
}

function house(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, ang: number, rand: () => number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ang);
  const wall = h * 0.38; // pared frontal visible (vista 3/4)
  const roofH = h - wall;
  ctx.fillStyle = 'rgba(40,25,10,0.38)';
  ctx.fillRect(-w / 2 + 1.1, -h / 2 + 1.4, w, h);
  const walls = ['#f1e4c6', '#e8d6b0', '#efe0bd', '#dccaa4', '#f4ead2'];
  ctx.fillStyle = walls[Math.floor(rand() * walls.length)];
  ctx.fillRect(-w / 2, -h / 2 + roofH, w, wall);
  if (rand() < 0.45) {
    ctx.strokeStyle = 'rgba(90,60,30,0.75)'; ctx.lineWidth = 0.3;
    ctx.beginPath();
    ctx.moveTo(-w / 2, -h / 2 + roofH + wall * 0.5); ctx.lineTo(w / 2, -h / 2 + roofH + wall * 0.5);
    ctx.moveTo(-w / 6, -h / 2 + roofH); ctx.lineTo(-w / 6, h / 2); ctx.moveTo(w / 6, -h / 2 + roofH); ctx.lineTo(w / 6, h / 2);
    ctx.stroke();
  }
  ctx.fillStyle = '#5a3d22';
  ctx.fillRect(-0.5, h / 2 - wall * 0.75, 1.1, wall * 0.75);
  ctx.fillStyle = 'rgba(60,45,30,0.85)';
  ctx.fillRect(-w / 2 + 0.8, -h / 2 + roofH + wall * 0.25, 0.9, 0.8);
  ctx.fillRect(w / 2 - 1.7, -h / 2 + roofH + wall * 0.25, 0.9, 0.8);
  const roofs = [[14, 62, 44], [10, 55, 38], [22, 50, 46], [8, 45, 34], [28, 35, 50], [210, 10, 42], [30, 25, 38]];
  const [hh, ss, ll] = roofs[Math.floor(rand() * roofs.length)];
  ctx.fillStyle = `hsl(${hh} ${ss}% ${ll + 10}%)`;
  ctx.beginPath(); ctx.moveTo(-w / 2 - 0.4, -h / 2 + roofH * 0.5); ctx.lineTo(-w / 2 + 0.2, -h / 2); ctx.lineTo(w / 2 - 0.2, -h / 2); ctx.lineTo(w / 2 + 0.4, -h / 2 + roofH * 0.5); ctx.closePath(); ctx.fill();
  ctx.fillStyle = `hsl(${hh} ${ss}% ${ll - 6}%)`;
  ctx.beginPath(); ctx.moveTo(-w / 2 - 0.4, -h / 2 + roofH * 0.5); ctx.lineTo(w / 2 + 0.4, -h / 2 + roofH * 0.5); ctx.lineTo(w / 2, -h / 2 + roofH); ctx.lineTo(-w / 2, -h / 2 + roofH); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = `hsla(${hh} ${ss}% ${ll - 20}% / 0.5)`; ctx.lineWidth = 0.18;
  for (let k = -w / 2 + 0.9; k < w / 2; k += 0.9) { ctx.beginPath(); ctx.moveTo(k, -h / 2); ctx.lineTo(k, -h / 2 + roofH); ctx.stroke(); }
  ctx.strokeStyle = `hsl(${hh} ${ss}% ${ll - 22}%)`; ctx.lineWidth = 0.35;
  ctx.beginPath(); ctx.moveTo(-w / 2 - 0.4, -h / 2 + roofH * 0.5); ctx.lineTo(w / 2 + 0.4, -h / 2 + roofH * 0.5); ctx.stroke();
  if (rand() < 0.4) {
    const cx = (rand() - 0.5) * w * 0.5;
    ctx.fillStyle = '#8a7a66'; ctx.fillRect(cx, -h / 2 - 0.6, 1, 1.6);
    ctx.fillStyle = 'rgba(230,230,230,0.35)'; ctx.beginPath(); ctx.arc(cx + 0.8, -h / 2 - 1.6, 0.9, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

function sheep(ctx: CanvasRenderingContext2D, x: number, y: number, flip: boolean) {
  ctx.save();
  ctx.translate(x, y);
  if (flip) ctx.scale(-1, 1);
  ctx.fillStyle = 'rgba(30,40,10,0.35)'; ctx.beginPath(); ctx.ellipse(0.6, 1.2, 2.4, 1.1, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#3a3330'; ctx.fillRect(-1.3, 0.5, 0.4, 1.1); ctx.fillRect(0.9, 0.5, 0.4, 1.1);
  ctx.fillStyle = '#f7f4ec';
  for (const [dx, dy, r] of [[-1, -0.2, 1.1], [0, -0.6, 1.2], [1, -0.2, 1.1], [0, 0.3, 1.2]]) { ctx.beginPath(); ctx.arc(dx, dy, r, 0, Math.PI * 2); ctx.fill(); }
  ctx.fillStyle = '#2f2a27'; ctx.beginPath(); ctx.ellipse(2, -0.3, 0.75, 0.6, 0.3, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function rock(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.fillStyle = 'rgba(30,30,20,0.3)'; ctx.beginPath(); ctx.ellipse(x + 0.6, y + 0.6, r * 1.1, r * 0.7, 0, 0, Math.PI * 2); ctx.fill();
  const g = ctx.createLinearGradient(x - r, y - r, x + r, y + r);
  g.addColorStop(0, '#c9c4b6'); g.addColorStop(1, '#7d786c');
  ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.72, 0.4, 0, Math.PI * 2); ctx.fill();
}

function bush(ctx: CanvasRenderingContext2D, x: number, y: number, rand: () => number) {
  for (let i = 0; i < 3; i++) {
    const bx = x + (rand() - 0.5) * 2.4, by = y + (rand() - 0.5) * 1.6, r = 1 + rand() * 0.7;
    ctx.fillStyle = 'rgba(30,50,10,0.3)'; ctx.beginPath(); ctx.arc(bx + 0.4, by + 0.5, r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = `hsl(${100 + rand() * 20} 45% ${30 + rand() * 10}%)`; ctx.beginPath(); ctx.arc(bx, by, r, 0, Math.PI * 2); ctx.fill();
  }
  if (rand() < 0.5) {
    ctx.fillStyle = ['#e2574c', '#f2c94c', '#ffffff'][Math.floor(rand() * 3)];
    for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(x + (rand() - 0.5) * 3, y + (rand() - 0.5) * 2, 0.3, 0, Math.PI * 2); ctx.fill(); }
  }
}

/** Parcela de cultivo (surcos) rotada. */
function cropField(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, ang: number, rand: () => number) {
  ctx.save();
  ctx.translate(x, y); ctx.rotate(ang);
  const kinds = [['#c9b25a', '#a8913f'], ['#8fae4a', '#6f8f35'], ['#b78a52', '#946a3a'], ['#d4c070', '#b49c48']];
  const [a, b] = kinds[Math.floor(rand() * kinds.length)];
  ctx.fillStyle = a; ctx.beginPath(); ctx.roundRect(-w / 2, -h / 2, w, h, 1.2); ctx.fill();
  ctx.strokeStyle = b; ctx.lineWidth = 0.55;
  for (let k = -h / 2 + 0.9; k < h / 2; k += 1.4) { ctx.beginPath(); ctx.moveTo(-w / 2 + 0.4, k); ctx.lineTo(w / 2 - 0.4, k); ctx.stroke(); }
  ctx.strokeStyle = 'rgba(80,60,30,0.35)'; ctx.lineWidth = 0.4; ctx.beginPath(); ctx.roundRect(-w / 2, -h / 2, w, h, 1.2); ctx.stroke();
  ctx.restore();
}

/** Portones en la muralla donde un camino entra a la ciudad. */
function drawGates(ctx: CanvasRenderingContext2D, segs: { type: string; points: number[] }[], skip: boolean) {
  if (skip) return;
  const cityFills = segs.filter((s) => s.type === 'city').map((s) => cityShape(segSides(s as never)).fill);
  if (!cityFills.length) return;
  for (const s of segs) {
    if (s.type !== 'road' || s.points.length !== 1) continue;
    const a = EDGE_PT[s.points[0]];
    let gate: Pt | null = null;
    for (let t = 0; t <= 1; t += 0.02) {
      const p = lerp(a, C, t);
      if (cityFills.some((f) => ctx.isPointInPath(f, p[0] * K, p[1] * K))) { gate = p; break; }
    }
    if (!gate) continue;
    const ang = Math.atan2(C[1] - a[1], C[0] - a[0]) + Math.PI / 2;
    ctx.save(); ctx.translate(gate[0], gate[1]); ctx.rotate(ang);
    ctx.fillStyle = 'rgba(30,20,10,0.4)'; ctx.fillRect(-7, -2, 15, 6);
    for (const sx of [-5.5, 5.5]) {
      ctx.fillStyle = '#9c917a'; ctx.beginPath(); ctx.arc(sx, 0, 3.4, 0, Math.PI * 2); ctx.fill();
      const tg = ctx.createRadialGradient(sx - 1, -1, 0.3, sx, 0, 3);
      tg.addColorStop(0, '#d0603a'); tg.addColorStop(1, '#7a2a14');
      ctx.fillStyle = tg; ctx.beginPath(); ctx.arc(sx, 0, 2.6, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#b7ab92'; ctx.fillRect(-2.6, -2, 5.2, 4);
    ctx.fillStyle = '#3b2a18'; ctx.beginPath(); ctx.moveTo(-1.6, 2); ctx.lineTo(-1.6, -0.2); ctx.arc(0, -0.2, 1.6, Math.PI, 0); ctx.lineTo(1.6, 2); ctx.fill();
    ctx.restore();
  }
}

function inn(ctx: CanvasRenderingContext2D, x: number, y: number, rand: () => number) {
  // laguna
  const lx = x + 6, ly = y + 5;
  ctx.fillStyle = '#a3a06a'; ctx.beginPath(); ctx.ellipse(lx, ly, 7.5, 4.6, 0.3, 0, Math.PI * 2); ctx.fill();
  const g = ctx.createRadialGradient(lx - 1, ly - 1, 0.5, lx, ly, 7);
  g.addColorStop(0, '#7fc4ee'); g.addColorStop(1, '#2d6aa8');
  ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(lx, ly, 6.5, 3.8, 0.3, 0, Math.PI * 2); ctx.fill();
  // edificio grande con cartel
  house(ctx, x - 2, y - 2, 11, 9, -0.05, rand);
  ctx.fillStyle = '#6b4a2a'; ctx.fillRect(x - 9.5, y - 3, 0.6, 5);
  ctx.fillStyle = '#e8c24a'; ctx.strokeStyle = '#6b4a2a'; ctx.lineWidth = 0.4;
  ctx.beginPath(); ctx.rect(x - 11.6, y - 3.2, 3.2, 2.2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#6b4a2a'; ctx.beginPath(); ctx.arc(x - 10, y - 2.1, 0.55, 0, Math.PI * 2); ctx.fill();
}

function cathedral(ctx: CanvasRenderingContext2D, x: number, y: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = 'rgba(30,20,10,0.45)'; ctx.fillRect(-15, -8, 32, 22);
  ctx.fillStyle = '#ece0c4'; ctx.fillRect(-16, -2, 30, 12);
  ctx.fillStyle = '#d2c3a2'; ctx.fillRect(-16, 7, 30, 3);
  const roof = ctx.createLinearGradient(0, -12, 0, 0);
  roof.addColorStop(0, '#c4542f'); roof.addColorStop(1, '#8c3018');
  ctx.fillStyle = roof; ctx.beginPath(); ctx.moveTo(-17, -1); ctx.lineTo(-13, -10); ctx.lineTo(11, -10); ctx.lineTo(15, -1); ctx.closePath(); ctx.fill();
  // transepto
  ctx.fillStyle = '#e6d8b8'; ctx.fillRect(-4, -14, 8, 24);
  ctx.fillStyle = '#a8432a'; ctx.beginPath(); ctx.moveTo(-5, -12); ctx.lineTo(0, -17); ctx.lineTo(5, -12); ctx.lineTo(5, -4); ctx.lineTo(-5, -4); ctx.closePath(); ctx.fill();
  // torres
  for (const tx of [-16, 10]) {
    ctx.fillStyle = '#e1d3b2'; ctx.fillRect(tx, -12, 6, 22);
    ctx.fillStyle = '#7e2a14'; ctx.beginPath(); ctx.moveTo(tx - 0.8, -12); ctx.lineTo(tx + 3, -22); ctx.lineTo(tx + 6.8, -12); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#4a3420'; ctx.fillRect(tx + 2.2, -8, 1.6, 3);
  }
  // rosetón y puerta
  ctx.fillStyle = '#5a7fd0'; ctx.beginPath(); ctx.arc(-1, 2, 2.2, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#f6e7b0'; ctx.lineWidth = 0.4; ctx.stroke();
  ctx.fillStyle = '#4a3420'; ctx.beginPath(); ctx.moveTo(-2.5, 10); ctx.lineTo(-2.5, 6.5); ctx.arc(-1, 6.5, 1.5, Math.PI, 0); ctx.lineTo(0.5, 10); ctx.fill();
  ctx.restore();
}

function goodsBadge(ctx: CanvasRenderingContext2D, x: number, y: number, goods: 'wine' | 'grain' | 'cloth') {
  ctx.save();
  ctx.translate(x, y);
  ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = 2.5; ctx.shadowOffsetY = 1;
  ctx.fillStyle = '#f3e6c4'; ctx.strokeStyle = '#7a5a34'; ctx.lineWidth = 0.9;
  ctx.beginPath(); ctx.moveTo(-6, -2); ctx.lineTo(0, -7.5); ctx.lineTo(6, -2); ctx.lineTo(6, 6); ctx.lineTo(-6, 6); ctx.closePath(); ctx.fill();
  ctx.shadowColor = 'transparent'; ctx.stroke();
  if (goods === 'wine') {
    ctx.fillStyle = '#8a5a2c'; ctx.beginPath(); ctx.ellipse(0, 1.5, 3.2, 3.8, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#3b2a18'; ctx.lineWidth = 0.6; ctx.beginPath(); ctx.moveTo(-3, -0.5); ctx.lineTo(3, -0.5); ctx.moveTo(-3, 3.5); ctx.lineTo(3, 3.5); ctx.stroke();
    ctx.fillStyle = '#7a1f3a'; ctx.beginPath(); ctx.arc(0, 1.5, 0.9, 0, Math.PI * 2); ctx.fill();
  } else if (goods === 'grain') {
    ctx.strokeStyle = '#c99a1e'; ctx.lineWidth = 0.8;
    for (const dx of [-2, 0, 2]) {
      ctx.beginPath(); ctx.moveTo(dx * 0.4, 5); ctx.quadraticCurveTo(dx * 0.6, 1, dx, -3); ctx.stroke();
      ctx.fillStyle = '#e8b830'; ctx.beginPath(); ctx.ellipse(dx, -2.5, 0.9, 2, dx * 0.15, 0, Math.PI * 2); ctx.fill();
    }
  } else {
    ctx.fillStyle = '#c0392b'; ctx.fillRect(-4, -1, 8, 5);
    ctx.fillStyle = '#2f5aa8'; ctx.fillRect(-4, 1, 8, 1.2);
    ctx.fillStyle = '#e8d6b0'; ctx.beginPath(); ctx.ellipse(-4, 1.5, 1, 2.5, 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

function shield(ctx: CanvasRenderingContext2D, x: number, y: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = 3; ctx.shadowOffsetY = 1;
  const p = new Path2D('M-6 -7 H6 V-1 C6 4 2 6.5 0 7.5 C-2 6.5 -6 4 -6 -1 Z');
  const g = ctx.createLinearGradient(-6, -7, 6, 7);
  g.addColorStop(0, '#3f6fd0'); g.addColorStop(1, '#1d3c86');
  ctx.fillStyle = g; ctx.fill(p);
  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = '#f6e7b0'; ctx.lineWidth = 1.2; ctx.stroke(p);
  ctx.fillStyle = '#f6e7b0';
  ctx.fillRect(-0.8, -5, 1.6, 10); ctx.fillRect(-4.2, -1.8, 8.4, 1.6);
  ctx.restore();
}

function monastery(ctx: CanvasRenderingContext2D, x: number, y: number) {
  ctx.save();
  ctx.translate(x, y);
  // patio / claustro
  ctx.fillStyle = 'rgba(60,40,20,0.3)';
  ctx.beginPath(); ctx.ellipse(2, 6, 19, 12, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#cdbb8e';
  ctx.beginPath(); ctx.ellipse(0, 4, 17, 11, 0, 0, Math.PI * 2); ctx.fill();
  texture(ctx, 0.25, 'multiply');
  // nave
  ctx.fillStyle = 'rgba(30,20,10,0.4)';
  ctx.fillRect(-11, -6, 22, 14);
  ctx.fillStyle = '#efe2c4'; ctx.fillRect(-12, -1, 22, 8);
  ctx.fillStyle = '#b8a888'; ctx.fillRect(-12, 5, 22, 2);
  const roof = ctx.createLinearGradient(0, -9, 0, 0);
  roof.addColorStop(0, '#c4542f'); roof.addColorStop(1, '#8c3018');
  ctx.fillStyle = roof;
  ctx.beginPath(); ctx.moveTo(-13, -1); ctx.lineTo(-10, -8); ctx.lineTo(8, -8); ctx.lineTo(11, -1); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#6b2412'; ctx.lineWidth = 0.4; ctx.stroke();
  // puerta y ventanas
  ctx.fillStyle = '#4a3420';
  ctx.beginPath(); ctx.moveTo(-3, 7); ctx.lineTo(-3, 3); ctx.arc(-1.5, 3, 1.5, Math.PI, 0); ctx.lineTo(0, 7); ctx.fill();
  ctx.fillRect(-9, 1.5, 1.4, 2.4); ctx.fillRect(4, 1.5, 1.4, 2.4);
  // campanario
  ctx.fillStyle = '#e6d6b2'; ctx.fillRect(7, -10, 7, 17);
  ctx.fillStyle = '#c9b791'; ctx.fillRect(11.5, -10, 2.5, 17);
  ctx.fillStyle = '#4a3420'; ctx.fillRect(9.4, -6, 2, 3);
  const tr = ctx.createLinearGradient(7, 0, 14, 0);
  tr.addColorStop(0, '#d0603a'); tr.addColorStop(1, '#7e2a14');
  ctx.fillStyle = tr;
  ctx.beginPath(); ctx.moveTo(6, -10); ctx.lineTo(10.5, -19); ctx.lineTo(15, -10); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#3b2a18'; ctx.lineWidth = 0.6;
  ctx.beginPath(); ctx.moveTo(10.5, -19); ctx.lineTo(10.5, -23); ctx.moveTo(9, -21.5); ctx.lineTo(12, -21.5); ctx.stroke();
  ctx.restore();
}

function garden(ctx: CanvasRenderingContext2D, x: number, y: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = 'rgba(40,25,10,0.3)'; ctx.fillRect(-9.5, -7, 21, 16);
  ctx.fillStyle = '#7a5a34'; ctx.fillRect(-10.5, -8, 21, 16);
  const rows = ['#e05a4c', '#f2c94c', '#5cae4a', '#b06ad0', '#f2994a'];
  for (let r = 0; r < 4; r++) {
    ctx.fillStyle = '#5d4325'; ctx.fillRect(-9.5, -6.5 + r * 3.8, 19, 2.6);
    ctx.fillStyle = rows[(r + Math.round(x)) % rows.length];
    for (let c = 0; c < 7; c++) { ctx.beginPath(); ctx.arc(-8 + c * 2.7, -5.2 + r * 3.8, 1, 0, Math.PI * 2); ctx.fill(); }
  }
  ctx.strokeStyle = '#d9c38f'; ctx.lineWidth = 0.8; ctx.setLineDash([1.5, 1]);
  ctx.strokeRect(-10.5, -8, 21, 16);
  ctx.restore();
}

function village(ctx: CanvasRenderingContext2D, rand: () => number) {
  ctx.fillStyle = '#d6c49b';
  ctx.beginPath(); ctx.arc(50, 50, 11, 0, Math.PI * 2); ctx.fill();
  texture(ctx, 0.3, 'multiply');
  house(ctx, 44, 44, 8, 6, -0.2, rand);
  house(ctx, 56.5, 45, 7, 6, 0.3, rand);
  house(ctx, 50, 57, 9, 5.5, 0.05, rand);
  // pozo
  ctx.fillStyle = '#8e8e86'; ctx.beginPath(); ctx.arc(51, 50.5, 2.2, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#2f5d8a'; ctx.beginPath(); ctx.arc(51, 50.5, 1.2, 0, Math.PI * 2); ctx.fill();
}

// ───────────────────────── pintor ─────────────────────────

const cache = new Map<string, string>();

export function tileImage(tileId: string): string {
  const hit = cache.get(tileId);
  if (hit) return hit;
  const url = paint(tileId).toDataURL('image/png');
  cache.set(tileId, url);
  return url;
}

function paint(tileId: string): HTMLCanvasElement {
  const info = getTile(tileId);
  const layout = tileLayout(tileId);
  const segs = info.def.segments;
  const rand = rng(hash(tileId));
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = PX;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(K, K);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const isSource = tileId === 'river.A';
  const isLake = tileId === 'river.L';
  const hasMonastery = segs.some((s) => s.type === 'monastery');
  const firstCity = segs.findIndex((s) => s.type === 'city');
  const roadEnd: Pt = layout.village ? [50, 50] : hasMonastery ? [layout.monastery[0], layout.monastery[1] + 7]
    : firstCity >= 0 ? layout.anchors[firstCity] : [50, 50];

  // 1. Pasto
  const grass = ctx.createLinearGradient(0, 0, 100, 100);
  grass.addColorStop(0, '#8fbd4f'); grass.addColorStop(1, '#79a83f');
  ctx.fillStyle = grass;
  ctx.fillRect(0, 0, 100, 100);
  texture(ctx, 0.55, 'soft-light', hash(tileId) % 120);
  // manchas de pasto más oscuro y claro
  for (let i = 0; i < 14; i++) {
    const x = rand() * 100, y = rand() * 100, r = 6 + rand() * 12;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const dark = rand() < 0.5;
    g.addColorStop(0, dark ? 'rgba(60,100,30,0.25)' : 'rgba(190,220,120,0.22)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // matitas
  ctx.strokeStyle = 'rgba(50,90,25,0.55)';
  ctx.lineWidth = 0.35;
  for (let i = 0; i < 70; i++) {
    const x = rand() * 100, y = rand() * 100;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 0.6, y - 1.6); ctx.moveTo(x, y); ctx.lineTo(x + 0.7, y - 1.4); ctx.stroke();
  }
  for (let i = 0; i < 16; i++) {
    ctx.fillStyle = ['#f6f1d0', '#f2d24b', '#e47a9a', '#ffffff'][i % 4];
    ctx.beginPath(); ctx.arc(rand() * 100, rand() * 100, 0.45, 0, Math.PI * 2); ctx.fill();
  }

  // Zonas a evitar para árboles
  const blockers: { path: Path2D; width: number }[] = [];
  const blockFill: Path2D[] = [];

  // 2. Ríos
  if (isLake) {
    const lake = new Path2D('M28 20 C42 10 66 16 72 32 C78 50 66 60 52 62 C36 66 16 62 12 46 C9 32 16 24 28 20 Z');
    ctx.save();
    ctx.fillStyle = '#6f8f3e'; ctx.lineWidth = 6; ctx.strokeStyle = '#a3a06a'; ctx.stroke(lake);
    const lg = ctx.createRadialGradient(40, 36, 2, 42, 40, 32);
    lg.addColorStop(0, '#5fb0e6'); lg.addColorStop(1, '#2a6fb0');
    ctx.fillStyle = lg; ctx.fill(lake);
    ctx.clip(lake); texture(ctx, 0.25, 'overlay', 40);
    ctx.restore();
    blockFill.push(lake);
  }
  segs.forEach((s) => {
    if (s.type !== 'river') return;
    const end: Pt = isLake ? [46, 28] : isSource ? [50, 50] : [50, 50];
    const { path } = linePath2D(s.points, end);
    ctx.save();
    ctx.lineCap = s.points.length === 1 ? 'round' : 'butt';
    ctx.strokeStyle = '#a7a36c'; ctx.lineWidth = 21; ctx.stroke(path); // orilla
    ctx.strokeStyle = '#5f8a3a'; ctx.lineWidth = 19; ctx.globalAlpha = 0.5; ctx.stroke(path); ctx.globalAlpha = 1;
    ctx.strokeStyle = '#2d6aa8'; ctx.lineWidth = 16; ctx.stroke(path);
    ctx.strokeStyle = '#4b95d4'; ctx.lineWidth = 12; ctx.stroke(path);
    ctx.strokeStyle = '#7fbde8'; ctx.lineWidth = 5; ctx.globalAlpha = 0.6; ctx.stroke(path); ctx.globalAlpha = 1;
    ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 0.7; ctx.setLineDash([3, 6, 1, 8]);
    ctx.lineDashOffset = rand() * 10; ctx.stroke(path);
    ctx.restore();
    blockers.push({ path, width: 26 });
  });
  if (isSource) {
    ctx.save();
    const g = ctx.createRadialGradient(50, 50, 1, 50, 50, 12);
    g.addColorStop(0, '#7fc4ee'); g.addColorStop(1, '#2d6aa8');
    ctx.fillStyle = '#a7a36c'; ctx.beginPath(); ctx.arc(50, 50, 13, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(50, 50, 11, 0, Math.PI * 2); ctx.fill();
    // molino
    ctx.fillStyle = 'rgba(30,20,10,0.35)'; ctx.fillRect(37, 37, 12, 9);
    ctx.fillStyle = '#ece0c0'; ctx.fillRect(36, 36, 12, 8);
    ctx.fillStyle = '#7a4a2a'; ctx.beginPath(); ctx.moveTo(35, 37); ctx.lineTo(42, 31); ctx.lineTo(49, 37); ctx.fill();
    ctx.strokeStyle = '#5b3d22'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.arc(52, 42, 4.5, 0, Math.PI * 2); ctx.stroke();
    for (let a = 0; a < 6; a++) { ctx.beginPath(); ctx.moveTo(52, 42); ctx.lineTo(52 + Math.cos(a) * 4.5, 42 + Math.sin(a) * 4.5); ctx.stroke(); }
    ctx.restore();
    const p = new Path2D(); p.arc(48, 44, 16, 0, Math.PI * 2); blockFill.push(p);
  }

  // 3. Caminos
  segs.forEach((s) => {
    if (s.type !== 'road') return;
    const { path, samples } = linePath2D(s.points, roadEnd);
    const crossesRiver = segs.some((r) => r.type === 'river');
    ctx.save();
    ctx.strokeStyle = 'rgba(70,110,30,0.55)'; ctx.lineWidth = 12.5; ctx.stroke(path); // borde de pasto alto
    ctx.strokeStyle = 'rgba(60,45,20,0.45)'; ctx.lineWidth = 10.5; ctx.stroke(path);
    ctx.strokeStyle = '#b39a68'; ctx.lineWidth = 9; ctx.stroke(path);
    ctx.strokeStyle = '#d9c597'; ctx.lineWidth = 6.5; ctx.stroke(path);
    ctx.restore();
    // piedritas
    for (const p of samples) {
      if (rand() < 0.5) continue;
      ctx.fillStyle = rand() < 0.5 ? 'rgba(120,100,70,0.6)' : 'rgba(245,235,210,0.7)';
      ctx.beginPath(); ctx.arc(p[0] + (rand() - 0.5) * 5, p[1] + (rand() - 0.5) * 5, 0.35 + rand() * 0.4, 0, Math.PI * 2); ctx.fill();
    }
    // huellas de carro
    ctx.save();
    ctx.strokeStyle = 'rgba(140,115,75,0.45)'; ctx.lineWidth = 0.5; ctx.setLineDash([2, 1.5]);
    ctx.stroke(path);
    ctx.restore();
    // puente sobre el río
    if (crossesRiver) {
      const river = segs.find((r) => r.type === 'river')!;
      const rp = linePath2D(river.points, [50, 50]).samples;
      let best: Pt | null = null; let bd = 1e9;
      for (const a of samples) for (const b of rp) { const d = dist(a, b); if (d < bd) { bd = d; best = a; } }
      if (best && bd < 3) {
        const i = samples.indexOf(best);
        const a = samples[Math.max(0, i - 4)], b = samples[Math.min(samples.length - 1, i + 4)];
        const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
        ctx.save(); ctx.translate(best[0], best[1]); ctx.rotate(ang);
        ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(-11, -4.5, 22, 10);
        const bg = ctx.createLinearGradient(0, -5, 0, 5);
        bg.addColorStop(0, '#c9b893'); bg.addColorStop(0.5, '#e6d8b6'); bg.addColorStop(1, '#a89770');
        ctx.fillStyle = bg; ctx.fillRect(-11, -5, 22, 10);
        ctx.fillStyle = '#8a7a58'; ctx.fillRect(-11, -5.5, 22, 1.6); ctx.fillRect(-11, 4, 22, 1.6);
        ctx.strokeStyle = 'rgba(90,75,50,0.6)'; ctx.lineWidth = 0.3;
        for (let k = -9; k <= 9; k += 2.2) { ctx.beginPath(); ctx.moveTo(k, -4); ctx.lineTo(k, 4); ctx.stroke(); }
        ctx.restore();
      }
    }
    blockers.push({ path, width: 15 });
  });

  // Posadas junto al camino
  segs.forEach((s) => {
    if (s.type !== 'road' || !s.inn) return;
    const { samples } = linePath2D(s.points, roadEnd);
    const mid = samples[Math.floor(samples.length * (s.points.length === 2 ? 0.3 : 0.45))];
    const nxt = samples[Math.min(samples.length - 1, samples.indexOf(mid) + 2)];
    const ang = Math.atan2(nxt[1] - mid[1], nxt[0] - mid[0]);
    // al costado del camino, del lado con más lugar
    const side = [Math.cos(ang - Math.PI / 2), Math.sin(ang - Math.PI / 2)];
    let px = mid[0] + side[0] * 13, py = mid[1] + side[1] * 13;
    if (px < 12 || px > 88 || py < 12 || py > 88 || Math.hypot(px - 50, py - 50) < 8) { px = mid[0] - side[0] * 13; py = mid[1] - side[1] * 13; }
    inn(ctx, px, py, rand);
    const b = new Path2D(); b.arc(px, py, 12, 0, Math.PI * 2); blockFill.push(b);
  });

  // 4. Ciudades
  segs.forEach((s, i) => {
    if (s.type !== 'city') return;
    const shape = cityShape(segSides(s));
    // suelo de la ciudad
    ctx.save();
    ctx.clip(shape.fill);
    ctx.fillStyle = '#d8c9a2'; ctx.fillRect(0, 0, 100, 100);
    texture(ctx, 0.5, 'multiply', 70 + i * 13);
    // empedrado
    const sr = rng(hash(tileId + 'piedras' + i));
    for (let k = 0; k < 900; k++) {
      const px = sr() * 100, py = sr() * 100;
      ctx.fillStyle = sr() < 0.5 ? 'rgba(120,105,80,0.35)' : 'rgba(250,240,215,0.4)';
      ctx.beginPath(); ctx.ellipse(px, py, 0.7 + sr() * 0.5, 0.5 + sr() * 0.3, sr() * 3, 0, Math.PI * 2); ctx.fill();
    }
    // casas en grilla con algo de desorden
    const cr = rng(hash(tileId + ':' + i));
    const wallPaths = shape.walls.map(([a, c, b]) => { const p = new Path2D(); p.moveTo(a[0], a[1]); p.quadraticCurveTo(c[0], c[1], b[0], b[1]); return p; });
    ctx.lineWidth = 12;
    for (let y = 3; y < 100; y += 8.5)
      for (let x = 3 + ((y / 8.5) % 2) * 4.5; x < 100; x += 9.5) {
        const px = x + (cr() - 0.5) * 2.5, py = y + (cr() - 0.5) * 2.5;
        if (!ctx.isPointInPath(shape.fill, px * K, py * K)) continue;
        if (wallPaths.some((wp) => ctx.isPointInStroke(wp, px * K, py * K))) continue;
        if (cr() < 0.2) continue; // plazas / calles
        house(ctx, px, py, 5.5 + cr() * 2, 4.5 + cr() * 1.5, (cr() - 0.5) * 0.5, cr);
      }
    // torre / iglesia en ciudades grandes
    if (segSides(s).length >= 3) {
      const a = layout.anchors[i];
      const tx = a[0] + 10, ty = a[1] - 6;
      ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.beginPath(); ctx.arc(tx + 1.5, ty + 1.5, 6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#d8cdb5'; ctx.beginPath(); ctx.arc(tx, ty, 6, 0, Math.PI * 2); ctx.fill();
      const tg = ctx.createRadialGradient(tx - 2, ty - 2, 0.5, tx, ty, 6);
      tg.addColorStop(0, '#5a6f9a'); tg.addColorStop(1, '#283a5c');
      ctx.fillStyle = tg; ctx.beginPath(); ctx.arc(tx, ty, 4.8, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 0.4;
      for (let a = 0; a < 8; a++) { ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(tx + Math.cos(a * 0.785) * 4.8, ty + Math.sin(a * 0.785) * 4.8); ctx.stroke(); }
    }
    ctx.restore();

    // murallas
    for (const [a, c, b] of shape.walls) {
      const p = new Path2D(); p.moveTo(a[0], a[1]); p.quadraticCurveTo(c[0], c[1], b[0], b[1]);
      ctx.save();
      ctx.lineCap = 'butt';
      ctx.strokeStyle = 'rgba(30,20,10,0.45)'; ctx.lineWidth = 7; ctx.translate(0.8, 1.2); ctx.stroke(p); ctx.translate(-0.8, -1.2);
      ctx.strokeStyle = '#6f6656'; ctx.lineWidth = 6; ctx.stroke(p);
      ctx.strokeStyle = '#b7ab92'; ctx.lineWidth = 4.4; ctx.stroke(p);
      ctx.strokeStyle = '#d8ceb6'; ctx.lineWidth = 1.6; ctx.stroke(p);
      // almenas
      ctx.strokeStyle = '#7d7462'; ctx.lineWidth = 4.4; ctx.setLineDash([1.2, 1.6]); ctx.stroke(p);
      ctx.restore();
      // torres a lo largo de la muralla
      for (const t of [0.22, 0.5, 0.78]) {
        const q = qPoint(a, c, b, t);
        ctx.fillStyle = 'rgba(30,20,10,0.4)'; ctx.beginPath(); ctx.arc(q[0] + 0.8, q[1] + 1.2, 3.6, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#a79c84'; ctx.beginPath(); ctx.arc(q[0], q[1], 3.6, 0, Math.PI * 2); ctx.fill();
        const tg = ctx.createRadialGradient(q[0] - 1, q[1] - 1, 0.3, q[0], q[1], 3);
        tg.addColorStop(0, '#d0603a'); tg.addColorStop(1, '#7a2a14');
        ctx.fillStyle = tg; ctx.beginPath(); ctx.arc(q[0], q[1], 2.7, 0, Math.PI * 2); ctx.fill();
      }
    }
    blockFill.push(shape.fill);
    shape.walls.forEach(([a, c, b]) => { const p = new Path2D(); p.moveTo(a[0], a[1]); p.quadraticCurveTo(c[0], c[1], b[0], b[1]); blockers.push({ path: p, width: 14 }); });
  });
  // Campos interiores: claro verde rodeado por la muralla
  segs.forEach((s, i) => {
    if (s.type !== 'field' || s.points.length) return;
    const [x, y] = layout.anchors[i];
    const two = segs.filter((q) => q.type === 'field' && !q.points.length).length > 1;
    const rx = two ? 26 : 24, ry = two ? 13 : 20;
    const inner = new Path2D(); inner.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.save();
    ctx.strokeStyle = 'rgba(30,20,10,0.45)'; ctx.lineWidth = 7; ctx.stroke(inner);
    ctx.strokeStyle = '#6f6656'; ctx.lineWidth = 6; ctx.stroke(inner);
    ctx.strokeStyle = '#b7ab92'; ctx.lineWidth = 4.4; ctx.stroke(inner);
    ctx.clip(inner);
    const g = ctx.createRadialGradient(x, y, 2, x, y, Math.max(rx, ry));
    g.addColorStop(0, '#93c254'); g.addColorStop(1, '#6f9c3a');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 100, 100);
    texture(ctx, 0.4, 'soft-light', 30);
    for (let k = 0; k < 5; k++) tree(ctx, x + (rand() - 0.5) * rx * 1.2, y + (rand() - 0.5) * ry * 1.1, 2 + rand(), rand);
    ctx.restore();
    blockFill.push(inner);
  });
  // Catedral
  segs.forEach((s) => { if (s.type === 'city' && s.cathedral) cathedral(ctx, 50, 52); });
  // Mercancías
  segs.forEach((s, i) => { if (s.type === 'city' && s.goods) { const a = layout.anchors[i]; goodsBadge(ctx, a[0] + 11, a[1] - 9, s.goods); } });
  segs.forEach((s, i) => { if (s.type === 'city' && s.shield) { const a = layout.anchors[i]; shield(ctx, a[0] - 11, a[1] + 1); } });
  drawGates(ctx, segs, hasMonastery || layout.village);

  // 5. Aldea, monasterio, jardín
  if (layout.village) village(ctx, rand);
  if (hasMonastery) monastery(ctx, layout.monastery[0], layout.monastery[1]);
  if (segs.some((s) => s.type === 'garden')) garden(ctx, layout.garden[0], layout.garden[1]);

  // 6. Detalles del campo (con las mismas reglas de espacio libre que los árboles)
  const freeAt = (x: number, y: number, r: number) => {
    if (x < 5 || x > 95 || y < 5 || y > 95) return false;
    if (blockFill.some((p) => ctx.isPointInPath(p, x * K, y * K))) return false;
    for (const b of blockers) { ctx.lineWidth = b.width + r * 2; if (ctx.isPointInStroke(b.path, x * K, y * K)) return false; }
    const avoidPts: Pt[] = [];
    if (hasMonastery) avoidPts.push(layout.monastery);
    if (layout.village) avoidPts.push([50, 50]);
    if (segs.some((s) => s.type === 'garden')) avoidPts.push(layout.garden);
    if (avoidPts.some((a) => dist(a, [x, y]) < 16 + r)) return false;
    if (layout.anchors.some((a, i) => segs[i].type === 'field' && dist(a, [x, y]) < 8 + r)) return false;
    return true;
  };
  const decoBlock: { p: Pt; r: number }[] = [];
  const clearOf = (x: number, y: number, r: number) => decoBlock.every((d) => dist(d.p, [x, y]) > d.r + r);
  for (let tries = 0, n = 0; tries < 60 && n < 2; tries++) {
    const x = 12 + rand() * 76, y = 12 + rand() * 76, w = 12 + rand() * 8, h = 8 + rand() * 5, ang = (rand() - 0.5) * 1.2;
    const corners: Pt[] = [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2], [0, 0]].map(([cx, cy]) =>
      [x + cx * Math.cos(ang) - cy * Math.sin(ang), y + cx * Math.sin(ang) + cy * Math.cos(ang)] as Pt);
    if (!corners.every(([cx, cy]) => freeAt(cx, cy, 1.5))) continue;
    if (rand() < 0.35) continue;
    cropField(ctx, x, y, w, h, ang, rand);
    decoBlock.push({ p: [x, y], r: Math.max(w, h) / 2 + 1 });
    n++;
  }
  for (let tries = 0, n = 0; tries < 120 && n < 7; tries++) {
    const x = 6 + rand() * 88, y = 6 + rand() * 88;
    if (!freeAt(x, y, 2) || !clearOf(x, y, 3)) continue;
    const r = rand();
    if (r < 0.3) rock(ctx, x, y, 0.9 + rand() * 1.1);
    else if (r < 0.75) bush(ctx, x, y, rand);
    else { sheep(ctx, x, y, rand() < 0.5); if (rand() < 0.6 && freeAt(x + 3, y + 1.5, 2)) sheep(ctx, x + 3, y + 1.5, rand() < 0.5); }
    decoBlock.push({ p: [x, y], r: 3 });
    n++;
  }

  // 7. Árboles en los campos libres
  const avoid: Pt[] = [];
  if (hasMonastery) avoid.push(layout.monastery);
  if (layout.village) avoid.push([50, 50]);
  if (segs.some((s) => s.type === 'garden')) avoid.push(layout.garden);
  const meepleSpots = layout.anchors.filter((_, i) => segs[i].type === 'field');
  let placed = 0;
  const trees: [number, number, number][] = [];
  for (let tries = 0; tries < 260 && placed < 9; tries++) {
    const x = 7 + rand() * 86, y = 7 + rand() * 86;
    const r = 2.6 + rand() * 2;
    const px = x * K, py = y * K;
    if (blockFill.some((p) => ctx.isPointInPath(p, px, py))) continue;
    let bad = false;
    for (const b of blockers) { ctx.lineWidth = b.width + r * 2; if (ctx.isPointInStroke(b.path, px, py)) { bad = true; break; } }
    if (bad) continue;
    if (avoid.some((a) => dist(a, [x, y]) < 18)) continue;
    if (meepleSpots.some((a) => dist(a, [x, y]) < 9)) continue;
    if (trees.some(([tx, ty, tr]) => dist([tx, ty], [x, y]) < tr + r + 1)) continue;
    if (!clearOf(x, y, r)) continue;
    // a veces en grupitos
    trees.push([x, y, r]);
    placed++;
    if (rand() < 0.5) {
      const ox = x + (rand() - 0.5) * 9, oy = y + (rand() - 0.5) * 9;
      if (!blockFill.some((p) => ctx.isPointInPath(p, ox * K, oy * K)) && ox > 6 && ox < 94 && oy > 6 && oy < 94) trees.push([ox, oy, r * 0.8]);
    }
  }
  trees.sort((a, b) => a[1] - b[1]).forEach(([x, y, r]) => tree(ctx, x, y, r, rand));

  // 8. Luz general y borde de cartón
  const light = ctx.createLinearGradient(0, 0, 100, 100);
  light.addColorStop(0, 'rgba(255,250,220,0.10)');
  light.addColorStop(1, 'rgba(20,10,0,0.12)');
  ctx.fillStyle = light; ctx.fillRect(0, 0, 100, 100);
  ctx.strokeStyle = 'rgba(255,255,240,0.35)'; ctx.lineWidth = 0.8;
  ctx.beginPath(); ctx.moveTo(0.4, 99.6); ctx.lineTo(0.4, 0.4); ctx.lineTo(99.6, 0.4); ctx.stroke();
  ctx.strokeStyle = 'rgba(30,20,5,0.45)';
  ctx.beginPath(); ctx.moveTo(99.6, 0.4); ctx.lineTo(99.6, 99.6); ctx.lineTo(0.4, 99.6); ctx.stroke();

  return canvas;
}
