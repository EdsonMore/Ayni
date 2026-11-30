import { DateTimePicker } from '@expo/ui/community/datetime-picker';
import { useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { Button, Card, ErrorText, Input, Muted, Screen, Title } from '@/components/ui';
import { addSealedNote, getSealedNotes, type SealedKind, type SealedNote } from '@/lib/db';
import { scheduleUnlocks } from '@/lib/notify';
import { session } from '@/lib/session';
import { dayOf, nextNinePmLima } from '@/lib/streak';
import { C } from '@/lib/theme';
import { usePoll } from '@/lib/use-poll';

const fmtDate = (iso: string) => new Date(iso).toLocaleDateString('es-PE', { day: 'numeric', month: 'long', year: 'numeric' });
const fmtTime = (iso: string) => new Date(iso).toLocaleTimeString('es-PE', { hour: 'numeric', minute: '2-digit' });
const whenLabel = (iso: string) => {
  const d = dayOf(new Date(iso));
  const today = new Date();
  const tomorrow = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);
  const day = d === dayOf(today) ? 'hoy' : d === dayOf(tomorrow) ? 'mañana' : `el ${fmtDate(iso)}`;
  return `${day} a las ${fmtTime(iso)}`;
};

export default function Capsula() {
  const user = session.user!;
  const partner = session.partnerName ?? 'tu pareja';
  const [tab, setTab] = useState<SealedKind>('capsula');
  const [notes, setNotes] = useState<SealedNote[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const load = async () => {
    try {
      const n = await getSealedNotes(user.id);
      setNotes(n);
      setLoadError(null);
      scheduleUnlocks(n, partner).catch(() => {});
    } catch (e) {
      setLoadError((e as Error).message);
    }
  };
  usePoll(load, 10000); // el servidor decide cuándo se abre: así se desbloquea sola en pantalla

  const mine = notes?.filter((n) => n.kind === tab) ?? [];

  return (
    <Screen>
      <Title>Cápsula</Title>
      <View style={{ flexDirection: 'row', backgroundColor: C.card, borderRadius: 14, padding: 4, gap: 4 }} accessibilityRole="tablist">
        {([['capsula', '💌 Cápsula del tiempo'], ['no_lo_dije', '🤫 No lo dije']] as const).map(([k, label]) => (
          <Pressable
            key={k}
            onPress={() => setTab(k)}
            accessibilityRole="tab"
            accessibilityState={{ selected: tab === k }}
            style={{ flex: 1, paddingVertical: 10, borderRadius: 10, alignItems: 'center', backgroundColor: tab === k ? C.pinkSoft : 'transparent' }}>
            <Text style={{ fontWeight: '700', color: tab === k ? C.pink : C.muted }}>{label}</Text>
          </Pressable>
        ))}
      </View>

      <ErrorText>{loadError}</ErrorText>
      {tab === 'capsula' ? (
        <CapsulaView notes={mine} loading={!notes} userId={user.id} partner={partner} onSaved={load} />
      ) : (
        <NoLoDijeView notes={mine} loading={!notes} userId={user.id} partner={partner} onSaved={load} />
      )}
    </Screen>
  );
}

type ViewProps = { notes: SealedNote[]; loading: boolean; userId: string; partner: string; onSaved: () => void };

function useSave(userId: string, kind: SealedKind, onSaved: () => void) {
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const save = async (unlockAt: string) => {
    setBusy(true);
    setError(null);
    try {
      await addSealedNote(userId, kind, body, unlockAt);
      setBody('');
      setDone(unlockAt);
      onSaved();
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  };
  return { body, setBody, busy, error, done, save };
}

// ---------- Cápsula del tiempo ----------

function CapsulaView({ notes, loading, userId, partner, onSaved }: ViewProps) {
  const s = useSave(userId, 'capsula', onSaved);
  const [writing, setWriting] = useState(false);
  const [picking, setPicking] = useState(false);
  const tomorrow = () => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1);
  };
  const [openDay, setOpenDay] = useState(tomorrow);
  // ponytail: se abre a las 9:00 am del día elegido (hora del celular); agregar selector de hora si lo piden.
  const unlockAt = () => new Date(openDay.getFullYear(), openDay.getMonth(), openDay.getDate(), 9).toISOString();

  return (
    <>
      {writing ? (
        <Card style={{ gap: 12 }}>
          <Muted>Escribe una carta para el futuro. Nadie podrá leerla hasta el día que elijas.</Muted>
          <Input
            placeholder={`Querid@ ${partner}…`}
            value={s.body}
            onChangeText={s.setBody}
            multiline
            maxLength={4000}
            style={{ minHeight: 160, textAlignVertical: 'top' }}
          />
          <Pressable onPress={() => setPicking(true)} accessibilityRole="button" accessibilityLabel={`Se abrirá el ${fmtDate(unlockAt())}. Toca para cambiar`}>
            <Text style={{ fontSize: 15, color: C.text, paddingVertical: 4 }}>
              🔓 Se abrirá el {fmtDate(unlockAt())}  <Text style={{ color: C.pink }}>cambiar</Text>
            </Text>
          </Pressable>
          {picking && (
            <DateTimePicker
              value={openDay}
              minimumDate={tomorrow()}
              accentColor={C.pink}
              positiveButton={{ label: 'Listo' }}
              negativeButton={{ label: 'Cancelar' }}
              onValueChange={(_, d) => { setPicking(false); setOpenDay(d); }}
              onDismiss={() => setPicking(false)}
            />
          )}
          <ErrorText>{s.error}</ErrorText>
          <Button label="Sellar cápsula" busy={s.busy} onPress={async () => { if (await s.save(unlockAt())) setWriting(false); }} />
          <Button label="Cancelar" variant="soft" onPress={() => setWriting(false)} />
        </Card>
      ) : (
        <Button label="✍️ Escribir una carta" onPress={() => setWriting(true)} />
      )}
      {s.done && !writing && <Muted>Cápsula sellada. Se abrirá {whenLabel(s.done)} y les llegará un aviso.</Muted>}

      {loading ? (
        <ActivityIndicator color={C.pink} style={{ marginTop: 30 }} />
      ) : notes.length === 0 ? (
        <Card style={{ alignItems: 'center', gap: 6, paddingVertical: 28 }}>
          <Text style={{ fontSize: 36 }}>⏳</Text>
          <Muted>Aún no hay cápsulas. Escriban una para abrirla en un aniversario.</Muted>
        </Card>
      ) : (
        notes.map((n) => <CapsuleCard key={n.id + n.unlocked} n={n} partner={partner} />)
      )}
    </>
  );
}

