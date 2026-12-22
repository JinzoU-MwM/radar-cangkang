// Penggabungan (tab ketiga halaman Sampling): mencocokkan rekap keberangkatan umroh (tanggal dan jumlah jamaah, mis.
// dari SISKOPATUH) dengan mutasi pendapatan per bank hasil sampling. Untuk tiap keberangkatan, urut tanggal:
// - transaksi yang boleh dipakai: pendapatan semua bank yang belum dipakai keberangkatan lain, dari `rentangHari`
//   sebelum keberangkatan sampai `hariSebelum` hari sebelum keberangkatan. Hanya mundur: sisa periode sebelumnya boleh
//   dipakai keberangkatan berikutnya, tetapi keberangkatan tidak boleh mengambil transaksi periode sesudahnya;
// - harga per pax dicoba dari `hargaAwal`, turun `langkah`, sampai `hargaMin`: target = pax x harga;
// - transaksi dipilih (yang terlama dulu, lalu ditukar supaya makin dekat) sampai jumlahnya mendekati target tanpa
//   melebihi. Sasaran = target - pax x `diskonPax` (diskon per pax, mis. Rp50.000 x 25 pax = Rp1.250.000); selisih
//   target dengan dana terkumpul menjadi diskon, paling sedikit pax x diskonPax dan paling banyak dua kalinya;
// - bila tidak ada harga yang terpenuhi, keberangkatan tetap dicatat dengan tanda TIDAK CUKUP (rata-rata dana per pax),
//   transaksinya ikut dipakai, dan tidak dilanjutkan ke invoice.
// Semua diproses di browser; tidak ada data yang dikirim ke server.
import { cocokNamaPt, bulat, parseAngka, rupiah, remarkSingkat, namaPihak, labelAkun, gayaWarna, GAYA_TANDA, gayaPax, GAYA_PAX, alasanBuang, kelompokPihak, BATAS_SATU_NAMA } from './rekeningKoran.js'
import { namaBank } from './invoice.js'

export const GABUNG = { hargaAwal: 35_000_000, langkah: 500_000, hargaMin: 29_000_000, hariSebelum: 7, rentangHari: 365, diskonPax: 50_000, satuNama: 1, batasNama: 105_000_000 }

const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember']
// "20/01/2025" → "20 Januari 2025".
export const tanggalNama = t => { const m = String(t || '').match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/); return m ? `${+m[1]} ${BULAN[+m[2] - 1]} ${m[3]}` : String(t || '') }
// "20/01/2025" ↔ nomor hari (UTC) untuk hitung selisih dan urutan.
const hariKe = t => { const m = String(t || '').match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/); return m ? Date.UTC(+m[3], +m[2] - 1, +m[1]) / 86400000 : NaN }
const dariHari = n => { const d = new Date(n * 86400000); return `${String(d.getUTCDate()).padStart(2, '0')}/${String(d.getUTCMonth() + 1).padStart(2, '0')}/${d.getUTCFullYear()}` }
const tglBaku = t => { const m = String(t || '').match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/); return m ? `${m[1].padStart(2, '0')}/${m[2].padStart(2, '0')}/${m[3]}` : '' }

// Rekap keberangkatan dari teks yang ditempel (tabel disalin dari dokumen/Excel/chat): baris dengan tanggal
// (dd/mm/yyyy) pertama = tanggal keberangkatan, bilangan bulat terakhir di baris = jumlah jamaah. Baris tanpa tanggal
// (kepala, TOTAL) dilewati. Contoh baris: "1  20/01/2025  31/01/2025  12 Hari  24".
export function bacaRekap(teks) {
  const hasil = []
  for (const baris of String(teks || '').split(/\r?\n/)) {
    const tgl = baris.match(/\b(\d{1,2}[/.-]\d{1,2}[/.-]\d{4})\b/)
    if (!tgl) continue
    // Jamaah = angka terakhir sesudah tanggal terakhir (kolom Durasi "12 Hari" dilewati). Nomor urut di depan tidak
    // pernah dipakai: bila angka jamaah tidak terbaca (mis. OCR), pax dikosongkan dan ditandai `ragu` untuk diisi.
    const tglAkhir = [...baris.matchAll(/\b\d{1,2}[/.-]\d{1,2}[/.-]\d{4}\b/g)].at(-1)
    const sisa = baris.slice(tglAkhir.index + tglAkhir[0].length).replace(/\d+\s*Hari\b\*?/gi, ' ')
    const pax = +([...sisa.matchAll(/(?:^|\s)(\d{1,4})(?=\s|$)/g)].at(-1)?.[1] || 0)
    hasil.push(pax > 0 ? { tgl: tglBaku(tgl[1]), pax } : { tgl: tglBaku(tgl[1]), pax: '', ragu: true })
  }
  return hasil.sort((a, b) => hariKe(a.tgl) - hariKe(b.tgl))
}
// Satukan beberapa pembacaan OCR gambar yang sama (perlakuan gambar berbeda) supaya jamaah tidak kosong atau salah
// baca. `bacaan` = [{ teks, angka }] dengan `angka: true` untuk pembacaan khusus angka (kata "Hari" hilang/jadi angka).
// Per keberangkatan (dicocokkan lewat tanggal), jamaah hanya dipakai bila minimal 2 pembacaan sepakat dan tidak ada
// yang berbeda; selain itu ditulis "?" supaya ditandai dan diisi manual. Keberangkatan yang hilang di pembacaan
// pertama tetapi sepakat di pembacaan lain ditambahkan. Hasilnya teks rekap (baris pembacaan pertama).
const RE_TGL = /\b\d{1,2}[/.-]\d{1,2}[/.-]\d{4}\b/g
function paxBacaan(baris, angka) {
  const tglAkhir = [...baris.matchAll(RE_TGL)].at(-1)
  if (!tglAkhir) return null
  const sisa = baris.slice(tglAkhir.index + tglAkhir[0].length)
  if (!angka) {
    const n = +([...sisa.replace(/\d+\s*Hari\b\*?/gi, ' ').matchAll(/(?:^|\s)(\d{1,4})(?=\s|$)/g)].at(-1)?.[1] || 0)
    return { durasi: sisa.match(/(\d+)\s*Hari/i)?.[1] || null, pax: n > 0 ? n : null }
  }
  // Pembacaan angka: angka pertama durasi, angka terakhir jamaah (minimal dua angka).
  const n = [...sisa.matchAll(/\d+/g)].map(m => m[0])
  return { durasi: n[0] || null, pax: n.length >= 2 && +n.at(-1) > 0 && +n.at(-1) < 10000 ? +n.at(-1) : null }
}
export function satukanBacaan(bacaan) {
  const daftar = (bacaan || []).map(b => {
    const m = new Map()
    for (const baris of String(b.teks || '').split(/\r?\n/)) {
      const tgl = baris.match(RE_TGL)?.[0]
      if (tgl && !m.has(tgl)) m.set(tgl, { baris, ...paxBacaan(baris, b.angka) })
    }
    return { m, angka: !!b.angka }
  })
  if (!daftar.length) return ''
  const putuskan = (tgl, durasi) => {
    const calon = daftar.map(d => d.m.get(tgl)).filter(x => x?.pax && (!durasi || !x.durasi || x.durasi === durasi)).map(x => x.pax)
    return calon.length >= 2 && calon.every(v => v === calon[0]) ? calon[0] : null
  }
  const tulis = (baris, pax) => {
    const tglAkhir = [...baris.matchAll(RE_TGL)].at(-1)
    const kepala = baris.slice(0, tglAkhir.index + tglAkhir[0].length)
    const durasi = baris.slice(kepala.length).match(/\d+\s*Hari\*?/i)?.[0]
    return `${kepala}${durasi ? ' ' + durasi : ''} ${pax ?? '?'}`
  }
  const utama = daftar[0]
  const keluar = String(bacaan[0].teks || '').split(/\r?\n/).map(baris => {
    const tgl = baris.match(RE_TGL)?.[0]
    if (!tgl) return baris
    return tulis(baris, putuskan(tgl, utama.m.get(tgl)?.durasi))
  })
  // Keberangkatan yang tidak ada di pembacaan pertama: ditambahkan bila tanggalnya muncul di minimal dua pembacaan lain.
  const lain = daftar.slice(1).filter(d => !d.angka)
  const tambahan = new Set()
  for (const d of lain) for (const [tgl, x] of d.m) {
    if (utama.m.has(tgl) || tambahan.has(tgl)) continue
    if (daftar.filter(e => e.m.has(tgl)).length >= 2) { tambahan.add(tgl); keluar.push(tulis(x.baris, putuskan(tgl, x.durasi))) }
  }
  return keluar.join('\n')
}
// Angka baris TOTAL rekap (jumlah jamaah), untuk dicocokkan dengan jumlah yang terbaca; null bila tidak ada.
export function totalRekap(teks) {
  const baris = String(teks || '').split(/\r?\n/).find(l => /^\W*total\b/i.test(l.trim()) || /\btotal\b/i.test(l) && !/\d{1,2}\/\d{1,2}\/\d{4}/.test(l))
  const n = baris?.match(/(\d[\d.]*)\s*$/)?.[1]
  return n ? +n.replace(/\./g, '') : null
}

// Baris tabel (Excel/CSV) atau teks PDF → baris teks untuk bacaRekap: sel tanggal (Date atau nomor seri Excel di kolom
// tanggal) ditulis dd/mm/yyyy, sel lain apa adanya, dipisah tab.
export function teksDariTabel(rows) {
  return (rows || []).map(r => (r || []).map(v => {
    if (v instanceof Date) return tglSel(v)
    // Nomor seri Excel tanggal (2009–2119); jumlah jamaah tidak sebesar ini.
    if (typeof v === 'number' && Number.isInteger(v) && v > 40000 && v < 80000) return tglSel(v)
    return String(v ?? '').trim()
  }).join('\t')).join('\n')
}
// Teks halaman PDF (item pdf.js dengan posisi) → baris teks, urut atas ke bawah lalu kiri ke kanan.
export function teksDariPdf(items) {
  const baris = []
  for (const it of [...(items || [])].filter(i => String(i.str || '').trim()).sort((a, b) => b.transform[5] - a.transform[5] || a.transform[4] - b.transform[4])) {
    const y = it.transform[5], b = baris.find(x => Math.abs(x.y - y) <= 3)
    if (b) b.isi.push(it); else baris.push({ y, isi: [it] })
  }
  return baris.map(b => b.isi.sort((p, q) => p.transform[4] - q.transform[4]).map(i => i.str.trim()).join('\t')).join('\n')
}

// Tanggal sel Excel: Date, nomor seri Excel, atau teks dd/mm/yyyy → "dd/mm/yyyy".
const SERI_1900 = Date.UTC(1899, 11, 30) / 86400000
function tglSel(v) {
  if (v instanceof Date) return `${String(v.getUTCDate()).padStart(2, '0')}/${String(v.getUTCMonth() + 1).padStart(2, '0')}/${v.getUTCFullYear()}`
  if (typeof v === 'number' && v > 20000 && v < 80000) return dariHari(SERI_1900 + Math.floor(v))
  return tglBaku(String(v ?? '').trim())
}

// Transaksi pendapatan dari Excel hasil sampling (unduhan tab Rekening Koran): sheet "Pendapatan" atau
// "Pendapatan <bank> <4 digit>", kepala kolom Tanggal | Remark | Credit, baris judul bank (opsional) di atasnya,
// berhenti di baris TOTAL. sheets: [{ sheet, data: [[...]] }] (hasil read-excel-file).
// jenis 'hpp' (tab HPP, kebalikan pendapatan): sheet "HPP" atau "HPP <bank> <4 digit>" dengan kolom Debit.
export const JENIS = {
  pendapatan: { nama: 'Pendapatan', kecil: 'pendapatan', kolom: 'Credit', sheet: /^pendapatan\b/i, angka: /^(credit|kredit)$/i, rows: 'pendapatan' },
  hpp: { nama: 'HPP', kecil: 'HPP', kolom: 'Debit', sheet: /^hpp\b/i, angka: /^debit$/i, rows: 'hpp' },
}
const jenisDari = j => JENIS[j] || JENIS.pendapatan
// Excel dari luar (atau buatan versi lama) bisa masih memuat setoran tunai, refund, pindah buku, atau transaksi haji;
// semuanya tidak dimasukkan, sama seperti saringan tab Rekening Koran.
const KET_DIBUANG = new Set(['setoran tunai', 'pindah buku', 'refund', 'pinjaman', 'haji'])
const dibuangKet = ket => KET_DIBUANG.has(alasanBuang({ ket: String(ket ?? ''), arah: 'K', nominal: 1 }, { dari: '', sampai: '', akhirDesember: 31 }))
export function trxDariExcel(sheets, jenis = 'pendapatan') {
  const J = jenisDari(jenis)
  const hasil = []
  for (const s of sheets || []) {
    if (!J.sheet.test(s.sheet || '')) continue
    const data = s.data || []
    const iKepala = data.findIndex(r => (r || []).some(v => /^tanggal$/i.test(String(v ?? '').trim())) && (r || []).some(v => J.angka.test(String(v ?? '').trim())))
    if (iKepala < 0) continue
    const kepala = data[iKepala].map(v => String(v ?? '').trim().toLowerCase())
    const kT = kepala.indexOf('tanggal'), kR = kepala.indexOf('remark'), kN = kepala.findIndex(v => J.angka.test(v))
    const kK = kepala.indexOf('kategori'), kM = kepala.indexOf('nama')
    const bank = String(s.sheet).replace(J.sheet, '').trim() || 'Bank'
    const judul = iKepala > 0 ? String(data[iKepala - 1]?.[0] ?? '').trim() : ''
    for (const r of data.slice(iKepala + 1)) {
      // Baris Total kelompok nama (HPP dikelompokkan) dan TOTAL akhir tidak bertanggal, jadi cukup dilewati.
      if (/^total$/i.test(String(r?.[kT] ?? '').trim())) continue
      const tgl = tglSel(r?.[kT])
      const nominal = typeof r?.[kN] === 'number' ? r[kN] : parseAngka(String(r?.[kN] ?? ''))
      if (!tgl || !(nominal > 0)) continue
      if (dibuangKet(`${kR >= 0 ? r[kR] ?? '' : ''} ${kM >= 0 ? r[kM] ?? '' : ''}`)) continue
      hasil.push({ tgl, nominal, ket: kR >= 0 ? String(r[kR] ?? '') : '', bank, judulBank: judul, sheet: s.sheet,
        kategori: kK >= 0 ? String(r[kK] ?? '') : '', nama: kM >= 0 ? String(r[kM] ?? '') : '' })
    }
  }
  return beriId(hasil)
}

// Transaksi pendapatan dari hasil tab Rekening Koran (tanpa unduh Excel).
// Hasil tab Rekening Koran juga disaring ulang: setoran tunai, refund, pindah buku, haji tidak pernah masuk.
export function trxDariHasil(...arg) { return trxDariHasilMentah(...arg).filter(r => !dibuangKet(`${r.ket || ''} ${r.nama || ''}`)) }
function trxDariHasilMentah(hasil, jenis = 'pendapatan') {
  const J = jenisDari(jenis)
  return beriId((hasil?.[J.rows]?.rows || []).map(r => {
    const bank = [r.bank, r.rekening ? String(r.rekening).replace(/\D/g, '').slice(-4) : ''].filter(Boolean).join(' ') || 'Bank'
    return { tgl: tglBaku(r.tgl), nominal: r.nominal, ket: remarkSingkat(r.ket), bank, judulBank: labelAkun(r), sheet: `${J.nama} ${bank}`,
      kategori: r.kategori || '', nama: r.kelompok ?? namaPihak(r.ket), ...(r.sendiri ? { sendiri: true } : {}) }
  }).sort((a, b) => a.bank.localeCompare(b.bank) || hariKe(a.tgl) - hariKe(b.tgl)))
}
const beriId = rows => rows.map((r, i) => ({ ...r, id: i }))
export const daftarBank = trx => [...new Set((trx || []).map(r => r.bank))]

// Pilih transaksi yang jumlahnya mendekati target tanpa melebihi: ambil yang terlama dulu (dana lama tidak tertinggal
// untuk keberangkatan berikutnya), lalu tukar satu-satu (yang dipakai ↔ yang belum) selama selisih masih bisa dikecilkan.
export function pilihMendekati(pool, target) {
  const urut = [...pool].sort((a, b) => hariKe(a.tgl) - hariKe(b.tgl) || b.nominal - a.nominal)
  // Isi dengan transaksi terlama yang masih muat (tanpa melebihi target).
  const isi = (pakai, jumlah, kecuali = null) => {
    for (const r of urut) if (r !== kecuali && !pakai.has(r) && jumlah + r.nominal <= target) { pakai.add(r); jumlah += r.nominal }
    return jumlah
  }
  let pakai = new Set()
  let jumlah = isi(pakai, 0)
  // Perbaikan: tukar satu transaksi terpakai dengan satu yang belum, atau keluarkan satu lalu isi ulang; ambil yang
  // paling mendekatkan, ulangi sampai tidak ada perbaikan.
  for (let putaran = 0; putaran < 60 && jumlah < target; putaran++) {
    let terbaik = null
    for (const a of pakai) {
      for (const b of urut) {
        if (pakai.has(b)) continue
        const baru = jumlah - a.nominal + b.nominal
        if (baru > jumlah && baru <= target && (!terbaik || baru > terbaik.jumlah)) terbaik = { jumlah: baru, tukar: [a, b] }
      }
      const coba = new Set(pakai)
      coba.delete(a)
      const baru = isi(coba, jumlah - a.nominal, a)
      if (baru > jumlah && (!terbaik || baru > terbaik.jumlah)) terbaik = { jumlah: baru, set: coba }
    }
    if (!terbaik) break
    if (terbaik.set) pakai = terbaik.set
    else { pakai.delete(terbaik.tukar[0]); pakai.add(terbaik.tukar[1]) }
    jumlah = isi(pakai, terbaik.jumlah)
  }
  return urut.filter(r => pakai.has(r))
}

// Nama dengan transaksi berulang yang utuh didahulukan, lalu nama satu transaksi, lalu nama yang masih berlanjut ke
// keberangkatan berikutnya (tingkat lebih kecil lebih dulu). Permintaan tim 16 Des 2026.
function pilihBerulangDulu(units, target, tingkat = u => ((u.rows?.length || 1) >= 2 ? 0 : 1)) {
  const jml = x => x.reduce((s, u) => s + u.nominal, 0)
  const urut = [...new Set(units.map(tingkat))].sort((a, b) => a - b)
  const dulu = []
  for (const t of urut) {
    const sisa = target - jml(dulu)
    if (sisa <= 0) break
    // Nama berulang yang utuh diambil urut tanggal (transaksi pertamanya) selama masih muat; tingkat lain mendekati sisa.
    const kel = units.filter(u => tingkat(u) === t)
    if (t === 0) { let j = 0; for (const u of [...kel].sort((a, b) => hariKe(a.tgl) - hariKe(b.tgl))) if (j + u.nominal <= sisa) { dulu.push(u); j += u.nominal } }
    else dulu.push(...pilihMendekati(kel, sisa))
  }
  return dulu
}
// Cocokkan rekap keberangkatan dengan transaksi. rekap: [{ tgl, pax, pakai }]; pakai === false → dilewati (mis. dua
// keberangkatan berdekatan dan yang dipilih hanya satu). Hasil per keberangkatan:
// { tgl, pax, status: 'cocok' | 'kurang' | 'dilewati', harga, target, terkumpul, diskon, perBank, rows, tersedia, rataPax, dari, sampai }.
// Bulan Hijriah (kalender Umm al-Qura, dipakai Arab Saudi) dari tanggal "dd/mm/yyyy", mis. 20/01/2025 → 20 Rajab
// 1446. null bila tanggal tidak terbaca atau browser tidak mendukung kalender itu.
export const BULAN_HIJRIAH = ['Muharram', 'Safar', 'Rabiul Awal', 'Rabiul Akhir', 'Jumadil Awal', 'Jumadil Akhir', 'Rajab', "Sya'ban",
  'Ramadan', 'Syawal', "Dzulqa'dah", 'Dzulhijjah']
let fmtHijriah
export function hijriah(tgl) {
  const m = String(tgl).match(/^(\d{2})\/(\d{2})\/(\d{4})$/)
  if (!m) return null
  try {
    fmtHijriah ??= new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', { day: 'numeric', month: 'numeric', year: 'numeric', timeZone: 'UTC' })
    const p = Object.fromEntries(fmtHijriah.formatToParts(new Date(Date.UTC(+m[3], +m[2] - 1, +m[1]))).map(x => [x.type, x.value]))
    const bulan = +p.month, hari = +p.day, tahun = parseInt(p.year, 10)
    if (!(bulan >= 1 && bulan <= 12)) return null
    return { hari, bulan, tahun, nama: BULAN_HIJRIAH[bulan - 1] }
  } catch { return null }
}
// Nama grup per keberangkatan dari bulan Hijriah tanggal berangkat: "Grup Rajab". Beberapa keberangkatan di bulan
// Hijriah yang sama diberi nomor urut tanggal: "Grup Safar 1", "Grup Safar 2". Keberangkatan yang dilewati tidak
// dihitung. Mengembalikan Map tanggal → nama.
export function namaGrup(hasil) {
  const aktif = (hasil || []).filter(h => h.status !== 'dilewati').sort((a, b) => hariKe(a.tgl) - hariKe(b.tgl))
  const kunci = new Map(aktif.map(h => { const j = hijriah(h.tgl); return [h.tgl, j ? `${j.nama}|${j.tahun}` : null] }))
  const jumlah = {}
  for (const k of kunci.values()) if (k) jumlah[k] = (jumlah[k] || 0) + 1
  const urut = {}, nama = new Map()
  for (const h of aktif) {
    const k = kunci.get(h.tgl)
    if (!k) continue
    urut[k] = (urut[k] || 0) + 1
    nama.set(h.tgl, `Grup ${k.split('|')[0]}${jumlah[k] > 1 ? ' ' + urut[k] : ''}`)
  }
  return nama
}

// Nama grup per invoice dari tanggal keberangkatan yang tertulis di invoice (array dd/mm/yyyy, urutan dipertahankan).
// Seperti namaGrup, tetapi tanggal yang sama tetap dua grup ("Grup Safar 1", "Grup Safar 2"). Dipakai bila tanggal
// kunci keberangkatan hanya tanggal sementara (tanggal 1 bulan itu) dan tanggal di uraian tanggal pastinya: sebelumnya
// keberangkatan 29 Maret 2024 (Ramadan) diberi nama dari 1 Maret 2024 (Grup Sya'ban).
export function namaGrupTanggal(tanggal) {
  const urut = tanggal.map((t, i) => i).sort((a, b) => hariKe(tanggal[a]) - hariKe(tanggal[b]) || a - b)
  const kunci = tanggal.map(t => { const j = hijriah(t); return j ? `${j.nama}|${j.tahun}` : null })
  const jumlah = {}
  for (const k of kunci) if (k) jumlah[k] = (jumlah[k] || 0) + 1
  const ke = {}, nama = new Array(tanggal.length).fill('')
  for (const i of urut) {
    const k = kunci[i]
    if (!k) continue
    ke[k] = (ke[k] || 0) + 1
    nama[i] = `Grup ${k.split('|')[0]}${jumlah[k] > 1 ? ' ' + ke[k] : ''}`
  }
  return nama
}

