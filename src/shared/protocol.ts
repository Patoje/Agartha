import type { Action, GameOptions, GameState } from '../engine';

/** Estado de la partida tal como lo ve un jugador: sin el orden del mazo. */
export type PublicGame = Omit<GameState, 'deck' | 'rng'> & { deckCount: number };

export interface SeatInfo {
  name: string;
  color: string;
  connected: boolean;
  isHost: boolean;
}

export interface RoomState {
  code: string;
  seats: SeatInfo[];
  options: GameOptions;
  /** Índice del asiento de quien recibe el mensaje (null = espectador). */
  you: number | null;
  game: PublicGame | null;
  /** 0 = por turnos (sin límite); si no, segundos por turno (modo en vivo). */
  turnSeconds: number;
  /** Cuánto le queda al turno actual, en ms (null si no hay reloj). */
  turnRemainingMs: number | null;
}

export type Ack<T = object> = ({ ok: true } & T) | { ok: false; error: string };

export interface ClientToServer {
  'room:create': (p: { token: string; name: string }, ack: (r: Ack<{ code: string }>) => void) => void;
  'room:join': (p: { token: string; name: string; code: string }, ack: (r: Ack) => void) => void;
  'room:leave': () => void;
  'seat:update': (p: { name?: string; color?: string }, ack: (r: Ack) => void) => void;
  'room:options': (p: GameOptions, ack: (r: Ack) => void) => void;
  'room:turnSeconds': (p: { seconds: number }, ack: (r: Ack) => void) => void;
  'room:kick': (p: { seat: number }, ack: (r: Ack) => void) => void;
  'room:start': (ack: (r: Ack) => void) => void;
  'room:restart': (ack: (r: Ack) => void) => void;
  'game:action': (a: Action, ack: (r: Ack) => void) => void;
}

export interface ServerToClient {
  'room:state': (s: RoomState) => void;
}

export const PLAYER_COLORS = [
  { name: 'Rojo', value: '#d8433b' },
  { name: 'Azul', value: '#3b6fd8' },
  { name: 'Verde', value: '#3aa655' },
  { name: 'Amarillo', value: '#e8c23a' },
  { name: 'Negro', value: '#3a3a3a' },
  { name: 'Rosa', value: '#e46fb0' },
];
