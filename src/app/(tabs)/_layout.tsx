import { Redirect } from 'expo-router';
import { NativeTabs } from 'expo-router/native-tabs';
import { useEffect } from 'react';

import { getMoods, getSealedNotes } from '@/lib/db';
import { scheduleUnlocks } from '@/lib/notify';
import { session } from '@/lib/session';
import { C } from '@/lib/theme';
import { syncWidget, widgetContent } from '@/lib/widget';

export default function TabsLayout() {
  const userId = session.user?.id;

  // Al abrir la app (y cada minuto): notificaciones de apertura de notas pendientes + contenido del widget.
  useEffect(() => {
    if (!userId) return;
    const run = () =>
      Promise.all([getSealedNotes(userId), getMoods(userId)])
        .then(([notes, moods]) => {
          syncWidget(widgetContent(notes, moods, session.partnerName ?? 'Tu pareja'));
          return scheduleUnlocks(notes, session.partnerName ?? 'Tu pareja');
        })
        .catch(() => {});
    run();
    const id = setInterval(run, 60_000);
    return () => clearInterval(id);
  }, [userId]);

  if (!userId) return <Redirect href="/login" />;

  return (
    <NativeTabs backgroundColor={C.card} indicatorColor={C.pinkSoft} labelStyle={{ selected: { color: C.pink } }}>
      <NativeTabs.Trigger name="index">
        <NativeTabs.Trigger.Label>Inicio</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon src={require('@/assets/images/tabIcons/home.png')} renderingMode="template" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="diario">
        <NativeTabs.Trigger.Label>Diario</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'book', selected: 'book.fill' }} md="auto_stories" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="pregunta">
        <NativeTabs.Trigger.Label>Pregunta</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon src={require('@/assets/images/tabIcons/explore.png')} renderingMode="template" />
      </NativeTabs.Trigger>
      {/* Android admite máx. 5 pestañas: la Cápsula se abre desde Nosotros. */}
      <NativeTabs.Trigger name="juegos">
        <NativeTabs.Trigger.Label>Juegos</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'dice', selected: 'dice.fill' }} md="casino" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="nosotros">
        <NativeTabs.Trigger.Label>Nosotros</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'heart', selected: 'heart.fill' }} md="favorite" />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
