/**
 * Arranque del servidor de Agartha.
 *   npm run dev    -> desarrollo (Vite integrado)
 *   npm start      -> producción (sirve dist/)
 */
import path from 'node:path';
import { startServer } from './app';

const port = Number(process.env.PORT) || 3000;
const prod = process.env.NODE_ENV === 'production';
const root = path.resolve(import.meta.dirname, '../..');

startServer({ port, web: prod ? 'prod' : 'dev', saveFile: path.join(root, 'data', 'rooms.json') }).then((s) =>
  console.log(`Agartha escuchando en http://localhost:${s.port}`),
);