// Acak yang bisa diulang: angka 0..1 dari teks (tanggal keberangkatan + nomor acak), jadi hasil tidak berubah setiap
// tabel dihitung ulang; tombol "Acak ulang" cukup mengganti nomornya.
function acakDari(teks) {
  let h = 2166136261
  for (const ch of String(teks)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619)
  h += 0x6D2B79F5
  let t = h
  t = Math.imul(t ^ (t >>> 15), t | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
// Urutan harga yang dicoba untuk satu keberangkatan. Tanpa acak: dari harga tertinggi turun per langkah. Dengan acak:
// mulai dari harga acak di rentang terendah–tertinggi yang berbeda dari keberangkatan sebelumnya dan dari keberangkatan
// lain di bulan yang sama (bila masih ada pilihan), lalu turun per langkah; harga yang sudah dipakai dicoba paling akhir.
export function urutanHarga(o, { tgl = '', hindari = [] } = {}) {
  const semua = []
  for (let h = o.hargaAwal; h >= o.hargaMin - 0.5 && o.langkah > 0; h -= o.langkah) semua.push(h)
  if (!o.acak || semua.length < 2) return semua
  const tolak = new Set(hindari)
  const calon = semua.filter(h => !tolak.has(h))
  const pilihan = calon.length ? calon : semua
  const mulai = pilihan[Math.floor(acakDari(`${tgl}#${o.acak}`) * pilihan.length)]
  const turun = semua.filter(h => h <= mulai)
  return [...turun.filter(h => !tolak.has(h)), ...turun.filter(h => tolak.has(h))]
}

// Kunci nama pengirim untuk menyatukan transaksi orang yang sama (huruf besar, spasi dirapikan). Nama kosong atau
// terlalu pendek tidak digabung (kunci unik per transaksi).
export const kunciNama = r => kunciNamaDasar(r)
const kunciNamaDasar = r => {
  const n = String(r.nama || '').toUpperCase().replace(/[^A-Z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim()
  // "(tanpa nama)" dan "via BRILink" bukan nama orang: tidak digabung.
  return n.length >= 3 && !/^(TANPA NAMA|VIA )/.test(n) ? `n:${n}` : `t:${r.id}`
}
// Kunci nama yang disatukan (satu orang/badan = satu kunci): kata sapaan dan kata transaksi di depan dibuang
// ("IBU RUSNILAWATI", "PENYETOR AN HERMI", "SETOR UMROH AN SUYATMI", "PT ..."), lalu diambil dua kata pertama, jadi nama
// yang terpotong atau diberi keterangan di belakang ("RUTE TERANG SAFARIND", "RUTE TERANG SAFARINDO PT DP OMAN") tetap
// satu kunci. Nama satu kata dipakai utuh. Hasil: fungsi r → kunci.
const KATA_DEPAN = new Set(['IBU', 'BU', 'BPK', 'BAPAK', 'PAK', 'SDR', 'SDRI', 'HJ', 'H', 'HAJI', 'HAJAH', 'PENYETOR', 'AN', 'A', 'N', 'SETOR', 'SETORAN', 'UMROH', 'UMRAH', 'LUNAS', 'PELUNASAN', 'DP', 'TRF', 'TRANSFER', 'DARI', 'FROM', 'PT', 'CV', 'MR', 'MRS'])
export function kunciKanon() {
  return r => {
    const k = kunciNama(r)
    if (!k.startsWith('n:')) return k
    const kata = k.slice(2).split(' ')
    while (kata.length > 1 && KATA_DEPAN.has(kata[0])) kata.shift()
    const henti = kata.findIndex((w, i) => i > 0 && KATA_DEPAN.has(w))   // keterangan di belakang nama: dipotong
    const inti = kata.slice(0, henti > 0 ? Math.min(henti, 2) : 2).join(' ')
    return inti.length >= 3 && !KATA_DEPAN.has(inti) ? `n:${inti}` : k
  }
}
// Satukan transaksi per nama pengirim (kunci) menjadi satu unit: tanggal = transaksi terlama, nominal = jumlahnya.
function unitNama(rows, kunci) {
  const per = new Map()
  for (const r of rows) {
    const k = kunci(r), u = per.get(k)
    if (!u) per.set(k, { id: k, tgl: r.tgl, nominal: r.nominal, rows: [r] })
    else { u.nominal += r.nominal; u.rows.push(r); if (hariKe(r.tgl) < hariKe(u.tgl)) u.tgl = r.tgl }
  }
  return [...per.values()]
}
// Urutan baris dalam satu keberangkatan: dikelompokkan per nama (nama dengan transaksi terlama lebih dulu), lalu tanggal.
function urutPerNama(rows, kunci) {
  const awal = new Map()
  for (const r of rows) { const k = kunci(r), h = hariKe(r.tgl); if (!awal.has(k) || h < awal.get(k)) awal.set(k, h) }
  return [...rows].sort((a, b) => awal.get(kunci(a)) - awal.get(kunci(b)) || kunci(a).localeCompare(kunci(b)) || hariKe(a.tgl) - hariKe(b.tgl))
}

const hargaBaris = k => { const n = parseAngka(k?.harga); return n > 0 ? n : 0 }

// Saran jamaah per keberangkatan rekap: dana periode = transaksi sesudah batas keberangkatan sebelumnya (yang pertama:
// rentangHari ke belakang) sampai hariSebelum sebelum tanggal ini. Minimal = dana / harga tertinggi, maksimal =
// dana / harga terendah (dibulatkan ke bawah). Urutan hasil sama dengan rekap; baris tanpa tanggal sah = null.
export function saranJamaah(trx, rekap, opsi = {}) {
  const o = { ...GABUNG, ...Object.fromEntries(Object.entries(opsi).filter(([, v]) => v !== '' && v != null && !Number.isNaN(Number(v))).map(([k, v]) => [k, Number(v)])) }
  const hari = (rekap || []).map(k => k.pakai === false ? NaN : hariKe(tglBaku(String(k.tgl || '').trim())))
  const urut = hari.map((h, i) => [h, i]).filter(([h]) => !Number.isNaN(h)).sort((a, b) => a[0] - b[0])
  const hasil = (rekap || []).map(() => null)
  let batasSebelum = null
  for (const [h, i] of urut) {
    const akhir = h - o.hariSebelum, awal = batasSebelum ?? h - o.rentangHari
    const masuk = (trx || []).filter(r => { const t = hariKe(r.tgl); return t > awal && t <= akhir })
    // Transfer dari rekening PT sendiri (cadangan) dicatat terpisah, tidak ikut dana.
    const dana = masuk.filter(r => !r.sendiri).reduce((s, r) => s + r.nominal, 0), sendiri = masuk.filter(r => r.sendiri).reduce((s, r) => s + r.nominal, 0)
    const hTetap = hargaBaris(rekap[i])
    hasil[i] = { dana, sendiri, dari: dariHari(awal + 1), sampai: dariHari(akhir), min: Math.floor(dana / (hTetap || o.hargaAwal)), maks: Math.floor((dana + sendiri) / (hTetap || o.hargaMin)) }
    batasSebelum = Math.max(batasSebelum ?? -Infinity, akhir)
  }
  return hasil
}
// Jamaah yang benar-benar cocok untuk keberangkatan ke-i: tiap calon pax dicoba dengan pencocokan yang sama
// (gabungKeberangkatan, keberangkatan lain tetap seperti diisi). Calon: 1 sampai dana periode / harga terendah (paling
// sedikit jamaah yang diisi, paling banyak 120). Hasil: daftar pax yang statusnya cocok.
export function paxCocok(trx, rekap, opsi, i, saran) {
  const k = rekap?.[i]
  if (!k || k.pakai === false || !saran) return null
  const atas = Math.min(120, Math.max(saran.maks, Number(k.pax) || 0))
  const hasil = []
  for (let p = 1; p <= atas; p++) {
    const coba = rekap.map((x, j) => (j === i ? { ...x, pax: p } : x))
    const h = gabungKeberangkatan(trx, coba, { ...opsi, berhentiSetelah: k.tgl }).find(x => x.tgl === tglBaku(String(k.tgl || '').trim()) && x.pax === p)
    if (h?.status === 'cocok') hasil.push(p)
  }
  return hasil
}
// Nominal per pax yang benar-benar cocok untuk keberangkatan ke-i (dengan jumlah jamaah terisi saat ini):
// dicoba tiap kelipatan `langkah` di rentang hargaMin–hargaAwal (termasuk nominal yang diketik bila di luar rentang).
// Bila tidak ada yang cocok di rentang itu, dicoba turun sampai 10 juta di bawah hargaMin agar tetap memberi acuan.
export function hargaCocok(trx, rekap, opsi, i) {
  const k = rekap?.[i]
  const pax = Math.max(0, Math.round(Number(k?.pax) || 0))
  const tgl = tglBaku(String(k?.tgl || '').trim())
  if (!k || k.pakai === false || !pax || !tgl) return null
  const o = { ...GABUNG, ...Object.fromEntries(Object.entries(opsi || {}).filter(([, v]) => v !== '' && v != null && !Number.isNaN(Number(v))).map(([x, v]) => [x, Number(v)])) }
  const langkah = Math.max(1, Number(o.langkah) || GABUNG.langkah)
  const tetap = hargaBaris(k)
  const bawah = Math.min(o.hargaMin, tetap || o.hargaMin), atas = Math.max(o.hargaAwal, tetap || o.hargaAwal)
  const uji = h => {
    const coba = rekap.map((x, j) => (j === i ? { ...x, harga: h } : x))
    return gabungKeberangkatan(trx, coba, { ...opsi, berhentiSetelah: k.tgl }).find(x => x.tgl === tgl && x.pax === pax)?.status === 'cocok'
  }
  const calon = new Set()
  for (let h = bawah; h <= atas + 0.5; h += langkah) calon.add(Math.round(h))
  if (tetap > 0) calon.add(tetap)
  const hasil = [...calon].filter(uji)
  if (!hasil.length) {
    for (let h = bawah - langkah; h >= Math.max(langkah, bawah - 10_000_000); h -= langkah) if (uji(Math.round(h))) hasil.push(Math.round(h))
  }
  return hasil.sort((a, b) => a - b)
}
// Susun rekap otomatis dua keberangkatan per bulan (permintaan tim 17 Des 2026): pola berselang awal+akhir lalu
// pertengahan+akhir (awal = hari kerja pertama mulai tgl 5, pertengahan = mulai tgl 15, akhir = hari kerja terakhir,
// Desember paling lambat tgl 20). Bila keberangkatan pertama tidak cocok, bulan itu hanya satu di akhir. Jamaah tiap
// keberangkatan = jumlah terbanyak yang cocok (pencocokan gabungKeberangkatan, paling banyak 120). Pola berganti
// sesudah bulan yang berisi dua keberangkatan. lapor(n, total) dipanggil tiap bulan selesai.
export function rekapBulanan(trx, opsi = {}, lapor = () => {}) {
  const hs = Number(opsi.hariSebelum ?? GABUNG.hariSebelum) || 0, rentang = Number(opsi.rentangHari ?? GABUNG.rentangHari) || 365
  const hargaMin = Number(opsi.hargaMin) || GABUNG.hargaMin
  const hari = (trx || []).map(r => hariKe(r.tgl)).filter(n => !Number.isNaN(n))
  if (!hari.length) return []
  const kerja = n => { const w = new Date(n * 864e5).getUTCDay(); return w !== 0 && w !== 6 }
  const d0 = new Date(Math.min(...hari) * 864e5), d1 = new Date((Math.max(...hari) + hs) * 864e5)
  const bulan = []
  for (let y = d0.getUTCFullYear(), m = d0.getUTCMonth(); y < d1.getUTCFullYear() || (y === d1.getUTCFullYear() && m <= d1.getUTCMonth()); m === 11 ? (y++, m = 0) : m++) bulan.push([y, m])
  const tglAkhir = (y, m) => { let n = Date.UTC(y, m, m === 11 ? 20 : new Date(Date.UTC(y, m + 1, 0)).getUTCDate()) / 864e5; while (!kerja(n)) n--; return n }
  const tglMulai = (y, m, d) => { let n = Date.UTC(y, m, d) / 864e5; while (!kerja(n)) n++; return n }
  // Penanda akhir (tidak dihitung, berhentiSetelah) supaya batas akhir pencocokan sama dengan daftar lengkap.
  const [yz, mz] = bulan[bulan.length - 1], ujung = { tgl: dariHari(tglAkhir(yz, mz)), pax: 1, pakai: true }
  const rekap = []
  const coba = n => {
    const tgl = dariHari(n)
    const dana = (trx || []).filter(r => { const t = hariKe(r.tgl); return t > n - rentang && t <= n - hs }).reduce((s, r) => s + r.nominal, 0)
    for (let p = Math.min(120, Math.floor(dana / hargaMin)); p >= 1; p--) {
      const h = gabungKeberangkatan(trx, [...rekap, { tgl, pax: p, pakai: true }, ujung], { ...opsi, berhentiSetelah: tgl }).find(x => x.tgl === tgl && x.pax === p)
      if (h?.status === 'cocok') return { tgl, pax: p, pakai: true }
    }
    return null
  }
  let pola = 'awal'
  bulan.forEach(([y, m], i) => {
    const pertama = coba(tglMulai(y, m, pola === 'awal' ? 5 : 15))
    if (pertama) rekap.push(pertama)
    const akhir = coba(tglAkhir(y, m))
    if (akhir) rekap.push(akhir)
    if (pertama) pola = pola === 'awal' ? 'tengah' : 'awal'
    lapor(i + 1, bulan.length)
  })
  return rekap
}
// [3, 4, 5, 9] → "3–5, 9".
export const teksRentang = ns => {
  const out = []
  for (const n of ns || []) { const t = out.at(-1); if (t && n === t[1] + 1) t[1] = n; else out.push([n, n]) }
  return out.map(([a, b]) => (a === b ? `${a}` : `${a}–${b}`)).join(', ')
}
export function gabungKeberangkatan(trx, rekapMentah, opsi = {}) {
  const rekap = (rekapMentah || []).map(k => ({ ...k, tgl: tglBaku(String(k.tgl || '').trim()) || k.tgl }))
  const o = { ...GABUNG, ...Object.fromEntries(Object.entries(opsi).filter(([, v]) => v !== '' && v != null && !Number.isNaN(Number(v))).map(([k, v]) => [k, Number(v)])) }
  const terpakai = new Set()
  // Kunci unit: nama dengan total transaksi paling banyak batasNama (bawaan 105 jt = 3 pax x 35 jt) wajib satu
  // keberangkatan (jamaah sendiri/keluarga); di atas itu kemungkinan agen travel, boleh terpecah, jadi tiap transaksinya unit sendiri.
  const kunciNamaR = kunciKanon(trx), totalNama = new Map()
  for (const r of trx || []) { const k = kunciNamaR(r); totalNama.set(k, (totalNama.get(k) || 0) + r.nominal) }
  const batasNama = Number(o.batasNama) > 0 ? Number(o.batasNama) : Infinity
  const kunci = r => { const k = kunciNamaR(r); return totalNama.get(k) > batasNama ? `t:${r.id}` : k }
  const batasAkhir = Math.max(...(rekap || []).filter(k => k.pakai !== false && Number(k.pax) > 0).map(k => hariKe(k.tgl)).filter(h => !Number.isNaN(h))) - o.hariSebelum
  const hasil = []
  const hargaBulan = new Map()   // "mm/yyyy" → harga yang sudah dipakai di bulan itu (untuk mode acak)
  let hargaSebelum = null
  // Transaksi keberangkatan berikutnya tidak lebih awal dari transaksi terakhir keberangkatan sebelumnya (warna di
  // sheet bank tidak saling menyusul; permintaan tim 16 Des 2026).
  let lantai = -Infinity
  // opsi.berhentiSetelah (dd/mm/yyyy): keberangkatan sesudah tanggal itu tidak dihitung (hasil sebelumnya tetap sama;
  // dipakai paxCocok supaya tiap percobaan tidak menghitung seluruh daftar).
  const berhenti = opsi.berhentiSetelah ? hariKe(tglBaku(String(opsi.berhentiSetelah))) : Infinity
  for (const k of [...(rekap || [])].sort((a, b) => hariKe(a.tgl) - hariKe(b.tgl))) {
    if (hariKe(k.tgl) > berhenti) break
    const hari = hariKe(k.tgl), pax = Math.max(0, Math.round(Number(k.pax) || 0))
    const dari = dariHari(hari - o.rentangHari), sampai = dariHari(hari - o.hariSebelum)
    const dasar = { tgl: k.tgl, pax, dari, sampai, harga: 0, target: 0, terkumpul: 0, diskon: 0, perBank: {}, rows: [], tersedia: 0, rataPax: 0 }
    if (k.pakai === false || !pax || Number.isNaN(hari)) { hasil.push({ ...dasar, status: 'dilewati' }); continue }
    const poolSemua = (trx || []).filter(r => !terpakai.has(r.id) && hariKe(r.tgl) > lantai && hariKe(r.tgl) >= hari - o.rentangHari && hariKe(r.tgl) <= hari - o.hariSebelum)
    let cocok = null, pakaiSendiri = false
    const bulan = String(k.tgl).slice(3)
    const hindari = [...(hargaBulan.get(bulan) || []), ...(hargaSebelum ? [hargaSebelum] : [])]
    const hargaTetap = hargaBaris(k)
    const daftarHarga = hargaTetap ? [hargaTetap] : urutanHarga(o, { tgl: k.tgl, hindari })
    let pool, tersedia, unit, lanjut, utuh, satu, cara, banyak, tingkat
    // Transfer dari rekening PT sendiri (r.sendiri) hanya cadangan: dicoba bila tanpa itu tidak cocok, dan keberangkatan
    // yang memakainya diberi catatan (permintaan tim 17 Des 2026).
    for (const sendiriBoleh of poolSemua.some(r => r.sendiri) ? [false, true] : [false]) {
      pool = poolSemua.filter(r => sendiriBoleh || !r.sendiri)
      tersedia = pool.reduce((s, r) => s + r.nominal, 0)
      // Satu nama satu keberangkatan: transaksi bernama sama dipilih sebagai satu unit. (1) Utamakan nama yang semua
      // transaksinya sudah masuk periode ini; nama yang masih punya transaksi untuk keberangkatan berikutnya disimpan.
      // (2) Bila tidak cukup, nama itu boleh dipakai di sini dan sisa transaksinya tidak dihitung untuk keberangkatan lain.
      unit = unitNama(pool, kunci)
      lanjut = new Set((trx || []).filter(r => !terpakai.has(r.id) && hariKe(r.tgl) > hari - o.hariSebelum && hariKe(r.tgl) <= batasAkhir).map(kunci))
      utuh = unit.filter(u => !lanjut.has(u.id))
      // satuNama 0: nama boleh terpecah ke beberapa keberangkatan (terakhir dipilih per transaksi).
      satu = o.satuNama !== 0
      cara = satu ? (utuh.length < unit.length ? [utuh, unit] : [unit]) : [utuh, unit, pool.map(r => ({ ...r, rows: [r] }))]
      // Urutan pilih: nama berulang yang utuh, nama satu transaksi, lalu nama yang masih berlanjut (dipakai sebagian),
      // yang paling banyak transaksinya sudah masuk periode ini lebih dulu.
      banyak = new Map()
      for (const r of trx || []) if (!terpakai.has(r.id)) { const x = kunci(r); banyak.set(x, (banyak.get(x) || 0) + 1) }
      tingkat = u => lanjut.has(u.id) ? 3 - u.rows.length / (banyak.get(u.id) || 1) : u.rows.length >= 2 ? 0 : 1
      // Pilihan urut nama berulang dicoba di semua harga dulu; bila tidak ada yang pas, baru pilihan mendekati biasa.
      for (const satukan of cara) for (const berulang of [true, false]) {
        for (const harga of daftarHarga) {
          // Diskon dasar pax x diskon per pax; sisa yang tidak tertutup transaksi (paling banyak sebesar diskon dasar,
          // atau 0,5% target bila diskon per pax 0) ikut jadi diskon.
          const target = pax * harga, dasarDiskon = pax * Math.max(0, Number(o.diskonPax) || 0)
          // Diskon per pax 0: tanpa diskon sama sekali, transaksi harus berjumlah pas pax x harga (subset sum per nama;
          // permintaan tim 16 Des 2026). Selain itu sisa yang tidak tertutup boleh jadi diskon seperti biasa.
          const pas = dasarDiskon === 0
          const sasaran = target - dasarDiskon, toleransi = pas ? 0 : dasarDiskon || target * 0.005
          if (tersedia < sasaran - toleransi) continue
          let rows
          if (pas) {
            if (!berulang) continue
            // Per transaksi (bukan per nama) supaya jumlah pas lebih mudah ditemukan; sisa transaksi nama itu tidak dipakai.
            // Dicoba dari nama berulang yang utuh saja, lalu ditambah nama satu transaksi, lalu semua.
            for (const lv of [0, 1, Infinity]) {
              const kumpul = satukan.filter(u => tingkat(u) <= lv).flatMap(u => u.rows)
              if (kumpul.reduce((x, r) => x + r.nominal, 0) < sasaran) continue
              const j = jangkauan(kumpul, [1_000_000, 500_000, 100_000, 50_000, 10_000, 1_000], sasaran, (a, b) => b.nominal - a.nominal || hariKe(a.tgl) - hariKe(b.tgl), true)
              if (j.ada(sasaran)) { rows = j.ambil(sasaran); break }
            }
            if (!rows) continue
          } else rows = (berulang ? pilihBerulangDulu(satukan, sasaran, tingkat) : pilihMendekati(satukan, sasaran)).flatMap(u => u.rows)
          const terkumpul = rows.reduce((s, r) => s + r.nominal, 0)
          if (sasaran - terkumpul <= toleransi) { cocok = { harga, target, terkumpul, rows }; break }
        }
        if (cocok) break
      }
      if (cocok) { pakaiSendiri = sendiriBoleh; break }
    }
    // Tidak cukup: tetap dicatat dan transaksi nama yang utuh di periode ini dipakai (ditandai), supaya tidak terhitung
    // lagi untuk keberangkatan berikutnya; nama yang berlanjut tetap untuk keberangkatan berikutnya.
    // Tidak cocok: transfer rekening PT sendiri (cadangan) tidak ikut ditandai terpakai.
    const rows = urutPerNama(cocok ? cocok.rows : (satu ? utuh.flatMap(u => u.rows) : pool).filter(r => !r.sendiri), kunciNamaR)
    for (const r of rows) terpakai.add(r.id)
    // Nama yang dipakai di sini: transaksinya yang lain tidak dipakai keberangkatan lain (satu nama satu keberangkatan).
    const namaDipakai = new Set(rows.map(kunci).filter(k => k.startsWith('n:')))
    if (satu) for (const r of trx || []) if (!terpakai.has(r.id) && namaDipakai.has(kunci(r))) terpakai.add(r.id)
    const perBank = {}
    for (const r of rows) perBank[r.bank] = (perBank[r.bank] || 0) + r.nominal
    if (!cocok) {
      const ada = rows.reduce((s, r) => s + r.nominal, 0)
      // Diskon 0 tanpa kombinasi pas: saran harga terdekat di bawah harga terendah (paling jauh Rp10 juta) atau
      // jumlah pax terdekat di rentang harga yang berjumlah pas, dari transaksi yang sama.
      let saran = null
      if (!(Number(o.diskonPax) > 0)) {
        const hAtas = hargaTetap || o.hargaAwal, hBawah = hargaTetap || o.hargaMin
        const kumpul = cara[cara.length - 1].flatMap(u => u.rows)
        const j = jangkauan(kumpul, [1_000_000, 500_000, 100_000, 50_000, 10_000, 1_000], pax * hAtas, (a, b) => b.nominal - a.nominal || hariKe(a.tgl) - hariKe(b.tgl), true)
        const langkah = o.langkah || 500_000
        let harga = 0
        for (let x = hBawah - langkah; x >= Math.max(langkah, hBawah - 10_000_000); x -= langkah) if (j.ada(pax * x)) { harga = x; break }
        let paxSaran = 0, hargaPax = 0
        for (let p = pax - 1; p >= 1 && !paxSaran; p--) for (let x = hAtas; x >= hBawah; x -= langkah) if (j.ada(p * x)) { paxSaran = p; hargaPax = x; break }
        if (harga || paxSaran) saran = { harga, pax: paxSaran, hargaPax }
      }
      hasil.push({ ...dasar, status: 'kurang', rows, perBank, terkumpul: ada, tersedia, rataPax: ada / pax, saran })
      continue
    }
    hargaSebelum = cocok.harga
    lantai = Math.max(lantai, ...rows.map(r => hariKe(r.tgl)))
    hargaBulan.set(bulan, [...(hargaBulan.get(bulan) || []), cocok.harga])
    const sendiriRows = rows.filter(r => r.sendiri)
    const catatan = pakaiSendiri && sendiriRows.length ? `memakai ${sendiriRows.length} transfer dari rekening PT sendiri (${rupiah(sendiriRows.reduce((t, r) => t + r.nominal, 0))}); pertimbangkan sebelum dipakai` : ''
    hasil.push({ ...dasar, ...cocok, rows, status: 'cocok', diskon: cocok.target - cocok.terkumpul, perBank, tersedia, rataPax: cocok.terkumpul / pax, catatan })
  }
  return hasil
}


// HPP versi 1 (permintaan tim 16 Des 2026): tiap keberangkatan yang pendapatannya cocok dicarikan transaksi HPP
// dengan periode yang sama (rentangHari sampai hariSebelum sebelum berangkat, tidak lebih awal dari HPP keberangkatan
// sebelumnya). Total HPP dipilih supaya HPP per pax dalam rentang hppMin–hppMaks dan selisih pendapatan per pax
// (sesudah diskon) selisih–selisihMaks, seperti versi 2. Satu nama HPP satu keberangkatan; nama yang sama dengan
// nama pendapatan keberangkatan itu didahulukan, lalu nama berulang, urut tanggal. Hasil ditambahkan ke tiap keberangkatan: h.hpp = { status, rows, total, perPax, perBank, rendah, tinggi }.
export function cocokkanHpp(hasil, trxHpp, opsi = {}) {
  const o = { ...GABUNG, ...PAX, ...Object.fromEntries(Object.entries(opsi).filter(([, v]) => v !== '' && v != null && !Number.isNaN(Number(v))).map(([k, v]) => [k, Number(v)])) }
  const kunci = kunciKanon(trxHpp || []), terpakai = new Set()
  let lantai = -Infinity
  for (const h of [...(hasil || [])].sort((a, b) => hariKe(a.tgl) - hariKe(b.tgl))) {
    if (h.status !== 'cocok' || !h.pax) { h.hpp = null; continue }
    const hari = hariKe(h.tgl)
    const rendah = Math.max(h.pax * o.hppMin, h.terkumpul - h.pax * o.selisihMaks), tinggi = Math.min(h.pax * o.hppMaks, h.terkumpul - h.pax * o.selisih)
    const pool = (trxHpp || []).filter(r => !terpakai.has(r) && hariKe(r.tgl) > lantai && hariKe(r.tgl) >= hari - o.rentangHari && hariKe(r.tgl) <= hari - o.hariSebelum)
    const unit = unitNama(pool, kunci)
    // Nama HPP yang sama dengan nama pendapatan keberangkatan ini lebih dulu, lalu nama berulang, lalu nama satu transaksi.
    const namaP = h.rows || []
    const sama = new Set(unit.filter(u => u.rows.some(r => namaP.some(p => samaNama(p, r)))))
    const tingkat = u => sama.has(u) ? 0 : u.rows.length >= 2 ? 1 : 2
    let rows = [], longgar = false
    const jml = x => x.reduce((s, u) => s + u.nominal, 0)
    if (tinggi >= rendah) {
      for (const pilih of [pilihBerulangDulu(unit, tinggi, tingkat), pilihMendekati(unit, tinggi)]) if (jml(pilih) >= rendah) { rows = pilih.flatMap(u => u.rows); break }
    }
    // Aturan ketat tidak bisa (mis. pendapatan per pax terlalu rendah): HPP yang memungkinkan saja untuk keberangkatan
    // dan pax yang sama (permintaan tim 16 Des 2026), sebesar mungkin tanpa melebihi pax x HPP tertinggi dan tetap
    // menyisakan selisih minimal; bila itu pun tidak ada, tanpa batas selisih.
    if (!rows.length) {
      for (const batas of [Math.min(h.pax * o.hppMaks, h.terkumpul - h.pax * o.selisih), Math.min(h.pax * o.hppMaks, h.terkumpul)]) {
        if (batas <= 0) continue
        let terbaik = []
        for (const pilih of [pilihBerulangDulu(unit, batas, tingkat), pilihMendekati(unit, batas)]) if (jml(pilih) > jml(terbaik)) terbaik = pilih
        if (terbaik.length) { rows = terbaik.flatMap(u => u.rows); longgar = true; break }
      }
    }
    const total = rows.reduce((s, r) => s + r.nominal, 0), perBank = {}
    for (const r of rows) { perBank[r.bank] = (perBank[r.bank] || 0) + r.nominal; terpakai.add(r) }
    if (rows.length) {
      lantai = Math.max(lantai, ...rows.map(r => hariKe(r.tgl)))
      const nama = new Set(rows.map(kunci).filter(k => k.startsWith('n:')))
      for (const r of trxHpp || []) if (nama.has(kunci(r))) terpakai.add(r)
    }
    h.hpp = { status: !rows.length ? 'kurang' : longgar ? 'longgar' : 'cocok', rows: urutPerNama(rows, kunci), total, perPax: rows.length ? total / h.pax : 0, perBank, rendah, tinggi,
      tersedia: pool.reduce((s, r) => s + r.nominal, 0) }
  }
  return hasil
}

// Keberangkatan TIDAK CUKUP yang berurutan (tanpa keberangkatan cocok di antaranya, jarak antartanggal paling lama
// `jarakHari`) dikelompokkan. Dari satu kelompok bisa dipilih satu saja (yang lain dilewati) supaya dana periode itu
// terkumpul ke satu keberangkatan dan bulan tersebut tetap punya invoice. Hasil: [[tgl, ...], ...], tiap kelompok >= 2.
export function kelompokKurang(hasil, jarakHari = 31) {
  const grup = []
  let kini = []
  for (const h of (hasil || []).filter(x => x.status !== 'dilewati')) {
    if (h.status === 'kurang' && kini.length && hariKe(h.tgl) - hariKe(kini[kini.length - 1].tgl) <= jarakHari) { kini.push(h); continue }
    if (kini.length > 1) grup.push(kini.map(x => x.tgl))
    kini = h.status === 'kurang' ? [h] : []
  }
  if (kini.length > 1) grup.push(kini.map(x => x.tgl))
  return grup
}
// Simulasi pilihan: hanya `pilih` yang dipakai dari kelompok `tgls`, keberangkatan lain tetap. Hasil keberangkatan
// terpilih ({ status, harga, diskon, pax }) dan jumlah keberangkatan cocok seluruhnya.
export function cobaPilih(trx, rekap, opsi, tgls, pilih) {
  const r = (rekap || []).map(k => (tgls.includes(k.tgl) && k.tgl !== pilih ? { ...k, pakai: false } : k))
  const hasil = gabungKeberangkatan(trx, r, opsi)
  const x = hasil.find(h => h.tgl === pilih) || {}
  return { tgl: pilih, status: x.status, harga: x.harga, diskon: x.diskon, pax: x.pax, cocok: hasil.filter(h => h.status === 'cocok').length }
}

// Saringan transaksi seperti target sampel tab Rekening Koran: nominal minimal dan wajib bulat (kelipatan 1.000,
// 1.000.000, atau 1.000.000.000). 0/kosong = saringan tidak dipakai.
// satuNama: mutasi di bawah minimal atau tidak bulat tetap ikut bila namanya sudah lolos, paling kecil
// BATAS_SATU_NAMA, sama seperti "Nama sama ikut" di tab Rekening Koran.
export function saringTrx(trx, { minimal = 0, kelipatan = 0, satuNama = false } = {}) {
  const pola = r => !(kelipatan > 0) || bulat(r.nominal, kelipatan)
  const lulus = r => pola(r) && r.nominal >= (minimal > 0 ? minimal : 0)
  if (!satuNama || !(minimal > 0 || kelipatan > 0)) return (trx || []).filter(lulus)
  // Nama sama ikut: mutasi di bawah minimal atau tidak bulat tetap ikut bila namanya (mirip/terpotong disatukan)
  // sudah lolos, paling kecil BATAS_SATU_NAMA. kelompokPihak membaca nama dari keterangan; baris dari Excel/hasil
  // sudah punya kolom nama.
  const rows = trx || []
  const wakil = rows.map(r => ({ ket: r.nama || r.ket || '' })), g = kelompokPihak(wakil)
  const kunci = i => g.get(wakil[i])?.kunci
  const lolos = new Set(rows.map((r, i) => (lulus(r) ? kunci(i) : null)).filter(Boolean))
  return rows.filter((r, i) => lulus(r) || (r.nominal >= BATAS_SATU_NAMA && lolos.has(kunci(i))))
}

// Bandingkan hasil penggabungan dengan total pendapatan laporan keuangan (dan target sampel persen bila dipakai).
// Hanya informasi: hasil tetap ditampilkan semua. invoice = jumlah dana keberangkatan yang cocok (target - diskon),
// terpakai = semua transaksi yang dipakai (termasuk TIDAK CUKUP). Mengembalikan null bila total tidak diisi.
export function cekPendapatan(hasil, total, persenSampel = 0) {
  const t = Number(total) || 0
  if (t <= 0) return null
  const jumlah = st => (hasil || []).filter(h => st.includes(h.status)).reduce((s, h) => s + (h.terkumpul || 0), 0)
  const invoice = jumlah(['cocok']), terpakai = jumlah(['cocok', 'kurang'])
  const p = Number(persenSampel) || 0
  const target = p > 0 ? t * p / 100 : 0
  return { total: t, invoice, terpakai, lebih: invoice > t, selisih: invoice - t, persen: invoice / t * 100,
    persenSampel: p, target, capai: target > 0 ? invoice >= target : null }
}
export function pesanPendapatan(c, jenis = 'pendapatan') {
  if (!c) return ''
  const label = jenisDari(jenis).kecil
  const pct = c.persen.toLocaleString('id-ID', { maximumFractionDigits: 1 })
  const dasar = c.lebih
    ? `Total invoice ${rupiah(c.invoice)} LEBIH dari total ${label} ${rupiah(c.total)} (selisih ${rupiah(c.selisih)}, ${pct}%). Hasil tetap ditampilkan semua.`
    : `Total invoice ${rupiah(c.invoice)} = ${pct}% dari total ${label} ${rupiah(c.total)} (sisa ${rupiah(-c.selisih)}).`
  if (!c.target) return dasar
  return `${dasar} Target sampel ${c.persenSampel}% = ${rupiah(c.target)}: ${c.capai ? 'tercapai' : `belum tercapai (kurang ${rupiah(c.target - c.invoice)})`}.`
}

export const STATUS = { cocok: 'cocok', kurang: 'TIDAK CUKUP', dilewati: 'dilewati' }
// Saran untuk keberangkatan tanpa diskon yang tidak pas: harga terendah lebih rendah atau pax lebih sedikit.
const saranTeks = x => {
  if (!x) return ''
  const a = []
  if (x.harga) a.push(`harga terendah ${rupiah(x.harga)}`)
  if (x.pax) a.push(`${x.pax} pax pada ${rupiah(x.hargaPax)}/pax`)
  return `. Bisa pas dengan ${a.join(' atau ')}`
}
export function keteranganStatus(h, hargaMin = GABUNG.hargaMin) {
  if (h.status === 'cocok') return `${rupiah(h.harga)}/pax, diskon ${rupiah(h.diskon)}${h.catatan ? `. Catatan: ${h.catatan}` : ''}`
  if (h.status === 'kurang') return h.rataPax < hargaMin
    ? `dana ${rupiah(h.tersedia)} (rata-rata ${rupiah(h.rataPax)}/pax) di bawah ${rupiah(hargaMin)}/pax, tidak dilanjutkan${saranTeks(h.saran)}`
    : `dana ${rupiah(h.tersedia)} cukup, tetapi tidak ada kombinasi transaksi yang pas dengan pax x harga, tidak dilanjutkan${saranTeks(h.saran)}`
  return 'tidak dihitung'
}
// Keterangan HPP versi 1 yang tidak cocok.
export function keteranganHpp(h, opsi = {}) {
  const o = { ...PAX, ...opsi }, x = h.hpp
  if (!x || x.status === 'cocok') return ''
  if (x.status === 'longgar') {
    const pp = x.total / h.pax, sel = (h.terkumpul - x.total) / h.pax, catat = []
    if (pp < o.hppMin) catat.push(`HPP/pax di bawah ${rupiah(o.hppMin)}`)
    if (sel < o.selisih) catat.push(`selisih/pax di bawah ${rupiah(o.selisih)}`)
    if (sel > o.selisihMaks) catat.push(`selisih/pax di atas ${rupiah(o.selisihMaks)}`)
    return `HPP yang memungkinkan${catat.length ? ': ' + catat.join(', ') : ''}`
  }
  if (x.tinggi < x.rendah) return `pendapatan ${rupiah(h.terkumpul / h.pax)}/pax terlalu rendah untuk HPP paling sedikit ${rupiah(o.hppMin)}/pax dengan selisih ${rupiah(o.selisih)}/pax`
  return `HPP tersedia ${rupiah(x.tersedia)}, tidak ada kombinasi ${rupiah(x.rendah)}–${rupiah(x.tinggi)}`
}
// Warna tiap keberangkatan yang memakai transaksi (cocok dan tidak cukup), urut tanggal: indeks warna Excel/layar.
export function warnaKeberangkatan(hasil) {
  const m = new Map()
  for (const h of hasil) if (h.status !== 'dilewati' && h.rows.length) m.set(h.tgl, m.size)
  return m
}

// Excel "Hasil penggabungan", mengikuti lembar kerja tim:
// - satu sheet pendapatan per bank (Tanggal | Remark | Credit | Kategori | Nama, semua transaksi hasil sampling); sel
//   Credit diberi warna keberangkatan yang memakainya;
// - di kanan sheet bank pertama: kotak per keberangkatan (tanggal berwarna, total per bank dan total, rata-rata per pax,
//   target total dan harga per pax, diskon); yang tidak cukup diberi tanda merah "TIDAK CUKUP";
// - sheet Rekap (satu baris per keberangkatan) dan Info (aturan yang dipakai).
// Invoice dari keberangkatan yang cocok (Tagihan ke = nama grup) untuk tab Invoice sumber "Dari pendapatan":
// { kepada, tanggal (yyyy-mm-dd), uraian, pax, harga, diskon, bayar: [{ tanggal, ket (bank), nominal }] }.
const isoTgl = t => { const m = String(t).trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/); return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : '' }
// Note pembayaran di invoice urut tanggal (rows keberangkatan dikelompokkan per nama, jadi tanggalnya bisa melompat).
// Baris tanpa tanggal terbaca di akhir (NaN membuat urutan sort tidak menentu).
const hariUrut = t => { const n = hariKe(t); return Number.isNaN(n) ? Infinity : n }
const urutBayar = rows => [...rows].sort((a, b) => (hariUrut(a.tgl) - hariUrut(b.tgl)) || 0)
export function invoiceGabung(hasil) {
  const grup = namaGrup(hasil)
  return hasil.filter(h => h.status === 'cocok').map(h => ({ kepada: grup.get(h.tgl) || '', tanggal: isoTgl(h.tgl), uraian: `Paket Umrah ${tanggalNama(h.tgl)}`,
    pax: h.pax, harga: String(h.harga), diskon: String(h.diskon || ''), bayar: urutBayar(h.rows).map(r => ({ tanggal: isoTgl(r.tgl), ket: namaBank(r.bank), nominal: String(r.nominal) })) }))
}
// Sheet "Data invoice" di Excel hasil: satu baris per pembayaran, supaya tab Invoice bisa memuat ulang invoice dari
// berkas ini tanpa menghitung penggabungan lagi (invoiceDariExcel).
const KOLOM_INVOICE = ['Kepada', 'Keberangkatan', 'Uraian', 'Pax', 'Harga/pax', 'Diskon', 'Tanggal bayar', 'Bank', 'Nominal']
export function invoiceDariExcel(sheets) {
  const s = (sheets || []).find(x => /^data invoice$/i.test(String(x.sheet || '').trim()))
  if (!s) return null
  const data = s.data || []
  const iKepala = data.findIndex(r => String(r?.[0] ?? '').trim().toLowerCase() === 'kepada')
  if (iKepala < 0) return null
  const per = new Map()
  for (const r of data.slice(iKepala + 1)) {
    const berangkat = tglSel(r?.[1]), nominal = Math.round(Number(r?.[8]) || 0)
    if (!berangkat) continue
    const kepada = String(r?.[0] ?? '').trim(), k = `${kepada}|${berangkat}`
    if (!per.has(k)) per.set(k, { kepada, tanggal: isoTgl(berangkat), uraian: String(r?.[2] ?? ''), pax: Math.round(Number(r?.[3]) || 1), harga: String(Math.round(Number(r?.[4]) || 0)), diskon: String(Math.round(Number(r?.[5]) || 0) || ''), bayar: [] })
    const bayar = tglSel(r?.[6])
    if (nominal > 0) per.get(k).bayar.push({ tanggal: isoTgl(bayar), ket: String(r?.[7] ?? '').trim(), nominal: String(nominal) })
  }
  return [...per.values()]
}

// Excel hasil versi lama (tanpa sheet "Data invoice"), dari bacaXlsxBerwarna: keberangkatan cocok dibaca dari sheet
// Rekap (tanggal berwarna, grup, pax, harga/pax, diskon, status), transaksinya dari sheet bank: sel nominal yang
// warnanya sama dengan warna keberangkatan. Warna yang terpakai lebih dari satu keberangkatan dipilih yang tanggalnya
// paling dekat setelah transaksi. null bila bukan Excel hasil Pendapatan/HPP.
const tglNama = t => { const m = String(t || '').trim().match(/^(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})$/); const b = m && BULAN.findIndex(x => x.toLowerCase() === m[2].toLowerCase()); return m && b >= 0 ? `${m[1].padStart(2, '0')}/${String(b + 1).padStart(2, '0')}/${m[3]}` : '' }
export function invoiceDariExcelWarna(sheets, jenis = 'pendapatan') {
  const J = jenisDari(jenis)
  const nilai = c => (c && typeof c === 'object' ? c.v : c)
  const teks = c => String(nilai(c) ?? '').trim()
  const rekap = (sheets || []).find(s => /^rekap$/i.test(String(s.sheet || '').trim()))
  if (!rekap) return null
  const iK = rekap.data.findIndex(r => (r || []).some(c => /^keberangkatan$/i.test(teks(c))) && (r || []).some(c => /^status$/i.test(teks(c))))
  if (iK < 0) return null
  const kepala = rekap.data[iK].map(c => teks(c).toLowerCase())
  const k = n => kepala.indexOf(n)
  const berangkat = []
  for (const r of rekap.data.slice(iK + 1)) {
    if (/^total$/i.test(teks(r?.[0]))) break
    const tgl = tglNama(teks(r?.[k('keberangkatan')]))
    if (!tgl || teks(r?.[k('status')]) !== STATUS.cocok) continue
    berangkat.push({ tgl, warna: r[k('keberangkatan')]?.warna || '', kepada: teks(r?.[k('grup')]), pax: Math.round(Number(nilai(r?.[k('pax')])) || 1),
      harga: Math.round(Number(nilai(r?.[k('harga/pax')])) || 0), diskon: Math.round(Number(nilai(r?.[k('diskon')])) || 0), bayar: [] })
  }
  for (const s of sheets) {
    if (!J.sheet.test(s.sheet || '')) continue
    const data = s.data || []
    const iKepala = data.findIndex(r => (r || []).some(c => /^tanggal$/i.test(teks(c))) && (r || []).some(c => J.angka.test(teks(c))))
    if (iKepala < 0) continue
    const kp = data[iKepala].map(c => teks(c).toLowerCase())
    const kT = kp.indexOf('tanggal'), kN = kp.findIndex(v => J.angka.test(v))
    const bank = namaBank(String(s.sheet).replace(J.sheet, '').trim() || 'Bank')
    for (const r of data.slice(iKepala + 1)) {
      if (/^total$/i.test(teks(r?.[kT]))) break
      const tgl = tglSel(nilai(r?.[kT])), nominal = Math.round(Number(nilai(r?.[kN])) || 0), warna = r?.[kN]?.warna
      if (!tgl || !nominal || !warna) continue
      const h = berangkat.filter(b => b.warna === warna && hariKe(b.tgl) >= hariKe(tgl)).sort((a, b) => hariKe(a.tgl) - hariKe(b.tgl))[0]
      if (h) h.bayar.push({ tgl, ket: bank, nominal })
    }
  }
  return berangkat.map(h => ({ kepada: h.kepada, tanggal: isoTgl(h.tgl), uraian: `Paket Umrah ${tanggalNama(h.tgl)}`, pax: h.pax, harga: String(h.harga), diskon: String(h.diskon || ''),
    bayar: h.bayar.sort((a, b) => hariKe(a.tgl) - hariKe(b.tgl)).map(b => ({ tanggal: isoTgl(b.tgl), ket: b.ket, nominal: String(b.nominal) })) }))
}

// Kroscek invoice ke rekening koran: tiap note pembayaran (tanggal yyyy-mm-dd, bank, nominal) harus ada di transaksi
// rekening koran (trxDariHasil / trxDariExcel); satu transaksi hanya untuk satu pembayaran. Bank dibandingkan tanpa
// nomor rekening ('BRI 5563' = 'BRI'). Hasil { cocok, total, beda: [{ kepada, tanggal, bank, nominal }] }.
export function cekInvoiceRekening(daftar, trx) {
  const kunci = (tgl, bank, n) => `${tgl}|${namaBank(bank).toUpperCase()}|${Math.round(n)}`
  const sisa = new Map()
  for (const t of trx || []) { const k = kunci(isoTgl(t.tgl), t.bank, t.nominal); sisa.set(k, (sisa.get(k) || 0) + 1) }
  let cocok = 0, total = 0
  const beda = []
  for (const inv of daftar || []) for (const b of inv.bayar || []) {
    const n = Math.round(Number(String(b.nominal ?? '').replace(/[^\d]/g, ''))) || 0
    if (!n) continue
    total++
    const k = kunci(String(b.tanggal || ''), b.ket, n)
    if (sisa.get(k) > 0) { sisa.set(k, sisa.get(k) - 1); cocok++ } else beda.push({ kepada: inv.kepada, tanggal: b.tanggal, bank: b.ket, nominal: n })
  }
  return { cocok, total, beda }
}

export function lembarGabung(hasil, trx, opsi = {}) {
  const o = { ...GABUNG, ...opsi }
  const J = jenisDari(o.jenis)
  const tebal = v => ({ v, s: 1 })
  const banks = daftarBank(trx)
  const warna = warnaKeberangkatan(hasil)
  const milik = new Map()
  for (const h of hasil) for (const r of h.rows) milik.set(r.id, h.tgl)
  const serial = t => { const n = hariKe(t); return Number.isNaN(n) ? t : { v: n - SERI_1900, s: 2 } }

  // Sheet per bank, urut kemunculan. HPP (bila ada) memakai sheet sendiri per bank dengan warna keberangkatan yang sama.
  const sheetBank = (daftar, punya, kolom, awalan) => daftarBank(daftar).map(bank => {
    const rows = daftar.filter(r => r.bank === bank)
    const judul = rows[0]?.judulBank ? [[tebal(rows[0].judulBank)]] : []
    const baris = [...judul, [tebal('Tanggal'), tebal('Remark'), tebal(kolom), tebal('Kategori'), tebal('Nama')]]
    for (const r of rows) {
      const t = punya.get(r)
      baris.push([serial(r.tgl), r.ket, t != null && warna.has(t) ? { v: r.nominal, s: gayaWarna(warna.get(t)) } : r.nominal, r.kategori, r.nama])
    }
    const a = judul.length + 2
    baris.push([tebal('TOTAL'), tebal(`${rows.length} transaksi`), rows.length ? { rumus: `SUM(C${a}:C${rows.length + a - 1})`, v: rows.reduce((x, r) => x + r.nominal, 0), s: 4 } : { v: 0, s: 4 }, '', ''])
    return { nama: String(awalan ? (rows[0]?.sheet && !(trx || []).some(r => r.sheet === rows[0].sheet) ? rows[0].sheet : `${awalan} ${bank}`) : rows[0]?.sheet || `${J.nama} ${bank}`).slice(0, 31), baris, lebar: [12, Math.min(80, Math.max(12, ...rows.map(r => r.ket.length))), 16, 14, 30], beku: judul.length + 1 }
  })
  const punyaP = new Map((trx || []).map(r => [r, milik.get(r.id)]))
  const lembarBank = sheetBank(trx || [], punyaP, J.kolom, '')
  const adaHpp = Array.isArray(o.hpp) && o.hpp.length && hasil.some(h => h.hpp)
  const punyaH = new Map()
  if (adaHpp) for (const h of hasil) for (const r of h.hpp?.rows || []) punyaH.set(r, h.tgl)
  const lembarHpp = adaHpp ? sheetBank(o.hpp, punyaH, 'Debit', 'HPP') : []

  // Kotak per keberangkatan di kolom G dst. sheet bank pertama.
  if (lembarBank.length) {
    const kotak = []
    const kolomBank = banks.length > 1 ? [...banks, 'total'] : banks
    for (const h of hasil) {
      const w = warna.get(h.tgl)
      const label = w != null ? { v: tanggalNama(h.tgl), s: gayaWarna(w, true) } : tanggalNama(h.tgl)
      const perBank = kolomBank.map(b => (b === 'total' ? h.terkumpul : h.perBank[b] || '') || '')
      kotak.push(['', '', ...kolomBank.map(b => tebal(b))])
      kotak.push([label, 'total', ...perBank.map(v => (v === '' ? '' : { v, s: 3 }))])
      // Rata-rata, target, harga, dan diskon di kolom total (kolom terakhir), bukan di bawah bank pertama.
      const diTotal = v => [...kolomBank.slice(1).map(() => ''), v]
      kotak.push([h.pax, 'pax', ...diTotal(h.pax && h.terkumpul ? { v: Math.round(h.terkumpul / h.pax), s: 3 } : '')])
      if (h.status === 'cocok') {
        kotak.push([])
        kotak.push(['', 'total', ...diTotal({ v: h.target, s: 3 })])
        kotak.push(['', 'pax', ...diTotal({ v: h.harga, s: 3 })])
        kotak.push([])
        kotak.push(['', 'diskon', ...diTotal({ v: h.diskon, s: 3 })])
      } else {
        kotak.push(['', { v: STATUS[h.status], s: GAYA_TANDA }, keteranganStatus(h, o.hargaMin)])
      }
      kotak.push([])
    }
    const b0 = lembarBank[0].baris
    kotak.forEach((k, i) => {
      if (!k.length) return
      const baris = b0[i] || (b0[i] = [])
      while (baris.length < 6) baris.push('')
      baris.push(...k)
    })
    lembarBank[0].lebar.push(2, 18, 9, ...kolomBank.map(() => 16))
  }

  // Rekap.
  const grup = namaGrup(hasil)
  const kolomHpp = adaHpp ? [tebal('HPP'), tebal('HPP/pax'), tebal('Selisih/pax'), tebal('Status HPP')] : []
  const rekap = [[tebal('No'), tebal('Keberangkatan'), tebal('Grup'), tebal('Pax'), tebal('Harga/pax'), tebal('Target'), ...banks.map(b => tebal(b)), tebal('Terkumpul'), tebal('Diskon'), tebal('Status'), tebal('Keterangan'), ...kolomHpp]]
  hasil.forEach((h, i) => {
    const w = warna.get(h.tgl)
    const isiHpp = !adaHpp ? [] : !h.hpp ? ['', '', '', ''] : [h.hpp.total || '', h.hpp.total ? Math.round(h.hpp.perPax) : '', h.hpp.total ? Math.round((h.terkumpul - h.hpp.total) / h.pax) : '',
      h.hpp.status === 'cocok' ? 'cocok' : h.hpp.status === 'longgar' ? keteranganHpp(h, o) : { v: keteranganHpp(h, o), s: GAYA_TANDA }]
    rekap.push([i + 1, w != null ? { v: tanggalNama(h.tgl), s: gayaWarna(w, true) } : tanggalNama(h.tgl), grup.get(h.tgl) || '', h.pax, h.harga || '', h.target || '',
      ...banks.map(b => h.perBank[b] || ''), h.terkumpul || '', h.status === 'cocok' ? h.diskon : '',
      h.status === 'kurang' ? { v: STATUS.kurang, s: GAYA_TANDA } : STATUS[h.status], keteranganStatus(h, o.hargaMin), ...isiHpp])
  })
  const cocok = hasil.filter(h => h.status === 'cocok')
  const jml = k => cocok.reduce((s, h) => s + h[k], 0)
  rekap.push([tebal('TOTAL'), tebal(`${cocok.length} cocok dari ${hasil.length}`), '', { v: jml('pax'), s: 4 }, '', { v: jml('target'), s: 4 },
    ...banks.map(b => ({ v: cocok.reduce((s, h) => s + (h.perBank[b] || 0), 0), s: 4 })), { v: jml('terkumpul'), s: 4 }, { v: jml('diskon'), s: 4 }, '', '',
    ...(adaHpp ? [{ v: cocok.reduce((s, h) => s + (h.hpp?.total || 0), 0), s: 4 }, '', '', ''] : [])])
  const info = [[tebal('HASIL PENGGABUNGAN KEBERANGKATAN DAN MUTASI')],
    [o.acak
      ? `Harga per pax acak per keberangkatan antara ${rupiah(o.hargaMin)} dan ${rupiah(o.hargaAwal)} (berbeda dari keberangkatan sebelumnya dan sebulan), turun ${rupiah(o.langkah)} bila dana kurang; ${Number(o.diskonPax) ? `diskon ${rupiah(o.diskonPax)} per pax (ditambah sisa yang tidak tertutup transaksi, paling banyak sebesar itu lagi).` : 'tanpa diskon: transaksi dipilih yang jumlahnya pas pax x harga.'}`
      : `Harga per pax dicoba dari ${rupiah(o.hargaAwal)} turun ${rupiah(o.langkah)} sampai ${rupiah(o.hargaMin)}; ${Number(o.diskonPax) ? `diskon ${rupiah(o.diskonPax)} per pax (ditambah sisa yang tidak tertutup transaksi, paling banyak sebesar itu lagi).` : 'tanpa diskon: transaksi dipilih yang jumlahnya pas pax x harga.'}`],
    [`Transaksi dipakai dari ${o.rentangHari} hari sampai ${o.hariSebelum} hari sebelum keberangkatan; satu transaksi hanya untuk satu keberangkatan.`],
    ['Keberangkatan yang dananya tidak cukup tetap dicatat (TIDAK CUKUP) dan transaksinya ikut diwarnai, tidak dilanjutkan ke invoice.'],
    [`Warna sel ${J.kolom} di sheet bank = keberangkatan yang memakai transaksi itu (lihat kotak di kanan sheet bank pertama dan sheet Rekap).`]]
  if (adaHpp) info.push([`HPP: tiap keberangkatan cocok dicarikan transaksi HPP periode yang sama, HPP per pax ${rupiah(o.hppMin ?? PAX.hppMin)}–${rupiah(o.hppMaks ?? PAX.hppMaks)}, selisih pendapatan per pax (sesudah diskon) ${rupiah(o.selisih ?? PAX.selisih)}–${rupiah(o.selisihMaks ?? PAX.selisihMaks)}; nama HPP yang sama dengan nama pendapatan didahulukan. Warna sel Debit di sheet HPP = keberangkatannya.`])
  const cek = cekPendapatan(hasil, o.totalPendapatan, o.persenSampel)
  if (cek) info.push([cek.lebih ? { v: pesanPendapatan(cek, o.jenis), s: GAYA_TANDA } : pesanPendapatan(cek, o.jenis)])
  const dataInvoice = [KOLOM_INVOICE.map(tebal)]
  for (const inv of invoiceGabung(hasil)) {
    const berangkat = serial(inv.tanggal.split('-').reverse().join('/'))
    for (const b of inv.bayar) dataInvoice.push([inv.kepada, berangkat, inv.uraian, inv.pax, Number(inv.harga), Number(inv.diskon) || 0, serial(b.tanggal.split('-').reverse().join('/')), b.ket, Number(b.nominal)])
  }
  return [
    ...lembarBank,
    ...lembarHpp,
    { nama: 'Rekap', baris: rekap, lebar: [5, 20, 18, 7, 14, 16, ...banks.map(() => 16), 16, 13, 14, 70, ...(adaHpp ? [16, 14, 14, 60] : [])] },
    { nama: 'Info', baris: info, lebar: [120] },
    { nama: 'Data invoice', baris: dataInvoice, lebar: [22, 14, 30, 6, 14, 12, 14, 10, 16], beku: 1 },
  ]
}

// Susun keberangkatan per pax (tab Pendapatan dan HPP, tanpa rekap keberangkatan): dari mutasi pendapatan dan HPP
// hasil sampling, bentuk keberangkatan bulanan yang jumlahnya tepat pax x harga per pax.
// - pendapatan per pax hargaMin–hargaMaks (Rp29–35 juta), kelipatan kelipatanHarga (Rp500 ribu);
// - HPP per pax hppMin–hppMaks (Rp27–33 juta), kelipatan kelipatanHpp (Rp50.000);
// - pendapatan per pax paling sedikit HPP per pax + selisih (Rp2 juta); jumlah pax sama untuk keduanya;
// - transaksi dibayar sebelum bulan keberangkatan (atau, untuk pembayar yang sama di beberapa bulan, pelunasan s.d. tanggal 15 bulan itu dengan keberangkatan akhir bulan); satu transaksi hanya untuk satu keberangkatan;
// - paling banyak satu keberangkatan per bulan, paling sedikit paxMin (10) pax;
// - target persen (50%) dari pendapatan dan HPP laporan keuangan, dibagi ke bulan-bulan yang bisa dipakai supaya
//   sampel tersebar, tidak menumpuk di satu bulan.
// Jumlah dicari dengan subset sum per satuan (pendapatan Rp1.000, HPP Rp10.000); transaksi yang bukan kelipatan
// satuan itu tidak dipakai.
export const PAX = { hargaMin: 29_000_000, hargaMaks: 35_000_000, kelipatanHarga: 500_000, hppMin: 27_000_000, hppMaks: 33_000_000,
  kelipatanHpp: 50_000, selisih: 2_000_000, selisihMaks: 3_000_000, paxMin: 10, paxMaks: 0 /* tanpa batas (batas 45 pax dihapus 17 Des 2026: PT besar seperti PT Adam tidak bisa) */, diskonMaks: 5_000_000, kelipatanTotal: 100_000, paxGabung: 50, persen: 50, perBulan: 1 }
// Total pendapatan per keberangkatan (jumlah transfer yang dipakai = pax x harga - diskon) harus bulat kelipatan
// kelipatanTotal (bawaan Rp100 ribu, keputusan tim 17 Des 2026: bukan Rp1.156.377.000); 0 = bebas.
const stepTotal = a => Math.max(1_000, Number(a?.kelipatanTotal) || 0)
const totalBulat = (p, a) => !(Number(a?.kelipatanTotal) > 0) || Math.round(p) % Number(a.kelipatanTotal) === 0
export const bulanKe = t => { const m = String(t || '').match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/); return m ? +m[3] * 12 + (+m[2] - 1) : NaN }
export const namaBulan = i => `${BULAN[i % 12]} ${Math.floor(i / 12)}`

// dari[s] = indeks transaksi terakhir yang membentuk jumlah s (dalam satuan), untuk dirunut balik.
// Supaya cepat untuk data besar (ratusan transaksi, miliaran rupiah): satuan dipilih sebesar mungkin dari `satuan`
// selama masih mencakup >= 85% transaksi, dan hanya JANGKAU_MAKS transaksi terbesar yang dipakai.
const JANGKAU_MAKS = 60
// Tabel jangkauan yang baru dipakai (paling lama dibuang lebih dulu); ukurannya dibatasi supaya memori tetap kecil.
const TABEL_JANGKAU = new Map(), TABEL_JANGKAU_MAKS = 200
// luas: jumlah transaksi yang dipakai menyesuaikan ukuran tabel (paling banyak 400), untuk pencarian jumlah pas dari
// banyak transaksi kecil.
export function jangkauan(semua, satuan, batas, urut = (a, b) => b.nominal - a.nominal, luas = false) {
  const bulatRp = r => Math.round(r.nominal)
  const unit = satuan.find(u => semua.filter(r => bulatRp(r) % u === 0).length >= semua.length * 0.85) || satuan[satuan.length - 1]
  const maks = luas ? Math.max(JANGKAU_MAKS, Math.min(400, Math.floor(3e7 / Math.max(1, batas / unit)))) : JANGKAU_MAKS
  const pakai = semua.filter(r => bulatRp(r) % unit === 0 && r.nominal <= batas).sort(urut).slice(0, maks)
  const rows = pakai
  const w = rows.map(r => Math.round(r.nominal) / unit)
  const cap = Math.max(0, Math.min(w.reduce((s, x) => s + x, 0), Math.floor(batas / unit)))
  // Tabel hanya bergantung pada urutan bobot dan batas, jadi tabel yang sama dipakai ulang (penyusunan dari HPP
  // memanggil ini ratusan kali dengan kolam yang sama; PT Adam 2024 sebelumnya bermenit-menit).
  const kunci = `${cap}|${w.join(',')}`
  let tabel = TABEL_JANGKAU.get(kunci)
  if (tabel) { TABEL_JANGKAU.delete(kunci); TABEL_JANGKAU.set(kunci, tabel) }
  else {
    // Bitset 32 jumlah per kata: bit s = jumlah s terjangkau. Tiap transaksi i: terjangkau |= terjangkau << x; bit yang
    // baru menyala dicatat dari[s] = i (sama dengan isi satu per satu dari jumlah terbesar ke terkecil).
    const W = (cap >> 5) + 1, bit = new Uint32Array(W), dari = new Int16Array(cap + 1).fill(-1)
    bit[0] = 1
    let tinggi = 0
    w.forEach((x, i) => {
      const q = x >> 5, r = x & 31, atas = Math.min(cap, tinggi + x) >> 5
      for (let k = atas; k >= q; k--) {
        const v = r ? ((bit[k - q] << r) | (k - q > 0 ? bit[k - q - 1] >>> (32 - r) : 0)) : bit[k - q]
        let baru = (v & ~bit[k]) >>> 0
        if (!baru) continue
        if (k === W - 1 && (cap & 31) !== 31) baru &= (2 ** ((cap & 31) + 1) - 1)
        bit[k] |= baru
        while (baru) { const t = 31 - Math.clz32(baru & -baru); dari[k * 32 + t] = i; baru &= baru - 1 }
      }
      tinggi = Math.min(cap, tinggi + x)
    })
    tabel = { bit, dari }
    TABEL_JANGKAU.set(kunci, tabel)
    if (TABEL_JANGKAU.size > TABEL_JANGKAU_MAKS) TABEL_JANGKAU.delete(TABEL_JANGKAU.keys().next().value)
  }
  const { bit, dari } = tabel
  const bisa = s => (bit[s >> 5] >>> (s & 31)) & 1
  return {
    unit,
    // Jumlah terjangkau terbesar yang <= n (rupiah), atau -1.
    bawah: n => {
      let s = Math.min(cap, Math.floor(n / unit))
      if (s < 1) return -1
      let k = s >> 5, m = (s & 31) === 31 ? bit[k] : (bit[k] & (2 ** ((s & 31) + 1) - 1)) >>> 0
      while (!m && k > 0) m = bit[--k]
      if (!m) return -1
      s = k * 32 + 31 - Math.clz32(m)
      return s < 1 ? -1 : s * unit
    },
    ada: n => { const s = n / unit; return Number.isInteger(s) && s > 0 && s <= cap && bisa(s) === 1 },
    ambil: n => { const hasil = []; let s = n / unit; while (s > 0) { const i = dari[s]; hasil.push(pakai[i]); s -= w[i] } return hasil },
  }
}

// HPP per nama (agen/vendor) untuk versi 2: nama di transaksi menentukan jenisnya. Agen umroh (mis. Sugianto) memakai
// harga HPP umroh, vendor hotel (mis. Tom Valasindo) harga hotel, maskapai/kategori tiket (mis. Garuda) harga tiket.
// Jenis bawaan ditebak dari kategori/nama/keterangan; tim bisa menggantinya per nama di layar.
export const JENIS_PAX = { umroh: 'Umroh', hotel: 'Hotel', tiket: 'Tiket', gabungan: 'Tiket + Hotel' }
// Rentang HPP per pax keberangkatan menurut jenis HPP-nya (null = aturan umroh). Pendapatan selalu aturan umroh.
// "gabungan" = HPP dari satu vendor tiket ditambah satu vendor hotel: rentangnya jumlah keduanya.
export function rentangHpp(jenis, aturan = {}) {
  const a = j => angkaAturan(PAX_JENIS[j], aturan[j])
  if (jenis === 'gabungan') { const t = a('tiket'), h = a('hotel'); return { hppMin: t.hppMin + h.hppMin, hppMaks: t.hppMaks + h.hppMaks, kelipatanHpp: Math.min(t.kelipatanHpp, h.kelipatanHpp) } }
  return PAX_JENIS[jenis] ? a(jenis) : null
}
const RX_TIKET = /\b(tiket|ticket|tkt|pesawat|lion|oman|flight|airlines?|airways|maskapai|aviasi|aviation|garuda|lion ?air|citilink|batik ?air|super ?air ?jet|sriwijaya|saudia|emirates|qatar|etihad|air ?asia|oman ?air|turkish|scoot|flynas)\b/i
const RX_UMROH = /\b(umr[ao]h?|haji|travel|tour|wisata|tours)\b/i
// Jenis "hotel" mencakup land arrangement (LA): hotel, visa, bus, katering, sering dibayar lewat money changer.
const RX_HOTEL = /\b(valuta|valas|money ?changer|land ?arrangement|la umroh|visa|hotel|hotels|resort|penginapan|akomodasi|rooms?|hilton|marriott|movenpick|swissotel|pullman|novotel|sheraton|hyatt|fairmont|anjum|zamzam|elaf)\b/i
export const jenisSimpan = v => v === 'tikethotel' ? 'umroh' : v // pilihan lama "Tiket & Hotel" (sudah dihapus)
// Kunci nama dipakai ribuan kali per penyusunan; hasil per teks nama disimpan.
const KUNCI_NAMA = new Map()
const kunciNamaPax = r => {
  const n = String(r?.nama || '')
  let k = KUNCI_NAMA.get(n)
  if (k === undefined) {
    // Nomor urut di depan ("45 SAGITA", "09 AHMAD Z.Z") dan ekor template bank ("... Transfer Fee top up ...") dibuang
    // supaya nama yang sama tergabung (PT Adam 2025, 18 Des 2026).
    const bersih = n.replace(/^\s*\d{1,3}\s+(?=[A-Za-z])/, '').replace(/\s+Transfer\s+Fee\b.*$/i, '')
    k = bersih.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\b(pt|cv)\b/g, ' ').replace(/\s+/g, ' ').trim() || '(tanpa nama)'
    if (KUNCI_NAMA.size > 20000) KUNCI_NAMA.clear()
    KUNCI_NAMA.set(n, k)
  }
  return k
}
export function tebakJenis(r) {
  const t = `${r?.kategori || ''} ${r?.nama || ''} ${r?.ket || ''}`
  const tk = RX_TIKET.test(t), ht = RX_HOTEL.test(t)
  // Vendor yang menjual tiket dan hotel sekaligus = paket, diperlakukan seperti agen umroh.
  return tk && ht ? 'umroh' : tk ? 'tiket' : ht ? 'hotel' : 'umroh'
}
// Daftar nama HPP: { kunci, nama, n, total, jenis, cek } urut dari total terbesar. namaJenis = pilihan tim { kunci: jenis }
// ('abaikan' = tidak dipakai). cek = jenisnya hanya tebakan bawaan (tidak ada petunjuk tiket/hotel/umroh), perlu dicek
// dulu PT/nama itu untuk apa.
export function namaHpp(hpp, namaJenis = {}) {
  const g = new Map()
  for (const r of hpp || []) {
    const k = kunciNamaPax(r)
    const x = g.get(k) || { kunci: k, nama: String(r.nama || '').trim() || '(tanpa nama)', n: 0, total: 0, tebak: {} }
    x.n++; x.total += r.nominal; const t = tebakJenis(r); x.tebak[t] = (x.tebak[t] || 0) + 1
    if (t !== 'umroh' || RX_UMROH.test(`${r.kategori || ''} ${r.nama || ''} ${r.ket || ''}`)) x.petunjuk = true
    g.set(k, x)
  }
  return [...g.values()].map(({ tebak, petunjuk, ...x }) => ({ ...x, jenis: jenisSimpan(namaJenis[x.kunci]) || Object.entries(tebak).sort((a, b) => b[1] - a[1])[0][0], cek: !namaJenis[x.kunci] && !petunjuk }))
    .sort((a, b) => b.total - a.total)
}
// Aturan bawaan tiket dan hotel: batas minimal dari tim (tiket Rp15 juta, hotel Rp12 juta per pax); sisanya diisi di layar.
// Aturan bawaan per jenis (permintaan tim 10 Des 2026): HPP tiket mulai Rp15 jt, hotel mulai Rp12 jt; pendapatan
// tiket Rp17-18 jt, hotel Rp16-17 jt per pax. HPP tertinggi = pendapatan tertinggi dikurangi selisih minimal.
export const PAX_JENIS = {
  hotel: { hargaMin: 16_000_000, hargaMaks: 17_000_000, kelipatanHarga: 1_000_000, hppMin: 12_000_000, hppMaks: 15_000_000, kelipatanHpp: 50_000, selisih: 2_000_000 },
  tiket: { hargaMin: 17_000_000, hargaMaks: 18_000_000, kelipatanHarga: 1_000_000, hppMin: 15_000_000, hppMaks: 16_000_000, kelipatanHpp: 50_000, selisih: 2_000_000 },
}
const angkaAturan = (dasar, isian = {}) => Object.fromEntries(Object.keys(dasar).map(k => [k, isian[k] === '' || isian[k] == null || Number.isNaN(Number(isian[k])) ? dasar[k] : Number(isian[k])]))

