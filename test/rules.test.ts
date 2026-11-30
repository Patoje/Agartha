import { describe, expect, it } from 'vitest';
import {
  applyAction, createGame, DEFAULT_OPTIONS, legalPlacements, meepleSpots, timeoutTurn,
  type Board, type GameState, type Meeple,
} from '../src/engine';

const COLORS = ['#d8433b', '#3b6fd8', '#3aa655', '#e8c23a', '#3a3a3a', '#e46fb0'];
const players = (n: number) => Array.from({ length: n }, (_, i) => ({ name: `J${i + 1}`, color: COLORS[i] }));

/** Partida armada a mano: tablero, loseta en mano, seguidores ya puestos (descontados de la reserva). */
function scenario(board: Board, drawn: string, meeples: Meeple[] = [], deck: string[] = ['base.B', 'base.B', 'base.B'], n = 2): GameState {
  const g = createGame(players(n), { ...DEFAULT_OPTIONS, river: false }, 1);
  const s: GameState = { ...g, board, drawn, phase: 'place', deck, meeples, river: null };
  for (const m of meeples) s.players[m.player].supply[m.kind]--;
  return s;
}

const play = (g: GameState, x: number, y: number, rot: number, meeple?: { seg: number; kind?: Meeple['kind'] }) => {
  g = applyAction(g, g.current, { type: 'place', x, y, rot });
  return meeple ? applyAction(g, g.current, { type: 'meeple', seg: meeple.seg, kind: meeple.kind ?? 'normal' })
    : applyAction(g, g.current, { type: 'skip' });
};

describe('turnos con 5 jugadores', () => {
  it('cada uno arranca con 7 seguidores, 1 grande y 1 abad, y los turnos rotan 1→5→1', () => {
    let g = createGame(players(5), DEFAULT_OPTIONS, 3);
    for (const p of g.players) expect(p.supply).toMatchObject({ normal: 7, large: 1, abbot: 1 });
    const order: number[] = [];
    for (let i = 0; i < 11; i++) {
      order.push(g.current);
      const p = legalPlacements(g.board, g.drawn!, g.river)[0];
      g = play(g, p.x, p.y, p.rot);
    }
    expect(order).toEqual([0, 1, 2, 3, 4, 0, 1, 2, 3, 4, 0]);
    expect(g.turn).toBe(12);
  });

  it('no se puede jugar fuera de turno ni hacer pasos en otro orden', () => {
    const g = createGame(players(5), DEFAULT_OPTIONS, 3);
    const p = legalPlacements(g.board, g.drawn!, g.river)[0];
    expect(() => applyAction(g, 1, { type: 'place', ...p })).toThrow('No es tu turno');
    expect(() => applyAction(g, 0, { type: 'skip' })).toThrow();
    const g2 = applyAction(g, 0, { type: 'place', ...p });
    expect(() => applyAction(g2, 0, { type: 'place', ...p })).toThrow();
  });

  it('6 jugadores también; 7 no', () => {
    expect(createGame(players(6)).players).toHaveLength(6);
    expect(() => createGame(players(7))).toThrow();
    expect(() => createGame(players(1))).toThrow();
  });
});

