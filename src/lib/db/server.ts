/// <reference types="node" />
// API local para desarrollo: expone pg.ts por HTTP (la app no puede usar `pg` directamente).
// Ejecutar: npm run api      ·  Se borra al migrar a Supabase.
import { createServer } from 'node:http';
import * as db from './pg.ts';

const FNS: Record<string, (...args: any[]) => Promise<unknown>> = {
  login: db.login,
  getUser: db.getUser,
  getCouple: db.getCouple,
  createCouple: db.createCouple,
  joinCouple: db.joinCouple,
  checkIn: db.checkIn,
  getStreak: db.getStreak,
  getAnswers: db.getAnswers,
  saveAnswer: db.saveAnswer,
  sendHeart: db.sendHeart,
};

const port = Number(process.env.API_PORT ?? 3000);

createServer(async (req, res) => {
  const send = (status: number, body: unknown) => {
    res.writeHead(status, {
      'content-type': 'application/json',
      'access-control-allow-origin': '*', // para `expo start --web`
      'access-control-allow-headers': 'content-type',
    });
    res.end(JSON.stringify(body ?? null));
  };
  if (req.method === 'OPTIONS') return send(204, null);

  const name = req.url?.match(/^\/rpc\/(\w+)$/)?.[1];
  const fn = name && Object.hasOwn(FNS, name) ? FNS[name] : undefined;
  if (req.method !== 'POST' || !fn) return send(404, { error: 'No existe' });

  try {
    let raw = '';
    for await (const chunk of req) {
      raw += chunk;
      if (raw.length > 64_000) return send(413, { error: 'Demasiado grande' });
    }
    const args = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(args)) return send(400, { error: 'Se espera un arreglo de argumentos' });
    send(200, await fn(...args));
  } catch (e) {
    if (e instanceof db.UserError) return send(400, { error: e.message });
    console.error(name, e);
    send(500, { error: 'Error del servidor' });
  }
}).listen(port, '0.0.0.0', () => console.log(`AYNI API en http://0.0.0.0:${port}`));
