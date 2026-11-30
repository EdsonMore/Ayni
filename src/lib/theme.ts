// Paleta tomada de ./Referencia: blanco cálido, rosados y tarjetas pastel.
export const C = {
  bg: '#FFF7F9',
  card: '#FFFFFF',
  text: '#2B2430',
  muted: '#8C8391',
  pink: '#F0507E',
  pinkSoft: '#FFE3EC',
  peachSoft: '#FFEBDD',
  blueSoft: '#E1EDFF',
  blue: '#3D7BE0',
  greenSoft: '#DDF5E6',
  green: '#2E9C5E',
  orange: '#F08A24',
  redSoft: '#FFE4E1',
  red: '#C62D4F',
  border: '#F3E6EB',
};

export const card = {
  backgroundColor: C.card,
  borderRadius: 20,
  padding: 18,
  boxShadow: '0 4px 14px rgba(240, 80, 126, 0.10)',
} as const;
