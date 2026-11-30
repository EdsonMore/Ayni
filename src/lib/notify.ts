// Notificaciones LOCALES de apertura (cápsula / "No lo dije").
// ponytail: cada celular programa las suyas cuando ve la nota (al abrir la app); push real en Fase 4.
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { Platform } from 'react-native';

import type { SealedNote } from '@/lib/db';
import { todayLima, type StreakState } from '@/lib/streak';

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
});

let permission: Promise<boolean> | null = null;
const ensurePermission = () =>
  (permission ??= (async () => {
    // Android 13+: el canal debe existir antes de pedir permiso.
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', { name: 'AYNI', importance: AndroidImportance.HIGH });
    }
    if ((await Notifications.getPermissionsAsync()).granted) return true;
    return (await Notifications.requestPermissionsAsync()).granted;
  })().catch(() => false));

// ---------- Recordatorio de racha: 9 pm y 11 pm de Lima ----------

let streakKey: string | null = null; // evita reprogramar en cada poll

/**
 * Programa (o cancela) los avisos de hoy. Solo si la racha está activa y aún falta el check-in de los dos.
 * ponytail: es local; si la pareja completa el día con esta app cerrada, el aviso llega igual. Push real en Fase 4.
 */
export async function syncStreakReminders(s: StreakState) {
  const day = todayLima();
  const due = s.status === 'active' && s.days > 0 && !s.todayDone;
  const key = due ? `${day}:${s.days}` : 'off';
  if (key === streakKey) return;
  streakKey = key;
  const ids = ['racha-21', 'racha-23'];
  await Promise.all(ids.map((id) => Notifications.cancelScheduledNotificationAsync(id).catch(() => {})));
  if (!due || !(await ensurePermission())) return;
  const reminders = [
    { id: ids[0], hour: 21, title: '🔥 Su racha los espera', body: `Les faltan 3 horas para perder su racha de ${s.days} días. ¿Ya hicieron su pregunta de hoy?` },
    { id: ids[1], hour: 23, title: '⏰ Última hora', body: 'Si no responden, pierden la racha. ¿Quieren rescatarla mañana?' },
  ];
  for (const r of reminders) {
    const at = new Date(`${day}T${r.hour}:00:00-05:00`);
    if (at.getTime() <= Date.now()) continue;
    await Notifications.scheduleNotificationAsync({
      identifier: r.id,
      content: { title: r.title, body: r.body },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at, channelId: 'default' },
    });
  }
}

const scheduled = new Set<string>(); // en esta sesión; tras reiniciar, el mismo identifier reemplaza (no duplica)

export async function scheduleUnlocks(notes: SealedNote[], partner: string) {
  const due = notes.filter(
    (n) => !n.unlocked && Date.parse(n.unlock_at) > Date.now() && !(n.kind === 'no_lo_dije' && n.mine) && !scheduled.has(n.id),
  );
  if (!due.length || !(await ensurePermission())) return;
  for (const n of due) {
    const content =
      n.kind === 'capsula'
        ? { title: '💌 Se abrió una cápsula del tiempo', body: n.mine ? 'Ya puedes releer la carta que escribiste.' : `Ya puedes leer la carta de ${partner}.` }
        : { title: '🤫 Hay algo que no te dijo…', body: `${partner} te dejó una nota. Ábrela en AYNI.` };
    await Notifications.scheduleNotificationAsync({
      identifier: n.id,
      content,
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(n.unlock_at), channelId: 'default' },
    });
    scheduled.add(n.id);
  }
}