function CapsuleCard({ n, partner }: { n: SealedNote; partner: string }) {
  const from = n.mine ? 'De ti' : `De ${partner}`;
  if (!n.unlocked) {
    return (
      <Card style={{ gap: 8, backgroundColor: C.peachSoft }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Text style={{ fontSize: 30 }}>🔒</Text>
          <View style={{ flex: 1 }}>
            <Text style={{ fontWeight: '700', color: C.text }}>{from}</Text>
            <Muted>Se abre {whenLabel(n.unlock_at)}</Muted>
          </View>
        </View>
        {n.body && (
          <Text style={{ color: C.muted, fontStyle: 'italic' }} numberOfLines={2}>
            Solo tú la ves hasta entonces: “{n.body}”
          </Text>
        )}
      </Card>
    );
  }
  return (
    <Animated.View entering={FadeInDown.duration(500)}>
      <Card style={{ gap: 8 }}>
        <Text style={{ fontWeight: '700', color: C.pink }}>💌 {from} · abierta el {fmtDate(n.unlock_at)}</Text>
        <Text style={{ fontSize: 16, color: C.text, lineHeight: 24 }}>{n.body}</Text>
      </Card>
    </Animated.View>
  );
}

// ---------- Baúl de "No lo dije" ----------

function NoLoDijeView({ notes, loading, userId, partner, onSaved }: ViewProps) {
  const s = useSave(userId, 'no_lo_dije', onSaved);
  const received = notes.filter((n) => !n.mine);
  const sent = notes.filter((n) => n.mine);

  return (
    <>
      <Card style={{ gap: 12 }}>
        <Muted>Eso bonito que te da vergüenza decirle en persona. {partner} lo recibirá a las 9:00 pm.</Muted>
        <Input
          placeholder="Nunca te lo dije, pero…"
          value={s.body}
          onChangeText={s.setBody}
          multiline
          maxLength={4000}
          style={{ minHeight: 90, textAlignVertical: 'top' }}
        />
        <ErrorText>{s.error}</ErrorText>
        <Button label="Guardar en el baúl" busy={s.busy} onPress={() => s.save(nextNinePmLima())} />
        {s.done && <Muted>Guardado 🤫 Se entregará {whenLabel(s.done)}.</Muted>}
      </Card>

      <Text style={{ fontSize: 17, fontWeight: '700', color: C.text }}>Para ti</Text>
      {loading ? (
        <ActivityIndicator color={C.pink} />
      ) : received.length === 0 ? (
        <Muted>Todavía no hay notas de {partner}.</Muted>
      ) : (
        received.map((n) => <ReceivedNote key={n.id + n.unlocked} n={n} />)
      )}

      {sent.length > 0 && (
        <>
          <Text style={{ fontSize: 17, fontWeight: '700', color: C.text }}>Lo que tú no dijiste</Text>
          {sent.map((n) => (
            <Card key={n.id} style={{ gap: 4 }}>
              <Text style={{ color: C.text }}>{n.body}</Text>
              <Muted>{n.unlocked ? `Entregada ${whenLabel(n.unlock_at)} ✓` : `Se entrega ${whenLabel(n.unlock_at)}`}</Muted>
            </Card>
          ))}
        </>
      )}
    </>
  );
}

function ReceivedNote({ n }: { n: SealedNote }) {
  if (!n.unlocked) {
    // El texto ni siquiera llegó al celular: barras "borrosas" en su lugar.
    return (
      <Card style={{ gap: 8, backgroundColor: C.pinkSoft }}>
        <View style={{ gap: 6, opacity: 0.5 }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {[92, 78, 55].map((w) => (
            <View key={w} style={{ height: 12, width: `${w}%`, borderRadius: 6, backgroundColor: C.pink, opacity: 0.35 }} />
          ))}
        </View>
        <Text style={{ fontWeight: '600', color: C.pink }}>🔒 Se abrirá {whenLabel(n.unlock_at)}</Text>
      </Card>
    );
  }
  return (
    <Animated.View entering={FadeInDown.duration(700)}>
      <Card style={{ gap: 6 }}>
        <Text style={{ fontSize: 16, color: C.text, lineHeight: 24 }}>“{n.body}”</Text>
        <Muted>{whenLabel(n.unlock_at).replace(/^el /, '')}</Muted>
      </Card>
    </Animated.View>
  );
}
