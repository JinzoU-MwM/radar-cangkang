// Sampling rekening koran: baca mutasi dari teks PDF atau tabel (CSV/Excel), lalu saring transaksi yang perlu dicek.
// Semua berjalan di browser; berkas tidak dikirim ke server. Kriteria (permintaan tim, 8 Des 2026):
// - kredit = pendapatan PT, debit = HPP PT; hasil: bank, tanggal, nama pengirim/penerima, remark, nominal;
// - periode 1 Jan–31 Des 2025 (bisa diubah);
// - nominal ≥ Rp5.000.000 yang bulat, kelipatan opsi.kelipatan (bawaan Rp1.000.000: 10.000.800 tidak masuk);
// - nominal di bawah Rp5.000.000 hanya bila keterangannya menyebut umroh;
// - setoran tunai, refund/pengembalian dana, dan pindah buku/pemindahan dana tidak dimasukkan.

export const SAMPLING = { besar: 5_000_000, kelipatan: 1_000_000, kecil: 5_000_000, umroh: true, dari: '2025-01-01', sampai: '2025-12-31' }

export const UMROH_RX = /\bUMR(?:OH?|AH)\b|UMROH|UMRAH/i
export const KECUALI_RX = /PINDAH\s*BUKU|PEMINDAHBUKUAN|PEMINDAHAN\s+(?:BUKU|DANA)|OVERBOOK|SETOR(?:AN)?\s*TUNAI|STR\s*TUNAI|CASH\s*DEPOSIT|SETOR\s*TUN/i
export const REFUND_RX = /REFUND|PENGEMBALIAN|RETUR\b|REVERSAL|\bREVERSE\b/i
const BUKAN_TRX_RX = /SALDO\s*AWAL|SALDO\s*AKHIR|SALDO\s*PENUTUP|OPENING\s*BALANCE|CLOSING\s*BALANCE|BEGINNING\s*BALANCE/i
const KEPALA_RX = /^(TANGGAL|TGL|DATE|KETERANGAN|URAIAN|DESCRIPTION|HALAMAN|PAGE|BERSAMBUNG|NO\.?\s*REKENING|NOMOR\s*REKENING|PERIODE|MATA\s*UANG|CATATAN|MUTASI|SALDO\b|TOTAL|JUMLAH)/i

const BANK = [
  ['BCA', /BANK CENTRAL ASIA|KLIKBCA|\bBCA\b/],
  ['MANDIRI', /BANK MANDIRI|\bMANDIRI\b|LIVIN/],
  ['BRI', /BANK RAKYAT INDONESIA|\bBRI\b|BRIMO/],
  ['BNI', /BANK NEGARA INDONESIA|\bBNI\b/],
  ['BSI', /BANK SYARIAH INDONESIA|\bBSI\b/],
  ['CIMB NIAGA', /CIMB/],
  ['PERMATA', /PERMATA/],
  ['DANAMON', /DANAMON/],
  ['BTN', /BANK TABUNGAN NEGARA|\bBTN\b/],
  ['OCBC', /OCBC/],
  ['MAYBANK', /MAYBANK/],
  ['PANIN', /PANIN/],
  ['MEGA', /BANK MEGA/],
  ['BJB', /\bBJB\b/],
  ['SEABANK', /SEABANK/],
  ['JAGO', /BANK JAGO/],
  ['MUAMALAT', /MUAMALAT/],
]
const BANK_RX = new RegExp('\\b(?:BANK\\s+)?(?:' + ['BCA', 'MANDIRI', 'BRI', 'BNI', 'BSI', 'CIMB(?:\\s+NIAGA)?', 'PERMATA', 'DANAMON',
  'BTN', 'OCBC(?:\\s+NISP)?', 'MAYBANK', 'PANIN', 'MEGA', 'BJB', 'SEABANK', 'JAGO', 'MUAMALAT', 'BPD', 'BTPN'].join('|') + ')\\b', 'gi')

// Bank pemilik rekening: nama bank yang paling awal muncul di teks (kop rekening koran).
export function deteksiBank(teks) {
  const t = String(teks || '').replace(/\s+/g, ' ').slice(0, 4000).toUpperCase()   // PDF memecah teks per kata
  let best = null
  for (const [nama, rx] of BANK) {
    const m = rx.exec(t)
    if (m && (!best || m.index < best.i)) best = { nama, i: m.index }
  }
  return best?.nama || ''
}

