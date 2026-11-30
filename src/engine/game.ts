import { computeFeatures, segKey, type Board, type Feature, type FeatureMap } from './features';
import { DIRS, key, N, type Side } from './geometry';
import { nextRandom, shuffle } from './rng';
import { allTiles, BASE_START_TILE, edgeAt, getTile, RIVER_LAKE, RIVER_SOURCE, type SegType } from './tiles';

// ───────────────────────────── Tipos ─────────────────────────────

export interface GameOptions {
  /** Granjeros en los campos (puntúan al final). */
  farmers: boolean;
  /** Mini-expansión del Abad (monasterios y jardines). */
  abbot: boolean;
  /** Meeple grande (cuenta doble), de Posadas y Catedrales. */
  largeMeeple: boolean;
  /** El Río: se arranca con el nacimiento y se colocan primero las losetas de río. */
  river: boolean;
  /** Exp. 1: Posadas y Catedrales (18 losetas: posadas y catedrales). */
  innsCathedrals?: boolean;
  /** Exp. 2: Comerciantes y Constructores (24 losetas: mercancías, constructor y cerdo). */
  tradersBuilders?: boolean;
}

export const DEFAULT_OPTIONS: GameOptions = {
  farmers: true, abbot: true, largeMeeple: true, river: true, innsCathedrals: false, tradersBuilders: false,
};

export type Goods = 'wine' | 'grain' | 'cloth';
export const GOODS: Goods[] = ['wine', 'grain', 'cloth'];

/** Estado del río mientras se construye. */
export interface RiverState {
  /** Último giro hecho (1 = derecha, 3 = izquierda). No se puede repetir. */
  lastTurn: 1 | 3 | null;
  /** Dirección hacia la que el río nunca puede volver (contraria al nacimiento). */
  forbiddenFlow: Side;
}

export type MeepleKind = 'normal' | 'large' | 'abbot' | 'builder' | 'pig';
/** Los que cuentan para la mayoría (seguidores). El constructor y el cerdo no. */
export const FOLLOWERS: MeepleKind[] = ['normal', 'large', 'abbot'];

export interface PlayerState {
  name: string;
  color: string;
  score: number;
  supply: Record<MeepleKind, number>;
  /** Mercancías juntadas (Comerciantes y Constructores). */
  goods: Record<Goods, number>;
}

export interface Meeple {
  player: number;
  x: number;
  y: number;
  seg: number;
  kind: MeepleKind;
}

export type Phase = 'place' | 'meeple' | 'gameover';

export interface ScoreEvent {
  turn: number;
  player: number;
  points: number;
  feature: SegType | 'abbot' | Goods;
  tiles: number;
  final: boolean;
}

export interface GameState {
  options: GameOptions;
  players: PlayerState[];
  board: Board;
  /** Mazo boca abajo: el próximo es el último elemento. Secreto (el servidor no lo envía). */
  deck: string[];
  discarded: string[];
  current: number;
  phase: Phase;
  drawn: string | null;
  lastPlaced: { x: number; y: number } | null;
  meeples: Meeple[];
  scores: ScoreEvent[];
  rng: number;
  turn: number;
  river: RiverState | null;
  /** Turnos que se jugaron solos porque se acabó el tiempo (modo en vivo). */
  timeouts?: { turn: number; player: number }[];
  /** Constructor: el jugador ganó un segundo turno seguido / está jugándolo. */
  builderBonus?: boolean;
  inBonus?: boolean;
}

export type Action =
  | { type: 'place'; x: number; y: number; rot: number }
  | { type: 'meeple'; seg: number; kind: MeepleKind }
  | { type: 'skip' }
  | { type: 'returnAbbot' };

export interface Placement {
  x: number;
  y: number;
  rot: number;
}

export interface MeepleSpot {
  seg: number;
  type: SegType;
  kinds: MeepleKind[];
}

export class IllegalMove extends Error {}

const STRENGTH: Record<MeepleKind, number> = { normal: 1, large: 2, abbot: 1, builder: 0, pig: 0 };
export const MEEPLES_PER_PLAYER = 7;

// ───────────────────────────── Creación ─────────────────────────────

