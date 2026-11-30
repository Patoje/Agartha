import { useEffect, useMemo, useRef, useState } from 'react';
import { getTile, key, legalPlacements, meepleSpots, type GameState, type MeepleKind, type MeepleSpot } from '../engine';
import { ArtDefs, rotatePt, TileArt } from './art/TileArt';
import { Meeple } from './art/Meeple';
import { tileLayout } from './art/layout';

const T = 100; // tamaño de una loseta en unidades del tablero

interface Props {
  game: GameState;
  /** Rotación elegida para la loseta en mano. */
  rot: number;
  setRot: (r: number) => void;
  /** Si el jugador local puede actuar (en online: si es su turno). */
  canAct: boolean;
  onPlace: (x: number, y: number, rot: number) => void;
  onMeeple: (spot: MeepleSpot) => void;
  selectedKind: MeepleKind;
  /** Doble clic sobre una loseta del tablero: mostrar su información. */
  onInspect?: (tileId: string) => void;
}

export function Board({ game, rot, setRot, canAct, onPlace, onMeeple, selectedKind, onInspect }: Props) {
  const wrap = useRef<HTMLDivElement>(null);
  const [view, setView] = useState({ x: 0, y: 0, s: 1 });
  const [size, setSize] = useState({ w: 800, h: 600 });
  const [hover, setHover] = useState<{ x: number; y: number } | null>(null);
  const drag = useRef<{ sx: number; sy: number; vx: number; vy: number; moved: boolean } | null>(null);
  // Táctil: dedos apoyados (para pellizcar) y casillero elegido esperando confirmación
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ d: number; s: number; cx: number; cy: number; vx: number; vy: number } | null>(null);
  const [touch, setTouch] = useState(() => typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches);
  const [pending, setPending] = useState<{ x: number; y: number } | null>(null);
  useEffect(() => { setPending(null); }, [game.turn, game.phase]);

  // Tamaño del contenedor
  useEffect(() => {
    const el = wrap.current!;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    setSize({ w: el.clientWidth, h: el.clientHeight });
    // centrar el tablero al abrir (también al recargar una partida guardada)
    const keys = Object.keys(game.board).map((k) => k.split(',').map(Number));
    const xs = keys.map((k) => k[0]);
    const ys = keys.map((k) => k[1]);
    const cx = ((Math.min(...xs) + Math.max(...xs) + 1) / 2) * T;
    const cy = ((Math.min(...ys) + Math.max(...ys) + 1) / 2) * T;
    const s = keys.length < 6 ? 1.4 : 1;
    setView({ x: el.clientWidth / 2 - cx * s, y: el.clientHeight / 2 - cy * s, s });
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const legal = useMemo(() => {
    const m = new Map<string, number[]>();
    if (game.phase !== 'place' || !game.drawn) return m;
    for (const p of legalPlacements(game.board, game.drawn, game.river)) {
      const k = key(p.x, p.y);
      if (!m.has(k)) m.set(k, []);
      m.get(k)!.push(p.rot);
    }
    return m;
  }, [game.board, game.drawn, game.phase, game.river]);

  const spots = useMemo(() => (canAct ? meepleSpots(game) : []), [game, canAct]);

  /** Rotación a mostrar en un casillero: la elegida si es válida, si no la siguiente válida. */
  const rotFor = (k: string): number | null => {
    const rots = legal.get(k);
    if (!rots?.length) return null;
    for (let i = 0; i < 4; i++) {
      const r = (rot + i) % 4;
      if (rots.includes(r)) return r;
    }
    return null;
  };

  // Teclado: R / E rota
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
      if (e.key === 'r' || e.key === 'R') rotateNext(1);
      if (e.key === 'e' || e.key === 'E' || e.key === 'q' || e.key === 'Q') rotateNext(3);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const rotateNext = (dir: 1 | 3) => {
    // si estamos sobre un casillero (o hay uno elegido en el celular), saltar a la próxima rotación válida ahí
    const target = touch ? pending : hover;
    const rots = target ? legal.get(key(target.x, target.y)) : undefined;
    const base = target ? rotFor(key(target.x, target.y)) ?? rot : rot;
    for (let i = 1; i <= 4; i++) {
      const r = (base + dir * i) % 4;
      if (!rots || rots.includes(r)) { setRot(r); return; }
    }
  };

  const toBoard = (cx: number, cy: number) => {
    const r = wrap.current!.getBoundingClientRect();
    return { bx: (cx - r.left - view.x) / view.s, by: (cy - r.top - view.y) / view.s };
  };

  const onWheel = (e: React.WheelEvent) => {
    const r = wrap.current!.getBoundingClientRect();
    const mx = e.clientX - r.left;
    const my = e.clientY - r.top;
    const s = Math.min(2.5, Math.max(0.25, view.s * (e.deltaY < 0 ? 1.12 : 1 / 1.12)));
    setView({ s, x: mx - ((mx - view.x) * s) / view.s, y: my - ((my - view.y) * s) / view.s });
  };

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button === 2) return;
    if (e.pointerType === 'touch' && !touch) setTouch(true);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2) {
      // empieza el pellizco: se cancela el arrastre
      const [a, b] = [...pointers.current.values()];
      const r = wrap.current!.getBoundingClientRect();
      pinch.current = { d: Math.hypot(a.x - b.x, a.y - b.y), s: view.s, cx: (a.x + b.x) / 2 - r.left, cy: (a.y + b.y) / 2 - r.top, vx: view.x, vy: view.y };
      if (drag.current) drag.current.moved = true;
      return;
    }
    drag.current = { sx: e.clientX, sy: e.clientY, vx: view.x, vy: view.y, moved: false };
    (e.target as Element).setPointerCapture?.(e.pointerId);
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (pointers.current.has(e.pointerId)) pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const pz = pinch.current;
    if (pz && pointers.current.size >= 2) {
      const [a, b] = [...pointers.current.values()];
      const s = Math.min(2.5, Math.max(0.25, pz.s * (Math.hypot(a.x - b.x, a.y - b.y) / pz.d)));
      setView({ s, x: pz.cx - ((pz.cx - pz.vx) * s) / pz.s, y: pz.cy - ((pz.cy - pz.vy) * s) / pz.s });
      return;
    }
    const d = drag.current;
    if (d) {
      const dx = e.clientX - d.sx;
      const dy = e.clientY - d.sy;
      if (Math.abs(dx) + Math.abs(dy) > 4) d.moved = true;
      if (d.moved) setView((v) => ({ ...v, x: d.vx + dx, y: d.vy + dy }));
    }
    const { bx, by } = toBoard(e.clientX, e.clientY);
    const x = Math.floor(bx / T);
    const y = Math.floor(by / T);
    if (!hover || hover.x !== x || hover.y !== y) setHover({ x, y });
  };
  const onPointerUp = (e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId);
    if (pinch.current) {
      if (pointers.current.size < 2) pinch.current = null;
      drag.current = null;
      return;
    }
    const d = drag.current;
    drag.current = null;
    if (d?.moved || !canAct) return;
    const { bx, by } = toBoard(e.clientX, e.clientY);
    const x = Math.floor(bx / T);
    const y = Math.floor(by / T);
    if (game.phase === 'place') {
      const r = rotFor(key(x, y));
      if (r === null) { if (touch) setPending(null); return; }
      // En el celular: primer toque elige el lugar, segundo toque (o "Colocar") confirma
      if (touch && !(pending && pending.x === x && pending.y === y)) {
        setPending({ x, y });
        setRot(r);
        return;
      }
      onPlace(x, y, r);
    }
  };
  const confirmPending = () => {
    if (!pending) return;
    const r = rotFor(key(pending.x, pending.y));
    if (r !== null) onPlace(pending.x, pending.y, r);
  };

  const centerOn = () => {
    const keys = Object.keys(game.board).map((k) => k.split(',').map(Number));
    const xs = keys.map((k) => k[0]);
    const ys = keys.map((k) => k[1]);
    const cx = ((Math.min(...xs) + Math.max(...xs) + 1) / 2) * T;
    const cy = ((Math.min(...ys) + Math.max(...ys) + 1) / 2) * T;
    setView((v) => ({ ...v, x: size.w / 2 - cx * v.s, y: size.h / 2 - cy * v.s }));
  };

  const ghostAt = touch ? pending : hover;
  const hoverKey = ghostAt ? key(ghostAt.x, ghostAt.y) : null;
  const ghostRot = hoverKey ? rotFor(hoverKey) : null;
  const last = game.lastPlaced;

  return (
    <div
      ref={wrap}
      className={`board ${touch ? 'touch' : ''}`}
      onWheel={onWheel}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerLeave={() => setHover(null)}
      onPointerCancel={(e) => { pointers.current.delete(e.pointerId); pinch.current = null; drag.current = null; }}
      onDoubleClick={(e) => {
        const { bx, by } = toBoard(e.clientX, e.clientY);
        const t = game.board[key(Math.floor(bx / T), Math.floor(by / T))];
        if (t) onInspect?.(t.tileId);
      }}
      onContextMenu={(e) => { e.preventDefault(); if (game.phase === 'place') rotateNext(1); }}
    >
      <svg width={size.w} height={size.h}>
        <ArtDefs />
        <g transform={`translate(${view.x} ${view.y}) scale(${view.s})`}>
          {/* Losetas */}
          {Object.entries(game.board).map(([k, pt]) => {
            const [x, y] = k.split(',').map(Number);
            return (
              <g key={k} transform={`translate(${x * T} ${y * T})`}>
                <rect x="1.2" y="2.4" width={T} height={T} fill="#2a1d0f" opacity="0.55" />
                <rect x="0" y="0" width={T} height={T + 1.6} fill="#c4ad7f" />
                <g transform={`rotate(${pt.rot * 90} 50 50)`}><TileArt tileId={pt.tileId} /></g>
              </g>
            );
          })}

          {/* Última loseta */}
          {last && (
            <rect x={last.x * T + 1.5} y={last.y * T + 1.5} width={T - 3} height={T - 3} fill="none"
              stroke={game.players[game.phase === 'meeple' ? game.current : (game.current + game.players.length - 1) % game.players.length].color}
              strokeWidth="3" strokeDasharray={game.phase === 'meeple' ? '8 4' : undefined} opacity="0.9" />
          )}

          {/* Casilleros posibles */}
          {canAct && game.phase === 'place' && [...legal.keys()].map((k) => {
            const [x, y] = k.split(',').map(Number);
            return <rect key={k} className="slot" x={x * T + 4} y={y * T + 4} width={T - 8} height={T - 8} rx="6" />;
          })}

          {/* Fantasma de la loseta en mano */}
          {canAct && game.phase === 'place' && game.drawn && ghostAt && ghostRot !== null && (
            <g transform={`translate(${ghostAt.x * T} ${ghostAt.y * T}) rotate(${ghostRot * 90} 50 50)`} opacity={touch ? 0.92 : 0.8} style={{ pointerEvents: 'none' }}>
              <TileArt tileId={game.drawn} />
            </g>
          )}

          {/* Seguidores */}
          {game.meeples.map((m, i) => {
            const pt = game.board[key(m.x, m.y)];
            const seg = getTile(pt.tileId).def.segments[m.seg];
            const [ax, ay] = rotatePt(tileLayout(pt.tileId).anchors[m.seg], pt.rot);
            return <Meeple key={i} x={m.x * T + ax} y={m.y * T + ay} color={game.players[m.player].color} kind={m.kind} lying={seg.type === 'field'} />;
          })}

          {/* Lugares donde se puede poner un seguidor */}
          {game.phase === 'meeple' && last && spots.map((s) => {
            const pt = game.board[key(last.x, last.y)];
            const [ax, ay] = rotatePt(tileLayout(pt.tileId).anchors[s.seg], pt.rot);
            const usable = s.kinds.includes(selectedKind);
            return (
              <g key={s.seg} className={`spot ${usable ? '' : 'other'}`} transform={`translate(${last.x * T + ax} ${last.y * T + ay})`}
                onPointerUp={(e) => { e.stopPropagation(); onMeeple(s); }} onPointerDown={(e) => e.stopPropagation()}>
                <circle r={touch ? 17 : 11} />
                <title>{SPOT_NAMES[s.type]}</title>
              </g>
            );
          })}
        </g>
      </svg>
      {touch && canAct && game.phase === 'place' && pending && (
        <div className="touch-confirm" onPointerDown={(e) => e.stopPropagation()} onPointerUp={(e) => e.stopPropagation()}>
          <button onClick={() => rotateNext(3)} title="Rotar a la izquierda">⟲</button>
          <button onClick={() => rotateNext(1)} title="Rotar a la derecha">⟳</button>
          <button className="primary" onClick={confirmPending}>✓ Colocar</button>
          <button onClick={() => setPending(null)} title="Elegir otro lugar">✕</button>
        </div>
      )}
      {touch && canAct && game.phase === 'place' && !pending && <div className="touch-hint">Tocá un casillero marcado para ver cómo queda</div>}
      <div className="board-tools">
        <button onClick={() => setView((v) => ({ ...v, s: Math.min(2.5, v.s * 1.2) }))} title="Acercar">＋</button>
        <button onClick={() => setView((v) => ({ ...v, s: Math.max(0.25, v.s / 1.2) }))} title="Alejar">－</button>
        <button onClick={centerOn} title="Centrar tablero">⌖</button>
      </div>
    </div>
  );
}

export const SPOT_NAMES: Record<string, string> = {
  city: 'Ciudad (caballero)',
  road: 'Camino (ladrón)',
  field: 'Campo (granjero)',
  monastery: 'Monasterio (monje)',
  garden: 'Jardín (abad)',
};

/** Miniatura de una loseta (para el panel lateral). */
export function TilePreview({ tileId, rot, size = 140 }: { tileId: string; rot: number; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="-4 -4 108 108">
      <ArtDefs />
      <g transform={`rotate(${rot * 90} 50 50)`} filter="url(#tileShadow)" style={{ transition: 'transform 0.15s' }}>
        <TileArt tileId={tileId} />
      </g>
    </svg>
  );
}
