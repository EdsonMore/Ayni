import type { User } from '@/lib/db';

// ponytail: sesión solo en memoria (hay que entrar con el email al abrir la app).
// Con Supabase Auth la sesión persistirá sola.
export const session: { user: User | null; partnerName: string | null } = { user: null, partnerName: null };
