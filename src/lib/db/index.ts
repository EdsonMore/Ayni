// Única puerta de la app a los datos. La UI importa de aquí y no sabe qué hay detrás.
// Hoy: HTTP → server.ts → PostgreSQL local. Al migrar: reemplazar `call` por supabase-js.
import { fetch as expoFetch } from 'expo/fetch';
import { File } from 'expo-file-system';

import type * as Impl from './pg';

export type { AnswerStatus, Couple, DailyAnswers, HistoryItem, Memory, Mission, MoodDay, SealedKind, SealedNote, Stats, User } from './pg';

type Fns = typeof Impl;
type Fn = Exclude<keyof Fns, 'UserError' | 'MEDIA_TYPES' | 'setMemoryMedia' | 'getMemoryMedia' | 'setAvatar' | 'getAvatar'>;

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
    } catch (e) {
      throw new Error(`Sin conexión con el servidor (${(e as Error).message}). ¿Está corriendo \`npm run api\` y el túnel?`);
    }
    let body;
    try {
      body = await res.json();
    } catch {
      // Típico: túnel caído (página de Cloudflare) u otro programa ocupando el puerto de la API.
      throw new Error(`El servidor no respondió como la API de AYNI (HTTP ${res.status} en /rpc/${name}). Revisa el túnel y que el puerto sea de \`npm run api\`.`);
    }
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
export const rescueStreak = rpc('rescueStreak');
export const getAnswers = rpc('getAnswers');
export const saveAnswer = rpc('saveAnswer');
export const sendHeart = rpc('sendHeart');
export const setStartDate = rpc('setStartDate');
export const updateLocation = rpc('updateLocation');
export const getDistance = rpc('getDistance');
export const addMemory = rpc('addMemory');
export const getMemories = rpc('getMemories');
export const addSealedNote = rpc('addSealedNote');
export const getSealedNotes = rpc('getSealedNotes');
export const setMood = rpc('setMood');
export const getMoods = rpc('getMoods');
export const getStats = rpc('getStats');
export const setStatus = rpc('setStatus');
export const addToSavings = rpc('addToSavings');
export const setSavingsGoal = rpc('setSavingsGoal');
export const deleteMemory = rpc('deleteMemory');
export const getAnswerHistory = rpc('getAnswerHistory');
export const toggleReaction = rpc('toggleReaction');
export const getMissions = rpc('getMissions');
export const completeChallenge = rpc('completeChallenge');

/** URL de la foto/video de un recuerdo (para expo-image / expo-video). Al migrar: URL firmada de Storage. */
export const mediaUrl = (memoryId: string) => `${API}/media/${memoryId}`;

/** URL de la foto de perfil; `version` (avatar_at) evita que expo-image muestre la anterior en caché. */
export const avatarUrl = (userId: string, version: string) => `${API}/avatar/${userId}?v=${encodeURIComponent(version)}`;

/** Sube un archivo local (uri del image picker) como bytes crudos. */
async function postFile(path: string, uri: string, mimeType: string) {
  if (!API) throw new Error('Falta EXPO_PUBLIC_API_URL en .env');
  const res = await expoFetch(`${API}${path}`, {
    method: 'POST',
    headers: { 'content-type': mimeType },
    body: new File(uri),
  });
  if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? 'No se pudo subir el archivo');
}

export const uploadMedia = (userId: string, memoryId: string, uri: string, mimeType: string) =>
  postFile(`/media/${memoryId}?u=${encodeURIComponent(userId)}`, uri, mimeType);

export const uploadAvatar = (userId: string, uri: string, mimeType: string) =>
  postFile(`/avatar/${userId}`, uri, mimeType);