// "1,000,000.00", "1.000.000,00", "1.000.000", "500.00" → angka.
export function parseAngka(s) {
  let v = String(s ?? '').replace(/[^\d.,-]/g, '')
  if (!v) return null
  const neg = v.startsWith('-')
  v = v.replace(/-/g, '')
  const i = Math.max(v.lastIndexOf('.'), v.lastIndexOf(','))
  if (i >= 0 && v.length - i - 1 <= 2 && v.length - i - 1 > 0) v = v.slice(0, i).replace(/[.,]/g, '') + '.' + v.slice(i + 1)
  else v = v.replace(/[.,]/g, '')
  const n = Number(v)
  return Number.isFinite(n) ? (neg ? -n : n) : null
}

const BULAN = { JAN: 1, FEB: 2, MAR: 3, APR: 4, MEI: 5, MAY: 5, JUN: 6, JUL: 7, AGU: 8, AGS: 8, AUG: 8, SEP: 9, OKT: 10, OCT: 10, NOV: 11, DES: 12, DEC: 12 }
const TGL_RX = [
  /^(\d{4})-(\d{2})-(\d{2})\b/,
  /^(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{2,4}))?(?![\d/.-])/,
  /^(\d{1,2})[\s-]+(JAN|FEB|MAR|APR|MEI|MAY|JUN|JUL|AGU|AGS|AUG|SEP|OKT|OCT|NOV|DES|DEC)[A-Z]*[\s-]*(\d{2,4})?\b/i,
]
// Tanggal di awal teks → { tgl: 'dd/mm/yyyy', panjang } atau null.
export function bacaTanggal(teks, tahun) {
  const s = String(teks || '').trim()
  for (let k = 0; k < TGL_RX.length; k++) {
    const m = TGL_RX[k].exec(s)
    if (!m) continue
    let d, mo, y
    if (k === 0) [y, mo, d] = [+m[1], +m[2], +m[3]]
    else if (k === 1) [d, mo, y] = [+m[1], +m[2], m[3] ? +m[3] : tahun]
    else [d, mo, y] = [+m[1], BULAN[m[2].slice(0, 3).toUpperCase()], m[3] ? +m[3] : tahun]
    if (y && y < 100) y += 2000
    if (!(d >= 1 && d <= 31 && mo >= 1 && mo <= 12)) return null
    const p = n => String(n).padStart(2, '0')
    return { tgl: `${p(d)}/${p(mo)}${y ? '/' + y : ''}`, panjang: String(teks).length - String(teks).trimStart().length + m[0].length }
  }
  return null
}

export function tebakTahun(teks) {
  const t = String(teks || '')
  const m = /PERIODE[^\n]{0,60}?\b(20\d{2})\b/i.exec(t) || /\b(20\d{2})\b/.exec(t)
  return m ? +m[1] : null
}

// Nominal berformat (pemisah ribuan, atau ratusan dengan 2 desimal) plus penanda DB/CR di belakangnya.
// Angka mentah tanpa pemisah ("5000000.00", sering diulang di keterangan BCA) sengaja tidak dihitung.
const NOMINAL_RX = /(?<![\d.,])([+-]?)(\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{1,2})?|\d{1,3}[.,]\d{2})(?![\d])(?:\s*(DB|CR|DR|KR|D|K)(?![A-Z]))?/gi
function nominalDi(teks) {
  const out = []
  for (const m of String(teks).matchAll(NOMINAL_RX)) {
    const v = parseAngka(m[2])
    if (v == null) continue
    const tanda = (m[3] || '').toUpperCase()
    const arah = /^(DB|DR|D)$/.test(tanda) || m[1] === '-' ? 'D' : /^(CR|KR|K)$/.test(tanda) || m[1] === '+' ? 'K' : ''
    out.push({ v, arah, i: m.index, len: m[0].length })
  }
  return out
}

