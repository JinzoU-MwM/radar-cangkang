// Urutan Wawasan "Sesuai pasar": topik yang paling perlu dipelajari mengikuti kondisi IHSG saat ini. Fase pasar
// dibaca dari data teknikal /api/ihsg-outlook (harga, EMA50, EMA200, puncak 52 minggu) dan arus asing bulan berjalan.
// Tiap fase punya daftar topik pilihan beserta alasannya; topik lain menyusul dengan urutan belajar biasa.
// Logika murni, diuji di __tests__/wawasanPasar.test.js.
import { BAGIAN, urutanBelajar } from './wawasan.js'
import { big, fmt, fmtDate } from './domain.js'

export const FASE = {
  turun: 'Tren turun',
  pulih: 'Pantulan dalam tren turun',
  datar: 'Masa peralihan',
  naik: 'Tren naik',
}

// Fase dari posisi harga terhadap EMA50 dan EMA200:
// - di bawah EMA200 dan di bawah EMA50: tren turun;
// - di bawah EMA200 tetapi sudah di atas EMA50: pantulan, tren besar belum berbalik;
// - di atas EMA200 dan EMA50 juga di atas EMA200: tren naik;
// - selain itu: peralihan.
export function fasePasar(tek) {
  const { harga, ema50, ema200 } = tek || {}
  if (![harga, ema50, ema200].every(Number.isFinite)) return null
  if (harga < ema200) return harga < ema50 ? 'turun' : 'pulih'
  return ema50 > ema200 && harga > ema50 ? 'naik' : 'datar'
}

const pct = (a, b) => (a / b - 1) * 100

// Ringkasan kondisi untuk kotak di atas daftar: fase dan fakta angka yang mendasarinya.
export function kondisiPasar(data) {
  const tek = data?.tek
  const fase = fasePasar(tek)
  if (!fase) return null
  const fakta = [`IHSG ${fmt(tek.harga)} per ${fmtDate(tek.tanggal)}, ${tek.harga < tek.ema200 ? 'di bawah' : 'di atas'} EMA200 (${fmt(tek.ema200)}) dan ${tek.harga < tek.ema50 ? 'di bawah' : 'di atas'} EMA50 (${fmt(tek.ema50)}).`]
  if (Number.isFinite(tek.tinggi52) && tek.tinggi52 > 0) {
    const dd = pct(tek.harga, tek.tinggi52)
    if (dd <= -10) fakta.push(`Masih ${fmt(-dd)}% di bawah puncak 52 minggu (${fmt(tek.tinggi52)}).`)
  }
  const asing = data?.flow?.asing
  if (Number.isFinite(asing) && asing !== 0) {
    fakta.push(`Asing net ${asing < 0 ? 'jual' : 'beli'} ${big(Math.abs(asing))} di bulan ${data.flow.bulanNama || 'ini'}.`)
  }
  return { fase, label: FASE[fase], fakta, asingJual: Number.isFinite(asing) && asing < 0 }
}

