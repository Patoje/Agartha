import { describe, expect, it } from 'vitest';
import {
  applyAction, BASE_TILES, DEFAULT_OPTIONS, RIVER_TILES, riverTurn, canPlace, computeFeatures, createGame, edgeAt, getTile, key, legalPlacements,
  majority, meepleSpots, oppositePoint, segKey, type Board, type GameState,
} from '../src/engine';

const PLAYERS = [
  { name: 'Ana', color: 'red' },
  { name: 'Beto', color: 'blue' },
];

/** Partida con un tablero armado a mano y la loseta `drawn` en mano. */
function scenario(board: Board, drawn: string, opts: Partial<GameState> = {}): GameState {
  const g = createGame(PLAYERS, undefined, 1);
  return { ...g, board, drawn, phase: 'place', deck: ['base.B', 'base.B', 'base.B'], ...opts };
}

describe('losetas', () => {
  it('el juego base tiene 72 losetas', () => {
    expect(BASE_TILES.reduce((n, t) => n + t.count, 0)).toBe(72);
  });

  it('cantidades por letra coinciden con la tabla oficial', () => {
    const expected: Record<string, number> = { A: 2, B: 4, C: 1, D: 4, E: 5, F: 2, G: 1, H: 3, I: 2, J: 3, K: 3, L: 3,
      M: 2, N: 3, O: 2, P: 3, Q: 1, R: 3, S: 2, T: 1, U: 8, V: 9, W: 4, X: 1 };
    const got: Record<string, number> = {};
    for (const t of BASE_TILES) got[t.letter] = (got[t.letter] ?? 0) + t.count;
    expect(got).toEqual(expected);
  });

  it('10 escudos y 8 jardines', () => {
    const count = (pred: (t: (typeof BASE_TILES)[number]) => number) => BASE_TILES.reduce((n, t) => n + pred(t) * t.count, 0);
    expect(count((t) => t.segments.filter((s) => s.shield).length)).toBe(10);
    expect(count((t) => t.segments.filter((s) => s.type === 'garden').length)).toBe(8);
  });

  it('bordes de la loseta inicial D: ciudad N, camino E-O, campo S', () => {
    const d = getTile('base.D');
    expect(d.edges).toEqual(['city', 'road', 'field', 'road']);
    expect(edgeAt(d, 1, 1)).toBe('city'); // rotada 90°: la ciudad mira al Este
  });

  it('puntos opuestos', () => {
    expect(oppositePoint(0)).toBe(8); // NO de arriba toca SO del de arriba
    expect(oppositePoint(1)).toBe(7);
    expect(oppositePoint(4)).toBe(10);
    expect(oppositePoint(3)).toBe(11);
  });
});

describe('colocación', () => {
  it('la primera loseta encaja en algún lugar', () => {
    const g = createGame(PLAYERS, undefined, 42);
    expect(g.drawn).toBeTruthy();
    expect(legalPlacements(g.board, g.drawn!, g.river).length).toBeGreaterThan(0);
  });

  it('ciudad con ciudad, campo no con ciudad', () => {
    const board: Board = { '0,0': { tileId: 'base.D', rot: 0 } };
    // E (ciudad al N) arriba de D: su lado S es campo, toca la ciudad de D -> ilegal
    expect(canPlace(board, 'base.E', 0, -1, 0)).toBe(false);
    // E rotada 180°: ciudad al S, toca la ciudad de D -> legal
    expect(canPlace(board, 'base.E', 0, -1, 2)).toBe(true);
    // no se puede poner lejos
    expect(canPlace(board, 'base.E', 5, 5, 0)).toBe(false);
  });
});

