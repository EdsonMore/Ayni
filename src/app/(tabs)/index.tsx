import { DateTimePicker } from '@expo/ui/community/datetime-picker';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Animated, AppState, Pressable, Text, Vibration, View } from 'react-native';

import { Card, ErrorText, Muted, Screen, StatusChip, Title } from '@/components/ui';
import { checkIn, getAnswers, getCouple, getStreak, sendHeart, setStartDate, type AnswerStatus } from '@/lib/db';
import { QUESTIONS } from '@/lib/questions';
import { session } from '@/lib/session';
import { dayOf, daysBetween, localDay, todayLima, type StreakState } from '@/lib/streak';
import { C } from '@/lib/theme';
import { usePoll } from '@/lib/use-poll';

export default function Inicio() {
  const user = session.user!;
  const partner = session.partnerName ?? 'tu pareja';
  const [streak, setStreak] = useState<StreakState | null>(null);
  const [question, setQuestion] = useState<{ id: number; status: AnswerStatus } | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [startDate, setStart] = useState<string | null | undefined>(undefined); // undefined = cargando
  const [picking, setPicking] = useState(false);
  const [dateError, setDateError] = useState<string | null>(null);
  const [scale] = useState(() => new Animated.Value(1));
  const lastHeart = useRef<string | null | undefined>(undefined); // undefined = aún no leído

  const beat = (times: number) =>
    Animated.sequence(
      Array.from({ length: times }, () => [
        Animated.timing(scale, { toValue: 1.18, duration: 120, useNativeDriver: true }),
        Animated.timing(scale, { toValue: 1, duration: 160, useNativeDriver: true }),
      ]).flat(),
    ).start();

  // Check-in al abrir la pantalla y cada vez que la app vuelve al frente (cuenta para la racha).
  useEffect(() => {
    const run = () => checkIn(user.id).then(setStreak).catch(() => {});
    run();
    const sub = AppState.addEventListener('change', (s) => s === 'active' && run());
    return () => sub.remove();
  }, [user.id]);

  usePoll(async () => {
    const [s, a, c] = await Promise.all([getStreak(user.id), getAnswers(user.id), getCouple(user.id)]);
    setStreak(s);
    setQuestion({ id: a.questionId, status: a.status });
    if (c?.partner_name) session.partnerName = c.partner_name;
    setStart(c?.start_date ?? null);
    // Latido recibido: solo si es nuevo y lo mandó la otra persona.
    const at = c?.last_heart_at ?? null;
    if (lastHeart.current !== undefined && at && at !== lastHeart.current && c?.last_heart_from !== user.id) {
      Vibration.vibrate([0, 80, 120, 80]);
      beat(2);
      setToast(`${partner} te mandó un latido`);
      setTimeout(() => setToast(null), 4000);
    }
    lastHeart.current = at;
  }, 5000);

  async function pickStart(d: Date) {
    setPicking(false);
    try {
      setStart((await setStartDate(user.id, dayOf(d))).start_date);
      setDateError(null);
    } catch (e) {
      setDateError((e as Error).message);
    }
  }

  function tapHeart() {
    Vibration.vibrate(60);
    beat(1);
    sendHeart(user.id).catch(() => {});
  }

  return (
    <Screen>
      <View style={{ gap: 4 }}>
        <Muted>Hola, {user.name ?? user.email}</Muted>
        <Title>Tú y {partner}</Title>
      </View>

      <Pressable
        onPress={() => setPicking(true)}
        accessibilityRole="button"
        accessibilityLabel={startDate ? `${daysBetween(startDate, todayLima())} días juntos. Toca para cambiar la fecha` : 'Elegir la fecha en que empezaron'}>
        <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: C.pinkSoft }}>
          <Text style={{ fontSize: 40 }}>💞</Text>
          {startDate ? (
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 40, fontWeight: '800', color: C.pink }}>{daysBetween(startDate, todayLima())}</Text>
              <Text style={{ fontSize: 15, fontWeight: '600', color: C.pink }}>Días juntos</Text>
              <Muted>desde el {localDay(startDate).toLocaleDateString('es-PE', { day: 'numeric', month: 'long', year: 'numeric' })}</Muted>
            </View>
          ) : (
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={{ fontSize: 17, fontWeight: '700', color: C.pink }}>¿Desde cuándo están juntos?</Text>
              <Muted>{startDate === undefined ? 'Cargando…' : 'Toca para elegir la fecha y empezar a contar.'}</Muted>
            </View>
          )}
        </Card>
      </Pressable>
      {picking && (
        <DateTimePicker
          value={startDate ? localDay(startDate) : new Date()}
          maximumDate={new Date()}
          accentColor={C.pink}
          positiveButton={{ label: 'Guardar' }}
          negativeButton={{ label: 'Cancelar' }}
          onValueChange={(_, d) => pickStart(d)}
          onDismiss={() => setPicking(false)}
        />
      )}
      <ErrorText>{dateError}</ErrorText>

      <Card style={{ alignItems: 'center', gap: 4, backgroundColor: C.peachSoft }}>
        <Text style={{ fontSize: 15, fontWeight: '600', color: C.orange }}>Racha</Text>
        <Text style={{ fontSize: 64, fontWeight: '800', color: C.text }} accessibilityLabel={`Racha de ${streak?.days ?? 0} días`}>
          {streak?.days ?? '–'} 🔥
        </Text>
        {streak && (
          <Muted>
            ×{streak.multiplier} · {streak.points} pts · {streak.todayDone ? 'hoy ✓' : `esperando a ${partner} hoy`}
          </Muted>
        )}
        {streak?.status === 'paused' && (
          <Text style={{ color: C.pink, fontWeight: '600', textAlign: 'center', marginTop: 6 }}>
            Racha en pausa: ayer no se conectaron los dos. Pronto podrán rescatarla.
          </Text>
        )}
      </Card>

      <Card style={{ alignItems: 'center', gap: 12, paddingVertical: 28 }}>
        <Pressable onPress={tapHeart} accessibilityRole="button" accessibilityLabel={`Mandar un latido a ${partner}`} hitSlop={20}>
          <Animated.View
            style={{
              width: 150, height: 150, borderRadius: 75, backgroundColor: C.pinkSoft,
              alignItems: 'center', justifyContent: 'center', transform: [{ scale }],
            }}>
            <Text style={{ fontSize: 76 }}>❤️</Text>
          </Animated.View>
        </Pressable>
        <Muted>{toast ?? `Toca para mandarle un latido a ${partner}`}</Muted>
      </Card>

      <Pressable onPress={() => router.navigate('/pregunta')} accessibilityRole="button">
        <Card style={{ gap: 10, backgroundColor: C.blueSoft }}>
          <Text style={{ fontSize: 12, fontWeight: '700', color: C.blue, letterSpacing: 1 }}>PREGUNTA DEL DÍA</Text>
          <Text style={{ fontSize: 17, fontWeight: '600', color: C.text }}>
            {question ? QUESTIONS[question.id] : 'Cargando…'}
          </Text>
          {question && <StatusChip status={question.status} suffix=" ›" />}
        </Card>
      </Pressable>
    </Screen>
  );
}
