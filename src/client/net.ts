import { useEffect, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import type { Ack, ClientToServer, RoomState, ServerToClient } from '../shared/protocol';

/** Identidad del jugador en este navegador (para volver a su asiento si se corta). */
export function myToken(): string {
  let t = localStorage.getItem('agartha.token');
  if (!t) {
    t = crypto.randomUUID();
    localStorage.setItem('agartha.token', t);
  }
  return t;
}

export const savedName = () => localStorage.getItem('agartha.name') ?? '';
export const saveName = (n: string) => localStorage.setItem('agartha.name', n);

let socket: Socket<ServerToClient, ClientToServer> | null = null;
export function getSocket() {
  if (!socket) socket = io({ transports: ['websocket', 'polling'] });
  return socket;
}

/** Llama a un evento del servidor y espera su respuesta. */
export function call<K extends keyof ClientToServer>(ev: K, ...args: unknown[]): Promise<Ack<Record<string, unknown>>> {
  return new Promise((resolve) => {
    const s = getSocket();
    const timer = setTimeout(() => resolve({ ok: false, error: 'El servidor no responde' }), 8000);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (s.emit as any)(ev, ...args, (r: Ack<Record<string, unknown>>) => { clearTimeout(timer); resolve(r); });
  });
}

/** Estado de la sala + conexión. Se reengancha solo a la sala si se corta la conexión. */
export function useRoom(code: string | null, name: string) {
  const [room, setRoom] = useState<RoomState | null>(null);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!code) return;
    const s = getSocket();
    const join = async () => {
      const r = await call('room:join', { token: myToken(), name, code });
      if (!r.ok) setError(r.error);
      else setError(null);
    };
    const onState = (st: RoomState) => setRoom(st);
    const onConnect = () => { setConnected(true); join(); };
    const onDisconnect = () => setConnected(false);
    s.on('room:state', onState);
    s.on('connect', onConnect);
    s.on('disconnect', onDisconnect);
    if (s.connected) onConnect();
    return () => {
      s.off('room:state', onState);
      s.off('connect', onConnect);
      s.off('disconnect', onDisconnect);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code]);

  return { room, connected, error };
}
