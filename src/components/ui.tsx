import { Image } from 'expo-image';
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, type TextInputProps, View, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { avatarUrl, type AnswerStatus } from '@/lib/db';
import { C, card } from '@/lib/theme';

export function Screen({ children }: { children: ReactNode }) {
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top']}>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        {children}
      </ScrollView>
    </SafeAreaView>
  );
}

export const Card = ({ children, style }: { children: ReactNode; style?: ViewStyle }) => (
  <View style={[card, style]}>{children}</View>
);

export const Title = ({ children }: { children: ReactNode }) => (
  <Text style={{ fontSize: 22, fontWeight: '700', color: C.text }}>{children}</Text>
);

export const Muted = ({ children }: { children: ReactNode }) => (
  <Text style={{ fontSize: 14, color: C.muted, lineHeight: 20 }}>{children}</Text>
);

export function Button({ label, onPress, busy, variant = 'primary' }: {
  label: string; onPress: () => void; busy?: boolean; variant?: 'primary' | 'soft';
}) {
  const primary = variant === 'primary';
  return (
    <Pressable
      onPress={onPress}
      disabled={busy}
      accessibilityRole="button"
      style={({ pressed }) => ({
        backgroundColor: primary ? C.pink : C.pinkSoft,
        borderRadius: 16,
        paddingVertical: 14,
        alignItems: 'center',
        opacity: pressed || busy ? 0.7 : 1,
      })}>
      {busy ? (
        <ActivityIndicator color={primary ? '#fff' : C.pink} />
      ) : (
        <Text style={{ color: primary ? '#fff' : C.pink, fontWeight: '700', fontSize: 16 }}>{label}</Text>
      )}
    </Pressable>
  );
}

export const Input = (props: TextInputProps) => (
  <TextInput
    placeholderTextColor={C.muted}
    {...props}
    style={[{
      backgroundColor: C.bg, borderRadius: 14, borderWidth: 1, borderColor: C.border,
      paddingHorizontal: 14, paddingVertical: 12, fontSize: 16, color: C.text,
    }, props.style]}
  />
);

const STATUS: Record<AnswerStatus, { text: string; bg: string; fg: string }> = {
  pendiente_tuya: { text: 'Pendiente tu respuesta', bg: C.peachSoft, fg: C.orange },
  pendiente_suya: { text: 'Pendiente su respuesta', bg: C.blueSoft, fg: C.blue },
  desbloqueado: { text: 'Desbloqueado', bg: C.greenSoft, fg: C.green },
};

export function StatusChip({ status, suffix = '' }: { status: AnswerStatus; suffix?: string }) {
  const s = STATUS[status];
  return (
    <Text style={{
      alignSelf: 'flex-start', backgroundColor: s.bg, color: s.fg, fontWeight: '700', fontSize: 13,
      paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10, overflow: 'hidden',
    }}>
      {s.text}{suffix}
    </Text>
  );
}

/** ⚙️ arriba a la derecha: abre el perfil. */
export const ProfileButton = () => (
  <Pressable
    onPress={() => router.push('/perfil')}
    accessibilityRole="button"
    accessibilityLabel="Perfil y ajustes"
    hitSlop={10}
    style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: C.pinkSoft, alignItems: 'center', justifyContent: 'center' }}>
    <Text style={{ fontSize: 22 }}>⚙️</Text>
  </Pressable>
);

/** Foto de perfil, o la inicial si no hay foto. */
export function Avatar({ userId, version, name, size = 44 }: { userId?: string | null; version?: string | null; name?: string | null; size?: number }) {
  const box = { width: size, height: size, borderRadius: size / 2, backgroundColor: C.pinkSoft };
  return userId && version ? (
    <Image source={{ uri: avatarUrl(userId, version) }} style={box} contentFit="cover" transition={150} accessibilityLabel={`Foto de ${name ?? 'perfil'}`} />
  ) : (
    <View style={[box, { alignItems: 'center', justifyContent: 'center' }]}>
      <Text style={{ fontSize: size * 0.42, fontWeight: '700', color: C.pink }}>{(name ?? '?').charAt(0).toUpperCase()}</Text>
    </View>
  );
}

export const ErrorText =({ children }: { children: string | null }) =>
  children ? <Text style={{ color: '#C62D4F', fontSize: 14 }}>{children}</Text> : null;
