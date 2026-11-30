import type { User } from '@/lib/db';

// ponytail: sesión solo en memoria (hay que entrar con el email al abrir la app).
// Con Supabase Auth la sesión persistirá sola.
export const session: { user: User | null; partnerName: string | null } = { user: null, partnerName: null };

/** Actualiza el usuario de la sesión (p. ej. tras cambiar foto o estado) y lo devuelve. */
export const setSessionUser = (u: User) => (session.user = u);
