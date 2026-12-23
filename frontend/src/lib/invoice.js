// Invoice dari hasil sampling rekening koran (tab Invoice halaman Sampling): satu invoice per transaksi sampel.
// Isian mengikuti format invoice tim: tagihan ke, tanggal, nomor invoice, rincian (keterangan, pax, harga satuan,
// total), note pembayaran (transaksi rekening koran), sub total, diskon, total pembayaran, hormat kami.
// Transaksi dari nama yang sama digabung jadi satu invoice. Nomor, tanggal, tagihan ke, keterangan, pax, dan diskon
// bisa diubah pengguna; nominal pembayaran mengikuti transaksi rekening koran. Semua diproses di browser, tidak ada data yang dikirim ke server.
import { namaPihak, remarkSingkat, kelompokNama, parseAngka } from './rekeningKoran.js'

const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember']
const ROMAWI = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII']

// "05/01/2025" → "5 Januari 2025"; bentuk lain dikembalikan apa adanya.
export function tanggalPanjang(tgl) {
  const m = String(tgl || '').match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/)
  return m && BULAN[+m[2] - 1] ? `${+m[1]} ${BULAN[+m[2] - 1]} ${m[3]}` : String(tgl || '')
}

// Nomor invoice dari pola: {n} nomor urut (3 digit), {bln} bulan Romawi, {bulan} bulan 2 digit, {thn} tahun transaksi.
// Contoh pola "INV/{n}/{bln}/{thn}" → "INV/001/I/2025".
export function nomorInvoice(pola, urut, tgl) {
  const m = String(tgl || '').match(/^\d{1,2}\/(\d{1,2})\/(\d{4})$/)
  const bln = m ? +m[1] : 0
  return String(pola || '{n}')
    .replace(/\{n\}/g, String(urut).padStart(3, '0'))
    .replace(/\{bln\}/g, ROMAWI[bln - 1] || '')
    .replace(/\{bulan\}/g, bln ? String(bln).padStart(2, '0') : '')
    .replace(/\{thn\}/g, m ? m[2] : '')
}

// Terbilang bahasa Indonesia untuk rupiah bulat: 1_250_000 → "satu juta dua ratus lima puluh ribu rupiah".
const SATUAN = ['', 'satu', 'dua', 'tiga', 'empat', 'lima', 'enam', 'tujuh', 'delapan', 'sembilan', 'sepuluh', 'sebelas']
function eja(n) {
  if (n < 12) return SATUAN[n]
  if (n < 20) return `${SATUAN[n - 10]} belas`
  if (n < 100) return `${SATUAN[Math.floor(n / 10)]} puluh ${eja(n % 10)}`
  if (n < 200) return `seratus ${eja(n - 100)}`
  if (n < 1000) return `${SATUAN[Math.floor(n / 100)]} ratus ${eja(n % 100)}`
  if (n < 2000) return `seribu ${eja(n - 1000)}`
  for (const [b, nama] of [[1e12, 'triliun'], [1e9, 'miliar'], [1e6, 'juta'], [1e3, 'ribu']]) {
    if (n >= b) return `${eja(Math.floor(n / b))} ${nama} ${eja(n % b)}`
  }
  return ''
}
export function terbilang(n) {
  const v = Math.round(Math.abs(Number(n) || 0))
  return v ? `${eja(v).replace(/\s+/g, ' ').trim()} rupiah` : 'nol rupiah'
}

// Tanggal pendek untuk invoice dan note pembayaran: "23/06/2025" → "23 Jun 2025".
export function tanggalPendek(tgl) {
  const m = String(tgl || '').match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/)
  return m && BULAN[+m[2] - 1] ? `${+m[1]} ${BULAN[+m[2] - 1].slice(0, 3)} ${m[3]}` : String(tgl || '')
}
// Jatuh tempo: tanggal invoice pendek ("23 Jun 2025") ditambah sejumlah hari, hasilnya tanggal pendek juga.
// Hari kosong, nol, atau tanggal yang tidak terbaca menghasilkan '' (tidak ditulis di invoice).
export function jatuhTempo(tanggal, hari) {
  const n = Math.round(Number(hari))
  if (!(n > 0)) return ''
  const m = String(tanggal || '').match(/^(\d{1,2}) (\S{3}) (\d{4})$/)
  const b = m ? BULAN.findIndex(x => x.slice(0, 3) === m[2]) : -1
  if (b < 0) return ''
  const t = new Date(Date.UTC(+m[3], b, +m[1] + n))
  return tanggalPendek(`${t.getUTCDate()}/${t.getUTCMonth() + 1}/${t.getUTCFullYear()}`)
}
// "2025-06-20" (input tanggal) ↔ "20/06/2025" (format rekening koran).
export const dariIso = v => { const m = String(v || '').match(/^(\d{4})-(\d{2})-(\d{2})$/); return m ? `${m[3]}/${m[2]}/${m[1]}` : '' }
export const keIso = t => { const m = String(t || '').match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/); return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : '' }
const urutTgl = t => keIso(t) || String(t || '')