describe('construcciones y puntuación', () => {
  it('ciudad de 2 losetas completa = 4 puntos', () => {
    let g = scenario({ '0,0': { tileId: 'base.D', rot: 0 } }, 'base.E');
    g = applyAction(g, 0, { type: 'place', x: 0, y: -1, rot: 2 });
    const spots = meepleSpots(g);
    const citySeg = spots.find((s) => s.type === 'city')!;
    g = applyAction(g, 0, { type: 'meeple', seg: citySeg.seg, kind: 'normal' });
    expect(g.players[0].score).toBe(4);
    expect(g.players[0].supply.normal).toBe(7);
    expect(g.meeples).toHaveLength(0);
  });

  it('escudos suman 2 en ciudad completa', () => {
    // M (esquina con escudo N+O) rotada para cerrar con ciudades E
    const board: Board = {
      '0,0': { tileId: 'base.M', rot: 0 }, // ciudad N y O
      '0,-1': { tileId: 'base.E', rot: 2 }, // ciudad S, cierra el N
    };
    let g = scenario(board, 'base.E');
    g = { ...g, meeples: [{ player: 1, x: 0, y: 0, seg: 0, kind: 'normal' }], players: g.players.map((p, i) => i === 1 ? { ...p, supply: { ...p.supply, normal: 6 } } : p) };
    g = applyAction(g, 0, { type: 'place', x: -1, y: 0, rot: 1 }); // ciudad mirando al E
    g = applyAction(g, 0, { type: 'skip' });
    // 3 losetas + 1 escudo = (3+1)*2 = 8
    expect(g.players[1].score).toBe(8);
  });

  it('camino cerrado entre dos finales', () => {
    // W (cruce) - U rotada (horizontal) - W: camino de 3 losetas
    const board: Board = {
      '0,0': { tileId: 'base.W', rot: 0 }, // caminos E, S, O
      '1,0': { tileId: 'base.U', rot: 1 }, // camino E-O
    };
    let g = scenario(board, 'base.W');
    g = { ...g, meeples: [{ player: 0, x: 1, y: 0, seg: 0, kind: 'normal' }] };
    g = applyAction(g, 0, { type: 'place', x: 2, y: 0, rot: 0 }); // tiene camino al O
    g = applyAction(g, 0, { type: 'skip' });
    expect(g.players[0].score).toBe(3);
  });

  it('monasterio completo = 9', () => {
    const board: Board = {};
    for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) board[key(x, y)] = { tileId: 'base.B', rot: 0 };
    delete board['1,1'];
    let g = scenario(board, 'base.B', { meeples: [{ player: 1, x: 0, y: 0, seg: 0, kind: 'normal' }] });
    g = applyAction(g, 0, { type: 'place', x: 1, y: 1, rot: 0 });
    g = applyAction(g, 0, { type: 'skip' });
    expect(g.players[1].score).toBe(9);
  });

  it('no se puede poner seguidor en construcción ocupada', () => {
    let g = scenario({ '0,0': { tileId: 'base.D', rot: 0 } }, 'base.U', {
      meeples: [{ player: 1, x: 0, y: 0, seg: 1, kind: 'normal' }], // ladrón en el camino de D
    });
    g = applyAction(g, 0, { type: 'place', x: 1, y: 0, rot: 1 });
    expect(meepleSpots(g).some((s) => s.type === 'road')).toBe(false);
    expect(() => applyAction(g, 0, { type: 'meeple', seg: 0, kind: 'normal' })).toThrow();
  });

  it('mayoría: meeple grande le gana a uno normal; empate comparte', () => {
    const m = (player: number, kind: 'normal' | 'large') => ({ player, x: 0, y: 0, seg: 0, kind });
    expect(majority([m(0, 'large'), m(1, 'normal')])).toEqual([0]);
    expect(majority([m(0, 'normal'), m(1, 'normal')]).sort()).toEqual([0, 1]);
    expect(majority([m(0, 'large'), m(1, 'normal'), m(1, 'normal')]).sort()).toEqual([0, 1]);
  });

  it('campo: el granjero suma 3 por ciudad completa vecina al final', () => {
    // Ciudad de 2 losetas cerrada (D + E) y granjero en el campo norte de D
    const board: Board = {
      '0,0': { tileId: 'base.D', rot: 0 },
      '0,-1': { tileId: 'base.E', rot: 2 },
    };
    const fm = computeFeatures(board);
    const city = fm.features.get(fm.bySeg.get(segKey({ x: 0, y: 0, seg: 0 }))!)!;
    expect(city.complete).toBe(true);
    const farm = fm.features.get(fm.bySeg.get(segKey({ x: 0, y: 0, seg: 2 }))!)!;
    expect(farm.adjCities.has(city.id)).toBe(true);
    // el campo norte de D (puntos 3, 11) se une al campo de E por los lados E/O? No: E y O de D son camino.
    // Partida que termina enseguida: mazo vacío.
    let g = scenario(board, 'base.U', { deck: [], meeples: [{ player: 0, x: 0, y: 0, seg: 2, kind: 'normal' }] });
    g = applyAction(g, 0, { type: 'place', x: 1, y: 0, rot: 1 });
    g = applyAction(g, 0, { type: 'skip' });
    expect(g.phase).toBe('gameover');
    expect(g.players[0].score).toBe(3);
  });

  it('final: ciudad incompleta vale 1 por loseta y escudo; camino incompleto 1 por loseta', () => {
    const board: Board = { '0,0': { tileId: 'base.F', rot: 0 } }; // ciudad E-O con escudo
    let g = scenario(board, 'base.U', { deck: [], meeples: [{ player: 1, x: 0, y: 0, seg: 0, kind: 'normal' }] });
    g = applyAction(g, 0, { type: 'place', x: 0, y: -1, rot: 1 }); // camino horizontal arriba (campo con campo)
    const road = meepleSpots(g).find((s) => s.type === 'road')!;
    g = applyAction(g, 0, { type: 'meeple', seg: road.seg, kind: 'normal' });
    expect(g.phase).toBe('gameover');
    expect(g.players[1].score).toBe(2); // 1 loseta + 1 escudo
    expect(g.players[0].score).toBe(1);
  });

  it('abad: se retira cobrando lo que vale el monasterio en ese momento', () => {
    const board: Board = { '0,0': { tileId: 'base.B', rot: 0 }, '1,0': { tileId: 'base.B', rot: 0 } };
    let g = scenario(board, 'base.B', { meeples: [{ player: 0, x: 0, y: 0, seg: 0, kind: 'abbot' }] });
    g.players[0].supply.abbot = 0;
    g = applyAction(g, 0, { type: 'place', x: 0, y: 1, rot: 0 });
    g = applyAction(g, 0, { type: 'returnAbbot' });
    expect(g.players[0].score).toBe(3); // monasterio + 2 vecinas
    expect(g.players[0].supply.abbot).toBe(1);
  });

  it('jardín solo admite al abad', () => {
    let g = scenario({ '0,0': { tileId: 'base.D', rot: 0 } }, 'base.U.jardin');
    g = applyAction(g, 0, { type: 'place', x: 0, y: 1, rot: 1 });
    const garden = meepleSpots(g).find((s) => s.type === 'garden')!;
    expect(garden.kinds).toEqual(['abbot']);
  });
});