export function createGame(
  players: { name: string; color: string }[],
  options: GameOptions = DEFAULT_OPTIONS,
  seed = Date.now(),
): GameState {
  if (players.length < 2 || players.length > 6) throw new Error('Se juega de 2 a 6 jugadores');

  const tilesOf = (exp: string) =>
    allTiles().filter((t) => t.def.expansion === exp).flatMap((t) => Array<string>(t.def.count).fill(t.def.id));

  const base = tilesOf('base');
  if (options.innsCathedrals) base.push(...tilesOf('innsCathedrals'));
  if (options.tradersBuilders) base.push(...tilesOf('tradersBuilders'));
  let start = BASE_START_TILE;
  let rng = seed | 0;
  let shuffled: string[];
  if (options.river) {
    // La loseta inicial del base se mezcla con las demás; arriba del mazo va el río y el lago al final del río.
    start = RIVER_SOURCE;
    const [b, r1] = shuffle(base, rng);
    const riverTiles = tilesOf('river').filter((t) => t !== RIVER_SOURCE && t !== RIVER_LAKE);
    const [rv, r2] = shuffle(riverTiles, r1);
    rng = r2;
    shuffled = [...b, RIVER_LAKE, ...rv]; // se roba desde el final
  } else {
    base.splice(base.indexOf(BASE_START_TILE), 1);
    [shuffled, rng] = shuffle(base, rng);
  }

  const state: GameState = {
    options,
    players: players.map((p) => ({
      name: p.name,
      color: p.color,
      score: 0,
      supply: {
        normal: MEEPLES_PER_PLAYER, large: options.largeMeeple ? 1 : 0, abbot: options.abbot ? 1 : 0,
        builder: options.tradersBuilders ? 1 : 0, pig: options.tradersBuilders ? 1 : 0,
      },
      goods: { wine: 0, grain: 0, cloth: 0 },
    })),
    board: { [key(0, 0)]: { tileId: start, rot: 0 } },
    deck: shuffled,
    discarded: [],
    current: 0,
    phase: 'place',
    drawn: null,
    lastPlaced: null,
    meeples: [],
    scores: [],
    rng,
    turn: 1,
    river: options.river ? { lastTurn: null, forbiddenFlow: N } : null,
  };
  drawNext(state);
  return state;
}

// ───────────────────────────── Colocación ─────────────────────────────

export function canPlace(board: Board, tileId: string, x: number, y: number, rot: number): boolean {
  if (board[key(x, y)]) return false;
  const info = getTile(tileId);
  let touching = 0;
  for (let side = 0 as Side; side < 4; side = (side + 1) as Side) {
    const [dx, dy] = DIRS[side];
    const nb = board[key(x + dx, y + dy)];
    if (!nb) continue;
    touching++;
    const mine = edgeAt(info, side, rot);
    const theirs = edgeAt(getTile(nb.tileId), ((side + 2) % 4) as Side, nb.rot);
    if (mine !== theirs) return false;
  }
  return touching > 0;
}

/** Casilleros vacíos pegados al tablero. */
export function frontier(board: Board): [number, number][] {
  const seen = new Set<string>();
  const out: [number, number][] = [];
  for (const k of Object.keys(board)) {
    const [x, y] = k.split(',').map(Number);
    for (const [dx, dy] of DIRS) {
      const nk = key(x + dx, y + dy);
      if (!board[nk] && !seen.has(nk)) {
        seen.add(nk);
        out.push([x + dx, y + dy]);
      }
    }
  }
  return out;
}

/** Lados (del tablero) por donde pasa el río en una loseta rotada. */
function riverSides(tileId: string, rot: number): Side[] {
  const info = getTile(tileId);
  return ([0, 1, 2, 3] as Side[]).filter((s) => edgeAt(info, s, rot) === 'river');
}

/**
 * Reglas extra del río. Devuelve el giro que produce (0 recto, 1 derecha, 3 izquierda)
 * o null si la colocación no es válida.
 */
export function riverTurn(board: Board, tileId: string, x: number, y: number, rot: number, river: RiverState | null): number | null {
  const sides = riverSides(tileId, rot);
  if (!sides.length) return 0;
  // Debe continuar el río: al menos un lado de río tocando otro río.
  const entry = sides.find((s) => {
    const [dx, dy] = DIRS[s];
    return !!board[key(x + dx, y + dy)];
  });
  if (entry === undefined) return null;
  if (sides.length === 1 || !river) return 0; // lago
  const exit = sides.find((s) => s !== entry)!;
  if (exit === river.forbiddenFlow) return null; // nunca vuelve hacia el nacimiento
  const flow = (entry + 2) % 4;
  const turn = (exit - flow + 4) % 4;
  if (turn !== 0 && turn === river.lastTurn) return null; // sin dos curvas seguidas al mismo lado
  return turn;
}

