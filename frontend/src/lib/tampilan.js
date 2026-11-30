// Pilihan tampilan per pengunjung: ukuran teks (normal/besar) dan kepadatan (longgar/padat). Disimpan di
// localStorage dan dipasang sebagai atribut di <html> (data-ukuran="besar", data-padat); aturan CSS-nya ada di
// tokens.css. index.html memasang atribut yang sama sebelum aplikasi dimuat supaya halaman tidak berkedip.

const KUNCI = { ukuran: 'radar-cangkang.ukuran', padat: 'radar-cangkang.padat' }

export function muatTampilan(storage = globalThis.localStorage) {
  try {
    return { ukuran: storage?.getItem(KUNCI.ukuran) === 'besar' ? 'besar' : 'normal', padat: storage?.getItem(KUNCI.padat) === '1' }
  } catch {
    return { ukuran: 'normal', padat: false }
  }
}

export function terapkanTampilan(el, { ukuran, padat }) {
  if (!el) return
  if (ukuran === 'besar') el.dataset.ukuran = 'besar'
  else delete el.dataset.ukuran
  if (padat) el.dataset.padat = ''
  else delete el.dataset.padat
}

export function simpanTampilan({ ukuran, padat }, storage = globalThis.localStorage) {
  try {
    storage?.setItem(KUNCI.ukuran, ukuran === 'besar' ? 'besar' : 'normal')
    storage?.setItem(KUNCI.padat, padat ? '1' : '0')
  } catch {}
}
