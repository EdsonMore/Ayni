/// <reference types="node" />
// Implementación con PostgreSQL local. SOLO corre en Node (server.ts), nunca en la app.
// Al migrar a Supabase: reescribir estas mismas funciones en index.ts con supabase-js y borrar este archivo.
import { randomInt } from 'node:crypto';
import pg from 'pg';
import { questionIdFor } from '../questions.ts';
import { computeStreak, todayLima } from '../streak.ts';

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
pg.types.setTypeParser(1082, (v) => v); // date → 'YYYY-MM-DD' (sin conversión a zona horaria)

export class UserError extends Error {}

export type User = { id: string; email: string; name: string | null; couple_id: string | null };
export type Couple = {
  id: string;
  invite_code: string | null;
  user_a: string;
  user_b: string | null;
  partner_name: string | null; // relativo a quien pregunta
  last_heart_at: string | null;
  last_heart_from: string | null;
};
export type AnswerStatus = 'pendiente_tuya' | 'pendiente_suya' | 'desbloqueado';
export type DailyAnswers = {
  day: string;
  questionId: number;
  status: AnswerStatus;
  mine: string | null;
  theirs: string | null; // solo si ambos respondieron
};

const one = async <T>(sql: string, params: unknown[] = [], client: pg.Pool | pg.PoolClient = pool) =>
  (await client.query(sql, params)).rows[0] as T | undefined;

async function tx<T>(fn: (c: pg.PoolClient) => Promise<T>) {
  const c = await pool.connect();
  try {
    await c.query('begin');
    const r = await fn(c);
    await c.query('commit');
    return r;
  } catch (e) {
    await c.query('rollback');
    throw e;
  } finally {
    c.release();
  }
}

async function requireUser(userId: string) {
  const u = await getUser(userId);
  if (!u) throw new UserError('Usuario no encontrado');
  return u;
}

async function requireLinked(userId: string) {
  const u = await requireUser(userId);
  const c = u.couple_id && (await one<{ id: string; user_a: string; user_b: string | null }>(
    'select id, user_a, user_b from couples where id = $1', [u.couple_id]));
  if (!c || !c.user_b) throw new UserError('Aún no están vinculados');
  return { user: u, couple: c, isA: c.user_a === u.id };
}

// ---------- Usuarios (auth simulado) ----------

