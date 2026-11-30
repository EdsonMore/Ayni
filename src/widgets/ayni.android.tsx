// Widget de pantalla de inicio · Android (Jetpack Compose / Glance). iOS: ayni.tsx.
import { Column, Text } from '@expo/ui/jetpack-compose';
import { background, fillMaxSize, paddingAll } from '@expo/ui/jetpack-compose/modifiers';
import { createWidget } from 'expo-widgets';

import type { AyniWidgetProps } from './ayni';

const AyniWidgetView = (p: AyniWidgetProps) => {
  'widget';
  return (
    <Column modifiers={[fillMaxSize(), background('#FFE3EC'), paddingAll(14)]}>
      <Text style={{ fontSize: 26 }}>{p.emoji}</Text>
      <Text color="#F0507E" maxLines={1} style={{ fontSize: 12, fontWeight: 'bold' }}>{p.title}</Text>
      <Text color="#2B2430" maxLines={4} style={{ fontSize: 15, fontWeight: '500' }}>{p.body}</Text>
    </Column>
  );
};

export const AyniWidget = createWidget('AyniWidget', AyniWidgetView, {
  emoji: '💞',
  title: 'AYNI',
  body: 'Abre la app para ver lo último de tu pareja.',
});
