import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { io as connect, type Socket } from 'socket.io-client';
import { legalPlacements, meepleSpots, type GameState } from '../src/engine';
import type { RoomState } from '../src/shared/protocol';
import { startServer } from '../src/server/app';

let server: Awaited<ReturnType<typeof startServer>>;
let url = '';

beforeAll(async () => {
  server = await startServer({ port: 0, web: 'none', saveFile: null });
  url = `http://localhost:${server.port}`;
});
afterAll(async () => { await server.close(); });

/** Un jugador conectado por Socket.IO, que guarda el último estado de sala recibido. */
class Client {
  socket: Socket;
  state: RoomState | null = null;
  waiters: (() => void)[] = [];
  constructor(public token: string, public name: string) {
    this.socket = connect(url, { transports: ['websocket'], forceNew: true });
    this.socket.on('room:state', (s: RoomState) => { this.state = s; this.waiters.splice(0).forEach((w) => w()); });
  }
  call(ev: string, ...args: unknown[]): Promise<{ ok: boolean; error?: string; code?: string }> {
    return new Promise((res) => this.socket.emit(ev, ...args, res));
  }
  /** Espera hasta que el estado cumpla la condición. */
  async until(pred: (s: RoomState) => boolean, ms = 3000) {
    const end = Date.now() + ms;
    while (!(this.state && pred(this.state))) {
      if (Date.now() > end) throw new Error(`${this.name}: timeout esperando estado`);
      await new Promise<void>((r) => { this.waiters.push(r); setTimeout(r, 50); });
    }
    return this.state!;
  }
  close() { this.socket.close(); }
}

describe('salas online', () => {
  it('crear, unirse 5 jugadores, colores distintos y errores comunes', async () => {
    const host = new Client('t-host', 'Host');
    const r = await host.call('room:create', { token: 't-host', name: 'Host' });
    expect(r.ok).toBe(true);
    const code = r.code!;
    const others = [1, 2, 3, 4].map((i) => new Client(`t-${i}`, `P${i}`));
    for (const c of others) expect((await c.call('room:join', { token: c.token, name: c.name, code })).ok).toBe(true);
    const st = await host.until((s) => s.seats.length === 5);
    expect(new Set(st.seats.map((s) => s.color)).size).toBe(5);
    expect(st.seats[0].isHost).toBe(true);

    // código inexistente
    const lost = new Client('t-x', 'X');
    expect((await lost.call('room:join', { token: 't-x', name: 'X', code: 'ZZZZZ' })).ok).toBe(false);
    lost.close();
    // color repetido
    expect((await others[0].call('seat:update', { color: st.seats[0].color })).ok).toBe(false);
    // solo el anfitrión cambia opciones y arranca
    expect((await others[0].call('room:start')).ok).toBe(false);
    expect((await others[0].call('room:turnSeconds', { seconds: 30 })).ok).toBe(false);
    [host, ...others].forEach((c) => c.close());
  });

  it('partida completa de 5 jugadores por la red, con reconexión y espectador', async () => {
    const tokens = ['a', 'b', 'c', 'd', 'e'];
    const cs = tokens.map((t) => new Client(`full-${t}`, t.toUpperCase()));
    const code = (await cs[0].call('room:create', { token: cs[0].token, name: 'A' })).code!;
    for (const c of cs.slice(1)) await c.call('room:join', { token: c.token, name: c.name, code });
    await cs[0].until((s) => s.seats.length === 5);
    expect((await cs[0].call('room:start')).ok).toBe(true);
    for (const c of cs) await c.until((s) => !!s.game);

    // Nadie ve el mazo
    expect((cs[1].state!.game as unknown as GameState).deck).toBeUndefined();
    // Jugar fuera de turno falla
    const g0 = cs[0].state!.game as unknown as GameState;
    const p0 = legalPlacements(g0.board, g0.drawn!, g0.river)[0];
    expect((await cs[1].call('game:action', { type: 'place', ...p0 })).ok).toBe(false);

    // Un espectador que llega tarde
    const spec = new Client('full-spec', 'Mirón');
    expect((await spec.call('room:join', { token: spec.token, name: 'Mirón', code })).ok).toBe(true);
    expect((await spec.until((s) => !!s.game)).you).toBeNull();

    let turns = 0;
    let reconnected = false;
    let seed = 7;
    const rand = (n: number) => { seed = (seed * 16807) % 2147483647; return seed % n; };
    for (;;) {
      const st = await cs[0].until((s) => !!s.game);
      const g = st.game as unknown as GameState;
      if (g.phase === 'gameover') break;
      const me = cs[g.current];
      // a mitad de partida, el jugador 3 se desconecta y vuelve
      if (turns === 30 && !reconnected) {
        reconnected = true;
        cs[2].close();
        await cs[0].until((s) => !s.seats[2].connected);
        cs[2] = new Client('full-c', 'C');
        expect((await cs[2].call('room:join', { token: 'full-c', name: 'C', code })).ok).toBe(true);
        const back = await cs[2].until((s) => s.seats[2].connected && !!s.game);
        expect(back.you).toBe(2);
        continue;
      }
      const opts = legalPlacements(g.board, g.drawn!, g.river);
      const pl = opts[rand(opts.length)];
      const r1 = await me.call('game:action', { type: 'place', ...pl });
      expect(r1).toEqual({ ok: true });
      const after = (await me.until((s) => s.game!.phase === 'meeple' && s.game!.turn === g.turn)).game as unknown as GameState;
      const spots = meepleSpots(after);
      const r2 = spots.length && rand(2)
        ? await me.call('game:action', { type: 'meeple', seg: spots[0].seg, kind: spots[0].kinds[0] })
        : await me.call('game:action', { type: 'skip' });
      expect(r2).toEqual({ ok: true });
      await cs[0].until((s) => s.game!.turn > g.turn || s.game!.phase === 'gameover');
      turns++;
    }
    for (const c of cs) await c.until((s) => s.game?.phase === 'gameover');
    const final = cs[4].state!.game as unknown as GameState;
    expect(turns).toBeGreaterThan(60);
    expect(final.phase).toBe('gameover');
    expect(reconnected).toBe(true);
    expect(Object.keys(final.board).length + final.discarded.length).toBe(84);
    for (const p of final.players) expect(p.supply).toMatchObject({ normal: 7, large: 1, abbot: 1 });
    // todos ven lo mismo
    for (const c of cs) expect(c.state!.game!.players.map((p) => p.score)).toEqual(final.players.map((p) => p.score));
    // el anfitrión puede volver a la sala para otra
    expect((await cs[0].call('room:restart')).ok).toBe(true);
    await cs[3].until((s) => s.game === null);
    [...cs, spec].forEach((c) => c.close());
  }, 60_000);

  it('modo en vivo: si se acaba el tiempo, juega solo y pasa el turno', async () => {
    const a = new Client('live-a', 'A');
    const b = new Client('live-b', 'B');
    const code = (await a.call('room:create', { token: a.token, name: 'A' })).code!;
    await b.call('room:join', { token: b.token, name: 'B', code });
    expect((await a.call('room:turnSeconds', { seconds: 45 })).ok).toBe(true);
    expect((await a.call('room:turnSeconds', { seconds: 7 })).ok).toBe(false); // valor no permitido
    await a.call('room:start');
    const st = await b.until((s) => !!s.game);
    expect(st.turnSeconds).toBe(45);
    expect(st.turnRemainingMs).toBeGreaterThan(40_000);
    a.close(); b.close();
  });
});
