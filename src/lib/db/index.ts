// Única puerta de la app a los datos. La UI importa de aquí y no sabe qué hay detrás.
// Hoy: HTTP → server.ts → PostgreSQL local. Al migrar: reemplazar `call` por supabase-js.
import type * as Impl from './pg';

export type { AnswerStatus, Couple, DailyAnswers, User } from './pg';

type Fns = typeof Impl;
type Fn = Exclude<keyof Fns, 'UserError'>;

const API = process.env.EXPO_PUBLIC_API_URL;

function rpc<K extends Fn>(name: K) {
  return async (...args: Parameters<Fns[K]>): Promise<Awaited<ReturnType<Fns[K]>>> => {
    if (!API) throw new Error('Falta EXPO_PUBLIC_API_URL en .env');
    let res: Response;
    try {
      res = await fetch(`${API}/rpc/${name}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(args),
      });
    } catch {
      throw new Error('Sin conexión con el servidor. ¿Está corriendo `npm run api`?');
    }
    const body = await res.json();
    if (!res.ok) throw new Error(body?.error ?? 'Error inesperado');
    return body;
  };
}

export const login = rpc('login');
export const getUser = rpc('getUser');
export const getCouple = rpc('getCouple');
export const createCouple = rpc('createCouple');
export const joinCouple = rpc('joinCouple');
export const checkIn = rpc('checkIn');
export const getStreak = rpc('getStreak');
export const getAnswers = rpc('getAnswers');
export const saveAnswer = rpc('saveAnswer');
export const sendHeart = rpc('sendHeart');
