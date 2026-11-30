import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';

import { Card, Muted, Screen, Title } from '@/components/ui';
import { C } from '@/lib/theme';

const STEPS = [
  {
    emoji: '⏸️',
    title: 'Pausa de 20 minutos',
    body: 'Cuando el corazón está acelerado no se escucha, se defiende. Digan "necesito una pausa, vuelvo en 20 minutos" y cúmplanlo. Pausa no es huir: es volver con la cabeza fría.',
  },
  {
    emoji: '🫁',
    title: 'Baja la intensidad',
    body: 'Respira lento (4 segundos entra, 6 sale), camina, toma agua. Evita repasar la pelea en tu cabeza buscando quién ganó: ninguno gana si el otro pierde.',
  },
  {
    emoji: '🤝',
    title: 'Abre con algo suave',
    body: 'Un primer mensaje sencillo: "¿Podemos hablar? Te quiero y no me gusta estar así." Un abrazo, un café o tocar el corazón en AYNI también abren la puerta.',
  },
  {
    emoji: '🗣️',
    title: 'Habla en "yo", no en "tú"',
    body: 'Cambia "tú nunca me escuchas" por "yo me sentí solo/a cuando…". Habla de un solo tema, el de hoy, sin sacar la lista de cosas pasadas.',
  },
  {
    emoji: '👂',
    title: 'Escucha para entender',
    body: 'Cuando hable tu pareja, no prepares tu respuesta. Repite lo que entendiste: "O sea que te dolió que…". Sentirse entendido calma más que tener la razón.',
  },
  {
    emoji: '🌱',
    title: 'Repara y acuerden algo pequeño',
    body: 'Pide perdón por tu parte, aunque sea pequeña ("perdón por levantar la voz"). Cierren con un acuerdo concreto para la próxima vez y un gesto de cariño.',
  },
];

export default function Guia() {
  return (
    <Screen>
      <Pressable onPress={() => router.back()} accessibilityRole="button" hitSlop={12} style={{ alignSelf: 'flex-start' }}>
        <Text style={{ color: C.pink, fontWeight: '700', fontSize: 16 }}>‹ Volver</Text>
      </Pressable>
      <View style={{ gap: 4 }}>
        <Title>Guía anti-pelea</Title>
        <Muted>Discutir es normal; lo que importa es cómo vuelven a encontrarse. Estos pasos los pueden seguir juntos.</Muted>
      </View>

      {STEPS.map((s, i) => (
        <Card key={s.title} style={{ flexDirection: 'row', gap: 14 }}>
          <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: C.pinkSoft, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ fontSize: 22 }}>{s.emoji}</Text>
          </View>
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={{ fontSize: 16, fontWeight: '700', color: C.text }}>
              {i + 1}. {s.title}
            </Text>
            <Text style={{ fontSize: 15, color: C.text, lineHeight: 22 }}>{s.body}</Text>
          </View>
        </Card>
      ))}

      <Card style={{ gap: 6, backgroundColor: C.greenSoft }}>
        <Text style={{ fontSize: 16, fontWeight: '700', color: C.green }}>💚 Recuerda</Text>
        <Text style={{ fontSize: 15, color: C.text, lineHeight: 22 }}>
          Son un equipo contra el problema, no rivales. Si las peleas se repiten, son muy intensas o alguien siente miedo, pedir ayuda a un profesional es un acto de amor.
        </Text>
      </Card>
    </Screen>
  );
}
