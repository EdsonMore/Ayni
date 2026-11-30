import { DateTimePicker } from '@expo/ui/community/datetime-picker';
import * as Location from 'expo-location';
import { router } from 'expo-router';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { ActivityIndicator, Animated, AppState, Pressable, Text, Vibration, View } from 'react-native';

import { FundModal } from '@/components/fund-modal';
import { Avatar, Button, Card, ErrorText, Muted, ProfileButton, Screen, StatusChip, Title } from '@/components/ui';
import { checkIn, getAnswers, getCouple, getMissions, getStreak, rescueStreak, sendHeart, setStartDate, updateLocation, type AnswerStatus, type Couple, type Mission } from '@/lib/db';
import { MISSIONS } from '@/lib/games';
import { coarse, distanceLabel } from '@/lib/geo';
import { syncStreakReminders } from '@/lib/notify';
import { RESCUE_PRICE, soles } from '@/lib/profile';
import { QUESTIONS } from '@/lib/questions';
import { session } from '@/lib/session';
import { dayOf, daysBetween, localDay, todayLima, type StreakState } from '@/lib/streak';
import { C } from '@/lib/theme';
import { usePoll } from '@/lib/use-poll';

const GUARDAR = { label: 'Guardar' };
const CANCELAR = { label: 'Cancelar' };

