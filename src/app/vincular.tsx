import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { Text } from 'react-native';

import { Button, Card, ErrorText, Input, Muted, Screen, Title } from '@/components/ui';
import { createCouple, getCouple, joinCouple, type Couple } from '@/lib/db';
import { session } from '@/lib/session';
import { usePoll } from '@/lib/use-poll';
import { C } from '@/lib/theme';

export default function Vincular() {
  const [couple, setCouple] = useState<Couple | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState<'gen' | 'join' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const user = session.user;

  const enter = (c: Couple) => {
    session.partnerName = c.partner_name;
    router.replace('/');
  };

  // Mientras se muestra mi código, espero a que el otro lo ingrese.
  usePoll(async () => {
    if (!user || !couple?.invite_code) return;
    const c = await getCouple(user.id);
    if (c?.user_b) enter(c);
  }, 3000);

  if (!user) return <Redirect href="/login" />;

  async function run(kind: 'gen' | 'join') {
    setBusy(kind);
    setError(null);
    try {
      if (kind === 'gen') setCouple(await createCouple(user!.id));
      else enter(await joinCouple(user!.id, code));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <Screen>
      <Title>Conecta con tu pareja</Title>
      <Muted>Uno genera el código y el otro lo escribe en su teléfono.</Muted>

      <Card style={{ gap: 12, backgroundColor: C.pinkSoft }}>
        <Text style={{ fontWeight: '700', color: C.text, fontSize: 16 }}>Generar mi código</Text>
        {couple?.invite_code ? (
          <>
            <Text
              selectable
              accessibilityLabel={`Código ${couple.invite_code.split('').join(' ')}`}
              style={{ fontSize: 44, fontWeight: '800', letterSpacing: 10, color: C.pink, textAlign: 'center' }}>
              {couple.invite_code}
            </Text>
            <Muted>Esperando a que tu pareja lo ingrese…</Muted>
          </>
        ) : (
          <Button label="Generar código" onPress={() => run('gen')} busy={busy === 'gen'} />
        )}
      </Card>

      <Card style={{ gap: 12 }}>
        <Text style={{ fontWeight: '700', color: C.text, fontSize: 16 }}>Tengo un código</Text>
        <Input
          placeholder="000000"
          value={code}
          onChangeText={(t) => setCode(t.replace(/\D/g, '').slice(0, 6))}
          keyboardType="number-pad"
          maxLength={6}
          style={{ fontSize: 24, letterSpacing: 8, textAlign: 'center' }}
        />
        <Button label="Vincular" onPress={() => run('join')} busy={busy === 'join'} variant="soft" />
      </Card>
      <ErrorText>{error}</ErrorText>
    </Screen>
  );
}