// pendapatan, hpp: [{ tgl 'dd/mm/yyyy', nominal, ... }]. opsi: PAX + totalPendapatan, totalHpp (laporan keuangan),
// paxTetap { [bulanKe]: pax } untuk mengunci jumlah pax bulan tertentu (0 = bulan itu tidak dipakai).
// Pembayar yang sama di beberapa bulan (DP, cicilan, pelunasan) masuk ke satu keberangkatan: transaksinya disatukan
// jadi satu unit bertanggal pembayaran terakhir. Nama kosong, dan nama dengan banyak transaksi (agen/lembaga yang
// membayar untuk banyak jamaah), tidak disatukan.
const SATU_NAMA_MAKS = 6
const HARI_AWAL = 15
const hariBulan = t => Number(String(t || '').split('/')[0]) || 0
// Nama dianggap sama juga bila terpotong (awalan minimal 6 huruf, mis. "SITI AMINAH BIN" dan "SITI AMINAH BINTI
// ABDUL") atau kata-katanya termuat di nama lain (minimal dua kata, mis. "SITI AMINAH" di "SITI AMINAH DP UMROH").
// Kata keterangan pembayaran (DP, cicilan, pelunasan, umroh, ...) dibuang dulu supaya "ROIS MAHFUD DP" dan
// "ROIS MAHFUD Pelunasan" terbaca satu nama.
const KATA_BAYAR = /\b(setor|setoran|an|dp|uang muka|cicilan|cicil|angsuran|pelunasan|lunas|pelunasn|sisa|bayar|byr|pembayaran|tf|trf|transfer|umroh|umrah|paket|pkt|tiket|plus|pax|jamaah)\b/g
const kunciPembayar = r => { const k = kunciNamaPax(r); if (k === '(tanpa nama)') return k; const b = k.replace(KATA_BAYAR, ' ').replace(/\s+/g, ' ').trim(); return b || k }
function kelompokNamaMirip(rows) {
  const kunci = [...new Set(rows.map(kunciPembayar).filter(k => k !== '(tanpa nama)'))]
  const induk = new Map(kunci.map(k => [k, k]))
  const akar = k => { while (induk.get(k) !== k) k = induk.get(k); return k }
  const kata = new Map(kunci.map(k => [k, new Set(k.split(' '))]))
  for (const a of kunci) for (const b of kunci) {
    if (a === b || a.length > b.length) continue
    const awalan = a.length >= 6 && b.startsWith(a)
    const termuat = kata.get(a).size >= 2 && [...kata.get(a)].every(w => kata.get(b).has(w))
    // Spasi berbeda antarbank: "DONY KHALED IR MTM" = "DONYKHALEDIR MTM".
    // "FANDI AHMAD Z Z" = "FANDI AHMAD ZZ IDR": tanpa spasi yang satu awalan yang lain (minimal 10 huruf).
    const rapat = (a.replace(/ /g, '') === b.replace(/ /g, '') && a.replace(/ /g, '').length >= 6) || (a.replace(/ /g, '').length >= 10 && b.replace(/ /g, '').startsWith(a.replace(/ /g, '')))
    if (awalan || termuat || rapat) { const x = akar(b), y = akar(a); if (x !== y) induk.set(y, x) }
  }
  return r => { const k = kunciPembayar(r); return k === '(tanpa nama)' ? k : akar(k) }
}
// maks: batas transaksi per nama (bawaan SATU_NAMA_MAKS); alur dari HPP memakai Infinity supaya nama yang sama
// tidak pernah terpecah ke keberangkatan berbeda.
// jendela (bulan): pembayaran satu nama yang terentang lebih lama dipecah per rentang itu (mis. agen yang membayar
// sepanjang tahun), supaya tetap bisa dipakai beberapa keberangkatan.
// Jamaah perorangan selalu utuh satu keberangkatan; yang dipecah per jendela hanya vendor/badan usaha (agen, PT).
// Nama rekening PT tanpa spasi ("PTKRISMAMAKK") tidak pernah perorangan walau kategori di Excel tertulis perorangan.
export const perorangan = rows => rows.every(r => !/^PT[A-Z]{4}/i.test(String(r.nama || '').trim()) && (/perorangan/i.test(r.kategori || '') || (!r.kategori && !/\b(PT|CV)\b/i.test(r.nama || ''))))
export function satukanNama(rows, maks = SATU_NAMA_MAKS, jendela = Infinity, ptLepas = true) {
  const g = new Map(), lepas = [], kunciDari = kelompokNamaMirip(rows)
  // r.kelompok memisah pembayaran satu nama per potongan keberangkatan (nama besar yang HPP-nya dipotong).
  // Pembayaran nama yang HPP-nya dipotong (r.kelompok) dan transfer dari rekening PT sendiri ("PTKRISMAMAKK") dipakai per
  // transaksi: digabung utuh jumlahnya terlalu besar untuk keberangkatan mana pun.
  for (const r of rows) { const k0 = kunciDari(r); if (k0 === '(tanpa nama)' || r.kelompok || ptLepas && /^PT[A-Z]{4}/i.test(String(r.nama || '').trim())) lepas.push(r); else g.set(k0, [...(g.get(k0) || []), r]) }
  if (jendela < Infinity) for (const [k, isi] of [...g]) {
    if (perorangan(isi)) continue
    g.delete(k); isi.sort((a, b) => hariKe(a.tgl) - hariKe(b.tgl))
    let n = 0, awal = null
    for (const r of isi) { if (!awal || bulanKe(r.tgl) - bulanKe(awal.tgl) >= jendela) { awal = r; n++ } g.set(`${k}#${n}`, [...(g.get(`${k}#${n}`) || []), r]) }
  }
  for (const isi of g.values()) {
    if (isi.length < 2 || isi.length > maks) { lepas.push(...isi); continue }
    const akhir = isi.reduce((a, r) => (hariKe(r.tgl) > hariKe(a.tgl) ? r : a))
    lepas.push({ ...akhir, nominal: isi.reduce((t, r) => t + r.nominal, 0), isi })
  }
  return lepas
}
// HPP satu nama disatukan supaya di Versi 2 dipakai utuh (permintaan tim 17 Des 2026): di Excel semua baris satu unit
// sewarna, atau tanpa warna bila tidak terpakai, tidak sebagian dan tidak berselang-seling.
// - 2–9 mutasi: satu unit (jumlah, tanggal pembayaran terakhir).
// - 10 mutasi atau lebih yang tidak bisa dibuat blok (susunBlokNama): tiga blok urut tanggal, kira-kira sama rata.
// Nama yang mirip ikut nama itu. Tanpa nama dan rekening PT tidak disatukan. Id unit "s<n>"; bukaSatuan mengembalikan
// baris aslinya.
// Kode bank SWIFT ("BMRIIDJA", "D CENAIDJA") bukan nama orang: transfer ke bank lain yang namanya tidak terbaca.
// Bukan nama orang: tanpa nama, kode transfer ATM ("ATMB CREDT"). Kode bank SWIFT ("BMRIIDJA", "D CENAIDJA") dan
// rekening PT ("PTKRISMAMAKK") juga bukan nama, tetapi transfernya tidak digabung (penerima berbeda-beda).
// "BSI 10 K" (Trf Bersama to BSI) juga bukan nama: hanya nama bank dan nomor.
// Nama semu lain (17 Des 2026): sesudah kata sistem/bank dan angka dibuang tidak tersisa kata 3 huruf, mis. "IDR",
// "PELUNASAN K", "PRMA TRANSF", "MFDT\BNK INTERNASIONAL", "873551 Transfer Fee ...", "HOUSE CHEQUE DEPOSIT D".
const KATA_SEMU = new Set(['K', 'D', 'IDR', 'PRMA', 'TRANSF', 'TRANSFER', 'TRF', 'FEE', 'MFDT', 'BNK', 'BANK', 'INTERNASIONAL', 'HOUSE', 'CHEQUE', 'DEPOSIT', 'SETORAN', 'TUNAI', 'KLIRING', 'LAINNYA', 'PELUNASAN', 'DP', 'UMROH', 'UMRAH', 'BYR', 'BAYAR', 'CREDT', 'CREDIT', 'ATMB'])
// Aturan kata semu hanya untuk HPP: di pendapatan PT Adam menggabungkannya per bulan menurunkan sampel 14,8 M -> 10,9 M.
const semuNama = (n, hpp = false) => /^\(?\s*tanpa\s*nama/i.test(n) || /^ATM\w*\s+(CRE?DI?T|TRF|TRANSFER)\b/i.test(n) || /^(BSI|BCA|BRI|BNI|BTN|MANDIRI|MUAMALAT|BANK)(\s+\d+)?(\s+K)?$/i.test(n)
  || ((hpp || globalThis.__SEMU === 'on') && !n.toUpperCase().split(/[^A-Z0-9]+/).some(w => w.length >= 3 && !/\d/.test(w) && !KATA_SEMU.has(w)))
const kodeLepas = n => /^PT[A-Z]{4}/i.test(n) || /^(D\s+)?[A-Z]{4}ID[A-Z0-9]{2}\b/.test(n)
const tanpaNama = r => { const n = String(r.nama || '').trim(); return semuNama(n, true) || kodeLepas(n) }
// Kelompok per nama (nama mirip digabung); tanpa nama dan transfer dari rekening PT sendiri (r.sendiri) digabung per
// bulan; kode bank dan rekening PT tidak digabung (lepas).
function kelompokHpp(rows, hpp = true) {
  const kunciDari = kelompokNamaMirip(rows), g = new Map(), lepas = []
  for (const r of rows) {
    const n = String(r.nama || '').trim(), k = kunciDari(r)
    if (kodeLepas(n)) lepas.push(r)
    // Transfer dari rekening PT sendiri digabung per bulan (17 Des 2026); satu unit untuk setahun terlalu besar.
    else if (r.sendiri) g.set(`#sendiri ${bulanKe(r.tgl)}`, [...(g.get(`#sendiri ${bulanKe(r.tgl)}`) || []), r])
    else if (k === '(tanpa nama)' || semuNama(n, hpp)) g.set(`#tanpa nama ${bulanKe(r.tgl)}`, [...(g.get(`#tanpa nama ${bulanKe(r.tgl)}`) || []), r])
    else g.set(k, [...(g.get(k) || []), r])
  }
  for (const [k, isi] of g) g.set(k, [...isi].sort((x, y) => hariKe(x.tgl) - hariKe(y.tgl)))
  return { g, lepas }
}
export function satukanHpp(H) {
  const { g, lepas } = kelompokHpp((H || []).filter(r => r.nominal > 0))
  const hasil = [...lepas]
  let n = 0
  const unit = isi => (isi.length < 2 ? isi[0] : { ...isi[isi.length - 1], nominal: isi.reduce((t, r) => t + r.nominal, 0), isi, id: `s${n++}` })
  for (const isi0 of g.values()) {
    // Satu transfer yang sendirian sudah di atas batas keberangkatan (Rp2 M) berdiri sendiri; transfer lain nama itu
    // tidak ditumpuk ke situ (Koperasi Amphuri Rp3,18 M tidak ditambah Rp110 jt, Rp17,5 jt, Rp50,8 jt).
    const besar = isi0.filter(r => lewatBatas(r.nominal, 0)), isi = isi0.filter(r => !lewatBatas(r.nominal, 0))
    hasil.push(...besar)
    if (!isi.length) continue
    if (isi.length < 10) { hasil.push(unit(isi)); continue }
    const total = isi.reduce((t, r) => t + r.nominal, 0)
    let pilih = 0, potongan = [], jalan = 0
    for (const b of [...new Set(isi.map(r => bulanKe(r.tgl)))]) {
      const rb = isi.filter(r => bulanKe(r.tgl) === b)
      potongan.push(...rb); jalan += rb.reduce((t, r) => t + r.nominal, 0)
      if (pilih < 2 && jalan >= total * (pilih + 1) / 3) { hasil.push(unit(potongan)); potongan = []; pilih++ }
    }
    if (potongan.length) hasil.push(unit(potongan))
  }
  return hasil
}

// Pendapatan pas pax x harga untuk HPP T (dipakai utuh), dari pembayaran sampai bulan akhir yang belum terpakai: yang
// memenuhi utamakan (mis. nama yang sama) dulu, lalu semua. HPP per pax dan selisih harga dalam aturan o; pax
// terbanyak dulu. null bila tidak ada.
function pendapatanPas(P, T, akhir, o, terpakai, utamakan = () => false) {
  const semua = P.filter(r => !terpakai.has(r) && bulanKe(r.tgl) <= akhir)
  const jumlah = rs => rs.reduce((t, r) => t + r.nominal, 0)
  // Pembayaran 3 lalu 6 bulan terakhir sebelum berangkat dulu, yang terbaru di depan (keputusan tim 17 Des 2026: pembayaran
  // terakhir dekat dengan keberangkatan, bukan pembayaran April untuk keberangkatan September); baru bila tidak pas,
  // semua pembayaran sampai bulan itu seperti sebelumnya. Nama yang sama tetap didahulukan.
  const dekat = (rs, b) => rs.filter(r => bulanKe(r.tgl) >= akhir - b + 1)
  const terbaru = (a, b) => hariKe(b.tgl) - hariKe(a.tgl) || b.nominal - a.nominal
  const sama = semua.filter(utamakan)
  for (const [kolam, urut] of [[dekat(sama, 3), terbaru], [dekat(sama, 6), terbaru], [sama, undefined], [dekat(semua, 3), terbaru], [dekat(semua, 6), terbaru], [semua, undefined]]) {
    if (!kolam.length) continue
    const j = jangkauan(kolam, [1000], Math.min(jumlah(kolam), T * 1.2), urut, true)
    for (let n = Math.floor(T / o.hppMin); n >= Math.max(1, o.paxMin, Math.ceil(T / o.hppMaks)); n--) {
      for (let h = Math.floor(o.hargaMaks / o.kelipatanHarga) * o.kelipatanHarga; h >= o.hargaMin; h -= o.kelipatanHarga) {
        const sel = h - T / n
        if (sel < o.selisih || sel > (o.selisihMaks || Infinity) || !j.ada(n * h)) continue
        return { n, h, rows: j.ambil(n * h) }
      }
    }
  }
  return null
}

// Sisa sesudah susun (permintaan tim 17 Des 2026: baris putih dipakai juga bila pendapatannya ada): tiap HPP/unit nama
// yang belum terpakai, urut tanggal, dicarikan pendapatan pas dari sisa pendapatan sampai bulannya (nama yang sama
// dulu); HPP dipakai utuh. Keluaran seperti susunNamaSama.
export function susunSisaUtuh(pendapatan, hpp, opsi = {}) {
  const o = Object.fromEntries(Object.keys(PAX).map(k => [k, opsi[k] === '' || opsi[k] == null || Number.isNaN(Number(opsi[k])) ? PAX[k] : Number(opsi[k])]))
  const P = (pendapatan || []).filter(r => r.nominal > 0 && Number.isFinite(bulanKe(r.tgl)))
  const kunciP = kelompokNamaMirip([...P, ...(hpp || [])])
  const terpakai = new Set(), hasil = []
  const desemberLewat = r => { const [d, m] = String(r.tgl).split('/').map(Number); return m === 12 && d > (opsi.akhirDesember ?? 15) }
  for (const x of (hpp || []).filter(r => r.nominal > 0 && !desemberLewat(r)).sort((a, b) => hariKe(a.tgl) - hariKe(b.tgl))) {
    const nama = kunciP(x)
    const c = pendapatanPas(P, x.nominal, bulanKe(x.tgl), o, terpakai, r => nama !== '(tanpa nama)' && kunciP(r) === nama)
    if (!c) continue
    c.rows.forEach(r => terpakai.add(r))
    const rows = [...c.rows].sort((a, b) => hariKe(a.tgl) - hariKe(b.tgl)), bulan = bulanKe(x.tgl) + 1, isi = x.isi || [x]
    const sendiri = rows.filter(r => r.sendiri)
    hasil.push({ bulan, kunci: `sisa-${hasil.length}`, nama: namaBulan(bulan), jenis: 'umroh', agen: `${x.nama || '(tanpa nama)'} (sisa)`, namaSama: true,
      pax: c.n, harga: c.h, hppPax: Math.round(x.nominal / c.n), totalPendapatan: c.n * c.h, totalHpp: x.nominal, pendapatan: rows, hpp: [x],
      catatan: ['disusun dari HPP dan pendapatan sisa',
        sendiri.length ? `memakai ${sendiri.length} transfer dari rekening PT sendiri (${rupiah(sendiri.reduce((t, r) => t + r.nominal, 0))})` : '',
        isi.length > 1 ? `HPP ${isi.length} mutasi nama itu` : ''].filter(Boolean).join('; ') })
  }
  return hasil
}

// Nama dengan 10 mutasi HPP atau lebih (mis. FANDI 73 mutasi) jadi 2–3 keberangkatan berurutan (contoh tim 17 Des 2026:
// Jan–Mar kuning, Apr–Sep oranye, Okt–Nov biru): mutasi diurutkan tanggal dan dipotong di batas bulan, tiap blok
// dipakai utuh. Pendapatan tiap blok pas pax x harga dari pembayaran sampai bulan terakhir blok (nama itu dulu, lalu
// nama lain), yang terpakai blok sebelumnya tidak dipakai lagi. Pembagian yang dipilih: semua bloknya dapat pendapatan,
// tiga blok dulu lalu dua lalu satu, serata mungkin. Keluaran seperti susunNamaSama, ditambah blokNama
// (nama yang semua mutasinya sudah dipakai).
export function susunBlokNama(pendapatan, hpp, opsi = {}) {
  const o = Object.fromEntries(Object.keys(PAX).map(k => [k, opsi[k] === '' || opsi[k] == null || Number.isNaN(Number(opsi[k])) ? PAX[k] : Number(opsi[k])]))
  const P = (pendapatan || []).filter(r => r.nominal > 0 && Number.isFinite(bulanKe(r.tgl)))
  const { g } = kelompokHpp((hpp || []).filter(r => r.nominal > 0 && Number.isFinite(bulanKe(r.tgl))))
  const kunciP = kelompokNamaMirip([...P, ...[...g.values()].flat()])
  const jumlah = rs => rs.reduce((t, r) => t + r.nominal, 0)
  const hasil = [], pakai = new Set(), blokNama = []
  const cari = (T, akhir, nama, terpakai) => pendapatanPas(P, T, akhir, o, terpakai, r => kunciP(r) === nama)
  for (const [nama, isi] of [...g].filter(([k, x]) => x.length >= 10 && !k.startsWith('#')).sort((x, y) => jumlah(y[1]) - jumlah(x[1]))) {
    const perBulan = [...new Set(isi.map(r => bulanKe(r.tgl)))].map(b => isi.filter(r => bulanKe(r.tgl) === b))
    // Blok diisi berurutan bulan demi bulan sampai paling banyak maksKeberangkatan (bawaan Rp1 M, permintaan tim 17 Des
    // 2026: FANDI Jan–Jun 105 pax terlalu besar), lalu blok berikutnya. Bulan yang sendirian sudah di atas batas jadi
    // satu blok. Blok yang tidak dapat pendapatan digabung ke blok berikutnya; sisa yang tetap tidak dapat dilewati.
    const maksK = Number(opsi.maksKeberangkatan) || 1e9
    const kasar = []
    for (const rb of perBulan) {
      const akhir = kasar[kasar.length - 1]
      if (akhir && jumlah(akhir) + jumlah(rb) <= maksK) akhir.push(...rb)
      else kasar.push([...rb])
    }
    const terpakai = new Set(pakai), pilih = []
    let tunda = []
    for (const rs0 of kasar) {
      const rs = [...tunda, ...rs0]
      const c = cari(jumlah(rs), bulanKe(rs[rs.length - 1].tgl), nama, terpakai)
      if (!c) { tunda = rs; continue }
      c.rows.forEach(r => terpakai.add(r)); pilih.push({ ...c, hpp: rs }); tunda = []
    }
    if (!pilih.length) continue
    blokNama.push(nama)
    for (const d of pilih) {
      d.rows.forEach(r => pakai.add(r))
      const rows = [...d.rows].sort((a, b) => hariKe(a.tgl) - hariKe(b.tgl)), T = jumlah(d.hpp)
      const awal = bulanKe(d.hpp[0].tgl), akhir = bulanKe(d.hpp[d.hpp.length - 1].tgl), bulan = akhir + 1
      const sendiri = rows.filter(r => r.sendiri)
      hasil.push({ bulan, kunci: `blok-${hasil.length}`, nama: namaBulan(bulan), jenis: 'umroh', agen: `${d.hpp[0].nama} (${awal === akhir ? namaBulan(awal) : `${namaBulan(awal)}–${namaBulan(akhir)}`})`, namaSama: true,
        pax: d.n, harga: d.h, hppPax: Math.round(T / d.n), totalPendapatan: d.n * d.h, totalHpp: T, pendapatan: rows, hpp: d.hpp,
        catatan: [`HPP ${d.hpp.length} mutasi berurutan ${d.hpp[0].tgl}–${d.hpp[d.hpp.length - 1].tgl}`,
          sendiri.length ? `memakai ${sendiri.length} transfer dari rekening PT sendiri (${rupiah(jumlah(sendiri))})` : '',
          rows.some(r => kunciP(r) !== nama) ? 'pendapatan dari nama lain' : ''].filter(Boolean).join('; ') })
    }
  }
  return Object.assign(hasil, { blokNama, kunciHpp: kelompokNamaMirip((hpp || []).filter(r => r.nominal > 0)) })
}
const buka = r => (r.isi ? r.isi.flatMap(buka) : [r])
// Penanda baris terpakai per id, bukan per objek: keberangkatan menyimpan salinan baris atau baris isi unit nama,
// sehingga pembanding objek menganggap baris yang sudah dipakai belum terpakai dan memakainya lagi di keberangkatan
// lain (PT Adam, 17 Des 2026: HERU, EDDI, HEMA, AT TIQNU terhitung ganda).
const idR = r => r.id ?? `${r.tgl}|${r.nominal}|${r.ket || ''}`
class Terpakai {
  constructor(rows = []) { this.s = new Set(); for (const r of rows) this.add(r) }
  add(r) { this.s.add(idR(r)); for (const x of buka(r)) this.s.add(idR(x)); return this }
  has(r) { return this.s.has(idR(r)) || buka(r).some(x => this.s.has(idR(x))) }
}
export function bukaSatuan(hasil) {
  for (const k of hasil?.keberangkatan || hasil || []) for (const j of ['hpp', 'pendapatan']) if (k[j]?.some(r => r.isi)) k[j] = k[j].flatMap(buka).sort((x, y) => hariKe(x.tgl) - hariKe(y.tgl))
  return hasil
}
// Pendapatan satu nama dipakai utuh di satu keberangkatan (permintaan tim 17 Des 2026, contoh HERU SISWANTO 250 jt + 481 jt
// terpecah dua warna): nama dengan paling banyak 12 pembayaran satu unit, lebih banyak per bulan; tanpa nama ("(tanpa
// nama)", "ATMB CREDT") per bulan. Transfer dari rekening PT sendiri per bulan; kode bank tidak digabung. Id unit "p<n>".
export function satukanPendapatan(P) {
  const { g, lepas } = kelompokHpp((P || []).filter(r => r.nominal > 0 && Number.isFinite(bulanKe(r.tgl))), false)
  const hasil = [...lepas]
  let n = 0
  const unit = isi => (isi.length < 2 ? isi[0] : { ...isi[isi.length - 1], nominal: isi.reduce((t, r) => t + r.nominal, 0), isi, id: `p${n++}` })
  for (const isi of g.values()) {
    if (isi.length <= 12) { hasil.push(unit(isi)); continue }
    for (const b of [...new Set(isi.map(r => bulanKe(r.tgl)))]) hasil.push(unit(isi.filter(r => bulanKe(r.tgl) === b)))
  }
  return hasil
}

// Semua jumlah (kelipatan Rp1.000, paling besar batas) yang bisa dibentuk dari sebagian transaksi: bitset tanpa batas
// banyak transaksi (berbeda dengan jangkauan, yang hanya memakai transaksi terbesar). Hasil { ada(n) }.
function jumlahTerjangkau(rows, batas) {
  const cap = Math.floor(batas / 1000), W = (cap >> 5) + 1, bit = new Uint32Array(W)
  bit[0] = 1
  let tinggi = 0
  for (const r of rows) {
    const x = Math.round(r.nominal) % 1000 === 0 ? Math.round(r.nominal) / 1000 : 0
    if (!x || x > cap) continue
    const q = x >> 5, sh = x & 31, atas = Math.min(cap, tinggi + x) >> 5
    for (let k = atas; k >= q; k--) {
      const v = sh ? ((bit[k - q] << sh) | (k - q > 0 ? bit[k - q - 1] >>> (32 - sh) : 0)) : bit[k - q]
      bit[k] |= v
    }
    tinggi = Math.min(cap, tinggi + x)
  }
  return { ada: n => { const s = n / 1000; return Number.isInteger(s) && s > 0 && s <= cap && ((bit[s >> 5] >>> (s & 31)) & 1) === 1 } }
}
// Saran jamaah Versi 2 (aturan susun per pax, 17 Des 2026): per keberangkatan, jumlah pax (paxMin..paxMaks) yang punya
// pendapatan pas pax x harga dan HPP pas pax x HPP per pax (selisih dalam aturan), dari transaksi yang boleh untuk
// bulan itu (dibayar sebelumnya, pelunasan satu nama s.d. tgl HARI_AWAL) dan tidak dipakai keberangkatan lain.
// Jumlah pax hasil susun selalu termasuk. Hasil per keberangkatan { bisa, danaP, danaH } atau null (tanpa bulan).
export function saranPaxSusun(pendapatan, hpp, keberangkatan, opsi = {}) {
  const o = Object.fromEntries(Object.keys(PAX).map(k => [k, opsi[k] === '' || opsi[k] == null || Number.isNaN(Number(opsi[k])) ? PAX[k] : Number(opsi[k])]))
  const hanyaHpp = !!opsi.hanyaHpp
  const P = hanyaHpp ? [] : satukanNama((pendapatan || []).filter(r => r.nominal > 0 && !Number.isNaN(bulanKe(r.tgl))))
  const H = (hpp || []).filter(r => r.nominal > 0 && !Number.isNaN(bulanKe(r.tgl)))
  const boleh = (r, b) => { const x = bulanKe(r.tgl); return x < b || (!!r.isi && x === b && hariBulan(r.tgl) <= HARI_AWAL) }
  const grid = (lo, hi, step) => { const l = []; for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) l.push(v); return l }
  const gH = grid(o.hargaMin, o.hargaMaks, o.kelipatanHarga), gK = grid(o.hppMin, o.hppMaks, o.kelipatanHpp)
  const ks = keberangkatan || []
  return ks.map((k, i) => {
    const b = k.bulan
    if (!Number.isFinite(b)) return null
    const lainP = new Set(ks.flatMap((x, j) => (j === i ? [] : x.pendapatan || [])).map(r => r.id))
    const lainH = new Set(ks.flatMap((x, j) => (j === i ? [] : x.hpp || [])).map(r => r.id))
    const poolP = P.filter(r => boleh(r, b) && !(r.isi || [r]).some(x => lainP.has(x.id)))
    const poolH = H.filter(r => boleh(r, b) && !lainH.has(r.id))
    const danaP = poolP.reduce((t, r) => t + r.nominal, 0), danaH = poolH.reduce((t, r) => t + r.nominal, 0)
    const maks = o.paxMaks || 120
    const jp = hanyaHpp ? null : jumlahTerjangkau(poolP, maks * o.hargaMaks), jh = jumlahTerjangkau(poolH, maks * o.hppMaks)
    const bisa = []
    for (let n = Math.max(1, o.paxMin); n <= maks; n++) {
      const kk = gK.filter(x => jh.ada(n * x))
      if (!kk.length) continue
      if (hanyaHpp || gH.some(h => jp.ada(n * h) && kk.some(x => x <= h - o.selisih && h - x <= (o.selisihMaks || Infinity)))) bisa.push(n)
    }
    if (k.pax && !bisa.includes(k.pax)) bisa.push(k.pax)
    return { bisa: bisa.sort((x, y) => x - y), danaP, danaH }
  })
}

