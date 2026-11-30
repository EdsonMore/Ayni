import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Card, ErrorText, Muted, Screen, Title } from '@/components/ui';
import { getAnswerHistory, toggleReaction, type HistoryItem } from '@/lib/db';
import { QUESTIONS } from '@/lib/questions';
import { session } from '@/lib/session';
import { localDay } from '@/lib/streak';
import { C } from '@/lib/theme';
import { usePoll } from '@/lib/use-poll';

export default function Historial() {
  const user = session.user!;
  const partner = session.partnerName ?? 'Tu pareja';
  const [items, setItems] = useState<HistoryItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  usePoll(async () => {
    try {
      setItems(await getAnswerHistory(user.id));
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  }, 15000);

  async function like(item: HistoryItem) {
    const set = (liked: boolean) => setItems((xs) => xs?.map((x) => (x.theirs_id === item.theirs_id ? { ...x, liked } : x)) ?? null);
    set(!item.liked); // optimista
    try {
      set((await toggleReaction(user.id, item.theirs_id)).liked);
    } catch (e) {
      set(item.liked);
      setError((e as Error).message);
    }
  }

  return (
    <Screen>
      <Pressable onPress={() => router.back()} accessibilityRole="button" hitSlop={12} style={{ alignSelf: 'flex-start' }}>
        <Text style={{ color: C.pink, fontWeight: '700', fontSize: 16 }}>‹ Volver</Text>
      </Pressable>
      <View style={{ gap: 4 }}>
        <Title>Álbum de respuestas</Title>
        <Muted>Las preguntas que ya respondieron los dos.</Muted>
      </View>
      <ErrorText>{error}</ErrorText>
      {items === null && !error && <Muted>Cargando…</Muted>}
      {items?.length === 0 && (
        <Card style={{ alignItems: 'center', gap: 6 }}>
          <Text style={{ fontSize: 32 }}>📖</Text>
          <Muted>Aún no hay respuestas. Cuando los dos respondan la pregunta del día, aparecerá aquí.</Muted>
        </Card>
      )}
      {items?.map((it) => (
        <Card key={it.day} style={{ gap: 10 }}>
          <Text style={{ fontSize: 12, fontWeight: '700', color: C.blue, letterSpacing: 1 }}>
            {localDay(it.day).toLocaleDateString('es-PE', { day: 'numeric', month: 'long', year: 'numeric' }).toUpperCase()}
          </Text>
          <Text style={{ fontSize: 17, fontWeight: '700', color: C.text, lineHeight: 24 }}>{QUESTIONS[it.question_id]}</Text>
          <View style={{ gap: 2 }}>
            <Text style={{ fontWeight: '700', color: C.pink }}>Tú{it.liked_mine ? ` · ❤️ le gustó a ${partner}` : ''}</Text>
            <Text style={{ fontSize: 15, color: C.text, lineHeight: 22 }}>{it.mine}</Text>
          </View>
          <View style={{ gap: 2 }}>
            <Text style={{ fontWeight: '700', color: C.pink }}>{partner}</Text>
            <Text style={{ fontSize: 15, color: C.text, lineHeight: 22 }}>{it.theirs}</Text>
          </View>
          <Pressable
            onPress={() => like(it)}
            accessibilityRole="button"
            accessibilityState={{ selected: it.liked }}
            accessibilityLabel={it.liked ? 'Quitar me gustó' : `Me gustó la respuesta de ${partner}`}
            hitSlop={8}
            style={{
              alignSelf: 'flex-start', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 12,
              backgroundColor: it.liked ? C.pink : C.pinkSoft,
            }}>
            <Text style={{ fontWeight: '700', color: it.liked ? '#fff' : C.pink }}>{it.liked ? '❤️ Te gustó' : '🤍 Me gustó'}</Text>
          </Pressable>
        </Card>
      ))}
    </Screen>
  );
}
