/// <reference types="node" />
// Implementación con PostgreSQL local. SOLO corre en Node (server.ts), nunca en la app.
// Al migrar a Supabase: reescribir estas mismas funciones en index.ts con supabase-js y borrar este archivo.
import { randomInt } from 'node:crypto';
import pg from 'pg';
import { CHALLENGE_POINTS, CHALLENGES_PER_DAY, MISSION_TYPES, MISSIONS, type MissionType } from '../games.ts';
import { coarse, haversineKm } from '../geo.ts';
import { cents, MAX_DEPOSIT, MAX_GOAL, RESCUE_PRICE, soles, STATUSES } from '../profile.ts';
import { questionIdFor } from '../questions.ts';
import { answeredPct, computeStreak, daysBetween, lastDays, todayLima } from '../streak.ts';

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
pg.types.setTypeParser(1082, (v) => v); // date → 'YYYY-MM-DD' (sin conversión a zona horaria)

export class UserError extends Error {}

export type User = {
  id: string;
  email: string;
  name: string | null;
  couple_id: string | null;
  current_status: string | null;
  avatar_at: string | null; // null = sin foto; la foto se pide aparte: GET /avatar/:id
};
export type Couple = {
  id: string;
  invite_code: string | null;
  user_a: string;
  user_b: string | null;
  partner_id: string | null; // relativo a quien pregunta
  partner_name: string | null;
  partner_status: string | null;
  partner_avatar_at: string | null;
  savings_goal: number;
  start_date: string | null; // 'YYYY-MM-DD', inicio de la relación
  last_heart_at: string | null;
  last_heart_from: string | null;
  savings: number; // alcancía, en soles (simbólico)
  paid_rescues_left: number; // rescues pagados que quedan este mes (0–3)
  distance_km: number | null;
  love_points: number;
  challenges_today: number; // retos de la ruleta completados hoy (máx. 3)
};
export type Memory = {
  id: string;
  author_id: string;
  day: string;
  title: string;
  description: string | null;
  media_type: string | null; // la foto/video se pide aparte: GET /media/:id
  created_at: string;
};
export type SealedKind = 'capsula' | 'no_lo_dije';
export type SealedNote = {
  id: string;
  kind: SealedKind;
  mine: boolean;
  unlock_at: string;
  created_at: string;
  unlocked: boolean;
  body: string | null; // null mientras esté bloqueada (salvo para quien la escribió)
};

export type MoodDay = { day: string; mine: number | null; theirs: number | null }; // 1 = 😄 … 5 = 😢
export type Stats = {
  days_together: number | null; // null si no eligieron fecha de inicio
  answered_pct: number;
  memories: number;
  streak_days: number;
  points: number;
};

export const MEDIA_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'video/mp4', 'video/quicktime'];
const SEALED_KINDS: SealedKind[] = ['capsula', 'no_lo_dije'];