describe('ciudades', () => {
  it('dos jugadores empatados en una ciudad cobran los dos y recuperan sus seguidores', () => {
    const board: Board = { '0,0': { tileId: 'base.E', rot: 2 }, '0,2': { tileId: 'base.E', rot: 0 } };
    let g = scenario(board, 'base.G', [
      { player: 0, x: 0, y: 0, seg: 0, kind: 'normal' },
      { player: 1, x: 0, y: 2, seg: 0, kind: 'normal' },
    ]);
    g = play(g, 0, 1, 0); // G une las dos: ciudad de 3 losetas
    expect(g.players.map((p) => p.score)).toEqual([6, 6]);
    expect(g.players.map((p) => p.supply.normal)).toEqual([7, 7]);
    expect(g.meeples).toHaveLength(0);
  });

  it('mayoría: 2 caballeros contra 1 se lleva todo; al perdedor igual le vuelve el seguidor', () => {
    const board: Board = {
      '-1,1': { tileId: 'base.E', rot: 1 }, '1,1': { tileId: 'base.E', rot: 3 },
      '0,0': { tileId: 'base.E', rot: 2 }, '0,2': { tileId: 'base.E', rot: 0 },
    };
    let g = scenario(board, 'base.C', [
      { player: 0, x: -1, y: 1, seg: 0, kind: 'normal' },
      { player: 0, x: 1, y: 1, seg: 0, kind: 'normal' },
      { player: 1, x: 0, y: 0, seg: 0, kind: 'normal' },
    ]);
    g = play(g, 0, 1, 0); // ciudad de 5 losetas + 1 escudo = 12
    expect(g.players.map((p) => p.score)).toEqual([12, 0]);
    expect(g.players.map((p) => p.supply.normal)).toEqual([7, 7]);
  });

  it('el seguidor grande gana contra uno normal y vuelve a la reserva', () => {
    const board: Board = { '0,0': { tileId: 'base.E', rot: 2 }, '0,2': { tileId: 'base.E', rot: 0 } };
    let g = scenario(board, 'base.G', [
      { player: 0, x: 0, y: 0, seg: 0, kind: 'large' },
      { player: 1, x: 0, y: 2, seg: 0, kind: 'normal' },
    ]);
    g = play(g, 0, 1, 0);
    expect(g.players.map((p) => p.score)).toEqual([6, 0]);
    expect(g.players[0].supply.large).toBe(1);
    expect(g.players[1].supply.normal).toBe(7);
  });

  it('el que pone el seguidor en la loseta que cierra la ciudad cobra en el mismo turno', () => {
    let g = scenario({ '0,0': { tileId: 'base.D', rot: 0 } }, 'base.E');
    g = applyAction(g, 0, { type: 'place', x: 0, y: -1, rot: 2 });
    const city = meepleSpots(g).find((s) => s.type === 'city')!;
    g = applyAction(g, 0, { type: 'meeple', seg: city.seg, kind: 'normal' });
    expect(g.players[0].score).toBe(4);
    expect(g.players[0].supply.normal).toBe(7);
  });
});

describe('caminos', () => {
  it('un camino en círculo se cierra y vale 1 por loseta', () => {
    const board: Board = {
      '0,0': { tileId: 'base.V', rot: 3 }, '1,0': { tileId: 'base.V', rot: 0 }, '1,1': { tileId: 'base.V', rot: 1 },
    };
    let g = scenario(board, 'base.V', [{ player: 1, x: 0, y: 0, seg: 0, kind: 'normal' }]);
    g = play(g, 0, 1, 2);
    expect(g.players[1].score).toBe(4);
    expect(g.players[1].supply.normal).toBe(7);
  });

  it('no se puede poner un ladrón en un camino ocupado más allá (a varias losetas)', () => {
    const board: Board = { '0,0': { tileId: 'base.D', rot: 0 }, '1,0': { tileId: 'base.U', rot: 1 } };
    let g = scenario(board, 'base.U', [{ player: 1, x: 0, y: 0, seg: 1, kind: 'normal' }]);
    g = applyAction(g, 0, { type: 'place', x: 2, y: 0, rot: 1 });
    expect(meepleSpots(g).some((s) => s.type === 'road')).toBe(false);
    expect(meepleSpots(g).some((s) => s.type === 'field')).toBe(true);
  });

  it('dos caminos con ladrones distintos que se unen: cobran ambos', () => {
    // W (cruce) ... U ... W: ladrones en cada punta; la U del medio los une y cierra
    const board: Board = { '0,0': { tileId: 'base.W', rot: 0 }, '2,0': { tileId: 'base.W', rot: 0 } };
    let g = scenario(board, 'base.U', [
      { player: 0, x: 0, y: 0, seg: 0, kind: 'normal' }, // camino al E de la primera W
      { player: 1, x: 2, y: 0, seg: 2, kind: 'normal' }, // camino al O de la segunda W
    ]);
    g = play(g, 1, 0, 1);
    expect(g.players.map((p) => p.score)).toEqual([3, 3]);
  });
});