export function legalPlacements(board: Board, tileId: string, river: RiverState | null = null): Placement[] {
  const out: Placement[] = [];
  for (const [x, y] of frontier(board))
    for (let rot = 0; rot < 4; rot++)
      if (canPlace(board, tileId, x, y, rot) && riverTurn(board, tileId, x, y, rot, river) !== null) out.push({ x, y, rot });
  return out;
}

// ───────────────────────────── Seguidores ─────────────────────────────

function meeplesByFeature(state: GameState, fm: FeatureMap): Map<string, Meeple[]> {
  const out = new Map<string, Meeple[]>();
  for (const m of state.meeples) {
    const fid = fm.bySeg.get(segKey(m))!;
    if (!out.has(fid)) out.set(fid, []);
    out.get(fid)!.push(m);
  }
  return out;
}

/** Dónde puede poner un seguidor el jugador actual en la loseta recién colocada. */
export function meepleSpots(state: GameState, fm: FeatureMap = computeFeatures(state.board)): MeepleSpot[] {
  if (state.phase !== 'meeple' || !state.lastPlaced) return [];
  const { x, y } = state.lastPlaced;
  const placed = state.board[key(x, y)];
  const supply = state.players[state.current].supply;
  const occupied = meeplesByFeature(state, fm);
  const spots: MeepleSpot[] = [];

  getTile(placed.tileId).def.segments.forEach((seg, i) => {
    const fid = fm.bySeg.get(segKey({ x, y, seg: i }))!;
    const here = occupied.get(fid) ?? [];
    if (here.length) {
      // Constructor (camino/ciudad) y cerdo (campo): solo donde ya tenés un seguidor y todavía no están.
      const mine = here.some((m) => m.player === state.current && (m.kind === 'normal' || m.kind === 'large'));
      const special: MeepleKind | null = seg.type === 'city' || seg.type === 'road' ? 'builder' : seg.type === 'field' ? 'pig' : null;
      if (mine && special && supply[special] > 0 && !here.some((m) => m.player === state.current && m.kind === special))
        spots.push({ seg: i, type: seg.type, kinds: [special] });
      return;
    }
    let kinds: MeepleKind[] = [];
    switch (seg.type) {
      case 'city':
      case 'road':
        kinds = ['normal', 'large'];
        break;
      case 'field':
        kinds = state.options.farmers ? ['normal', 'large'] : [];
        break;
      case 'monastery':
        kinds = ['normal', 'large', 'abbot'];
        break;
      case 'garden':
        kinds = ['abbot'];
        break;
      default:
        kinds = [];
    }
    kinds = kinds.filter((k) => supply[k] > 0);
    if (kinds.length) spots.push({ seg: i, type: seg.type, kinds });
  });
  return spots;
}

export function canReturnAbbot(state: GameState): boolean {
  return state.phase === 'meeple' && state.meeples.some((m) => m.player === state.current && m.kind === 'abbot');
}

// ───────────────────────────── Puntuación ─────────────────────────────

/** Puntos que vale una construcción (durante la partida si está completa, o al final). */
export function featureValue(f: Feature, fm: FeatureMap, final: boolean): number {
  switch (f.type) {
    case 'road':
      if (f.inns) return f.complete ? f.tiles.size * 2 : 0;
      return f.tiles.size;
    case 'city': {
      const base = f.tiles.size + f.shields;
      if (f.complete) return base * (f.cathedrals ? 3 : 2);
      return f.cathedrals ? 0 : base;
    }
    case 'monastery':
    case 'garden':
      return 1 + f.neighbors;
    case 'field': {
      if (!final) return 0;
      let n = 0;
      for (const cid of f.adjCities) if (fm.features.get(cid)?.complete) n++;
      return n * 3;
    }
    default:
      return 0;
  }
}

/** Jugadores con mayoría en una construcción (empates: todos). */
export function majority(meeples: Meeple[]): number[] {
  const strength = new Map<number, number>();
  for (const m of meeples) strength.set(m.player, (strength.get(m.player) ?? 0) + STRENGTH[m.kind]);
  const max = Math.max(0, ...strength.values());
  if (max === 0) return [];
  return [...strength].filter(([, s]) => s === max).map(([p]) => p);
}

