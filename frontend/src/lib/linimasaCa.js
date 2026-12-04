// Linimasa aksi korporasi per emiten: keterbukaan bertanda (lib/peringatan.js), perpindahan insider besar, dan
// lonjakan harga dalam satu garis waktu. Lonjakan harga yang terjadi sebelum keterbukaan penting diberi catatan
// "mendahului" supaya pola harga bergerak sebelum pengumuman terlihat (contoh SQMI: naik Sep, diumumkan 15 Okt).
import { klasifikasi } from './peringatan.js'

const n1 = v => Number(v).toLocaleString('id-ID', { maximumFractionDigits: 2 })
const selisihHari = (a, b) => Math.round((new Date(b) - new Date(a)) / 864e5)

// Lonjakan/anjlok harga: perubahan ≥ batas (%) dalam 5 bar; kejadian yang tumpang tindih digabung.
export function lonjakanHarga(bars, { batas = 25, jendela = 5 } = {}) {
  const b = (bars || []).filter(x => x?.c > 0)
  const out = []
  let i = jendela
  while (i < b.length) {
    const a = b[i - jendela], z = b[i]
    const pct = (z.c / a.c - 1) * 100
    if (Math.abs(pct) >= batas) {
      // Perpanjang selama arah sama masih berlanjut, lalu catat satu kejadian.
      let j = i
      while (j + 1 < b.length && (pct > 0 ? b[j + 1].c >= b[j].c : b[j + 1].c <= b[j].c)) j++
      const akhir = b[j], ubah = (akhir.c / a.c - 1) * 100
      out.push({ date: akhir.d, dari: a.d, naik: ubah > 0, pct: ubah, c0: a.c, c1: akhir.c })
      i = j + jendela
    } else i++
  }
  return out
}

// Perpindahan insider yang layak masuk linimasa: |perubahan| ≥ 1 poin, melintasi 5%, atau keluar total.
function insiderPenting(rows) {
  const out = []
  const sudah = new Set()
  for (const r of rows || []) {
    const prev = +r.prev || 0, cur = +r.cur || 0, chg = cur - prev
    const k = `${r.date}|${String(r.name).toUpperCase()}`
    if (sudah.has(k)) continue   // IDX dan KSEI untuk transaksi yang sama
    if (Math.abs(chg) >= 1 || (prev < 5 && cur >= 5) || (prev >= 5 && cur < 5)) {
      sudah.add(k)
      out.push({ date: r.date, jenis: 'insider', naik: chg > 0, tingkat: Math.abs(chg) >= 5 ? 'tinggi' : 'sedang',
        judul: `${r.name} ${r.prevUnknown ? '?' : n1(prev)} → ${n1(cur)}%`,
        ket: [r.action === 'BUY' ? 'beli' : r.action === 'SELL' ? 'jual' : String(r.action || '').toLowerCase(), r.source,
          r.price ? `@Rp${n1(r.price)}` : ''].filter(Boolean).join(' · ') })
    }
  }
  return out
}

// reports: /api/reports items; insider: /api/insider-rows rows; bars: /api/ohlc bars (harian).
// Hasil terurut terbaru dulu: [{ date, jenis: 'keterbukaan'|'insider'|'harga', judul, ket, url, tingkat, label }]
export function susunLinimasa({ reports = [], insider = [], bars = [], hari = 365, now = Date.now() } = {}) {
  const batas = new Date(now - hari * 864e5).toISOString().slice(0, 10)
  const ket = reports
    .map(r => ({ r, a: klasifikasi(r.title) }))
    .filter(x => x.a && x.r.date >= batas)
    .map(({ r, a }) => ({ date: r.date, jenis: 'keterbukaan', judul: r.title, url: r.url, tingkat: a.tingkat, label: a.label,
      ket: '' }))
  // Judul yang sama di tanggal yang sama (Stockbit sering memuat dua kali): ambil sekali.
  const unik = [...new Map(ket.map(x => [x.date + '|' + x.judul, x])).values()]
  const penting = unik.filter(x => x.tingkat === 'tinggi')
  const harga = lonjakanHarga(bars).filter(x => x.date >= batas).map(x => {
    const lanjut = x.naik && penting.find(p => p.date > x.date && selisihHari(x.date, p.date) <= 45)
    return { date: x.date, jenis: 'harga', naik: x.naik, tingkat: lanjut ? 'tinggi' : 'rendah',
      label: x.naik ? 'Harga naik' : 'Harga turun',
      judul: `${x.naik ? 'Naik' : 'Turun'} ${n1(Math.abs(x.pct))}% (Rp${n1(x.c0)} → Rp${n1(x.c1)})`,
      ket: lanjut ? `Mendahului "${lanjut.judul}" ${selisihHari(x.date, lanjut.date)} hari kemudian` : '' }
  })
  const ins = insiderPenting(insider).filter(x => x.date >= batas).map(x => ({ ...x, label: 'Insider' }))
  return [...unik, ...harga, ...ins].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))
}