function arahDariKet(ket) {
  const t = ` ${String(ket).toUpperCase()} `
  if (/\s(CR|KR|KREDIT|CREDIT|MASUK|DARI)\s/.test(t)) return 'K'
  if (/\s(DB|DR|DEBET|DEBIT|KELUAR|TARIK|TARIKAN)\s/.test(t)) return 'D'
  return ''
}

// Kelompokkan potongan teks PDF ({ str, x, y, page }) menjadi baris, urut atas-bawah lalu kiri-kanan.
export function susunBaris(items, toleransi = 2.5) {
  const per = new Map()
  for (const it of items || []) {
    if (!String(it.str || '').trim()) continue
    const arr = per.get(it.page) || []
    arr.push(it)
    per.set(it.page, arr)
  }
  const out = []
  for (const page of [...per.keys()].sort((a, b) => a - b)) {
    const arr = per.get(page).sort((a, b) => b.y - a.y || a.x - b.x)
    let cur = null
    for (const it of arr) {
      if (!cur || Math.abs(cur.y - it.y) > toleransi) { cur = { page, y: it.y, parts: [] }; out.push(cur) }
      cur.parts.push(it)
    }
  }
  return out.map(b => ({ page: b.page, text: b.parts.sort((a, c) => a.x - c.x).map(p => p.str.trim()).join('  ') }))
}

// Baris teks rekening koran → transaksi { tgl, ket, nominal, arah: 'K'|'D'|'', saldo }.
// Baris bertanggal memulai transaksi; baris tanpa tanggal sesudahnya (halaman yang sama) menjadi lanjutan keterangan.
// Arah: penanda DB/CR di nominal, kolom debit/kredit (3 angka: debit, kredit, saldo), selisih saldo, lalu kata di
// keterangan.
export function trxDariBaris(baris, { tahun = null } = {}) {
  const out = []
  let saldo = null, cur = null, lanjut = 0
  const tutup = () => { if (cur) { selesaikan(cur); out.push(cur) } cur = null }
  const selesaikan = t => {
    t.ket = t.ket.replace(/\s+/g, ' ').trim()
    if (!t.arah) t.arah = arahDariKet(t.ket)
  }
  for (const b of baris || []) {
    const text = typeof b === 'string' ? b : b.text
    const page = typeof b === 'string' ? 0 : b.page
    const tg = bacaTanggal(text, tahun)
    if (!tg) {
      if (BUKAN_TRX_RX.test(text)) {
        const a = nominalDi(text).at(-1)
        if (a && /AWAL|OPENING|BEGINNING/i.test(text)) saldo = a.v
        continue
      }
      if (cur && cur.page === page && lanjut < 4 && !KEPALA_RX.test(text.trim())) {
        if (cur.nominal == null) isiNominal(cur, text)
        cur.ket += ' ' + hapusNominal(text)
        lanjut++
      }
      continue
    }
    tutup()
    const sisa = text.slice(tg.panjang).replace(/^\s*\d{1,2}[/.-]\d{1,2}(?:[/.-]\d{2,4})?\s/, ' ')   // tanggal valuta
    if (BUKAN_TRX_RX.test(sisa)) {
      const a = nominalDi(sisa).at(-1)
      if (a && /AWAL|OPENING|BEGINNING/i.test(sisa)) saldo = a.v
      continue
    }
    cur = { tgl: tg.tgl, ket: '', nominal: null, arah: '', saldo: null, page }
    lanjut = 0
    isiNominal(cur, sisa)
    cur.ket = hapusNominal(sisa)
  }
  tutup()

  function isiNominal(t, teks) {
    const a = nominalDi(teks)
    if (!a.length) return
    const bertanda = a.find(x => x.arah)
    if (bertanda) {
      t.nominal = bertanda.v; t.arah = bertanda.arah
      const s = a.filter(x => x !== bertanda && x.i > bertanda.i).at(-1)
      if (s) t.saldo = s.v
    } else if (a.length >= 3) {
      const [db, cr, s] = a.slice(-3)
      t.saldo = s.v
      if (db.v > 0 && !(cr.v > 0)) { t.nominal = db.v; t.arah = 'D' }
      else if (cr.v > 0 && !(db.v > 0)) { t.nominal = cr.v; t.arah = 'K' }
      else t.nominal = Math.max(db.v, cr.v)
    } else if (a.length === 2) {
      t.nominal = a[0].v; t.saldo = a[1].v
    } else t.nominal = a[0].v
    if (!t.arah && t.saldo != null && saldo != null && t.nominal != null) {
      if (Math.abs(saldo - t.nominal - t.saldo) < 1) t.arah = 'D'
      else if (Math.abs(saldo + t.nominal - t.saldo) < 1) t.arah = 'K'
    }
    if (t.saldo != null) saldo = t.saldo
    else if (saldo != null && t.arah && t.nominal != null) saldo += t.arah === 'K' ? t.nominal : -t.nominal
  }
  return out.filter(t => t.nominal > 0)
}
// Buang nominal berformat dan pengulangan mentah ("15000000.00") dari keterangan.
const hapusNominal = s => String(s).replace(NOMINAL_RX, ' ').replace(/(?<![\w/])\d{4,}[.,]\d{2}(?![\w/])/g, ' ')

