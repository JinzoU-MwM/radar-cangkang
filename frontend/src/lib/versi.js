// Deploy baru sudah live tetapi tab ini masih menjalankan kode lama (aplikasi satu halaman tidak memuat ulang sendiri).
// status: isi /api/status; build: commit 7 karakter saat kode ini dibangun (__BUILD__).
export function adaVersiBaru(status, build) {
  const dep = status?.deploy
  return !!(build && dep?.hasil === 'live' && dep.commit && String(dep.commit).slice(0, 7) !== build)
}
