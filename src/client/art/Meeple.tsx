import type { MeepleKind } from '../../engine';

const BODY =
  'M10 0 C13 0 14.5 2 14.5 4.5 C14.5 6.2 13.8 7.2 12.8 7.8 L18.6 10 C20.6 10.8 20.4 13.8 18.4 13.8 L14.6 13.4 L16.8 20 L12 20 L10 16.2 L8 20 L3.2 20 L5.4 13.4 L1.6 13.8 C-0.4 13.8 -0.6 10.8 1.4 10 L7.2 7.8 C6.2 7.2 5.5 6.2 5.5 4.5 C5.5 2 7 0 10 0 Z';
/** El abad: túnica larga y capucha en punta. */
const ABBOT =
  'M10 -1.5 C12.6 1 14.2 2.6 14.2 5 C14.2 6.4 13.6 7.4 12.8 8 L17.5 11 C19 12 18.6 14 17 14 L15 13.6 L17 20 L3 20 L5 13.6 L3 14 C1.4 14 1 12 2.5 11 L7.2 8 C6.4 7.4 5.8 6.4 5.8 5 C5.8 2.6 7.4 1 10 -1.5 Z';

/** Constructor: figura más alta y angosta, con gorro. */
const BUILDER =
  'M10 -3 C12.4 -3 13.6 -1.6 13.6 0.6 L13.6 1.2 L15 1.6 L15 2.6 L13.2 2.6 C13.6 3.6 13.4 5.6 12.4 6.6 L16 9.6 C17.2 10.6 16.8 12.6 15.4 12.6 L14 12.4 L15.4 20 L11.4 20 L10 15.8 L8.6 20 L4.6 20 L6 12.4 L4.6 12.6 C3.2 12.6 2.8 10.6 4 9.6 L7.6 6.6 C6.6 5.6 6.4 3.6 6.8 2.6 L5 2.6 L5 1.6 L6.4 1.2 L6.4 0.6 C6.4 -1.6 7.6 -3 10 -3 Z';
/** Cerdo de madera. */
const PIG =
  'M2 9 C2 4.5 6 2.5 11 2.5 C14 2.5 16 3.2 17.3 4.6 L19.6 3.8 L19 6.6 C19.6 7.4 20 8.2 20 9.2 L21.6 9.6 L21.6 12.2 L19.6 12.6 C18.8 14 17.6 14.8 16.4 15.2 L16.4 18.6 L13.6 18.6 L13.4 15.8 L8.2 15.8 L8 18.6 L5.2 18.6 L5 15 C3 14 2 12 2 9 Z';

/** Degradés para dar volumen a los seguidores (una vez por <svg>). */
export function MeepleDefs() {
  return (
    <defs>
      <radialGradient id="mShine" cx="0.35" cy="0.2" r="0.75">
        <stop offset="0" stopColor="#fff" stopOpacity="0.65" />
        <stop offset="0.35" stopColor="#fff" stopOpacity="0.18" />
        <stop offset="1" stopColor="#fff" stopOpacity="0" />
      </radialGradient>
      <linearGradient id="mShade" x1="0" y1="0" x2="0.35" y2="1">
        <stop offset="0" stopColor="#000" stopOpacity="0" />
        <stop offset="0.6" stopColor="#000" stopOpacity="0.08" />
        <stop offset="1" stopColor="#000" stopOpacity="0.38" />
      </linearGradient>
      <radialGradient id="mContact" cx="0.5" cy="0.5" r="0.5">
        <stop offset="0" stopColor="#000" stopOpacity="0.55" />
        <stop offset="1" stopColor="#000" stopOpacity="0" />
      </radialGradient>
    </defs>
  );
}

/**
 * Seguidor de madera con volumen: sombra en la mesa, canto (grosor) más oscuro,
 * cara con sombreado y brillo. Parado o acostado (granjero).
 */
export function Meeple({ x, y, color, kind, lying = false, highlight = false, size = 1.35 }: {
  x: number; y: number; color: string; kind: MeepleKind; lying?: boolean; highlight?: boolean; size?: number;
}) {
  const scale = (kind === 'large' ? 1.35 : 1) * size;
  const d = kind === 'abbot' ? ABBOT : kind === 'builder' ? BUILDER : kind === 'pig' ? PIG : BODY;
  const depth = 2.6; // grosor de la madera
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`} style={{ pointerEvents: 'none' }}>
      {/* sombra proyectada */}
      <ellipse cx={lying ? 2 : 3} cy={lying ? 4 : 10} rx={lying ? 13 : 10} ry={lying ? 9 : 4.5} fill="url(#mContact)" />
      <g transform={`rotate(${lying ? -90 : 0}) translate(-10 -11)`}>
        {/* canto (cara lateral de la pieza) */}
        {[...Array(5)].map((_, i) => (
          <path key={i} d={d} transform={`translate(${(depth * (i + 1)) / 5 * 0.45} ${(depth * (i + 1)) / 5})`} fill={color} />
        ))}
        <path d={d} transform={`translate(${depth * 0.45} ${depth})`} fill="#000" opacity="0.38" />
        {/* cara frontal */}
        <path d={d} fill={color} stroke={highlight ? '#fff' : 'rgba(20,15,5,0.55)'} strokeWidth={highlight ? 1.4 : 0.5} strokeLinejoin="round" />
        <path d={d} fill="url(#mShade)" />
        <path d={d} fill="url(#mShine)" />
        {/* veta de la madera */}
        <path d="M7 3 C8 6 7.5 10 8.5 15 M12.5 4 C12 8 13 11 12.2 16" stroke="#000" strokeOpacity="0.07" strokeWidth="0.6" fill="none" />
        {kind === 'abbot' && <path d="M10 9 V17 M7.5 11.5 H12.5" stroke="#fff" strokeWidth="1.2" />}
      </g>
    </g>
  );
}
