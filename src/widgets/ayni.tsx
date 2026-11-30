// Widget de pantalla de inicio · iOS (SwiftUI). Android: ayni.android.tsx. No funciona en Expo Go (ver README).
// La función 'widget' corre en un runtime aislado: sin hooks, sin constantes del módulo; todo entra por props.
import { Text, VStack } from '@expo/ui/swift-ui';
import { containerBackground, font, foregroundStyle, lineLimit, padding } from '@expo/ui/swift-ui/modifiers';
import { createWidget } from 'expo-widgets';

export type AyniWidgetProps = { emoji: string; title: string; body: string };

const AyniWidgetView = (p: AyniWidgetProps) => {
  'widget';
  return (
    <VStack alignment="leading" spacing={4} modifiers={[containerBackground('#FFE3EC', 'widget'), padding({ all: 2 })]}>
      <Text modifiers={[font({ size: 26 })]}>{p.emoji}</Text>
      <Text modifiers={[font({ size: 12, weight: 'bold' }), foregroundStyle('#F0507E'), lineLimit(1)]}>{p.title}</Text>
      <Text modifiers={[font({ size: 15, weight: 'medium' }), foregroundStyle('#2B2430'), lineLimit(4)]}>{p.body}</Text>
    </VStack>
  );
};

export const AyniWidget = createWidget('AyniWidget', AyniWidgetView, {
  emoji: '💞',
  title: 'AYNI',
  body: 'Abre la app para ver lo último de tu pareja.',
});