export default function Inicio() {
  const user = session.user!;
  const partner = session.partnerName ?? 'tu pareja';
  const [streak, setStreak] = useState<StreakState | null>(null);
  const [question, setQuestion] = useState<{ id: number; status: AnswerStatus } | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [startDate, setStart] = useState<string | null | undefined>(undefined); // undefined = cargando
  // Fechas congeladas al abrir: si se crean en cada render (el poll re-renderiza cada 5 s), el picker vuelve al mes actual.
  const [picking, setPicking] = useState<{ value: Date; max: Date } | null>(null);
  const [dateError, setDateError] = useState<string | null>(null);
  const [couple, setCouple] = useState<Couple | null>(null);
  const [missions, setMissions] = useState<Mission[] | null>(null);
  const [fundOpen, setFundOpen] = useState(false);
  const [mission, setMission] = useState(false);
  const [paying, setPaying] = useState(false);
  const [rescueError, setRescueError] = useState<string | null>(null);
  const [km, setKm] = useState<number | null | undefined>(undefined); // undefined = cargando
  const [locating, setLocating] = useState(false);
  const [locError, setLocError] = useState<string | null>(null);
  const [scale] = useState(() => new Animated.Value(1));
  const lastHeart = useRef<string | null | undefined>(undefined); // undefined = aún no leído

  const beat = (times: number) =>
    Animated.sequence(
      Array.from({ length: times }, () => [
        Animated.timing(scale, { toValue: 1.18, duration: 120, useNativeDriver: true }),
        Animated.timing(scale, { toValue: 1, duration: 160, useNativeDriver: true }),
      ]).flat(),
    ).start();

  /** Ubicación aproximada → 2 decimales en el celular → servidor. `ask`: solo el botón vuelve a pedir permiso. */
  async function shareLocation(ask: boolean) {
    setLocating(true);
    let p: Location.LocationObject | null = null;
    try {
      // 1) GPS. Separado del servidor para que el mensaje diga qué falló.
      try {
        const perm = await Location.getForegroundPermissionsAsync();
        const granted = perm.granted || ((ask || perm.status === 'undetermined') && (await Location.requestForegroundPermissionsAsync()).granted);
        if (!granted) {
          if (ask) setLocError('Sin permiso de ubicación. Actívalo en los ajustes del teléfono (o del navegador).');
          return;
        }
        // Una posición reciente (≤10 min) sirve: es instantánea. Si no hay, se pide una nueva con tope de 15 s.
        p = await Location.getLastKnownPositionAsync({ maxAge: 10 * 60e3 }).catch(() => null);
        p ??= await Promise.race([
          Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Low }),
          new Promise<never>((_, reject) => setTimeout(() => reject(new Error('tiempo agotado')), 15000)),
        ]);
      } catch (e) {
        if (ask) setLocError(`No se pudo obtener tu ubicación (${(e as Error).message}). Revisa que el GPS esté activado e inténtalo de nuevo.`);
        return;
      }
      // 2) Servidor: aquí caen los errores de red o del túnel, con su mensaje real.
      try {
        setKm(await updateLocation(user.id, coarse(p.coords.latitude), coarse(p.coords.longitude)));
        setLocError(null);
      } catch (e) {
        if (ask) setLocError((e as Error).message);
      }
    } finally {
      setLocating(false);
    }
  }

  // Check-in al abrir la pantalla y cada vez que la app vuelve al frente (cuenta para la racha).
  const onOpen = useEffectEvent(() => {
    checkIn(user.id).then(setStreak).catch(() => {});
    shareLocation(false);
  });
  useEffect(() => {
    const run = () => onOpen();
    run();
    const sub = AppState.addEventListener('change', (s) => s === 'active' && run());
    return () => sub.remove();
  }, [user.id]);

  usePoll(async () => {
    const [s, a, c, m] = await Promise.all([getStreak(user.id), getAnswers(user.id), getCouple(user.id), getMissions(user.id)]);
    setStreak(s);
    setMissions(m);
    setQuestion({ id: a.questionId, status: a.status });
    if (c?.partner_name) session.partnerName = c.partner_name;
    setStart(c?.start_date ?? null);
    setCouple(c);
    setKm(c?.distance_km ?? null); // la pareja también la actualiza al abrir su app
    // Latido recibido: solo si es nuevo y lo mandó la otra persona.
    const at = c?.last_heart_at ?? null;
    if (lastHeart.current !== undefined && at && at !== lastHeart.current && c?.last_heart_from !== user.id) {
      Vibration.vibrate([0, 80, 120, 80]);
      beat(2);
      flash(s.status === 'paused' ? `${partner} tocó el corazón. ¡Tócalo tú ahora para rescatar la racha!` : `${partner} te mandó un latido`);
    }
    lastHeart.current = at;
  }, 5000);

  // Avisos de las 9 pm y 11 pm: se reprograman/cancelan según la racha (notify.ts evita repetir).
  useEffect(() => {
    if (streak) syncStreakReminders(streak).catch(() => {});
  }, [streak]);

  function flash(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(null), 5000);
  }

  async function payRescue() {
    setPaying(true);
    setRescueError(null);
    try {
      setStreak(await rescueStreak(user.id, true));
      setCouple(await getCouple(user.id));
      flash(`¡Racha rescatada! Se usaron ${soles(RESCUE_PRICE)} de su fondo 🐷`);
    } catch (e) {
      setRescueError((e as Error).message);
    } finally {
      setPaying(false);
    }
  }

  async function pickStart(d: Date) {
    setPicking(null);
    try {
      setStart((await setStartDate(user.id, dayOf(d))).start_date);
      setDateError(null);
    } catch (e) {
      setDateError((e as Error).message);
    }
  }

  async function refreshMissions() {
    const [m, c] = await Promise.all([getMissions(user.id), getCouple(user.id)]);
    setMissions(m);
    setCouple(c);
  }

  function tapHeart() {
    Vibration.vibrate(60);
    beat(1);
    sendHeart(user.id)
      .then(async ({ rescued }) => {
        refreshMissions(); // el latido completa la misión del día
        if (rescued) {
          setMission(false);
          setStreak(await getStreak(user.id));
          flash('¡Misión cumplida! Racha rescatada gratis 🔥');
        } else if (streak?.status === 'paused') {
          flash(`Ahora ${partner} tiene 1 minuto para tocar el corazón.`);
        }
      })
      .catch(() => {});
  }

  return (
    <Screen>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Pressable onPress={() => router.push('/perfil')} accessibilityRole="button" accessibilityLabel="Abrir perfil">
          <Avatar userId={user.id} version={user.avatar_at} name={user.name ?? user.email} size={48} />
        </Pressable>
        <View style={{ flex: 1, gap: 2 }}>
          <Muted>Hola, {user.name ?? user.email}</Muted>
          <Title>Tú y {partner}</Title>
        </View>
        <ProfileButton />
      </View>
      {couple?.partner_status && (
        <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 }}>
          <Avatar userId={couple.partner_id} version={couple.partner_avatar_at} name={partner} size={36} />
          <Text style={{ flex: 1, fontSize: 15, color: C.text }}>
            <Text style={{ fontWeight: '700' }}>{partner}</Text> está {couple.partner_status}
          </Text>
        </Card>
      )}

      <Pressable
        onPress={() => setPicking({ value: startDate ? localDay(startDate) : new Date(), max: new Date() })}
        accessibilityRole="button"
        accessibilityLabel={startDate ? `${daysBetween(startDate, todayLima())} días juntos. Toca para cambiar la fecha` : 'Elegir la fecha en que empezaron'}>
        <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: C.pinkSoft }}>
          <Text style={{ fontSize: 40 }}>💞</Text>
          {startDate ? (
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 40, fontWeight: '800', color: C.pink }}>{daysBetween(startDate, todayLima())}</Text>
              <Text style={{ fontSize: 15, fontWeight: '600', color: C.pink }}>Días juntos</Text>
              <Muted>desde el {localDay(startDate).toLocaleDateString('es-PE', { day: 'numeric', month: 'long', year: 'numeric' })}</Muted>
            </View>
          ) : (
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={{ fontSize: 17, fontWeight: '700', color: C.pink }}>¿Desde cuándo están juntos?</Text>
              <Muted>{startDate === undefined ? 'Cargando…' : 'Toca para elegir la fecha y empezar a contar.'}</Muted>
            </View>
          )}
        </Card>
      </Pressable>
      {picking && (
        <DateTimePicker
          value={picking.value}
          maximumDate={picking.max}
          accentColor={C.pink}
          positiveButton={GUARDAR}
          negativeButton={CANCELAR}
          onValueChange={(_, d) => pickStart(d)}
          onDismiss={() => setPicking(null)}
        />
      )}
      <ErrorText>{dateError}</ErrorText>

      <Card style={{ alignItems: 'center', gap: 4, backgroundColor: C.peachSoft }}>
        <Text style={{ fontSize: 15, fontWeight: '600', color: C.orange }}>Racha</Text>
        <Text style={{ fontSize: 64, fontWeight: '800', color: C.text }} accessibilityLabel={`Racha de ${streak?.days ?? 0} días`}>
          {streak?.days ?? '–'} 🔥
        </Text>
        {streak && (
          <Muted>
            ×{streak.multiplier} · {streak.points} pts · {streak.todayDone ? 'hoy ✓' : `esperando a ${partner} hoy`}
          </Muted>
        )}
      </Card>

      {missions && (
        <Card style={{ gap: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text style={{ fontSize: 12, fontWeight: '700', color: C.pink, letterSpacing: 1 }}>MISIONES DE HOY</Text>
            <Text style={{ fontSize: 14, fontWeight: '700', color: C.pink }}>💗 {couple?.love_points ?? 0} pts de amor</Text>
          </View>
          {missions.map((m) => (
            <View
              key={m.type}
              accessible
              accessibilityLabel={`${MISSIONS[m.type].label}, ${m.points} puntos, ${m.completed ? 'completada' : 'pendiente'}`}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 10, opacity: m.completed ? 0.6 : 1 }}>
              <Text style={{ fontSize: 22 }}>{m.completed ? '✅' : MISSIONS[m.type].emoji}</Text>
              <Text style={{ flex: 1, fontSize: 15, color: C.text, textDecorationLine: m.completed ? 'line-through' : 'none' }}>
                {MISSIONS[m.type].label}
              </Text>
              <Text style={{ fontSize: 14, fontWeight: '700', color: m.completed ? C.green : C.muted }}>+{m.points}</Text>
            </View>
          ))}
        </Card>
      )}

      {streak?.status === 'paused' && (
        <Card style={{ gap: 10, backgroundColor: C.redSoft }}>
          <Text style={{ fontSize: 19, fontWeight: '800', color: C.red }}>⏸️ ¡Racha en pausa!</Text>
          <Muted>Ayer no se conectaron los dos. Rescaten sus {streak.days} días antes de que termine hoy.</Muted>
          {mission ? (
            <Text style={{ color: C.red, fontWeight: '600', lineHeight: 20 }}>
              💓 Misión: toquen los dos el corazón de abajo con menos de 1 minuto de diferencia.
            </Text>
          ) : (
            <Button label="Hacer misión gratis" variant="soft" onPress={() => setMission(true)} />
          )}
          {(couple?.paid_rescues_left ?? 0) > 0 ? (
            <>
              <Button label={`Rescatar por ${soles(RESCUE_PRICE)}`} busy={paying} onPress={payRescue} />
              <Muted>
                Sale de su fondo ({soles(couple?.savings ?? 0)}). Les quedan {couple?.paid_rescues_left} de 3 rescates pagados este mes (simbólico).
              </Muted>
            </>
          ) : (
            <Muted>Ya usaron sus 3 rescates pagados del mes: este se rescata con la misión.</Muted>
          )}
          <ErrorText>{rescueError}</ErrorText>
        </Card>
      )}

      <View style={{ flexDirection: 'row', gap: 12 }}>
        <Pressable
          style={{ flex: 1 }}
          onPress={() => shareLocation(true)}
          disabled={locating}
          accessibilityRole="button"
          accessibilityLabel={`Distancia: ${km === undefined ? 'cargando' : distanceLabel(km)}. Toca para actualizar tu ubicación`}>
          <Card style={{ flex: 1, gap: 4, backgroundColor: C.blueSoft }}>
            <Text style={{ fontSize: 28 }}>📍</Text>
            <Text style={{ fontSize: km != null && km >= 1 ? 26 : 17, fontWeight: '800', color: C.blue }}>
              {km === undefined ? '…' : distanceLabel(km)}
            </Text>
            <Muted>{km == null ? 'Toca para compartir tu ubicación' : `entre tú y ${partner}`}</Muted>
            {locating ? <ActivityIndicator color={C.blue} style={{ alignSelf: 'flex-start' }} /> : (
              <Text style={{ fontSize: 13, fontWeight: '700', color: C.blue }}>Actualizar ubicación ›</Text>
            )}
          </Card>
        </Pressable>
        <Pressable
          style={{ flex: 1 }}
          onPress={() => couple && setFundOpen(true)}
          accessibilityRole="button"
          accessibilityLabel={`Nuestro fondo: ${soles(couple?.savings ?? 0)}. Toca para añadir dinero o ver la meta`}>
          <Card style={{ flex: 1, gap: 4, backgroundColor: C.greenSoft }}>
            <Text style={{ fontSize: 28 }}>🐷</Text>
            <Text style={{ fontSize: 15, fontWeight: '600', color: C.green }}>Nuestro fondo</Text>
            <Text style={{ fontSize: 26, fontWeight: '800', color: C.green }}>
              {couple ? soles(couple.savings) : 'S/ …'}
            </Text>
            <Muted>{couple?.savings_goal ? `Meta: ${soles(couple.savings_goal)}` : 'Alcancía AYNI'}</Muted>
            <Text style={{ fontSize: 13, fontWeight: '700', color: C.green }}>Añadir dinero ›</Text>
          </Card>
        </Pressable>
      </View>
      <ErrorText>{locError}</ErrorText>
      {fundOpen && couple && <FundModal userId={user.id} couple={couple} onClose={() => setFundOpen(false)} onChange={setCouple} />}

      <Card style={{ alignItems: 'center', gap: 12, paddingVertical: 28 }}>
        <Pressable onPress={tapHeart} accessibilityRole="button" accessibilityLabel={`Mandar un latido a ${partner}`} hitSlop={20}>
          <Animated.View
            style={{
              width: 150, height: 150, borderRadius: 75, backgroundColor: C.pinkSoft,
              alignItems: 'center', justifyContent: 'center', transform: [{ scale }],
            }}>
            <Text style={{ fontSize: 76 }}>❤️</Text>
          </Animated.View>
        </Pressable>
        <Muted>{toast ?? `Toca para mandarle un latido a ${partner}`}</Muted>
      </Card>

      <Pressable onPress={() => router.navigate('/pregunta')} accessibilityRole="button">
        <Card style={{ gap: 10, backgroundColor: C.blueSoft }}>
          <Text style={{ fontSize: 12, fontWeight: '700', color: C.blue, letterSpacing: 1 }}>PREGUNTA DEL DÍA</Text>
          <Text style={{ fontSize: 17, fontWeight: '600', color: C.text }}>
            {question ? QUESTIONS[question.id] : 'Cargando…'}
          </Text>
          {question && <StatusChip status={question.status} suffix=" ›" />}
        </Card>
      </Pressable>
    </Screen>
  );
}
