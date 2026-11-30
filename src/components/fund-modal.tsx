import { useState } from 'react';
import { Modal, Pressable, Text, View } from 'react-native';

import { Button, ErrorText, Input, Muted } from '@/components/ui';
import { addToSavings, setSavingsGoal, type Couple } from '@/lib/db';
import { DEPOSITS, soles } from '@/lib/profile';
import { C } from '@/lib/theme';

/** Alcancía AYNI: saldo, meta, progreso, depósitos y cambio de meta. */
export function FundModal({ userId, couple, onClose, onChange }: {
  userId: string;
  couple: Couple;
  onClose: () => void;
  onChange: (c: Couple) => void;
}) {
  const [mode, setMode] = useState<'view' | 'add' | 'goal'>('view');
  const [goal, setGoal] = useState(couple.savings_goal ? String(couple.savings_goal) : '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [thanks, setThanks] = useState<string | null>(null);

  const { savings, savings_goal } = couple;
  const pct = savings_goal > 0 ? Math.min(1, savings / savings_goal) : 0;

  async function run(fn: () => Promise<Couple>, done: string) {
    setBusy(true);
    setError(null);
    try {
      onChange(await fn());
      setThanks(done);
      setMode('view');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: 'rgba(43,36,48,0.35)' }} onPress={onClose} accessibilityLabel="Cerrar" />
      <View style={{ backgroundColor: C.card, borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 22, gap: 14, paddingBottom: 36 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text style={{ fontSize: 20, fontWeight: '800', color: C.green }}>🐷 Nuestro fondo</Text>
          <Pressable onPress={onClose} hitSlop={12} accessibilityRole="button" accessibilityLabel="Cerrar">
            <Text style={{ fontSize: 26, color: C.muted }}>×</Text>
          </Pressable>
        </View>

        <View accessible accessibilityLabel={`${soles(savings)}${savings_goal > 0 ? ` de ${soles(savings_goal)}` : ''}`}>
          <Text style={{ fontSize: 34, fontWeight: '800', color: C.text }}>{soles(savings)}</Text>
          <Muted>{savings_goal > 0 ? `de ${soles(savings_goal)} · ${Math.round(pct * 100)}%` : 'Aún no tienen una meta'}</Muted>
        </View>
        {savings_goal > 0 && (
          <View
            accessibilityRole="progressbar"
            accessibilityValue={{ min: 0, max: 100, now: Math.round(pct * 100) }}
            style={{ height: 14, borderRadius: 7, backgroundColor: C.greenSoft, overflow: 'hidden' }}>
            <View style={{ width: `${pct * 100}%`, height: '100%', backgroundColor: C.green, borderRadius: 7 }} />
          </View>
        )}
        {thanks && <Text style={{ color: C.green, fontWeight: '600' }}>{thanks}</Text>}

        {mode === 'add' ? (
          <View style={{ gap: 10 }}>
            <Muted>¿Cuánto añaden? (simbólico, sin pago real)</Muted>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              {DEPOSITS.map((a) => (
                <Pressable
                  key={a}
                  disabled={busy}
                  onPress={() => run(() => addToSavings(userId, a), `+${soles(a)} al fondo 💚`)}
                  accessibilityRole="button"
                  style={({ pressed }) => ({
                    flex: 1, paddingVertical: 14, borderRadius: 16, alignItems: 'center',
                    backgroundColor: C.greenSoft, opacity: pressed || busy ? 0.6 : 1,
                  })}>
                  <Text style={{ fontSize: 16, fontWeight: '800', color: C.green }}>{soles(a)}</Text>
                </Pressable>
              ))}
            </View>
            <Button label="Cancelar" variant="soft" onPress={() => setMode('view')} />
          </View>
        ) : mode === 'goal' ? (
          <View style={{ gap: 10 }}>
            <Input
              placeholder="Meta en soles (ej. 100)"
              value={goal}
              onChangeText={(t) => setGoal(t.replace(',', '.').replace(/[^\d.]/g, ''))}
              keyboardType="decimal-pad"
              maxLength={9}
              autoFocus
            />
            <Button label="Guardar meta" busy={busy} onPress={() => run(() => setSavingsGoal(userId, Number(goal || 0)), 'Meta actualizada 🎯')} />
            <Button label="Cancelar" variant="soft" onPress={() => setMode('view')} />
          </View>
        ) : (
          <View style={{ gap: 10 }}>
            <Button label="Añadir dinero" onPress={() => { setThanks(null); setMode('add'); }} />
            <Button label={savings_goal > 0 ? 'Cambiar meta' : 'Poner una meta'} variant="soft" onPress={() => { setThanks(null); setMode('goal'); }} />
          </View>
        )}
        <ErrorText>{error}</ErrorText>
      </View>
    </Modal>
  );
}