describe('monasterios, abad y jardines', () => {
  it('monasterio incompleto al final: 1 + vecinas', () => {
    const board: Board = { '0,0': { tileId: 'base.B', rot: 0 }, '1,0': { tileId: 'base.B', rot: 0 } };
    let g = scenario(board, 'base.B', [{ player: 0, x: 0, y: 0, seg: 0, kind: 'normal' }], []);
    g = play(g, 0, 1, 0);
    expect(g.phase).toBe('gameover');
    expect(g.players[0].score).toBe(3);
    expect(g.players[0].supply.normal).toBe(7);
  });

  it('abad en un jardín rodeado: 9 puntos y vuelve el abad', () => {
    const board: Board = {
      '0,0': { tileId: 'base.E.jardin', rot: 0 }, '0,-1': { tileId: 'base.E', rot: 2 },
      '1,-1': { tileId: 'base.B', rot: 0 }, '-1,-1': { tileId: 'base.B', rot: 0 },
      '1,0': { tileId: 'base.B', rot: 0 }, '-1,0': { tileId: 'base.B', rot: 0 },
      '0,1': { tileId: 'base.B', rot: 0 }, '-1,1': { tileId: 'base.B', rot: 0 },
    };
    let g = scenario(board, 'base.B', [{ player: 0, x: 0, y: 0, seg: 2, kind: 'abbot' }]);
    expect(g.players[0].supply.abbot).toBe(0);
    g = play(g, 1, 1, 0);
    expect(g.players[0].score).toBe(9);
    expect(g.players[0].supply.abbot).toBe(1);
  });

  it('el abad no puede ir a ciudades ni caminos; los normales no pueden ir al jardín', () => {
    let g = scenario({ '0,0': { tileId: 'base.D', rot: 0 } }, 'base.U.jardin');
    g = applyAction(g, 0, { type: 'place', x: 0, y: 1, rot: 1 });
    for (const s of meepleSpots(g)) {
      if (s.type === 'garden') expect(s.kinds).toEqual(['abbot']);
      else expect(s.kinds).not.toContain('abbot');
    }
  });
});

describe('granjeros', () => {
  it('quedan en el campo aunque se cierre la ciudad y al final cobran 3 por cada ciudad completa', () => {
    const board: Board = { '0,0': { tileId: 'base.H', rot: 0 }, '-1,0': { tileId: 'base.E', rot: 1 } };
    let g = scenario(board, 'base.E', [{ player: 0, x: 0, y: 0, seg: 2, kind: 'normal' }], ['base.B']);
    g = play(g, 1, 0, 3); // cierra la ciudad del E
    expect(g.meeples).toHaveLength(1); // el granjero sigue
    expect(g.players[0].supply.normal).toBe(6);
    g = play(g, 0, 1, 0); // última loseta (jugador 2)
    expect(g.phase).toBe('gameover');
    expect(g.players[0].score).toBe(6);
    expect(g.players[0].supply.normal).toBe(7);
  });

  it('una ciudad incompleta no cuenta para el granjero', () => {
    const board: Board = { '0,0': { tileId: 'base.D', rot: 0 } };
    let g = scenario(board, 'base.B', [{ player: 0, x: 0, y: 0, seg: 2, kind: 'normal' }], []);
    g = play(g, 0, 1, 0);
    expect(g.players[0].score).toBe(0);
  });

  it('sin granjeros no se ofrecen los campos', () => {
    let g = createGame(players(2), { ...DEFAULT_OPTIONS, river: false, farmers: false }, 5);
    const p = legalPlacements(g.board, g.drawn!)[0];
    g = applyAction(g, 0, { type: 'place', ...p });
    expect(meepleSpots(g).some((s) => s.type === 'field')).toBe(false);
  });
});

describe('reserva de seguidores', () => {
  it('sin seguidores en la reserva no se ofrece ningún lugar', () => {
    let g = scenario({ '0,0': { tileId: 'base.D', rot: 0 } }, 'base.U');
    g.players[0].supply = { normal: 0, large: 0, abbot: 0, builder: 0, pig: 0 };
    g = applyAction(g, 0, { type: 'place', x: 1, y: 0, rot: 1 });
    expect(meepleSpots(g)).toEqual([]);
  });
});

describe('modo en vivo: tiempo agotado', () => {
  it('coloca la loseta en un lugar válido, no pone seguidor y pasa el turno', () => {
    const g = createGame(players(3), DEFAULT_OPTIONS, 9);
    const g2 = timeoutTurn(g);
    expect(g2.current).toBe(1);
    expect(g2.turn).toBe(2);
    expect(Object.keys(g2.board)).toHaveLength(2);
    expect(g2.meeples).toHaveLength(0);
    expect(g2.timeouts).toEqual([{ turn: 1, player: 0 }]);
  });

  it('si ya colocó la loseta, solo pasa el turno', () => {
    const g = createGame(players(3), DEFAULT_OPTIONS, 9);
    const p = legalPlacements(g.board, g.drawn!, g.river)[0];
    const g1 = applyAction(g, 0, { type: 'place', ...p });
    const g2 = timeoutTurn(g1);
    expect(g2.current).toBe(1);
    expect(g2.board).toEqual(g1.board);
  });

  it('una partida entera de 5 jugadores jugada solo por tiempo agotado termina bien', () => {
    let g = createGame(players(5), DEFAULT_OPTIONS, 21);
    let n = 0;
    while (g.phase !== 'gameover' && n++ < 200) g = timeoutTurn(g);
    expect(g.phase).toBe('gameover');
    expect(Object.keys(g.board).length + g.discarded.length).toBe(84);
  });
});