// Keberangkatan dari nama yang sama di pendapatan dan HPP (permintaan tim 17 Des 2026): satu mutasi HPP nama itu =
// pax x HPP per pax (rentang dan kelipatan aturan), lalu pendapatan nama itu yang masuk pada/sesudah tanggal HPP
// (setelah periode bulan untuk nama dengan banyak mutasi HPP, lihat (1) di bawah)
// berjumlah pas pax x harga (selisih dalam aturan). HPP dulu, pendapatan sesudahnya; bulan keberangkatan = bulan
// sesudah pendapatan terakhir. Nama dibandingkan dari dua kata pertamanya (>= 3 huruf). Tiap transaksi sekali pakai.
export function susunNamaSama(pendapatan, hpp, opsi = {}) {
  const o = Object.fromEntries(Object.keys(PAX).map(k => [k, opsi[k] === '' || opsi[k] == null || Number.isNaN(Number(opsi[k])) ? PAX[k] : Number(opsi[k])]))
  const kunci = r => { const w = String(r.nama || '').toUpperCase().replace(/[^A-Z ]/g, ' ').split(/\s+/).filter(x => x.length >= 3); return w.length >= 2 && !/^TANPA NAMA/.test(w.join(' ')) ? w.slice(0, 2).join(' ') : '' }
  const kelompok = rows => { const m = new Map(); for (const r of rows || []) { const k = r.nominal > 0 && !Number.isNaN(hariKe(r.tgl)) ? kunci(r) : ''; if (k) m.set(k, [...(m.get(k) || []), r]) } return m }
  const gp = kelompok(pendapatan), gh = kelompok(hpp)
  const hasil = [], pakai = new Set(), pakaiH = new Set()
  const catatanDari = (rows, nama, n, periode) => [
    rows.some(r => r.sendiri) ? `memakai ${rows.filter(r => r.sendiri).length} transfer dari rekening PT sendiri (${rupiah(rows.filter(r => r.sendiri).reduce((t, r) => t + r.nominal, 0))})` : '',
    rows.some(r => kunci(r) !== nama) ? `pendapatan dari nama lain di ${periode ? 'periode' : 'tanggal'} yang sama` : '',
    o.paxMaks > 0 && n > o.paxMaks ? `${n} pax, di atas maks. ${o.paxMaks} pax` : '',
  ].filter(Boolean).join('; ')
  // (1) Nama dengan banyak mutasi HPP (>= 10), per periode bulan (alur tim 17 Des 2026): HPP nama itu diurutkan tanggal;
  // periode mulai dari bulan mutasi HPP pertama yang belum terpakai. Di periode itu dicari pendapatan (nama itu dulu,
  // lalu nama lain) pas pax x harga, dan HPP nama itu dikurangi/ditambah mutasinya (masih di periode itu) supaya HPP per
  // pax dalam rentang dan selisihnya dengan harga dalam aturan (HPP per pax = total / pax). Bila tidak bisa, periode
  // diperpanjang ke bulan berikutnya sampai bisa. Sesudah ketemu, periode berikutnya mulai bulan sesudahnya. Maks. 120 pax.
  const bulanAkhir = Math.max(...[...(pendapatan || []), ...(hpp || [])].map(r => bulanKe(r.tgl)).filter(Number.isFinite))
  for (const [nama, hs] of gh) {
    if (hs.length < 10) continue
    let mulai = Math.min(...hs.map(r => bulanKe(r.tgl)))
    while (mulai <= bulanAkhir) {
      let dapat = null
      for (let akhir = mulai; akhir <= bulanAkhir && !dapat; akhir++) {
        const diPeriode = r => { const b = bulanKe(r.tgl); return b >= mulai && b <= akhir }
        const g = hs.filter(r => !pakaiH.has(r) && diPeriode(r))
        if (!g.length) continue
        const T = g.reduce((t, r) => t + r.nominal, 0)
        const jh = jangkauan(g, [1000], T, undefined, true)
        const semua = (pendapatan || []).filter(r => r.nominal > 0 && !pakai.has(r) && diPeriode(r))
        for (const kolam of [semua.filter(r => kunci(r) === nama), semua]) {
          if (!kolam.length || dapat) continue
          const j = jangkauan(kolam, [1000], Math.min(120 * o.hargaMaks, kolam.reduce((t, r) => t + r.nominal, 0)), undefined, true)
          for (let n = Math.min(120, Math.floor(T / o.hppMin)); n >= Math.max(1, o.paxMin) && !dapat; n--) {
            for (let h = Math.floor(o.hargaMaks / o.kelipatanHarga) * o.kelipatanHarga; h >= o.hargaMin && !dapat; h -= o.kelipatanHarga) {
              if (!j.ada(n * h)) continue
              const lo = Math.max(n * o.hppMin, n * (h - (o.selisihMaks || Infinity))), hi = Math.min(n * o.hppMaks, n * (h - o.selisih), T)
              const sh = hi >= lo ? jh.bawah(hi) : -1
              if (sh >= lo) dapat = { n, h, rows: j.ambil(n * h), hpp: jh.ambil(sh), g, mulai, akhir }
            }
          }
        }
      }
      if (!dapat) break
      for (const r of dapat.rows) pakai.add(r)
      for (const r of dapat.hpp) pakaiH.add(r)
      const rows = [...dapat.rows].sort((a, b) => hariKe(a.tgl) - hariKe(b.tgl)), hppUrut = [...dapat.hpp].sort((a, b) => hariKe(a.tgl) - hariKe(b.tgl))
      const T2 = hppUrut.reduce((t, r) => t + r.nominal, 0), bulan = dapat.akhir + 1
      const periode = dapat.mulai === dapat.akhir ? namaBulan(dapat.mulai) : `${namaBulan(dapat.mulai)}–${namaBulan(dapat.akhir)}`
      hasil.push({ bulan, kunci: `nama-${hasil.length}`, nama: namaBulan(bulan), jenis: 'umroh', agen: `${nama} (periode ${periode})`, namaSama: true,
        pax: dapat.n, harga: dapat.h, hppPax: Math.round(T2 / dapat.n), totalPendapatan: dapat.n * dapat.h, totalHpp: T2, pendapatan: rows, hpp: hppUrut,
        catatan: [catatanDari(rows, nama, dapat.n, true), hppUrut.length < dapat.g.length ? `HPP ${hppUrut.length} dari ${dapat.g.length} mutasi periode itu (${rupiah(T2)} dari ${rupiah(dapat.g.reduce((t, r) => t + r.nominal, 0))})` : ''].filter(Boolean).join('; ') })
      mulai = dapat.akhir + 1
    }
  }
  // (2) Satu mutasi HPP nama itu, pendapatan nama itu pada/sesudah tanggal HPP.
  for (const [nama, hs] of gh) {
    if (!gp.has(nama)) continue
    const ps = gp.get(nama)
    for (const x of [...hs].filter(r => !pakaiH.has(r)).sort((a, b) => hariKe(a.tgl) - hariKe(b.tgl))) {
      let dapat = null
      for (let n = o.paxMaks || 120; n >= Math.max(1, o.paxMin) && !dapat; n--) {
        const k = x.nominal / n
        if (k < o.hppMin || k > o.hppMaks || k % o.kelipatanHpp) continue
        const kolam = ps.filter(r => !pakai.has(r) && hariKe(r.tgl) >= hariKe(x.tgl))
        if (!kolam.length) break
        for (let h = Math.ceil(o.hargaMin / o.kelipatanHarga) * o.kelipatanHarga; h <= o.hargaMaks && !dapat; h += o.kelipatanHarga) {
          if (h - k < o.selisih || h - k > (o.selisihMaks || Infinity)) continue
          const j = jangkauan(kolam, [1000], n * h, undefined, true)
          if (j.ada(n * h)) dapat = { n, h, k, rows: j.ambil(n * h) }
        }
      }
      if (!dapat) continue
      for (const r of dapat.rows) pakai.add(r)
      pakaiH.add(x)
      const rows = [...dapat.rows].sort((a, b) => hariKe(a.tgl) - hariKe(b.tgl))
      const bulan = bulanKe(rows[rows.length - 1].tgl) + 1
      hasil.push({ bulan, kunci: `nama-${hasil.length}`, nama: namaBulan(bulan), jenis: 'umroh', agen: `${nama} (nama sama)`, namaSama: true,
        pax: dapat.n, harga: dapat.h, hppPax: dapat.k, totalPendapatan: dapat.n * dapat.h, totalHpp: x.nominal, pendapatan: rows, hpp: [x], catatan: catatanDari(rows, nama, dapat.n) })
    }
  }
  return hasil
}
// Gabungkan keberangkatan nama sama ke hasil susun: urut bulan, nomor per bulan, total dan capaian dihitung ulang.
export function gabungNamaSama(hasil, ns) {
  if (!ns?.length) return hasil
  const keberangkatan = [...ns, ...hasil.keberangkatan].sort((a, b) => a.bulan - b.bulan)
  for (const k of keberangkatan) { const sama = keberangkatan.filter(x => x.bulan === k.bulan); k.nama = sama.length > 1 ? `${namaBulan(k.bulan)} (${sama.indexOf(k) + 1})` : (k.tanggal ? k.nama : namaBulan(k.bulan)) }
  const total = { pendapatan: keberangkatan.reduce((t, x) => t + x.totalPendapatan, 0), hpp: keberangkatan.reduce((t, x) => t + x.totalHpp, 0) }
  const t = hasil.target || {}
  return { ...hasil, keberangkatan, total, capai: { pendapatan: t.pendapatan > 0 ? total.pendapatan >= t.pendapatan : null, hpp: t.hpp > 0 ? total.hpp >= t.hpp : null } }
}

// Pecah keberangkatan besar di tanggal yang sama (permintaan tim 17 Des 2026, PT Adam: 128 pax Rp4,29 M).
// - Otomatis (opsi.pecahOtomatis, bawaan aktif): di atas batasPax (100) pax atau pendapatan/HPP di atas batasNominal
//   (Rp2 M) dipecah jadi n bagian sehingga tiap bagian paling banyak 100 pax dan Rp2 M.
// - daftar (tombol Pecah 2): tanggal (atau kunci) keberangkatan yang dipecah paling sedikit 2.
// Pembayaran satu nama tetap utuh di satu bagian: HPP dan pendapatan dikelompokkan per nama, diurutkan menurut tanggal
// pembayaran pertama, lalu dibagi di titik yang paling dekat ke rata dengan syarat tiap bagian memenuhi aturan (HPP per
// pax, harga, margin, diskon) lewat hitungPax. Bila tidak ada pembagian yang memenuhi, keberangkatan tetap utuh dan
// diberi catatan.
// idAsal: identitas sebelum tanggalUnik menggeser tanggal, supaya tombol Pecah 2 tetap menunjuk keberangkatan yang sama.
export const idPecah = k => k.idAsal || k.tanggal || k.kunci
export const BATAS_PECAH = { pax: 100, nominal: 2_000_000_000 }
export function pecahKeberangkatan(hasil, daftar, opsi = {}) {
  const minta = new Set(daftar || [])
  const otomatis = opsi.pecahOtomatis !== false
  const bPax = Number(opsi.batasPax) || BATAS_PECAH.pax, bNom = Number(opsi.batasNominal) || BATAS_PECAH.nominal
  if (!hasil?.keberangkatan) return hasil
  hasil = { ...hasil, keberangkatan: hasil.keberangkatan.map(k => ({ ...k, idAsal: idPecah(k) })) }
  if (!minta.size && !otomatis) return hasil
  const a = { ...PAX, ...opsi, paxMin: 1, paxMaks: otomatis ? bPax : 0 }
  // Nama dengan total paling banyak 105 jt (3 pax x 35 jt, jamaah sendiri/keluarga) utuh satu bagian; di atas itu
  // (agen, koperasi, rekening PT) tiap transaksinya unit sendiri, seperti batasNama di gabungKeberangkatan.
  const satuan = rows => {
    const per = new Map(), totalNama = new Map()
    for (const r of rows) { const n = kunciNamaPax(r); totalNama.set(n, (totalNama.get(n) || 0) + r.nominal) }
    rows.forEach((r, i) => { const n = kunciNamaPax(r), key = n === '(tanpa nama)' || totalNama.get(n) > 105_000_000 ? `#${i}` : n
      if (!per.has(key)) per.set(key, []); per.get(key).push(r) })
    return [...per.values()].map(rs => ({ rows: rs, total: rs.reduce((t, r) => t + r.nominal, 0), awal: Math.min(...rs.map(r => hariKe(r.tgl))) }))
      .sort((x, y) => x.awal - y.awal)
  }
  const jml = us => us.reduce((t, u) => t + u.total, 0)
  let batasi = otomatis
  const aLonggar = { ...a, paxMaks: 0 }
  const cocok = (p, h) => (batasi ? (p > bNom || h > bNom ? null : hitungPax(p, h, a)) : hitungPax(p, h, aLonggar))
  // Bagi unit HPP uh dan pendapatan up jadi n bagian: bagian pertama dicari dari kombinasi unit (bukan hanya urutan
  // tanggal) dengan HPP paling dekat ke 1/n, lalu sisanya dibagi n-1 lagi. Unit lebih dari 14 digabung dulu (yang kecil
  // digabung per urutan tanggal) supaya kombinasinya tetap sedikit.
  const ringkas = (us, maks = 14) => {
    if (us.length <= maks) return us
    const besar = [...us].sort((x, y) => y.total - x.total).slice(0, maks - 4), kecil = us.filter(u => !besar.includes(u))
    const per = Math.ceil(kecil.length / 4), gab = []
    for (let i = 0; i < kecil.length; i += per) { const g = kecil.slice(i, i + per); gab.push({ rows: g.flatMap(u => u.rows), total: jml(g), awal: g[0].awal }) }
    return [...besar, ...gab].sort((x, y) => x.awal - y.awal)
  }
  const himpunan = us => {
    const out = []
    for (let m = 1; m < (1 << us.length) - 1; m++) { let t = 0; for (let b = 0; b < us.length; b++) if (m & (1 << b)) t += us[b].total; out.push({ m, t }) }
    return out
  }
  const pilihMask = (us, m) => us.filter((_, b) => m & (1 << b))
  const sisaMask = (us, m) => us.filter((_, b) => !(m & (1 << b)))
  const bagi = (uh0, up0, n) => {
    if (n === 1) { const c = cocok(jml(up0), jml(uh0)); return c ? [{ uh: uh0, up: up0, c }] : null }
    const uh = ringkas(uh0), up = ringkas(up0), tH = jml(uh), tP = jml(up)
    if (uh.length < 2 || up.length < 2) return null
    const sH = himpunan(uh).sort((x, y) => Math.abs(x.t - tH / n) - Math.abs(y.t - tH / n))
    const sP = himpunan(up).sort((x, y) => x.t - y.t)
    const cariDari = v => { let lo = 0, hi = sP.length; while (lo < hi) { const mid = (lo + hi) >> 1; if (sP[mid].t < v) lo = mid + 1; else hi = mid } return lo }
    let coba = 0
    for (const h of sH) {
      // Pendapatan bagian ini kira-kira HPP + 2–3 jt per pax (pax = HPP / 27–33 jt), sisanya juga.
      const lo = Math.max(h.t * 1.05, tP - (tH - h.t) * 1.12), hi = Math.min(h.t * 1.12, tP - (tH - h.t) * 1.05)
      if (lo > hi) continue
      for (let q = cariDari(lo); q < sP.length && sP[q].t <= hi; q++) {
        const c = cocok(sP[q].t, h.t)
        if (!c) continue
        const sisa = bagi(sisaMask(uh, h.m), sisaMask(up, sP[q].m), n - 1)
        if (sisa) return [{ uh: pilihMask(uh, h.m), up: pilihMask(up, sP[q].m), c }, ...sisa]
        if (++coba > 200) return null
      }
    }
    return null
  }
  const urut = (x, y) => hariKe(x.tgl) - hariKe(y.tgl)
  const keberangkatan = []
  for (const k of hasil.keberangkatan) {
    if (k.tanpaPendapatan || k.pecahDari) { keberangkatan.push(k); continue }
    const perlu = otomatis ? Math.max(1, Math.ceil(k.pax / bPax), Math.ceil(k.totalPendapatan / bNom), Math.ceil(k.totalHpp / bNom)) : 1
    const nMin = Math.max(perlu, minta.has(idPecah(k)) ? 2 : 1)
    if (nMin < 2) { keberangkatan.push(k); continue }
    const uh = satuan(k.hpp), up = satuan(k.pendapatan)
    let bag = null, catatan = ''
    batasi = otomatis
    for (let n = nMin; n <= nMin + 2 && !bag; n++) bag = bagi(uh, up, n)
    // Batas 100 pax/Rp2 M tidak tercapai (mis. satu transfer saja sudah di atas Rp2 M, transfer tidak dipotong): pecah
    // 2 seimbang mungkin tanpa batas itu, supaya tidak satu keberangkatan menumpuk.
    if (!bag && otomatis) {
      batasi = false
      bag = bagi(uh, up, 2)
      const besar = [...k.pendapatan, ...k.hpp].reduce((m, r) => Math.max(m, r.nominal), 0)
      if (bag) catatan = `Dipecah 2 tetapi belum di bawah ${bPax} pax/${rupiah(bNom)}${besar > bNom ? `: ada satu transfer ${rupiah(besar)} yang tidak bisa dipotong` : ''}.`
    }
    if (!bag) { keberangkatan.push({ ...k, catatan: `Tidak bisa dipecah: tidak ada pembagian transaksi yang tiap bagiannya memenuhi aturan HPP per pax, harga, dan diskon${otomatis ? ` (paling banyak ${bPax} pax dan ${rupiah(bNom)})` : ''}.` }); continue }
    bag.forEach(({ uh: h, up: pd, c }, b) => {
      const hpp = h.flatMap(u => u.rows).sort(urut), pendapatan = pd.flatMap(u => u.rows).sort(urut)
      const totalHpp = hpp.reduce((t, r) => t + r.nominal, 0)
      keberangkatan.push({ ...k, kunci: `${k.kunci}-p${b + 1}`, pecahDari: idPecah(k), nama: `${k.nama} (${b + 1})`, catatan,
        pax: c.n, harga: c.h, diskon: c.dk, hppPax: Math.round(totalHpp / c.n), totalPendapatan: c.n * c.h - c.dk, totalHpp, pendapatan, hpp })
    })
  }
  const total = { pendapatan: keberangkatan.reduce((t, x) => t + x.totalPendapatan, 0), hpp: keberangkatan.reduce((t, x) => t + x.totalHpp, 0) }
  const t = hasil.target || {}
  return { ...hasil, keberangkatan, total, capai: { pendapatan: t.pendapatan > 0 ? total.pendapatan >= t.pendapatan : null, hpp: t.hpp > 0 ? total.hpp >= t.hpp : null } }
}

