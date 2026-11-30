import { applyAction, createGame, DEFAULT_OPTIONS, IllegalMove, publicView, timeoutTurn, type Action, type GameOptions, type GameState } from '../engine';
import { PLAYER_COLORS, type RoomState } from '../shared/protocol';

export interface Seat {
  token: string;
  name: string;
  color: string;
  sockets: Set<string>;
}

export interface Room {
  code: string;
  hostToken: string;
  seats: Seat[];
  options: GameOptions;
  game: GameState | null;
  /** Segundos por turno en modo en vivo; 0 = por turnos, sin límite. */
  turnSeconds: number;
  /** Momento (ms) en que se acaba el turno actual, o null. */
  deadline: number | null;
  lastActivity: number;
}

export const TURN_SECONDS = [0, 30, 45, 60, 90, 120, 180, 300];

const rooms = new Map<string, Room>();
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // sin I ni O para no confundir

export class RoomError extends Error {}

function newCode(): string {
  for (;;) {
    let c = '';
    for (let i = 0; i < 5; i++) c += ALPHABET[Math.floor(Math.random() * ALPHABET.length)];
    if (!rooms.has(c)) return c;
  }
}

const cleanName = (n: string) => (n || '').trim().slice(0, 16) || 'Jugador';

export function getRoom(code: string): Room | undefined {
  return rooms.get(code.toUpperCase());
}

export function allRooms(): Room[] {
  return [...rooms.values()];
}

export function restoreRooms(list: Room[]): void {
  for (const r of list) {
    r.seats.forEach((s) => (s.sockets = new Set()));
    r.turnSeconds ??= 0;
    // partidas guardadas con versiones anteriores
    for (const pl of r.game?.players ?? []) {
      pl.goods ??= { wine: 0, grain: 0, cloth: 0 };
      pl.supply.builder ??= 0;
      pl.supply.pig ??= 0;
    }
    r.deadline = r.game && r.turnSeconds && r.game.phase !== 'gameover' ? Date.now() + r.turnSeconds * 1000 : null;
    rooms.set(r.code, r);
  }
}

export function createRoom(token: string, name: string): Room {
  const room: Room = {
    code: newCode(),
    hostToken: token,
    seats: [{ token, name: cleanName(name), color: PLAYER_COLORS[0].value, sockets: new Set() }],
    options: { ...DEFAULT_OPTIONS },
    game: null,
    turnSeconds: 0,
    deadline: null,
    lastActivity: Date.now(),
  };
  rooms.set(room.code, room);
  return room;
}

/** Sienta a un jugador (o lo reconecta a su asiento). Devuelve el índice de asiento o null si queda de espectador. */
export function joinRoom(room: Room, token: string, name: string): number | null {
  const idx = room.seats.findIndex((s) => s.token === token);
  if (idx !== -1) {
    if (!room.game && name) room.seats[idx].name = cleanName(name);
    return idx;
  }
  if (room.game) return null; // partida empezada: entra como espectador
  if (room.seats.length >= 6) throw new RoomError('La sala está llena (máximo 6)');
  const color = PLAYER_COLORS.find((c) => !room.seats.some((s) => s.color === c.value))!.value;
  room.seats.push({ token, name: cleanName(name), color, sockets: new Set() });
  return room.seats.length - 1;
}

export function seatOf(room: Room, token: string): number | null {
  const i = room.seats.findIndex((s) => s.token === token);
  return i === -1 ? null : i;
}

export function updateSeat(room: Room, token: string, p: { name?: string; color?: string }): void {
  const i = seatOf(room, token);
  if (i === null) throw new RoomError('No estás en esta sala');
  if (room.game) throw new RoomError('La partida ya empezó');
  if (p.name !== undefined) room.seats[i].name = cleanName(p.name);
  if (p.color !== undefined) {
    if (!PLAYER_COLORS.some((c) => c.value === p.color)) throw new RoomError('Color inválido');
    if (room.seats.some((s, j) => j !== i && s.color === p.color)) throw new RoomError('Ese color ya lo tiene otro jugador');
    room.seats[i].color = p.color;
  }
}