const isDay = (d: unknown): d is string => {
  try {
    return typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && new Date(d + 'T00:00:00Z').toISOString().startsWith(d);
  } catch {
    return false; // fecha imposible → toISOString lanza
  }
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

const USER_COLS = 'id, email, name, couple_id, current_status, avatar_at';

/** Busca o crea el usuario por email. ponytail: sin contraseña ni sesión; se reemplaza por Supabase Auth. */
export async function login(email: string, name?: string): Promise<User> {
  const e = String(email ?? '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) throw new UserError('Email no válido');
  const n = String(name ?? '').trim().slice(0, 40) || null;
  return (await one<User>(
    `insert into users (email, name) values ($1, $2)
     on conflict (email) do update set name = coalesce($2, users.name)
     returning ${USER_COLS}`, [e, n]))!;
}

export const getUser = (userId: string) =>
  one<User>(`select ${USER_COLS} from users where id = $1`, [userId]);

// ---------- Perfil ----------

/** Estado rápido ("🎮 Jugando"…); null lo borra. */
export async function setStatus(userId: string, status: string | null): Promise<User> {
  await requireUser(userId);
  if (status !== null && !STATUSES.includes(status)) throw new UserError('Estado no válido');
  return (await one<User>(`update users set current_status = $1 where id = $2 returning ${USER_COLS}`, [status, userId]))!;
}

const AVATAR_TYPES =MEDIA_TYPES.filter((t) => t.startsWith('image/'));

// Las dos siguientes no van por RPC (bytes crudos): las usa server.ts en /avatar.

export async function setAvatar(userId: string, mime: string, bytes: Buffer) {
  await requireUser(userId);
  if (!AVATAR_TYPES.includes(mime)) throw new UserError('Formato no soportado (usa JPG o PNG)');
  if (!bytes.length) throw new UserError('Archivo vacío');
  await pool.query('update users set avatar = $1, avatar_type = $2, avatar_at = now() where id = $3', [bytes, mime, userId]);
}

// ponytail: sin auth, igual que /media; se cierra con Storage + URLs firmadas.
export const getAvatar = (userId: string) =>
  one<{ media: Buffer; media_type: string }>(
    'select avatar as media, avatar_type as media_type from users where id = $1 and avatar is not null', [userId]);

// ---------- Pareja / vinculación ----------

export async function getCouple(userId: string): Promise<Couple | null> {
  const u = await requireUser(userId);
  if (!u.couple_id) return null;
  return (await one<Couple>(
    `select c.id, c.invite_code, c.user_a, c.user_b,
            p.id as partner_id, p.name as partner_name, p.current_status as partner_status, p.avatar_at as partner_avatar_at,
            c.start_date, c.last_heart_at, c.last_heart_from,
            c.savings::float8 as savings, c.savings_goal::float8 as savings_goal, c.distance_km, c.love_points,
            case when c.challenges_day = $4 then c.challenges_count else 0 end as challenges_today,
            ${PAID_PER_MONTH} - (select count(*) from rescues r
              where r.couple_id = c.id and r.amount > 0 and r.created_at >= $3)::int as paid_rescues_left
     from couples c
     left join users p on p.id = case when c.user_a = $2 then c.user_b else c.user_a end
     where c.id = $1`, [u.couple_id, u.id, monthStartLima(), todayLima()])) ?? null;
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
    // El código se conserva (se muestra en el perfil); ya no sirve para unirse porque user_b no es null.
    await c.query('update couples set user_b = $1 where id = $2', [u.id, couple.id]);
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
  // Un día rescatado (pagado o con misión) cuenta como cumplido.
  const { rows } = await pool.query<{ day: string }>(
    `select day from streaks where couple_id = $1 and a_ok and b_ok
     union select day from rescues where couple_id = $1`, [couple.id]);
  return computeStreak(rows.map((r) => r.day), todayLima());
}

// ---------- Alcancía AYNI (rescate de racha) ----------

const PAID_PER_MONTH = 3;
const monthStartLima = () => new Date(`${todayLima().slice(0, 7)}-01T00:00:00-05:00`);

/** Deposita en el fondo de la pareja (soles simbólicos). Devuelve la pareja actualizada. */
export async function addToSavings(userId: string, amount: number): Promise<Couple> {
  const { couple } = await requireLinked(userId);
  const v = cents(amount, MAX_DEPOSIT);
  if (v === null) throw new UserError(`Monto no válido (entre S/ 0.01 y ${soles(MAX_DEPOSIT)})`);
  const row = await one('update couples set savings = savings + $1 where id = $2 and savings + $1 <= $3 returning id',
    [v, couple.id, MAX_GOAL]);
  if (!row) throw new UserError('¡El fondo está lleno! No cabe más.');
  return (await getCouple(userId))!;
}

/** Meta del fondo; 0 = sin meta. */
export async function setSavingsGoal(userId: string, amount: number): Promise<Couple> {
  const { couple } = await requireLinked(userId);
  const v = cents(amount, MAX_GOAL, true);
  if (v === null) throw new UserError('Meta no válida');
  await pool.query('update couples set savings_goal = $1 where id = $2', [v, couple.id]);
  return (await getCouple(userId))!;
}

/**
 * Rescata el día perdido (missedDay). pay=true: descuenta S/ 0.90 del fondo (máx. 3 al mes).
 * pay=false: misión gratis; solo vale si los dos tocaron el corazón con ≤ 1 min de diferencia en los últimos 10 min.
 */
export async function rescueStreak(userId: string, pay: boolean) {
  const { couple } = await requireLinked(userId);
  pay = pay === true; // llega por JSON: nada de "true" ni 1
  const { status, missedDay } = await getStreak(userId);
  if (status !== 'paused' || !missedDay) throw new UserError('La racha no está en pausa');
  await tx(async (c) => {
    // Bloquea la pareja: dos toques simultáneos no pueden pasar el límite ni cobrar dos veces.
    const row = (await one<{ mission_ok: boolean; savings: number }>(
      `select savings::float8 as savings,
              a_heart_at is not null and b_heart_at is not null
              and abs(extract(epoch from a_heart_at - b_heart_at)) <= 60
              and least(a_heart_at, b_heart_at) > now() - interval '10 minutes' as mission_ok
       from couples where id = $1 for update`, [couple.id], c))!;
    if (pay) {
      const used = (await one<{ n: number }>(
        'select count(*)::int as n from rescues where couple_id = $1 and amount > 0 and created_at >= $2',
        [couple.id, monthStartLima()], c))!.n;
      if (used >= PAID_PER_MONTH) throw new UserError('Ya usaron sus 3 rescates pagados del mes. Este toca con la misión gratis.');
      if (row.savings < RESCUE_PRICE)
        throw new UserError(`Su fondo tiene ${soles(row.savings)} y el rescate cuesta ${soles(RESCUE_PRICE)} 🐷. Añadan unas monedas tocando "Nuestro fondo" o hagan la misión gratis.`);
    } else if (!row.mission_ok) {
      throw new UserError('Misión pendiente: toquen los dos el corazón con menos de 1 minuto de diferencia.');
    }
    const amount = pay ? RESCUE_PRICE : 0;
    const ins = await one('insert into rescues (couple_id, day, amount) values ($1, $2, $3) on conflict do nothing returning id',
      [couple.id, missedDay, amount], c);
    if (ins && pay) await c.query('update couples set savings = savings - $1 where id = $2', [amount, couple.id]);
  });
  return getStreak(userId);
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
  await completeMission(couple.id, 'pregunta');
  return getAnswers(userId);
}

// ---------- Toque de corazón ----------

/** Devuelve rescued=true si este toque completó la misión gratis de rescate. */
export async function sendHeart(userId: string): Promise<{ rescued: boolean }> {
  const { couple, isA } = await requireLinked(userId);
  const col = isA ? 'a_heart_at' : 'b_heart_at'; // valor fijo, no viene del cliente
  await pool.query(`update couples set last_heart_at = now(), last_heart_from = $1, ${col} = now() where id = $2`, [userId, couple.id]);
  await completeMission(couple.id, 'latido');
  if ((await getStreak(userId)).status !== 'paused') return { rescued: false };
  try {
    await rescueStreak(userId, false);
    return { rescued: true };
  } catch (e) {
    if (e instanceof UserError) return { rescued: false }; // misión aún incompleta
    throw e;
  }
}

// ---------- Distancia ----------

/** Guarda la ubicación de este usuario redondeada a 2 decimales (~1.1 km) y devuelve la distancia. */
export async function updateLocation(userId: string, lat: number, lng: number) {
  await requireLinked(userId);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180)
    throw new UserError('Ubicación no válida');
  // coarse() aquí también: si un cliente manda más decimales, igual no se guardan (y numeric(_,2) lo garantiza).
  await pool.query('update users set last_lat = $1, last_lng = $2, last_location_at = now() where id = $3',
    [coarse(lat), coarse(lng), userId]);
  return getDistance(userId);
}

/** km enteros entre los dos (null si alguno no compartió ubicación). Se guarda en couples.distance_km. */
export async function getDistance(userId: string): Promise<number | null> {
  const { couple } = await requireLinked(userId);
  const { rows } = await pool.query<{ lat: number | null; lng: number | null }>(
    'select last_lat::float8 as lat, last_lng::float8 as lng from users where id in ($1, $2)', [couple.user_a, couple.user_b]);
  const [a, b] = rows;
  const km = rows.length === 2 && rows.every((r) => r.lat !== null && r.lng !== null)
    ? Math.round(haversineKm(a.lat!, a.lng!, b.lat!, b.lng!))
    : null;
  await pool.query('update couples set distance_km = $1, distance_at = now() where id = $2', [km, couple.id]);
  return km;
}

// ---------- Días juntos ----------

export async function setStartDate(userId: string, day: string): Promise<Couple> {
  const { couple } = await requireLinked(userId);
  if (!isDay(day)) throw new UserError('Fecha no válida');
  if (day > todayLima()) throw new UserError('La fecha no puede estar en el futuro');
  await pool.query('update couples set start_date = $1 where id = $2', [day, couple.id]);
  return (await getCouple(userId))!;
}

// ---------- Bóveda de recuerdos ----------

export async function addMemory(userId: string, m: { day: string; title: string; description?: string }): Promise<Memory> {
  const { couple } = await requireLinked(userId);
  const title = String(m?.title ?? '').trim();
  const description = String(m?.description ?? '').trim() || null;
  if (!isDay(m?.day)) throw new UserError('Fecha no válida');
  if (!title) throw new UserError('Ponle un título');
  if (title.length > 120) throw new UserError('Título: máximo 120 caracteres');
  if (description && description.length > 2000) throw new UserError('Descripción: máximo 2000 caracteres');
  const memory = (await one<Memory>(
    `insert into memories (couple_id, author_id, day, title, description) values ($1, $2, $3, $4, $5)
     returning id, author_id, day, title, description, media_type, created_at`,
    [couple.id, userId, m.day, title, description]))!;
  await completeMission(couple.id, 'recuerdo');
  return memory;
}

export async function getMemories(userId: string): Promise<Memory[]> {
  const { couple } = await requireLinked(userId);
  // ponytail: sin paginar; agregar `limit/offset` cuando la bóveda tenga cientos de recuerdos.
  const { rows } = await pool.query<Memory>(
    `select id, author_id, day, title, description, media_type, created_at
     from memories where couple_id = $1 order by day desc, created_at desc`, [couple.id]);
  return rows;
}

/** Solo quien lo creó puede borrarlo. */
export async function deleteMemory(userId: string, memoryId: string) {
  const { couple } = await requireLinked(userId);
  const ok = typeof memoryId === 'string' && /^[0-9a-f-]{36}$/i.test(memoryId);
  const row = ok && await one('delete from memories where id = $1 and couple_id = $2 and author_id = $3 returning id',
    [memoryId, couple.id, userId]);
  if (!row) throw new UserError('Recuerdo no encontrado o no es tuyo');
  return getMemories(userId);
}

// Las dos siguientes no van por RPC (bytes crudos): las usa server.ts en /media.

export async function setMemoryMedia(userId: string, memoryId: string, mime: string, bytes: Buffer) {
  const { couple } = await requireLinked(userId);
  if (!MEDIA_TYPES.includes(mime)) throw new UserError('Formato no soportado (usa JPG, PNG, MP4 o MOV)');
  if (!bytes.length) throw new UserError('Archivo vacío');
  const row = await one(
    `update memories set media = $1, media_type = $2
     where id = $3 and couple_id = $4 and author_id = $5 returning id`, [bytes, mime, memoryId, couple.id, userId]);
  if (!row) throw new UserError('Recuerdo no encontrado');
}

// ponytail: sin auth, cualquiera con el id (uuid) puede ver el archivo; Supabase Storage con URLs firmadas lo cierra.
export const getMemoryMedia = (memoryId: string) =>
  one<{ media: Buffer; media_type: string }>(
    'select media, media_type from memories where id = $1 and media is not null', [memoryId]);

// ---------- Estado de ánimo ----------

/** Guarda (o cambia) el ánimo de hoy de este usuario. */
export async function setMood(userId: string, mood: number) {
  const { couple } = await requireLinked(userId);
  if (!Number.isInteger(mood) || mood < 1 || mood > 5) throw new UserError('Ánimo no válido');
  await pool.query(
    `insert into moods (couple_id, user_id, day, mood) values ($1, $2, $3, $4)
     on conflict (couple_id, day, user_id) do update set mood = $4`, [couple.id, userId, todayLima(), mood]);
  return getMoods(userId);
}

/** Últimos 14 días (del más antiguo a hoy), con el ánimo de cada uno o null. */
export async function getMoods(userId: string): Promise<MoodDay[]> {
  const { couple } = await requireLinked(userId);
  const days = lastDays(todayLima(), 14);
  const { rows } = await pool.query<{ day: string; user_id: string; mood: number }>(
    'select day, user_id, mood from moods where couple_id = $1 and day >= $2', [couple.id, days[0]]);
  const pick = (day: string, mine: boolean) =>
    rows.find((r) => r.day === day && (r.user_id === userId) === mine)?.mood ?? null;
  return days.map((day) => ({ day, mine: pick(day, true), theirs: pick(day, false) }));
}

// ---------- Estadísticas ----------

export async function getStats(userId: string): Promise<Stats> {
  const { couple } = await requireLinked(userId);
  const today = todayLima();
  const row = (await one<{ start_date: string | null; created_at: Date; memories: number; answered: number }>(
    `select c.start_date, c.created_at,
            (select count(*)::int from memories where couple_id = c.id) as memories,
            (select count(*)::int from (select day from answers where couple_id = c.id
                                        group by day having count(*) = 2) d) as answered
     from couples c where c.id = $1`, [couple.id]))!;
  const streak = await getStreak(userId);
  return {
    days_together: row.start_date ? daysBetween(row.start_date, today) : null,
    answered_pct: answeredPct(row.answered, todayLima(row.created_at.getTime()), today),
    memories: row.memories,
    streak_days: streak.days,
    points: streak.points,
  };
}

// ---------- Cápsula del tiempo / "No lo dije" ----------

export async function addSealedNote(userId: string, kind: SealedKind, body: string, unlockAt: string) {
  const { couple } = await requireLinked(userId);
  const text = String(body ?? '').trim();
  const at = Date.parse(String(unlockAt ?? ''));
  if (!SEALED_KINDS.includes(kind)) throw new UserError('Tipo de nota no válido');
  if (!text) throw new UserError('Escribe algo');
  if (text.length > 4000) throw new UserError('Máximo 4000 caracteres');
  if (Number.isNaN(at)) throw new UserError('Fecha de apertura no válida');
  if (at <= Date.now()) throw new UserError('La fecha de apertura tiene que ser futura');
  await pool.query(
    'insert into sealed_notes (couple_id, author_id, kind, body, unlock_at) values ($1, $2, $3, $4, $5)',
    [couple.id, userId, kind, text, new Date(at)]);
  return getSealedNotes(userId, kind);
}

/** El bloqueo vive aquí: el texto no sale del servidor antes de unlock_at, salvo para quien lo escribió. */
export async function getSealedNotes(userId: string, kind?: SealedKind): Promise<SealedNote[]> {
  const { couple } = await requireLinked(userId);
  const { rows } = await pool.query<SealedNote>(
    `select id, kind, author_id = $2 as mine, unlock_at, created_at,
            now() >= unlock_at as unlocked,
            case when now() >= unlock_at or author_id = $2 then body end as body
     from sealed_notes
     where couple_id = $1 and ($3::text is null or kind = $3)
     order by unlock_at desc`, [couple.id, userId, kind ?? null]);
  return rows;
}

// ---------- Fase 5 · Historial de preguntas ----------

export type HistoryItem = {
  day: string;
  question_id: number;
  mine: string;
  theirs: string;
  theirs_id: string; // id de la respuesta de la pareja (para reaccionar)
  liked: boolean; // yo le di ❤️ a su respuesta
  liked_mine: boolean; // mi pareja le dio ❤️ a la mía
};

/** Días en que respondieron los dos (el join conserva el bloqueo mutuo), del más reciente al más antiguo. */
export async function getAnswerHistory(userId: string): Promise<HistoryItem[]> {
  const { couple } = await requireLinked(userId);
  // ponytail: sin paginar; agregar `limit/offset` si el historial pasa de unos cientos de días.
  const { rows } = await pool.query<HistoryItem>(
    `select a.day, a.question_id, a.text as mine, b.text as theirs, b.id as theirs_id,
            exists(select 1 from reactions r where r.answer_id = b.id and r.user_id = a.user_id) as liked,
            exists(select 1 from reactions r where r.answer_id = a.id and r.user_id = b.user_id) as liked_mine
     from answers a
     join answers b on b.couple_id = a.couple_id and b.day = a.day and b.user_id <> a.user_id
     where a.couple_id = $1 and a.user_id = $2
     order by a.day desc`, [couple.id, userId]);
  return rows;
}

/** Da o quita "❤️ Me gustó" a una respuesta de la pareja. Devuelve si quedó con like. */
export async function toggleReaction(userId: string, answerId: string): Promise<{ liked: boolean }> {
  const { couple } = await requireLinked(userId);
  const ok = typeof answerId === 'string' && /^[0-9a-f-]{36}$/i.test(answerId)
    && await one('select 1 from answers where id = $1 and couple_id = $2 and user_id <> $3', [answerId, couple.id, userId]);
  if (!ok) throw new UserError('Respuesta no encontrada');
  if (await one('delete from reactions where answer_id = $1 and user_id = $2 returning id', [answerId, userId]))
    return { liked: false };
  await pool.query('insert into reactions (answer_id, user_id) values ($1, $2) on conflict do nothing', [answerId, userId]);
  return { liked: true };
}

// ---------- Fase 5 · Misiones diarias y puntos de amor ----------

export type Mission = { type: MissionType; completed: boolean; points: number };

/** Marca la misión de hoy y suma sus puntos una sola vez (aunque la acción se repita o la hagan los dos). */
async function completeMission(coupleId: string, type: MissionType) {
  await tx(async (c) => {
    const row = await one<{ points: number }>(
      `insert into missions (couple_id, day, type, completed, points) values ($1, $2, $3, true, $4)
       on conflict (couple_id, day, type) do update set completed = true where not missions.completed
       returning points`, [coupleId, todayLima(), type, MISSIONS[type].points], c);
    if (row) await c.query('update couples set love_points = love_points + $1 where id = $2', [row.points, coupleId]);
  });
}

/** Las 3 misiones de hoy (se generan la primera vez que se piden). */
export async function getMissions(userId: string): Promise<Mission[]> {
  const { couple } = await requireLinked(userId);
  const day = todayLima();
  await pool.query(
    `insert into missions (couple_id, day, type, points)
     select $1, $2, t, p from unnest($3::text[], $4::int[]) as x(t, p)
     on conflict do nothing`, [couple.id, day, MISSION_TYPES, MISSION_TYPES.map((t) => MISSIONS[t].points)]);
  const { rows } = await pool.query<Mission>(
    'select type, completed, points from missions where couple_id = $1 and day = $2', [couple.id, day]);
  return MISSION_TYPES.map((t) => rows.find((r) => r.type === t)!);
}

/** Reto de la ruleta completado: +20 puntos de amor, máx. 3 por día (hora de Lima). Devuelve el total y los de hoy. */
export async function completeChallenge(userId: string): Promise<{ love_points: number; challenges_today: number }> {
  const { couple } = await requireLinked(userId);
  // Un solo UPDATE condicionado: dos toques simultáneos no pueden pasar el límite.
  const row = await one<{ love_points: number; challenges_today: number }>(
    `update couples set love_points = love_points + $1,
            challenges_count = case when challenges_day = $3 then challenges_count + 1 else 1 end,
            challenges_day = $3
     where id = $2 and (challenges_day is distinct from $3 or challenges_count < $4)
     returning love_points, challenges_count as challenges_today`, [CHALLENGE_POINTS, couple.id, todayLima(), CHALLENGES_PER_DAY]);
  if (!row) throw new UserError('Vuelvan mañana para más retos 🎲');
  return row;
}