export function susunPax(pendapatan, hpp, opsi = {}) {
  const o = Object.fromEntries(Object.keys(PAX).map(k => [k, opsi[k] === '' || opsi[k] == null || Number.isNaN(Number(opsi[k])) ? PAX[k] : Number(opsi[k])]))
  // hanyaHpp: keberangkatan disusun dari HPP saja (pax x HPP per pax); pendapatan dicocokkan belakangan.
  const hanyaHpp = !!opsi.hanyaHpp
  const totalP = hanyaHpp ? 0 : Number(opsi.totalPendapatan) || 0, totalH = Number(opsi.totalHpp) || 0
  const target = { pendapatan: totalP * o.persen / 100, hpp: totalH * o.persen / 100 }
  const P = hanyaHpp ? [] : satukanNama((pendapatan || []).filter(r => r.nominal > 0 && !Number.isNaN(bulanKe(r.tgl))))
  const H = (hpp || []).filter(r => r.nominal > 0 && !Number.isNaN(bulanKe(r.tgl)))
  const keberangkatan = []
  const semua = [...P, ...H].map(r => bulanKe(r.tgl))
  if (semua.length) {
    const awal = Math.min(...semua), akhir = Math.max(...semua)
    // perNama: HPP satu keberangkatan dari satu nama, dengan aturan per pax sesuai jenis nama itu.
    const perNama = !!opsi.perNama
    const aturanJenis = { umroh: o, ...Object.fromEntries(Object.keys(PAX_JENIS).map(j => [j, { ...o, ...angkaAturan(PAX_JENIS[j], opsi.aturan?.[j]) }])) }
    const jenisH = new Map(H.map(r => [r, perNama ? (jenisSimpan(opsi.namaJenis?.[kunciNamaPax(r)]) || tebakJenis(r)) : 'umroh']))
    const dipakai = perNama ? [...new Set(jenisH.values())].filter(j => aturanJenis[j]) : ['umroh']
    // Pendapatan selalu paket umroh (aturan umroh); jenis hanya menentukan HPP per pax. Tiket dan hotel tidak berdiri
    // sendiri: satu vendor tiket dipasangkan dengan satu vendor hotel ("gabungan").
    const hppMinJenis = j => j === 'tiket' || j === 'hotel' ? aturanJenis.tiket.hppMin + aturanJenis.hotel.hppMin : aturanJenis[j].hppMin
    const minP = o.hargaMin * o.paxMin, minH = Math.min(...dipakai.map(hppMinJenis)) * o.paxMin
    // Transaksi boleh dipakai keberangkatan bulan b bila dibayar sebelum bulan b. Khusus pembayar yang sama di beberapa
    // bulan (unit satu nama): pelunasan di awal bulan b (s.d. tanggal HARI_AWAL) boleh, keberangkatannya di akhir bulan itu.
    const boleh = (r, b) => { const x = bulanKe(r.tgl); return x < b || (!!r.isi && x === b && hariBulan(r.tgl) <= HARI_AWAL) }
    const dana = (rows, b) => rows.filter(r => boleh(r, b)).reduce((s, r) => s + r.nominal, 0)
    const calon = []
    for (let b = awal; b <= akhir; b++) if ((hanyaHpp || dana(P, b) >= minP) && dana(H, b) >= minH) calon.push(b)
    const tetap = opsi.paxTetap || {}
    // Slot keberangkatan: perBulan slot per bulan (agen dengan banyak mutasi bisa beberapa keberangkatan sebulan).
    // Kunci slot pertama = nomor bulan (cocok dengan paxTetap lama), slot berikutnya "bulan.n".
    const perBulan = Math.max(1, Math.round(o.perBulan) || 1)
    const bulanPakai = calon.flatMap(b => Array.from({ length: perBulan }, (_, i) => ({ b, kunci: i ? `${b}.${i + 1}` : b })))
      .filter(x => tetap[x.kunci] !== 0)
    // Pilihan (pax, harga, HPP per pax) untuk satu bulan, urut dari yang paling pas dengan bagian bulan itu.
    const pilihan = ({ b, kunci }, terpakai, sisaP, sisaH, sisaBulan) => {
      const bagP = sisaP > 0 ? sisaP / sisaBulan : minP, bagH = sisaH > 0 ? sisaH / sisaBulan : minH
      const poolP = P.filter(r => !terpakai.has(r) && !r.isi?.some(x => terpakai.has(x)) && boleh(r, b)), semuaH = H.filter(r => !terpakai.has(r) && boleh(r, b))
      const paxDikunci = Number(tetap[kunci]) > 0 ? Number(tetap[kunci]) : 0
      // Kelompok HPP yang dicoba: seluruhnya (biasa), atau per nama, tiga nama dengan sisa dana terbesar.
      let kelompok = [{ rows: semuaH, jenis: 'umroh', agen: '' }]
      if (perNama) {
        const g = new Map()
        for (const r of semuaH) { const k = kunciNamaPax(r); const x = g.get(k) || { rows: [], jenis: jenisH.get(r), agen: String(r.nama || '').trim() || '(tanpa nama)', dana: 0 }; x.rows.push(r); x.dana += r.nominal; g.set(k, x) }
        const urut = j => [...g.values()].filter(x => x.jenis === j).sort((a, b) => b.dana - a.dana)
        const sendiri = [...g.values()].filter(x => x.jenis === 'umroh' && x.dana >= o.paxMin * aturanJenis[x.jenis].hppMin)
          .sort((a, b) => b.dana - a.dana).slice(0, opsi.batasNama?.[0] ?? 4)
        const tk = urut('tiket').filter(x => x.dana >= o.paxMin * aturanJenis.tiket.hppMin).slice(0, opsi.batasNama?.[1] ?? 3)
        const ht = urut('hotel').filter(x => x.dana >= o.paxMin * aturanJenis.hotel.hppMin).slice(0, opsi.batasNama?.[1] ?? 3)
        const pasang = tk.flatMap(t => ht.map(h => ({ bagian: [t.rows, h.rows], jenis: 'gabungan', agen: `${t.agen} + ${h.agen}`, dana: t.dana + h.dana })))
        kelompok = [...sendiri.map(x => ({ ...x, bagian: [x.rows] })), ...pasang]
      } else kelompok = kelompok.map(x => ({ ...x, bagian: [x.rows] }))
      const daftar = []
      for (const { bagian, jenis, agen } of kelompok) {
      // Pendapatan: aturan umroh. HPP: satu atau dua bagian (gabungan = tiket + hotel), tiap bagian dengan aturannya.
      const a = o
      const atH = jenis === 'gabungan' ? [aturanJenis.tiket, aturanJenis.hotel] : [aturanJenis[jenis]]
      const hMin = atH.reduce((t, x) => t + x.hppMin, 0), hMaks = atH.reduce((t, x) => t + x.hppMaks, 0)
      // Unit satu nama dan pembayaran HPP bisa besar (mis. 3 x Rp400 jt); batas jangkauan dinaikkan supaya tetap terpilih.
      const unitBesar = poolP.reduce((m, r) => Math.max(m, r.isi ? r.nominal : 0), 0)
      const hppBesar = bagian.flat().reduce((m, r) => Math.max(m, r.nominal), 0)
      const batasP = paxDikunci ? paxDikunci * a.hargaMaks : Math.max(Math.max(bagP, minP) * 2, unitBesar) + a.hargaMaks * o.paxMin
      const batasH = paxDikunci ? paxDikunci * hMaks : Math.max(Math.max(bagH, minH) * 2, Math.min(hppBesar, batasP)) + hMaks * o.paxMin
      const jp = jangkauan(poolP, [1_000_000, 100_000, 10_000, 1000], batasP)
      const jhs = bagian.map(rows => jangkauan(rows, [50_000, 10_000], batasH))
      for (let n = paxDikunci || o.paxMin; paxDikunci ? n === paxDikunci : (n <= (o.paxMaks || Infinity)) && (hanyaHpp ? n * hMin <= batasH : n * a.hargaMin <= batasP); n++) {
        // HPP per pax tiap bagian yang ada jumlah transaksinya, lalu dijumlahkan (satu rincian per total).
        const per = atH.map((x, i) => { const l = []; for (let k = Math.ceil(x.hppMin / x.kelipatanHpp) * x.kelipatanHpp; k <= x.hppMaks; k += x.kelipatanHpp) if (jhs[i].ada(n * k)) l.push(k); return l })
        if (per.some(l => !l.length)) continue
        const rinci = new Map()
        for (const susun of per.reduce((acc, l) => acc.flatMap(p => l.map(k => [...p, k])), [[]])) { const t = susun.reduce((x, y) => x + y, 0); if (!rinci.has(t)) rinci.set(t, susun) }
        const kList = [...rinci.keys()].sort((x, y) => x - y)
        const jh = { ambil: total => { const r = rinci.get(total / n); return r.flatMap((k, i) => jhs[i].ambil(n * k)) } }
        if (hanyaHpp) {
          // Tanpa pendapatan: per pax pilih HPP per pax yang membuat total paling dekat dengan bagian bulan ini.
          for (const k of kList) { const dh = n * k / bagH - 1; daftar.push({ skor: paxDikunci ? 0 : (dh < 0 ? -dh * 3 : dh), n, h: 0, k, jp, jh, jenis, agen }) }
          continue
        }
        for (let h = Math.ceil(a.hargaMin / a.kelipatanHarga) * a.kelipatanHarga; h <= a.hargaMaks; h += a.kelipatanHarga) {
          if (!jp.ada(n * h)) continue
          // Per harga cukup HPP per pax tertinggi yang masih memenuhi selisih (margin wajar, tidak terlalu lebar).
          const k = kList.filter(x => x <= h - a.selisih).pop()
          if (k == null || h - k > (a.selisihMaks || Infinity)) continue
          const dp = n * h / bagP - 1, dh = n * k / bagH - 1
          // Di bawah bagian bulan ini dihukum lebih berat (target harus tercapai).
          // Pendapatan per pax selalu di atas HPP per pax, jadi selama target HPP belum tercapai pendapatan boleh
          // melewati bagiannya (dihukum ringan); kalau tidak, target HPP tertinggal.
          const lewatP = sisaH > 0 ? 0.2 : 1
          const skor = (paxDikunci ? 0 : (dp < 0 ? -dp * 3 : dp * lewatP) + (dh < 0 ? -dh * 3 : dh)) + (h - a.selisih - k) / h / 10
          daftar.push({ skor, n, h, k, jp, jh, jenis, agen })
        }
      }
      }
      return daftar.sort((x, y) => x.skor - y.skor).slice(0, 4).map(({ n, h, k, jp, jh, jenis, agen }) => ({
        bulan: b, kunci, nama: namaBulan(b), jenis, agen, pax: n, harga: h, hppPax: k, totalPendapatan: n * h, totalHpp: n * k,
        pendapatan: h ? jp.ambil(n * h).flatMap(u => u.isi || [u]).sort((x, y) => hariKe(x.tgl) - hariKe(y.tgl)) : [],
        hpp: jh.ambil(n * k).sort((x, y) => hariKe(x.tgl) - hariKe(y.tgl)),
      }))
    }
    // Cari bulan demi bulan; bila bulan berikutnya jadi tidak bisa (transaksinya sudah terpakai), mundur dan coba
    // pilihan lain. Nilai: bulan terkunci terisi, target tercapai, lalu jumlah keberangkatan.
    const nilai = susun => {
      const tp = susun.reduce((s, x) => s + x.totalPendapatan, 0), th = susun.reduce((s, x) => s + x.totalHpp, 0)
      const kunci = susun.filter(x => Number(tetap[x.kunci]) > 0).length
      return kunci * 1e3 + ((target.pendapatan <= 0 || tp >= target.pendapatan) ? 100 : 0) + ((target.hpp <= 0 || th >= target.hpp) ? 100 : 0) + susun.length
    }
    const maksNilai = bulanPakai.filter(x => Number(tetap[x.kunci]) > 0).length * 1e3 + 200 + bulanPakai.length
    // Batas langkah pencarian ikut banyaknya slot (beberapa keberangkatan per bulan), supaya tetap sempat mundur.
    const batasLangkah = Math.max(150, bulanPakai.length * 30)
    let terbaik = [], nilaiTerbaik = -1, langkah = 0
    const cari = (i, susun, terpakai, sisaP, sisaH) => {
      if (nilaiTerbaik >= maksNilai || langkah++ > batasLangkah) return
      if (i === bulanPakai.length) { const v = nilai(susun); if (v > nilaiTerbaik) { nilaiTerbaik = v; terbaik = susun } return }
      const b = bulanPakai[i]
      for (const x of pilihan(b, terpakai, sisaP, sisaH, bulanPakai.length - i)) {
        const t = new Set(terpakai)
        for (const r of [...x.pendapatan, ...x.hpp]) t.add(r)
        cari(i + 1, [...susun, x], t, sisaP - x.totalPendapatan, sisaH - x.totalHpp)
        if (nilaiTerbaik >= maksNilai) return
      }
      // Bulan ini dilewati (tidak ada pilihan, atau supaya bulan sesudahnya bisa).
      cari(i + 1, susun, terpakai, sisaP, sisaH)
    }
    cari(0, [], new Set(), target.pendapatan, target.hpp)
    keberangkatan.push(...terbaik)
    // Beberapa keberangkatan dalam satu bulan diberi nomor: "Oktober 2025 (1)", "(2)", dst.
    for (const k of keberangkatan) { const sama = keberangkatan.filter(x => x.bulan === k.bulan); if (sama.length > 1) k.nama = `${namaBulan(k.bulan)} (${sama.indexOf(k) + 1})` }
  }
  const total = { pendapatan: keberangkatan.reduce((s, x) => s + x.totalPendapatan, 0), hpp: keberangkatan.reduce((s, x) => s + x.totalHpp, 0) }
  return { keberangkatan, target, total, hanyaHpp,
    capai: { pendapatan: target.pendapatan > 0 ? total.pendapatan >= target.pendapatan : null, hpp: target.hpp > 0 ? total.hpp >= target.hpp : null } }
}

// Excel susun per pax, mengikuti lembar kerja tim (contoh PT Bin Umar Haromain): sheet Info, Pendapatan, HPP, Data invoice.
// - Pendapatan/HPP: Tanggal | Remark | Credit/Debit | Kategori | Nama (sel nominal diwarnai per keberangkatan; tanpa
//   warna = tidak masuk sampel). Di kolom F–I kotak per keberangkatan: tanggal transaksi (=A..), nominal (=C..),
//   tanggal keberangkatan, total, "pembagian minimal" = total / pax, pax, dan cek OK. Di kolom J–K PENGATURAN (harga
//   per pax, kelipatan, laporan keuangan, target sampel, selisih) dan CEK TARGET dengan rumus.
// - Pax diisi di sheet HPP; pax sheet Pendapatan merujuk ke sana (=HPP!H..), jadi cukup diubah di satu tempat.
// - Data invoice: satu baris per pembayaran (pax dan harga per pax merujuk sel di atas), dibaca tab Invoice.
export function lembarPax(hasil, pendapatan, hpp, opsi = {}) {
  const o = { ...PAX, ...opsi }
  // Pendapatan selalu aturan umroh; HPP memakai rentang jenisnya (tiket & hotel, atau gabungan tiket + hotel).
  const aturanK = k => ({ ...o, ...(rentangHpp(k.jenis, opsi.aturan) || {}) })
  const tebal = v => ({ v, s: 1 })
  const tgl = t => hariKe(t) - SERI_1900
  const milik = new Map()
  // Juga per id (id pendapatan dan HPP terpisah): daftar bisa berisi salinan baris yang sama.
  const milikId = { pendapatan: new Map(), hpp: new Map() }
  hasil.keberangkatan.forEach((k, i) => {
    for (const r of [...k.pendapatan, ...k.hpp]) milik.set(r, i)
    for (const r of k.pendapatan) if (r.id != null) milikId.pendapatan.set(r.id, i)
    for (const r of k.hpp) if (r.id != null) milikId.hpp.set(r.id, i)
  })
  const juta = v => (v / 1e6).toLocaleString('id-ID')
  const susun = (rows, jenis, paxHpp) => {
    const isP = jenis === 'pendapatan', J = jenisDari(jenis)
    const baris = []
    const isi = (r, c, v) => { const b = baris[r - 1] || (baris[r - 1] = []); while (b.length < c) b.push(''); b[c] = v }
    ;['Tanggal', 'Remark', J.kolom, 'Kategori', 'Nama'].forEach((v, c) => isi(1, c, tebal(v)))
    const urut = [...rows].sort((a, b) => hariKe(a.tgl) - hariKe(b.tgl))
    const posisi = new Map()
    urut.forEach((r, i) => {
      const n = i + 2, w = milik.get(r) ?? (r.id != null ? milikId[isP ? 'pendapatan' : 'hpp'].get(r.id) : undefined)
      posisi.set(r, n); if (r.id != null) posisi.set('id:' + r.id, n)
      ;[{ v: tgl(r.tgl), s: 2 }, r.ket || '', w != null ? { v: r.nominal, s: gayaPax(w).angka } : r.nominal, r.kategori || '', r.nama || ''].forEach((v, c) => isi(n, c, v))
    })
    const nTotal = urut.length + 2
    isi(nTotal, 0, tebal('TOTAL')); isi(nTotal, 1, tebal(`${urut.length} transaksi`))
    isi(nTotal, 2, urut.length ? { rumus: `SUM(C2:C${nTotal - 1})`, v: urut.reduce((s, r) => s + r.nominal, 0), s: GAYA_PAX.totalAtas } : { v: 0, s: GAYA_PAX.totalAtas })
    // Kotak per keberangkatan, mulai baris 5 (gaya acuan PT Bin Umar Haromain: kolom I bersih khusus cek).
    isi(4, 7, { v: 'kolom H: isi tanggal keberangkatan pastinya', s: GAYA_PAX.catatanKecil })
    isi(4, 8, { v: 'kolom I: nama; cek OK di baris pembagian', s: GAYA_PAX.catatanKecil })
    let n = 5
    const totalSel = [], paxSel = [], diskonSel = []
    hasil.keberangkatan.forEach((k, w) => {
      const rs = isP ? k.pendapatan : k.hpp, gp = gayaPax(w)
      ;['tanggal transaksi', 'nominal', 'tanggal keberangkatan', 'nama'].forEach((v, c) => isi(n, 5 + c, { v, s: gp.kepala }))
      const awal = n + 1
      rs.forEach((r, i) => {
        // Baris keberangkatan dicari di daftar lewat objek atau id (hasil dari worker bisa berupa salinan);
        // bila tidak ketemu, nilai ditulis langsung tanpa rumus supaya Excel tidak menampilkan #NAME?.
        const row = posisi.get(r) ?? posisi.get('id:' + r.id)
        isi(awal + i, 5, row ? { rumus: `A${row}`, v: tgl(r.tgl), s: 2 } : { v: tgl(r.tgl), s: 2 })
        isi(awal + i, 6, row ? { rumus: `C${row}`, v: r.nominal, s: 3 } : { v: r.nominal, s: 3 })
        if (i === 0) isi(awal + i, 7, { v: k.nama, s: GAYA_PAX.tglBiru })
        // Nama pengirim/penerima di samping nominal supaya mudah dicek (permintaan tim 15 Des 2026).
        isi(awal + i, 8, row ? { rumus: `E${row}`, v: r.nama || '' } : (r.nama || ''))
      })
      const t = awal + rs.length, adaDiskon = isP && Number(k.diskon) > 0, d = adaDiskon ? t + 1 : null, q = adaDiskon ? t + 2 : t + 1
      isi(t, 5, tebal('total'))
      isi(t, 6, rs.length ? { rumus: `SUM(G${awal}:G${t - 1})`, v: isP ? k.totalPendapatan : k.totalHpp, s: GAYA_PAX.totalAtas } : { v: 0, s: GAYA_PAX.totalAtas })
      if (!rs.length) isi(t, 7, { v: k.nama, s: GAYA_PAX.tglBiru })
      if (adaDiskon) { isi(d, 5, 'diskon'); isi(d, 6, { v: k.diskon, s: 3 }) }
      const a = aturanK(k), lain = !isP && !!rentangHpp(k.jenis)
      isi(q, 5, { v: `pembagian minimal ${juta(isP ? a.hargaMin : a.hppMin)} juta`, s: gp.label })
      isi(q, 6, { rumus: adaDiskon ? `(G${t}+G${d})/H${q}` : `G${t}/H${q}`, v: isP ? k.harga : k.hppPax, s: gp.bagi })
      isi(q, 7, isP && paxHpp ? { rumus: `HPP!H${paxHpp[w]}`, v: k.pax, s: gp.paxLink } : { v: k.pax, s: gp.paxInput })
      // Umroh merujuk PENGATURAN (kolom K); hotel/tiket memakai angka aturannya sendiri. Bila kelipatan HPP <= 1
      // (mode susun dari HPP), rumus cek memeriksa rentang saja tanpa MOD agar HPP non-bulat tidak salah bertanda "cek".
      const [kel, mn, mx, sel] = lain ? [a.kelipatanHpp, a.hppMin, a.hppMaks] : ['$K$4', '$K$2', '$K$3', '$K$7']
      const cekKel = isP || (lain ? a.kelipatanHpp : o.kelipatanHpp) > 1
      const syarat = [cekKel ? `MOD(G${q},${kel})=0` : '', `G${q}>=${mn}`, `G${q}<=${mx}`, isP && paxHpp ? `G${t}/H${q}>=HPP!G${paxHpp[w]}+${sel}` : '', isP && paxHpp && hasil.dariHpp ? `G${t}/H${q}<=HPP!G${paxHpp[w]}+${o.selisihMaks || 3_000_000}` : ''].filter(Boolean).join(',')
      isi(q, 8, { rumus: `IF(AND(${syarat}),"OK","cek")`, v: rs.length ? 'OK' : 'cek', s: 1 })
      totalSel.push(`G${t}`); paxSel.push(q); diskonSel.push(d)
      n = q + 2
    })
    // PENGATURAN dan CEK TARGET (gaya acuan PT Bin Umar Haromain: input biru berlatar kuning, persen %, status hijau).
    const label = isP ? 'Pendapatan' : 'HPP', total = isP ? o.totalPendapatan : o.totalHpp
    const atur = isP
      ? [['Harga min per pax', o.hargaMin], ['Harga maks per pax', o.hargaMaks], ['Kelipatan (bulat)', o.kelipatanHarga]]
      : [['HPP min per pax', o.hppMin], ['HPP maks per pax', o.hppMaks], ['Kelipatan (bulat)', o.kelipatanHpp]]
    isi(1, 9, tebal('PENGATURAN'))
    atur.forEach(([l, v], i) => { isi(2 + i, 9, l); isi(2 + i, 10, { v, s: GAYA_PAX.inputAngka }) })
    isi(5, 9, `${label} laporan keuangan`); if (Number(total) > 0) isi(5, 10, { v: Number(total), s: GAYA_PAX.inputAngka })
    isi(6, 9, 'Target sampel'); isi(6, 10, { v: o.persen / 100, s: GAYA_PAX.inputPersen })
    if (isP) { isi(7, 9, 'Selisih minimal dari HPP per pax'); isi(7, 10, { v: o.selisih, s: GAYA_PAX.inputAngka }) }
    const jumlah = isP ? hasil.total.pendapatan : hasil.total.hpp
    isi(8, 9, tebal(`CEK TARGET ${label.toUpperCase()}`))
    isi(9, 9, `${label} laporan keuangan`); isi(9, 10, { rumus: 'K5', v: Number(total) || 0, s: 4 })
    isi(10, 9, 'Target minimal'); isi(10, 10, { rumus: 'K5*K6', v: (Number(total) || 0) * o.persen / 100, s: 4 })
    isi(11, 9, 'Total sampel'); isi(11, 10, { rumus: totalSel.length ? totalSel.join('+') : '0', v: jumlah, s: 4 })
    isi(12, 9, 'Persentase sampel'); isi(12, 10, { rumus: 'IF(K5>0,K11/K5,"")', v: total > 0 ? jumlah / total : 0, s: GAYA_PAX.persenTebal })
    isi(13, 9, 'Status'); isi(13, 10, { rumus: 'IF(K11>=K10,"Target tercapai","Belum tercapai (kurang "&TEXT(K10-K11,"#,##0")&")")', s: GAYA_PAX.statusOk })
    isi(15, 9, { v: 'Warna kolom nominal = kelompok keberangkatan. Nominal tanpa warna = tidak masuk sampel.', s: GAYA_PAX.catatan })
    isi(16, 9, { v: isP ? 'Jumlah pax pendapatan mengikuti sheet HPP (teks hijau). Kolom I = cek harga bulat, dalam rentang, dan minimal HPP/pax + selisih (K7).'
      : 'Jumlah pax (biru) bisa diubah di sini; sheet Pendapatan ikut. Kolom I = cek HPP/pax dalam rentang.', s: GAYA_PAX.catatan })
    for (let r = 0; r < baris.length; r++) baris[r] ||= []
    return { lembar: { nama: J.nama, baris, lebar: [12, Math.min(60, Math.max(12, ...urut.map(r => (r.ket || '').length))), 16, 14, 30, 26, 16, 22, 28, 32, 18], beku: 1 }, paxSel, diskonSel }
  }
  const sHpp = susun(hpp || [], 'hpp')
  if (hasil.hanyaHpp) return [{ nama: 'Info', baris: [[tebal('SUSUN KEBERANGKATAN DARI HPP (PENDAPATAN MENYUSUL)')],
    [`HPP per pax ${rupiah(o.hppMin)}–${rupiah(o.hppMaks)}, kelipatan ${rupiah(o.kelipatanHpp)}; paling sedikit ${o.paxMin} pax; paling banyak ${o.perBulan || 1} keberangkatan per bulan; HPP dibayar di bulan sebelum keberangkatan.`],
    [hasil.target.hpp > 0 ? `HPP: sampel ${rupiah(hasil.total.hpp)}, target ${rupiah(hasil.target.hpp)}, ${hasil.capai.hpp ? 'tercapai' : `belum tercapai (kurang ${rupiah(hasil.target.hpp - hasil.total.hpp)})`}.` : `HPP: sampel ${rupiah(hasil.total.hpp)}; total laporan keuangan belum ada, target tidak dicek.`]], lebar: [120] }, sHpp.lembar]
  const sP = susun(pendapatan || [], 'pendapatan', sHpp.paxSel)
  const info = [[tebal('SUSUN KEBERANGKATAN PER PAX (PENDAPATAN & HPP)')],
    [hasil.dariHpp
      ? `Pendapatan per pax ${rupiah(o.hargaMin)}–${rupiah(o.hargaMaks)}, kelipatan ${rupiah(o.kelipatanHarga)}; margin pendapatan per pax ${rupiah(o.selisih)}–${rupiah(o.selisihMaks || 3_000_000)} di atas HPP per pax setelah diskon; ${Number(o.diskonMaks) > 0 ? `diskon paling banyak ${rupiah(o.diskonMaks)} per keberangkatan` : 'tanpa diskon'}${Number(o.kelipatanTotal) > 0 ? `; total pendapatan per keberangkatan kelipatan ${rupiah(o.kelipatanTotal)}` : ''}; HPP per pax ${rupiah(o.hppMin)}–${rupiah(o.hppMaks)}; paling banyak ${o.paxMaks ? `${o.paxMaks} pax dan ` : ''}3 keberangkatan per bulan; HPP dipakai paling lama 3 bulan sebelum keberangkatan.`
      : `Pendapatan per pax ${rupiah(o.hargaMin)}–${rupiah(o.hargaMaks)}, kelipatan ${rupiah(o.kelipatanHarga)}; HPP per pax ${rupiah(o.hppMin)}–${rupiah(o.hppMaks)}, kelipatan ${rupiah(o.kelipatanHpp)}.`],
    [`Pendapatan per pax paling sedikit HPP per pax + ${rupiah(o.selisih)}; jumlah pax pendapatan dan HPP sama.`],
    [`Transaksi dibayar sebelum bulan keberangkatan, pembayaran satu nama di beberapa bulan masuk satu keberangkatan, dan pelunasannya boleh s.d. tanggal 15 bulan keberangkatan (berangkat akhir bulan); satu transaksi untuk satu keberangkatan; paling banyak ${o.perBulan || 1} keberangkatan per bulan, paling sedikit ${o.paxMin} pax.`],
    [`Target ${o.persen}% dari pendapatan dan HPP laporan keuangan.`]]
  for (const j of ['gabungan']) {
    if (!hasil.keberangkatan.some(k => k.jenis === j)) continue
    const a = rentangHpp(j, opsi.aturan)
    info.push([`HPP ${JENIS_PAX[j]}${j === 'gabungan' ? ' (satu vendor tiket ditambah satu vendor hotel)' : ''}: HPP per pax ${rupiah(a.hppMin)}–${rupiah(a.hppMaks)}, kelipatan ${rupiah(a.kelipatanHpp)}; pendapatan tetap aturan umroh.`])
  }
  const lkP = Number(o.totalPendapatan) || 0, lkH = Number(o.totalHpp) || 0
  const sTotP = hasil.total.pendapatan || 0, sTotH = hasil.total.hpp || 0
  const jmlBerangkat = hasil.keberangkatan.length
  const jmlPax = hasil.keberangkatan.reduce((s, k) => s + (k.pax || 0), 0)
  const jmlDiskon = hasil.keberangkatan.filter(k => Number(k.diskon) > 0).length
  const totDiskon = hasil.keberangkatan.reduce((s, k) => s + (Number(k.diskon) || 0), 0)
  info.push([])
  info.push([tebal('RINGKASAN AUDIT (LAPORAN KEUANGAN VS SAMPEL)')])
  info.push(['Komponen', 'Laporan Keuangan', 'Sampel', '% Cakupan', 'Keterangan'].map(tebal))
  const rP = info.length + 1, rH = rP + 1, rLK = rP + 2
  const ketTarget = j => hasil.target[j] > 0 ? (hasil.capai[j] ? `Target ${o.persen}% tercapai` : `Belum tercapai (kurang ${rupiah(hasil.target[j] - hasil.total[j])})`) : 'Isi total LK untuk cek target'
  info.push(['Pendapatan', lkP > 0 ? { v: lkP, s: 3 } : '', { rumus: 'Pendapatan!K11', v: sTotP, s: 3 },
    { rumus: `IF(B${rP}>0,C${rP}/B${rP},"")`, v: lkP > 0 ? sTotP / lkP : 0, s: GAYA_PAX.persenTebal }, ketTarget('pendapatan')])
  info.push(['HPP', lkH > 0 ? { v: lkH, s: 3 } : '', { rumus: 'HPP!K11', v: sTotH, s: 3 },
    { rumus: `IF(B${rH}>0,C${rH}/B${rH},"")`, v: lkH > 0 ? sTotH / lkH : 0, s: GAYA_PAX.persenTebal }, ketTarget('hpp')])
  info.push([tebal('Laba Kotor'),
    lkP > 0 && lkH > 0 ? { rumus: `B${rP}-B${rH}`, v: lkP - lkH, s: 4 } : '',
    { rumus: `C${rP}-C${rH}`, v: sTotP - sTotH, s: 4 },
    { rumus: `IF(B${rLK}>0,C${rLK}/B${rLK},"")`, v: lkP - lkH > 0 ? (sTotP - sTotH) / (lkP - lkH) : 0, s: GAYA_PAX.persenTebal },
    'Selisih Pendapatan − HPP'])
  info.push(['Margin Laba Kotor',
    lkP > 0 && lkH > 0 ? { rumus: `IF(B${rP}>0,B${rLK}/B${rP},"")`, v: (lkP - lkH) / lkP, s: GAYA_PAX.persenTebal } : '',
    { rumus: `IF(C${rP}>0,C${rLK}/C${rP},"")`, v: sTotP > 0 ? (sTotP - sTotH) / sTotP : 0, s: GAYA_PAX.persenTebal },
    '', 'Perbandingan margin LK vs sampel'])
  info.push(['Keberangkatan & Pax', '', `${jmlBerangkat} keberangkatan, ${jmlPax} pax`, '',
    jmlDiskon ? `${jmlDiskon} keberangkatan berdiskon (total ${rupiah(totDiskon)})` : 'Tanpa diskon'])
  // Data invoice: pax, harga per pax, dan diskon merujuk sel sheet HPP/Pendapatan supaya ikut bila diubah.
  const dataInvoice = [KOLOM_INVOICE.map(tebal)]
  const validIdx = (hasil?.keberangkatan || []).map((k, w) => (!k.tanpaPendapatan && k.harga > 0 ? w : -1)).filter(w => w >= 0)
  invoicePax(hasil).forEach((inv, idx) => {
    const w = validIdx[idx], q = sHpp.paxSel[w], dSel = sP.diskonSel[w], dk = Number(inv.diskon) || 0
    const selDiskon = dSel ? { rumus: `Pendapatan!G${dSel}`, v: dk, s: 3 } : dk
    for (const b of inv.bayar) dataInvoice.push([inv.kepada, { v: tgl(inv.tanggal.split('-').reverse().join('/')), s: 2 }, inv.uraian,
      { rumus: `HPP!H${q}`, v: inv.pax, s: 3 }, { rumus: `Pendapatan!G${sP.paxSel[w]}`, v: Number(inv.harga), s: 3 }, selDiskon,
      { v: tgl(b.tanggal.split('-').reverse().join('/')), s: 2 }, b.ket, Number(b.nominal)])
  })
  return [{ nama: 'Info', baris: info, lebar: [28, 22, 24, 14, 48] }, sP.lembar, sHpp.lembar, { nama: 'Data invoice', baris: dataInvoice, lebar: [22, 14, 30, 6, 14, 12, 14, 10, 16], beku: 1 }]
}

// Invoice dari susun per pax (versi 2): satu invoice per keberangkatan, tanggal keberangkatan = tanggal 1 bulan itu
// (hanya bulannya yang diketahui), tanpa diskon karena pembayaran tepat pax x harga.
// Susun dari HPP (alur tim 14 Des 2026, contoh PT Kasab Jaya): HPP disusun dulu, pendapatan mengikuti.
// - Semua pembayaran HPP ke satu nama (nama mirip/terpotong disatukan) masuk utuh ke satu keberangkatan; satu
//   keberangkatan boleh berisi beberapa nama (visa, tiket, LA, perorangan).
// - Keberangkatan sesudah pembayaran terakhir nama-namanya: akhir bulan yang sama bila pembayaran terakhir s.d.
//   tanggal HARI_AWAL, selain itu bulan berikutnya. Pembayaran sesudah pertengahan Desember tidak dipakai.
// - Nama yang totalnya di bawah harga paket umroh terendah (hargaMin) tidak dimasukkan.
// - opsi.jumlahKeberangkatan (bawaan 3): bulan keberangkatan dipilih supaya HPP yang terpakai paling banyak dan
//   nilainya seimbang; tiap keberangkatan minimal paxMin pax.
// - Pax = total HPP / HPP per pax (rentang hppMin-hppMaks, dibulatkan ke tengah rentang). Pendapatan lalu dipilih
//   dari pembayaran sebelum tanggal keberangkatan sebesar pax x harga umroh (harga >= HPP per pax + selisih).
//   Pembayaran pendapatan satu nama tetap masuk satu keberangkatan.
// Tanggal keberangkatan dari keterangan HPP ("tiket tgl 23 feb", "lunas tanggal 3"): tanggal itu yang terdekat sejak
// tanggal pembayaran (bulan yang sama bila belum lewat, kalau sudah lewat bulan berikutnya).
const BULAN_RX = { jan: 0, feb: 1, peb: 1, mar: 2, apr: 3, mei: 4, may: 4, jun: 5, jul: 6, agu: 7, ags: 7, aug: 7, sep: 8, okt: 9, oct: 9, nov: 10, nop: 10, des: 11, dec: 11 }
// Tanggal keberangkatan dari keterangan: "tgl 13", "tanggal 13", "13/08", "13-8", "13 agustus", "tgl 23 feb".
// Tanpa bulan: tanggal itu terdekat sesudah pembayaran. Dengan bulan: bulan itu, tahun berikutnya bila sudah lewat.
export function tglDariRemark(r) {
  const ket = String(r?.ket || '')
  const [d, mo, y] = String(r?.tgl || '').split('/').map(Number)
  if (!y) return null
  let n = null, bl = null
  const mBulan = /(?:^|[^\d])(\d{1,2})\s*(?:-|\s)\s*(jan|feb|peb|mar|apr|mei|may|jun|jul|agu|ags|aug|sep|okt|oct|nov|nop|des|dec)[a-z]*\b/i.exec(ket)
  const mAngka = /(?:^|[^\d/.-])(\d{1,2})[/-](\d{1,2})(?![\d/.-])/.exec(ket)
  const mTgl = /\b(?:tgl|tanggal)\.?\s*(\d{1,2})\b/i.exec(ket)
  if (mBulan) { n = +mBulan[1]; bl = BULAN_RX[mBulan[2].toLowerCase().slice(0, 3)] }
  else if (mAngka && +mAngka[2] >= 1 && +mAngka[2] <= 12) { n = +mAngka[1]; bl = +mAngka[2] - 1 }
  else if (mTgl) n = +mTgl[1]
  if (n == null || n < 1 || n > 31) return null
  let th = y
  if (bl == null) { bl = mo - 1; if (n < d) { bl++; if (bl > 11) { bl = 0; th++ } } }
  else if (bl < mo - 1 || (bl === mo - 1 && n < d)) th++
  const maks = new Date(Date.UTC(th, bl + 1, 0)).getUTCDate()
  const hasil = new Date(Date.UTC(th, bl, Math.min(n, maks)))
  // Angka di catatan transfer (mis. "TRF 2 MEI") bukan tanggal keberangkatan bila jatuh lebih dari 3 bulan sesudah bayar.
  if ((hasil - Date.UTC(y, mo - 1, d)) / 864e5 > 92) return null
  return tglDariDate(hasil)
}
export function susunDariHpp(P, H, opsi = {}) {
  // Cara bawaan sejak 15 Des 2026: potongan per nama (susunPotongNama). Cara lama tetap ada untuk opsi.caraLama.
  if (!opsi.caraLama) return susunTerbaik(P, H, opsi)
  // Bila ada keberangkatan yang pendapatannya tidak cukup, nama HPP kecil dikeluarkan bertahap (batas total per nama
  // naik: Rp50 juta, Rp100 juta, ...) supaya keberangkatan lebih sedikit tapi semuanya berpendapatan (permintaan
  // tim 14 Des 2026, contoh PT Kasab Jaya).
  // Batas pax wajar per keberangkatan dimulai dari 15% omzet LK (audit KAP: hindari 1 keberangkatan >Rp1 M pada omzet
  // Rp5 M); bila target 50% belum tercapai karena ada pembayar tunggal besar, dilonggarkan bertahap ke 18%, 22%, lalu
  // tanpa plafon (batas 45 pax dihapus 17 Des 2026).
  const kosong = h => h.keberangkatan.filter(k => k.tanpaPendapatan).length
  const capaiSemua = h => h.capai.pendapatan !== false && h.capai.hpp !== false
  const cobaBatas = opsiPakai => {
    let best = susunDariHppBatas(P, H, opsiPakai, 0)
    for (const batas of [50e6, 100e6, 150e6, 200e6]) {
      if (!kosong(best)) break
      const h = susunDariHppBatas(P, H, opsiPakai, batas)
      if (kosong(h) < kosong(best) || (kosong(h) === kosong(best) && h.total.pendapatan > best.total.pendapatan)) best = h
    }
    return best
  }
  const porsiList = Number(opsi.totalPendapatan) > 0 ? [0.15, 0.18, 0.22, 1] : [1]
  let terbaik = null
  for (const porsiOmzet of porsiList) {
    const h = cobaBatas({ ...opsi, porsiOmzet })
    if (!terbaik || (capaiSemua(h) && !capaiSemua(terbaik))
      || (!capaiSemua(terbaik) && h.total.pendapatan + h.total.hpp > terbaik.total.pendapatan + terbaik.total.hpp)) {
      terbaik = h
    }
    if (capaiSemua(h) && !kosong(h)) break
  }
  return terbaik
}
// Sisa transaksi bernama sama (HPP maupun pendapatan) ditempel ke keberangkatan yang sudah memuat nama itu, bila dibayar
// sebelum tanggal keberangkatan dan paling lama 3 bulan sebelumnya. Pax dan harga dihitung ulang; tempelan hanya dipakai
// bila aturan tetap terpenuhi (HPP per pax dalam rentang, pendapatan per pax paling sedikit `selisih` di atasnya,
// paling banyak paxMaks, diskon paling banyak diskonMaks). Permintaan tim 15 Des 2026.
export const samaNama = (x, y) => { const p = kunciNamaPax(x), q = kunciNamaPax(y)
  return p !== '(tanpa nama)' && q !== '(tanpa nama)' && (p === q || (Math.min(p.length, q.length) >= 8 && (p.startsWith(q) || q.startsWith(p)))) }