// Satu invoice per nama "Tagihan ke": semua transaksi sampel dari nama yang sama digabung (note pembayaran berisi
// tiap transfer, totalnya = total pembayaran), seperti invoice grup umroh yang dibayar beberapa kali.
// ubahTrx: { [kunciTrx]: { pakai, kepada } } — kepada dipakai untuk memindah transaksi ke invoice lain.
// ubahInv: { [kunciInvoice]: { nomor, tanggal (yyyy-mm-dd), uraian, pax, diskon } }.
// opsi: { pola, mulai, uraian } — uraian bawaan dipakai bila invoice tidak diubah (kosong → remark transaksi pertama).
// Sub total = total pembayaran + diskon; harga satuan = sub total / pax.
// Note pembayaran invoice: nama bank saja ("BRI 5563" -> "BRI"), tanpa nomor rekening.
export const namaBank = b => String(b || '').replace(/\s*\d+$/, '').trim() || String(b || '')
export const kunciTrx = r => `${r.bank || ''}|${r.rekening || ''}|${r.tgl}|${r.nominal}|${r.ket}`
export const kunciInvoice = nama => String(nama || '').trim().toUpperCase().replace(/\s+/g, ' ')
const bulatPositif = (v, awal) => { const n = Math.round(Number(v)); return Number.isFinite(n) && n > 0 ? n : awal }
// Nama bawaan tiap transaksi: kelompok nama yang sama dengan Notepad/Excel (nama terpotong digabung ke nama lengkap).
export function namaBawaan(rows) {
  const m = {}
  for (const g of kelompokNama(rows)) for (const r of g.rows) m[kunciTrx(r)] = r.kelompok || g.nama
  return m
}
export function susunInvoice(rows, { pola = 'INV/{n}/{bln}/{thn}', mulai = 1, uraian = '' } = {}, ubahTrx = {}, ubahInv = {}) {
  const awal = namaBawaan(rows), per = new Map()
  for (const r of rows || []) {
    const k = kunciTrx(r), u = ubahTrx[k] || {}
    if (u.pakai === false) continue
    const nama = (u.kepada ?? awal[k] ?? namaPihak(r.ket)).trim() || '(tanpa nama)'
    const ki = kunciInvoice(nama)
    if (!per.has(ki)) per.set(ki, { nama, rows: [] })
    per.get(ki).rows.push(r)
  }
  const grup = [...per.entries()].map(([ki, g]) => ({ ki, ...g, rows: g.rows.sort((a, b) => urutTgl(a.tgl).localeCompare(urutTgl(b.tgl))) }))
    .sort((a, b) => urutTgl(a.rows[0].tgl).localeCompare(urutTgl(b.rows[0].tgl)) || a.nama.localeCompare(b.nama))
  return grup.map((g, i) => {
    const u = ubahInv[g.ki] || {}
    const tgl = dariIso(u.tanggal) || g.rows[0].tgl
    const total = g.rows.reduce((s, r) => s + r.nominal, 0)
    const pax = bulatPositif(u.pax, 1)
    const diskon = Math.max(0, Math.round(Number(u.diskon) || 0))
    const subtotal = total + diskon
    return {
      kunci: g.ki,
      nomor: u.nomor || nomorInvoice(pola, (Number(mulai) || 1) + i, tgl),
      tgl,
      tanggal: tanggalPendek(tgl),
      kepada: g.nama,
      uraian: u.uraian ?? (uraian || remarkSingkat(g.rows[0].ket)),
      pax,
      harga: Math.round(subtotal / pax),
      subtotal,
      diskon,
      total,
      bayar: g.rows.map(r => ({ tanggal: tanggalPendek(r.tgl), bank: namaBank(r.bank), nominal: r.nominal })),
      terbilang: terbilang(total),
    }
  })
}

