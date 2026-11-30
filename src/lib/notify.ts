// Notificaciones LOCALES de apertura (cápsula / "No lo dije").
// ponytail: cada celular programa las suyas cuando ve la nota (al abrir la app); push real en Fase 4.
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { Platform } from 'react-native';

import type { SealedNote } from '@/lib/db';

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