function hitungPax(totalP, totalH, a) {
  const dMaks = Number(a.diskonMaks) || 0, kel = a.kelipatanHarga || 1_000_000
  if (!totalBulat(totalP, a)) return null
  for (let n = Math.max(1, a.paxMin || 1, Math.ceil(totalH / a.hppMaks)); n <= Math.min(a.paxMaks || Infinity, Math.floor(totalH / a.hppMin)); n++) {
    const h = Math.ceil(totalP / n / kel) * kel, dk = n * h - totalP
    if (h >= a.hargaMin && h <= a.hargaMaks && dk >= 0 && dk <= dMaks && totalP / n - totalH / n >= a.selisih && totalP / n - totalH / n <= (a.selisihMaks || Infinity)) return { n, h, dk }
  }
  return null
}
export function tempelNamaSama(keberangkatan, P, H, a, tidakDipakai = []) {
  const pakaiP = new Terpakai(keberangkatan.flatMap(k => k.pendapatan)), pakaiH = new Terpakai(keberangkatan.flatMap(k => k.hpp))
  const dalam = (r, k) => hariKe(r.tgl) <= hariKe(k.tanggal) - JARAK_BAYAR_MIN
  const dekat = (u, k) => { const d = hariKe(k.tanggal) - hariKe(u.tgl); return d > 0 && d <= 92 }
  for (const k of keberangkatan) {
    if (k.tanpaPendapatan || k.dariRemark) continue
    const tp = (P || []).filter(r => !pakaiP.has(r) && r.nominal > 0 && dalam(r, k) && k.pendapatan.some(x => samaNama(x, r)))
    const th = (H || []).filter(r => !pakaiH.has(r) && r.nominal > 0 && dalam(r, k) && k.hpp.some(x => samaNama(x, r)))
    if (!tp.length && !th.length) continue
    const sp = k.pendapatan.reduce((t, r) => t + r.nominal, 0), sh = k.totalHpp
    const jp = tp.reduce((t, r) => t + r.nominal, 0), jh = th.reduce((t, r) => t + r.nominal, 0)
    let ditempel = false
    for (const [ap, ah] of [[tp, th], [tp, []], [[], th]]) {
      if (!ap.length && !ah.length) continue
      const nP = sp + (ap === tp ? jp : 0), nH = sh + (ah === th ? jh : 0)
      const c = hitungPax(nP, nH, a)
      if (!c) continue
      ap.forEach(r => pakaiP.add(r)); ah.forEach(r => pakaiH.add(r))
      const urut = (x, y) => hariKe(x.tgl) - hariKe(y.tgl)
      k.pendapatan = [...k.pendapatan, ...ap].sort(urut); k.hpp = [...k.hpp, ...ah].sort(urut)
      Object.assign(k, { pax: c.n, harga: c.h, diskon: c.dk, totalPendapatan: nP, totalHpp: nH, hppPax: Math.round(nH / c.n) })
      ditempel = true
      break
    }
    if (ditempel || !th.length) continue
    // HPP nama sama butuh pax tambahan: pendapatan diambil dari nama lain yang sama sekali belum terpakai (satu nama
    // utuh, tidak pernah terpecah ke keberangkatan lain), dibayar sebelum tanggal keberangkatan.
    const dipakaiNama = r => P.some(x => pakaiP.has(x) && samaNama(x, r))
    const units = satukanNama((P || []).filter(r => !pakaiP.has(r) && r.nominal > 0 && !dipakaiNama(r)), Infinity, 3)
      .filter(u => dekat(u, k))
    if (!units.length) continue
    const nH = sh + jh, kel = a.kelipatanHarga || 1_000_000, dMaks = Number(a.diskonMaks) || 0
    const j = jangkauan(units, [10_000, 1_000], (a.paxMaks || 120) * a.hargaMaks)
    let pilih = null
    for (let n = Math.max(k.pax, Math.ceil(nH / a.hppMaks)); n <= Math.min(a.paxMaks || Infinity, Math.floor(nH / a.hppMin)) && !pilih; n++) {
      if (Number(a.totalPendapatan) > 0 && n * a.hargaMin > Number(a.totalPendapatan) * 0.2) break
      for (let h = Math.max(a.hargaMin, Math.ceil((nH / n + a.selisih) / kel) * kel); h <= Math.min(a.hargaMaks, Math.ceil((nH / n + (a.selisihMaks || Infinity)) / kel) * kel) && !pilih; h += kel)
        for (let st = stepTotal(a), dk = Math.max(0, Math.ceil((n * h - nH - (a.selisihMaks || Infinity) * n) / st) * st); dk <= Math.min(dMaks, n * h - nH - a.selisih * n) && !pilih; dk += st) { const kurang = n * h - dk - sp; if (kurang > 0 && j.ada(kurang)) pilih = { n, h, dk, u: j.ambil(kurang) } }
    }
    if (!pilih) continue
    const tambah = pilih.u.flatMap(u => u.isi || [u])
    tambah.forEach(r => pakaiP.add(r)); th.forEach(r => pakaiH.add(r))
    const urut = (x, y) => hariKe(x.tgl) - hariKe(y.tgl)
    k.pendapatan = [...k.pendapatan, ...tambah].sort(urut); k.hpp = [...k.hpp, ...th].sort(urut)
    const nP = k.pendapatan.reduce((t, r) => t + r.nominal, 0)
    Object.assign(k, { pax: pilih.n, harga: pilih.h, diskon: pilih.dk, totalPendapatan: nP, totalHpp: nH, hppPax: Math.round(nH / pilih.n) })
  }
  return keberangkatan
}

function susunDariHppBatas(P, H, opsi, batasNama) {
  const a = { ...PAX, ...opsi }
  const persen = Number(a.persen) || 0
  const target = { pendapatan: (Number(opsi.totalPendapatan) || 0) * persen / 100, hpp: (Number(opsi.totalHpp) || 0) * persen / 100 }
  const desemberLewat = r => { const [d, m] = String(r.tgl).split('/').map(Number); return m === 12 && d > (opsi.akhirDesember ?? 15) }
  const tidakDipakai = []
  const Hok = (H || []).filter(r => r.nominal > 0 && !(desemberLewat(r) && tidakDipakai.push({ nama: r.nama || namaPihak(r.ket || ''), total: r.nominal, alasan: 'sesudah pertengahan Desember' })))
  // HPP yang keterangannya menyebut tanggal ("tiket tgl 23", "umroh tanggal 13") menjadi keberangkatan pasti di tanggal
  // itu (tanggal tersebut yang terdekat sejak pembayaran: "umroh tgl 13" dibayar 1 Agustus = 13 Agustus); satu tanggal
  // satu keberangkatan (permintaan tim 14 Des 2026). Pelunasan nama yang sama tanpa tanggal di bulan itu, sebelum
  // tanggal keberangkatan ("lunas semua"), ikut. Yang totalnya di bawah HPP satu pax disusun seperti biasa.
  const pasti = new Map()
  for (const r of Hok) {
    const t = opsi.tglRemark === false ? null : tglDariRemark(r)
    if (!t) continue
    if (!pasti.has(t)) pasti.set(t, { rows: [], tgl: t })
    pasti.get(t).rows.push(r)
  }
  const kunciP = kelompokNamaMirip(Hok.map(r => ({ ...r, nama: r.nama || namaPihak(r.ket || '') })))
  const kunciR = r => kunciP({ ...r, nama: r.nama || namaPihak(r.ket || '') })
  const masuk = new Set([...pasti.values()].flatMap(p => p.rows))
  for (const p of pasti.values()) {
    const nama = new Set(p.rows.map(kunciR))
    for (const r of Hok) if (!masuk.has(r) && !tglDariRemark(r) && /\b(lunas|pelunasan)\b/i.test(String(r.ket || '')) && nama.has(kunciR(r)) && bulanKe(r.tgl) === bulanKe(p.tgl) && hariKe(r.tgl) <= hariKe(p.tgl)) { p.rows.push(r); masuk.add(r) }
  }
  for (const [t, p] of [...pasti]) if (p.rows.reduce((s, r) => s + r.nominal, 0) < a.hppMin) { pasti.delete(t); for (const r of p.rows) masuk.delete(r) }
  const Hbiasa = Hok.filter(r => !masuk.has(r))
  const kunciDari = kelompokNamaMirip(Hbiasa.map(r => ({ ...r, nama: r.nama || namaPihak(r.ket || '') })))
  const per = new Map()
  for (const r of Hbiasa) {
    const k = kunciDari({ ...r, nama: r.nama || namaPihak(r.ket || '') })
    const kk = k === '(tanpa nama)' ? `#${per.size}` : k
    if (!per.has(kk)) per.set(kk, { nama: r.nama || namaPihak(r.ket || ''), rows: [], total: 0 })
    const g = per.get(kk); g.rows.push(r); g.total += r.nominal
  }
  const grup = []
  for (const g of per.values()) {
    if (g.total < a.hargaMin) { tidakDipakai.push({ nama: g.nama, total: g.total, alasan: 'di bawah harga paket umroh' }); continue }
    if (g.total < batasNama) { tidakDipakai.push({ nama: g.nama, total: g.total, alasan: `di bawah ${rupiah(batasNama)}, dikurangi supaya pendapatan cukup` }); continue }
    // Jamaah perorangan: satu nama selalu satu keberangkatan, siap sesudah pembayaran terakhirnya (permintaan tim
    // 15 Des 2026). Vendor/badan usaha (agen, hotel, tiket) diisi per pembayaran urut tanggal seperti sebelumnya.
    const siapDari = r => bulanKe(r.tgl) + ((Number(String(r.tgl).split('/')[0]) || 0) <= HARI_AWAL ? 0 : 1)
    // Jamaah yang membayar beberapa kali dan cukup untuk satu keberangkatan: semua pembayarannya satu keberangkatan.
    // Tanggal: hari kerja terakhir bulan pembayaran terakhir (contoh tim 15 Des 2026: lunas 25/08 berangkat 29/08);
    // bila pembayaran terakhir sudah lewat hari itu, bulan berikutnya. Desember seminggu sesudah pembayaran terakhir
    // (paling lambat tanggal 20).
    if (opsi.namaUtuh !== 'tidak' && perorangan(g.rows) && g.rows.length >= 2 && g.total >= a.paxMin * a.hppMin) {
      const akhir = g.rows.reduce((x, r) => (hariKe(r.tgl) > hariKe(x.tgl) ? r : x))
      const bA = bulanKe(akhir.tgl)
      const tgl = tanggalPasti(hariKe(tanggalBerangkat(bA)) > hariKe(akhir.tgl) || bA % 12 === 11 ? bA : bA + 1, akhir.tgl)
      pasti.set(`${g.nama}#${tgl}`, { rows: g.rows, tgl, utuh: true })
      continue
    }
    const rentang = bulanKe(g.rows.reduce((x, r) => (hariKe(r.tgl) > hariKe(x.tgl) ? r : x)).tgl) - bulanKe(g.rows.reduce((x, r) => (hariKe(r.tgl) < hariKe(x.tgl) ? r : x)).tgl)
    // Jamaah perorangan selalu utuh satu keberangkatan (pilihan tim 15 Des 2026); yang kecil masuk keberangkatan bulan
    // sesudah pembayaran terakhirnya bersama nama lain.
    const utuh = opsi.namaUtuh !== 'tidak'
    if (perorangan(g.rows) && utuh) {
      const akhir = g.rows.reduce((x, r) => (hariKe(r.tgl) > hariKe(x.tgl) ? r : x))
      grup.push({ nama: g.nama, rows: g.rows, total: g.total, siap: siapDari(akhir) })
    } else for (const r of g.rows) grup.push({ nama: g.nama, rows: [r], total: r.nominal, siap: siapDari(r) })
  }
  const minHpp = a.paxMin * a.hppMin
  // Bulan demi bulan (permintaan tim 14 Des 2026): pembayaran HPP dipakai keberangkatan bulan sesudahnya. Bila
  // belum cukup untuk minimal pax, atau pendapatannya belum ketemu, sisanya bergulir ke bulan berikutnya; tidak
  // ditahan sampai akhir tahun selama bulan sebelumnya bisa berangkat. Pendapatan yang terpakai tidak dipakai lagi.
  const keberangkatan = []
  let antre = [], Psisa = (P || []).filter(r => r.nominal > 0)
  const kPasti = []
  const cadangan = [...pasti.values()].filter(p => p.utuh).flatMap(p => p.rows)
  // Keberangkatan satu nama utuh dipasangkan lebih dulu, yang HPP-nya terbesar duluan (paling sulit dicarikan
  // pendapatan), baru yang bertanggal dari keterangan.
  const totalRows = p => p.rows.reduce((x, r) => x + r.nominal, 0)
  for (const p of [...pasti.values()].sort((x, y) => (y.utuh ? 1 : 0) - (x.utuh ? 1 : 0) || (x.utuh ? totalRows(y) - totalRows(x) : 0) || hariKe(x.tgl) - hariKe(y.tgl))) {
    const br = [{ bulan: bulanKe(p.tgl), tanggal: p.tgl, nama: [...new Set(p.rows.map(r => r.nama || namaPihak(r.ket || '')))].join(', '), hpp: p.rows }]
    // Satu nama utuh tidak dibatasi 45 pax ("tidak ada batas selama nama sama", 15 Des 2026): pax mengikuti rentang HPP per pax.
    const c = pasangPendapatan(br, Psisa, { ...opsi, paxMin: 1, cadangan, ...(p.utuh ? { paxMaks: Infinity } : {}) }).keberangkatan[0]
    if (!c) continue
    if (p.utuh && c.tanpaPendapatan) { tidakDipakai.push({ nama: br[0].nama, total: c.totalHpp, alasan: 'pendapatan tidak cukup untuk keberangkatan nama ini' }); continue }
    c.dariRemark = true; kPasti.push(c)
    if (!c.tanpaPendapatan) { const u = new Terpakai(c.pendapatan); Psisa = Psisa.filter(r => !u.has(r)) }
  }
  const bulanSiap = grup.map(g => g.siap)
  const ulang = new Map()
  for (let b = Math.min(...bulanSiap); grup.length && b <= Math.max(...bulanSiap); b++) {
    if (!ulang.has(b)) antre.push(...grup.filter(g => g.siap === b))
    // Pembayaran HPP yang sudah lebih dari 3 bulan menunggu tidak dipakai (jamaah tidak membayar jauh sebelum berangkat).
    for (const g of antre.filter(g => b - g.siap > 3)) tidakDipakai.push({ nama: g.nama, total: g.total, alasan: 'lebih dari 3 bulan sebelum keberangkatan' })
    antre = antre.filter(g => b - g.siap <= 3)
    if (antre.reduce((s, g) => s + g.total, 0) < minHpp) continue
    // Pendapatan belum cukup untuk seluruh antrean: coba dengan pembayaran HPP paling awal saja (yang terbaru
    // bergulir ke bulan berikutnya), dikurangi bertahap sampai batas minimal pax.
    antre.sort((x, y) => hariKe(x.rows[0].tgl) - hariKe(y.rows[0].tgl))
    let k = null, ambil = 0
    const langkah = antre.length <= 24 ? 1 : Math.ceil(antre.length / 24)
    // Batas pax wajar mengikuti skala omzet LK (audit KAP): porsiOmzet bertahap (15% → 18% → 22% → tanpa batas)
    // agar travel omzet Rp5 M tidak menumpuk > Rp1 M di satu keberangkatan selama target 50% tetap tercapai.
    const hargaRata = (a.hargaMin + a.hargaMaks) / 2
    const porsi = Number(opsi.porsiOmzet) || 1
    const paxBatasOmzet = Number(opsi.totalPendapatan) > 0 && porsi < 1
      ? Math.max(Math.max(a.paxMin, 15), Math.floor((Number(opsi.totalPendapatan) * porsi) / hargaRata))
      : (Number(a.paxMaks) || Infinity)
    const paxMaksPakai = Math.min(Number(a.paxMaks) || Infinity, paxBatasOmzet)
    const maksHpp = paxMaksPakai * a.hppMin
    const kunciCalon = `${b}-${keberangkatan.filter(x => x.bulan === b).length}`
    const paxKunci = opsi.paxTetap?.[kunciCalon] ?? opsi.paxTetap?.[b]
    if (paxKunci === 0) { for (const g of antre) tidakDipakai.push({ nama: g.nama, total: g.total, alasan: 'keberangkatan dimatikan (pax 0)' }); antre = []; continue }
    for (let n = antre.length; n > 0 && !k; n -= langkah) {
      const isi = antre.slice(0, n)
      if (isi.reduce((s, g) => s + g.total, 0) < minHpp) break
      if (isi.reduce((s, g) => s + g.total, 0) > maksHpp) continue
      const br = [{ bulan: b, kunci: kunciCalon, nama: [...new Set(isi.map(g => g.nama))].join(', '), hpp: isi.flatMap(g => g.rows) }]
      const c = pasangPendapatan(br, Psisa, { ...opsi, paxMaks: paxMaksPakai, cadangan }).keberangkatan[0]
      if (c && !c.tanpaPendapatan) { k = c; ambil = n }
    }
    if (!k) continue
    k.kunci = kunciCalon; keberangkatan.push(k); antre = antre.slice(ambil)
    const pakaiP = new Terpakai(k.pendapatan); Psisa = Psisa.filter(r => !pakaiP.has(r))
    // Antrean dipotong karena batas pax: sisanya boleh menjadi keberangkatan berikutnya di bulan yang sama (paling
    // banyak 3 per bulan), supaya HPP tidak terbuang.
    ulang.set(b, (ulang.get(b) || 0) + 1)
    if (ambil && antre.reduce((s, g) => s + g.total, 0) >= minHpp && ulang.get(b) < 3) { b--; continue }
  }
  // Bila satu bulan dipecah jadi 2–3 keberangkatan (batas pax), mundurkan tanggal keberangkatan sebelumnya ke hari
  // kerja yang masih sesudah pembayaran terakhirnya agar tiap keberangkatan punya tanggal dan nama grup yang berbeda.
  const dipakaiTgl = new Set(kPasti.map(x => x.tanggal).filter(Boolean))
  for (let idx = keberangkatan.length - 1; idx >= 0; idx--) {
    const k = keberangkatan[idx]
    if (!k.tanggal || !dipakaiTgl.has(k.tanggal)) { if (k.tanggal) dipakaiTgl.add(k.tanggal); continue }
    const [dd, m, y] = k.tanggal.split('/').map(Number)
    const batasBayar = [...k.pendapatan, ...k.hpp].reduce((mx, r) => Math.max(mx, hariKe(r.tgl)), 0)
    const dt = new Date(Date.UTC(y, m - 1, dd - 1))
    let ketemu = null
    while (dt.getUTCMonth() === m - 1) {
      hariKerjaMundur(dt)
      if (dt.getUTCMonth() !== m - 1) break
      const c = tglDariDate(dt)
      if (hariKe(c) <= batasBayar) break
      if (!dipakaiTgl.has(c)) { ketemu = c; break }
      dt.setUTCDate(dt.getUTCDate() - 1)
    }
    if (ketemu) {
      const [nd, nm, ny] = ketemu.split('/').map(Number)
      k.tanggal = ketemu
      k.nama = `${String(nd).padStart(2, '0')} ${BULAN[nm - 1]} ${ny}`
      dipakaiTgl.add(ketemu)
    }
  }
  keberangkatan.push(...kPasti)
  keberangkatan.sort((x, y) => hariKe(x.tanggal || tanggalBerangkat(x.bulan)) - hariKe(y.tanggal || tanggalBerangkat(y.bulan)))
  // Zona ideal sampling audit KAP: bila target Pendapatan & HPP terisi dan hasil jauh melebihi target (> 1,3x),
  // pilih subset keberangkatan yang tetap mencapai kedua target, tersebar antar bulan, dan meminimalkan diskon.
  const terkunci = new Set(Object.keys(opsi.paxTetap || {}).filter(k => opsi.paxTetap[k] > 0))
  const totPAwal = keberangkatan.reduce((s, x) => s + x.totalPendapatan, 0), totHAwal = keberangkatan.reduce((s, x) => s + x.totalHpp, 0)
  if (target.pendapatan > 0 && target.hpp > 0 && !terkunci.size && keberangkatan.length > 3 && keberangkatan.length <= 16
    && totPAwal > target.pendapatan * 1.3 && totHAwal > target.hpp * 1.3) {
    const wajibMask = keberangkatan.reduce((m, k, i) => (k.dariRemark ? m | (1 << i) : m), 0)
    const minBulan = Math.min(3, new Set(keberangkatan.map(k => k.bulan)).size)
    let bestMask = (1 << keberangkatan.length) - 1, bestSkor = Infinity
    const batasIdealP = target.pendapatan * 1.3, batasIdealH = target.hpp * 1.3
    for (let mask = 1; mask < (1 << keberangkatan.length); mask++) {
      if ((mask & wajibMask) !== wajibMask) continue
      let sp = 0, sh = 0, nDiskon = 0, totDiskon = 0
      const bln = new Set()
      for (let i = 0; i < keberangkatan.length; i++) if (mask & (1 << i)) {
        const k = keberangkatan[i]
        sp += k.totalPendapatan; sh += k.totalHpp; bln.add(k.bulan)
        if (k.diskon > 0) { nDiskon++; totDiskon += k.diskon }
      }
      if (sp < target.pendapatan || sh < target.hpp || bln.size < minBulan) continue
      // Prioritas: (1) hindari keberangkatan melebihi 20% omzet LK bila ada pilihan wajar, (2) sesedikit mungkin
      // keberangkatan berdiskon, (3) total diskon terkecil, (4) dalam zona 50–65% LK dan tersebar antar bulan.
      const batasWajarK = Number(opsi.totalPendapatan) > 0 ? Number(opsi.totalPendapatan) * 0.2 : Infinity
      let nBesar = 0
      for (let i = 0; i < keberangkatan.length; i++) if ((mask & (1 << i)) && keberangkatan[i].totalPendapatan > batasWajarK) nBesar++
      const lewatP = Math.max(0, sp - batasIdealP), lewatH = Math.max(0, sh - batasIdealH)
      const skor = nBesar * 1e14 + nDiskon * 1e13 + totDiskon * 1e4 + (lewatP + lewatH) * 2 + (sp - target.pendapatan) + (sh - target.hpp) - bln.size * 5e7
      if (skor < bestSkor) { bestSkor = skor; bestMask = mask }
    }
    if (bestMask !== (1 << keberangkatan.length) - 1) {
      const dipilih = []
      keberangkatan.forEach((k, i) => {
        if (bestMask & (1 << i)) dipilih.push(k)
        else tidakDipakai.push({ nama: k.agen || k.nama, total: k.totalHpp, alasan: 'target sampel sudah tercapai (dipangkas agar di zona ideal 50–65%)' })
      })
      keberangkatan.length = 0; keberangkatan.push(...dipilih)
    }
  }
  tempelNamaSama(keberangkatan, P, Hok, { ...a, totalPendapatan: opsi.totalPendapatan }, tidakDipakai)
  // Kunci tidak dinomori ulang setelah diurutkan, supaya pax yang diketik di tabel tetap mengenai keberangkatan yang sama.
  const kunciAda = new Set()
  keberangkatan.forEach((k, idx) => {
    if (!k.kunci || k.dariRemark) k.kunci = k.dariRemark ? `${k.bulan}-t${k.tanggal}` : `${k.bulan}-${idx}`
    if (kunciAda.has(k.kunci)) k.kunci = `${k.kunci}-${idx}` // dua keberangkatan di tanggal yang sama
    kunciAda.add(k.kunci)
  })
  const sisa = new Map(); for (const g of antre) sisa.set(g.nama, (sisa.get(g.nama) || 0) + g.total)
  for (const [nama, total] of sisa) tidakDipakai.push({ nama, total, alasan: 'sisa akhir tahun: belum cukup untuk keberangkatan atau pendapatan sebelum tanggalnya tidak cukup' })
  const hp = pasangPendapatan([], P, opsi)
  const total = { pendapatan: keberangkatan.reduce((s, x) => s + x.totalPendapatan, 0), hpp: keberangkatan.reduce((s, x) => s + x.totalHpp, 0) }
  return { ...hp, keberangkatan, total, capai: { pendapatan: hp.target.pendapatan > 0 ? total.pendapatan >= hp.target.pendapatan : null, hpp: hp.target.hpp > 0 ? total.hpp >= hp.target.hpp : null }, tidakDipakai }
}

// Pendapatan untuk keberangkatan yang HPP-nya sudah ditetapkan (dari susunDariHpp, atau susunan HPP tim sendiri).
// berangkat: [{ bulan, tanggal? 'dd/mm/yyyy', nama?, hpp: [rows] }]. Tanggal bawaan: hari kerja terakhir bulan itu
// (Senin–Jumat). Desember: paling lambat tanggal 20 (hari kerja), lalu setelah pendapatan dipilih dimajukan ke
// seminggu sesudah transaksi terakhir keberangkatan itu (tanggalDesember).
const tglDariDate = d => `${String(d.getUTCDate()).padStart(2, '0')}/${String(d.getUTCMonth() + 1).padStart(2, '0')}/${d.getUTCFullYear()}`
const hariKerjaMundur = d => { while (d.getUTCDay() === 0 || d.getUTCDay() === 6) d.setUTCDate(d.getUTCDate() - 1); return d }
export function tanggalBerangkat(b) {
  const th = Math.floor(b / 12), bl = b % 12
  return tglDariDate(hariKerjaMundur(new Date(Date.UTC(th, bl === 11 ? 11 : bl + 1, bl === 11 ? 20 : 0))))
}
// Desember: seminggu sesudah transaksi terakhir, paling lambat tanggal 20; hari kerja, dan tetap sesudah transaksi itu.
// Tanggal keberangkatan pasti untuk keterangan invoice bila yang ada hanya bulannya: hari kerja terakhir bulan itu,
// Desember seminggu sesudah pembayaran terakhir (paling lambat tanggal 20).
export function tanggalPasti(b, tglTerakhir) {
  return b % 12 === 11 && tglTerakhir ? tanggalDesember(Math.floor(b / 12), tglTerakhir) : tanggalBerangkat(b)
}
const terakhir = rows => rows.reduce((m, r) => (!m || hariKe(r.tgl) > hariKe(m) ? r.tgl : m), '')

export function tanggalDesember(th, tglTerakhir) {
  const batas = hariKerjaMundur(new Date(Date.UTC(th, 11, 20)))
  const akhir = hariKe(tglTerakhir) * 864e5
  let d = new Date(Math.min(akhir + 7 * 864e5, batas.getTime()))
  d = hariKerjaMundur(d)
  while (d.getTime() <= akhir || d.getUTCDay() === 0 || d.getUTCDay() === 6) d = new Date(d.getTime() + 864e5)
  return tglDariDate(d)
}
// Pax = total HPP / HPP per pax (dekat tengah rentang); pendapatan = pembayaran sebelum tanggal keberangkatan sebesar
// pax x harga umroh (harga >= HPP per pax + selisih), satu nama pembayar tetap satu keberangkatan.
// Transfer dari rekening PT sendiri ("PTKRISMAMAKK") boleh dipakai sampai 8 bulan sebelum keberangkatan (keputusan tim
// 15 Des 2026: transfer Januari boleh untuk keberangkatan Agustus); nama lain tetap paling lama 6 bulan.
const JARAK_REKENING_PT = 245
const rekeningPt = u => (u.isi || [u]).every(r => /^PT[A-Z]{4}/i.test(String(r.nama || '').trim()))
export function pasangPendapatan(berangkat, P, opsi = {}) {
  const a = { ...PAX, ...opsi }, persen = Number(a.persen) || 0
  const target = { pendapatan: (Number(opsi.totalPendapatan) || 0) * persen / 100, hpp: (Number(opsi.totalHpp) || 0) * persen / 100 }
  // Jamaah satu nama selalu satu keberangkatan walau membayar berbulan-bulan; agen/badan usaha dipecah per 3 bulan.
  const units = satukanNama((P || []).filter(r => r.nominal > 0), Infinity, 3, !opsi.ptUtuh)
  const tengah = (a.hppMin + a.hppMaks) / 2
  const data = berangkat.map((x, i) => {
    const b = x.bulan
    const hpp = [...x.hpp].sort((p, q) => hariKe(p.tgl) - hariKe(q.tgl))
    const totalHpp = hpp.reduce((s, r) => s + r.nominal, 0)
    const tgl = x.tanggal || tanggalBerangkat(b)
    const nMin = Math.max(a.paxMin, Math.ceil(totalHpp / a.hppMaks))
    const nMaksRaw = Math.max(nMin, Math.floor(totalHpp / a.hppMin))
    const nMaks = Number(a.paxMaks) > 0 ? Math.min(nMaksRaw, Number(a.paxMaks)) : nMaksRaw
    const nTengah = Math.min(nMaks, Math.max(nMin, Math.round(totalHpp / tengah)))
    const kunci = x.kunci || `${b}-${i}`
    const tetap = opsi.paxTetap?.[kunci] ?? opsi.paxTetap?.[b]
    const daftarN = tetap > 0 ? [Math.round(tetap)] : tetap === 0 ? []
      : [nTengah, ...Array.from({ length: nMaks - nMin + 1 }, (_, j) => nMin + j).filter(n => n !== nTengah).sort((p, q) => Math.abs(p - nTengah) - Math.abs(q - nTengah))]
    return { x, i, b, tgl, hari: hariKe(tgl), hpp, totalHpp, nTengah: tetap > 0 ? Math.round(tetap) : nTengah, daftarN, lewati: tetap === 0 }
  }).filter(d => !d.lewati)
  // Satu kali pengisian: keberangkatan diisi menurut `urutan`, kolam pembayaran diurutkan `urut` (yang di depan lebih
  // dulu dipakai). Pembayaran satu nama tetap satu unit, jadi tidak pernah terpecah ke keberangkatan lain.
  const jarakBayar = Number(opsi.jarakBayar) > 0 ? Number(opsi.jarakBayar) : 92
  const isi = (urutan, urut) => {
    const pil = [], pakai = new Set()
    for (const k of urutan) {
      const d = data[k]
      // Pembayaran (terakhir) jamaah paling lama 3 bulan sebelum keberangkatan: Januari untuk Februari–April, bukan Mei.
      // Nama yang membayar berbulan-bulan tetap satu keberangkatan sesudah pembayaran terakhirnya.
      // Nama pendapatan yang sama dengan nama di HPP keberangkatan ini tidak dibatasi jaraknya (permintaan tim 15 Des 2026).
      // Pendapatan atas nama jamaah HPP utuh (opsi.cadangan) hanya untuk keberangkatan nama itu sendiri.
      const milikSendiri = u => (d.x.hpp || []).some(h => samaNama(h, u))
      // Pembayaran paling lambat JARAK_BAYAR_MIN hari sebelum berangkat (keputusan tim 17 Des 2026: bayar 23/11 tidak untuk
      // keberangkatan 24/11).
      const pool = units.filter(u => !pakai.has(u) && hariKe(terakhir(u.isi || [u])) <= d.hari - JARAK_BAYAR_MIN && (d.hari - hariKe(u.tgl) <= (rekeningPt(u) ? JARAK_REKENING_PT : jarakBayar) || milikSendiri(u))
        && (!opsi.cadangan?.length || milikSendiri(u) || !opsi.cadangan.some(h => samaNama(h, u))))
      const sisaK = urutan.length - pil.filter(Boolean).length
      const bag = Math.max(0, target.pendapatan - pil.reduce((t, c) => t + (c ? c.n * c.h - c.diskon : 0), 0)) / Math.max(1, sisaK)
      const j = jangkauan(pool, [10_000, 1_000], d.daftarN.reduce((m, n) => Math.max(m, n), 0) * a.hargaMaks, urut(d))
      let c = null
      // Utamakan kombinasi yang pas tanpa diskon di semua pilihan pax yang memenuhi rentang HPP dulu.
      for (const n of d.daftarN) {
        const hMin = Math.max(a.hargaMin, Math.ceil((d.totalHpp / n + a.selisih) / a.kelipatanHarga) * a.kelipatanHarga)
        let pilihH = null
        const hAtas = Math.min(a.hargaMaks, Math.ceil((d.totalHpp / n + (a.selisihMaks || Infinity)) / a.kelipatanHarga) * a.kelipatanHarga)
        for (let h = hMin; h <= hAtas; h += a.kelipatanHarga) if (n * h - d.totalHpp <= (a.selisihMaks || Infinity) * n && j.ada(n * h) && (pilihH == null || (bag > 0 && Math.abs(n * h - bag) < Math.abs(n * pilihH - bag)))) pilihH = h
        if (pilihH != null) { c = { n, h: pilihH, diskon: 0, pilih: j.ambil(n * pilihH) }; break }
      }
      // Baru bila tidak ada satu pun pax yang pas tanpa diskon, izinkan diskon paling banyak diskonMaks (Rp5 juta).
      const dMaks = Number(a.diskonMaks) || 0
      if (!c && dMaks > 0) {
        for (const n of d.daftarN) {
          const hMin = Math.max(a.hargaMin, Math.ceil((d.totalHpp / n + a.selisih) / a.kelipatanHarga) * a.kelipatanHarga)
          for (let h = hMin; h <= Math.min(a.hargaMaks, Math.ceil((d.totalHpp / n + (a.selisihMaks || Infinity)) / a.kelipatanHarga) * a.kelipatanHarga) && !c; h += a.kelipatanHarga)
            {
              // Diskon terkecil (kelipatan Rp1.000) yang membuat n × h − diskon terjangkau: jumlah terjangkau terbesar di
              // bawah n × h − diskon terkecil. Sama dengan mencoba diskon satu per satu dari yang terkecil.
              const st = stepTotal(a)
              const dkMin = Math.max(st, Math.ceil((n * h - d.totalHpp - (a.selisihMaks || Infinity) * n) / st) * st)
              const dkMaks = Math.min(dMaks, n * h - d.totalHpp - a.selisih * n)
              let jml = dkMin <= dkMaks ? j.bawah(n * h - dkMin) : -1
              // Total bulat: jumlah terjangkau kelipatan st terbesar di rentang diskon.
              if (jml > 0 && (n * h - jml) % st !== 0) {
                jml = -1
                for (let m = n * h - dkMin; m >= n * h - dkMaks && jml < 0; m -= st) if (j.ada(m)) jml = m
              }
              const dk = n * h - jml
              if (jml > 0 && dk <= dkMaks && dk % st === 0) c = { n, h, diskon: dk, pilih: j.ambil(jml) }
            }
          if (c) break
        }
      }
      if (c) c.pilih.forEach(u => pakai.add(u))
      pil[k] = c
    }
    return pil
  }
  const nilai = pil => { const ada = pil.filter(Boolean).length, tp = pil.reduce((t, c) => t + (c ? c.n * c.h - c.diskon : 0), 0)
    return ada * 1e15 - (target.pendapatan > 0 ? Math.abs(tp - target.pendapatan) : -tp) }
  const maju = data.map((_, k) => k), mundur = [...maju].reverse()
  // Pembayaran terdekat sebelum tanggal keberangkatan didahulukan; variasi lain bila belum semua terisi.
  const dekat = d => (p, q) => (d.hari - hariKe(p.tgl)) - (d.hari - hariKe(q.tgl))
  const besar = () => (p, q) => q.nominal - p.nominal, kecil = () => (p, q) => p.nominal - q.nominal, lama = () => (p, q) => hariKe(p.tgl) - hariKe(q.tgl)
  // Nama dengan beberapa pembayaran (DP, cicilan, pelunasan) diutamakan supaya terpakai utuh.
  const banyakDulu = d => (p, q) => ((q.isi?.length || 1) - (p.isi?.length || 1)) || dekat(d)(p, q)
  const coba = [[mundur, banyakDulu], [maju, banyakDulu], [mundur, dekat], [maju, lama], [mundur, besar], [maju, besar], [mundur, kecil], [maju, dekat]]
  let terbaik = null
  for (const [u, urut] of coba) {
    const pil = isi(u, urut), v = nilai(pil)
    if (!terbaik || v > terbaik.v) terbaik = { v, pil }
    if (pil.filter(Boolean).length === data.length && target.pendapatan <= 0) break
  }
  const keberangkatan = data.map((d, k) => {
    const c = terbaik?.pil[k], n = c?.n ?? d.nTengah
    const pendapatan = c ? c.pilih.flatMap(u => u.isi || [u]).sort((p, q) => hariKe(p.tgl) - hariKe(q.tgl)) : []
    let tglK = d.tgl
    if (!d.x.tanggal && d.b % 12 === 11 && (pendapatan.length || d.hpp.length)) {
      const akhir = [...pendapatan, ...d.hpp].reduce((m, r) => (hariKe(r.tgl) > hariKe(m) ? r.tgl : m), '01/01/1900')
      tglK = tanggalDesember(Math.floor(d.b / 12), akhir)
    }
    const [dd, m, y] = tglK.split('/').map(Number)
    return { bulan: d.b, kunci: `${d.b}-${d.i}`, nama: `${String(dd).padStart(2, '0')} ${BULAN[m - 1]} ${y}`, tanggal: tglK, jenis: 'umroh', agen: d.x.nama || '',
      pax: n, harga: c?.h ?? 0, diskon: c?.diskon || 0, hppPax: Math.round(d.totalHpp / n), totalPendapatan: c ? n * c.h - c.diskon : 0, totalHpp: d.totalHpp, pendapatan, hpp: d.hpp, tanpaPendapatan: !c }
  })
  const total = { pendapatan: keberangkatan.reduce((s, x) => s + x.totalPendapatan, 0), hpp: keberangkatan.reduce((s, x) => s + x.totalHpp, 0) }
  return { keberangkatan, target, total, dariHpp: true,
    capai: { pendapatan: target.pendapatan > 0 ? total.pendapatan >= target.pendapatan : null, hpp: target.hpp > 0 ? total.hpp >= target.hpp : null } }
}

