import { memo, type ReactElement } from 'react';
import { getTile } from '../../engine';
import { cityPath, EDGE_PT, linePath, segSides, tileLayout, type Pt } from './layout';
import { tileImage } from './paint';
import { MeepleDefs } from './Meeple';

/** Definiciones compartidas (texturas). Se incluye una vez por <svg>. */
export function ArtDefs() {
  return (
    <>
    <MeepleDefs />
    <defs>
      <pattern id="grass" width="20" height="20" patternUnits="userSpaceOnUse">
        <rect width="20" height="20" fill="#86b552" />
        <path d="M3 5 l1 -3 M12 14 l1 -3 M15 4 l-1 -2.5 M6 16 l-1 -2.5" stroke="#6f9c40" strokeWidth="0.9" strokeLinecap="round" />
        <circle cx="9" cy="8" r="0.7" fill="#a3cc6a" />
        <circle cx="17" cy="17" r="0.6" fill="#a3cc6a" />
      </pattern>
      <pattern id="roofs" width="16" height="14" patternUnits="userSpaceOnUse">
        <rect width="16" height="14" fill="#e6d3a8" />
        <rect x="1" y="5" width="6" height="5" fill="#f3e6c6" stroke="#b49a6c" strokeWidth="0.4" />
        <path d="M0.5 5.2 L4 1.5 L7.5 5.2 Z" fill="#c1502e" />
        <rect x="9" y="10" width="6" height="4" fill="#f3e6c6" stroke="#b49a6c" strokeWidth="0.4" />
        <path d="M8.5 10.2 L12 7 L15.5 10.2 Z" fill="#a8432a" />
      </pattern>
      <linearGradient id="water" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#5aa7df" />
        <stop offset="1" stopColor="#3b82c4" />
      </linearGradient>
      <filter id="tileShadow" x="-10%" y="-10%" width="130%" height="130%">
        <feDropShadow dx="1.5" dy="2" stdDeviation="1.5" floodOpacity="0.35" />
      </filter>
    </defs>
    </>
  );
}

function Shield({ at }: { at: Pt }) {
  const [x, y] = at;
  return (
    <g transform={`translate(${x + 9} ${y - 12})`}>
      <path d="M0 0 H10 V5 C10 9 6 11 5 12 C4 11 0 9 0 5 Z" fill="#2f5aa8" stroke="#f5f0e0" strokeWidth="1.2" />
      <path d="M5 1.5 V10 M1.5 4.5 H8.5" stroke="#f5f0e0" strokeWidth="1.3" />
    </g>
  );
}

function Monastery({ at }: { at: Pt }) {
  const [x, y] = at;
  return (
    <g transform={`translate(${x - 14} ${y - 14})`}>
      <ellipse cx="14" cy="25" rx="16" ry="4" fill="#000" opacity="0.15" />
      <rect x="2" y="11" width="20" height="13" fill="#efe4cc" stroke="#7d6a4c" strokeWidth="0.8" />
      <path d="M0.5 12 L12 4 L23.5 12 Z" fill="#b6452b" stroke="#7a2e1c" strokeWidth="0.6" />
      <rect x="19" y="2" width="7" height="22" fill="#e8dcc0" stroke="#7d6a4c" strokeWidth="0.8" />
      <path d="M18.5 3 L22.5 -3 L26.5 3 Z" fill="#b6452b" stroke="#7a2e1c" strokeWidth="0.6" />
      <path d="M22.5 -7 V-3 M21 -5.5 H24" stroke="#5b4a33" strokeWidth="0.8" />
      <path d="M10 24 V18 A2.5 2.5 0 0 1 15 18 V24 Z" fill="#5b4a33" />
      <rect x="21" y="8" width="3" height="4" fill="#5b4a33" />
    </g>
  );
}

function Garden({ at }: { at: Pt }) {
  const [x, y] = at;
  const dots: ReactElement[] = [];
  const colors = ['#e2574c', '#f2c94c', '#bb6bd9', '#f2994a'];
  for (let r = 0; r < 3; r++)
    for (let c = 0; c < 4; c++)
      dots.push(<circle key={`${r}-${c}`} cx={-7.5 + c * 5} cy={-5 + r * 5} r="1.5" fill={colors[(r + c) % 4]} />);
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect x="-11" y="-8.5" width="22" height="17" rx="1.5" fill="#6b4f2c" stroke="#d8c79a" strokeWidth="1.2" strokeDasharray="2 1" />
      {dots}
    </g>
  );
}

