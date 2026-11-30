// Racha AYNI. Días como 'YYYY-MM-DD' (hora de Lima). Un día "ok" = ambos hicieron check-in.

/** Multiplicador del día n de la racha (1-based): días 1–9 ×1, 10–19 ×2 … tope ×10. */
export const multiplier = (n: number) => Math.min(1 + Math.floor(n / 10), 10);

/** Puntos acumulados de una racha de `days` días. */
export function points(days: number) {
  let total = 0;
  for (let n = 1; n <= days; n++) total += multiplier(n);
  return total;
}

export const addDays = (day: string, delta: number) => {
  const d = new Date(day + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
};

/** Días transcurridos de `from` a `to` ('YYYY-MM-DD'). Mismo día = 0. */
export const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(to + 'T00:00:00Z') - Date.parse(from + 'T00:00:00Z')) / 86400e3);

/** 'YYYY-MM-DD' → Date a medianoche local (para selectores y para formatear sin corrimiento de zona). */
export const localDay = (day: string) => {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d);
};

/** Date local → 'YYYY-MM-DD'. */
export const dayOf = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Los últimos `n` días terminando en `today`, del más antiguo al más reciente. */
export const lastDays = (today: string, n: number) => Array.from({ length: n }, (_, i) => addDays(today, i - n + 1));

/** % de días (desde que se vincularon, inclusive) en que respondieron los dos. */
export const answeredPct = (answeredDays: number, since: string, today: string) =>
  Math.min(100, Math.round((100 * answeredDays) / Math.max(1, daysBetween(since, today) + 1)));

// ponytail: Lima es UTC-5 fijo (sin horario de verano); usar Intl/timeZone si algún día cambia.
export const todayLima = (now = Date.now()) => new Date(now - 5 * 3600e3).toISOString().slice(0, 10);

/** Entrega de "No lo dije": hoy a las 9:00 pm de Lima, o mañana si ya pasó esa hora. ISO en UTC. */
export function nextNinePmLima(now = Date.now()) {
  const today = todayLima(now);
  const at = (day: string) => Date.parse(`${day}T21:00:00-05:00`);
  return new Date(now < at(today) ? at(today) : at(addDays(today, 1))).toISOString();
}

export type StreakState = {
  days: number; // número grande en pantalla
  points: number;
  multiplier: number;
  status: 'active' | 'paused' | 'none';
  todayDone: boolean;
  missedDay?: string; // día a rescatar (Fase 3)
};

/**
 * - active: la cadena llega a hoy o ayer (hoy aún puede completarse).
 * - paused: falló exactamente ayer → se conserva la cadena anterior (+ hoy si ya cumplieron) y se ofrece rescate.
 * - none: dos o más días seguidos sin cumplir → arranca de cero.
 * ponytail: solo se puede rescatar un día suelto; ampliar ventana de rescate en Fase 3 si hace falta.
 */
export function computeStreak(okDays: Iterable<string>, today: string): StreakState {
  const ok = new Set(okDays);
  const run = (from: string) => {
    let n = 0;
    while (ok.has(addDays(from, -n))) n++;
    return n;
  };
  const todayDone = ok.has(today);
  const yesterday = addDays(today, -1);
  const make = (days: number, status: StreakState['status'], missedDay?: string): StreakState => ({
    days,
    points: points(days),
    multiplier: multiplier(Math.max(days, 1)),
    status,
    todayDone,
    missedDay,
  });

  if (ok.has(yesterday)) return make(run(yesterday) + (todayDone ? 1 : 0), 'active');

  const before = run(addDays(today, -2));
  if (before > 0) return make(before + (todayDone ? 1 : 0), 'paused', yesterday);

  return make(todayDone ? 1 : 0, todayDone ? 'active' : 'none');
}
