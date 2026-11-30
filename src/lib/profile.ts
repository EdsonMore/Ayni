// Compartido entre la app y pg.ts (el servidor valida contra estas mismas listas).

export const STATUSES = ['🎮 Jugando', '💼 Trabajando', '😴 Durmiendo', '🍔 Comiendo', '❤️ Pensando en ti'];

export const DEPOSITS = [0.5, 1, 5];
export const RESCUE_PRICE = 0.9; // S/ simbólicos, sin pago real
export const MAX_DEPOSIT = 1000;
export const MAX_GOAL = 999_999.99; // numeric(8,2)

/** Monto en soles redondeado a céntimos, o null si no es válido (≤ 0, > max, NaN, no número). */
export function cents(amount: unknown, max: number, allowZero = false): number | null {
  if (typeof amount !== 'number' || !Number.isFinite(amount)) return null;
  const v = Math.round(amount * 100) / 100;
  return (allowZero ? v >= 0 : v > 0) && v <= max ? v : null;
}

/** "S/ 15.40" */
export const soles = (n: number) => `S/ ${n.toFixed(2)}`;
