// Judul tab browser per halaman ("PACK · Radar Backdoor", "Berita · Radar Backdoor") supaya beberapa tab yang
// terbuka bisa dibedakan dan bookmark punya nama yang jelas. Dipasang di router.afterEach. Logika murni.

export const NAMA_SITUS = 'Radar Backdoor'
const NAMA_RUTE = {
  monitor: 'Monitor', kandidat: 'Kandidat', berita: 'Berita', harmonic: 'Harmonic Pattern',
  rekomendasi: 'Rekomendasi', runningtrade: 'Running Trade', seasonality: 'IHSG', bandingkan: 'Bandingkan',
}

export function judulHalaman(rute) {
  const t = String(rute?.params?.ticker || '').toUpperCase()
  const bagian = rute?.name === 'emiten' && /^[A-Z]{4}$/.test(t) ? t : NAMA_RUTE[rute?.name]
  return bagian ? `${bagian} · ${NAMA_SITUS}` : NAMA_SITUS
}
