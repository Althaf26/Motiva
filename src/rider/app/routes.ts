export const prefix = '/rider-preview';
export const sections = [
  { slug: 'beranda', label: 'Beranda', glyph: 'M3 10 12 3l9 7v10h-6v-6H9v6H3Z' },
  { slug: 'perawatan', label: 'Perawatan', legacy: '/#parts', glyph: 'M20.5 6.2 17 9.7l-2.7-.6-.6-2.7L17.2 3A6.2 6.2 0 0 0 9 10.4L3 16.6a2.9 2.9 0 0 0 4.1 4.1l6.1-6.1a6.2 6.2 0 0 0 7.3-8.4Z' },
  { slug: 'perjalanan', label: 'Perjalanan', legacy: '/#trips', glyph: 'M5.5 9A3 3 0 1 1 5.5 3a3 3 0 0 1 0 6Zm3-3H17a3 3 0 0 1 0 6H7a3 3 0 0 0 0 6h8.5m3 3a3 3 0 1 1 0-6 3 3 0 1 1 0 6Z' },
  { slug: 'garasi', label: 'Garasi', glyph: 'M2.5 20V7.8L12 3l9.5 4.8V20H18V10H6v10zm3.5-6h12M6 18h12' },
  { slug: 'pengingat', label: 'Pengingat' },
  { slug: 'profil', label: 'Profil' },
] as const;
