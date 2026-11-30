/**
 * Servidor de Agartha: sirve la página y maneja las salas online con Socket.IO.
 *   npm run dev    -> desarrollo (Vite integrado, recarga en caliente)
 *   npm start      -> producción (sirve la carpeta dist/)
 */
import compression from 'compression';
import express from 'express';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { Server, type Socket } from 'socket.io';
import type { ClientToServer, ServerToClient } from '../shared/protocol';
import * as R from './rooms';

const ROOT = path.resolve(import.meta.dirname, '../..');

export interface ServerOptions {
  port: number;
  /** Producción: sirve dist/. Desarrollo: Vite integrado. 'none': solo Socket.IO (tests). */
  web: 'prod' | 'dev' | 'none';
  /** Archivo donde se guardan las salas (null = no guardar). */
  saveFile: string | null;
}

export async function startServer(opts: ServerOptions) {
const SAVE_FILE = opts.saveFile;
const app = express();
const server = http.createServer(app);
const io = new Server<ClientToServer, ServerToClient, object, { token?: string; code?: string }>(server, {
  cors: { origin: true },
});

app.get('/salud', (_req, res) => { res.json({ ok: true, salas: R.allRooms().length }); });

// ───────────────────────── Persistencia simple ─────────────────────────
function load() {
  if (!SAVE_FILE) return;
  try {
    const data = JSON.parse(fs.readFileSync(SAVE_FILE, 'utf8')) as R.Room[];
    R.restoreRooms(data);
    console.log(`Salas recuperadas: ${data.length}`);
  } catch { /* primera vez */ }
}
let saveTimer: NodeJS.Timeout | null = null;
function saveSoon() {
  if (saveTimer) return;
  if (!SAVE_FILE) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    fs.mkdirSync(path.dirname(SAVE_FILE), { recursive: true });
    const data = R.allRooms().map((r) => ({ ...r, seats: r.seats.map((s) => ({ ...s, sockets: [] })) }));
    fs.writeFileSync(SAVE_FILE, JSON.stringify(data));
  }, 1000);
}
load();
const sweeper = setInterval(() => { R.sweep(); saveSoon(); }, 10 * 60_000);
// Reloj del modo en vivo
const clock = setInterval(() => {
  for (const room of R.allRooms()) if (R.tick(room)) broadcast(room);
}, 500);

// ───────────────────────── Salas ─────────────────────────
function broadcast(room: R.Room) {
  room.lastActivity = Date.now();
  for (const seat of room.seats) for (const sid of seat.sockets) io.to(sid).emit('room:state', R.viewFor(room, seat.token));
  // espectadores
  for (const sid of io.sockets.adapter.rooms.get(`sala:${room.code}`) ?? []) {
    const s = io.sockets.sockets.get(sid);
    const tok = s?.data.token;
    if (tok && R.seatOf(room, tok) === null) s!.emit('room:state', R.viewFor(room, tok));
  }
  saveSoon();
}

function attach(socket: Socket<ClientToServer, ServerToClient>, room: R.Room, token: string) {
  detach(socket);
  socket.data.token = token;
  socket.data.code = room.code;
  socket.join(`sala:${room.code}`);
  const seat = R.seatOf(room, token);
  if (seat !== null) room.seats[seat].sockets.add(socket.id);
}

function detach(socket: Socket<ClientToServer, ServerToClient>) {
  const code = socket.data.code;
  if (!code) return;
  const room = R.getRoom(code);
  socket.leave(`sala:${code}`);
  socket.data.code = undefined;
  if (!room) return;
  for (const s of room.seats) s.sockets.delete(socket.id);
  broadcast(room);
}

function guard<A extends unknown[]>(fn: (...a: A) => void, ack: (r: { ok: false; error: string }) => void) {
  return (...a: A) => {
    try {
      fn(...a);
    } catch (e) {
      if (e instanceof R.RoomError) ack({ ok: false, error: e.message });
      else {
        console.error(e);
        ack({ ok: false, error: 'Error inesperado del servidor' });
      }
    }
  };
}