function award(state: GameState, f: Feature, ms: Meeple[], fm: FeatureMap, final: boolean): void {
  const points = featureValue(f, fm, final);
  if (points <= 0) return;
  for (const p of majority(ms)) {
    // Cerdo: +1 por cada ciudad completa del campo para su dueño
    const pig = f.type === 'field' && ms.some((m) => m.player === p && m.kind === 'pig') ? points / 3 : 0;
    state.players[p].score += points + pig;
    state.scores.push({ turn: state.turn, player: p, points: points + pig, feature: f.type, tiles: f.tiles.size, final });
  }
}

/** El constructor y el cerdo vuelven si su dueño ya no tiene seguidores en esa construcción. */
function sweepHelpers(state: GameState, fm: FeatureMap): void {
  const byF = meeplesByFeature(state, fm);
  const back: Meeple[] = [];
  for (const ms of byF.values())
    for (const h of ms)
      if ((h.kind === 'builder' || h.kind === 'pig') && !ms.some((m) => m.player === h.player && FOLLOWERS.includes(m.kind)))
        back.push(h);
  if (back.length) returnMeeples(state, back);
}

function returnMeeples(state: GameState, ms: Meeple[]): void {
  for (const m of ms) state.players[m.player].supply[m.kind]++;
  state.meeples = state.meeples.filter((m) => !ms.includes(m));
}

/** Puntúa lo que se completó con la loseta recién colocada. */
function scoreCompleted(state: GameState): void {
  const fm = computeFeatures(state.board);
  const byF = meeplesByFeature(state, fm);
  const { x, y } = state.lastPlaced!;
  const candidates = new Set<string>();

  const placed = state.board[key(x, y)];
  getTile(placed.tileId).def.segments.forEach((_, i) => candidates.add(fm.bySeg.get(segKey({ x, y, seg: i }))!));
  for (let dx = -1; dx <= 1; dx++)
    for (let dy = -1; dy <= 1; dy++) {
      const nb = state.board[key(x + dx, y + dy)];
      if (!nb) continue;
      getTile(nb.tileId).def.segments.forEach((s, i) => {
        if (s.type === 'monastery' || s.type === 'garden') candidates.add(fm.bySeg.get(segKey({ x: x + dx, y: y + dy, seg: i }))!);
      });
    }

  for (const fid of candidates) {
    const f = fm.features.get(fid)!;
    if (!f.complete || f.type === 'field') continue;
    // Mercancías: se las lleva quien completa la ciudad, haya o no seguidores
    if (f.type === 'city') {
      for (const r of f.segs) {
        const g = getTile(state.board[key(r.x, r.y)].tileId).def.segments[r.seg].goods;
        if (g) state.players[state.current].goods[g]++;
      }
    }
    const ms = byF.get(fid) ?? [];
    if (!ms.length) continue;
    award(state, f, ms, fm, false);
    returnMeeples(state, ms);
  }
  sweepHelpers(state, fm);
}

function finalScoring(state: GameState): void {
  const fm = computeFeatures(state.board);
  for (const [fid, ms] of meeplesByFeature(state, fm)) award(state, fm.features.get(fid)!, ms, fm, true);
  if (state.options.tradersBuilders) {
    for (const g of GOODS) {
      const max = Math.max(...state.players.map((p) => p.goods[g]));
      if (max <= 0) continue;
      state.players.forEach((p, i) => {
        if (p.goods[g] !== max) return;
        p.score += 10;
        state.scores.push({ turn: state.turn, player: i, points: 10, feature: g, tiles: 0, final: true });
      });
    }
  }
  returnMeeples(state, [...state.meeples]);
  state.phase = 'gameover';
  state.drawn = null;
}

// ───────────────────────────── Turnos ─────────────────────────────

/** Roba la próxima loseta colocable; las imposibles se descartan. Sin mazo: fin de partida. */
function drawNext(state: GameState): void {
  while (state.deck.length) {
    const t = state.deck.pop()!;
    if (legalPlacements(state.board, t, state.river).length) {
      state.drawn = t;
      state.phase = 'place';
      return;
    }
    state.discarded.push(t);
  }
  finalScoring(state);
}

