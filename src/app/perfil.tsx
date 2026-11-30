import * as ImagePicker from 'expo-image-picker';
import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Avatar, Button, Card, ErrorText, Muted, Screen, Title } from '@/components/ui';
import { getCouple, getUser, setStatus, uploadAvatar, type Couple } from '@/lib/db';
import { STATUSES } from '@/lib/profile';
import { session, setSessionUser } from '@/lib/session';
import { C } from '@/lib/theme';
import { usePoll } from '@/lib/use-poll';

export default function Perfil() {
  const [user, setUser] = useState(session.user);
  const [couple, setCouple] = useState<Couple | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  usePoll(async () => {
    if (!session.user) return;
    setCouple(await getCouple(session.user.id));
  }, 10000);

  if (!user) return <Redirect href="/login" />;

  async function pickPhoto() {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.5 });
    if (r.canceled) return;
    const a = r.assets[0];
    setUploading(true);
    setError(null);
    try {
      await uploadAvatar(user!.id, a.uri, a.mimeType ?? 'image/jpeg');
      const u = await getUser(user!.id);
      if (u) setUser(setSessionUser(u)); // la sesión también, para que el inicio muestre la foto nueva
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setUploading(false);
    }
  }

  async function pickStatus(s: string) {
    setError(null);
    try {
      const u = await setStatus(user!.id, user!.current_status === s ? null : s); // tocar el activo lo quita
      setUser(setSessionUser(u));
    } catch (e) {
      setError((e as Error).message);
    }
  }

  const partner = couple?.partner_name ?? session.partnerName ?? 'Tu pareja';

  return (
    <Screen>
      <Pressable onPress={() => router.back()} accessibilityRole="button" hitSlop={12} style={{ alignSelf: 'flex-start' }}>
        <Text style={{ color: C.pink, fontWeight: '700', fontSize: 16 }}>‹ Volver</Text>
      </Pressable>
      <Title>Perfil</Title>

      <Card style={{ alignItems: 'center', gap: 10 }}>
        <Pressable onPress={pickPhoto} disabled={uploading} accessibilityRole="button" accessibilityLabel="Cambiar foto de perfil">
          <Avatar userId={user.id} version={user.avatar_at} name={user.name ?? user.email} size={110} />
        </Pressable>
        <Text style={{ fontSize: 20, fontWeight: '700', color: C.text }}>{user.name ?? user.email}</Text>
        <Muted>{user.email}</Muted>
        <Button label={user.avatar_at ? 'Cambiar foto' : 'Subir foto'} variant="soft" onPress={pickPhoto} busy={uploading} />
      </Card>

      <Card style={{ gap: 12 }}>
        <Text style={{ fontSize: 17, fontWeight: '700', color: C.text }}>¿Qué estás haciendo?</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {STATUSES.map((s) => {
            const selected = user.current_status === s;
            return (
              <Pressable
                key={s}
                onPress={() => pickStatus(s)}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                style={{
                  paddingHorizontal: 14, paddingVertical: 10, borderRadius: 20,
                  backgroundColor: selected ? C.pinkSoft : C.bg, borderWidth: 2, borderColor: selected ? C.pink : C.border,
                }}>
                <Text style={{ fontSize: 15, color: selected ? C.pink : C.text, fontWeight: selected ? '700' : '500' }}>{s}</Text>
              </Pressable>
            );
          })}
        </View>
        <Muted>{partner} lo ve en su inicio. Toca el estado activo para quitarlo.</Muted>
      </Card>
      <ErrorText>{error}</ErrorText>

      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: C.blueSoft }}>
        <Avatar userId={couple?.partner_id} version={couple?.partner_avatar_at} name={partner} size={56} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ fontSize: 17, fontWeight: '700', color: C.text }}>{partner}</Text>
          <Muted>{couple ? (couple.partner_status ?? 'Sin estado') : 'Cargando…'}</Muted>
        </View>
      </Card>

      <Card style={{ gap: 6, backgroundColor: C.pinkSoft }}>
        <Text style={{ fontSize: 12, fontWeight: '700', color: C.pink, letterSpacing: 1 }}>CÓDIGO DE PAREJA</Text>
        {couple?.invite_code ? (
          <>
            <Text
              selectable
              accessibilityLabel={`Código ${couple.invite_code.split('').join(' ')}`}
              style={{ fontSize: 36, fontWeight: '800', letterSpacing: 8, color: C.pink }}>
              {couple.invite_code}
            </Text>
            <Muted>El código con el que se vincularon. Ya no sirve para unir a otra persona.</Muted>
          </>
        ) : (
          <Muted>{couple ? 'Se vincularon antes de que el código se guardara.' : 'Cargando…'}</Muted>
        )}
      </Card>
    </Screen>
  );
}
