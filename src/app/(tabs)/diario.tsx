import { DateTimePicker } from '@expo/ui/community/datetime-picker';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useState } from 'react';
import { ActivityIndicator, Alert, Modal, Pressable, Text, View } from 'react-native';

import { Button, Card, ErrorText, Input, Muted, Screen, Title } from '@/components/ui';
import { addMemory, deleteMemory, getMemories, mediaUrl, uploadMedia, type Memory } from '@/lib/db';
import { session } from '@/lib/session';
import { dayOf, localDay, todayLima } from '@/lib/streak';
import { C } from '@/lib/theme';
import { usePoll } from '@/lib/use-poll';

const MAX_BYTES = 50 * 1024 * 1024; // mismo límite que server.ts
const longDate = (day: string) =>
  localDay(day).toLocaleDateString('es-PE', { day: 'numeric', month: 'long', year: 'numeric' });

export default function Diario() {
  const user = session.user!;
  const [items, setItems] = useState<Memory[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [composing, setComposing] = useState(false);
  const [viewing, setViewing] = useState<Memory | null>(null); // foto en pantalla completa

  const load = async () => {
    try {
      setItems(await getMemories(user.id));
      setLoadError(null);
    } catch (e) {
      setLoadError((e as Error).message);
    }
  };
  usePoll(load, 10000); // así aparecen los recuerdos que suba tu pareja

  function confirmDelete(m: Memory) {
    Alert.alert('¿Eliminar este recuerdo?', `"${m.title}" se borrará para los dos. No se puede deshacer.`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Eliminar',
        style: 'destructive',
        onPress: () =>
          deleteMemory(user.id, m.id)
            .then((list) => { setItems(list); setLoadError(null); })
            .catch((e: Error) => setLoadError(e.message)),
      },
    ]);
  }

  return (
    <Screen>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Title>Nuestro diario</Title>
        <Pressable
          onPress={() => setComposing(!composing)}
          accessibilityRole="button"
          accessibilityLabel={composing ? 'Cancelar nuevo recuerdo' : 'Nuevo recuerdo'}
          hitSlop={10}
          style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: C.pinkSoft, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ fontSize: 26, color: C.pink, fontWeight: '600', marginTop: -2 }}>{composing ? '×' : '+'}</Text>
        </Pressable>
      </View>

      {composing && <NewMemory userId={user.id} onSaved={() => { setComposing(false); load(); }} />}

      <ErrorText>{loadError}</ErrorText>
      {items === null ? (
        !loadError && <ActivityIndicator color={C.pink} style={{ marginTop: 40 }} />
      ) : items.length === 0 ? (
        !composing && (
          <Card style={{ alignItems: 'center', gap: 6, paddingVertical: 28 }}>
            <Text style={{ fontSize: 36 }}>📷</Text>
            <Muted>Aún no hay recuerdos. Toca + para guardar el primero.</Muted>
          </Card>
        )
      ) : (
        items.map((m, i) => (
          <MemoryRow
            key={m.id}
            m={m}
            showDate={m.day !== items[i - 1]?.day}
            mine={m.author_id === user.id}
            onView={() => setViewing(m)}
            onDelete={() => confirmDelete(m)}
          />
        ))
      )}

      <Modal visible={!!viewing} transparent animationType="fade" onRequestClose={() => setViewing(null)}>
        <Pressable style={{ flex: 1, backgroundColor: '#000' }} onPress={() => setViewing(null)} accessibilityLabel="Cerrar foto">
          {viewing && (
            <Image source={{ uri: mediaUrl(viewing.id) }} style={{ flex: 1 }} contentFit="contain" accessibilityLabel={`Foto: ${viewing.title}`} />
          )}
          <Text style={{ position: 'absolute', top: 48, right: 20, fontSize: 34, color: '#fff' }}>×</Text>
        </Pressable>
      </Modal>
    </Screen>
  );
}

function MemoryRow({ m, showDate, mine, onView, onDelete }: {
  m: Memory; showDate: boolean; mine: boolean; onView: () => void; onDelete: () => void;
}) {
  const [open, setOpen] = useState(false);
  const d = localDay(m.day);
  const media = m.media_type?.startsWith('video/') ? (
    <MemoryVideo id={m.id} />
  ) : m.media_type ? (
    <Pressable onPress={onView} accessibilityRole="imagebutton" accessibilityLabel={`Ver foto completa: ${m.title}`}>
      <Image
        source={{ uri: mediaUrl(m.id) }}
        style={{ height: 200, borderTopLeftRadius: 20, borderTopRightRadius: 20, backgroundColor: C.pinkSoft }}
        contentFit="cover"
        transition={200}
      />
    </Pressable>
  ) : null;

  return (
    <View style={{ flexDirection: 'row', gap: 10 }}>
      <View style={{ width: 46, alignItems: 'center', paddingTop: 4 }}>
        {showDate && (
          <>
            <Text style={{ fontSize: 12, color: C.muted, backgroundColor: C.border, paddingHorizontal: 6, borderRadius: 6, overflow: 'hidden' }}>
              {d.toLocaleDateString('es-PE', { month: 'short' }).replace('.', '')}
            </Text>
            <Text style={{ fontSize: 22, fontWeight: '700', color: C.text }}>{d.getDate()}</Text>
            <Text style={{ fontSize: 11, color: C.muted }}>{d.getFullYear()}</Text>
          </>
        )}
      </View>
      <Pressable onPress={() => setOpen(!open)} style={{ flex: 1 }} accessibilityHint="Toca para leer completo">
        <Card style={{ padding: 0 }}>
          {media}
          <View style={{ padding: 14, gap: 4 }}>
            <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
              <Text style={{ flex: 1, fontSize: 16, fontWeight: '700', color: C.text }}>{m.title}</Text>
              {mine && (
                <Pressable onPress={onDelete} hitSlop={12} accessibilityRole="button" accessibilityLabel={`Eliminar recuerdo ${m.title}`}>
                  <Text style={{ fontSize: 17 }}>🗑️</Text>
                </Pressable>
              )}
            </View>
            {m.description && (
              <Text style={{ fontSize: 14, color: C.text, lineHeight: 20 }} numberOfLines={open ? undefined : 3}>
                {m.description}
              </Text>
            )}
          </View>
        </Card>
      </Pressable>
    </View>
  );
}