function endTurn(state: GameState): void {
  scoreCompleted(state);
  if (state.builderBonus && !state.inBonus) {
    // Constructor: el mismo jugador juega otra loseta (una sola vez)
    state.inBonus = true;
  } else {
    state.inBonus = false;
    state.current = (state.current + 1) % state.players.length;
  }
  state.builderBonus = false;
  state.turn++;
  state.lastPlaced = null;
  drawNext(state);
}

/** Aplica una acción del jugador `player`. Devuelve un estado nuevo (no modifica el original). */
export function applyAction(prev: GameState, player: number, action: Action): GameState {
  if (prev.phase === 'gameover') throw new IllegalMove('La partida terminó');
  if (player !== prev.current) throw new IllegalMove('No es tu turno');
  const state: GameState = structuredClone(prev);

  switch (action.type) {
    case 'place': {
      if (state.phase !== 'place' || !state.drawn) throw new IllegalMove('Ahora no se coloca loseta');
      const rot = ((action.rot % 4) + 4) % 4;
      if (!canPlace(state.board, state.drawn, action.x, action.y, rot)) throw new IllegalMove('La loseta no encaja ahí');
      const turn = riverTurn(state.board, state.drawn, action.x, action.y, rot, state.river);
      if (turn === null) throw new IllegalMove('El río no puede seguir así');
      if (state.river && (turn === 1 || turn === 3)) state.river.lastTurn = turn;
      state.board[key(action.x, action.y)] = { tileId: state.drawn, rot };
      state.lastPlaced = { x: action.x, y: action.y };
      if (!state.inBonus && state.meeples.some((m) => m.player === player && m.kind === 'builder')) {
        const fm = computeFeatures(state.board);
        const mine = new Set(state.meeples.filter((m) => m.player === player && m.kind === 'builder').map((m) => fm.bySeg.get(segKey(m))));
        state.builderBonus = getTile(state.drawn).def.segments.some((_, i) => mine.has(fm.bySeg.get(segKey({ x: action.x, y: action.y, seg: i }))));
      }
      state.drawn = null;
      state.phase = 'meeple';
      return state;
    }
    case 'meeple': {
      if (state.phase !== 'meeple') throw new IllegalMove('Ahora no se pone seguidor');
      const spot = meepleSpots(state).find((s) => s.seg === action.seg);
      if (!spot || !spot.kinds.includes(action.kind)) throw new IllegalMove('No podés poner ese seguidor ahí');
      const { x, y } = state.lastPlaced!;
      state.players[player].supply[action.kind]--;
      state.meeples.push({ player, x, y, seg: action.seg, kind: action.kind });
      endTurn(state);
      return state;
    }
    case 'skip': {
      if (state.phase !== 'meeple') throw new IllegalMove('Primero colocá la loseta');
      endTurn(state);
      return state;
    }
    case 'returnAbbot': {
      if (!canReturnAbbot(state)) throw new IllegalMove('No tenés un abad para retirar');
      const fm = computeFeatures(state.board);
      const abbot = state.meeples.find((m) => m.player === player && m.kind === 'abbot')!;
      const f = fm.features.get(fm.bySeg.get(segKey(abbot))!)!;
      const points = featureValue(f, fm, false);
      state.players[player].score += points;
      state.scores.push({ turn: state.turn, player, points, feature: 'abbot', tiles: f.tiles.size, final: false });
      returnMeeples(state, [abbot]);
      endTurn(state);
      return state;
    }
  }
}

/**
 * Se acabó el tiempo del turno (modo en vivo): si todavía no colocó la loseta, se coloca
 * en un lugar válido al azar; no se pone seguidor y pasa el turno.
 */
export function timeoutTurn(prev: GameState): GameState {
  if (prev.phase === 'gameover') return prev;
  const player = prev.current;
  let state = prev;
  if (state.phase === 'place' && state.drawn) {
    const opts = legalPlacements(state.board, state.drawn, state.river);
    const [r, rng] = nextRandom(state.rng);
    const p = opts[Math.floor(r * opts.length)];
    state = applyAction({ ...state, rng }, player, { type: 'place', ...p });
  }
  if (state.phase === 'meeple') state = applyAction(state, player, { type: 'skip' });
  return { ...state, timeouts: [...(state.timeouts ?? []), { turn: prev.turn, player }] };
}

/** Estado visible para un jugador: sin el orden del mazo. */
export function publicView(state: GameState): Omit<GameState, 'deck' | 'rng'> & { deckCount: number } {
  const { deck, rng: _rng, ...rest } = state;
  return { ...rest, deckCount: deck.length };
}
