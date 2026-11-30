import { describe, expect, it } from 'vitest';
import * as R from '../src/server/rooms';
import { legalPlacements } from '../src/engine';

describe('reloj del modo en vivo', () => {
  it('vence el turno, juega solo, pasa al siguiente y reinicia el reloj', () => {
    const room = R.createRoom('h', 'Host');
    R.joinRoom(room, 'p2', 'Dos');
    R.joinRoom(room, 'p3', 'Tres');
    R.setTurnSeconds(room, 'h', 30);
    R.start(room, 'h');
    const t0 = room.deadline!;
    expect(t0).toBeGreaterThan(Date.now() + 29_000);
    expect(R.tick(room, t0 - 1)).toBe(false); // todavía no
    expect(R.tick(room, t0 + 1)).toBe(true);
    expect(room.game!.current).toBe(1);
    expect(room.game!.timeouts).toHaveLength(1);
    expect(room.deadline).toBe(t0 + 1 + 30_000);
    // si el jugador juega a tiempo, el reloj se reinicia para el siguiente
    const before = room.deadline!;
    const g = room.game!;
    const p = legalPlacements(g.board, g.drawn!, g.river)[0];
    R.act(room, 'p2', { type: 'place', ...p });
    expect(room.deadline).toBe(before); // colocar no cambia de turno
    R.act(room, 'p2', { type: 'skip' });
    expect(room.game!.current).toBe(2);
    expect(room.deadline).not.toBe(before);
  });

  it('por turnos (0): no hay reloj', () => {
    const room = R.createRoom('h2', 'Host');
    R.joinRoom(room, 'x', 'X');
    R.start(room, 'h2');
    expect(room.deadline).toBeNull();
    expect(R.tick(room, Date.now() + 1e9)).toBe(false);
  });

  it('una vez empezada, los nuevos entran como espectadores y los de antes recuperan su asiento', () => {
    const room = R.createRoom('h3', 'Host');
    R.joinRoom(room, 'y', 'Y');
    R.start(room, 'h3');
    expect(R.joinRoom(room, 'nuevo', 'Nuevo')).toBeNull();
    expect(R.joinRoom(room, 'y', 'Y')).toBe(1);
  });
});
