import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { Card, ErrorText, Muted, Screen, Title } from '@/components/ui';
import { getAnswerHistory, getCouple, getMemories } from '@/lib/db';
import { storyFrom, type Milestone } from '@/lib/games';
import { session } from '@/lib/session';
import { localDay, todayLima } from '@/lib/streak';
import { C } from '@/lib/theme';
import { usePoll } from '@/lib/use-poll';

export default function Historia() {
  const user = session.user!;
  const [items, setItems] = useState<Milestone[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Sin tablas nuevas: se arma con lo que ya existe (pareja, recuerdos y respuestas).
  usePoll(async () => {
    try {
      const [c, mems, hist] = await Promise.all([getCouple(user.id), getMemories(user.id), getAnswerHistory(user.id)]);
      setItems(storyFrom(todayLima(), c?.start_date ?? null, mems, hist.map((h) => h.day)));
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  }, 30000);

  return (
    <Screen>
      <Pressable onPress={() => router.back()} accessibilityRole="button" hitSlop={12} style={{ alignSelf: 'flex-start' }}>
        <Text style={{ color: C.pink, fontWeight: '700', fontSize: 16 }}>‹ Volver</Text>
      </Pressable>
      <View style={{ gap: 4 }}>
        <Title>Nuestra Historia</Title>
        <Muted>Los momentos que han construido juntos.</Muted>
      </View>
      <ErrorText>{error}</ErrorText>
      {items === null && !error && <Muted>Cargando…</Muted>}
      {items?.map((m, i) => (
        <Animated.View key={`${m.day}-${i}`} entering={FadeInDown.delay(i * 120)} style={{ flexDirection: 'row', gap: 14 }}>
          <View style={{ alignItems: 'center' }}>
            <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: C.pinkSoft, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ fontSize: 22 }}>{m.emoji}</Text>
            </View>
            {i < items.length - 1 && <View style={{ flex: 1, width: 3, backgroundColor: C.pinkSoft, marginTop: 4, marginBottom: -20 }} />}
          </View>
          <Card style={{ flex: 1, gap: 4 }}>
            {m.day && (
              <Text style={{ fontSize: 12, fontWeight: '700', color: C.pink, letterSpacing: 1 }}>
                {(i === items.length - 1 ? 'HOY · ' : 'EL ') + localDay(m.day).toLocaleDateString('es-PE', { day: 'numeric', month: 'long', year: 'numeric' }).toUpperCase()}
              </Text>
            )}
            <Text style={{ fontSize: 16, fontWeight: '600', color: C.text, lineHeight: 22 }}>{m.title}</Text>
          </Card>
        </Animated.View>
      ))}
      {items && !items.some((m) => m.emoji === '💞') && (
        <Muted>Elijan en Inicio la fecha en que empezaron para que su historia arranque desde el principio.</Muted>
      )}
    </Screen>
  );
}