// Topik pilihan per fase, berurutan dari yang paling mendesak, beserta alasan yang terkait dengan fase itu.
export const PILIHAN = {
  turun: [
    ['rek-risiko', 'Di tren turun kerugian kecil gampang menumpuk. Batasi risiko per transaksi dan total posisi dulu sebelum mencari saham.'],
    ['dunia-psikologi', 'Pasar yang terus turun memancing dua kesalahan: jual panik di dasar, atau terus menambah posisi rugi supaya rata-rata turun.'],
    ['ihsg-recovery', 'Banyak saham sudah jatuh dalam dan terlihat murah. Perlu bisa membedakan yang mulai pulih dari yang masih akan turun.'],
    ['dunia-market-maker', 'Pantulan pendek sering jadi tempat pihak besar membagi barang ke ritel yang mengira dasar sudah lewat.'],
    ['dunia-masuk-algo', 'Saat pasar lesu, banyak saham yang setiap di-HAKA langsung diturunkan. Antre bertahap di bid lebih aman daripada mengejar.'],
    ['rek-bursa', 'Saat tekanan jual tinggi, saham bisa kena auto rejection bawah beberapa hari dan stop loss terlewati.'],
    ['ihsg-makro', 'Penurunan selebar ini biasanya digerakkan arus dana dan makro, bukan kabar per emiten.'],
    ['dunia-siklus', 'Mengenali fase pasar membantu menunggu tanda pembalikan, tidak menebak dasar.'],
    ['dunia-gorengan', 'Saat pasar lesu, saham tidur yang tiba-tiba naik tinggi lebih sering hasil goreng daripada cerita bagus.'],
    ['dunia-valuasi', 'PER dan PBV yang turun belum tentu murah kalau laba juga ikut turun.'],
    ['harmonic-reaksi', 'Di tren turun PRZ bullish lebih sering hanya memberi pantulan, bukan pembalikan. Target perlu lebih pendek.'],
  ],
  pulih: [
    ['harmonic-reaksi', 'Harga memantul di bawah EMA200. Penting membedakan pantulan sementara dari pembalikan tren.'],
    ['dunia-teknikal', 'Tanda pembalikan yang bisa dicek: harga bertahan di atas EMA50, volume naik saat hijau, dan RSI tidak turun lagi.'],
    ['dunia-market-maker', 'Pantulan pertama setelah turun dalam sering dipakai untuk membagi barang ke ritel.'],
    ['dunia-masuk-algo', 'Di pantulan, HAKA mengejar hijau sering langsung diturunkan. Masuk lewat antrean bertahap di area support.'],
    ['rek-risiko', 'Tren besar belum berbalik. Masuk bertahap dengan stop yang jelas lebih aman daripada langsung penuh.'],
    ['ihsg-recovery', 'Saham yang memimpin pantulan biasanya yang fundamentalnya pulih lebih dulu, bukan yang turunnya paling dalam.'],
    ['ihsg-makro', 'Pantulan bertahan lama kalau arus dana ikut berbalik. Pantau asing dan suku bunga.'],
    ['dunia-siklus', 'Sektor yang pertama naik setelah pasar turun sering menandai fase berikutnya.'],
    ['berita-harga', 'Berita bagus mulai banyak saat harga sudah naik. Cek apakah harga sudah bergerak lebih dulu.'],
    ['dunia-psikologi', 'Setelah lama rugi, godaannya menjual cepat begitu harga kembali ke modal.'],
    ['dunia-valuasi', 'Bandingkan valuasi sekarang dengan rata-rata historisnya untuk tahu sisa ruang naik.'],
  ],
  datar: [
    ['dunia-teknikal', 'Pasar belum punya arah jelas. Batas support dan resistance jadi patokan utama.'],
    ['harmonic-reaksi', 'Di pasar datar, reaksi di PRZ sering cukup untuk target pertama tetapi jarang lebih.'],
    ['harmonic-swing', 'Swing kecil di pasar datar mudah menghasilkan pola palsu. Kualitas swing lebih menentukan.'],
    ['rek-risiko', 'Banyak sinyal gagal di pasar tanpa arah. Ukuran posisi kecil menjaga modal sampai tren muncul.'],
    ['kandidat-likuid', 'Saat volume pasar sepi, saham kurang likuid makin sulit dijual di harga wajar.'],
    ['ihsg-statistik', 'Pola musiman dan statistik lebih mudah menyesatkan saat pasar tanpa arah.'],
    ['dunia-siklus', 'Masa peralihan biasanya mendahului tren baru. Perhatikan sektor yang mulai menguat.'],
    ['dunia-dividen', 'Di pasar datar, dividen jadi bagian penting dari hasil investasi.'],
    ['rek-evaluasi', 'Waktu yang tepat untuk meninjau sinyal mana yang bekerja dan mana yang tidak.'],
  ],
  naik: [
    ['dunia-psikologi', 'Tren naik memancing FOMO: membeli yang sudah naik jauh tanpa rencana keluar.'],
    ['berita-harga', 'Di pasar naik, berita bagus sering keluar setelah harga terbang. Cek dulu apakah sudah tercermin.'],
    ['dunia-gorengan', 'Euforia membuat saham gorengan mudah dipompa dan ritel ikut masuk di harga atas.'],
    ['rek-risiko', 'Naikkan stop mengikuti harga supaya keuntungan tidak habis saat koreksi.'],
    ['dunia-teknikal', 'Ikuti tren selama harga di atas EMA dan waspadai divergensi RSI.'],
    ['dunia-ipo', 'Pasar naik biasanya ramai IPO. Pelajari cara menilai saham baru sebelum ikut.'],
    ['dunia-aksi', 'Emiten sering memanfaatkan harga tinggi untuk rights issue dan aksi korporasi lain.'],
    ['monitor-to', 'Pengambilalihan dan tender offer lebih banyak terjadi saat pasar bergairah.'],
    ['dunia-valuasi', 'Valuasi yang sudah tinggi membatasi ruang naik berikutnya.'],
    ['rek-evaluasi', 'Catat hasil selagi pasar ramah. Sinyal yang tetap rugi di pasar naik perlu dikurangi bobotnya.'],
  ],
}

// Daftar topik untuk fase tertentu: { utama: topik pilihan dengan alasanPasar, lain: sisa topik (urutan belajar) }.
export function urutanPasar(fase, bagian = BAGIAN) {
  const semua = urutanBelajar(bagian)
  const byId = new Map(semua.map(k => [k.id, k]))
  const utama = (PILIHAN[fase] || []).filter(([id]) => byId.has(id)).map(([id, alasan]) => ({ ...byId.get(id), alasanPasar: alasan }))
  const dipilih = new Set(utama.map(k => k.id))
  return { utama, lain: semua.filter(k => !dipilih.has(k.id)) }
}
