import { Redirect } from 'expo-router';
import { NativeTabs } from 'expo-router/native-tabs';

import { session } from '@/lib/session';
import { C } from '@/lib/theme';

export default function TabsLayout() {
  if (!session.user) return <Redirect href="/login" />;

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
    </NativeTabs>
  );
}