io.on('connection', (socket) => {
  const current = () => {
    const room = socket.data.code ? R.getRoom(socket.data.code) : undefined;
    if (!room || !socket.data.token) throw new R.RoomError('No estás en una sala');
    return { room, token: socket.data.token };
  };

  socket.on('room:create', (p, ack) => guard(() => {
    if (!p?.token) throw new R.RoomError('Falta identificación');
    const room = R.createRoom(p.token, p.name);
    attach(socket, room, p.token);
    ack({ ok: true, code: room.code });
    broadcast(room);
  }, ack)());

  socket.on('room:join', (p, ack) => guard(() => {
    const room = R.getRoom(p?.code ?? '');
    if (!room) throw new R.RoomError('No existe una sala con ese código');
    R.joinRoom(room, p.token, p.name);
    attach(socket, room, p.token);
    ack({ ok: true });
    broadcast(room);
  }, ack)());

  socket.on('room:leave', () => {
    try {
      const { room, token } = current();
      R.leave(room, token);
      detach(socket);
      if (R.getRoom(room.code)) broadcast(room);
    } catch { /* nada */ }
  });

  socket.on('seat:update', (p, ack) => guard(() => {
    const { room, token } = current();
    R.updateSeat(room, token, p);
    ack({ ok: true });
    broadcast(room);
  }, ack)());

  socket.on('room:options', (p, ack) => guard(() => {
    const { room, token } = current();
    R.setOptions(room, token, p);
    ack({ ok: true });
    broadcast(room);
  }, ack)());

  socket.on('room:turnSeconds', (p, ack) => guard(() => {
    const { room, token } = current();
    R.setTurnSeconds(room, token, Number(p?.seconds));
    ack({ ok: true });
    broadcast(room);
  }, ack)());

  socket.on('room:kick', (p, ack) => guard(() => {
    const { room, token } = current();
    const kicked = room.seats[p.seat];
    R.kick(room, token, p.seat);
    for (const sid of kicked?.sockets ?? []) io.sockets.sockets.get(sid)?.emit('room:state', R.viewFor(room, kicked.token));
    ack({ ok: true });
    broadcast(room);
  }, ack)());

  socket.on('room:start', (ack) => guard(() => {
    const { room, token } = current();
    R.start(room, token);
    ack({ ok: true });
    broadcast(room);
  }, ack)());

  socket.on('room:restart', (ack) => guard(() => {
    const { room, token } = current();
    R.restart(room, token);
    ack({ ok: true });
    broadcast(room);
  }, ack)());

  socket.on('game:action', (a, ack) => guard(() => {
    const { room, token } = current();
    R.act(room, token, a);
    ack({ ok: true });
    broadcast(room);
  }, ack)());

  socket.on('disconnect', () => detach(socket));
});

// ───────────────────────── Página ─────────────────────────
  if (opts.web === 'prod') {
    const dist = path.join(ROOT, 'dist');
    app.use(compression());
    app.use('/assets', express.static(path.join(dist, 'assets'), { immutable: true, maxAge: '30d' }));
    app.use(express.static(dist));
    app.get(/.*/, (_req, res) => res.sendFile(path.join(dist, 'index.html')));
  } else if (opts.web === 'dev') {
    const { createServer } = await import('vite');
    const vite = await createServer({ root: ROOT, server: { middlewareMode: true, hmr: { server } }, appType: 'spa' });
    app.use(vite.middlewares);
  }
  await new Promise<void>((res) => server.listen(opts.port, res));
  const port = (server.address() as { port: number }).port;
  return {
    port,
    close: async () => {
      clearInterval(sweeper);
      clearInterval(clock);
      if (saveTimer) clearTimeout(saveTimer);
      io.close();
      await new Promise((r) => server.close(r));
    },
  };
}