// Tabel (CSV/Excel, baris pertama yang memuat kepala kolom) → transaksi.
const KOLOM = {
  tgl: /^(TANGGAL|TGL|DATE|TRANSACTION DATE|TANGGAL TRANSAKSI|POSTING DATE|TGL\.? TRANSAKSI)/i,
  ket: /(KETERANGAN|URAIAN|DESCRIPTION|DESKRIPSI|REMARK|DETAIL|TRANSAKSI$)/i,
  db: /^(DEBET|DEBIT|DB|DR|MUTASI DEBET|MUTASI DEBIT|WITHDRAWAL|PENARIKAN|KELUAR)/i,
  cr: /^(KREDIT|CREDIT|CR|KR|MUTASI KREDIT|DEPOSIT|SETORAN|MASUK)$/i,
  mutasi: /^(MUTASI|NOMINAL|JUMLAH|AMOUNT)$/i,
  tanda: /^(DB\/CR|D\/K|CR\/DB|JENIS|TYPE|TIPE)$/i,
  saldo: /^(SALDO|BALANCE)/i,
}
export function trxDariTabel(rows, { tahun = null } = {}) {
  const sel = v => String(v ?? '').trim()
  let h = -1, map = null
  for (let i = 0; i < Math.min(rows.length, 40); i++) {
    const r = rows[i].map(sel)
    const m = {}
    r.forEach((c, j) => {
      for (const [k, rx] of Object.entries(KOLOM)) if (m[k] == null && rx.test(c)) { m[k] = j; break }
    })
    if (m.tgl != null && (m.db != null || m.cr != null || m.mutasi != null)) { h = i; map = m; break }
  }
  if (h < 0) return []
  const out = []
  for (const r of rows.slice(h + 1)) {
    const tglMentah = r[map.tgl]
    const tg = tglMentah instanceof Date
      ? { tgl: `${String(tglMentah.getDate()).padStart(2, '0')}/${String(tglMentah.getMonth() + 1).padStart(2, '0')}/${tglMentah.getFullYear()}` }
      : bacaTanggal(sel(tglMentah), tahun)
    if (!tg) continue
    const ket = map.ket != null ? sel(r[map.ket]) : ''
    if (BUKAN_TRX_RX.test(ket)) continue
    const angka = v => typeof v === 'number' ? v : parseAngka(sel(v).replace(/\s*(DB|CR|DR|KR|D|K)$/i, ''))
    let nominal = null, arah = ''
    const db = map.db != null ? angka(r[map.db]) : null
    const cr = map.cr != null ? angka(r[map.cr]) : null
    if (db) { nominal = Math.abs(db); arah = 'D' }
    else if (cr) { nominal = Math.abs(cr); arah = 'K' }
    else if (map.mutasi != null) {
      const mentah = sel(r[map.mutasi])
      const v = angka(r[map.mutasi])
      if (v) {
        nominal = Math.abs(v)
        const t = map.tanda != null ? sel(r[map.tanda]).toUpperCase() : (/(DB|DR|D)$/i.exec(mentah)?.[1] || /(CR|KR|K)$/i.exec(mentah)?.[1] || '').toUpperCase()
        arah = /^(DB|DR|D|DEBET|DEBIT)/.test(t) || v < 0 ? 'D' : /^(CR|KR|K|KREDIT|CREDIT)/.test(t) ? 'K' : arahDariKet(ket)
      }
    }
    if (!(nominal > 0)) continue
    out.push({ tgl: tg.tgl, ket, nominal, arah: arah || arahDariKet(ket), saldo: map.saldo != null ? angka(r[map.saldo]) : null })
  }
  return out
}

