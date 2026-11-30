import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, Text, Vibration, View } from 'react-native';

import { Button, Card, ErrorText, Muted, ProfileButton, Screen, Title } from '@/components/ui';
import { completeChallenge, getCouple } from '@/lib/db';
import { CHALLENGE_POINTS, CHALLENGES, CHALLENGES_PER_DAY, pickChallenge } from '@/lib/games';
import { session } from '@/lib/session';
import { C } from '@/lib/theme';
import { usePoll } from '@/lib/use-poll';

const SPIN_MS = 1200;

export default function Juegos() {
  const user = session.user!;
  const [points, setPoints] = useState<number | null>(null);
  const [today, setToday] = useState(0); // retos completados hoy
  const [challenge, setChallenge] = useState<number | null>(null);
  const [spinning, setSpinning] = useState(false);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [turn] = useState(() => new Animated.Value(0));
  const ticker = useRef<ReturnType<typeof setInterval> | undefined>(undefined);
  useEffect(() => () => clearInterval(ticker.current), []);

  usePoll(async () => {
    const c = await getCouple(user.id);
    setPoints(c?.love_points ?? 0);
    setToday(c?.challenges_today ?? 0);
  }, 15000);
  const full = today >= CHALLENGES_PER_DAY;

  function spin() {
    if (spinning) return;
    setSpinning(true);
    setDone(false);
    setError(null);
    Vibration.vibrate(30);
    // Los retos pasan rápido mientras gira; al parar queda uno distinto del anterior.
    ticker.current = setInterval(() => setChallenge((c) => pickChallenge(c)), 90);
    turn.setValue(0);
    Animated.timing(turn, { toValue: 1, duration: SPIN_MS, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start(() => {
      clearInterval(ticker.current);
      setChallenge((c) => pickChallenge(c));
      setSpinning(false);
      Vibration.vibrate(60);
    });
  }

  async function complete() {
    setBusy(true);
    try {
      const r = await completeChallenge(user.id);
      setPoints(r.love_points);
      setToday(r.challenges_today);
      setDone(true);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const rotate = turn.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '1080deg'] });

  return (
    <Screen>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Title>Juegos</Title>
        <ProfileButton />
      </View>

      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: C.pinkSoft, paddingVertical: 14 }}>
        <Text style={{ fontSize: 30 }}>💗</Text>
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 26, fontWeight: '800', color: C.pink }}>{points ?? '…'}</Text>
          <Muted>puntos de amor</Muted>
        </View>
      </Card>

      <Card style={{ alignItems: 'center', gap: 16, paddingVertical: 28 }}>
        <Text style={{ fontSize: 12, fontWeight: '700', color: C.orange, letterSpacing: 1 }}>
          RULETA DE RETOS · {Math.min(today, CHALLENGES_PER_DAY)}/{CHALLENGES_PER_DAY} HOY
        </Text>
        <Pressable
          onPress={spin}
          disabled={spinning}
          accessibilityRole="button"
          accessibilityLabel="Girar la ruleta de retos"
          style={({ pressed }) => ({
            width: 190, height: 190, borderRadius: 95, backgroundColor: C.peachSoft,
            alignItems: 'center', justifyContent: 'center', gap: 4, opacity: pressed ? 0.8 : 1,
            borderWidth: 6, borderColor: C.orange,
          })}>
          <Animated.Text style={{ fontSize: 64, transform: [{ rotate }] }}>🎲</Animated.Text>
          <Text style={{ fontSize: 24, fontWeight: '800', color: C.orange }}>{spinning ? '…' : 'Girar'}</Text>
        </Pressable>

        {challenge === null ? (
          <Muted>Giren la ruleta y cumplan el reto juntos. Cada reto completado suma {CHALLENGE_POINTS} puntos (máx. {CHALLENGES_PER_DAY} al día).</Muted>
        ) : (
          <View style={{ alignSelf: 'stretch', gap: 12 }} accessibilityLiveRegion="polite">
            <Text style={{ fontSize: 20, fontWeight: '700', color: C.text, textAlign: 'center', lineHeight: 28 }}>
              {CHALLENGES[challenge]}
            </Text>
            {!spinning && (done ? (
              <>
                <Text style={{ textAlign: 'center', fontWeight: '700', color: C.green, fontSize: 16 }}>
                  ¡+{CHALLENGE_POINTS} puntos de amor! 🎉
                </Text>
                <Button label="📸 Subir la foto al Diario" variant="soft" onPress={() => router.navigate('/diario')} />
              </>
            ) : full ? (
              <Text style={{ textAlign: 'center', fontWeight: '700', color: C.orange, fontSize: 16 }}>Vuelvan mañana para más retos 🎲</Text>
            ) : (
              <Button label="¡Completado!" busy={busy} onPress={complete} />
            ))}
            <ErrorText>{error}</ErrorText>
          </View>
        )}
      </Card>

      <Pressable onPress={() => router.push('/historia')} accessibilityRole="button">
        <Card style={{ gap: 6, backgroundColor: C.blueSoft }}>
          <Text style={{ fontSize: 12, fontWeight: '700', color: C.blue, letterSpacing: 1 }}>NUESTRA HISTORIA</Text>
          <Text style={{ fontSize: 17, fontWeight: '600', color: C.text }}>📜 Su línea del tiempo, desde que se conocieron ›</Text>
        </Card>
      </Pressable>
    </Screen>
  );
}