function Village({ at }: { at: Pt }) {
  const [x, y] = at;
  return (
    <g transform={`translate(${x} ${y})`}>
      <circle r="10" fill="#d9cba5" stroke="#9c8659" strokeWidth="0.8" />
      <rect x="-6" y="-4" width="7" height="6" fill="#f3e6c6" stroke="#7d6a4c" strokeWidth="0.5" />
      <path d="M-6.8 -3.6 L-2.5 -8 L1.8 -3.6 Z" fill="#b6452b" />
      <rect x="1" y="0" width="6" height="5" fill="#f3e6c6" stroke="#7d6a4c" strokeWidth="0.5" />
      <path d="M0.3 0.4 L4 -3.5 L7.7 0.4 Z" fill="#a8432a" />
    </g>
  );
}

/** Loseta pintada (imagen generada una vez por tipo), en un cuadrado de 100×100. */
export const TileArt = memo(function TileArt({ tileId }: { tileId: string }) {
  return <image href={tileImage(tileId)} width="100" height="100" preserveAspectRatio="none" />;
});

/** Versión vectorial anterior (se usa solo de respaldo). */
export const TileArtVector = memo(function TileArtVector({ tileId }: { tileId: string }) {

  const info = getTile(tileId);
  const layout = tileLayout(tileId);
  const segs = info.def.segments;
  const isSource = tileId === 'river.A';
  const isLake = tileId === 'river.L';
  const hasMonastery = segs.some((s) => s.type === 'monastery');

  const rivers = segs.filter((s) => s.type === 'river');
  const roads = segs.filter((s) => s.type === 'road');

  const roadEnd = (): Pt => (hasMonastery ? [layout.monastery[0], layout.monastery[1] + 8] : [50, 50]);

  return (
    <g>
      <rect width="100" height="100" fill="url(#grass)" />

      {/* Ríos */}
      {isLake && (
        <path d="M30 22 C45 14 66 20 70 34 C76 50 64 58 52 60 C38 64 20 62 16 48 C12 34 18 26 30 22 Z"
          fill="url(#water)" stroke="#2f6ea6" strokeWidth="1.2" />
      )}
      {rivers.map((r, i) => {
        const end: Pt = isLake ? [46, 30] : isSource ? [50, 52] : [50, 50];
        const d = linePath(r.points, end);
        return (
          <g key={`r${i}`}>
            <path d={d} fill="none" stroke="#2f6ea6" strokeWidth="17" strokeLinecap="butt" />
            <path d={d} fill="none" stroke="url(#water)" strokeWidth="14" />
            <path d={d} fill="none" stroke="#a9d6f5" strokeWidth="2" strokeDasharray="5 7" opacity="0.7" />
          </g>
        );
      })}
      {isSource && (
        <g>
          <circle cx="50" cy="50" r="11" fill="url(#water)" stroke="#2f6ea6" strokeWidth="1.2" />
          <rect x="40" y="36" width="12" height="9" fill="#efe4cc" stroke="#7d6a4c" strokeWidth="0.7" />
          <path d="M39 37 L46 31 L53 37 Z" fill="#8a5a3a" />
          <circle cx="56" cy="44" r="5" fill="none" stroke="#6b4f2c" strokeWidth="1.6" />
        </g>
      )}

      {/* Caminos */}
      {roads.map((r, i) => {
        const d = linePath(r.points, layout.village ? [50, 50] : roadEnd());
        return (
          <g key={`w${i}`}>
            <path d={d} fill="none" stroke="#8f7a52" strokeWidth="10" strokeLinecap="round" />
            <path d={d} fill="none" stroke="#eadfc3" strokeWidth="7" strokeLinecap="round" />
          </g>
        );
      })}

      {/* Ciudades */}
      {segs.map((s, i) => s.type === 'city' && (
        <g key={`c${i}`}>
          <path d={cityPath(segSides(s))} fill="url(#roofs)" stroke="#6e5838" strokeWidth="3.2" strokeLinejoin="round" />
          <path d={cityPath(segSides(s))} fill="none" stroke="#c9b48a" strokeWidth="1.2" strokeLinejoin="round" />
        </g>
      ))}
      {segs.map((s, i) => s.type === 'city' && s.shield && <Shield key={`s${i}`} at={layout.anchors[i]} />)}

      {layout.village && <Village at={[50, 50]} />}
      {hasMonastery && <Monastery at={layout.monastery} />}
      {segs.some((s) => s.type === 'garden') && <Garden at={layout.garden} />}

      <rect width="100" height="100" fill="none" stroke="#3d3221" strokeWidth="0.8" opacity="0.6" />
    </g>
  );
});

/** Punto canónico rotado `rot` cuartos de vuelta (para dibujar seguidores sin rotarlos). */
export function rotatePt(p: Pt, rot: number): Pt {
  let [x, y] = p;
  for (let i = 0; i < ((rot % 4) + 4) % 4; i++) [x, y] = [100 - y, x];
  return [x, y];
}

export { EDGE_PT };