// ponytail: un reproductor por video visible; usar FlatList + reproducir solo el visible si la bóveda tiene muchos videos.
function MemoryVideo({ id }: { id: string }) {
  const player = useVideoPlayer(mediaUrl(id));
  return (
    <View style={{ height: 220, borderTopLeftRadius: 20, borderTopRightRadius: 20, overflow: 'hidden', backgroundColor: '#000' }}>
      <VideoView player={player} nativeControls contentFit="cover" style={{ flex: 1 }} />
    </View>
  );
}

const mimeOf = (a: ImagePicker.ImagePickerAsset) =>
  a.mimeType ?? (a.type === 'video' ? 'video/mp4' : 'image/jpeg');

function NewMemory({ userId, onSaved }: { userId: string; onSaved: () => void }) {
  const [asset, setAsset] = useState<ImagePicker.ImagePickerAsset | null>(null);
  const [day, setDay] = useState(todayLima());
  const [picking, setPicking] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedId, setSavedId] = useState<string | null>(null); // si falló solo la subida, reintentar no duplica el recuerdo

  async function pick() {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images', 'videos'], quality: 0.7, videoMaxDuration: 30 });
    if (r.canceled) return;
    const a = r.assets[0];
    if (a.fileSize && a.fileSize > MAX_BYTES) return setError('El archivo pesa más de 50 MB. Elige uno más corto o liviano.');
    setError(null);
    setAsset(a);
  }

  async function save() {
    setBusy(true);
    setError(null);
    try {
      const id = savedId ?? (await addMemory(userId, { day, title, description })).id;
      setSavedId(id);
      if (asset) await uploadMedia(userId, id, asset.uri, mimeOf(asset));
      onSaved();
    } catch (e) {
      const msg = (e as Error).message;
      setError(asset ? `${msg}. Toca "Guardar recuerdo" para reintentar.` : msg);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card style={{ gap: 12 }}>
      {asset?.type === 'video' ? (
        <View style={{ height: 120, borderRadius: 14, backgroundColor: C.pinkSoft, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ fontSize: 30 }}>🎬</Text>
          <Muted>Video{asset.duration ? ` · ${Math.round(asset.duration / 1000)} s` : ''}</Muted>
        </View>
      ) : asset ? (
        <Image source={{ uri: asset.uri }} style={{ height: 180, borderRadius: 14 }} contentFit="cover" />
      ) : null}
      <Button label={asset ? 'Cambiar foto o video' : 'Elegir foto o video'} variant="soft" onPress={pick} busy={busy} />

      <Pressable onPress={() => setPicking(true)} accessibilityRole="button" accessibilityLabel={`Fecha del recuerdo: ${longDate(day)}. Toca para cambiarla`}>
        <Text style={{ fontSize: 15, color: C.text, paddingVertical: 4 }}>📅 {longDate(day)}  <Text style={{ color: C.pink }}>cambiar</Text></Text>
      </Pressable>
      {picking && (
        <DateTimePicker
          value={localDay(day)}
          maximumDate={new Date()}
          accentColor={C.pink}
          positiveButton={{ label: 'Listo' }}
          negativeButton={{ label: 'Cancelar' }}
          onValueChange={(_, d) => { setPicking(false); setDay(dayOf(d)); }}
          onDismiss={() => setPicking(false)}
        />
      )}

      <Input placeholder="Título (ej. Parque de Monte Sullón)" value={title} onChangeText={setTitle} maxLength={120} />
      <Input
        placeholder="¿Qué pasó ese día?"
        value={description}
        onChangeText={setDescription}
        multiline
        maxLength={2000}
        style={{ minHeight: 90, textAlignVertical: 'top' }}
      />
      <ErrorText>{error}</ErrorText>
      <Button label="Guardar recuerdo" onPress={save} busy={busy} />
      {busy && asset && <Muted>Subiendo {asset.type === 'video' ? 'el video' : 'la foto'}… por el túnel puede tardar unos segundos.</Muted>}
    </Card>
  );
}
