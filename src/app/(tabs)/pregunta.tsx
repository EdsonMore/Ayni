import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Button, Card, ErrorText, Input, Muted, Screen, StatusChip, Title } from '@/components/ui';
import { getAnswers, saveAnswer, type DailyAnswers } from '@/lib/db';
import { QUESTIONS } from '@/lib/questions';
import { session } from '@/lib/session';
import { todayLima } from '@/lib/streak';
import { C } from '@/lib/theme';
import { usePoll } from '@/lib/use-poll';

export default function Pregunta() {
  const user = session.user!;
  const partner = session.partnerName ?? 'tu pareja';
  const [data, setData] = useState<DailyAnswers | null>(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Refresca mientras falte la respuesta del otro.
  usePoll(async () => {
    if (data?.status !== 'desbloqueado' || data.day !== todayLima()) setData(await getAnswers(user.id));
  }, 5000);

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      setData(await saveAnswer(user.id, text));
      setText('');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Title>Pregunta del día</Title>
        <Pressable onPress={() => router.push('/historial')} accessibilityRole="button" hitSlop={10}>
          <Text style={{ color: C.pink, fontWeight: '700', fontSize: 15 }}>📖 Historial ›</Text>
        </Pressable>
      </View>
      <Card style={{ gap: 12, backgroundColor: C.blueSoft }}>
        <Text style={{ fontSize: 20, fontWeight: '700', color: C.text, lineHeight: 28 }}>
          {data ? QUESTIONS[data.questionId] : 'Cargando…'}
        </Text>
        {data && <StatusChip status={data.status} />}
      </Card>

      {data?.status === 'pendiente_tuya' && (
        <Card style={{ gap: 12 }}>
          <Muted>Responde para ver lo que dijo {partner}. Ninguno ve la respuesta del otro hasta que ambos contesten.</Muted>
          <Input
            placeholder="Escribe tu respuesta…"
            value={text}
            onChangeText={setText}
            multiline
            maxLength={2000}
            style={{ minHeight: 110, textAlignVertical: 'top' }}
          />
          <ErrorText>{error}</ErrorText>
          <Button label="Enviar respuesta" onPress={submit} busy={busy} />
        </Card>
      )}

      {data?.mine != null && (
        <Answer who="Tú" text={data.mine} />
      )}
      {data?.status === 'pendiente_suya' && (
        <Card style={{ alignItems: 'center', gap: 6, backgroundColor: C.pinkSoft }}>
          <Text style={{ fontSize: 32 }}>🔒</Text>
          <Muted>La respuesta de {partner} se desbloquea cuando responda.</Muted>
        </Card>
      )}
      {data?.theirs != null && <Answer who={partner} text={data.theirs} />}
    </Screen>
  );
}

const Answer = ({ who, text }: { who: string; text: string }) => (
  <Card style={{ gap: 6 }}>
    <Text style={{ fontWeight: '700', color: C.pink }}>{who}</Text>
    <Text style={{ fontSize: 16, color: C.text, lineHeight: 23 }}>{text}</Text>
  </Card>
);
