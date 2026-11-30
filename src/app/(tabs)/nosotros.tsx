import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Card, ErrorText, Muted, ProfileButton, Screen, Title } from '@/components/ui';
import { getMoods, getStats, setMood, type MoodDay, type Stats } from '@/lib/db';
import { session } from '@/lib/session';
import { localDay } from '@/lib/streak';
import { C } from '@/lib/theme';
import { usePoll } from '@/lib/use-poll';
import { MOODS } from '@/lib/widget';

const MOOD_LABELS = ['Feliz', 'Bien', 'Normal', 'Bajoneado', 'Triste'];

function StatCard({ value, label, emoji, bg, fg }: { value: string; label: string; emoji: string; bg: string; fg: string }) {
  return (
    <Card style={{ flex: 1, backgroundColor: bg, minHeight: 130, justifyContent: 'space-between' }}>
      <Text style={{ fontSize: 30, alignSelf: 'flex-end' }}>{emoji}</Text>
      <View accessible accessibilityLabel={`${label}: ${value}`}>
        <Text style={{ fontSize: 34, fontWeight: '800', color: fg }}>{value}</Text>
        <Text style={{ fontSize: 14, fontWeight: '600', color: fg }}>{label}</Text>
      </View>
    </Card>
  );
}

export default function Nosotros() {
  const user = session.user!;
  const partner = session.partnerName ?? 'tu pareja';
  const [stats, setStats] = useState<Stats | null>(null);
  const [moods, setMoods] = useState<MoodDay[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  usePoll(async () => {
    try {
      const [s, m] = await Promise.all([getStats(user.id), getMoods(user.id)]);
      setStats(s);
      setMoods(m);
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  }, 15000);

  async function pickMood(mood: number) {
    try {
      setMoods(await setMood(user.id, mood));
    } catch (e) {
      setError((e as Error).message);
    }
  }

  const v = (n: number | null | undefined, suffix = '') => (stats ? (n == null ? '–' : `${n}${suffix}`) : '…');
  const today = moods?.at(-1);

  return (
    <Screen>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Title>Tú y {partner}</Title>
        <ProfileButton />
      </View>

      <Text style={{ fontSize: 17, fontWeight: '700', color: C.text }}>Estadísticas de la pareja</Text>
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <StatCard value={v(stats?.days_together)} label="Días juntos" emoji="❤️" bg={C.pinkSoft} fg={C.pink} />
        <StatCard value={v(stats?.answered_pct, '%')} label="Preguntas contestadas" emoji="💬" bg={C.peachSoft} fg={C.orange} />
      </View>
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <StatCard value={v(stats?.memories)} label="Recuerdos creados" emoji="📸" bg={C.greenSoft} fg={C.green} />
        <StatCard value={v(stats?.streak_days)} label={`Racha · ${stats?.points ?? 0} pts`} emoji="🔥" bg={C.blueSoft} fg={C.blue} />
      </View>
      <ErrorText>{error}</ErrorText>

      <Card style={{ gap: 12 }}>
        <Text style={{ fontSize: 17, fontWeight: '700', color: C.text }}>¿Cómo te sientes hoy?</Text>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          {MOODS.map((e, i) => {
            const selected = today?.mine === i + 1;
            return (
              <Pressable
                key={e}
                onPress={() => pickMood(i + 1)}
                accessibilityRole="button"
                accessibilityLabel={MOOD_LABELS[i]}
                accessibilityState={{ selected }}
                style={{
                  width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center',
                  backgroundColor: selected ? C.pinkSoft : C.bg, borderWidth: 2, borderColor: selected ? C.pink : 'transparent',
                }}>
                <Text style={{ fontSize: 28 }}>{e}</Text>
              </Pressable>
            );
          })}
        </View>
        <Muted>Opcional. {partner} ve tu ánimo y tú el suyo.</Muted>
      </Card>

      <Card style={{ gap: 10 }}>
        <Text style={{ fontSize: 17, fontWeight: '700', color: C.text }}>Últimos 14 días</Text>
        {moods ? (
          (['mine', 'theirs'] as const).map((who) => (
            <View key={who} style={{ gap: 6 }}>
              <Muted>{who === 'mine' ? 'Tú' : partner}</Muted>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                {moods.map((d) => {
                  const m = d[who];
                  const date = localDay(d.day).toLocaleDateString('es-PE', { day: 'numeric', month: 'short' });
                  return (
                    <View
                      key={d.day}
                      accessible
                      accessibilityLabel={`${date}: ${m ? MOOD_LABELS[m - 1] : 'sin registro'}`}
                      style={{ width: 38, height: 38, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: m ? C.pinkSoft : C.bg }}>
                      <Text style={{ fontSize: m ? 20 : 11, color: C.muted }}>{m ? MOODS[m - 1] : localDay(d.day).getDate()}</Text>
                    </View>
                  );
                })}
              </View>
            </View>
          ))
        ) : (
          <Muted>Cargando…</Muted>
        )}
      </Card>

      <Pressable onPress={() => router.push('/capsula')} accessibilityRole="button">
        <Card style={{ gap: 6, backgroundColor: C.pinkSoft }}>
          <Text style={{ fontSize: 12, fontWeight: '700', color: C.pink, letterSpacing: 1 }}>CÁPSULA</Text>
          <Text style={{ fontSize: 17, fontWeight: '600', color: C.text }}>💌 Cápsula del tiempo y 🤫 No lo dije ›</Text>
        </Card>
      </Pressable>

      <Pressable onPress={() => router.push('/guia')} accessibilityRole="button">
        <Card style={{ gap: 6, backgroundColor: C.blueSoft }}>
          <Text style={{ fontSize: 12, fontWeight: '700', color: C.blue, letterSpacing: 1 }}>GUÍA ANTI-PELEA</Text>
          <Text style={{ fontSize: 17, fontWeight: '600', color: C.text }}>¿Discutieron? 6 pasos para volver a hablar ›</Text>
        </Card>
      </Pressable>
    </Screen>
  );
}