// Tanggal keberangkatan pasti dan tidak kembar (keputusan tim 17 Des 2026: dua keberangkatan sebulan tidak boleh di
// tanggal yang sama, mis. dua-duanya 30/08/2024). Keberangkatan tanpa tanggal diberi tanggal pasti bulannya; bila
// tanggalnya sudah dipakai, yang pembayaran terakhirnya lebih awal dipindah ke hari kerja paling awal bulan itu yang
// sesudah pembayaran terakhirnya (awal dan akhir bulan), atau dimajukan bila tidak bisa.
export const JARAK_BERANGKAT = 7
// Periode keberangkatan dalam sebulan: 0 awal (1–10), 1 tengah (11–20), 2 akhir (21–).
export const periodeBulan = t => { const d = Number(String(t).slice(0, 2)); return d <= 10 ? 0 : d <= 20 ? 1 : 2 }
// Jarak pembayaran terakhir ke keberangkatan (keputusan tim 17 Des 2026: bayar 23/11 berangkat 24/11 terlalu dekat;
// "minimal 10 hari sebelumnya, jika tidak ada maka 7 hari atau 5 hari"): diutamakan 10, lalu 7, paling sedikit 5 hari.
export const JARAK_BAYAR = [10, 7, 5]
export const JARAK_BAYAR_MIN = 5
// Pemeriksaan akhir semua aturan Pendapatan, HPP, dan Umroh (keputusan tim 17 Des 2026: "cek semua ini jangan sampai
// lolos lagi"): keberangkatan umroh yang melanggar tidak dipakai dan dicatat di melanggar beserta alasannya. Bulan yang
// berisi lebih dari perBulan keberangkatan: yang terkecil dilepas.
export function periksaAturan(hasil, opsi = {}) {
  if (!hasil?.keberangkatan?.length) return hasil
  const a = { ...PAX, ...opsi }, rp = n => rupiah(Math.round(n))
  const dicek = k => !k.tanpaPendapatan && !k.dariRemark && (k.jenis || 'umroh') === 'umroh'
  const alasan = k => {
    const n = k.pax, h = k.harga, P = k.totalPendapatan, H = k.totalHpp, out = []
    if (!(n > 0)) return ['pax kosong']
    if (a.paxMin && n < a.paxMin) out.push(`${n} pax di bawah minimal ${a.paxMin}`)
    if (h < a.hargaMin || h > a.hargaMaks) out.push(`harga per pax ${rp(h)} di luar ${rp(a.hargaMin)}–${rp(a.hargaMaks)}`)
    if (a.kelipatanHarga && h % a.kelipatanHarga) out.push(`harga per pax ${rp(h)} bukan kelipatan ${rp(a.kelipatanHarga)}`)
    if (H / n < a.hppMin - 0.5 || H / n > a.hppMaks + 0.5) out.push(`HPP per pax ${rp(H / n)} di luar ${rp(a.hppMin)}–${rp(a.hppMaks)}`)
    const m = (P - H) / n
    if (m < a.selisih - 0.5 || (a.selisihMaks && m > a.selisihMaks + 0.5)) out.push(`selisih per pax ${rp(m)} di luar ${rp(a.selisih)}–${rp(a.selisihMaks)}`)
    if ((k.diskon || 0) > a.diskonMaks) out.push(`diskon ${rp(k.diskon)} di atas ${rp(a.diskonMaks)}`)
    if (Math.abs(n * h - (k.diskon || 0) - P) > 1) out.push('total pendapatan tidak sama dengan pax × harga − diskon')
    if (a.pecahOtomatis !== false && (n > BATAS_PECAH.pax || Math.max(P, H) > (Number(a.batasNominal) || BATAS_PECAH.nominal)))
      out.push(`melewati batas satu keberangkatan (${BATAS_PECAH.pax} pax atau ${rp(Number(a.batasNominal) || BATAS_PECAH.nominal)})`)
    if (a.kelipatanTotal && Math.round(P) % a.kelipatanTotal) out.push(`total pendapatan ${rp(P)} bukan kelipatan ${rp(a.kelipatanTotal)}`)
    const bayar = Math.max(...(k.pendapatan || []).map(r => hariKe(r.tgl)).filter(Number.isFinite))
    if (k.tanggal && Number.isFinite(bayar) && hariKe(k.tanggal) - bayar < JARAK_BAYAR_MIN) out.push(`pembayaran terakhir ${dariHari(bayar)} kurang dari ${JARAK_BAYAR_MIN} hari sebelum berangkat`)
    return out
  }
  const melanggar = [], L = [], tgl = new Set()
  for (const k of hasil.keberangkatan) {
    const x = dicek(k) ? alasan(k) : []
    if (dicek(k) && k.tanggal && tgl.has(k.tanggal)) x.push('tanggal keberangkatan sama dengan keberangkatan lain')
    else if (dicek(k) && k.tanggal && [...tgl].some(t => t.slice(3) === k.tanggal.slice(3) && periodeBulan(t) === periodeBulan(k.tanggal)))
      x.push(`sebulan dua keberangkatan di ${['awal', 'pertengahan', 'akhir'][periodeBulan(k.tanggal)]} bulan`)
    if (!x.length && k.tanggal) tgl.add(k.tanggal)
    if (x.length) melanggar.push({ tanggal: k.tanggal, pax: k.pax, total: k.totalPendapatan, alasan: x })
    else L.push(k)
  }
  const perBulan = Math.max(1, Number(a.perBulan) || 1), per = new Map()
  for (const k of L) if (k.tanggal && dicek(k)) per.set(k.tanggal.slice(3), [...(per.get(k.tanggal.slice(3)) || []), k])
  for (const list of per.values()) {
    if (list.length <= perBulan) continue
    for (const k of [...list].sort((p, q) => p.totalPendapatan - q.totalPendapatan).slice(0, list.length - perBulan)) {
      L.splice(L.indexOf(k), 1)
      melanggar.push({ tanggal: k.tanggal, pax: k.pax, total: k.totalPendapatan, alasan: [`lebih dari ${perBulan} keberangkatan dalam sebulan`] })
    }
  }
  if (!melanggar.length) return hasil
  const total = { pendapatan: L.reduce((n, k) => n + (k.totalPendapatan || 0), 0), hpp: L.reduce((n, k) => n + (k.totalHpp || 0), 0) }
  return { ...hasil, keberangkatan: L, total: { ...hasil.total, ...total }, melanggar: [...(hasil.melanggar || []), ...melanggar] }
}

export function tanggalUnik(hasil, opsi = {}) {
  if (!hasil?.keberangkatan?.length) return hasil
  const kerja = n => { const w = new Date(n * 864e5).getUTCDay(); return w !== 0 && w !== 6 }
  // Pembayaran terakhir = pendapatan (pembayaran jamaah); HPP bisa dibayar sesudah berangkat (mis. keberangkatan April
  // dengan HPP 28/11), jadi hanya dipakai bila tidak ada pendapatan.
  const batas = k => Math.max(...(k.pendapatan?.length ? k.pendapatan : k.hpp || []).map(r => hariKe(r.tgl)).filter(Number.isFinite), -Infinity)
  const ks = hasil.keberangkatan.map(k => (k.tanpaPendapatan || k.tanggal ? k : { ...k, tanggal: tanggalPasti(k.bulan, terakhir(k.pendapatan || [])) }))
  const dipakai = new Set()
  // Keputusan tim 17 Des 2026 (24/11 dan 28/11 terlalu berdekatan): sebulan paling banyak satu keberangkatan per
  // periode (awal 1–10, tengah 11–20, akhir 21–), dan antarkeberangkatan paling sedikit JARAK_BERANGKAT hari (juga
  // antarbulan, mis. 30/09 dan 01/10). Bila tidak ada hari yang memenuhi, cukup tidak kembar (pemeriksaan akhir
  // menolak yang masih melanggar).
  const jauh = x => { const t0 = dariHari(x); return ![...dipakai].some(t => Math.abs(hariKe(t) - x) < JARAK_BERANGKAT || (t.slice(3) === t0.slice(3) && periodeBulan(t) === periodeBulan(t0))) }
  const bebas = x => kerja(x) && !dipakai.has(dariHari(x))
  // Yang pembayaran terakhirnya paling akhir memilih tanggal lebih dulu (tetap di tanggalnya).
  const urut = ks.map((k, i) => i).filter(i => ks[i].tanggal && !ks[i].tanpaPendapatan).sort((a, b) => batas(ks[b]) - batas(ks[a]))
  for (const i of urut) {
    const k = ks[i]
    // Tetap di tanggalnya bila tidak berdekatan dan paling sedikit JARAK_BAYAR_MIN hari sesudah pembayaran terakhir.
    if (jauh(hariKe(k.tanggal)) && hariKe(k.tanggal) - batas(k) >= JARAK_BAYAR_MIN) { dipakai.add(k.tanggal); continue }
    const [, mm, yy] = k.tanggal.split('/').map(Number), awalB = hariKe(`01/${String(mm).padStart(2, '0')}/${yy}`)
    // Desember paling lambat tanggal 20 (seperti tanggalDesember).
    const akhirB = mm === 12 ? hariKe(`20/12/${yy}`) : hariKe(dariHari(Date.UTC(yy, mm, 0) / 864e5))
    const asal = hariKe(k.tanggal), b = batas(k)
    let n = null
    // Berjauhan seperti keputusan tim 15 Des 2026 (awal dan akhir bulan): hari kerja paling awal bulan itu yang sesudah
    // pembayaran terakhirnya.
    // Berturut-turut dilonggarkan: jauh dari keberangkatan lain dan 10/7/5 hari sesudah pembayaran; 10/7/5 hari sesudah
    // pembayaran saja; terakhir tanggal asal bila tidak kembar (pemeriksaan akhir menolak yang masih melanggar).
    const jj = x => bebas(x) && jauh(x)
    for (const [syarat, jeda] of [...JARAK_BAYAR.map(j => [jj, j]), ...JARAK_BAYAR.map(j => [bebas, j]), [null]]) {
      if (!syarat) { if (!dipakai.has(k.tanggal)) n = asal; if (n != null) break; continue }
      for (let x = Math.max(awalB, b + jeda); x < asal && n == null; x++) if (syarat(x)) n = x
      for (let x = Math.max(asal + 1, b + jeda); x <= akhirB && n == null; x++) if (syarat(x)) n = x
      for (let x = Math.min(asal - 1, akhirB); x >= Math.max(awalB, b + jeda) && n == null; x--) if (syarat(x)) n = x
      if (n != null) break
    }
    if (n == null) continue
    const t = dariHari(n), [dd, m2, y2] = t.split('/').map(Number)
    ks[i] = { ...k, tanggal: t, nama: `${String(dd).padStart(2, '0')} ${BULAN[m2 - 1]} ${y2}` }
    dipakai.add(t)
  }
  // Keberangkatan Desember yang pembayaran terakhirnya masih sebelum akhir November dimajukan ke hari kerja terakhir
  // November yang kosong (permintaan tim 17 Des 2026: "jika bisa akhir November"), selama November belum berisi 2
  // keberangkatan.
  const perBulan = t => ks.filter(k => k.tanggal && !k.tanpaPendapatan && k.tanggal.slice(3) === t).length
  for (let i = 0; i < ks.length; i++) {
    const k = ks[i]
    if (!k.tanggal || k.tanpaPendapatan || k.dariRemark || k.tanggal.slice(3, 5) !== '12') continue
    const yy = Number(k.tanggal.slice(6)), nov = `11/${yy}`
    if (perBulan(nov) >= Math.max(1, Number(opsi.perBulan ?? PAX.perBulan) || 1)) continue
    const b = batas(k), akhirNov = hariKe(`30/${nov}`), awalNov = hariKe(`01/${nov}`)
    let n = null
    dipakai.delete(k.tanggal)
    for (const j of JARAK_BAYAR) for (let x = akhirNov; x >= Math.max(awalNov, b + j) && n == null; x--) if (bebas(x) && jauh(x)) n = x
    if (n == null || n < akhirNov - 7) { dipakai.add(k.tanggal); continue }
    const t = dariHari(n)
    dipakai.add(t)
    ks[i] = { ...k, tanggal: t, bulan: k.bulan - 1, nama: `${t.slice(0, 2)} November ${yy}` }
  }
  // Urut menurut tanggal keberangkatan (sebelumnya urut bulan saja: 20/12 tampil sebelum 06/12).
  const hari = k => (k.tanggal ? hariKe(k.tanggal) : Infinity)
  return { ...hasil, keberangkatan: ks.map((k, i) => ({ k, i })).sort((x, y) => hari(x.k) - hari(y.k) || x.i - y.i).map(x => x.k) }
}

export function invoicePax(hasil) {
  // Tanggal 1 bulan keberangkatan; keberangkatan ke-2, ke-3 di bulan yang sama memakai tanggal 2, 3 supaya nama grupnya
  // bernomor (tanggal pasti bisa diisi di kolom H Excel). Keberangkatan tanpa pendapatan (harga 0) tidak dijadikan invoice.
  const ke = new Map()
  const ks = (hasil?.keberangkatan || []).filter(k => !k.tanpaPendapatan && k.harga > 0).map(k => { const n = (ke.get(k.bulan) || 0) + 1; ke.set(k.bulan, n)
    // Memakai pembayaran awal bulan keberangkatan: berangkat di akhir bulan (tanggal 25 dst).
    if (k.tanggal) return { ...k, tgl: k.tanggal }
    const akhirBln = [...k.pendapatan, ...k.hpp].some(r => bulanKe(r.tgl) === k.bulan)
    return { ...k, tgl: `${String(akhirBln ? 24 + n : n).padStart(2, '0')}/${String(k.bulan % 12 + 1).padStart(2, '0')}/${Math.floor(k.bulan / 12)}` } })
  // Nama grup dari tanggal keberangkatan yang tertulis di uraian, bukan dari tanggal sementara (tgl).
  const pasti = ks.map(k => k.tanggal || tanggalPasti(k.bulan, terakhir(k.pendapatan)))
  const grup = namaGrupTanggal(pasti)
  return ks.map((k, i) => ({ kepada: grup[i], tanggal: isoTgl(k.tgl), uraian: `Paket Umrah ${tanggalNama(pasti[i])}` /* pendapatan selalu paket umroh, walau HPP-nya tiket/hotel */, pax: k.pax, harga: String(k.harga), diskon: k.diskon ? String(k.diskon) : '',
    bayar: urutBayar(k.pendapatan).map(r => ({ tanggal: isoTgl(r.tgl), ket: namaBank(r.bank || ''), nominal: String(r.nominal) })) }))
}

// Total laporan keuangan dan persen target dari Excel yang diunggah (mis. kotak PENGATURAN lembar kerja tim): sel
// berisi "laporan keuangan" diikuti angka di sel sebelah kanannya, di sheet Pendapatan/HPP; "Target sampel" 0,5 atau
// 50 menjadi 50%. Hasil { pendapatan, hpp, persen } (0 bila tidak ada).
export function lapkeuDariExcel(sheets) {
  const hasil = { pendapatan: 0, hpp: 0, persen: 0 }
  for (const s of sheets || []) {
    const jenis = JENIS.hpp.sheet.test(s.sheet || '') ? 'hpp' : JENIS.pendapatan.sheet.test(s.sheet || '') ? 'pendapatan' : null
    if (!jenis) continue
    for (const r of s.data || []) (r || []).forEach((v, i) => {
      const teks = String(v ?? '')
      const angka = (r || []).slice(i + 1).find(x => typeof x === 'number')
      if (angka == null) return
      if (/laporan\s+keuangan/i.test(teks) && !hasil[jenis]) hasil[jenis] = angka
      if (/^target\s+sampel/i.test(teks) && !hasil.persen) hasil.persen = angka <= 1 ? angka * 100 : angka
    })
  }
  return hasil
}

// Invoice dari lembar kerja tim / Excel versi 2 tanpa sheet "Data invoice": kotak per keberangkatan di sheet
// Pendapatan. Variasi yang diterima:
// - kepala: sel berisi "keberangkatan" dengan sel "tanggal (transaksi/bayar)" di kirinya; kolom nominal di antaranya
//   (atau tepat di kanan kolom tanggal);
// - keberangkatan: tanggal pasti (dd/mm/yyyy, tanggal Excel), "20 Oktober 2025", "Oktober 2025", "Okt 2025",
//   "10/2025"; hanya bulan → tanggal 1 bulan itu;
// - baris "total", lalu baris harga per pax dan pax: berlabel "pembagian…", "per pax…", "harga…", atau baris pertama
//   sesudah total yang berisi dua angka (harga per pax dan pax); bila tidak ada, pax dari kolom keberangkatan
//   baris mana pun yang berisi "pax" dan harga = total / pax.
export function invoiceDariKotak(sheets) {
  const nilai = c => (c && typeof c === 'object' && !(c instanceof Date) ? c.v : c)
  const teks = c => String(nilai(c) ?? '').trim()
  const angka = c => { const v = nilai(c); return typeof v === 'number' ? v : parseAngka(String(v ?? '')) || 0 }
  const bulanDari = nama => BULAN.findIndex(x => x.toLowerCase().startsWith(String(nama).toLowerCase().slice(0, 3)) && String(nama).length >= 3)
  const berangkatDari = c => {
    const v = nilai(c)
    const sel = tglSel(v)
    if (sel) return sel
    const t = String(v ?? '').trim()
    let m = t.match(/^(\d{1,2})\s+([A-Za-z]+)\.?\s+(\d{4})$/)
    if (m && bulanDari(m[2]) >= 0) return `${m[1].padStart(2, '0')}/${String(bulanDari(m[2]) + 1).padStart(2, '0')}/${m[3]}`
    m = t.match(/^([A-Za-z]+)\.?\s+(\d{4})$/)
    if (m && bulanDari(m[1]) >= 0) return `01/${String(bulanDari(m[1]) + 1).padStart(2, '0')}/${m[2]}`
    m = t.match(/^(\d{1,2})[/.-](\d{4})$/)
    return m ? `01/${m[1].padStart(2, '0')}/${m[2]}` : ''
  }
  const ks = []
  for (const s of sheets || []) {
    if (!JENIS.pendapatan.sheet.test(s.sheet || '')) continue
    const bank = namaBank(String(s.sheet).replace(JENIS.pendapatan.sheet, '').trim() || 'Bank')
    const data = s.data || []
    for (let i = 0; i < data.length; i++) {
      const r0 = data[i] || []
      const cK = r0.findIndex(v => /keberangkatan/i.test(teks(v)))
      if (cK < 0) continue
      let cT = -1
      for (let c = cK - 1; c >= 0; c--) if (/^tanggal(\s+(transaksi|bayar|pembayaran))?$/i.test(teks(r0[c]))) { cT = c; break }
      if (cT < 0) continue
      const cN = r0.slice(cT + 1, cK).findIndex(v => /nominal|jumlah|credit|kredit/i.test(teks(v)))
      const kN = cN >= 0 ? cT + 1 + cN : cT + 1
      const k = { tgl: '', pax: 0, harga: 0, diskon: 0, bank, bayar: [], total: 0 }
      let j = i + 1
      for (; j < data.length; j++) {
        const r = data[j] || [], label = teks(r[cT])
        if (/^(sub)?total$/i.test(label)) { k.total = angka(r[kN]); break }
        if (/keberangkatan/i.test(teks(r[cK]))) { j--; break }   // kotak berikutnya tanpa baris total
        if (!k.tgl && teks(r[cK])) k.tgl = berangkatDari(r[cK])
        const pax = teks(r[cK]).match(/(\d+)\s*pax/i)
        if (pax) k.pax = +pax[1]
        const tgl = tglSel(nilai(r[cT])), nominal = Math.round(angka(r[kN]))
        if (tgl && nominal > 0) k.bayar.push({ tgl, nominal })
      }
      // Baris diskon (opsional) dan baris harga per pax + pax sesudah total.
      for (let x = j + 1; x <= j + 2 && x < data.length; x++) {
        const p = data[x] || [], label = teks(p[cT]), a = angka(p[kN]), b = angka(p[kN + 1])
        if (/keberangkatan/i.test(teks(p[cK]))) break
        if (/^diskon$/i.test(label) && a > 0) { k.diskon = Math.round(a); continue }
        if (/pembagian|per\s*pax|harga/i.test(label) || (a > 0 && b > 0 && b < 10_000)) { if (a > 0) k.harga = Math.round(a); if (b > 0 && b < 10_000) k.pax = Math.round(b); break }
      }
      const total = k.total || k.bayar.reduce((t, b) => t + b.nominal, 0)
      if (!k.harga && k.pax > 0) k.harga = Math.round((total + k.diskon) / k.pax)
      if (!k.pax && k.harga > 0) k.pax = Math.round((total + k.diskon) / k.harga)
      if (k.tgl && k.pax > 0 && k.bayar.length) ks.push(k)
      i = j
    }
  }
  if (!ks.length) return null
  ks.sort((a, b) => hariKe(a.tgl) - hariKe(b.tgl))
  // Nama grup dari tanggal keberangkatan yang tertulis di uraian (tanggal 1 = hanya bulannya, diganti tanggal pasti).
  const pasti = ks.map(k => (k.tgl.startsWith('01/') ? tanggalPasti(bulanKe(k.tgl), terakhir(k.bayar)) : k.tgl))
  const grup = namaGrupTanggal(pasti)
  return ks.map((k, i) => ({ kepada: grup[i], tanggal: isoTgl(k.tgl),
    uraian: `Paket Umrah ${tanggalNama(pasti[i])}`,
    pax: k.pax, harga: String(k.harga), diskon: k.diskon ? String(k.diskon) : '', bayar: k.bayar.sort((a, b) => hariKe(a.tgl) - hariKe(b.tgl)).map(b => ({ tanggal: isoTgl(b.tgl), ket: k.bank, nominal: String(b.nominal) })) }))
}

// Peringatan audit KAP: deteksi transaksi pendapatan yang nama pengirim/keterangannya mirip Nama PT sendiri
// (berpotensi pindah buku antar rekening sendiri / double counting bila kedua rekening ikut diunggah).
export function cekTransferSendiri(trx, namaPt) {
  const cocok = cocokNamaPt(namaPt)
  return (trx || []).filter(r => cocok(r.nama) || cocok(r.ket))
}

// Ringkasan hasil susun dari HPP, urut seperti alur tim (15 Des 2026): HPP dulu (pembayaran terakhir, keberangkatan,
// total, pax), lalu pendapatan untuk keberangkatan yang sama. Keberangkatan tanpa pendapatan tidak ikut.
export function ringkasKeberangkatan(keberangkatan) {
  const akhir = rows => rows.reduce((m, r) => (!m || hariKe(r.tgl) > hariKe(m) ? r.tgl : m), '')
  const baris = (keberangkatan || []).filter(k => !k.tanpaPendapatan && k.pax > 0)
  const sisi = (rows, total, k) => ({ akhir: akhir(rows || []), keberangkatan: k.tanggal || tanggalBerangkat(k.bulan), total, pax: k.pax })
  return {
    hpp: baris.map(k => sisi(k.hpp, k.totalHpp, k)),
    pendapatan: baris.map(k => sisi(k.pendapatan, k.totalPendapatan, k)),
  }
}

