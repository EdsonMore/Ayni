import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef } from 'react';

/** Ejecuta `fn` al enfocar la pantalla y cada `ms` mientras esté visible.
 * ponytail: polling; se reemplaza por Supabase Realtime al migrar. */
export function usePoll(fn: () => unknown, ms: number) {
  const ref = useRef(fn);
  useEffect(() => {
    ref.current = fn;
  });
  useFocusEffect(
    useCallback(() => {
      const tick = () => Promise.resolve(ref.current()).catch(() => {});
      tick();
      const id = setInterval(tick, ms);
      return () => clearInterval(id);
    }, [ms]),
  );
}
