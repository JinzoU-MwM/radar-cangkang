// Invoice dari hasil sampling rekening koran (tab Invoice halaman Sampling): satu invoice per transaksi sampel.
// Nomor, kepada, dan uraian bisa diubah pengguna; tanggal dan jumlah mengikuti transaksi rekening koran.
// Semua diproses di browser, tidak ada data yang dikirim ke server.
import { namaPihak, remarkSingkat } from './rekeningKoran.js'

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

// Daftar invoice dari baris sampel. ubah: { [kunci]: { kepada, uraian, pakai } } isian pengguna per transaksi.
// opsi: { pola, mulai, uraian } — uraian bawaan dipakai bila baris tidak diubah (kosong → remark transaksi).
export const kunciTrx = r => `${r.bank || ''}|${r.rekening || ''}|${r.tgl}|${r.nominal}|${r.ket}`
export function susunInvoice(rows, { pola = 'INV/{n}/{bln}/{thn}', mulai = 1, uraian = '' } = {}, ubah = {}) {
  const hasil = []
  for (const r of rows || []) {
    const k = kunciTrx(r), u = ubah[k] || {}
    if (u.pakai === false) continue
    const urut = (Number(mulai) || 1) + hasil.length
    hasil.push({
      kunci: k,
      nomor: u.nomor || nomorInvoice(pola, urut, r.tgl),
      tgl: r.tgl,
      tanggal: tanggalPanjang(r.tgl),
      kepada: u.kepada ?? (r.kelompok || namaPihak(r.ket)),
      uraian: u.uraian ?? (uraian || remarkSingkat(r.ket)),
      jumlah: r.nominal,
      terbilang: terbilang(r.nominal),
    })
  }
  return hasil
}
