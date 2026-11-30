// Fase 5: misiones diarias, ruleta de retos y línea del tiempo. Lógica pura (la usan pg.ts y la app).
import { daysBetween } from './streak.ts';

export type MissionType = 'latido' | 'recuerdo' | 'pregunta';

/** Las 3 misiones de cada día, en el orden en que se muestran. */
export const MISSIONS: Record<MissionType, { label: string; emoji: string; points: number }> = {
  latido: { label: 'Manda un latido', emoji: '💓', points: 10 },
  recuerdo: { label: 'Sube un recuerdo', emoji: '📸', points: 30 },
  pregunta: { label: 'Responde la pregunta', emoji: '💬', points: 50 },
};
export const MISSION_TYPES = Object.keys(MISSIONS) as MissionType[];

export const CHALLENGE_POINTS = 20;
export const CHALLENGES_PER_DAY = 3;

export const CHALLENGES = [
  'Tómense una foto imitando un meme 📸',
  'Cuéntense su primer recuerdo juntos 💭',
  'Hagan un brindis virtual 🥂',
  'Mándense un audio cantando su canción 🎤',
  'Digan 3 cosas que aman del otro ❤️',
  'Planeen su próxima cita en 5 minutos 🗓️',
  'Cuéntense un secreto pequeño que nunca dijeron 🤫',
  'Hagan una videollamada sin hablar, solo con gestos 🙊',
  'Dibújense el uno al otro en 1 minuto ✏️',
  'Elijan una película para ver "juntos" hoy 🍿',
  'Escríbanse un mini poema de 4 líneas 📝',
  'Recreen la foto de su primera cita 🤳',
];

/** Índice de reto al azar, distinto del anterior (para que girar siempre cambie algo). */
export function pickChallenge(prev: number | null, rand = Math.random) {
  const i = Math.floor(rand() * (CHALLENGES.length - 1));
  return prev === null ? Math.floor(rand() * CHALLENGES.length) : i >= prev ? i + 1 : i;
}

/** Hitos a partir de los datos existentes. `memories` y `answerDays` vienen del más reciente al más antiguo. */
export function storyFrom(today: string, startDate: string | null, memories: { day: string; title: string; media_type: string | null }[], answerDays: string[]) {
  const isPhoto = (m: { media_type: string | null }) => !!m.media_type?.startsWith('image/');
  const first = memories.findLast(isPhoto) ?? memories.at(-1);
  return timeline({
    today,
    startDate,
    firstMemory: first ? { day: first.day, title: first.title, photo: isPhoto(first) } : null,
    firstAnswerDay: answerDays.at(-1) ?? null,
    daysTogether: startDate ? daysBetween(startDate, today) : null,
    answers: answerDays.length,
    memories: memories.length,
  });
}

export type Milestone = { day: string | null; emoji: string; title: string };

/** Hitos de "Nuestra Historia", del más antiguo a hoy. Los que no tienen datos se omiten. */
export function timeline(d: {
  today: string;
  startDate: string | null;
  firstMemory: { day: string; title: string; photo: boolean } | null;
  firstAnswerDay: string | null;
  daysTogether: number | null;
  answers: number;
  memories: number;
}): Milestone[] {
  const out: Milestone[] = [];
  if (d.startDate) out.push({ day: d.startDate, emoji: '💞', title: 'Se conocieron' });
  if (d.firstMemory)
    out.push({
      day: d.firstMemory.day,
      emoji: d.firstMemory.photo ? '📸' : '📖',
      title: `${d.firstMemory.photo ? 'Subieron su primera foto' : 'Guardaron su primer recuerdo'}: «${d.firstMemory.title}»`,
    });
  if (d.firstAnswerDay) out.push({ day: d.firstAnswerDay, emoji: '💬', title: 'Respondieron su primera pregunta juntos' });
  out.sort((a, b) => a.day!.localeCompare(b.day!));
  const days = d.daysTogether === null ? '' : `${d.daysTogether} ${d.daysTogether === 1 ? 'día' : 'días'} juntos, `;
  out.push({ day: d.today, emoji: '🌟', title: `Hoy llevan ${days}${d.answers} respuestas y ${d.memories} recuerdos` });
  return out;
}