// CSV/TSV sederhana (tanda kutip ganda, pemisah koma/titik koma/tab ditebak dari baris pertama).
export function bacaCsv(teks) {
  const s = String(teks || '').replace(/^﻿/, '')
  const awal = s.split(/\r?\n/).slice(0, 5).join('\n')
  const sep = [';', '\t', ','].map(c => [c, awal.split(c).length]).sort((a, b) => b[1] - a[1])[0][0]
  const rows = []
  let row = [], f = '', q = false
  for (let i = 0; i < s.length; i++) {
    const c = s[i]
    if (q) {
      if (c === '"' && s[i + 1] === '"') { f += '"'; i++ }
      else if (c === '"') q = false
      else f += c
    } else if (c === '"') q = true
    else if (c === sep) { row.push(f); f = '' }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && s[i + 1] === '\n') i++
      row.push(f); rows.push(row); row = []; f = ''
    } else f += c
  }
  if (f || row.length) { row.push(f); rows.push(row) }
  return rows
}

// Kata yang bukan nama: kode transaksi, kanal, arah.
const BUKAN_NAMA = new Set(('TRSF TRF TRANSFER TRANSFR E-BANKING EBANKING E-BANK IBANK IB MB M-BANKING MBANKING CR DB DR KR ' +
  'BI-FAST BIFAST BIF FAST SWITCHING SW ONLINE INHOUSE INTERBANK ANTAR ANTARBANK BANK KE DARI KPD KEPADA UTK UNTUK ' +
  'LLG SKN RTGS OTOMATIS AUTODEBET AUTO KLIRING CLEARING MCM MYBCA KLIKBCA LIVIN BRIMO BNIDIRECT QRIS VA VIRTUAL ACCOUNT ' +
  'ATM CDM TARIKAN TARIK DEBET DEBIT KREDIT CREDIT MUTASI TRANSAKSI TRX REF NO IDR RP BIAYA ADM FEE BERITA PEMBAYARAN ' +
  'PAYMENT BYR BAYAR INCOMING OUTGOING IN OUT FT FTSCY FTFVA TGL TANGGAL').split(' '))
// Nama pengirim/penerima dari keterangan: buang kode (token berangka/bergaris miring), nama bank, dan kata kanal.
export function namaDariKet(ket) {
  const t = String(ket || '').toUpperCase().replace(BANK_RX, ' ').replace(/[|:;,()]/g, ' ')
  const kata = t.split(/\s+/).filter(w => w && !/\d/.test(w) && !w.includes('/') && !BUKAN_NAMA.has(w.replace(/[.\-]+$/, '')) && w.length > 1)
  return kata.join(' ').trim() || String(ket || '').trim()
}

// Bank lawan transaksi bila disebut di keterangan (mis. "BI-FAST ... BANK BRI"), selain bank rekening.
export function bankDiKet(ket, bankRek = '') {
  for (const m of String(ket || '').toUpperCase().matchAll(BANK_RX)) {
    const b = m[0].replace(/^BANK\s+/, '').replace(/\s+/g, ' ')
    if (b && !bankRek.toUpperCase().startsWith(b)) return b
  }
  return ''
}

export const bulat = (v, kelipatan = SAMPLING.kelipatan) => Math.abs(v % kelipatan) < 0.005
export const dikecualikan = t => KECUALI_RX.test(t.ket || '') || REFUND_RX.test(t.ket || '')
const tglIso = s => { const [d, m, y] = String(s).split('/'); return y ? `${y}-${m}-${d}` : '' }