function requireHost(room: Room, token: string) {
  if (room.hostToken !== token) throw new RoomError('Solo quien creó la sala puede hacer eso');
}

export function setOptions(room: Room, token: string, options: GameOptions): void {
  requireHost(room, token);
  if (room.game) throw new RoomError('La partida ya empezó');
  room.options = {
    farmers: !!options.farmers, abbot: !!options.abbot, largeMeeple: !!options.largeMeeple, river: !!options.river,
    innsCathedrals: !!options.innsCathedrals, tradersBuilders: !!options.tradersBuilders,
  };
}

export function setTurnSeconds(room: Room, token: string, seconds: number): void {
  requireHost(room, token);
  if (room.game && room.game.phase !== 'gameover') throw new RoomError('La partida ya empezó');
  if (!TURN_SECONDS.includes(seconds)) throw new RoomError('Tiempo inválido');
  room.turnSeconds = seconds;
}

function resetDeadline(room: Room, now = Date.now()): void {
  room.deadline = room.game && room.turnSeconds > 0 && room.game.phase !== 'gameover' ? now + room.turnSeconds * 1000 : null;
}

/** Modo en vivo: si se venció el turno, se juega solo. Devuelve true si cambió algo. */
export function tick(room: Room, now = Date.now()): boolean {
  if (!room.game || room.deadline === null || now < room.deadline) return false;
  room.game = timeoutTurn(room.game);
  resetDeadline(room, now);
  return true;
}

export function kick(room: Room, token: string, seat: number): void {
  requireHost(room, token);
  if (room.game) throw new RoomError('La partida ya empezó');
  if (room.seats[seat]?.token === room.hostToken) throw new RoomError('No te podés echar a vos mismo');
  room.seats.splice(seat, 1);
}

export function leave(room: Room, token: string): void {
  if (room.game) return; // en partida el asiento se mantiene para poder volver
  const i = seatOf(room, token);
  if (i === null) return;
  room.seats.splice(i, 1);
  if (room.hostToken === token && room.seats.length) room.hostToken = room.seats[0].token;
  if (!room.seats.length) rooms.delete(room.code);
}

export function start(room: Room, token: string): void {
  requireHost(room, token);
  if (room.game && room.game.phase !== 'gameover') throw new RoomError('La partida ya empezó');
  if (room.seats.length < 2) throw new RoomError('Hacen falta al menos 2 jugadores');
  room.game = createGame(room.seats.map((s) => ({ name: s.name, color: s.color })), room.options, (Math.random() * 2 ** 31) | 0);
  resetDeadline(room);
}

export function restart(room: Room, token: string): void {
  requireHost(room, token);
  if (!room.game || room.game.phase !== 'gameover') throw new RoomError('La partida todavía no terminó');
  room.game = null; // vuelve a la sala de espera
  room.deadline = null;
}

export function act(room: Room, token: string, action: Action): void {
  if (!room.game) throw new RoomError('La partida no empezó');
  const seat = seatOf(room, token);
  if (seat === null) throw new RoomError('Sos espectador');
  try {
    const before = room.game.turn;
    room.game = applyAction(room.game, seat, action);
    if (room.game.turn !== before || room.game.phase === 'gameover') resetDeadline(room);
  } catch (e) {
    if (e instanceof IllegalMove) throw new RoomError(e.message);
    throw e;
  }
}

export function viewFor(room: Room, token: string): RoomState {
  return {
    code: room.code,
    seats: room.seats.map((s) => ({ name: s.name, color: s.color, connected: s.sockets.size > 0, isHost: s.token === room.hostToken })),
    options: room.options,
    you: seatOf(room, token),
    game: room.game ? publicView(room.game) : null,
    turnSeconds: room.turnSeconds,
    turnRemainingMs: room.deadline === null ? null : Math.max(0, room.deadline - Date.now()),
  };
}

/** Borra salas sin actividad hace más de 12 horas. */
export function sweep(now = Date.now()): void {
  for (const [code, r] of rooms) if (now - r.lastActivity > 12 * 3600_000) rooms.delete(code);
}
