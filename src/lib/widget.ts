// Lleva lo último de la pareja al widget de pantalla de inicio.
import Constants, { ExecutionEnvironment } from 'expo-constants';
import { Platform } from 'react-native';

import type { MoodDay, SealedNote } from '@/lib/db';
import type { AyniWidgetProps } from '@/widgets/ayni';

export const MOODS = ['😄', '😊', '😐', '😔', '😢'] as const; // índice = mood - 1

/** Nota más reciente ya abierta (de la pareja) o, si no hay, el ánimo de hoy. */
export function widgetContent(notes: SealedNote[], moods: MoodDay[], partner: string): AyniWidgetProps {
  const note = notes
    .filter((n) => n.unlocked && !n.mine && n.body)
    .sort((a, b) => Date.parse(b.unlock_at) - Date.parse(a.unlock_at))[0];
  if (note) return { emoji: note.kind === 'capsula' ? '💌' : '🤫', title: `${partner} te escribió`, body: note.body! };
  const today = moods.at(-1);
  if (today?.theirs) return { emoji: MOODS[today.theirs - 1], title: 'Hoy', body: `Así se siente ${partner} hoy.` };
  if (today?.mine) return { emoji: MOODS[today.mine - 1], title: 'Hoy', body: 'Tu ánimo de hoy. ¿Y el de tu pareja?' };
  return { emoji: '💞', title: 'AYNI', body: `¿Cómo se sienten hoy tú y ${partner}?` };
}

let last = '';

/** Expo Go no trae el módulo nativo de widgets: ahí (y en web) no hace nada. */
export function syncWidget(p: AyniWidgetProps) {
  if (Platform.OS === 'web' || Constants.executionEnvironment === ExecutionEnvironment.StoreClient) return;
  const key = JSON.stringify(p);
  if (key === last) return;
  last = key;
  try {
    // require diferido: importar expo-widgets en Expo Go rompe la app al cargar.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    (require('@/widgets/ayni') as typeof import('@/widgets/ayni')).AyniWidget.updateSnapshot(p);
  } catch {
    last = '';
  }
}