describe('partidas simuladas', () => {
  it('100 partidas aleatorias terminan bien y conservan los seguidores', () => {
    for (let seed = 1; seed <= 100; seed++) {
      const players = seed % 2 ? PLAYERS : [...PLAYERS, { name: 'Caro', color: 'green' }, { name: 'Dani', color: 'yellow' }];
      const river = seed % 3 !== 0;
      let g = createGame(players, { ...DEFAULT_OPTIONS, river }, seed);
      let r = seed;
      const rand = (n: number) => { r = (r * 1103515245 + 12345) & 0x7fffffff; return r % n; };
      let guard = 0;
      while (g.phase !== 'gameover' && guard++ < 500) {
        const p = legalPlacements(g.board, g.drawn!, g.river);
        const pl = p[rand(p.length)];
        g = applyAction(g, g.current, { type: 'place', ...pl });
        const spots = meepleSpots(g);
        if (spots.length && rand(3) > 0) {
          const s = spots[rand(spots.length)];
          g = applyAction(g, g.current, { type: 'meeple', seg: s.seg, kind: s.kinds[rand(s.kinds.length)] });
        } else {
          g = applyAction(g, g.current, { type: 'skip' });
        }
        for (const pl2 of g.players) for (const k of ['normal', 'large', 'abbot'] as const) expect(pl2.supply[k]).toBeGreaterThanOrEqual(0);
      }
      expect(g.phase).toBe('gameover');
      expect(Object.keys(g.board).length + g.discarded.length).toBe(river ? 84 : 72);
      expect(g.meeples).toHaveLength(0);
      for (const pl2 of g.players) expect(pl2.supply).toMatchObject({ normal: 7, large: 1, abbot: 1 });
      const total = g.scores.reduce((n, s) => n + s.points, 0);
      expect(g.players.reduce((n, p) => n + p.score, 0)).toBe(total);
    }
  }, 60_000);
});

describe('el río', () => {
  it('12 losetas: arranca con el nacimiento y se roban primero las de río, el lago al final', () => {
    expect(RIVER_TILES).toHaveLength(12);
    const g = createGame(PLAYERS, DEFAULT_OPTIONS, 7);
    expect(g.board['0,0'].tileId).toBe('river.A');
    const order = [g.drawn!, ...[...g.deck].reverse()];
    expect(order.slice(0, 10).every((t) => t.startsWith('river.') && t !== 'river.L')).toBe(true);
    expect(order[10]).toBe('river.L');
    expect(order.slice(11).every((t) => t.startsWith('base.'))).toBe(true);
    expect(order.length).toBe(83);
  });

  it('el río tiene que continuar desde su extremo', () => {
    const board = { '0,0': { tileId: 'river.A', rot: 0 } };
    const river = { lastTurn: null, forbiddenFlow: 0 as const };
    // D (recto N-S) debajo del nacimiento: válido
    expect(legalPlacements(board, 'river.D', river)).toContainEqual({ x: 0, y: 1, rot: 0 });
    // no se puede pegar al costado sin conectar el río
    expect(legalPlacements(board, 'river.D', river).every((p) => p.x === 0 && p.y === 1)).toBe(true);
  });

  it('no se permiten dos curvas seguidas hacia el mismo lado', () => {
    // nacimiento (río sale al S), curva G: canónica N-O. Entrando por N y saliendo por O = giro a la derecha (de S a O).
    const board = { '0,0': { tileId: 'river.A', rot: 0 }, '0,1': { tileId: 'river.G', rot: 0 } };
    expect(riverTurn({ '0,0': { tileId: 'river.A', rot: 0 } }, 'river.G', 0, 1, 0, { lastTurn: null, forbiddenFlow: 0 })).toBe(1);
    // ahora el río va hacia el O: otra curva a la derecha lo mandaría al N (prohibido de todas formas);
    // una curva a la izquierda (O -> S) sí vale
    const river = { lastTurn: 1 as const, forbiddenFlow: 0 as const };
    const opts = legalPlacements(board, 'river.G', river);
    expect(opts.length).toBeGreaterThan(0);
    for (const p of opts) expect(riverTurn(board, 'river.G', p.x, p.y, p.rot, river)).toBe(3);
  });

  it('las losetas comunes no pueden tapar el río', () => {
    const board = { '0,0': { tileId: 'river.A', rot: 0 } };
    expect(legalPlacements(board, 'base.B').some((p) => p.x === 0 && p.y === 1)).toBe(false);
  });
});