// Invoice isi manual (tab Invoice tanpa rekening koran). Tiap isian: { id, kepada, tanggal (yyyy-mm-dd), nomor, uraian,
// pax, harga, diskon, bayar: [{ tanggal (yyyy-mm-dd), ket, nominal }] }. Sub total = pax x harga satuan; total
// pembayaran = sub total - diskon. Note pembayaran hanya baris yang nominalnya diisi, urut tanggal. Nomor kosong → dari pola.
// Invoice terbit saat pembayaran: bila ada note pembayaran bertanggal, tanggal invoice (dan bulan/tahun di nomor) =
// tanggal pembayaran paling awal; tanpa itu, tanggal yang diisi.
const angka = v => Math.max(0, Math.round(parseAngka(v) || 0))
const SATUAN_NOMINAL_RX = /\b(?:juta|jt|ribu|rb|miliar|milyar|triliun)\b|\d\s*(?:juta|jt|ribu|rb|miliar|milyar|triliun)\b/i
export const nominalBersatuan = v => SATUAN_NOMINAL_RX.test(String(v ?? ''))
export function invoiceManual(list, { pola = '{n}/RK/{bln}/{thn}', mulai = 1 } = {}) {
  return (list || []).map((x, i) => {
    const bayarTgl = (x.bayar || []).filter(b => angka(b.nominal) > 0).map(b => String(b.tanggal || '')).filter(t => /^\d{4}-\d{2}-\d{2}$/.test(t)).sort()
    const tgl = dariIso(bayarTgl[0] || x.tanggal)
    const pax = bulatPositif(x.pax, 1), harga = angka(x.harga), diskon = angka(x.diskon)
    const subtotal = pax * harga, total = Math.max(0, subtotal - diskon)
    const nominalPeringatan = []
    if (nominalBersatuan(x.harga)) nominalPeringatan.push(`harga "${String(x.harga).trim()}"`)
    if (nominalBersatuan(x.diskon)) nominalPeringatan.push(`diskon "${String(x.diskon).trim()}"`)
    for (const b of x.bayar || []) if (nominalBersatuan(b.nominal)) nominalPeringatan.push(`pembayaran "${String(b.nominal).trim()}"`)
    return {
      kunci: x.id,
      nomor: String(x.nomor || '').trim() || nomorInvoice(pola, (Number(mulai) || 1) + i, tgl),
      tgl,
      tanggal: tanggalPendek(tgl),
      kepada: String(x.kepada || '').trim(),
      uraian: String(x.uraian || ''),
      pax,
      harga,
      subtotal,
      diskon,
      diskonBerlebih: diskon > 0 && diskon > subtotal,
      nominalPeringatan,
      total,
      // Note pembayaran urut tanggal (baris tanpa tanggal di akhir, urutan isian dipertahankan).
      bayar: (x.bayar || []).filter(b => angka(b.nominal) > 0)
        .map((b, j) => ({ b, j, t: /^\d{4}-\d{2}-\d{2}$/.test(String(b.tanggal || '')) ? String(b.tanggal) : '9999' }))
        .sort((p, q) => p.t.localeCompare(q.t) || p.j - q.j).map(({ b }) => b)
        .map(b => ({ tanggal: tanggalPendek(dariIso(b.tanggal)), bank: String(b.ket || '').trim(), nominal: angka(b.nominal) })),
      terbilang: terbilang(total),
    }
  })
}

// Isi rekening sekaligus (permintaan tim 16 Des 2026): keterangan note pembayaran yang kosong atau masih umum ("Bank")
// diisi `rekening` di semua invoice. Hasil: jumlah baris yang diisi. Baris tanpa tanggal dan nominal tidak disentuh.
export function isiRekeningKosong(list, rekening) {
  const isi = String(rekening || '').trim()
  if (!isi) return 0
  let n = 0
  for (const inv of list || []) for (const b of inv.bayar || []) {
    const ket = String(b.ket || '').trim()
    if ((ket && !/^bank$/i.test(ket)) || (!b.tanggal && !String(b.nominal || '').trim())) continue
    b.ket = isi; n++
  }
  return n
}
