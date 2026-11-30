import { router } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';

import { Button, Card, ErrorText, Input, Muted, Screen } from '@/components/ui';
import { getCouple, login } from '@/lib/db';
import { session } from '@/lib/session';
import { C } from '@/lib/theme';

export default function Login() {
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      const user = await login(email, name);
      session.user = user;
      const couple = await getCouple(user.id);
      session.partnerName = couple?.partner_name ?? null;
      router.replace(couple?.user_b ? '/' : '/vincular');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <View style={{ alignItems: 'center', marginTop: 48, marginBottom: 8, gap: 6 }}>
        <Text style={{ fontSize: 56 }}>💞</Text>
        <Text style={{ fontSize: 34, fontWeight: '800', color: C.pink, letterSpacing: 2 }}>AYNI</Text>
        <Muted>Un ratito al día, para los dos.</Muted>
      </View>
      <Card style={{ gap: 12 }}>
        <Input placeholder="Tu nombre" value={name} onChangeText={setName} autoComplete="name" />
        <Input
          placeholder="Tu email"
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
          onSubmitEditing={submit}
        />
        <ErrorText>{error}</ErrorText>
        <Button label="Entrar" onPress={submit} busy={busy} />
      </Card>
    </Screen>
  );
}