/** Busca o crea el usuario por email. ponytail: sin contraseña ni sesión; se reemplaza por Supabase Auth. */
export async function login(email: string, name?: string): Promise<User> {
  const e = String(email ?? '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) throw new UserError('Email no válido');
  const n = String(name ?? '').trim().slice(0, 40) || null;
  return (await one<User>(
    `insert into users (email, name) values ($1, $2)
     on conflict (email) do update set name = coalesce($2, users.name)
     returning id, email, name, couple_id`, [e, n]))!;
}

export const getUser = (userId: string) =>
  one<User>('select id, email, name, couple_id from users where id = $1', [userId]);

// ---------- Pareja / vinculación ----------

export async function getCouple(userId: string): Promise<Couple | null> {
  const u = await requireUser(userId);
  if (!u.couple_id) return null;
  return (await one<Couple>(
    `select c.id, c.invite_code, c.user_a, c.user_b, p.name as partner_name,
            c.last_heart_at, c.last_heart_from
     from couples c
     left join users p on p.id = case when c.user_a = $2 then c.user_b else c.user_a end
     where c.id = $1`, [u.couple_id, u.id])) ?? null;
}

/** Genera (o devuelve) el código de 6 dígitos del usuario. */
export async function createCouple(userId: string): Promise<Couple> {
  const u = await requireUser(userId);
  if (!u.couple_id) {
    await tx(async (c) => {
      for (let i = 0; ; i++) {
        const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
        const row = await one<{ id: string }>(
          `insert into couples (invite_code, user_a) values ($1, $2)
           on conflict (invite_code) do nothing returning id`, [code, u.id], c);
        if (row) {
          await c.query('update users set couple_id = $1 where id = $2', [row.id, u.id]);
          return;
        }
        if (i > 20) throw new Error('No se pudo generar un código');
      }
    });
  }
  return (await getCouple(userId))!;
}

export async function joinCouple(userId: string, code: string): Promise<Couple> {
  const u = await requireUser(userId);
  const clean = String(code ?? '').replace(/\D/g, '');
  if (clean.length !== 6) throw new UserError('El código tiene 6 dígitos');
  await tx(async (c) => {
    const couple = await one<{ id: string; user_a: string }>(
      'select id, user_a from couples where invite_code = $1 and user_b is null for update', [clean], c);
    if (!couple) throw new UserError('Código no válido o ya usado');
    if (couple.user_a === u.id) throw new UserError('Ese es tu propio código');
    // Si este usuario había generado su propio código, se descarta esa pareja vacía.
    if (u.couple_id && u.couple_id !== couple.id) {
      await c.query('update users set couple_id = null where id = $1', [u.id]);
      await c.query('delete from couples where id = $1 and user_b is null', [u.couple_id]);
    }
    await c.query('update couples set user_b = $1, invite_code = null where id = $2', [u.id, couple.id]);
    await c.query('update users set couple_id = $1 where id = $2', [couple.id, u.id]);
  });
  return (await getCouple(userId))!;
}

// ---------- Racha ----------

/** Marca que este usuario se conectó hoy (hora de Lima). Idempotente. */
export async function checkIn(userId: string) {
  const { couple, isA } = await requireLinked(userId);
  const col = isA ? 'a_ok' : 'b_ok'; // valor fijo, no viene del cliente
  await pool.query(
    `insert into streaks (couple_id, day, ${col}) values ($1, $2, true)
     on conflict (couple_id, day) do update set ${col} = true`, [couple.id, todayLima()]);
  return getStreak(userId);
}

export async function getStreak(userId: string) {
  const { couple } = await requireLinked(userId);
  // ponytail: lee todo el historial; limitar por fecha si la tabla crece (años de uso).
  const { rows } = await pool.query<{ day: string }>(
    'select day from streaks where couple_id = $1 and a_ok and b_ok', [couple.id]);
  return computeStreak(rows.map((r) => r.day), todayLima());
}

// ---------- Pregunta diaria con bloqueo mutuo ----------

export async function getAnswers(userId: string): Promise<DailyAnswers> {
  const { couple } = await requireLinked(userId);
  const day = todayLima();
  const { rows } = await pool.query<{ user_id: string; text: string }>(
    'select user_id, text from answers where couple_id = $1 and day = $2', [couple.id, day]);
  const mine = rows.find((r) => r.user_id === userId)?.text ?? null;
  const other = rows.find((r) => r.user_id !== userId)?.text ?? null;
  // El bloqueo mutuo vive aquí: la respuesta del otro solo sale si ambas existen.
  const unlocked = mine !== null && other !== null;
  return {
    day,
    questionId: questionIdFor(day),
    status: unlocked ? 'desbloqueado' : mine === null ? 'pendiente_tuya' : 'pendiente_suya',
    mine,
    theirs: unlocked ? other : null,
  };
}

export async function saveAnswer(userId: string, text: string): Promise<DailyAnswers> {
  const { couple } = await requireLinked(userId);
  const t = String(text ?? '').trim();
  if (!t) throw new UserError('Escribe tu respuesta');
  if (t.length > 2000) throw new UserError('Máximo 2000 caracteres');
  const day = todayLima();
  await pool.query(
    `insert into answers (couple_id, day, user_id, question_id, text) values ($1, $2, $3, $4, $5)
     on conflict (couple_id, day, user_id) do nothing`, [couple.id, day, userId, questionIdFor(day), t]);
  return getAnswers(userId);
}

// ---------- Toque de corazón ----------

export async function sendHeart(userId: string) {
  const { couple } = await requireLinked(userId);
  await pool.query('update couples set last_heart_at = now(), last_heart_from = $1 where id = $2', [userId, couple.id]);
}