// Saring transaksi (bawaan SAMPLING; opsi menimpa). Hasil per transaksi: + nama, alasan ('besar' | 'umroh').
// Dengan batas periode, transaksi tanpa tahun tidak dimasukkan.
export function saringSampling(trx, opsi = {}) {
  const o = { ...SAMPLING, ...opsi }
  const out = []
  for (const t of trx || []) {
    if (dikecualikan(t)) continue
    if (o.dari || o.sampai) {
      const iso = tglIso(t.tgl)
      if (!iso || (o.dari && iso < o.dari) || (o.sampai && iso > o.sampai)) continue
    }
    const alasan = t.nominal >= o.besar && bulat(t.nominal, o.kelipatan) ? 'besar'
      : o.umroh && t.nominal < o.kecil && UMROH_RX.test(t.ket || '') ? 'umroh' : ''
    if (alasan) out.push({ ...t, nama: namaDariKet(t.ket), alasan })
  }
  return out
}

export const rupiah = v => 'Rp' + Math.round(Number(v) || 0).toLocaleString('id-ID')
const tglKunci = s => { const [d, m, y] = String(s).split('/'); return `${y || '0000'}${m}${d}` }

// Hasil akhir untuk Notepad (CRLF): KREDIT (pendapatan PT), DEBIT (HPP PT), lalu yang arahnya tidak terbaca.
// rows: hasil saringSampling yang sudah diberi .bank (dan .bankLawan bila ada).
export function notepadSampling(rows, { berkas = [], dibuat = new Date(), opsi = {} } = {}) {
  const o = { ...SAMPLING, ...opsi }
  const fmt = iso => String(iso).split('-').reverse().join('/')
  const L = ['SAMPLING REKENING KORAN', `Dibuat   : ${dibuat.toLocaleString('id-ID')}`]
  for (const b of berkas) L.push(`Berkas   : ${b.nama}${b.bank ? ` (${b.bank})` : ''}, ${b.jumlah} transaksi terbaca`)
  if (o.dari || o.sampai) L.push(`Periode  : ${o.dari ? fmt(o.dari) : 'awal'} s.d. ${o.sampai ? fmt(o.sampai) : 'akhir'}`)
  L.push(`Kriteria : nominal >= ${rupiah(o.besar)} yang bulat (kelipatan ${rupiah(o.kelipatan)})${o.umroh ? `; di bawah ${rupiah(o.kecil)} hanya bila keterangan umroh` : ''}`)
  L.push('Tidak dimasukkan: setoran tunai, refund/pengembalian dana, pindah buku/pemindahan dana')
  const grup = [['K', 'KREDIT - PENDAPATAN PT', 'Nama Pengirim'], ['D', 'DEBIT - HPP PT', 'Nama Penerima'], ['', 'ARAH TIDAK TERBACA (cek manual)', 'Nama']]
  for (const [k, judul, kolNama] of grup) {
    const g = rows.filter(r => (r.arah || '') === k).sort((a, b) => tglKunci(a.tgl).localeCompare(tglKunci(b.tgl)))
    if (!g.length && k === '') continue
    L.push('')
    L.push(`=== ${judul}: ${g.length} transaksi, total ${rupiah(g.reduce((s, r) => s + r.nominal, 0))} ===`)
    if (!g.length) { L.push('(tidak ada)'); continue }
    const lb = Math.max(4, ...g.map(r => (r.bank || '').length))
    const ln = Math.min(36, Math.max(kolNama.length, ...g.map(r => r.nama.length)))
    const lr = Math.max(7, ...g.map(r => rupiah(r.nominal).length))
    const kepala = ['No ', 'Bank'.padEnd(lb), 'Tanggal   ', kolNama.padEnd(ln), 'Nominal'.padStart(lr), 'Remark'].join(' | ')
    L.push(kepala)
    L.push('-'.repeat(kepala.length + 30))
    g.forEach((r, i) => {
      const nama = r.nama.length > ln ? r.nama.slice(0, ln - 1) + '~' : r.nama.padEnd(ln)
      const remark = [r.ket, r.alasan === 'umroh' ? '[umroh]' : '', r.bankLawan ? `[bank lawan ${r.bankLawan}]` : ''].filter(Boolean).join(' ')
      L.push([String(i + 1).padEnd(3), (r.bank || '').padEnd(lb), r.tgl.padEnd(10), nama, rupiah(r.nominal).padStart(lr), remark].join(' | '))
    })
  }
  return L.join('\r\n') + '\r\n'
}
