// Única puerta de la app a los datos. La UI importa de aquí y no sabe qué hay detrás.
// Hoy: HTTP → server.ts → PostgreSQL local. Al migrar: reemplazar `call` por supabase-js.
import { fetch as expoFetch } from 'expo/fetch';
import { File } from 'expo-file-system';

import type * as Impl from './pg';

export type { AnswerStatus, Couple, DailyAnswers, Memory, SealedKind, SealedNote, User } from './pg';

type Fns = typeof Impl;
type Fn = Exclude<keyof Fns, 'UserError' | 'MEDIA_TYPES' | 'setMemoryMedia' | 'getMemoryMedia'>;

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
export const setStartDate = rpc('setStartDate');
export const addMemory = rpc('addMemory');
export const getMemories = rpc('getMemories');
export const addSealedNote = rpc('addSealedNote');
export const getSealedNotes = rpc('getSealedNotes');

/** URL de la foto/video de un recuerdo (para expo-image / expo-video). Al migrar: URL firmada de Storage. */
export const mediaUrl = (memoryId: string) => `${API}/media/${memoryId}`;

/** Sube el archivo local (uri del image picker) como bytes crudos al recuerdo ya creado. */
export async function uploadMedia(userId: string, memoryId: string, uri: string, mimeType: string) {
  if (!API) throw new Error('Falta EXPO_PUBLIC_API_URL en .env');
  const res = await expoFetch(`${API}/media/${memoryId}?u=${encodeURIComponent(userId)}`, {
    method: 'POST',
    headers: { 'content-type': mimeType },
    body: new File(uri),
  });
  if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? 'No se pudo subir el archivo');
}
