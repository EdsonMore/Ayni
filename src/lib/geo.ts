// Distancia de la pareja. Las coordenadas viajan y se guardan con 2 decimales (~1.1 km), nunca exactas.

/** Redondea a 2 decimales ANTES de que la coordenada salga del celular. */
export const coarse = (deg: number) => Math.round(deg * 100) / 100;

/** Distancia Haversine en km entre dos puntos (grados). */
export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number) {
  const rad = Math.PI / 180;
  const a =
    Math.sin(((lat2 - lat1) * rad) / 2) ** 2 +
    Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(((lng2 - lng1) * rad) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(a)));
}

/** Texto de la tarjeta. Con cuadrícula de ~1 km, mostrar metros sería precisión falsa. */
export const distanceLabel = (km: number | null) =>
  km === null ? 'Ubicación desconocida' : km < 1 ? 'Menos de 1 km' : `${km.toLocaleString('es-PE')} km`;