// Susun per potongan nama (contoh tim 15 Des 2026, PT Krisma): HPP satu nama yang totalnya lebih dari 30 pax dipotong
// di jeda >= 2 bulan kalender tanpa pembayaran, atau bila potongan akan melebihi 30 pax (pemotongan di batas bulan). Contoh Kifayatul: Jan–Mei, Agu–Okt,
// Nov–Des; nama yang lebih kecil (Zumrotul, Solusi Mega Artha) utuh. Keberangkatan di hari kerja terakhir bulan
// pembayaran terakhir bila dibayar tanggal 1–15 (13/02 → 28/02), bulan berikutnya bila sesudahnya (28/05 → 30/06);
// Desember aturan Desember; digeser lagi ke bulan berikutnya bila pendapatan belum cukup. Potongan yang berangkat di bulan yang sama digabung (Zumrotul + Kifayatul
// Nov–Des, 21/12). Pendapatan: pax sama, lebih besar Rp2–3 jt per pax, dibayar sebelum tanggal berangkat.
export function potongNama(rows, opsi = {}) {
  const a = { ...PAX, ...opsi }
  const maksPotong = (Number(opsi.paxPotong) || 30) * (a.hppMin + a.hppMaks) / 2
  const urut = [...rows].sort((x, y) => hariKe(x.tgl) - hariKe(y.tgl))
  if (urut.reduce((s, r) => s + r.nominal, 0) <= maksPotong) return urut.length ? [{ rows: urut, total: urut.reduce((s, r) => s + r.nominal, 0) }] : []
  // Nama besar dibagi menjadi sesedikit mungkin keberangkatan dengan nominal hampir sama (keputusan tim 15 Des 2026:
  // Kifayatul Rp1,65 M dipecah 2, bukan per jeda bulan). Batas potongan di pembayaran yang paling dekat ke bagian rata.
  const total = urut.reduce((s, r) => s + r.nominal, 0), n = Math.min(3, Math.ceil(total / maksPotong))
  const potong = Array.from({ length: n }, () => ({ rows: [], total: 0 }))
  let jalan = 0
  for (const r of urut) {
    const i = Math.min(n - 1, Math.floor((jalan + r.nominal / 2) / (total / n)))
    potong[i].rows.push(r); potong[i].total += r.nominal; jalan += r.nominal
  }
  return potong.filter(p => p.rows.length)
}
// Tambahan pendapatan selalu satu nama utuh (sisa yang tidak terpakai membuat nama itu bolong); HPP boleh sebagian.
// Pasangan nama (keputusan tim 15 Des 2026): nama yang membayar pendapatan dan juga dibayari HPP (Kifayatul, Zumrotul)
// menjadi keberangkatan sendiri berisi SEMUA transaksi nama itu di kedua sisi, berangkat sesudah pembayaran
// terakhirnya, tanpa batas 30 pax. Selisih yang kurang/lebih ditutup dengan nama yang hanya ada di satu sisi (utuh,
// atau sebagian awal/akhir). Bila satu keberangkatan tidak bisa, nama itu dibagi 2 di satu tanggal, lalu 3 di dua
// akhir bulan (paling banyak 3 keberangkatan per nama). Nama yang tidak bisa dipasangkan diteruskan ke penyusunan biasa.
function susunPasangan(P0, H0, opsi) {
  const a = { ...PAX, ...opsi }
  let P = (P0 || []).filter(r => r.nominal > 0), H = (H0 || []).filter(r => r.nominal > 0)
  // Satu kunci untuk nama yang sama walau terpotong ("KIFAYATUL AZ", "KIFAYATUL AZKI", "KIFAYATUL AZKIYA").
  const wakil = [], kunciRow = new Map()
  for (const r of [...H, ...P]) {
    const x = { nama: r.nama || namaPihak(r.ket || '') }
    if (kunciNamaPax(x) === '(tanpa nama)') { kunciRow.set(r, '(tanpa nama)'); continue }
    let w = wakil.find(w => samaNama(w, x))
    if (!w) { w = { ...x, k: kunciNamaPax(x) }; wakil.push(w) }
    kunciRow.set(r, w.k)
  }
  const kn = r => kunciRow.get(r) ?? kunciNamaPax({ nama: r.nama || namaPihak(r.ket || '') })
  const urut = rows => [...rows].sort((x, y) => hariKe(x.tgl) - hariKe(y.tgl))
  const jumlah = rows => rows.reduce((s, r) => s + r.nominal, 0)
  const akhirDari = rows => rows.reduce((m, r) => Math.max(m, hariKe(r.tgl)), -Infinity)
  const tanggalDari = hari => { const t = dariHari(hari), b = bulanKe(t); return tanggalPasti(b % 12 === 11 || hariBulan(t) <= HARI_AWAL ? b : b + 1, t) }
  const jarak = Number(opsi.jarakLain) > 0 ? Number(opsi.jarakLain) : 184
  // Pax sah: HPP/pax 27–33 jt, pendapatan - HPP 2–3 jt/pax (+ diskon), harga paling tinggi 35 jt.
  // Sah bila ada pax n dan harga h (kelipatan Rp500 ribu, Rp29–35 jt) dengan n x h - pendapatan = diskon 0–5 jt
  // dan h - HPP per pax Rp2–3 jt.
  const sah = (p, hTot) => {
    const kh = a.kelipatanHarga
    if (!totalBulat(p, a)) return null
    for (let n = Math.max(1, Math.ceil(hTot / a.hppMaks)); n * a.hppMin <= hTot; n++) {
      const hp = hTot / n
      for (let h = Math.ceil(p / n / kh) * kh; n * h - p <= a.diskonMaks; h += kh) {
        if (h < a.hargaMin || h > a.hargaMaks) continue
        if (h - hp >= a.selisih && h - hp <= a.selisihMaks) return { n, h, diskon: n * h - p }
      }
    }
    return null
  }
  // Unit tambahan per nama: utuh, bagian awal, atau bagian akhir.
  const unitDari = (rows, utuh = opsi.pasanganUtuh) => {
    const per = new Map()
    for (const r of rows) { const k = kn(r); if (!per.has(k)) per.set(k, []); per.get(k).push(r) }
    const out = []
    for (const [k, list] of per) {
      const u = urut(list)
      out.push({ k, rows: u })
      if (utuh) continue
      for (let j = 1; j < u.length && u.length <= 30; j++) { out.push({ k, rows: u.slice(0, j) }); out.push({ k, rows: u.slice(j) }) }
    }
    return out.map(x => ({ ...x, total: jumlah(x.rows), akhir: akhirDari(x.rows), awal: hariKe(x.rows[0].tgl) }))
  }
  const kombinasi = (units, maks) => {
    const out = [{ list: [], total: 0 }]
    units.forEach((u, i) => { out.push({ list: [u], total: u.total }); if (maks > 1) for (let j = i + 1; j < units.length; j++) if (units[j].k !== u.k) out.push({ list: [u, units[j]], total: u.total + units[j].total }) })
    return out
  }
  // Cari tambahan terbaik untuk satu kelompok (Po, Ho milik nama itu).
  const cari = (Po, Ho, bebasP, bebasH, batasHari = Infinity) => {
    const dasarAkhir = Math.max(akhirDari(Po), akhirDari(Ho))
    const kp = kombinasi(bebasP, 2).sort((x, y) => x.total - y.total), kh = kombinasi(bebasH, 2)
    const totP0 = jumlah(Po), totH0 = jumlah(Ho)
    let terbaik = null
    for (const h of kh) {
      const H1 = totH0 + h.total
      const akhirH = Math.max(dasarAkhir, ...h.list.map(u => u.akhir))
      // pendapatan yang dibutuhkan: H1 + 2n .. H1 + 3n + diskon untuk n yang sah
      const nMin = Math.ceil(H1 / a.hppMaks), nMaks = Math.floor(H1 / a.hppMin)
      if (nMin > nMaks) continue
      const lo = H1 + nMin * a.selisih - totP0, hi = H1 + nMaks * a.selisihMaks + a.diskonMaks - totP0
      let i0 = 0, i1 = kp.length
      while (i0 < i1) { const m = (i0 + i1) >> 1; if (kp[m].total < lo) i0 = m + 1; else i1 = m }
      for (let i = i0; i < kp.length && kp[i].total <= hi; i++) {
        const pc = kp[i], P1 = totP0 + pc.total
        if (!sah(P1, H1)) continue
        const hari = hariKe(tanggalDari(Math.max(akhirH, ...pc.list.map(u => u.akhir))))
        if (hari > batasHari || pc.list.some(u => hari - u.awal > jarak) || [...pc.list, ...h.list].some(u => u.akhir >= hari)) continue
        // Dua cara: tambahan sebanyak mungkin, atau sesedikit mungkin supaya nama lain tersisa untuk keberangkatan
        // berikutnya; susunTerbaik memakai yang total sampelnya lebih besar.
        const skor = opsi.pasanganHemat ? -(pc.total + h.total) : P1 + H1
        if (!terbaik || skor > terbaik.skor) terbaik = { skor, p: pc.list, h: h.list, hari }
      }
    }
    return terbaik
  }
  const awal = []
  const namaPasangan = [...new Set(H.map(kn))].filter(k => k !== '(tanpa nama)' && P.some(r => kn(r) === k))
    .sort((x, y) => jumlah(H.filter(r => kn(r) === y)) - jumlah(H.filter(r => kn(r) === x)))
  for (const k of opsi.sisaSaja ? [] : namaPasangan) {
    const Po = urut(P.filter(r => kn(r) === k)), Ho = urut(H.filter(r => kn(r) === k))
    if (!Po.length || !Ho.length) continue
    const bebasP = unitDari(P.filter(r => !namaPasangan.includes(kn(r))), true), bebasH = unitDari(H.filter(r => !namaPasangan.includes(kn(r))))
    const buat = (Pk, Hk, bp, bh) => {
      const c = cari(Pk, Hk, bp, bh)
      if (!c) return null
      const rowsP = [...Pk, ...c.p.flatMap(u => u.rows)], rowsH = [...Hk, ...c.h.flatMap(u => u.rows)]
      const t = dariHari(c.hari), [dd, mm, yy] = t.split('/').map(Number)
      const totP = jumlah(rowsP), totH = jumlah(rowsH), x = sah(totP, totH)
      if (!x) return null
      const k1 = { bulan: bulanKe(t), kunci: `${bulanKe(t)}-p${awal.length}`, nama: `${String(dd).padStart(2, '0')} ${BULAN[mm - 1]} ${yy}`, tanggal: t, jenis: 'umroh',
        agen: [...new Set(rowsH.map(r => r.nama || namaPihak(r.ket || '')))].join(', '), pax: x.n, harga: x.h, diskon: x.diskon, hppPax: Math.round(totH / x.n),
        totalPendapatan: totP, totalHpp: totH, pendapatan: urut(rowsP), hpp: urut(rowsH), pasangan: true }
      return { k: k1, rowsP, rowsH }
    }
    let hasil = (() => { const x = buat(Po, Ho, bebasP, bebasH); return x ? [x] : null })()
    if (!hasil) {
      // Dibagi 2 di satu tanggal: bagian pertama dan kedua masing-masing harus sah.
      const hariList = [...new Set([...Po, ...Ho].map(r => hariKe(r.tgl)))].sort((x, y) => x - y)
      let best = null
      for (const cut of hariList.slice(0, -1)) {
        const P1 = Po.filter(r => hariKe(r.tgl) <= cut), H1 = Ho.filter(r => hariKe(r.tgl) <= cut)
        if (!P1.length || !H1.length || P1.length === Po.length || H1.length === Ho.length) continue
        const x1 = buat(P1, H1, bebasP, bebasH)
        if (!x1) continue
        const pakai1 = new Set([...x1.rowsP, ...x1.rowsH])
        const x2 = buat(Po.filter(r => !pakai1.has(r)), Ho.filter(r => !pakai1.has(r)), bebasP.filter(u => !u.rows.some(r => pakai1.has(r))), bebasH.filter(u => !u.rows.some(r => pakai1.has(r))))
        if (!x2) continue
        const skor = x1.k.totalPendapatan + x1.k.totalHpp + x2.k.totalPendapatan + x2.k.totalHpp
        if (!best || skor > best.skor) best = { skor, list: [x1, x2] }
      }
      hasil = best?.list || null
    }
    if (!hasil) {
      // Dibagi 3 di dua akhir bulan (nama besar, keputusan tim 15 Des 2026: paling banyak 3 keberangkatan).
      const akhirBulan = [...new Set([...Po, ...Ho].map(r => bulanKe(r.tgl)))].sort((x, y) => x - y)
        .map(b => Math.max(...[...Po, ...Ho].filter(r => bulanKe(r.tgl) === b).map(r => hariKe(r.tgl)))).slice(0, -1)
      let best = null
      for (let i = 0; i < akhirBulan.length; i++) for (let j = i + 1; j < akhirBulan.length; j++) {
        const batas = [akhirBulan[i], akhirBulan[j], Infinity], list = []
        let pakai = new Set(), gagal = false
        for (let q = 0; q < 3 && !gagal; q++) {
          const bawah = q ? batas[q - 1] : -Infinity, dalam = r => hariKe(r.tgl) > bawah && hariKe(r.tgl) <= batas[q]
          const Pq = Po.filter(dalam), Hq = Ho.filter(dalam)
          if (!Pq.length || !Hq.length) { gagal = true; break }
          const x = buat(Pq, Hq, bebasP.filter(u => !u.rows.some(r => pakai.has(r))), bebasH.filter(u => !u.rows.some(r => pakai.has(r))))
          if (!x) { gagal = true; break }
          list.push(x); pakai = new Set([...pakai, ...x.rowsP, ...x.rowsH])
        }
        if (gagal) continue
        const skor = list.reduce((s, x) => s + x.k.totalPendapatan + x.k.totalHpp, 0)
        if (!best || skor > best.skor) best = { skor, list }
      }
      hasil = best?.list || null
    }
    if (!hasil) continue
    for (const x of hasil) {
      const pakai = new Set([...x.rowsP, ...x.rowsH])
      P = P.filter(r => !pakai.has(r)); H = H.filter(r => !pakai.has(r))
      awal.push({ ...x.k, pasangan: true })
    }
  }
  // Transfer rekening PT sendiri ("PTKRISMAMAKK") dipakai utuh dalam satu keberangkatan bila ada HPP yang cocok
  // paling lama 8 bulan sesudahnya (keputusan tim 15 Des 2026).
  // Tahap sisa (opsi.sisaSaja): setiap nama pendapatan yang belum terpakai dicarikan HPP sisa, nama utuh, paling lama
  // 6 bulan sesudah pembayaran terakhirnya.
  const namaPt = [...new Set(P.filter(r => opsi.sisaSaja || rekeningPt(r)).map(kn))].filter(k => k !== '(tanpa nama)')
    .sort((x, y) => jumlah(P.filter(r => kn(r) === y)) - jumlah(P.filter(r => kn(r) === x)))
  for (const k of namaPt) {
    const Po = urut(P.filter(r => kn(r) === k))
    if (!Po.length || !H.length) continue
    const batasHari = opsi.sisaBebas ? Infinity : rekeningPt(Po[0]) ? hariKe(Po[0].tgl) + JARAK_REKENING_PT : hariKe(Po[Po.length - 1].tgl) + jarak
    // Satu nama paling banyak di 3 keberangkatan.
    const hitung = opsi.hitungNama || new Map()
    const c = cari(Po, [], [], unitDari(H.filter(r => (hitung.get(kn(r)) || 0) < 3)), batasHari)
    if (!c) continue
    const rowsH = c.h.flatMap(u => u.rows), totP = jumlah(Po), totH = jumlah(rowsH), x = sah(totP, totH)
    if (!x) continue
    const t = dariHari(c.hari), [dd, mm, yy] = t.split('/').map(Number)
    awal.push({ bulan: bulanKe(t), kunci: `${bulanKe(t)}-pt${awal.length}`, nama: `${String(dd).padStart(2, '0')} ${BULAN[mm - 1]} ${yy}`, tanggal: t, jenis: 'umroh',
      agen: [...new Set(rowsH.map(r => r.nama || namaPihak(r.ket || '')))].join(', '), pax: x.n, harga: x.h, diskon: x.diskon, hppPax: Math.round(totH / x.n),
      totalPendapatan: totP, totalHpp: totH, pendapatan: Po, hpp: urut(rowsH), pasangan: true })
    const pakai = new Set([...Po, ...rowsH])
    for (const n of new Set([...Po, ...rowsH].map(kn))) hitung.set(n, (hitung.get(n) || 0) + 1)
    P = P.filter(r => !pakai.has(r)); H = H.filter(r => !pakai.has(r))
  }
  return { awal, P, H }
}
// Penyusunan berjalan per bulan, jadi nama HPP yang lebih awal bisa mengambil pendapatan yang lebih berguna untuk nama
// HPP lain yang lebih besar (PT Krisma: Ayuberga Rp300 jt mengambil pendapatan yang bisa menutup Zumrotul Rp663 jt).
// Dicoba juga dengan melewati satu atau dua nama HPP; susunan dengan total sampel terbesar dipakai.
function susunTerbaik(P0, H0, opsi0) {
  // Tahap 1: nama yang ada di pendapatan dan HPP dijadikan keberangkatan sendiri lebih dulu (susunPasangan).
  if (opsi0.pasangan === false) return susunLanjut(P0, H0, opsi0)
  const hasil = []
  // Variasi: tambahan nama di pasangan boleh sebagian / harus utuh, sesedikit / sebanyak mungkin, dan transfer
  // rekening PT ("PTKRISMAMAKK") per transaksi atau utuh.
  for (const [utuh, ptUtuh] of [[false, false], [true, false], [true, true]]) for (const hemat of [false, true]) {
    const ps = susunPasangan(P0, H0, { ...opsi0, pasanganHemat: hemat, pasanganUtuh: utuh })
    hasil.push(susunLanjut(ps.P, ps.H, { ...opsi0, awal: ps.awal, ptUtuh }))
  }
  // Urutan pilihan: target 50% tercapai, lalu sesedikit mungkin nama yang sebagian transaksinya dipakai dan sebagian
  // tidak (bolong), lalu total sampel terbesar.
  const kunci = r => `${r.tgl}|${r.nominal}|${r.ket || ''}`
  // Hanya pendapatan yang dihitung: HPP satu nama boleh dibagi ke beberapa keberangkatan dan sisanya tidak terpakai.
  const bolong = (h, hanyaP) => {
    const pakai = new Set(h.keberangkatan.flatMap(k => [...k.pendapatan, ...k.hpp]).map(kunci))
    let n = 0
    for (const rows of hanyaP ? [P0 || []] : [P0 || [], H0 || []]) {
      const per = new Map()
      for (const r of rows) { const k = kunciNamaPax({ nama: r.nama || namaPihak(r.ket || '') }); if (k === '(tanpa nama)') continue; const x = per.get(k) || [0, 0]; x[pakai.has(kunci(r)) ? 0 : 1]++; per.set(k, x) }
      for (const [a, b] of per.values()) if (a && b) n++
    }
    return n
  }
  // Tahap sisa: pendapatan yang belum terpakai dicarikan HPP yang belum terpakai. Dilewati bila pax diatur manual
  // (paxTetap) atau jumlah keberangkatan ditentukan, supaya pengaturan manual tidak berubah.
  const manual = (opsi0.paxTetap && Object.keys(opsi0.paxTetap).length) || Number(opsi0.jumlahKeberangkatan) > 0
  for (const h of manual ? [] : hasil) {
    const pakai = new Set(h.keberangkatan.flatMap(k => [...k.pendapatan, ...k.hpp]))
    const hitungNama = new Map()
    for (const k of h.keberangkatan) for (const n of new Set([...k.pendapatan, ...k.hpp].map(r => kunciNamaPax({ nama: r.nama || namaPihak(r.ket || '') })))) hitungNama.set(n, (hitungNama.get(n) || 0) + 1)
    // Putaran kedua tanpa batas jarak (keputusan tim 15 Des 2026: sisa pendapatan seperti Siti Muthmai boleh dipakai).
    const tgl = new Set(h.keberangkatan.map(k => k.tanggal))
    for (const sisaBebas of [false, true]) {
      const dipakaiP = new Terpakai(h.keberangkatan.flatMap(k => k.pendapatan)), dipakaiH = new Terpakai(h.keberangkatan.flatMap(k => k.hpp))
      const ps = susunPasangan((P0 || []).filter(r => !dipakaiP.has(r)), (H0 || []).filter(r => !dipakaiH.has(r)), { ...opsi0, sisaSaja: true, sisaBebas, hitungNama })
      for (const k of ps.awal) if (!tgl.has(k.tanggal)) { tgl.add(k.tanggal); h.keberangkatan.push(k); h.total.pendapatan += k.totalPendapatan; h.total.hpp += k.totalHpp }
    }
    h.keberangkatan.sort((x, y) => hariKe(x.tanggal) - hariKe(y.tanggal))
    h.keberangkatan.forEach((k, i) => { k.kunci = `${k.bulan}-k${i}` })
    if (h.capai && h.target) { if (h.capai.pendapatan !== null) h.capai.pendapatan = h.total.pendapatan >= h.target.pendapatan; if (h.capai.hpp !== null) h.capai.hpp = h.total.hpp >= h.target.hpp }
  }
  for (const h of manual ? [] : hasil) (opsi0.paxMinWajib ? paxMinimalWajib : sebulanDua)(h, opsi0)
  const nilai = h => h.total.pendapatan + h.total.hpp
  const capai = h => (h.capai.pendapatan !== false ? 1 : 0) + (h.capai.hpp !== false ? 1 : 0)
  return hasil.map(h => ({ h, c: capai(h), b: bolong(h, true), v: nilai(h) })).sort((x, y) => y.c - x.c || x.b - y.b || y.v - x.v)[0].h
}
// Satu bulan paling banyak 2 keberangkatan, di awal dan akhir bulan (keputusan tim 15 Des 2026). Bulan yang lebih
// dari 2 digabung dua keberangkatan terkecil yang hasil gabungannya tetap memenuhi aturan pax (HPP/pax, harga, diskon,
// margin 2–3 jt/pax); bila tidak ada yang bisa digabung, keberangkatan terkecil tidak dipakai.
// Pax, harga, dan diskon untuk gabungan pendapatan p dan HPP hTot yang memenuhi aturan pax; null bila tidak ada.
function sahGabung(a, p, hTot, nMin = 1) {
  const kh = a.kelipatanHarga
  if (!totalBulat(p, a)) return null
  for (let n = Math.max(nMin, Math.ceil(hTot / a.hppMaks)); n * a.hppMin <= hTot; n++)
    for (let hg = Math.ceil(p / n / kh) * kh; n * hg - p <= a.diskonMaks; hg += kh) {
      const m = (p - hTot) / n
      if (hg >= a.hargaMin && hg <= a.hargaMaks && m >= a.selisih && m <= a.selisihMaks) return { n, h: hg, diskon: n * hg - p }
    }
  return null
}
// Dua keberangkatan digabung ke tanggal yang lebih akhir.
function gabungDua(x, y, c) {
  const akhir = hariKe(x.tanggal) >= hariKe(y.tanggal) ? x : y, P = x.totalPendapatan + y.totalPendapatan, H = x.totalHpp + y.totalHpp
  return { ...akhir, pax: c.n, harga: c.h, diskon: c.diskon, hppPax: Math.round(H / c.n), totalPendapatan: P, totalHpp: H,
    pendapatan: [...x.pendapatan, ...y.pendapatan].sort((p, q) => hariKe(p.tgl) - hariKe(q.tgl)), hpp: [...x.hpp, ...y.hpp].sort((p, q) => hariKe(p.tgl) - hariKe(q.tgl)),
    agen: [...new Set([x.agen, y.agen].filter(Boolean).join(', ').split(', '))].join(', '), tanpaPendapatan: false }
}
// Pilihan "pax minimal wajib": keberangkatan di bawah paxMin digabung ke keberangkatan terdekat yang gabungannya
// memenuhi aturan pax; bila tidak ada, tidak dipakai.
export function paxMinimalWajib(h, opsi = {}) {
  const a = { ...PAX, ...opsi }, L = h.keberangkatan, nMin = Math.max(1, Number(a.paxMin) || 1)
  for (let ulang = 0; ulang < 200; ulang++) {
    const kecil = L.filter(k => k.pax < nMin && !k.dariRemark).sort((p, q) => p.pax - q.pax)[0]
    if (!kecil) break
    const calon = L.filter(k => k !== kecil && !k.dariRemark).sort((p, q) => Math.abs(hariKe(p.tanggal) - hariKe(kecil.tanggal)) - Math.abs(hariKe(q.tanggal) - hariKe(kecil.tanggal)))
    let g = null
    for (const y of calon) {
      const c = sahGabung(a, kecil.totalPendapatan + y.totalPendapatan, kecil.totalHpp + y.totalHpp)
      if (c) { g = { y, c }; break }
    }
    L.splice(L.indexOf(kecil), 1)
    if (g) { L.splice(L.indexOf(g.y), 1); L.push(gabungDua(kecil, g.y, g.c)) }
  }
  return sebulanDua(h, opsi)
}
// Keberangkatan di bawah paxGabung (bawaan 50) pax digabung dengan keberangkatan terdekat (paling jauh 2 bulan) bila
// gabungannya tetap sah: harga dan selisih per pax, paling banyak BATAS_PECAH pax dan Rp2 M (keputusan tim 17 Des 2026:
// "jumlah pax di bawah 50 harusnya bisa digabungkan"). Tanggal gabungan = tanggal yang lebih akhir, jadi semua
// pembayaran tetap sebelum berangkat. Hasil pecah dan keberangkatan dari remark tidak digabung.
const JARAK_GABUNG = 62
export function gabungKecil(hasil, opsi = {}) {
  const a = { ...PAX, ...opsi }, paxMin = Math.max(0, Number(a.paxMin) || 0), batasPax = Math.max(Number(a.paxGabung) || 0, paxMin)
  if (!batasPax || !hasil?.keberangkatan?.length) return hasil
  const boleh = k => k.tanggal && !k.tanpaPendapatan && !k.dariRemark && !k.pecahDari && k.harga > 0
  const L = [...hasil.keberangkatan], lewat = new Set()
  for (let ulang = 0; ulang < 200; ulang++) {
    const kecil = L.filter(k => boleh(k) && k.pax < batasPax && !lewat.has(k)).sort((p, q) => p.pax - q.pax)[0]
    if (!kecil) break
    const jarak = k => Math.abs(hariKe(k.tanggal) - hariKe(kecil.tanggal))
    let g = null
    for (const y of L.filter(k => k !== kecil && boleh(k) && jarak(k) <= JARAK_GABUNG).sort((p, q) => jarak(p) - jarak(q) || p.pax - q.pax)) {
      const P = kecil.totalPendapatan + y.totalPendapatan, H = kecil.totalHpp + y.totalHpp
      if (Math.max(P, H) > BATAS_PECAH.nominal) continue
      const c = sahGabung(a, P, H)
      if (c && c.n <= BATAS_PECAH.pax) { g = { y, c }; break }
    }
    if (!g) { lewat.add(kecil); continue }
    const baru = gabungDua(kecil, g.y, g.c)
    L.splice(L.indexOf(kecil), 1); L.splice(L.indexOf(g.y), 1, baru)
  }
  // Pax minimal per keberangkatan berlaku juga untuk hasil tahap sisa dan nama sama (keputusan tim 17 Des 2026: 6 pax
  // lolos walau minimal 15): yang tetap di bawahnya dan tidak bisa digabung tidak dipakai.
  const buang = L.filter(k => boleh(k) && k.pax < paxMin)
  if (L.length === hasil.keberangkatan.length && !buang.length) return hasil
  const K = L.filter(k => !buang.includes(k)).sort((x, y) => hariKe(x.tanggal) - hariKe(y.tanggal))
  const total = { pendapatan: K.reduce((n, k) => n + (k.totalPendapatan || 0), 0), hpp: K.reduce((n, k) => n + (k.totalHpp || 0), 0) }
  return { ...hasil, keberangkatan: K, total: { ...hasil.total, ...total },
    melanggar: [...(hasil.melanggar || []), ...buang.map(k => ({ tanggal: k.tanggal, pax: k.pax, total: k.totalPendapatan, alasan: [`di bawah ${paxMin} pax dan tidak bisa digabung`] }))] }
}
// Batas satu keberangkatan hasil gabungan (sama dengan batas pecah otomatis): pendapatan atau HPP di atas Rp2 M.
const lewatBatas = (P, H, o = {}) => o.pecahOtomatis !== false && Math.max(P, H) > (Number(o.batasNominal) || 2_000_000_000)
export function sebulanDua(h, opsi = {}) {
  const a = { ...PAX, ...opsi }
  const sah = (p, hTot) => sahGabung(a, p, hTot)
  const kerja = n => { const w = new Date(n * 864e5).getUTCDay(); return w !== 0 && w !== 6 }
  const batas = k => Math.max(...[...k.hpp, ...(k.pendapatan || [])].map(r => hariKe(r.tgl)))
  const label = k => { const [dd, mm, yy] = k.tanggal.split('/').map(Number); k.nama = `${String(dd).padStart(2, '0')} ${BULAN[mm - 1]} ${yy}` }
  const L = h.keberangkatan
  for (let ulang = 0; ulang < 50; ulang++) {
    const per = new Map()
    for (const k of L) { const b = k.tanggal.slice(3); per.set(b, [...(per.get(b) || []), k]) }
    const penuh = [...per.values()].find(x => x.length > 2)
    if (!penuh) break
    let pilih = null
    for (let i = 0; i < penuh.length; i++) for (let j = i + 1; j < penuh.length; j++) {
      const x = penuh[i], y = penuh[j]
      if (x.dariRemark || y.dariRemark) continue
      const P = x.totalPendapatan + y.totalPendapatan, H = x.totalHpp + y.totalHpp
      // Gabungan tidak boleh melewati batas keberangkatan (Rp2 M, keputusan tim 17 Des 2026: Koperasi Rp3,36 M tidak
      // ditambah D BMRIIDJA Rp600 jt); bila tidak ada pasangan yang muat, yang terkecil dilepas.
      if (lewatBatas(P, H, a)) continue
      const c = sah(P, H)
      if (c && (!pilih || P + H < pilih.P + pilih.H)) pilih = { x, y, P, H, c }
    }
    if (pilih) {
      const { x, y, c } = pilih, g = gabungDua(x, y, c)
      L.splice(L.indexOf(x), 1); L.splice(L.indexOf(y), 1); L.push(g)
    } else {
      const kecil = penuh.filter(k => !k.dariRemark).sort((p, q) => p.totalPendapatan + p.totalHpp - q.totalPendapatan - q.totalHpp)[0] || penuh[0]
      L.splice(L.indexOf(kecil), 1)
    }
  }
  // Dua keberangkatan sebulan: yang pembayaran terakhirnya lebih awal ke awal bulan, yang lain ke akhir bulan
  // (Desember paling lambat tanggal 20), selalu sesudah pembayaran terakhir dan di hari kerja.
  const per = new Map()
  for (const k of L) { const b = k.tanggal.slice(3); per.set(b, [...(per.get(b) || []), k]) }
  for (const [b, list] of per) {
    if (list.length !== 2 || list.some(k => k.dariRemark)) continue
    const [mm, yy] = b.split('/').map(Number), awalB = hariKe(`01/${b}`), akhirB = hariKe(`${mm === 12 ? 20 : new Date(Date.UTC(yy, mm, 0)).getUTCDate()}/${b}`)
    const [k0, k1] = [...list].sort((p, q) => batas(p) - batas(q))
    let n1 = akhirB; while (n1 > batas(k1) && !kerja(n1)) n1--
    let n0 = Math.max(awalB, batas(k0) + 1); while (n0 < n1 && !kerja(n0)) n0++
    if (n1 <= batas(k1) || n0 >= n1) continue
    k0.tanggal = dariHari(n0); k1.tanggal = dariHari(n1); label(k0); label(k1)
  }
  L.sort((x, y) => hariKe(x.tanggal) - hariKe(y.tanggal))
  L.forEach((k, i) => { k.kunci = `${k.bulan}-k${i}` })
  h.total.pendapatan = L.reduce((s, k) => s + k.totalPendapatan, 0); h.total.hpp = L.reduce((s, k) => s + k.totalHpp, 0)
  if (h.capai && h.target) { if (h.capai.pendapatan !== null) h.capai.pendapatan = h.total.pendapatan >= h.target.pendapatan; if (h.capai.hpp !== null) h.capai.hpp = h.total.hpp >= h.target.hpp }
  return h
}
function susunLanjut(P, H, opsi) {
  const jumlah = h => h.total.pendapatan + h.total.hpp
  const namaDari = r => kunciNamaPax({ nama: r.nama || namaPihak(r.ket || '') })
  const coba = (lewati, o) => {
    const h = susunPotongNama(P, lewati.size ? H.filter(r => !lewati.has(namaDari(r))) : H, o)
    if (!lewati.size) return h
    const sisa = new Map()
    for (const r of H) if (lewati.has(namaDari(r))) { const n = r.nama || namaPihak(r.ket || ''); sisa.set(n, (sisa.get(n) || 0) + r.nominal) }
    return { ...h, tidakDipakai: [...(h.tidakDipakai || []), ...[...sisa].map(([nama, total]) => ({ nama, total, alasan: 'dilewati supaya total sampel lebih besar' }))] }
  }
  const cari = o => {
    let terbaik = coba(new Set(), o), lewati = new Set()
    for (let putaran = 0; putaran < 2; putaran++) {
      const calon = [...new Set(terbaik.keberangkatan.flatMap(k => k.hpp.map(namaDari)))].filter(n => n && !lewati.has(n))
      let baru = null
      for (const n of calon) { const l = new Set([...lewati, n]), h = coba(l, o); if (jumlah(h) > jumlah(baru?.h || terbaik)) baru = { h, l } }
      if (!baru) break
      terbaik = baru.h; lewati = baru.l
    }
    return terbaik
  }
  return cari(opsi)
}
export function susunPotongNama(P, H, opsi = {}) {
  const a = { ...PAX, ...opsi }
  const desemberLewat = r => { const [d, m] = String(r.tgl).split('/').map(Number); return m === 12 && d > (opsi.akhirDesember ?? 15) }
  const tidakDipakai = []
  const Hok = (H || []).filter(r => r.nominal > 0 && !(desemberLewat(r) && tidakDipakai.push({ nama: r.nama || namaPihak(r.ket || ''), total: r.nominal, alasan: 'sesudah pertengahan Desember' })))
  // HPP yang keterangannya menyebut tanggal ("tiket tgl 18") berangkat di tanggal itu; satu tanggal satu keberangkatan.
  const pasti = new Map()
  const Hbiasa = []
  for (const r of Hok) {
    const t = opsi.tglRemark === false ? null : tglDariRemark(r)
    if (!t) { Hbiasa.push(r); continue }
    if (!pasti.has(t)) pasti.set(t, []); pasti.get(t).push(r)
  }
  const kunci = kelompokNamaMirip(Hbiasa.map(r => ({ ...r, nama: r.nama || namaPihak(r.ket || '') })))
  const per = new Map()
  Hbiasa.forEach((r, i) => {
    const k0 = kunci({ ...r, nama: r.nama || namaPihak(r.ket || '') }), k = k0 === '(tanpa nama)' ? `#${i}` : k0
    if (!per.has(k)) per.set(k, []); per.get(k).push(r)
  })
  // Potongan beserta bulan keberangkatan awalnya.
  const potongan = []
  for (const rows of per.values()) for (const p of potongNama(rows, opsi)) {
    const akhir = p.rows[p.rows.length - 1].tgl, b = bulanKe(akhir)
    p.akhir = akhir
    // Pembayaran terakhir tanggal 1–15: akhir bulan itu (01/10 → 30/10); sesudahnya bulan berikutnya (30/10 → 30/11).
    p.bulan = b % 12 === 11 || hariBulan(akhir) <= HARI_AWAL ? b : b + 1
    potongan.push(p)
  }
  // Pendapatan atas nama yang HPP-nya dipotong ikut dipotong di tanggal keberangkatan rencana tiap potongan
  // (Kifayatul: pembayaran sampai 28/05 untuk potongan pertama, sampai 28/10 untuk potongan kedua, sisanya terakhir),
  // supaya satu nama tidak menjadi satu unit pendapatan yang terlalu besar untuk potongan mana pun.
  let Psisa = (P || []).filter(r => r.nominal > 0).map(r => ({ ...r }))
  const perNama = new Map()
  for (const p of potongan) { const k = kunci({ ...p.rows[0], nama: p.rows[0].nama || namaPihak(p.rows[0].ket || '') }); if (!perNama.has(k)) perNama.set(k, []); perNama.get(k).push(p) }
  for (const list of perNama.values()) {
    if (list.length < 2 || opsi.pecahPendapatan === false) continue
    // Pendapatan nama itu dibagi dengan perbandingan yang sama dengan HPP-nya (urut tanggal): potongan HPP pertama
    // 45% → pendapatan pertama juga ±45%.
    const urutList = [...list].sort((x, y) => hariKe(x.akhir) - hariKe(y.akhir)), totH = urutList.reduce((s, p) => s + p.total, 0)
    const milik = Psisa.filter(r => list[0].rows.some(h => samaNama(h, r))).sort((x, y) => hariKe(x.tgl) - hariKe(y.tgl))
    const totP = milik.reduce((s, r) => s + r.nominal, 0)
    const batasP = []; let kum = 0
    for (const p of urutList) { kum += p.total; batasP.push(totP * kum / totH) }
    let jalan = 0
    for (const r of milik) { const i = batasP.findIndex(t => jalan + r.nominal / 2 < t); r.kelompok = `p${i < 0 ? batasP.length - 1 : i}`; jalan += r.nominal }
  }
  const keberangkatan = [...(opsi.awal || []).map(k => ({ ...k }))]
  const pakaiP = c => { const u = new Terpakai(c.pendapatan); Psisa = Psisa.filter(r => !u.has(r)) }
  // Pendapatan mengikuti HPP: pendapatan atas nama yang sama dengan HPP keberangkatan dipakai tanpa batas jarak, nama
  // lain paling lama 3 bulan sebelum berangkat.
  const pasang = (grup, b, tglTetap) => {
    const rows = grup.flatMap(p => p.rows)
    const akhir = grup.reduce((m, p) => (!m || hariKe(p.akhir) > hariKe(m) ? p.akhir : m), '')
    const tgl = tglTetap || tanggalPasti(b, akhir)
    if (!tglTetap && hariKe(tgl) <= hariKe(akhir)) return null
    const nama = [...new Set(rows.map(r => r.nama || namaPihak(r.ket || '')))].join(', ')
    // cadangan: pendapatan atas nama yang juga ada di HPP hanya untuk keberangkatan nama itu sendiri.
    // Pendapatan atas nama lain paling lama 6 bulan sebelum berangkat (keputusan tim 15 Des 2026, supaya target 50%
    // tercapai di PT Krisma); nama yang sama tanpa batas.
    const jarak = Number(opsi.jarakLain) > 0 ? Number(opsi.jarakLain) : 184
    return pasangPendapatan([{ bulan: b, tanggal: tgl, nama, hpp: rows }], Psisa, { ...opsi, paxMin: 1, paxMaks: Infinity, jarakBayar: jarak, ...(opsi.kunciNama === false ? {} : { cadangan: Hbiasa }) }).keberangkatan[0] || null
  }
  const berhasil = c => c && !c.tanpaPendapatan
  for (const [t, rows] of [...pasti].sort((x, y) => hariKe(x[0]) - hariKe(y[0]))) {
    const c = pasang([{ rows, akhir: rows[rows.length - 1].tgl }], bulanKe(t), t)
    if (!berhasil(c)) { tidakDipakai.push({ nama: rows[0].nama || namaPihak(rows[0].ket || ''), total: rows.reduce((x, r) => x + r.nominal, 0), alasan: `pendapatan tidak cukup untuk keberangkatan ${t}` }); continue }
    c.dariRemark = true; keberangkatan.push(c); pakaiP(c)
  }
  const maksPotong = (Number(opsi.paxPotong) || 30) * (a.hppMin + a.hppMaks) / 2
  // Potongan sebulan dikemas ke keberangkatan paling banyak ±30 pax (yang besar dulu, sisanya mengisi).
  const kemas = grup => {
    const wadah = []
    for (const p of [...grup].sort((x, y) => y.total - x.total)) {
      const w = wadah.find(x => x.total + p.total <= maksPotong)
      if (w) { w.isi.push(p); w.total += p.total } else wadah.push({ isi: [p], total: p.total })
    }
    return wadah.map(w => w.isi)
  }
  const akhirTahun = Math.max(...potongan.map(p => p.bulan), 0)
  const GESER_MAKS = Number(opsi.geserMaks) >= 0 && opsi.geserMaks !== '' && opsi.geserMaks != null ? Number(opsi.geserMaks) : 3
  let tunda = []
  for (let b = Math.min(...potongan.map(p => p.bulan)); b <= akhirTahun; b++) {
    // Keberangkatan mengacu ke HPP: bila pendapatan belum cukup, potongan digeser paling lama GESER_MAKS (3) bulan.
    for (const p of tunda.filter(p => b - p.bulan > GESER_MAKS)) tidakDipakai.push({ nama: p.rows[0].nama || namaPihak(p.rows[0].ket || ''), total: p.total, alasan: 'pendapatan sebelum tanggal keberangkatan tidak cukup' })
    const grup = [...tunda.filter(p => b - p.bulan <= GESER_MAKS), ...potongan.filter(p => p.bulan === b)]
    tunda = []
    if (!grup.length) continue
    // Potongan bulan ini digabung (paling banyak ±30 pax per keberangkatan). Bila pendapatan belum cukup, potongan
    // dicoba satu per satu dari yang terbesar; yang belum tertutup digeser ke bulan berikutnya.
    for (const isi of kemas(grup)) {
      let c = isi.reduce((s, p) => s + p.total, 0) >= a.paxMin * a.hppMin ? pasang(isi, b) : null
      if (berhasil(c)) { keberangkatan.push(c); pakaiP(c); continue }
      const ikut = []
      c = null
      for (const p of [...isi].sort((x, y) => y.total - x.total)) {
        const calon = [...ikut, p]
        if (calon.reduce((s, q) => s + q.total, 0) < a.paxMin * a.hppMin) { ikut.push(p); continue }
        const c1 = pasang(calon, b)
        if (berhasil(c1)) { ikut.push(p); c = c1 } else tunda.push(p)
      }
      if (c) { keberangkatan.push(c); pakaiP(c) } else tunda.push(...ikut.filter(p => !tunda.includes(p)))
    }
    // Potongan Desember tidak bisa digeser lagi.
    if (b % 12 === 11) { for (const p of tunda) tidakDipakai.push({ nama: p.rows[0].nama || namaPihak(p.rows[0].ket || ''), total: p.total, alasan: 'pendapatan sebelum tanggal keberangkatan tidak cukup' }); tunda = [] }
  }
  for (const p of tunda) tidakDipakai.push({ nama: p.rows[0].nama || namaPihak(p.rows[0].ket || ''), total: p.total, alasan: 'pendapatan sebelum tanggal keberangkatan tidak cukup' })
  // Dua keberangkatan di tanggal yang sama: yang kedua dimundurkan ke hari kerja sebelumnya (tetap sesudah pembayaran
  // terakhirnya), atau dimajukan bila tidak bisa, supaya tanggal, kunci, dan invoice tidak bentrok.
  const terpakai = new Set()
  const kerja = n => { const w = new Date(n * 864e5).getUTCDay(); return w !== 0 && w !== 6 }
  // Dua keberangkatan di bulan yang sama (keputusan tim 15 Des 2026): dibuat berjauhan, satu di awal dan satu di akhir
  // bulan (Desember paling lambat tanggal 20), tetap sesudah pembayaran terakhirnya.
  const sebulan = new Map()
  for (const k of keberangkatan) {
    const bln = k.tanggal.slice(3), ada = sebulan.get(bln) || []
    const batas = Math.max(...[...k.hpp, ...(k.pendapatan || [])].map(r => hariKe(r.tgl)))
    if (ada.length && !k.dariRemark) {
      const [mm, yy] = bln.split('/').map(Number), awalB = hariKe(`01/${bln}`), akhirB = hariKe(`${mm === 12 ? 20 : new Date(Date.UTC(yy, mm, 0)).getUTCDate()}/${bln}`)
      const calon = []
      for (let n = Math.max(awalB, batas + 1); n <= akhirB; n++) if (kerja(n) && !terpakai.has(dariHari(n))) { calon.push(n); break }
      for (let n = akhirB; n >= Math.max(awalB, batas + 1); n--) if (kerja(n) && !terpakai.has(dariHari(n))) { calon.push(n); break }
      const jauh = n => Math.min(...ada.map(x => Math.abs(x - n)))
      if (calon.length) { const n = calon.sort((x, y) => jauh(y) - jauh(x))[0]; k.tanggal = dariHari(n) }
    }
    if (!terpakai.has(k.tanggal)) {
      terpakai.add(k.tanggal); sebulan.set(bln, [...ada, hariKe(k.tanggal)])
      const [dd, mm, yy] = k.tanggal.split('/').map(Number)
      k.nama = `${String(dd).padStart(2, '0')} ${BULAN[mm - 1]} ${yy}`
      continue
    }
    let n = hariKe(k.tanggal)
    while (n > batas + 1 && (terpakai.has(dariHari(n)) || !kerja(n))) n--
    if (n <= batas || terpakai.has(dariHari(n)) || !kerja(n)) { n = hariKe(k.tanggal); while (terpakai.has(dariHari(n)) || !kerja(n)) n++ }
    k.tanggal = dariHari(n); terpakai.add(k.tanggal)
    // Label tanggal ikut tanggal yang sudah digeser (sebelumnya label tetap tanggal lama, dua keberangkatan tampak sama).
    const [dd, mm, yy] = k.tanggal.split('/').map(Number)
    k.nama = `${String(dd).padStart(2, '0')} ${BULAN[mm - 1]} ${yy}`
  }
  keberangkatan.sort((x, y) => hariKe(x.tanggal) - hariKe(y.tanggal))
  keberangkatan.forEach((k, i) => { k.kunci = `${k.bulan}-k${i}` })
  const hp = pasangPendapatan([], P, opsi)
  const total = { pendapatan: keberangkatan.reduce((s, x) => s + x.totalPendapatan, 0), hpp: keberangkatan.reduce((s, x) => s + x.totalHpp, 0) }
  return { ...hp, keberangkatan, total, dariHpp: true, capai: { pendapatan: hp.target.pendapatan > 0 ? total.pendapatan >= hp.target.pendapatan : null, hpp: hp.target.hpp > 0 ? total.hpp >= hp.target.hpp : null }, tidakDipakai }
}
