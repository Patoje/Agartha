import { describe, expect, it } from 'vitest';
import {
  applyAction, createGame, DEFAULT_OPTIONS, INNS_TILES, legalPlacements, meepleSpots, TRADERS_TILES,
  type Board, type GameOptions, type GameState, type Meeple,
} from '../src/engine';

const ALL: GameOptions = { ...DEFAULT_OPTIONS, innsCathedrals: true, tradersBuilders: true };
const players = (n: number) => Array.from({ length: n }, (_, i) => ({ name: `J${i + 1}`, color: `c${i}` }));

function scenario(board: Board, drawn: string, meeples: Meeple[] = [], deck: string[] = ['base.B', 'base.B', 'base.B'], opts = ALL): GameState {
  const g = createGame(players(2), { ...opts, river: false }, 1);
  const s: GameState = { ...g, board, drawn, phase: 'place', deck, meeples, river: null };
  for (const m of meeples) s.players[m.player].supply[m.kind]--;
  return s;
}
const play = (g: GameState, x: number, y: number, rot: number, m?: { seg: number; kind?: Meeple['kind'] }) => {
  g = applyAction(g, g.current, { type: 'place', x, y, rot });
  return m ? applyAction(g, g.current, { type: 'meeple', seg: m.seg, kind: m.kind ?? 'normal' }) : applyAction(g, g.current, { type: 'skip' });
};

describe('losetas de la Big Box', () => {
  it('Posadas y Catedrales: 18 losetas, 6 posadas, 2 catedrales', () => {
    expect(INNS_TILES.reduce((n, t) => n + t.count, 0)).toBe(18);
    expect(INNS_TILES.filter((t) => t.segments.some((s) => s.inn))).toHaveLength(6);
    expect(INNS_TILES.filter((t) => t.segments.some((s) => s.cathedral))).toHaveLength(2);
  });
  it('Comerciantes y Constructores: 24 losetas; 9 vino, 6 trigo, 5 tela', () => {
    expect(TRADERS_TILES).toHaveLength(24);
    const count = (g: string) => TRADERS_TILES.filter((t) => t.segments.some((s) => s.goods === g)).length;
    expect([count('wine'), count('grain'), count('cloth')]).toEqual([9, 6, 5]);
  });
  it('vienen apagadas por defecto y se suman al mazo al activarlas', () => {
    expect(DEFAULT_OPTIONS.innsCathedrals).toBe(false);
    expect(DEFAULT_OPTIONS.tradersBuilders).toBe(false);
    const g = createGame(players(2), ALL, 1);
    expect(g.deck.length + 2).toBe(84 + 18 + 24); // + inicial + la que está en mano
    expect(createGame(players(2), DEFAULT_OPTIONS, 1).deck.length + 2).toBe(84);
  });
});

describe('Posadas y Catedrales', () => {
  it('camino completo con posada: 2 puntos por loseta', () => {
    const board: Board = { '0,0': { tileId: 'base.W', rot: 0 }, '1,0': { tileId: 'ic.B', rot: 0 } };
    let g = scenario(board, 'base.W', [{ player: 0, x: 0, y: 0, seg: 0, kind: 'normal' }]);
    g = play(g, 2, 0, 0);
    expect(g.players[0].score).toBe(6);
  });
  it('camino incompleto con posada: 0 al final', () => {
    let g = scenario({ '0,0': { tileId: 'ic.B', rot: 0 } }, 'base.B', [{ player: 0, x: 0, y: 0, seg: 0, kind: 'normal' }], []);
    g = play(g, 0, 1, 0);
    expect(g.phase).toBe('gameover');
    expect(g.players[0].score).toBe(0);
  });
  it('ciudad completa con catedral: 3 puntos por loseta', () => {
    const board: Board = {
      '0,0': { tileId: 'ic.Ka', rot: 0 }, '0,-1': { tileId: 'base.E', rot: 2 },
      '1,0': { tileId: 'base.E', rot: 3 }, '-1,0': { tileId: 'base.E', rot: 1 },
    };
    let g = scenario(board, 'base.E', [{ player: 1, x: 0, y: 0, seg: 0, kind: 'normal' }]);
    g = play(g, 0, 1, 0);
    expect(g.players[1].score).toBe(15);
  });
  it('ciudad incompleta con catedral: 0 al final', () => {
    let g = scenario({ '0,0': { tileId: 'ic.Ka', rot: 0 } }, 'base.E', [{ player: 1, x: 0, y: 0, seg: 0, kind: 'normal' }], []);
    g = play(g, 0, 1, 0);
    expect(g.players[1].score).toBe(0);
  });
  it('el campo interior de la ciudad en anillo acepta granjero', () => {
    let g = scenario({ '0,0': { tileId: 'base.E', rot: 2 } }, 'ic.H');
    g = applyAction(g, 0, { type: 'place', x: 0, y: 1, rot: 0 });
    expect(meepleSpots(g).some((s) => s.type === 'field')).toBe(true);
  });
});

