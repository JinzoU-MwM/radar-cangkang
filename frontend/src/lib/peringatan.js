// Peringatan dini dari judul keterbukaan informasi: judul yang biasanya mendahului atau menandai aksi korporasi
// backdoor (ganti pengendali, transaksi material, aksi modal, LK interim diaudit, RUPSLB, ganti pengurus, UMA).
// Dipakai lencana di Monitor, skor potensi cangkang, dan linimasa CA.

// Urutan = prioritas: judul yang cocok beberapa aturan memakai aturan pertama.
export const ATURAN = [
  { k: 'pengendali', label: 'Ganti pengendali', tingkat: 'tinggi', poin: 25,
    rx: /pengambilalihan|perubahan (pemegang saham )?pengendal|pengendali(an)? (baru|tidak langsung)|penawaran tender|tender offer/i },
  { k: 'material', label: 'Transaksi material', tingkat: 'tinggi', poin: 12,
    rx: /transaksi material|aset yang sifatnya penting|transaksi afiliasi|benturan kepentingan|akuisisi|perjanjian jual beli saham|penggabungan usaha|peleburan/i },
  { k: 'modal', label: 'Aksi modal', tingkat: 'tinggi', poin: 12,
    rx: /hmetd|hak memesan efek terlebih dahulu|private placement|penambahan modal|rights issue|penawaran umum terbatas|obligasi konversi|\bpmthmetd\b/i },
  { k: 'lkaudit', label: 'LK interim diaudit', tingkat: 'sedang', poin: 10,
    rx: /laporan keuangan.*(diaudit|auditan)|(diaudit|auditan).*laporan keuangan/i, kecuali: /tidak diaudit|tahunan/i },
  { k: 'rupslb', label: 'RUPSLB', tingkat: 'sedang', poin: 8, rx: /luar biasa|rupslb/i },
  { k: 'pengurus', label: 'Ganti pengurus', tingkat: 'sedang', poin: 6,
    rx: /perubahan (susunan )?(pengurus|direksi|anggota direksi|dewan komisaris|komisaris)|pengunduran diri (direktur|komisaris)/i },
  { k: 'volatilitas', label: 'Volatilitas/UMA', tingkat: 'rendah', poin: 3,
    rx: /volatilitas|unusual market|\buma\b|penghentian sementara|suspensi/i },
]
const URUT = { tinggi: 0, sedang: 1, rendah: 2 }

// Aturan yang cocok untuk satu judul, atau null.
export function klasifikasi(judul) {
  const s = String(judul || '')
  return ATURAN.find(a => a.rx.test(s) && !(a.kecuali && a.kecuali.test(s))) || null
}

const hariLalu = (now, n) => new Date(now - n * 864e5).toISOString().slice(0, 10)

// Keterbukaan yang ditandai untuk daftar laporan/update. Hasil terurut tingkat lalu tanggal terbaru.
// items: [{ date, title, url, ticker }]; opsi hari = jendela waktu (0 = semua), now = waktu acuan (ms).
export function tandai(items, { hari = 14, now = Date.now() } = {}) {
  const batas = hari ? hariLalu(now, hari) : ''
  return (items || [])
    .filter(x => x?.date && (!batas || x.date >= batas))
    .map(x => ({ ...x, aturan: klasifikasi(x.title) }))
    .filter(x => x.aturan)
    .sort((a, b) => URUT[a.aturan.tingkat] - URUT[b.aturan.tingkat] || (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))
}

// Keterbukaan resmi emiten (Stockbit Reports, id sb-report-…), bukan artikel berita yang judulnya sering
// menyebut "akuisisi" atau "pengendali" tanpa ada keterbukaan baru.
export const isKeterbukaan = u => /^sb-report-/.test(String(u?.id || ''))

// Map kode → keterbukaan bertanda (untuk lencana Monitor dan Klasemen). Hanya keterbukaan resmi; update tanpa kode dilewati.
export function perKode(updates, opsi) {
  const m = new Map()
  for (const x of tandai((updates || []).filter(isKeterbukaan), opsi)) {
    if (!x.ticker) continue
    if (!m.has(x.ticker)) m.set(x.ticker, [])
    // Satu jenis cukup sekali per kode (judul ganda dari Stockbit dan BEI).
    if (!m.get(x.ticker).some(y => y.aturan.k === x.aturan.k)) m.get(x.ticker).push(x)
  }
  return m
}
