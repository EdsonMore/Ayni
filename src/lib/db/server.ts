/// <reference types="node" />
// API local para desarrollo: expone pg.ts por HTTP (la app no puede usar `pg` directamente).
// Ejecutar: npm run api      ·  Se borra al migrar a Supabase.
import { createServer, type IncomingMessage } from 'node:http';
import * as db from './pg.ts';

const FNS: Record<string, (...args: any[]) => Promise<unknown>> = {
  login: db.login,
  getUser: db.getUser,
  getCouple: db.getCouple,
  createCouple: db.createCouple,
  joinCouple: db.joinCouple,
  checkIn: db.checkIn,
  getStreak: db.getStreak,
  rescueStreak: db.rescueStreak,
  getAnswers: db.getAnswers,
  saveAnswer: db.saveAnswer,
  sendHeart: db.sendHeart,
  setStartDate: db.setStartDate,
  updateLocation: db.updateLocation,
  getDistance: db.getDistance,
  addMemory: db.addMemory,
  getMemories: db.getMemories,
  addSealedNote: db.addSealedNote,
  getSealedNotes: db.getSealedNotes,
  setMood: db.setMood,
  getMoods: db.getMoods,
  getStats: db.getStats,
  setStatus: db.setStatus,
  addToSavings: db.addToSavings,
  setSavingsGoal: db.setSavingsGoal,
  deleteMemory: db.deleteMemory,
  getAnswerHistory: db.getAnswerHistory,
  toggleReaction: db.toggleReaction,
  getMissions: db.getMissions,
  completeChallenge: db.completeChallenge,
};

const port = Number(process.env.API_PORT ?? 3000);
const RPC_MAX = 64_000;
const MEDIA_MAX = 50 * 1024 * 1024; // ponytail: 50 MB en memoria; subir en partes si se permiten videos más largos
const AVATAR_MAX = 5 * 1024 * 1024;
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type' }; // para `expo start --web`

class TooBig extends Error {}

async function readBody(req: IncomingMessage, max: number) {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > max) throw new TooBig();
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

createServer(async (req, res) => {
  const send = (status: number, body: unknown) => {
    res.writeHead(status, { 'content-type': 'application/json', ...CORS });
    res.end(JSON.stringify(body ?? null));
  };
  if (req.method === 'OPTIONS') return send(204, null);

  const url = new URL(req.url ?? '/', 'http://x');
  const rpcName = url.pathname.match(/^\/rpc\/(\w+)$/)?.[1];
  const mediaId = url.pathname.match(/^\/media\/([0-9a-f-]{36})$/i)?.[1];
  const avatarId = url.pathname.match(/^\/avatar\/([0-9a-f-]{36})$/i)?.[1];

  try {
    // POST /media/:memoryId?u=<userId>  · cuerpo = bytes crudos, content-type = tipo del archivo
    if (mediaId && req.method === 'POST') {
      const bytes = await readBody(req, MEDIA_MAX);
      await db.setMemoryMedia(url.searchParams.get('u') ?? '', mediaId, req.headers['content-type'] ?? '', bytes);
      return send(200, { ok: true });
    }

    // POST /avatar/:userId  · igual que /media, solo imágenes
    if (avatarId && req.method === 'POST') {
      const bytes = await readBody(req, AVATAR_MAX);
      await db.setAvatar(avatarId, req.headers['content-type'] ?? '', bytes);
      return send(200, { ok: true });
    }

    // GET /media/:memoryId y /avatar/:userId  · soporta Range (los reproductores de video lo piden para adelantar)
    if ((mediaId || avatarId) && req.method === 'GET') {
      const m = mediaId ? await db.getMemoryMedia(mediaId) : await db.getAvatar(avatarId!);
      if (!m) return send(404, { error: 'No existe' });
      const total = m.media.length;
      const range = req.headers.range?.match(/^bytes=(\d*)-(\d*)$/);
      const head = { 'content-type': m.media_type, 'accept-ranges': 'bytes', 'cache-control': 'private, max-age=86400', ...CORS };
      if (range && (range[1] || range[2])) {
        const start = range[1] ? Number(range[1]) : Math.max(0, total - Number(range[2]));
        const end = range[1] && range[2] ? Math.min(Number(range[2]), total - 1) : total - 1;
        if (start > end || start >= total) {
          res.writeHead(416, { 'content-range': `bytes */${total}`, ...CORS });
          return res.end();
        }
        res.writeHead(206, { ...head, 'content-range': `bytes ${start}-${end}/${total}`, 'content-length': end - start + 1 });
        return res.end(m.media.subarray(start, end + 1));
      }
      res.writeHead(200, { ...head, 'content-length': total });
      return res.end(m.media);
    }

    const fn = rpcName && Object.hasOwn(FNS, rpcName) ? FNS[rpcName] : undefined;
    if (req.method !== 'POST' || !fn) return send(404, { error: 'No existe' });
    const raw = (await readBody(req, RPC_MAX)).toString('utf8');
    const args = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(args)) return send(400, { error: 'Se espera un arreglo de argumentos' });
    send(200, await fn(...args));
  } catch (e) {
    if (e instanceof TooBig) return send(413, { error: mediaId ? 'Archivo muy grande (máx. 50 MB)' : avatarId ? 'Foto muy grande (máx. 5 MB)' : 'Demasiado grande' });
    if (e instanceof db.UserError) return send(400, { error: e.message });
    console.error(url.pathname, e);
    send(500, { error: 'Error del servidor' });
  }
}).listen(port, '0.0.0.0', () => console.log(`AYNI API en http://0.0.0.0:${port}`));