describe('Comerciantes y Constructores', () => {
  it('las mercancías son de quien cierra la ciudad, aunque no tenga seguidores', () => {
    const board: Board = { '0,0': { tileId: 'tb.G', rot: 0 }, '0,-1': { tileId: 'base.E', rot: 2 } };
    let g = scenario(board, 'base.E', [{ player: 1, x: 0, y: 0, seg: 0, kind: 'normal' }]);
    g = play(g, -1, 0, 1); // jugador 0 cierra la ciudad de trigo
    expect(g.players[0].goods.grain).toBe(1);
    expect(g.players[1].goods.grain).toBe(0);
    expect(g.players[1].score).toBe(6); // la ciudad la cobra el caballero
  });
  it('al final: 10 puntos para quien más tiene de cada mercancía (empates: todos)', () => {
    let g = scenario({ '0,0': { tileId: 'base.B', rot: 0 } }, 'base.B', [], []);
    g.players[0].goods = { wine: 2, grain: 1, cloth: 0 };
    g.players[1].goods = { wine: 2, grain: 0, cloth: 0 };
    g = play(g, 1, 0, 0);
    expect(g.players.map((p) => p.score)).toEqual([20, 10]);
  });
  it('constructor: solo donde ya tenés un seguidor; al extender ese camino jugás otra loseta', () => {
    // J1 tiene un ladrón en el camino de D. Mazo (se roba del final): U, B(J2), U, U.
    let g = scenario({ '0,0': { tileId: 'base.D', rot: 0 } }, 'base.U', [{ player: 0, x: 0, y: 0, seg: 1, kind: 'normal' }],
      ['base.B', 'base.U', 'base.U', 'base.B']);
    g = applyAction(g, 0, { type: 'place', x: 1, y: 0, rot: 1 });
    const spot = meepleSpots(g).find((s) => s.type === 'road')!;
    expect(spot.kinds).toEqual(['builder']);
    g = applyAction(g, 0, { type: 'meeple', seg: spot.seg, kind: 'builder' });
    expect(g.current).toBe(1); // ponerlo no da turno extra
    g = play(g, 0, 1, 0); // J2 juega un monasterio debajo
    expect(g.current).toBe(0);
    g = play(g, 2, 0, 1); // J1 extiende su camino con constructor
    expect(g.current).toBe(0); // ¡turno doble!
    expect(g.inBonus).toBe(true);
    g = play(g, 3, 0, 1); // vuelve a extender, pero no hay tercer turno
    expect(g.current).toBe(1);
  });
  it('el constructor vuelve cuando se puntúa la construcción', () => {
    const board: Board = { '0,0': { tileId: 'base.W', rot: 0 }, '1,0': { tileId: 'base.U', rot: 1 } };
    let g = scenario(board, 'base.W', [
      { player: 0, x: 0, y: 0, seg: 0, kind: 'normal' }, { player: 0, x: 1, y: 0, seg: 0, kind: 'builder' },
    ]);
    g = play(g, 2, 0, 0);
    expect(g.players[0].score).toBe(3);
    expect(g.players[0].supply.builder).toBe(1);
    expect(g.meeples).toHaveLength(0);
  });
  it('cerdo: el granjero cobra 4 por ciudad en vez de 3', () => {
    const board: Board = { '0,0': { tileId: 'base.D', rot: 0 }, '0,-1': { tileId: 'base.E', rot: 2 } };
    let g = scenario(board, 'base.B', [
      { player: 0, x: 0, y: 0, seg: 2, kind: 'normal' }, { player: 0, x: 0, y: 0, seg: 2, kind: 'pig' },
    ], []);
    g = play(g, 0, 1, 0);
    expect(g.players[0].score).toBe(4);
    expect(g.players[0].supply.pig).toBe(1);
  });
});

describe('partidas completas con todas las expansiones', () => {
  it('40 partidas al azar de 2 a 6 jugadores terminan bien', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const n = 2 + (seed % 5);
      let g = createGame(players(n), { ...ALL, river: seed % 2 === 0 }, seed);
      let r = seed * 7919;
      const rand = (k: number) => { r = (r * 16807) % 2147483647; return r % k; };
      let guard = 0;
      while (g.phase !== 'gameover' && guard++ < 400) {
        const p = legalPlacements(g.board, g.drawn!, g.river);
        g = applyAction(g, g.current, { type: 'place', ...p[rand(p.length)] });
        const spots = meepleSpots(g);
        if (spots.length && rand(3) > 0) {
          const s = spots[rand(spots.length)];
          g = applyAction(g, g.current, { type: 'meeple', seg: s.seg, kind: s.kinds[rand(s.kinds.length)] });
        } else g = applyAction(g, g.current, { type: 'skip' });
      }
      expect(g.phase).toBe('gameover');
      expect(Object.keys(g.board).length + g.discarded.length).toBe(seed % 2 === 0 ? 126 : 114);
      expect(g.meeples).toHaveLength(0);
      for (const p of g.players) expect(p.supply).toEqual({ normal: 7, large: 1, abbot: 1, builder: 1, pig: 1 });
      expect(g.players.reduce((s, p) => s + p.goods.wine + p.goods.grain + p.goods.cloth, 0)).toBeLessThanOrEqual(20);
    }
  }, 120_000);
});
