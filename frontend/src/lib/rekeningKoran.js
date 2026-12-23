// Sampling rekening koran: baca mutasi dari teks PDF atau tabel (CSV/Excel), lalu saring transaksi yang perlu dicek.
// Semua berjalan di browser; berkas tidak dikirim ke server. Kriteria (permintaan tim, 8 Des 2026):
// - pendapatan = transaksi credit, HPP = transaksi debit; format: tanggal | remark | credit/debit, urut tanggal;
// - periode 1 Jan–31 Des 2025 (bisa diubah);
// - nominal ≥ Rp5.000.000; pendapatan harus bulat ribuan: tiga angka terakhir 000 (pola 000.000 dan 000.000.000 ikut
//   masuk; 10.000.800 tidak), HPP tidak harus bulat (permintaan tim, 8 Des 2026). Kelipatan per arah bisa diubah:
//   opsi.bulatK / opsi.bulatD (1e9 miliaran, 1e6 jutaan, 1e3 ribuan, 0 tidak harus); opsi.kelipatan menimpa keduanya;
// - setoran tunai, refund/pengembalian dana, dan pindah buku/pemindahan dana tidak dimasukkan;
// - HPP: transaksi tiket/PNR, hotel, visa, LA, manasik, handling, asuransi, perlengkapan, dan vendor diberi kategori
//   dan didahulukan (opsi.hanyaKategori: hanya yang berkategori);
// - jumlah sampel diarahkan ke persentase masing-masing (bawaan 50%) dari total pendapatan dan total HPP yang
//   diinput, dihitung terpisah (pilihTarget).
// Opsi lama: transaksi di bawah batas yang menyebut umroh (opsi.umroh, bawaan mati).

import { zipSync, strToU8 } from 'fflate'

// Periode bawaan: Desember hanya sampai pertengahan bulan (15 Des), sesuai ketentuan sampling tim.
export const SAMPLING = { besar: 5_000_000, kelipatan: null, bulatK: 1_000, bulatD: 0, bulatB: 0, kecil: 5_000_000, umroh: false, dari: '2025-01-01', sampai: '2025-11-30', akhirDesember: 15, persen: 50 }

// Kategori HPP dari remark (urutan = prioritas tampil). Mengacu pos beban pokok pendapatan di laporan tim; kata kunci
// cukup mendekati karena keterangan mutasi beda tiap bank/penerima.
export const KATEGORI_HPP = [
  ['tiket', /TIKET|TICKET|\bPNR\b|AIRLINE|MASKAPAI|PESAWAT|FLIGHT|GARUDA|SAUDIA|LION\s*AIR|AIR\s*ASIA|BATIK\s*AIR|EMIRATES|QATAR|ETIHAD|OMAN\s*AIR|AVIASI|AVIATION|\bAERO\b/i],
  ['hotel', /HOTEL|\bHTL\b|PENGINAPAN|AKOMODASI|ACCOMMODATION/i],
  ['visa', /\bVISA\b|E-?VISA|MOFA|MUASSASAH/i],
  ['LA', /LAND\s*ARR|\bL\.?\s?A\b/i],
  ['manasik', /MANASIK/i],
  ['handling', /HANDLING/i],
  ['asuransi', /ASURANSI|INSURANCE/i],
  ['perlengkapan', /PERLENGKAPAN|PERLENG|KOPER|SERAGAM|IHRAM|MUKENA|ATRIBUT|SOUVENIR|\bTAS\b|BUKU\s*DOA|STIKER|STICKER|\bBATIK\b/i],
  ['vendor', /VENDOR|SUPPLIER|SUPLIER|PEMASOK|PROVIDER|\bTOUR\b|TRAVEL|WISATA/i],
]
// Kategori Beban Usaha (pos beban administrasi dan umum di laporan keuangan tim, 8 Des 2026) dari remark. Debit yang
// cocok salah satu ini masuk bagian BEBAN USAHA (kecuali remark-nya kategori HPP dan tidak menyebut kantor/dinas);
// debit lain masuk HPP. Beban penyusutan tidak ada di rekening koran (bukan uang keluar).
export const KATEGORI_BEBAN = [
  ['Beban Iklan', /IKLAN|ADVERTIS|PROMOSI|PROMO\b|MARKETING|\bADS\b|ADWORDS|FACEBK|FACEBOOK|\bMETA\s*(?:ADS|PLATFORMS)|GOOGLE\s*(?:ADS|ASIA)|TIKTOK|INSTAGRAM|ENDORSE|BROSUR|SPANDUK|BANNER|BALIHO|FLYER|PAMFLET/i],
  ['Beban Gaji, Upah & Honorer', /GAJI|GJI\b|PAYROLL|SALARY|\bUPAH\b|\bTHR\b|HONOR|INSENTIF|\bBONUS\b|LEMBUR|BPJS|TUNJANGAN|UANG\s*MAKAN|KOMISI\s*(?:KARYAWAN|STAF|STAFF)|FEE\s*(?:KARYAWAN|STAF|STAFF)/i],
  ['Beban Listrik dan Telekomunikasi', /LISTRIK|\bPLN\b|TOKEN\s*(?:PLN|LISTRIK)|\bPDAM\b|\bAIR\s*BERSIH|TELKOM|TELKOMSEL|INDIHOME|TELEPON|TELP\b|INTERNET|WIFI|\bPULSA\b|PAKET\s*DATA|INDOSAT|\bXL\b|SMARTFREN|BIZNET|FIRST\s*MEDIA|MYREPUBLIC|ICONNET|\bHALO\b/i],
  ['Beban Ekspedisi, Pos & Materai', /EKSPEDISI|\bPOS\s*INDONESIA\b|\bJNE\b|J\s*&\s*T\b|\bTIKI\b|SICEPAT|ANTERAJA|NINJA\s*X|LALAMOVE|PENGIRIMAN\s*(?:DOKUMEN|BARANG|PAKET)|ONGKIR|ONGKOS\s*KIRIM|KURIR|MATERAI|METERAI|PERANGKO/i],
  ['Beban Perjalanan Dinas', /PERJALANAN\s*DINAS|\bSPPD\b|UANG\s*JALAN|\bDINAS\b|\bTRANSPORT(?:ASI)?\s*(?:STAF|STAFF|KARYAWAN)/i],
  // Belanja toko elektronik, ponsel, dan perabot (PT Adam: BEST ELECTRIC, HCIR/INFORMA, CELLINI, SAMSUNG STORE, VIVI
  // CELLULAR, GS SHOP, INTIME, MEBEL) bukan HPP umroh (permintaan tim 17 Des 2026).
  ['Beban Perlengkapan Kantor', /ELECTRI[CK]|ELEKTRONI[CK]|\bINFORMA\b|\bHCIR\b|ACE\s*HARDWARE|CELLINI|CELLULAR|CELULER|\bPONSEL\b|SAMSUNG\s*STORE|ERAFONE|\bIBOX\b|\bGS\s*SHOP\b|\bINTIME\b|\bMEBEL\b|FURNITUR|\bIKEA\b|MILLENNIUM\b|\bCOACH\b|PERLENGKAPAN\s*KANTOR|\bATK\b|ALAT\s*TULIS|KERTAS|\bTINTA\b|PRINTER|FOTO\s*COPY|FOTOKOPI|FOTOCOPY|PERCETAKAN|\bTONER\b|KEPERLUAN\s*KANTOR|KEBUTUHAN\s*KANTOR/i],
  ['Beban Pajak Penghasilan', /PAJAK|\bPPH\b|\bPPN\b|\bDJP\b|\bMPN\b|E-?BILLING|KODE\s*BILLING|\bPBB\b|\bSPT\b/i],
  ['Beban Retribusi & Sumbangan', /RETRIBUSI|SUMBANGAN|DONASI|INFAQ|INFAK|SEDEKAH|SHODAQOH|ZAKAT|WAKAF|SANTUNAN|\bIURAN\b|\bKAS\s*RT\b|\bRT\s*\/?\s*RW\b/i],
  ['Beban Sewa Kantor', /\bSEWA\b|\bRENT\b|KONTRAKAN|SERVICE\s*CHARGE/i],
  ['Beban Operasional Lainnya', /OPERASIONAL|OPRASIONAL|OPS\s*KANTOR|BENSIN|\bBBM\b|PERTAMINA|PARKIR|\bTOL\b|E-?TOLL|GOJEK|GO-?JEK|\bGRAB\b|KONSUMSI|MAKAN\s*(?:SIANG|RAPAT|KARYAWAN)|SNACK|ENTERTAIN|JAMUAN|KEBERSIHAN|CLEANING|KEAMANAN|SECURITY|SERVIS|SERVICE\s*(?:MOBIL|MOTOR|AC|KENDARAAN)|MAINTENANCE|PERBAIKAN|RENOVASI|BIAYA\s*ADM|ADM\s*FEE|BI?AYA\s*ADMIN|ADMINISTRASI\s*BANK|BIAYA\s*TRANSFER|BIAYA\s*TRX|BIAYA\s*TRANSAKSI|BIAYA\s*BANK|PROVISI|NOTARIS|LEGALITAS|PERIZINAN|LANGGANAN|SOFTWARE|DOMAIN|HOSTING/i],
]
export function kategoriBeban(ket) {
  for (const [k, rx] of KATEGORI_BEBAN) if (rx.test(ket || '')) return k
  return ''
}
// Bagian laporan untuk satu transaksi: credit = pendapatan; debit = beban bila berkategori beban (dan bukan HPP),
// selain itu HPP.
export const bagianTrx = t => t.arah === 'K' ? 'pendapatan'
  : kategoriBeban(t.ket) && (!kategoriHpp(t.ket) || /KANTOR|DINAS/i.test(t.ket || '')) ? 'beban' : 'hpp'
const BADAN_USAHA_RX = /\b(PT|CV|TBK|PERSERO|YAYASAN|KOPERASI|KOPKAR|UD|FIRMA|BANK|TRAVEL|WISATA|TOUR)\b/i
// Nama rekening PT yang dipotong bank tanpa spasi ("PTKRISMAMAKK") juga badan usaha, bukan jamaah perorangan.
export const badanUsaha = n => BADAN_USAHA_RX.test(n || '') || /^PT[A-Z]{4}/i.test(String(n || '').trim())
// Transfer masuk "NBMB KIFAYATUL AZKI TO KRISMA MAKKAH WIS" / "ATM SUMIYATI TO KRISMA MAKKAH WII": pengirimnya nama
// sebelum TO (penerimanya rekening PT sendiri). Mutasi keluar tidak diubah.
// Nama pihak satu transaksi: pengirim untuk "NBMB X TO Y" masuk, selain itu namaPihak.
export const namaTrx = t => pengirimMasuk(t) || namaPihak(t.ket)
export function pengirimMasuk(t) {
  if (t?.arah !== 'K') return ''
  // Remark PDF bisa diawali jam atau koma ("10:47:39 NBMB ...", ", NBMB ..."): dibersihkan dulu seperti di Excel.
  const m = /(?:^|\s)(?:NBMB|MBMB|ATM|IBIZ|IBNK|MB)\s+(.+?)\s+TO\s+\S/i.exec(remarkSingkat(t.ket))
  const n = m ? m[1].replace(/\s+\d{4,}.*$/, '').trim() : ''
  return /[A-Za-z]{3,}/.test(n) ? n : ''
}
export function kategoriHpp(ket) {
  for (const [k, rx] of KATEGORI_HPP) if (rx.test(ket || '')) return k
  return ''
}

// Kata umroh bisa terpotong pindah baris di keterangan BCA ("umr oh haji AL FAHRI": Haji di sini gelar nama).
export const UMROH_RX = /\bUMR(?:OH?|AH)\b|UMROH|UMRAH|\bUMR\s+OH\b|\bUM\s+ROH\b/i
// Setoran tunai di teller/CDM/mesin (termasuk singkatan "Cash Dep" di Mandiri, salah baca OCR seperti
// "SETCRANTUNAI" / "SETORAN TUNA]", dan kode teller BRI "; ESB:" / "ESB:INDS:").
const SETOR_TUNAI_RX = /SET[O0C]R(?:AN)?\s*TUN(?:A[I1L\]!])?|STR\s*TUNAI|\bCASH\s*DEP(?:OSIT)?\b|SETORAN\s+VIA\s+CDM|\bCDM\b|^\s*TUNAI\b|(?:;|\s)ESB:/i
// Pembelian/pelunasan yang memakai kata OVERBOOK di keterangan bank (mis. "SA Overbooking CA PEMBELIAN DOLAR",
// "Overbooking PELUNASAN", "PLNSN") jangan dibuang sebagai pindah buku; tetap masuk saringan dan ditandai untuk dicek.
const OVERBOOK_RX = /OVERBOOK/i
const OVERBOOK_CEK_RX = /\b(?:PEMBELIAN|BELI|PELUNASAN|PLNSN)\b/i
const PINDAH_BUKU_LAIN_RX = /PINDAH\s*BUK(?:U|(?![A-Z]))|PEMINDAHBUKUAN|PEMINDAHAN\s+(?:BUKU|DANA)|SETORAN\s+TRSF/i
export const overbookPerluCek = ket => OVERBOOK_RX.test(ket || '') && OVERBOOK_CEK_RX.test(ket || '') && !PINDAH_BUKU_LAIN_RX.test(ket || '') && !SETOR_TUNAI_RX.test(ket || '')
export const KECUALI_RX = /PINDAH\s*BUK(?:U|(?![A-Z]))|PEMINDAHBUKUAN|PEMINDAHAN\s+(?:BUKU|DANA)|OVERBOOK|SETOR(?:AN)?\s*TUNAI|STR\s*TUNAI|\bCASH\s*DEP(?:OSIT)?\b|SETOR\s*TUN|SETORAN\s+VIA\s+CDM|\bCDM\b|SETORAN\s+TRSF|^\s*TUNAI\b/i
// Setoran BCA: "SETORAN VIA CDM" (mesin setor tunai) dihitung setoran tunai; "SETORAN TRSF DR <rekening>" (setoran
// dari rekening lain, mis. rekening sendiri) dihitung pindah buku.
// Transaksi haji (paket haji, haji plus/furoda, pelunasan haji) tidak dimasukkan: sampling hanya untuk umroh.
export const HAJI_RX = /\bHAJ(?:I|J)\b|\bHAJIPLUS\b|FURODA|FURADA|\bB(?:I)?PIH\b/i
// "HAJI ROHLY" di keterangan transfer adalah gelar pengirim, bukan pembayaran haji. Dianggap haji bila ada kata
// pembayaran/paket di depannya, jenis haji di belakangnya, atau "haji" berdiri di akhir keterangan.
const HAJI_BAYAR_RX = /\b(?:PAKET|PELUNASAN|LUNAS|DP|UANG\s*MUKA|BIAYA|SETORAN|SETOR|TABUNGAN|PENDAFTARAN|DAFTAR|PORSI|ONH|CICILAN|ANGSURAN|PEMBAYARAN|BAYAR|TALANGAN)\s+(?:\S+\s+)?HAJ(?:I|J)\b|\bHAJ(?:I|J)\s+(?:PLUS|KHUSUS|REGULER|REGULAR|FURODA|MUJAMALAH|\d{4})\b|\bHAJ(?:I|J)\s*$|\bHAJIPLUS\b|FURODA|FURADA|\bB(?:I)?PIH\b/i
export const transaksiHaji = ket => HAJI_RX.test(ket) && HAJI_BAYAR_RX.test(String(ket).trim())
// Pihak yang transaksinya haji walau keterangannya tidak menyebut haji (keputusan tim 17 Des 2026, PT Adam:
// KOPERASI JASA AMPHURI BANGKIT MELAYANI, Rp3,36 M, ternyata haji).
export const PIHAK_HAJI_RX = /KOPERASI\s+JASA\s+AMPHURI/i
// Pinjaman bank (angsuran, pencairan, perpanjangan akad, bunga) bukan pendapatan atau HPP umroh.
// ANGSURAN dan potongan rekening pinjaman (FROM:… TO:… LN0063) juga pinjaman (PT Krisma, 15 Des 2026).
export const PINJAMAN_RX = /\bPINJ(?:AMAN|MN|M)?\b|\bANGSURAN\b|\bPEMBY\.?\s+ANGS\b|\bLN(?:\d{3,}|R[Pp])\b|\bANGS(?:URAN)?\s+(?:PINJ|KREDIT|KPR|KUR)|\bAKAD\s+(?:PRPJGN|PERPANJANGAN|PINJ|KREDIT)|\bKREDIT\s+(?:MODAL|INVESTASI|USAHA)|\b(?:KUR|KPR|KMK)\b|PENCAIRAN\s+(?:KREDIT|PINJ)|\bBUNGA\s+(?:PINJ|KREDIT)/i
export const REFUND_RX = /REFUND|PENGEMBALIAN|RETUR\b|REVERSAL|\bREVERSE\b/i
const BUKAN_TRX_RX = /SALD[O0G][C0O]?\s*(?:RI+L+\s*)?AWAL|SALDO\s*PEMBUKAAN|SALD[O0G][C0O]?\s*(?:RI+L+\s*)?AKHIR|SALDO\s*PENUTUP|OPENING\s*BALANCE|CLOSING\s*BALANCE|BEGINN?ING\s*BALANCE|ENDING\s*BALANCE/i
const KEPALA_RX = /^(TANGGAL|TGL|DATE|KETERANGAN|URAIAN|DESCRIPTION|HALAMAN|PAGE|BERSAMBUNG|NO\.?\s*REKENING|NOMOR\s*REKENING|PERIODE|MATA\s*UANG|CATATAN|MUTASI|SALDO\b|TOTAL|JUMLAH)/i

const BANK = [
  ['BCA', /BANK CENTRAL ASIA|KLIKBCA|\bBCA\b|REKENING TAHAPAN/],
  ['MANDIRI', /BANK MANDIRI|\bMANDIRI\b|LIVIN/],
  // BRI internet banking bisnis: berkas "IBIZ_<rekening>_<tanggal>.pdf" dan laporan Qlola.
  ['BRI', /BANK RAKYAT INDONESIA|\bBRI\b|BRIMO|(?:^|[^A-Z])IBIZ(?:[^A-Z]|$)|\bQLOLA\b/],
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
  ['BJB', /\bBJB\b|IB\s+MASLAHAH/],
  ['SEABANK', /SEABANK/],
  ['JAGO', /BANK JAGO/],
  ['MUAMALAT', /MUAMALAT/],
]
const BANK_RX = new RegExp('\\b(?:BANK\\s+)?(?:' + ['BCA', 'MANDIRI', 'BRI', 'BNI', 'BSI', 'CIMB(?:\\s+NIAGA)?', 'PERMATA', 'DANAMON',
  'BTN', 'OCBC(?:\\s+NISP)?', 'MAYBANK', 'PANIN', 'MEGA', 'BJB', 'SEABANK', 'JAGO', 'MUAMALAT', 'BPD', 'BTPN'].join('|') + ')\\b', 'gi')

// Bank pemilik rekening: nama bank yang paling awal muncul di teks (kop rekening koran).
// Nama perusahaan nasabah ("PT MARIFAT WISATA MANDIRI") bukan nama bank; "PT BANK MANDIRI" tetap dikenali.
export function deteksiBank(teks) {
  const t = String(teks || '').replace(/\s+/g, ' ').slice(0, 4000).toUpperCase()
    .replace(/\b(?:PT|CV)\.?\s+(?!BANK\b)[A-Z0-9 .&'-]{2,45}?\bMANDIRI\b/g, ' ')
  let best = null
  for (const [nama, rx] of BANK) {
    const m = rx.exec(t)
    if (m && (!best || m.index < best.i)) best = { nama, i: m.index }
  }
  return best?.nama || ''
}

// "1,000,000.00", "1.000.000,00", "1.000.000", "5.000.000,-", "500.00" → angka.
export function parseAngka(s) {
  const asli = String(s ?? '').trim()
  // Akhiran rupiah Indonesia "5.000.000,-" atau "5.000.000.-" bukan tanda minus (berbeda dengan "50,000.00-").
  let v = asli.replace(/[.,]\s*-$/, '').replace(/[^\d.,-]/g, '')
  if (!v) return null
  const neg = v.startsWith('-') || v.endsWith('-') || /^\(.*\)$/.test(asli)
  v = v.replace(/-/g, '')
  const i = Math.max(v.lastIndexOf('.'), v.lastIndexOf(','))
  if (i >= 0 && v.length - i - 1 <= 2 && v.length - i - 1 > 0) v = v.slice(0, i).replace(/[.,]/g, '') + '.' + v.slice(i + 1)
  else v = v.replace(/[.,]/g, '')
  const n = Number(v)
  return Number.isFinite(n) ? (neg ? -n : n) : null
}

const BULAN = { JAN: 1, FEB: 2, MAR: 3, APR: 4, MEI: 5, MAY: 5, JUN: 6, JUL: 7, AGU: 8, AGS: 8, AGT: 8, AUG: 8, SEP: 9, OKT: 10, OCT: 10, NOV: 11, DES: 12, DEC: 12 }
const TGL_RX = [
  /^(\d{4})-(\d{2})-(\d{2})\b/,
  /^(20\d{2})(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])(?![\d])/,
  /^(\d{1,2})\s*\/\s*(\d{1,2})\s*\/\s*(\d{2,3})\s*(\d{1,2})(?![\d/.-])/,
  /^(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{2,4}))?(?![\d/.-])/,
  /^(\d{1,2})[\s-]+(JAN|FEB|MAR|APR|MEI|MAY|JUN|JUL|AGU|AGS|AGT|AUG|SEP|OKT|OCT|NOV|DES|DEC)[A-Z]*[\s-]*(\d{2,4})?\b/i,
]
// Tanggal di awal teks → { tgl: 'dd/mm/yyyy', panjang } atau null.
export function bacaTanggal(teks, tahun) {
  const s = String(teks || '').trim()
  for (let k = 0; k < TGL_RX.length; k++) {
    const m = TGL_RX[k].exec(s)
    if (!m) continue
    let d, mo, y
    if (k === 0 || k === 1) [y, mo, d] = [+m[1], +m[2], +m[3]]
    else if (k === 2) [d, mo, y] = [+m[1], +m[2], +(m[3] + m[4])]
    else if (k === 3) [d, mo, y] = [+m[1], +m[2], m[3] ? +m[3] : tahun]
    else [d, mo, y] = [+m[1], BULAN[m[2].slice(0, 3).toUpperCase()], m[3] ? +m[3] : tahun]
    if (y && y < 100) y += 2000
    if (!(d >= 1 && d <= 31 && mo >= 1 && mo <= 12)) return null
    const p = n => String(n).padStart(2, '0')
    return { tgl: `${p(d)}/${p(mo)}${y ? '/' + y : ''}`, panjang: String(teks).length - String(teks).trimStart().length + m[0].length }
  }
  return null
}

// Kop rekening koran: baris sebelum transaksi bertanggal pertama (paling banyak 25 baris). Bank dikenali dari sini saja,
// karena keterangan transaksi sering menyebut bank lain (rekening BRI bisa terbaca MANDIRI/BCA dari transfernya).
export function kopTeks(baris) {
  const out = []
  for (const b of baris || []) {
    const t = typeof b === 'string' ? b : b.text
    if (bacaTanggal(t) || out.length >= 25) break
    out.push(t)
  }
  return out.join('\n')
}

// Nomor rekening dari kop ("No. Rekening : 0123-01-000123-30-1", "Account No 1234567890") atau, bila tidak ada, deretan
// angka 8-20 digit di nama berkas. Hasil apa adanya (tanda hubung dipertahankan) atau ''.
export function nomorRekening(teks) {
  const t = String(teks || '').replace(/\s+/g, ' ')
  const m = t.match(/(?:NO(?:MOR)?\.?\s*(?:REK(?:ENING)?|ACC(?:OUNT)?|A\/C)|ACCOUNT\s*(?:NO|NUMBER)\.?|NOMOR\s*REKENING|REKENING)\s*[:.]?\s*(\d[\d .-]{6,26}\d)/i)
  if (m) {
    const n = m[1].trim().replace(/\s+/g, ' ')
    const digit = n.replace(/\D/g, '')
    if (digit.length >= 8 && digit.length <= 20) return /[ ]/.test(n) && !/-/.test(n) ? digit : n
  }
  const f = t.match(/(?:^|\D)(\d{8,20})(?!\d)/)
  return f ? f[1] : ''
}
// Label akun untuk pengelompokan hasil: bank (huruf besar) + nomor rekening hanya angkanya supaya "163-00-0107377-7"
// dan "1630001073777" selalu dianggap satu akun di buangGanda, bulan kosong, dan cek saldo lapkeu.
export const akunDari = r => {
  const bank = String(r?.bank || '').trim().toUpperCase()
  const rekMentah = String(r?.rekening || '').trim()
  const rek = rekMentah.replace(/\D/g, '') || rekMentah
  return [bank, rek].filter(Boolean).join(' ')
}
// Nama bank lengkap untuk hasil (kode yang tidak dikenal ditulis apa adanya).
const NAMA_BANK = { BCA: 'Bank Central Asia', MANDIRI: 'Bank Mandiri', BRI: 'Bank Rakyat Indonesia', BNI: 'Bank Negara Indonesia',
  BSI: 'Bank Syariah Indonesia', 'CIMB NIAGA': 'Bank CIMB Niaga', PERMATA: 'Bank Permata', DANAMON: 'Bank Danamon',
  BTN: 'Bank Tabungan Negara', OCBC: 'Bank OCBC NISP', MAYBANK: 'Maybank Indonesia', PANIN: 'Bank Panin', MEGA: 'Bank Mega',
  BJB: 'Bank BJB', SEABANK: 'SeaBank', JAGO: 'Bank Jago', MUAMALAT: 'Bank Muamalat' }
export const namaBankLengkap = kode => {
  const k = String(kode || '').trim(), n = NAMA_BANK[k.toUpperCase()]
  return n ? (n.toUpperCase().includes(k.toUpperCase()) ? n : `${n} (${k.toUpperCase()})`) : k
}
// "Bank Syariah Indonesia (BSI), rekening 7009998887".
export const labelAkun = r => `${namaBankLengkap(r?.bank) || '(bank belum diisi)'}${r?.rekening ? `, rekening ${r.rekening}` : ''}`

export function tebakTahun(teks) {
  const t = String(teks || ''), maks = new Date().getFullYear()
  const pilih = rx => {
    const hit = new Map()
    for (const m of t.matchAll(rx)) {
      const y = +m[1]
      if (y >= 2000 && y <= maks) hit.set(y, (hit.get(y) || 0) + 1)
    }
    if (!hit.size) return null
    return [...hit.entries()].sort((a, b) => b[1] - a[1])[0][0]
  }
  return pilih(/PERIODE[^\n]{0,60}?\b(20\d{2})\b/gi) ?? pilih(/\b(20\d{2})\b/g)
}

// Nominal berformat (pemisah ribuan, atau ratusan dengan 2 desimal) plus penanda DB/CR di belakangnya.
// Angka mentah tanpa pemisah ("5000000.00", sering diulang di keterangan BCA) sengaja tidak dihitung.
const NOMINAL_RX = /(?<![\d.,])([+-]?|\()(\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{1,2})?|\d{1,3}[.,]\d{2})(?![\d])(\)|-(?![\d]))?(?:\s*(DB|CR|DR|KR|D|K)(?![A-Z]))?/gi
function nominalDi(teks) {
  const out = []
  for (const m of String(teks).matchAll(NOMINAL_RX)) {
    const v = parseAngka(m[2])
    if (v == null) continue
    const tanda = (m[4] || '').toUpperCase()
    // Debet juga ditulis dalam kurung "(200.000,00)" atau dengan minus di belakang "100.000,00-".
    const arah = /^(DB|DR|D)$/.test(tanda) || m[1] === '-' || (m[1] === '(' && m[3] === ')') || m[3] === '-' ? 'D' : /^(CR|KR|K)$/.test(tanda) || m[1] === '+' ? 'K' : ''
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
export const trxDariBaris = (baris, opsi) => bacaRekening(baris, opsi).trx

// Total mutasi yang tercetak di rekening koran (mis. "MUTASI CR : 1,000.00", "Total Transaksi Kredit 1.000,00").
const TOTAL_RX = /(?:TOTAL\s+(?:TRANSAKSI\s+|MUTASI\s+)?|MUTASI\s+|JUMLAH\s+)(KREDIT|CREDIT|CR|DEBET|DEBIT|DB)\b\s*(?:\([^)]*\)\s*)?:?\s*(?:RP\.?\s*)?([\d.,]{4,})/gi
function catatSaldo(text, info, adaTrx = false) {
  const a = nominalDi(text)
  if (!a.length) return null
  const awal = /AWAL|PEMBUKAAN|OPENING|BEGINN?ING/i.test(text), akhir = /AKHIR|PENUTUP|CLOSING|ENDING/i.test(text)
  // Kop tiap halaman yang mengulang saldo awal (Muamalat: "Saldo Awal : 0.00" di setiap halaman) sesudah transaksi
  // terbaca: bukan saldo akhir, dan saldo berjalan tidak diulang.
  if (awal && !akhir && adaTrx && info.saldoAwal != null && Math.abs(a[0].v - info.saldoAwal) < 0.005) return null
  // Kop yang salah tulis dua kali "saldo awal" (per tanggal awal dan per tanggal akhir periode): yang kedua saldo akhir,
  // tetapi label "SALDO AKHIR" eksplisit sesudahnya selalu menggantikan tebakan ini.
  if (awal && info.saldoAwal != null && !akhir && info.saldoAkhir == null) { info.saldoAkhir = a.at(-1).v; info._akhirTebak = true; return null }
  if (awal && info.saldoAwal == null) info.saldoAwal = a[0].v
  // Saldo akhir pertama (kop) dipakai: total di kop dihitung sampai tanggal saldo itu, padahal isi rekening bisa lebih
  // panjang (saldo akhir di kaki halaman terakhir).
  // Ringkasan sebaris ("Saldo Akhir : 1,464,070.46  Saldo Float : 0.00  Saldo Rata-rata : 1,479,069.83"): angka
  // sesudah label saldo akhir, bukan angka terakhir.
  const label = /AKHIR|PENUTUP|CLOSING|ENDING/i.exec(text)
  const sebaris = label && /SALDO\s*\S*\s*:?\s*[\d.,]+\s+SALDO/i.test(text) && a.find(x => x.i > label.index)
  if (akhir && (info.saldoAkhir == null || info._akhirTebak)) { info.saldoAkhir = (sebaris || a.at(-1)).v; delete info._akhirTebak }
  return awal ? a[0].v : null
}

// Baris teks → { trx, info: { saldoAwal, saldoAkhir, totalK, totalD } } (info null bila tidak tercetak).
export function bacaRekening(baris, { tahun = null } = {}) {
  const out = []
  const info = { saldoAwal: null, saldoAkhir: null, totalK: null, totalD: null }
  let saldo = null, cur = null, lanjut = 0, labelKop = null
  // Satu PDF berisi beberapa periode (mis. BCA Januari-Desember digabung): ringkasan tiap bulan dijumlah, saldo akhir
  // dari ringkasan bulan terakhir. Transaksi ganda antar periode kop yang tumpang tindih (tanggal, nominal, saldo sama)
  // dibuang; kembar di dalam periode yang sama tetap dihitung.
  const periode = new Set(), jumlah = { K: 0, D: 0 }
  let akhirTerakhir = null, periodeAktif = ''
  const catatPeriode = k => { if (!k) return; periodeAktif = k; periode.add(k) }
  const tutup = () => { if (cur) { selesaikan(cur); out.push(cur) } cur = null }
  const selesaikan = t => {
    t.ket = t.ket.replace(/\s+/g, ' ').trim()
    if (!t.arah) t.arah = arahDariKet(t.ket)
  }
  for (const b of baris || []) {
    // OCR membaca 0 sebagai kurung di tengah angka ("1,5(0,000.00"); kurung di tepi (angka negatif) dibiarkan.
    // Sampah OCR: titik/tanda di awal baris (". 31/12/2024 …", "8  2024-01-31 …"), spasi sebelum kelompok ribuan ("381 ,121,206.30"),
    // titik dua/tanda seru/kutip di tengah angka ("9,679,16:1.50").
    const text = String(typeof b === 'string' ? b : b.text).replace(/(\d[\d,.]*)[()](?=\d)/g, '$10')
      .replace(/^[\s.,'"`|:;_~]+(?=\d)/, '').replace(/^\S{1,2}\s+(?=\d{4}-\d{2}-\d{2}\s)/, '').replace(/(\d) +,(?=\d{3}\b)/g, '$1,').replace(/(,\d{1,3}|\d)[:!"'](?=,\d{3}|(?<=,\d{1,3}[:!"'])[\d.])/g, '$1')
      // OCR BCA sering membaca kelompok ribuan ",000," sebagai ",0006," (mis. "150,0006,000.00" atau "20,0006,000.00").
      .replace(/,000[68](?=,\d{3}[.,]\d{2}\b)/g, ',000')
    const page = typeof b === 'string' ? 0 : b.page
    // Kop berkolom (Kopra Mandiri): label "Opening Balance  No. of Debit  Total Amount Debited" di satu baris, angkanya
    // di baris bawahnya. Angka pertama saldo, angka terakhir total.
    if (/(OPENING|CLOSING)\s+BALANCE/i.test(text) && !nominalDi(text).length) { labelKop = text; continue }
    if (labelKop) {
      const label = labelKop, a = nominalDi(text)
      labelKop = null
      if (a.length && !bacaTanggal(text, tahun)) {
        if (/OPENING/i.test(label)) { info.saldoAwal ??= a[0].v; saldo = info.saldoAwal }
        else info.saldoAkhir ??= a[0].v
        if (a.length > 1 && /DEBIT/i.test(label)) info.totalD ??= a.at(-1).v
        if (a.length > 1 && /CREDIT/i.test(label)) info.totalK ??= a.at(-1).v
        continue
      }
    }
    // Baris ekspor tabel Mandiri (tanpa koma ribuan, tanggal ISO di kolom ke-3; remark boleh kosong; toleran terhadap
    // artefak OCR di ujung kanan seperti watermark CamScanner atau huruf C/D yang terbaca Cc/CC/DD/0D).
    const mIso = /^.{5,90}?\b(\d{4}-\d{2}-\d{2})\s+(.+?)\s+([Cc€][cC]?|[Dd][dD0]?|0[Dd]|\[[^\s]{0,3}|of|[04])\s+(?:(.*?)\s+)?([\$S]?\d[\dS.,]{2,}[.,]\d{2})\s+(\d[\d.,]{2,}(?:[.,]\d{2})?)(?:\s+\S{1,6})?\s*$/.exec(text)
    if (mIso) {
      const tgIso = bacaTanggal(mIso[1], tahun)
      if (tgIso) {
        tutup()
        const tanda = String(mIso[3] || '')
        let arah = /^[Cc€]|^of$/i.test(tanda) ? 'K' : /^[Dd]|^0[Dd]$/i.test(tanda) ? 'D' : ''
        const nom = parseAngka(mIso[5].replace(/^[\$S]/, '5').replace(/^5S(?=\d)/, '5').replace(/(?<=\d)S(?=\d)/g, '5'))
        let sal = parseAngka(mIso[6])
        if (sal != null && !/[.,]\d{2}$/.test(mIso[6]) && mIso[6].length >= 7) sal = sal / 100
        if (!arah && sal != null && saldo != null && nom > 0) {
          const d = Math.abs(saldo - nom - sal), k = Math.abs(saldo + nom - sal)
          if (Math.min(d, k) < 1) arah = d <= k ? 'D' : 'K'
        }
        if (nom > 0) {
          cur = { tgl: tgIso.tgl, ket: `${mIso[2]} ${mIso[4] || ''}`.replace(/\s+/g, ' ').trim(), nominal: nom, arah, saldo: sal, page, _periode: periodeAktif }
          if (sal != null) saldo = sal
          lanjut = 0
          continue
        }
      }
    }
    const tg = bacaTanggal(text, tahun)
    if (!tg) {
      // Periode kop ("Periode : 01/01/2024 s/d 30/01/2024"): total dan saldo akhir kop hanya berlaku sampai tanggal itu.
      const per = /PERIODE[^\d]{0,20}(\d{1,2}[/-]\d{1,2}[/-]\d{4})\s*(?:S\s*\/?\s*D|SD|SAMPAI|HINGGA|-|TO)\s*(\d{1,2}[/-]\d{1,2}[/-]\d{4})/i.exec(text)
      if (per) {
        const d1 = bacaTanggal(per[1])?.tgl || null, d2 = bacaTanggal(per[2])?.tgl || null
        if (!info.sampai) { info.sampai = d2; info.dari = d1 }
        if (d1 && d2) catatPeriode(`${d1}|${d2}`)
      }
      const bln = /PERIOD(?:E)?\s*:?\s*([A-Z]{3,9}\s+\d{4}|\d{8}\s*(?:S\s*\/?\s*D|SD|-|TO)\s*\d{8})\b/i.exec(text)
      if (bln) catatPeriode(bln[1].toUpperCase().replace(/\s+/g, ' '))
      if (/(?:SALDO\s*AKHIR|ENDING\s*BALANCE|CLOSING\s*BALANCE)/i.test(text) && nominalDi(text).length) akhirTerakhir = nominalDi(text).at(-1).v
      for (const m of text.matchAll(TOTAL_RX)) {
        const v = parseAngka(m[2])
        if (v == null) continue
        if (/^(KREDIT|CREDIT|CR)$/i.test(m[1])) { info.totalK = v; jumlah.K += v }
        else { info.totalD = v; jumlah.D += v }
      }
      if (BUKAN_TRX_RX.test(text)) {
        const v = catatSaldo(text, info, out.length > 0 || !!cur)
        if (v != null) saldo = v
        continue
      }
      if (cur && cur.page === page && lanjut < 4 && !KEPALA_RX.test(text.trim())) {
        if (cur.nominal == null) isiNominal(cur, text)
        cur.ket += ' ' + hapusNominal(text)
        lanjut++
      }
      continue
    }
    // Periode kop tanpa kata "Periode" ("01 Jan 2025 - 28 Feb 2025  IDR"): bukan transaksi.
    const sampaiTg = /^\s*(?:-|S\s*\/\s*D|SD|SAMPAI|HINGGA|TO)\s+/i.exec(text.slice(tg.panjang))
    const tgSampai = sampaiTg && bacaTanggal(text.slice(tg.panjang + sampaiTg[0].length), tahun)
    if (tgSampai) {
      if (!info.sampai) { info.dari = tg.tgl; info.sampai = tgSampai.tgl }
      catatPeriode(`${tg.tgl}|${tgSampai.tgl}`)
      continue
    }
    tutup()
    const sisa = text.slice(tg.panjang).replace(/^\s*\d{1,2}[/.-]\d{1,2}(?:[/.-]\d{2,4})?\s/, ' ')   // tanggal valuta
    if (BUKAN_TRX_RX.test(sisa)) {
      const v = catatSaldo(sisa, info, out.length > 0)
      if (v != null) saldo = v
      continue
    }
    cur = { tgl: tg.tgl, ket: '', nominal: null, arah: '', saldo: null, page, _periode: periodeAktif }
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
      t.nominal = bertanda.v; t.arah = bertanda.arah; t.tanda = bertanda.arah
      const s = a.filter(x => x !== bertanda && x.i > bertanda.i).at(-1)
      if (s) t.saldo = s.v
    } else if (a.length >= 3) {
      const [db, cr, s] = a.slice(-3)
      t.saldo = s.v
      if (db.v > 0 && !(cr.v > 0)) { t.nominal = db.v; t.arah = 'D' }
      else if (cr.v > 0 && !(db.v > 0)) { t.nominal = cr.v; t.arah = 'K' }
      else t.nominal = Math.max(db.v, cr.v)
    } else if (a.length === 2 && (a[0].v === 0 || a[1].v === 0) && a[0].v !== a[1].v &&
      /\d[\d,.]*\d/.test(String(teks).slice(a[1].i + a[1].len))) {
      // Debit dan kredit, saldo sesudahnya rusak OCR ("61,525518.49"): 0.00 menandai kolom yang kosong.
      if (a[0].v === 0) { t.nominal = a[1].v; t.arah = 'K' } else { t.nominal = a[0].v; t.arah = 'D' }
    } else if (a.length === 2 && a[0].v === 0 && /(?:^|\s)(\d{1,3}(?:,?\d{3})*\.\d{2})\s*$/.test(String(teks).slice(0, a[0].i))) {
      // Debit tanpa koma ribuan ("4142.97 0.00 4,486,690.35"): angka sebelum 0.00 debit, angka terakhir saldo.
      t.nominal = parseAngka(/(\d{1,3}(?:,?\d{3})*\.\d{2})\s*$/.exec(String(teks).slice(0, a[0].i))[1].replace(/,/g, ''))
      t.arah = 'D'; t.saldo = a[1].v
    } else if (a.length === 2) {
      t.nominal = a[0].v; t.saldo = a[1].v
      // Kolom berawalan Rp (BSI): "-Rp 25,000.00 Rp - Rp saldo" debit; "Rp - Rp 50,000.00 Rp saldo" kredit.
      const depan = String(teks).slice(0, a[0].i)
      if (/Rp\.?\s*-\s*Rp\.?\s*$/i.test(depan)) t.arah = 'K'
      else if (/-\s*Rp\.?\s*$/i.test(depan)) t.arah = 'D'
    } else t.nominal = a[0].v
    if (!t.arah && t.saldo != null && saldo != null && t.nominal != null) {
      // Toleransi Rp1 untuk salah baca OCR; nominal di bawah Rp1 (bagi hasil giro Rp0,31) cocok ke dua arah, jadi
      // dipilih yang selisihnya paling kecil.
      const d = Math.abs(saldo - t.nominal - t.saldo), k = Math.abs(saldo + t.nominal - t.saldo)
      if (Math.min(d, k) < 1) t.arah = d <= k ? 'D' : 'K'
    }
    if (t.saldo != null) saldo = t.saldo
    else if (saldo != null && t.arah && t.nominal != null) {
      // Saldo tak terbaca (rusak OCR): dihitung dari rantai; baris berikutnya yang bersaldo tetap menguji hasilnya.
      saldo = Math.round((saldo + (t.arah === 'K' ? t.nominal : -t.nominal)) * 100) / 100
      t.saldo = saldo; t.saldoHitung = true
    }
  }
  if (periode.size > 1) {
    info.totalK = jumlah.K || info.totalK; info.totalD = jumlah.D || info.totalD
    if (akhirTerakhir != null) info.saldoAkhir = akhirTerakhir
  }
  delete info._akhirTebak
  // Format BCA: debit diberi tanda DB, kredit tanpa tanda. Bila dokumen memakai tanda DB tetapi tidak pernah CR, baris
  // tanpa tanda adalah kredit; rantai saldo yang dihitung lalu diulang dengan arah itu.
  let trx = out.filter(t => t.nominal > 0)
  if (periode.size > 1) {
    // Buang transaksi ganda antar periode kop yang tumpang tindih (tanggal, nominal, saldo sama).
    // Transaksi kembar di periode yang sama tetap dipertahankan.
    const dilihatPer = new Map()
    trx = trx.filter(t => {
      if (t.saldo == null || !t._periode) return true
      const k = `${tglKunci(t.tgl)}|${Math.round(t.nominal * 100)}|${Math.round(t.saldo * 100)}`
      const asal = dilihatPer.get(k)
      if (asal && asal !== t._periode) return false
      if (!asal) dilihatPer.set(k, t._periode)
      return true
    })
  }
  for (const t of trx) delete t._periode
  if (trx.filter(t => t.tanda === 'D').length >= 5 && !trx.some(t => t.tanda === 'K')) {
    for (const t of trx) if (!t.tanda && !t.arah) t.arah = 'K'
    let s = info.saldoAwal
    for (const t of trx) {
      if (t.saldoHitung) delete t.saldo
      if (t.saldo != null) { s = t.saldo; continue }
      if (s != null) { s = Math.round((s + (t.arah === 'K' ? t.nominal : -t.nominal)) * 100) / 100; t.saldo = s; t.saldoHitung = true }
    }
  }
  for (const t of trx) delete t.tanda
  return { trx, info }
}
// Buang nominal berformat dan pengulangan mentah ("15000000.00") dari keterangan.
const hapusNominal = s => String(s).replace(NOMINAL_RX, ' ').replace(/(?<![\w/])\d{4,}[.,]\d{2}(?![\w/])/g, ' ')

// Tabel (CSV/Excel, baris pertama yang memuat kepala kolom) → transaksi.
const KOLOM = {
  tgl: /^(TANGGAL|TGL|DATE|WAKTU|TRANSACTION DATE|TANGGAL TRANSAKSI|POSTING DATE|TGL\.? TRANSAKSI)/i,
  ket: /(KETERANGAN|URAIAN|DESCRIPTION|DESKRIPSI|REMARK|DETAIL|TRANSAKSI$)/i,
  db: /^(DEBET|DEBIT|DB|DR|MUTASI DEBET|MUTASI DEBIT|WITHDRAWAL|PENARIKAN|KELUAR)$/i,
  cr: /^(KREDIT|CREDIT|CR|KR|MUTASI KREDIT|DEPOSIT|SETORAN|MASUK)$/i,
  mutasi: /^(MUTASI|NOMINAL|JUMLAH|AMOUNT)$/i,
  tanda: /^(DB\/CR|D\/K|CR\/DB|D\/C|C\/D|JENIS(?:\s+TRANS(?:AKSI)?)?|TYPE|TIPE)$/i,
  saldo: /^(SALDO|BALANCE)/i,
  no: /^(NO|NO\.|NOMOR|NO\.? ?URUT)$/i,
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
        arah = /^(DB|DR|D|DEBET|DEBIT)/.test(t) || v < 0 ? 'D' : /^(CR|KR|K|C|KREDIT|CREDIT)/.test(t) ? 'K' : arahDariKet(ket)
      }
    }
    if (!(nominal > 0)) continue
    const no = map.no != null && /^\d{1,5}$/.test(sel(r[map.no])) ? Number(sel(r[map.no])) : undefined
    out.push({ tgl: tg.tgl, ket, nominal, arah: arah || arahDariKet(ket), saldo: map.saldo != null ? angka(r[map.saldo]) : null, ...(no != null && { no }) })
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
// Kata satu huruf (mis. "H" untuk Haji di "ROHLY H") tetap ikut supaya nama tidak terpotong.
// Keterangan BCA: berita transfer diketik nasabah (sering huruf kecil), lalu nama pengirim/penerima dari bank dalam
// huruf besar di ujung ("biaya umroh syaich ona MAHFUDZ MB", "lunas kasab jaya H MUDAKIR"). Bila ada kata berhuruf
// kecil, rangkaian kata huruf besar di ujung dipakai utuh sebagai nama, termasuk kata satu huruf ("H") dan kata yang
// biasanya kode ("MB"), supaya nama tidak terpotong.
const BESAR = w => /[A-Z]/.test(w) && !/[a-z]/.test(w) && !/\d/.test(w) && !w.includes('/')
function namaUjungBesar(ket) {
  const w = String(ket || '').split(/\s+/).filter(Boolean)
  if (!w.some(x => /[a-z]/.test(x))) return ''
  let i = w.length
  while (i > 0 && BESAR(w[i - 1])) i--
  const run = w.slice(i)
  return i > 0 && !BESAR(w[i - 1]) && run.some(x => x.replace(/[^A-Z]/g, '').length >= 2) ? run.join(' ') : ''
}
export function namaDariKet(ket) {
  const ujung = namaUjungBesar(ket)
  if (ujung) return ujung
  const t = String(ket || '').toUpperCase().replace(BANK_RX, ' ').replace(/[|:;,()]/g, ' ')
  const kata = t.split(/\s+/).filter(w => w && !/\d/.test(w) && !w.includes('/') && !BUKAN_NAMA.has(w.replace(/[.\-]+$/, '')) && (w.length > 1 || /^[A-Z]$/.test(w)))
  return kata.join(' ').trim() || String(ket || '').trim()
}

// Remark untuk Notepad/Excel: teks asli rekening koran, tidak ada kata atau nomor yang dibuang dari tengah, dan nama
// pengirim/penerima (PT atau orang) tidak dipotong. Yang tidak ikut hanya jam di depan (milik kolom tanggal), ekor
// sistem di ujung ("IBIZ_... Created By IBBIZ <nomor> <tanggal> <jam>"), dan teks kaki halaman yang menempel pada
// transaksi terakhir di halaman ("Terbilang / In Words DUA RATUS ..."). Permintaan tim 8 Des 2026.
export function remarkSingkat(ket) {
  return String(ket || '').replace(/^[\s,]+/, '').replace(/^\s*(?:\d{1,2}[:.]\d{2}(?:[:.]\d{2})?|:\d{2}:\d{2})\s+/, '')
    // Kopra Mandiri: jam di baris kedua kolom tanggal ("- 10:47:39") dan kaki halaman yang menempel.
    .replace(/(?:\s-)?\s+\d{2}:\d{2}:\d{2}(?=\s|$)/g, '')
    .replace(/\s*For further questions, visit Kopra by Mandiri.*?Page \d+ of \d+/gi, '')
    .replace(/\s*\b(?:Terbilang|In\s+Words)\b.*$/i, '')
    .replace(/\s+IBIZ_\S*.*$/i, '')
    .replace(/\s*\bCreated\s+By\b.*$/i, '')
    .replace(/\s+/g, ' ').trim()
}

// Nama pengirim/penerima dari remark, untuk pengelompokan: nama setelah tanda hubung terakhir ("... - 8890402
// 1550020152016 - Garuda Indonesia"), setelah "dari/ke/to" ("Transfer Dari Budi Santoso via BRImo 8888301"), atau
// bagian setelah "#" ("RTGS#PT ALFA JAYA#BSMDIDJA"). Selain itu kata tanpa angka (namaDariKet). Tanpa nama: '(tanpa nama)'.
const ADA_HURUF = t => /[A-Za-z]{2}/.test(t)
const tanpaNomor = t => t.split(/\s+/).filter(w => w && !/\d{4,}/.test(w)).join(' ').replace(/[\s,:;-]+$/, '').trim()
export function namaPihak(ket) {
  // Ekor template Kopra/MCM ("SYAHRUL FAHMI Transfer Fee"), nomor referensi ("TRF/001/09-"), tanda hubung sisa.
  const n = namaPihakMentah(ket).split(/\s+/).filter(w => !(/\d/.test(w) && /[/-]/.test(w)) && w !== '-').join(' ')
    .replace(/(?:\s+Transfer)?(?:\s+Fee)?(?:\s+\d{1,3})?$/i, '').trim()
  // Tanpa satu kata huruf utuh (mis. "BMRIIDJA010O9 930792938 99102"): kode sistem, bukan nama.
  return /(?:^|\s)[A-Za-z.&'()]{3,}(?=\s|$)/.test(n) ? n : '(tanpa nama)'
}
function namaPihakMentah(ket) {
  const r = remarkSingkat(ket)
  // Kode BIC bank pengirim/penerima lalu nama ("CENAIDJA/ZAIN HAROMAIN UMROH SERV", "BSMDIDJA/PT ...").
  const bic = /\b[A-Z]{4}ID[A-Z0-9]{2,5}\/([^/]*[A-Za-z]{2}[^/]*)$/.exec(r)
  if (bic && ADA_HURUF(tanpaNomor(bic[1]))) return tanpaNomor(bic[1])
  const seg = r.split(/\s-\s/)
  // Transfer masuk Mandiri "HERU SISWANTO - 014 Trf Inw CN BANK CENTRAL ASIA ...": nama di depan, ekornya bank pengirim.
  const iInw = seg.findIndex(x => /^\d{3}\s+Trf\s+Inw\b/i.test(x.trim()))
  if (iInw > 0 && ADA_HURUF(tanpaNomor(seg[iInw - 1]))) return tanpaNomor(seg[iInw - 1])
  if (seg.length > 1) {
    const n = tanpaNomor(seg.at(-1))
    if (ADA_HURUF(n)) return n
  }
  const m = r.match(/\b(?:dari|ke|to)\s+(.+?)(?:\s+via\b.*|\s+Transfer\b.*|\s+\d{5,}.*|$)/i)
  if (m && ADA_HURUF(tanpaNomor(m[1])) && !/^BANK\b/i.test(m[1])) return tanpaNomor(m[1])
  if (r.includes('#')) {
    const n = r.split('#').map(tanpaNomor).find(x => ADA_HURUF(x) && !/^(RTGS|SKN|LLG|ATM|TRF\w*|IBIZ\w*)$/i.test(x) && !/^[A-Z]{4}ID[A-Z0-9]{2,5}$/.test(x))
    if (n) return n
  }
  // Kode sistem tanpa nama (mis. "ESB:INDS:0002800D:..." transfer internal).
  if (/[A-Z]+:[A-Z0-9]+:/i.test(r)) return '(tanpa nama)'
  const n = namaDariKet(r.replace(/^[A-Z]*\d{6,}/, '').split(/\s:/)[0])
  return n && n !== r && ADA_HURUF(n) ? n : ADA_HURUF(tanpaNomor(r)) && !/[:;]/.test(r) ? tanpaNomor(r) : '(tanpa nama)'
}
// Kunci pengelompokan: huruf besar tanpa tanda baca dan tanpa bentuk badan usaha/gelar (PT, CV, Tbk, Persero, SE).
const kunciNama = n => n.toUpperCase().replace(/[^A-Z0-9 ]/g, ' ').split(/\s+/)
  .filter(w => w && !['PT', 'CV', 'TBK', 'PERSERO', 'SE', 'UD'].includes(w)).join(' ')
// Kelompok per nama → [{ nama, rows, total }], urut total terbesar. Nama yang terpotong (kunci awalan dari nama lain,
// minimal 6 huruf, mis. "ELKASAAS WISATA TIMU") digabung ke nama lengkapnya; nama tampil = bentuk terpanjang.
export function kelompokNama(rows) {
  const per = new Map()
  for (const r of rows || []) {
    const nama = namaTrx(r), k = kunciNama(nama) || nama
    if (!per.has(k)) per.set(k, { nama, rows: [], total: 0 })
    const g = per.get(k)
    g.rows.push(r); g.total += r.nominal
    if (nama.length > g.nama.length) g.nama = nama
  }
  const kunci = [...per.keys()].sort((a, b) => b.length - a.length)
  for (const pendek of [...kunci].reverse()) {
    if (pendek.length < 6 || !per.has(pendek)) continue
    const panjang = kunci.find(k => k !== pendek && k.length > pendek.length && per.has(k) && k.startsWith(pendek))
    if (!panjang) continue
    const a = per.get(panjang), b = per.get(pendek)
    a.rows.push(...b.rows); a.total += b.total
    per.delete(pendek)
  }
  return [...per.values()].sort((a, b) => b.total - a.total || a.nama.localeCompare(b.nama))
}

// Bank lawan transaksi bila disebut di keterangan (mis. "BI-FAST ... BANK BRI"), selain bank rekening.
export function bankDiKet(ket, bankRek = '') {
  for (const m of String(ket || '').toUpperCase().matchAll(BANK_RX)) {
    const b = m[0].replace(/^BANK\s+/, '').replace(/\s+/g, ' ')
    if (b && !bankRek.toUpperCase().startsWith(b)) return b
  }
  return ''
}

export const bulat = (v, kelipatan = 1_000_000) => !kelipatan || Math.abs(v % kelipatan) < 0.005
// Kelipatan bulat untuk satu transaksi: opsi.kelipatan bila diisi, selain itu per arah (credit/debit).
const kelipatanDi = (t, o) => o.kelipatan ?? (t.arah === 'K' ? o.bulatK : bagianTrx(t) === 'beban' ? (o.bulatB ?? o.bulatD) : o.bulatD)
export const POLA_BULAT = [[1e9, 'miliaran (000.000.000)'], [1e6, 'jutaan (000.000)'], [1e5, 'ratusan ribu (00.000)'], [1e4, 'puluhan ribu (0.000)'], [1e3, 'ribuan (000)'], [0, 'tidak harus']]
const namaBulat = k => POLA_BULAT.find(p => p[0] === (k || 0))?.[1] || `kelipatan ${rupiah(k)}`
export const dikecualikan = t => SETOR_TUNAI_RX.test(t.ket || '') || (KECUALI_RX.test(t.ket || '') && !overbookPerluCek(t.ket)) || REFUND_RX.test(t.ket || '') || PINJAMAN_RX.test(t.ket || '') || PINJAMAN_RX.test(t.nama || '')
// Nominal minimal: pendapatan (credit) besarK, HPP (debit) besarD; tanpa isian keduanya memakai besar.
export const minimalDi = (t, o) => t.arah === 'K' ? (o.besarK ?? o.besar) : (o.besarD ?? o.besar)
const tglIso = s => { const [d, m, y] = String(s).split('/'); return y ? `${y}-${m}-${d}` : '' }

// Saring transaksi (bawaan SAMPLING; opsi menimpa). Hasil per transaksi: + nama, kategori (debit), alasan
// ('besar' | 'umroh'). opsi.arah 'K'/'D' membatasi arah. Dengan batas periode, transaksi tanpa tahun tidak dimasukkan.
export function saringSampling(trx, opsi = {}) {
  const o = { ...SAMPLING, ...opsi }
  const out = []
  for (const t of trx || []) {
    if (o.arah && t.arah !== o.arah) continue
    if (alasanBuang(t, o)) continue
    const bag = bagianTrx(t)
    const alasan = bag === 'beban' || (t.nominal >= minimalDi(t, o) && bulat(t.nominal, kelipatanDi(t, o))) ? 'besar' : 'umroh'
    const kHpp = t.arah === 'D' ? kategoriHpp(t.ket) : ''
    const pengirim = pengirimMasuk(t)
    const kategori = bag === 'pendapatan' ? (badanUsaha(pengirim || namaPihak(t.ket)) ? 'badan usaha' : 'perorangan')
      : bag === 'beban' ? kategoriBeban(t.ket) : kHpp || (badanUsaha(namaPihak(t.ket)) ? 'vendor' : 'perorangan')
    const sendiri = !!o.namaPt && t.arah === 'K' && cocokNamaPt(o.namaPt)(namaTrx(t))
    const perluCek = overbookPerluCek(t.ket) ? 'overbooking' : ''
    out.push({ ...t, nama: pengirim || namaDariKet(t.ket), bagian: bag, kategori, prioritas: !!kHpp, alasan, ...(sendiri ? { sendiri: true } : {}), ...(perluCek ? { perluCek } : {}) })
  }
  return out
}

// Nama pihak yang mirip nama PT pemilik rekening (transfer antar rekening sendiri, bukan pendapatan/HPP): 8 huruf awal
// nama inti PT (tanpa PT/CV/...) atau dua kata pertamanya. Fungsi pembanding disimpan per nama PT.
const PEMBANDING_PT = new Map()
export function cocokNamaPt(namaPt) {
  const kunci = String(namaPt || '')
  if (PEMBANDING_PT.has(kunci)) return PEMBANDING_PT.get(kunci)
  const inti = kunci.toUpperCase().replace(/\b(PT|CV|UD|PD|YAYASAN|KOPERASI|TBK|PERSERO)\b/g, ' ').replace(/[^A-Z0-9]+/g, ' ').trim()
  const kata = inti.split(/\s+/).filter(w => w.length >= 3)
  const gabung = kata.join(''), awal = gabung.slice(0, Math.min(gabung.length, 10))
  const f = !kata.length ? () => false : s => {
    const u = String(s || '').toUpperCase().replace(/[^A-Z0-9]+/g, '')
    if (!u) return false
    return (awal.length >= 8 && u.includes(awal)) || (kata.length >= 2 && kata.slice(0, 2).every(w => u.includes(w)))
  }
  PEMBANDING_PT.set(kunci, f)
  return f
}

// Kenapa transaksi tidak masuk saringan ('' = masuk). Urutan alasan: keterangan dulu, lalu periode, lalu nominal.
export function alasanBuang(t, opsi = {}) {
  const o = { ...SAMPLING, ...opsi }
  const ket = t.ket || ''
  // Setoran tunai (termasuk "Cash Dep NoBook TABUNGAN", "TUNAI ; ESB:...", dan "<catatan> ; ESB:INDS:...").
  if (SETOR_TUNAI_RX.test(ket)) return 'setoran tunai'
  if (KECUALI_RX.test(ket) && !overbookPerluCek(ket)) return 'pindah buku'
  // Transfer KE maupun DARI rekening PT sendiri (opsi.namaPt) seperti pindah buku: bukan HPP dan bukan pendapatan, tidak
  // dipakai (permintaan tim 17 Des 2026, PT Adam: "DARI ADAM INTERNASIONAL TUR DAN TRAVEL" Rp2,68 M). Sebelumnya transfer
  // DARI rekening sendiri masih jadi cadangan keberangkatan.
  if (o.namaPt && (t.arah === 'D' || t.arah === 'K') && cocokNamaPt(o.namaPt)(namaTrx(t))) return 'transfer rekening sendiri'
  if (REFUND_RX.test(ket)) return 'refund'
  if (PINJAMAN_RX.test(ket) || PINJAMAN_RX.test(t.nama || '')) return 'pinjaman'
  if (transaksiHaji(ket) && !UMROH_RX.test(ket)) return 'haji'
  if (PIHAK_HAJI_RX.test(`${ket} ${t.nama || ''}`)) return 'haji'
  if (!t.arah) return 'arah tak terbaca'
  if (o.dari || o.sampai) {
    const iso = tglIso(t.tgl)
    if (!iso || (o.dari && iso < o.dari) || (o.sampai && iso > o.sampai)) return 'di luar periode'
  }
  // Desember hanya sampai pertengahan bulan: setelah tanggal akhirDesember tidak pernah masuk, apa pun periodenya.
  const [hari, bulan] = String(t.tgl || '').split('/').map(Number)
  if (o.akhirDesember && bulan === 12 && hari > o.akhirDesember) return 'Desember setelah pertengahan'
  const umroh = o.umroh && t.nominal < o.kecil && UMROH_RX.test(ket)
  // Beban usaha tidak memakai nominal minimal: yang dicari debit yang berkaitan dengan beban, berapa pun nominalnya.
  const beban = t.arah === 'D' && bagianTrx(t) === 'beban'
  if (!umroh) {
    if (!beban && t.nominal < minimalDi(t, o)) return 'di bawah minimal'
    if (!bulat(t.nominal, kelipatanDi(t, o))) return 'tidak bulat'
  }
  if (o.hanyaKategori && t.arah === 'D' && !kategoriHpp(ket) && !kategoriBeban(ket)) return 'HPP tanpa kategori'
  return ''
}

// Rincian yang dibuang: jumlah per alasan, dan daftar yang nominalnya >= minimal (yang kecil terlalu banyak untuk
// dicek satu per satu dan memang tidak dicari).
export function rincianBuang(trx, opsi = {}) {
  const o = { ...SAMPLING, ...opsi }
  const hitung = {}, baris = [], jumlah = {}, total = { K: { n: 0, nominal: 0 }, D: { n: 0, nominal: 0 } }
  for (const t of trx || []) {
    const a = alasanBuang(t, o)
    if (!a) continue
    hitung[a] = (hitung[a] || 0) + 1
    // Total per alasan dan arah (kredit/debit) dari semua yang dibuang, termasuk yang di bawah minimal.
    const arah = t.arah === 'K' || t.arah === 'D' ? t.arah : '?'
    const j = jumlah[a] ||= { K: { n: 0, nominal: 0 }, D: { n: 0, nominal: 0 }, '?': { n: 0, nominal: 0 } }
    j[arah].n++; j[arah].nominal += t.nominal || 0
    if (total[arah]) { total[arah].n++; total[arah].nominal += t.nominal || 0 }
    if (t.nominal >= minimalDi(t, o)) baris.push({ ...t, alasanBuang: a })
  }
  return { hitung, jumlah, total, baris: baris.sort((x, y) => tglKunci(x.tgl).localeCompare(tglKunci(y.tgl))) }
}

// Haji dipisahkan dari sampling umroh, tetapi totalnya ditampilkan supaya selisih pendapatan dan HPP haji terlihat
// (permintaan tim 17 Des 2026). j = rincianBuang(...).jumlah.haji; '' bila tidak ada transaksi haji.
export function teksHaji(j) {
  const K = j?.K || { n: 0, nominal: 0 }, D = j?.D || { n: 0, nominal: 0 }
  if (!K.n && !D.n) return ''
  const bagian = (x, nama) => x.n ? `${nama} ${x.n} transaksi ${rupiah(x.nominal)}` : `${nama} tidak ada`
  const selisih = K.nominal - D.nominal
  return `Haji dipisahkan (tidak masuk sampel umroh): ${bagian(K, 'pendapatan')}, ${bagian(D, 'HPP')}; selisih pendapatan − HPP ${selisih < 0 ? '−' : ''}${rupiah(Math.abs(selisih))}.`
}

// Alasan target belum tercapai karena haji dipisahkan (keterangan saja, target tidak diubah): sampel umroh + haji
// dibandingkan dengan target. haji = nominal haji di bagian itu (kredit untuk pendapatan, debit untuk HPP).
export function alasanHaji(sampel, target, haji) {
  if (!(haji > 0) || !(target > 0) || sampel >= target) return ''
  const gabung = sampel + haji
  return `Haji ${rupiah(haji)} dipisahkan dari sampel umroh; sampel umroh + haji ${rupiah(gabung)}: ${gabung >= target
    ? 'target tercapai bila haji dihitung'
    : `masih kurang ${rupiah(target - gabung)} walau haji dihitung`}.`
}

// Transaksi yang sama muncul di lebih dari satu berkas (periode berkas tumpang tindih): yang di berkas kemudian
// dibuang supaya tidak terhitung dua kali. Dalam satu berkas tidak disentuh (dua transaksi sama di hari yang sama
// bisa sah). daftar: [{ nama, trx }] → { perBerkas: [trx unik per berkas], ganda: [{ ...t, berkas, sama }] }.
// Buang transaksi ganda antar berkas (mis. dua file periode bertumpuk, atau cetakan dot-matrix dan ekspor tabel dari
// rekening yang sama). Bila saldo terbaca, kecocokan akun (nomor rekening hanya dari angkanya) + tanggal + nominal +
// saldo sudah cukup tanpa menuntut keterangan persis sama (tahan perbedaan ejaan/OCR). Bila salah satu berkas tidak
// mencetak sen (`.00`), saldo dibandingkan tanpa sen. Transaksi identik di dalam satu berkas tidak dibuang.
export function buangGanda(daftar) {
  // Bila satu berkas banknya kosong tetapi nomor rekeningnya sama dengan berkas lain yang banknya terbaca (tunggal),
  // samakan banknya saat cek ganda agar transaksi identik tetap terbuang.
  const bankPerRek = new Map()
  for (const b of daftar || []) {
    const bank = String(b.bank || '').trim().toUpperCase()
    const rek = String(b.rekening || '').replace(/\D/g, '')
    if (bank && rek) {
      if (!bankPerRek.has(rek)) bankPerRek.set(rek, new Set())
      bankPerRek.get(rek).add(bank)
    }
  }
  const akun = b => {
    let bank = String(b.bank || '').trim().toUpperCase()
    const rek = String(b.rekening || '').replace(/\D/g, '')
    if (!bank && rek && bankPerRek.get(rek)?.size === 1) bank = [...bankPerRek.get(rek)][0]
    return akunDari({ bank, rekening: b.rekening })
  }
  const tanpaSen = v => Math.abs(v - Math.trunc(v)) < 0.001
  const kunciKet = (b, t) => [akun(b), tglKunci(t.tgl), t.arah, t.nominal, t.saldo ?? '', String(t.ket || '').toUpperCase().replace(/\s+/g, ' ').trim()].join('|')
  const kunciSaldo = (b, t) => (t.saldo != null ? [akun(b), tglKunci(t.tgl), Math.trunc(t.nominal), Math.trunc(t.saldo)].join('|') : null)
  const dilihat = new Map(), dilihatSaldo = new Map(), ganda = []
  // Berkas yang saldonya lebih banyak nyambung didahulukan supaya transaksi versi paling bersih yang dipertahankan.
  const indeks = (daftar || []).map((_, i) => i).sort((a, b) => ((daftar[b].periksa?.cocok || 0) - (daftar[a].periksa?.cocok || 0)) || (a - b))
  const perBerkas = new Array((daftar || []).length)
  for (const idx of indeks) {
    const b = daftar[idx]
    const milik = new Set(), milikSaldo = new Map(), unik = []
    for (const t of b.trx || []) {
      const k = kunciKet(b, t), ks = kunciSaldo(b, t)
      const asal = dilihat.get(k)
      const asalS = ks ? dilihatSaldo.get(ks) : null
      const senCocok = asalS && (Math.round(asalS.saldo * 100) === Math.round(t.saldo * 100) || tanpaSen(asalS.saldo) || tanpaSen(t.saldo))
      const nomCocok = asalS && (Math.round(asalS.nominal * 100) === Math.round(t.nominal * 100) || tanpaSen(asalS.nominal) || tanpaSen(t.nominal))
      const cocokS = asalS && asalS.idx !== idx && senCocok && nomCocok && (!t.arah || !asalS.arah || t.arah === asalS.arah)
      if ((asal != null && asal.idx !== idx) || cocokS) {
        const sumber = asal != null && asal.idx !== idx ? asal : asalS
        ganda.push({ ...t, berkas: b.nama, sama: sumber.berkas, berkasIdx: idx, samaIdx: sumber.idx })
      } else {
        unik.push(t); milik.add(k)
        if (ks && !milikSaldo.has(ks)) milikSaldo.set(ks, { arah: t.arah || '', saldo: t.saldo, nominal: t.nominal })
      }
    }
    for (const k of milik) if (!dilihat.has(k)) dilihat.set(k, { idx, berkas: b.nama })
    for (const [ks, info] of milikSaldo) if (!dilihatSaldo.has(ks)) dilihatSaldo.set(ks, { idx, berkas: b.nama, ...info })
    perBerkas[idx] = unik
  }
  const tercakup = cariBerkasTercakup(daftar || [], perBerkas, ganda, akun)
  for (let i = 0; i < tercakup.length; i++) if (tercakup[i]) perBerkas[i] = []
  return { perBerkas, ganda, tercakup }
}

// Berkas dari rekening sama yang isinya sudah tercakup penuh oleh berkas lain: tidak dimasukkan ke hitungan dan tidak
// perlu revisi, cukup tampil sebagai keterangan. Syarat:
// 1. Semua transaksinya sudah terbuang oleh buangGanda (perBerkas kosong), ATAU
// 2. Berkas lain dari rekening sama berstatus COCOK, mencakup seluruh rentang tanggal & seluruh bulan yang ada di
//    berkas ini, dan minimal ada satu transaksi yang cocok di buangGanda (bukan berkas bulan terpisah seperti Feb BCA).
function cariBerkasTercakup(daftar, perBerkas, ganda, akun) {
  const isoValid = trx => (trx || []).map(t => tglIso(t.tgl)).filter(s => /^\d{4}-\d{2}-\d{2}$/.test(s)).sort()
  const bulanSet = isos => new Set(isos.map(s => s.slice(0, 7)))
  const info = daftar.map(b => {
    const isos = isoValid(b.trx)
    return { ak: akun(b), cocok: b.periksa?.status === 'cocok', isos, bulan: bulanSet(isos), n: b.trx?.length || 0 }
  })
  return daftar.map((b, i) => {
    if (!info[i].n) return ''
    // Kasus 1: 100% transaksi berkas ini sudah masuk berkas lain lewat buangGanda.
    if (!perBerkas[i]?.length) {
      const g = ganda.find(x => x.berkasIdx === i)
      return g ? g.sama : ''
    }
    // Kasus 2: berkas ini bermasalah/belum cocok, tapi seluruh tanggal & bulannya sudah tercakup oleh berkas COCOK
    // dari rekening yang sama dan ada transaksi yang cocok di buangGanda.
    if (info[i].cocok || !info[i].ak || !info[i].isos.length) return ''
    const minB = info[i].isos[0], maxB = info[i].isos.at(-1)
    for (let j = 0; j < daftar.length; j++) {
      if (j === i || !info[j].cocok || info[j].ak !== info[i].ak || !info[j].isos.length) continue
      if (info[j].n < info[i].n) continue
      if (minB < info[j].isos[0] || maxB > info[j].isos.at(-1)) continue
      if (![...info[i].bulan].every(m => info[j].bulan.has(m))) continue
      if (!ganda.some(x => x.berkasIdx === i && x.samaIdx === j)) continue
      return daftar[j].nama
    }
    return ''
  })
}

// Isi bank atau nomor rekening yang kosong dari berkas lain dalam daftar yang sama:
// 1. Nomor rekening pendek dari nama folder (mis. "8998") dilengkapi ke nomor penuh bank sama ("5421498998") bila tunggal.
// 2. Nomor rekening sama (hanya angkanya) dan hanya mengarah ke satu bank → isi bank.
// 3. Transaksi (tanggal + nominal bulat + saldo bulat) cocok tunggal dengan berkas lain yang bank/rekeningnya terisi.
export function lengkapiBankDariDaftar(daftar) {
  if (!daftar?.length) return 0
  const bankPerRek = new Map(), rekPenuhPerBank = new Map(), trxInfo = new Map()
  for (const b of daftar) {
    const bank = String(b.bank || '').trim().toUpperCase()
    const rek = String(b.rekening || '').replace(/\D/g, '')
    if (bank && rek) {
      if (!bankPerRek.has(rek)) bankPerRek.set(rek, new Set())
      bankPerRek.get(rek).add(bank)
      if (rek.length >= 8) {
        if (!rekPenuhPerBank.has(bank)) rekPenuhPerBank.set(bank, new Map())
        rekPenuhPerBank.get(bank).set(rek, b.rekening.trim())
      }
    }
    if (bank || rek) {
      for (const t of b.trx || []) {
        if (t.saldo == null || !t.tgl) continue
        const k = `${tglKunci(t.tgl)}|${Math.trunc(t.nominal || 0)}|${Math.trunc(t.saldo)}`
        if (!trxInfo.has(k)) trxInfo.set(k, new Map())
        trxInfo.get(k).set(`${bank}|${rek}`, { bank: b.bank?.trim() || '', rekening: b.rekening?.trim() || '' })
      }
    }
  }
  let diubah = 0
  for (const b of daftar) {
    const bank = String(b.bank || '').trim().toUpperCase()
    const rek = String(b.rekening || '').replace(/\D/g, '')
    if (bank && rek.length >= 3 && rek.length <= 6 && rekPenuhPerBank.has(bank)) {
      const cocokPenuh = [...rekPenuhPerBank.get(bank).entries()].filter(([d]) => d.endsWith(rek))
      if (cocokPenuh.length === 1) { b.rekening = cocokPenuh[0][1]; diubah++ }
    }
    const punyaBank = !!String(b.bank || '').trim(), punyaRek = !!String(b.rekening || '').replace(/\D/g, '')
    if (punyaBank && punyaRek) continue
    const rekKini = String(b.rekening || '').replace(/\D/g, '')
    if (!punyaBank && rekKini && bankPerRek.get(rekKini)?.size === 1) {
      b.bank = [...bankPerRek.get(rekKini)][0]; diubah++; continue
    }
    const cocok = new Map()
    for (const t of b.trx || []) {
      if (t.saldo == null || !t.tgl) continue
      const k = `${tglKunci(t.tgl)}|${Math.trunc(t.nominal || 0)}|${Math.trunc(t.saldo)}`
      const m = trxInfo.get(k)
      if (m?.size === 1) { const [key, val] = [...m.entries()][0]; cocok.set(key, val) }
    }
    if (cocok.size === 1) {
      const val = [...cocok.values()][0]
      if (!punyaBank && val.bank) { b.bank = val.bank; diubah++ }
      if (!punyaRek && val.rekening) { b.rekening = val.rekening; diubah++ }
    }
  }
  return diubah
}

const NAMA_BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']
export const namaBulan = ym => `${NAMA_BULAN[Number(ym.slice(5, 7)) - 1]} ${ym.slice(0, 4)}`
// Bulan dalam periode (ISO 'YYYY-MM-DD') yang tidak punya satu pun transaksi terbaca: tanda rekening koran bulan itu
// belum diunggah atau gagal dibaca. Hasil ['YYYY-MM', ...].
export function bulanKosong(trx, dari, sampai) {
  if (!dari || !sampai || dari > sampai) return []
  const ada = new Set((trx || []).map(t => tglIso(t.tgl).slice(0, 7)).filter(Boolean))
  const out = []
  let [y, m] = dari.slice(0, 7).split('-').map(Number)
  const akhir = sampai.slice(0, 7)
  for (let i = 0; i < 240; i++) {
    const ym = `${y}-${String(m).padStart(2, '0')}`
    if (ym > akhir) break
    if (!ada.has(ym)) out.push(ym)
    if (++m > 12) { m = 1; y++ }
  }
  return out
}

// Pilih sampel yang jumlahnya mencapai target (mis. 50% dari total pendapatan yang diinput) atau sedikit di atasnya,
// tersebar per bulan: bergiliran tiap bulan mengambil transaksi terbesar yang masih muat (yang berkategori HPP
// didahulukan) sampai tidak ada lagi yang muat tanpa melewati target; sisa kekurangannya ditutup dengan transaksi
// terkecil yang cukup, supaya sampel tidak kurang dari target dan kelebihannya sekecil mungkin (permintaan tim,
// 8 Des 2026: "50% atau lebih dari 50% dikit"). Tanpa target: semua baris. Hasil urut tanggal.
export function pilihTarget(rows, target, { toleransi = 0 } = {}) {
  const urutTgl = a => [...a].sort((x, y) => tglKunci(x.tgl).localeCompare(tglKunci(y.tgl)))
  if (!(target > 0)) return urutTgl(rows)
  const batas = target * (1 + toleransi)
  const perBulan = new Map()
  for (const r of rows) {
    const k = tglKunci(r.tgl).slice(0, 6)
    perBulan.set(k, [...(perBulan.get(k) || []), r])
  }
  const antre = [...perBulan.keys()].sort().map(k => perBulan.get(k)
    .sort((a, b) => ((b.prioritas ?? !!b.kategori) - (a.prioritas ?? !!a.kategori)) || b.nominal - a.nominal))
  const pilih = []
  let jumlah = 0, ada = true
  while (ada && jumlah < target) {
    ada = false
    for (const q of antre) {
      const i = q.findIndex(r => jumlah + r.nominal <= batas)
      if (i < 0) continue
      const [r] = q.splice(i, 1)
      pilih.push(r); jumlah += r.nominal; ada = true
      if (jumlah >= target) break
    }
  }
  while (jumlah < target) {
    const sisa = antre.flat()
    if (!sisa.length) break
    const kurang = target - jumlah
    const cukup = sisa.filter(r => r.nominal >= kurang)
    const r = cukup.length ? cukup.reduce((a, b) => b.nominal < a.nominal ? b : a)
      : sisa.reduce((a, b) => b.nominal > a.nominal ? b : a)
    for (const q of antre) { const k = q.indexOf(r); if (k >= 0) q.splice(k, 1) }
    pilih.push(r); jumlah += r.nominal
  }
  return urutTgl(pilih)
}

const jumlahPos = p => p.rows.reduce((s, r) => s + r.nominal, 0)
// Beban usaha per pos (kategori KATEGORI_BEBAN): tiap pos yang totalnya diisi (angka laporan keuangan) diambil
// sampelnya sendiri sampai persen × total pos (mis. iklan 46.425.008 × 50% = 23.212.504). Pos tanpa total tidak diambil.
// Hasil: { rows (gabungan, urut tanggal), total, target, layak, nLayak, pos: [{ kategori, total, target, layak, nLayak, rows }] }.
export function pilihPerPos(rows, totalPos = {}, persen = SAMPLING.persen) {
  const pos = []
  for (const [kategori] of KATEGORI_BEBAN) {
    const total = Number(totalPos[kategori]) || 0
    if (!(total > 0)) continue
    const target = total * persen / 100
    const layak = (rows || []).filter(r => r.kategori === kategori)
    pos.push({ kategori, total, target, layak: layak.reduce((s, r) => s + r.nominal, 0), nLayak: layak.length, rows: pilihTarget(layak, target) })
  }
  const jml = k => pos.reduce((s, p) => s + p[k], 0)
  const gabung = pos.flatMap(p => p.rows).sort((x, y) => tglKunci(x.tgl).localeCompare(tglKunci(y.tgl)))
  return { rows: gabung, total: jml('total'), target: jml('target'), layak: jml('layak'), nLayak: jml('nLayak'), persen, pos }
}

// Excel (.xlsx) dari hasil sampling, disusun langsung (Office Open XML) lalu di-zip dengan fflate; tidak ada data yang
// dikirim ke server. Sheet: Info (kepala teks Notepad: berkas, pemeriksaan, periode, kriteria), Pendapatan, HPP.
// Tanggal disimpan sebagai tanggal Excel (dd/mm/yyyy), nominal sebagai angka (#,##0), baris TOTAL memakai rumus SUM.
const xmlAman = v => String(v ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const serialExcel = tgl => {
  const [d, m, y] = String(tgl).split('/').map(Number)
  return y ? (Date.UTC(y, m - 1, d) - Date.UTC(1899, 11, 30)) / 86400000 : null
}
const KOLOM_XL = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
function sheetXml(baris, lebar, beku = 1) {
  const sel = (v, r, c) => {
    const ref = KOLOM_XL[c] + r
    if (v == null || v === '') return ''
    if (typeof v === 'object' && v.rumus) return `<c r="${ref}" s="${v.s ?? 4}"><f>${xmlAman(v.rumus)}</f>${typeof v.v === 'number' && Number.isFinite(v.v) ? `<v>${v.v}</v>` : ''}</c>`
    if (typeof v === 'object') {
      const angka = typeof v.v === 'number' && Number.isFinite(v.v)
      return `<c r="${ref}" s="${v.s}"${angka ? '' : ' t="inlineStr"'}>${angka ? `<v>${v.v}</v>` : `<is><t xml:space="preserve">${xmlAman(v.v)}</t></is>`}</c>`
    }
    if (typeof v === 'number') return Number.isFinite(v) ? `<c r="${ref}" s="3"><v>${v}</v></c>` : ''
    return `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${xmlAman(v)}</t></is></c>`
  }
  const rows = baris.map((b, i) => `<row r="${i + 1}">${b.map((v, c) => sel(v, i + 1, c)).join('')}</row>`).join('')
  const cols = lebar.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="${beku}" topLeftCell="A${beku + 1}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${cols}</cols><sheetData>${rows}</sheetData></worksheet>`
}
// Isi sheet sebagai baris sel (untuk diuji tanpa membuka zip).
export function barisExcel(bagian, { berkas = [], dibuat = new Date(), opsi = {}, kelengkapan = null } = {}) {
  const kepala = notepadSampling({ beban: bagian?.beban === null ? null : undefined }, { berkas, dibuat, opsi, kelengkapan }).split('\r\n').filter(Boolean)
  const lembar = [{ nama: 'Info', baris: kepala.map(l => [l]), lebar: [120] }]
  for (const [k, nama, kol] of [['pendapatan', 'Pendapatan', 'Credit'], ['hpp', 'HPP', 'Debit'], ['beban', 'Beban Usaha', 'Debit']]) {
    if (bagian && bagian[k] === null) continue   // bagian tidak dipakai (mis. beban usaha tidak dicentang)
    const semua = bagian?.[k]?.rows || []
    // Lebih dari satu bank: satu sheet per bank (mis. "Pendapatan BRI", "Pendapatan BSI").
    const banks = bankDari(semua)
    // Nama sheet maks. 31 karakter: bank + 4 digit akhir rekening (nomor lengkap ada di sheet Info).
    const namaSheet = bk => { const r = semua.find(x => akunDari(x) === bk); return `${nama} ${r?.bank || 'tanpa bank'}${r?.rekening ? ` ${r.rekening.replace(/\D/g, '').slice(-4)}` : ''}`.slice(0, 31) }
    const grup = banks.length > 1 ? banks.map(bk => [namaSheet(bk), semua.filter(r => akunDari(r) === bk)]) : [[nama, semua]]
    for (const [namaLembar, rows] of grup) {
      // Sheet per bank: baris 1 nama bank dan nomor rekening lengkap, baris 2 kepala kolom.
      const judul = banks.length > 1 ? [[{ v: labelAkun(rows[0]), s: 1 }]] : []
      const a = judul.length + 2
      const baris = [...judul, [{ v: 'Tanggal', s: 1 }, { v: 'Remark', s: 1 }, { v: kol, s: 1 }, { v: 'Kategori', s: 1 }, { v: 'Nama', s: 1 }]]
      for (const r of rows) {
        const serial = serialExcel(r.tgl)
        baris.push([serial != null ? { v: serial, s: 2 } : r.tgl, remarkSingkat(r.ket), r.nominal, [r.kategori, r.alasan === 'umroh' || r.alasan === 'satu nama' ? r.alasan : ''].filter(Boolean).join(', '), r.kelompok ?? namaTrx(r)])
      }
      baris.push([{ v: 'TOTAL', s: 1 }, { v: `${rows.length} transaksi`, s: 1 }, rows.length ? { rumus: `SUM(C${a}:C${rows.length + a - 1})`, v: rows.reduce((x, r) => x + r.nominal, 0), s: 4 } : { v: 0, s: 4 }, '', ''])
      const lr = Math.min(100, Math.max(12, ...rows.map(r => remarkSingkat(r.ket).length)))
      lembar.push({ nama: namaLembar, baris, lebar: [12, lr, 18, 14, 32], beku: judul.length + 1 })
    }
  }
  // Rekap beban usaha per pos (bila total per pos diisi).
  const pos = bagian?.beban?.pos || []
  if (pos.length) {
    const baris = [['Pos', 'Total laporan', 'Target', 'Sampel', '% sampel', 'Transaksi'].map(v => ({ v, s: 1 }))]
    pos.forEach((p, idx) => {
      const r = idx + 2, jmlP = jumlahPos(p)
      baris.push([p.kategori, p.total, Math.round(p.target), jmlP, { rumus: `IF(B${r}>0,D${r}/B${r},"")`, v: p.total > 0 ? jmlP / p.total : 0, s: GAYA_PAX.persenTebal }, p.rows.length])
    })
    const n = pos.length + 1, totR = n + 1, jml = c => ({ rumus: `SUM(${c}2:${c}${n})`, s: 4 })
    const totB = pos.reduce((a, p) => a + p.total, 0), totD = pos.reduce((a, p) => a + jumlahPos(p), 0)
    baris.push([{ v: 'TOTAL', s: 1 }, { ...jml('B'), v: totB }, { ...jml('C'), v: Math.round(pos.reduce((a, p) => a + p.target, 0)) },
      { ...jml('D'), v: totD }, { rumus: `IF(B${totR}>0,D${totR}/B${totR},"")`, v: totB > 0 ? totD / totB : 0, s: GAYA_PAX.persenTebal }, { ...jml('F'), v: pos.reduce((a, p) => a + p.rows.length, 0) }])
    lembar.push({ nama: 'Beban per pos', baris, lebar: [36, 18, 18, 18, 10, 10] })
  }
  return lembar
}
export const berkasXlsx = (bagian, info = {}) => xlsxDariLembar(barisExcel(bagian, info))
// Warna latar sel (ARGB) untuk menandai kelompok baris, mis. transaksi per keberangkatan di tab Penggabungan.
// 24 warna latar yang berbeda jelas (urutan berselang-seling supaya keberangkatan berdekatan tidak mirip); 8 pertama
// sama dengan contoh lembar kerja tim. Lebih dari 24 keberangkatan baru berulang.
export const WARNA_XL = ['FFFFFF00', 'FFFFC000', 'FF00B0F0', 'FF92D050', 'FFFF99CC', 'FFB4A7D6', 'FFF4B183', 'FF8EA9DB',
  'FF66FFFF', 'FFFF6666', 'FFCCFF66', 'FFCC99FF', 'FFFFE699', 'FF33CCCC', 'FFFF9966', 'FF99CCFF',
  'FF00FF99', 'FFFF3399', 'FFFF7C80', 'FFBF8F00', 'FFFFCCFF', 'FF70AD47', 'FFDDA0DD', 'FFC6E0B4']
export const gayaWarna = (i, teks = false) => 5 + 2 * (((i % WARNA_XL.length) + WARNA_XL.length) % WARNA_XL.length) + (teks ? 1 : 0)
export const GAYA_TANDA = 5 + 2 * WARNA_XL.length
// Palet pastel lembut & gaya lembar kerja acuan tim (PT Bin Umar Haromain) untuk tab Pendapatan & HPP (lembarPax).
// 20 warna terang yang jelas berbeda: 10 muda (kuning, oranye, merah muda, ungu, biru, mint, limau, toska, salem,
// lavender) lalu 10 lebih tegas (emas, jingga, merah, violet, biru, hijau, limau, cyan, cokelat muda, magenta), supaya
// sampai 20 keberangkatan tidak ada warna yang berulang (permintaan tim 15 Des 2026).
export const WARNA_PAX = ['FFFFFF99', 'FFFFCC99', 'FFFF99CC', 'FFCC99FF', 'FF99CCFF',
  'FF99FFCC', 'FFCCFF99', 'FF99FFFF', 'FFFFCCCC', 'FFCCCCFF',
  'FFFFE066', 'FFFFB366', 'FFFF8080', 'FFB380FF', 'FF66B3FF',
  'FF66FFB3', 'FFB3FF66', 'FF66FFFF', 'FFD9B38C', 'FFFF80FF']
const PAX_BASE = GAYA_TANDA + 1
export const GAYA_PAX = {
  inputAngka: PAX_BASE,
  inputPersen: PAX_BASE + 1,
  persenTebal: PAX_BASE + 2,
  statusOk: PAX_BASE + 3,
  totalAtas: PAX_BASE + 4,
  tglBiru: PAX_BASE + 5,
  catatanKecil: PAX_BASE + 6,
  catatan: PAX_BASE + 7,
}
const PAX_WARNA_BASE = PAX_BASE + 8
export const gayaPax = i => {
  const b = PAX_WARNA_BASE + 6 * (((i % WARNA_PAX.length) + WARNA_PAX.length) % WARNA_PAX.length)
  return { angka: b, kepala: b + 1, label: b + 2, bagi: b + 3, paxInput: b + 4, paxLink: b + 5 }
}
function stylesXml() {
  const fillSolid = w => `<fill><patternFill patternType="solid"><fgColor rgb="${w}"/><bgColor indexed="64"/></patternFill></fill>`
  const fills = ['<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>',
    ...WARNA_XL.map(fillSolid), ...WARNA_PAX.map(fillSolid), fillSolid('FFC6EFCE')]
  const fillPaxBase = 2 + WARNA_XL.length, fillStatusOk = fillPaxBase + WARNA_PAX.length
  const xf = ['<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>', '<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>',
    '<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>', '<xf numFmtId="3" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>',
    '<xf numFmtId="3" fontId="1" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1"/>',
    ...WARNA_XL.flatMap((_, i) => [`<xf numFmtId="3" fontId="0" fillId="${i + 2}" borderId="0" xfId="0" applyNumberFormat="1" applyFill="1"/>`,
      `<xf numFmtId="0" fontId="0" fillId="${i + 2}" borderId="0" xfId="0" applyFill="1"/>`]),
    '<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/>',
    '<xf numFmtId="3" fontId="3" fillId="2" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1"/>',
    '<xf numFmtId="9" fontId="3" fillId="2" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1"/>',
    '<xf numFmtId="166" fontId="1" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1"/>',
    `<xf numFmtId="0" fontId="1" fillId="${fillStatusOk}" borderId="0" xfId="0" applyFont="1" applyFill="1"/>`,
    '<xf numFmtId="3" fontId="1" fillId="0" borderId="2" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1"/>',
    '<xf numFmtId="0" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1"/>',
    '<xf numFmtId="0" fontId="5" fillId="0" borderId="0" xfId="0" applyFont="1"/>',
    '<xf numFmtId="0" fontId="6" fillId="0" borderId="0" xfId="0" applyFont="1"/>',
    ...WARNA_PAX.flatMap((_, i) => {
      const f = fillPaxBase + i
      return [
        `<xf numFmtId="3" fontId="0" fillId="${f}" borderId="0" xfId="0" applyNumberFormat="1" applyFill="1"/>`,
        `<xf numFmtId="0" fontId="1" fillId="${f}" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1"/>`,
        `<xf numFmtId="0" fontId="1" fillId="${f}" borderId="0" xfId="0" applyFont="1" applyFill="1"/>`,
        `<xf numFmtId="3" fontId="1" fillId="${f}" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1"/>`,
        `<xf numFmtId="165" fontId="3" fillId="${f}" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1"/>`,
        `<xf numFmtId="165" fontId="4" fillId="${f}" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1"/>`,
      ]
    })]
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
    + '<numFmts count="3"><numFmt numFmtId="164" formatCode="dd/mm/yyyy"/><numFmt numFmtId="165" formatCode="0\\ &quot;pax&quot;"/><numFmt numFmtId="166" formatCode="0.0%"/></numFmts>'
    + '<fonts count="7"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFC00000"/><name val="Calibri"/></font>'
    + '<font><sz val="11"/><color rgb="FF0000FF"/><name val="Calibri"/></font><font><sz val="11"/><color rgb="FF008000"/><name val="Calibri"/></font>'
    + '<font><i/><sz val="9"/><color rgb="FF777777"/><name val="Calibri"/></font><font><i/><sz val="11"/><color rgb="FF777777"/><name val="Calibri"/></font></fonts>'
    + `<fills count="${fills.length}">${fills.join('')}</fills>`
    + '<borders count="3"><border><left/><right/><top/><bottom/><diagonal/></border>'
    + '<border><left/><right/><top/><bottom style="thin"><color rgb="FF999999"/></bottom><diagonal/></border>'
    + '<border><left/><right/><top style="thin"><color rgb="FF999999"/></top><bottom/><diagonal/></border></borders>'
    + '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
    + `<cellXfs count="${xf.length}">${xf.join('')}</cellXfs></styleSheet>`
}
// Berkas .xlsx dari daftar lembar { nama, baris, lebar, beku }; dipakai juga oleh tab Penggabungan.
// Nama sheet dibersihkan dari karakter terlarang Excel (:\ / ? * [ ]), dibatasi 31 karakter, dan dijamin unik
// (case-insensitive) supaya Excel tidak memunculkan peringatan "We found a problem with some content".
export function xlsxDariLembar(lembar) {
  const dipakai = new Set()
  const namaUnik = (mentah, i) => {
    const dasar = String(mentah || '').replace(/[:\\/?*[\]]/g, ' ').replace(/\s+/g, ' ').trim().replace(/^'+|'+$/g, '') || `Sheet${i + 1}`
    let calon = dasar.slice(0, 31)
    let n = 2
    while (dipakai.has(calon.toLowerCase())) {
      const akh = ` (${n++})`
      calon = dasar.slice(0, 31 - akh.length).trimEnd() + akh
    }
    dipakai.add(calon.toLowerCase())
    return calon
  }
  const namaLembar = lembar.map((l, i) => namaUnik(l.nama, i))
  const f = {
    '[Content_Types].xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${lembar.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`,
    '_rels/.rels': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
    'xl/workbook.xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${namaLembar.map((nm, i) => `<sheet name="${xmlAman(nm)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets><calcPr fullCalcOnLoad="1"/></workbook>`,
    'xl/_rels/workbook.xml.rels': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${lembar.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${lembar.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
    // Gaya: 0 biasa, 1 tebal, 2 tanggal dd/mm/yyyy, 3 angka #,##0, 4 angka tebal, lalu per warna WARNA_XL[i]:
    // 5 + 2i angka berlatar warna, 6 + 2i teks berlatar warna; terakhir teks tebal merah (tanda). Lihat gayaWarna/GAYA_TANDA.
    'xl/styles.xml': stylesXml(),
  }
  lembar.forEach((l, i) => { f[`xl/worksheets/sheet${i + 1}.xml`] = sheetXml(l.baris, l.lebar, l.beku) })
  return zipSync(Object.fromEntries(Object.entries(f).map(([k, v]) => [k, strToU8(v)])))
}

export const rupiah = v => 'Rp' + Math.round(Number(v) || 0).toLocaleString('id-ID')
const tglKunci = s => { const [d, m, y] = String(s).split('/'); return `${y || '0000'}${m}${d}` }

// Urutan tampil hasil: 'tanggal' (lama ke baru), 'nominal' (terbesar dulu, sama besar urut tanggal), atau keduanya
// ({ tanggal: true, nominal: true }: per bulan urut Jan–Des, dalam bulan yang sama nominal terbesar dulu, sama besar
// urut tanggal; permintaan tim 8 Des 2026).
export function urutkan(rows, urut = 'tanggal') {
  const u = typeof urut === 'string' ? { tanggal: urut === 'tanggal', nominal: urut === 'nominal' } : urut
  // Kelompok per nama: tiap baris diberi `kelompok` (nama tampil) supaya Notepad bisa menulis subtotal per kelompok.
  if (u.nama) return kelompokNama(rows).flatMap(g => urutkan(g.rows, { ...u, nama: false }).map(r => ({ ...r, kelompok: g.nama })))
  const tgl = (x, y) => tglKunci(x.tgl).localeCompare(tglKunci(y.tgl))
  const nom = (x, y) => y.nominal - x.nominal
  const bln = (x, y) => tglKunci(x.tgl).slice(0, 6).localeCompare(tglKunci(y.tgl).slice(0, 6))
  return [...rows].sort(u.tanggal && u.nominal ? (x, y) => bln(x, y) || nom(x, y) || tgl(x, y) : u.nominal ? (x, y) => nom(x, y) || tgl(x, y) : tgl)
}

// Hasil akhir untuk Notepad (CRLF): bagian PENDAPATAN (Tanggal | Remark | Credit) dan HPP (Tanggal | Remark | Debit).
// bagian: { pendapatan: { rows, total, persen, target }, hpp: {...}, beban: {...} }; total dan persen = angka yang diinput.
export function notepadSampling(bagian, { berkas = [], dibuat = new Date(), opsi = {}, kelengkapan = null } = {}) {
  const o = { ...SAMPLING, ...opsi }
  const fmt = iso => String(iso).split('-').reverse().join('/')
  const L = ['SAMPLING REKENING KORAN', `Dibuat   : ${dibuat.toLocaleString('id-ID')}`]
  for (const b of berkas) {
    L.push(`Berkas   : ${b.nama}${akunDari(b) ? ` (${labelAkun(b)})` : ''}, ${b.jumlah} transaksi terbaca`)
    if (b.periksa) L.push(`           ${ringkasPeriksa(b.periksa)}`)
  }
  if (o.dari || o.sampai) L.push(`Periode  : ${o.dari ? fmt(o.dari) : 'awal'} s.d. ${o.sampai ? fmt(o.sampai) : 'akhir'}`)
  const kK = o.kelipatan ?? o.bulatK, kD = o.kelipatan ?? o.bulatD, kB = o.kelipatan ?? o.bulatB ?? o.bulatD
  const minTeks = n => n > 0 ? rupiah(n) : 'tidak dipakai'
  L.push(`Kriteria : minimal pendapatan ${minTeks(o.besarK ?? o.besar)}; minimal HPP ${minTeks(o.besarD ?? o.besar)}${bagian.beban === null ? '' : '; beban usaha tanpa minimal'}; bulat pendapatan: ${namaBulat(kK)}; bulat HPP: ${namaBulat(kD)}${bagian.beban === null ? '; beban usaha tidak dipakai' : `; bulat beban usaha: ${namaBulat(kB)}`}${o.umroh ? `; di bawah ${rupiah(o.kecil)} bila keterangan umroh` : ''}`)
  L.push('Tidak dimasukkan: setoran tunai, refund/pengembalian dana, pindah buku/pemindahan dana, pinjaman (angsuran/pencairan/akad), transaksi haji (hanya umroh)')
  if (kelengkapan) {
    const kl = kelengkapan
    if (kl.total != null) L.push(`Hitungan : ${kl.total} transaksi = ${kl.lolos} lolos saringan + ${Object.values(kl.dibuang || {}).reduce((x, n) => x + n, 0)} dibuang`)
    if (kl.bulanKosongBank?.length) L.push(`Bulan    : TIDAK ADA transaksi di ${kl.bulanKosongBank.map(x => `${x.bank || 'tanpa bank'}: ${x.bulan.map(namaBulan).join(', ')}`).join('; ')}`)
    else if (kl.bulanKosong) L.push(`Bulan    : ${kl.bulanKosong.length ? `TIDAK ADA transaksi di ${kl.bulanKosong.map(namaBulan).join(', ')}` : 'semua bulan dalam periode ada transaksinya'}`)
    if (kl.ganda) L.push(`Ganda    : ${kl.ganda} transaksi sama muncul di dua berkas, dihitung sekali`)
    const h = Object.entries(kl.dibuang || {})
    if (h.length) L.push(`Dibuang  : ${h.map(([a, n]) => `${a} ${n}`).join(', ')}`)
  }
  for (const [k, judul, kol] of [['pendapatan', 'PENDAPATAN', 'Credit'], ['hpp', 'HPP', 'Debit'], ['beban', 'BEBAN USAHA', 'Debit']]) {
    const b = bagian[k]
    if (!b) continue
    const g = b.rows
    const jumlah = g.reduce((s, r) => s + r.nominal, 0)
    L.push('')
    L.push(`=== ${judul}: ${g.length} transaksi, total ${rupiah(jumlah)} ===`)
    if (b.semua) L.push(`Sampel tidak dipakai: semua transaksi ${judul.toLowerCase()} yang lolos saringan diambil${b.total > 0 ? ` (${(jumlah / b.total * 100).toLocaleString('id-ID', { maximumFractionDigits: 1 })}% dari total diinput ${rupiah(b.total)})` : ''}`)
    else if (b.total > 0) L.push(`Total ${judul.toLowerCase()} diinput ${rupiah(b.total)}, target ${b.persen ?? o.persen}% = ${rupiah(b.target)}; sampel ${(jumlah / b.total * 100).toLocaleString('id-ID', { maximumFractionDigits: 1 })}% dari total`)
    if (k === 'hpp') L.push('Kategori didahulukan: tiket/PNR, hotel, visa, land arrangement (LA), manasik, handling, asuransi, perlengkapan, vendor')
    if (k === 'beban' && b.pos?.length) {
      // Rincian per pos: total laporan, target, dan sampel tiap pos.
      L.push(`Per pos (target ${b.persen ?? o.persen}% dari total tiap pos di laporan):`)
      const ln = Math.max(...b.pos.map(p => p.kategori.length))
      const lt = Math.max(...b.pos.map(p => rupiah(p.total).length)), lg = Math.max(...b.pos.map(p => rupiah(p.target).length))
      const ls = Math.max(...b.pos.map(p => rupiah(jumlahPos(p)).length))
      for (const p of b.pos) {
        const s = jumlahPos(p)
        L.push(`  ${p.kategori.padEnd(ln)} | total ${rupiah(p.total).padStart(lt)} | target ${rupiah(p.target).padStart(lg)} | sampel ${rupiah(s).padStart(ls)} (${(s / p.total * 100).toLocaleString('id-ID', { maximumFractionDigits: 1 })}%), ${p.rows.length} transaksi${s < p.target ? `; KURANG: yang terbaca di rekening koran hanya ${rupiah(p.layak)}` : ''}`)
      }
    } else if (k === 'beban') L.push(`Kategori: ${KATEGORI_BEBAN.map(x => x[0].replace(/^Beban /, '')).join(', ')}`)
    if (!g.length) { L.push('(tidak ada)'); continue }
    // Lebih dari satu bank: hasil dipisah per bank (masing-masing dengan total), lalu total semua bank.
    const banks = bankDari(g)
    if (banks.length < 2) { tabelNotepad(L, g, kol); continue }
    for (const bk of banks) {
      const gb = g.filter(r => akunDari(r) === bk)
      L.push('')
      L.push(`--- ${judul} ${labelAkun(gb[0])}: ${gb.length} transaksi, total ${rupiah(gb.reduce((a, r) => a + r.nominal, 0))} ---`)
      tabelNotepad(L, gb, kol)
    }
    L.push(`TOTAL ${judul} SEMUA BANK: ${g.length} transaksi, ${rupiah(jumlah)}`)
  }
  return L.join('\r\n') + '\r\n'
}
// Bank yang ada di baris hasil, urut nama (tanpa bank paling akhir).
export const bankDari = rows => [...new Set((rows || []).map(akunDari))].sort((a, b) => (!a) - (!b) || a.localeCompare(b))
// Tabel Notepad satu kelompok baris: kepala, baris (dengan subtotal per nama bila dikelompokkan), TOTAL.
function tabelNotepad(L, g, kol) {
  const jumlah = g.reduce((s, r) => s + r.nominal, 0)
  const labelSub = r => `Subtotal ${r.kelompok} (${g.filter(x => x.kelompok === r.kelompok).length} transaksi)`
  const lr = Math.max(6, ...g.map(r => remarkDari(r).length), ...g.filter(r => r.kelompok != null).map(r => labelSub(r).length))
  const lc = Math.max(kol.length, rupiah(jumlah).length, ...g.map(r => rupiah(r.nominal).length))
  const kepala = ['Tanggal   ', 'Remark'.padEnd(lr), kol.padStart(lc)].join(' | ')
  L.push(kepala)
  L.push('-'.repeat(kepala.length))
  g.forEach((r, i) => {
    L.push([r.tgl.padEnd(10), remarkDari(r).padEnd(lr), rupiah(r.nominal).padStart(lc)].join(' | '))
    // Akhir kelompok nama: baris subtotal.
    if (r.kelompok != null && g[i + 1]?.kelompok !== r.kelompok) {
      const isi = g.filter(x => x.kelompok === r.kelompok)
      L.push([''.padEnd(10), labelSub(r).padEnd(lr), rupiah(isi.reduce((a, x) => a + x.nominal, 0)).padStart(lc)].join(' | '))
      L.push('')
    }
  })
  L.push('-'.repeat(kepala.length))
  L.push(['TOTAL'.padEnd(10), `${g.length} transaksi`.padEnd(lr), rupiah(jumlah).padStart(lc)].join(' | '))
  L.push('='.repeat(kepala.length))
}
const remarkDari = r => remarkSingkat(r.ket) + (r.kategori && (r.bagian === 'beban' || (r.prioritas ?? r.bagian !== 'pendapatan')) ? ` [${r.kategori}]` : '') + (r.alasan === 'umroh' || r.alasan === 'satu nama' ? ` [${r.alasan}]` : '')

// Pemeriksaan kelengkapan dan ketepatan baca satu berkas:
// - kesinambungan saldo: saldo baris sebelumnya ± nominal harus sama dengan saldo yang tercetak di baris ini; bila tidak,
//   ada transaksi terlewat atau salah baca di antaranya (baris dicatat di `putus`);
// - saldo awal + total kredit − total debit = saldo akhir (bila keduanya tercetak);
// - total kredit/debit terbaca = total mutasi yang tercetak (bila ada);
// - transaksi yang arahnya tidak terbaca.
// Urutan baru-ke-lama (ekspor mutasi tertentu) dibalik dulu. status: 'cocok' | 'periksa' | 'tak-teruji'.
export function periksaRekening(trx, info = {}) {
  let rows = trx || []
  if (rows.length > 1 && tglKunci(rows[0].tgl) > tglKunci(rows.at(-1).tgl)) rows = [...rows].reverse()
  let jalan = info?.saldoAwal ?? null, diuji = 0, cocok = 0, K = 0, D = 0
  const putus = [], tanpaArah = []
  // Total/saldo akhir kop hanya untuk transaksi dalam periode kop (rekening koran kadang mencetak sesudahnya juga).
  // Batasnya baris yang saldonya sama dengan saldo akhir kop (bila ada), selain itu tanggal akhir periode.
  const sampai = info?.sampai ? tglKunci(info.sampai) : null
  let iAkhir = -1
  if (info?.saldoAkhir != null) rows.forEach((t, i) => { if (t.saldo != null && Math.abs(t.saldo - info.saldoAkhir) < 1) iAkhir = i })
  for (const [i, t] of rows.entries()) {
    const masuk = iAkhir >= 0 ? i <= iAkhir : !sampai || tglKunci(t.tgl) <= sampai
    if (t.arah === 'K') { if (masuk) K += t.nominal }
    else if (t.arah === 'D') { if (masuk) D += t.nominal }
    else tanpaArah.push(t)
    if (jalan != null && t.saldo != null && t.arah) {
      diuji++
      const harap = jalan + (t.arah === 'K' ? t.nominal : -t.nominal)
      // Saldo tercetak salah baca OCR: baris sesudahnya (atau saldo akhir kop) nyambung dari saldo yang diharapkan,
      // jadi nominal baris ini benar dan saldonya dibetulkan dari rantai saldo.
      const lanjut = rows[i + 1], aman = Math.abs(harap - t.saldo) >= 1 && (lanjut
        ? lanjut.saldo != null && lanjut.arah && Math.abs(harap + (lanjut.arah === 'K' ? lanjut.nominal : -lanjut.nominal) - lanjut.saldo) < 1
        : info?.saldoAkhir != null && Math.abs(harap - info.saldoAkhir) < 1)
      if (aman) { t.saldoTerbaca ??= t.saldo; t.saldo = Math.round(harap * 100) / 100; t.saldoHitung = true }
      if (Math.abs(harap - t.saldo) < 1) cocok++
      else putus.push({ ...t, harap, selisih: t.saldo - harap, asal: t })
    }
    if (t.saldo != null) jalan = t.saldo
    else if (jalan != null && t.arah) jalan += t.arah === 'K' ? t.nominal : -t.nominal
    else jalan = null
  }
  const cek = []
  if (info?.saldoAwal != null && info?.saldoAkhir != null) {
    const harap = info.saldoAwal + K - D
    cek.push({ k: 'akhir', ok: Math.abs(harap - info.saldoAkhir) < 1, hitung: harap, tertulis: info.saldoAkhir })
  }
  // Total di kop yang salah baca OCR: kop tidak selaras dengan dirinya sendiri (saldo awal + total kredit - total debit
  // ≠ saldo akhir kop, atau saldo transaksi terakhir bila saldo akhir kop tak terbaca) padahal semua transaksi nyambung.
  // Total yang mirip angka terbaca (beda 1-2 digit, atau digit kop terpotong) dianggap salah baca, bukan masalah.
  // Kop yang selaras dengan dirinya sendiri dipercaya: selisihnya tetap masalah (mis. baris terpotong di scan).
  const ujung = info?.saldoAkhir ?? (putus.length ? null : [...trx].reverse().find(t => t.saldo != null)?.saldo)
  const pertama = trx.find(t => t.saldo != null && t.arah && t.nominal != null)
  const awal = info?.saldoAwal ?? (putus.length || !pertama ? null : pertama.saldo - (pertama.arah === 'K' ? pertama.nominal : -pertama.nominal))
  const kopRagu = !putus.length && [awal, ujung, info?.totalK, info?.totalD].every(v => v != null) &&
    Math.abs(awal + info.totalK - info.totalD - ujung) >= 1 && (cek[0]?.ok ?? true)
  // Desimal kop sering hilang saat dibaca: dibandingkan juga per rupiah.
  const miripKop = (hitung, kop) => bedaAngka(hitung, kop) <= 2 || bedaTeks(String(Math.trunc(Math.abs(hitung))), String(Math.trunc(Math.abs(kop)))) <= 2 ||
    (digitSen(kop).replace(/0+$/, '').length >= 6 && digitSen(hitung).startsWith(digitSen(kop).replace(/0+$/, ''))) ||
    // Digit depan hilang (mis. 23.878.443,15 terbaca 878.443,15): sisa digit sama persis dengan ujung angka hitungan.
    (digitSen(kop).length >= 7 && digitSen(hitung).length > digitSen(kop).length && digitSen(hitung).endsWith(digitSen(kop)))
  for (const [k, hitung, tertulis] of [['kredit', K, info?.totalK], ['debit', D, info?.totalD]]) {
    if (tertulis == null) continue
    const ok = Math.abs(hitung - tertulis) < 1
    // Mirip → salah baca kecil; beda jauh → angka kop tak terbaca, tidak bisa dicek (rantai saldo dan saldo awal/akhir
    // sudah cocok, jadi bukan masalah transaksi).
    const ragu = !ok && kopRagu ? (miripKop(hitung, tertulis) ? 'mirip' : 'rusak') : false
    cek.push({ k, ok: ok || !!ragu, ragu, hitung, tertulis })
  }
  // Saldo akhir kop salah baca: semua transaksi nyambung dan kedua total kop cocok persis, jadi saldo akhir hasil hitung
  // pasti benar; saldo akhir kop yang mirip dianggap salah baca.
  const cA = cek.find(c => c.k === 'akhir'), tot = cek.filter(c => c.k !== 'akhir')
  if (cA && !cA.ok && !putus.length && tot.length === 2 && tot.every(c => c.ok && !c.ragu))
    Object.assign(cA, { ok: true, ragu: 'mirip' })
  // Nomor urut yang melompat padahal rantai saldo nyambung penuh dan saldo akhir serta total kop cocok persis: tidak ada
  // baris yang hilang (baris hilang pasti memutus rantai atau total), jadi nomornya yang salah baca OCR.
  const uangPasti = !putus.length && !tanpaArah.length && cek.some(c => c.k === 'akhir') && cek.some(c => c.k !== 'akhir') &&
    cek.every(c => c.ok && !c.ragu)
  const lompat = nomorLompat(rows).map(l => (uangPasti ? { ...l, salahBaca: true } : l))
  // Baris yang ditambahkan dari selisih saldo tidak ada di scan: angkanya cocok, tapi dokumennya tidak lengkap.
  const ditambah = rows.filter(t => t.ditambah && !t.manual)
  const tahunAneh = rows.filter(t => tahunDari(t.tgl) > new Date().getFullYear()).length
  const tglAneh = rows.filter(t => tanggalMustahil(t.tgl)).map(t => t.tgl)
  const masalah = tahunAneh || tglAneh.length || putus.length || tanpaArah.length || cek.some(c => !c.ok) || lompat.some(l => !l.salahBaca) || ditambah.length
  return { status: masalah ? 'periksa' : diuji || cek.length ? 'cocok' : 'tak-teruji', diuji, cocok, putus, tanpaArah, cek, lompat, ditambah, tahunAneh, tglAneh, totalK: K, totalD: D,
    salahBaca: rows.filter(t => t.saldoTerbaca != null).length }
}

// Jarak edit antar-digit dua angka (dalam sen): salah baca OCR biasanya satu-dua digit (2↔8, 5↔6, 9↔0) atau satu
// digit lebih/kurang.
const digitSen = n => String(Math.round(Math.abs(n) * 100))
function bedaDigit(a, b) { return bedaTeks(digitSen(a), digitSen(b)) }
function bedaTeks(x, y) {
  if (Math.abs(x.length - y.length) > 1) return 99
  let d = Array.from({ length: y.length + 1 }, (_, j) => j)
  for (let i = 1; i <= x.length; i++) {
    const e = [i]
    for (let j = 1; j <= y.length; j++) e[j] = Math.min(d[j] + 1, e[j - 1] + 1, d[j - 1] + (x[i - 1] === y[j - 1] ? 0 : 1))
    d = e
  }
  return d[y.length]
}
// Pemisah desimal yang salah baca ("2,500.00" → "260,000") menggeser digit: dibandingkan juga tanpa nol di belakang,
// dengan tambahan biaya 1.
const bedaAngka = (a, b) => {
  const lepas = n => digitSen(n).replace(/0+$/, '')
  return Math.min(bedaDigit(a, b), lepas(a) && lepas(b) ? bedaTeks(lepas(a), lepas(b)) + 1 : 99)
}
// Untuk nominal lebih ketat: hanya digit tertukar dengan jumlah digit sama. Digit hilang/lebih ("2.983.000" → 483.000)
// biasanya tanda ada transaksi terlewat, bukan salah baca.
const tukar = (x, y) => (x.length === y.length ? [...x].filter((c, i) => c !== y[i]).length : 99)
const bedaNominal = (a, b) => {
  const lepas = n => digitSen(n).replace(/0+$/, '')
  return Math.min(tukar(digitSen(a), digitSen(b)), lepas(a) && lepas(b) ? tukar(lepas(a), lepas(b)) + 1 : 99)
}

// Koreksi angka salah baca (terutama hasil OCR) memakai rantai saldo: saldo baris = saldo sebelumnya ± nominal.
// Seluruh rantai ditelusuri sekaligus (pemrograman dinamis): untuk tiap baris dicoba beberapa calon saldo (saldo
// terbaca, hasil hitung dari baris sebelumnya, dan hasil hitung mundur dari baris berikutnya) yang mirip saldo terbaca,
// lalu dipilih susunan dengan jumlah digit diubah paling sedikit. Nominal hanya diganti bila mirip nominal terbaca.
// Sambungan yang tidak bisa dijelaskan salah baca (baris terlewat, saldo rusak) dibiarkan putus untuk diperiksa
// (periksaRekening). Baris yang dikoreksi diberi `koreksi` (teks singkat).
// Dua cara koreksi: biasa, dan hati-hati (saldo yang nyambung tepat dengan tetangganya dianggap benar, jadi baris yang
// hilang tidak ditutupi). Total debit/kredit di kop jadi penentu: dipakai hasil yang totalnya cocok dengan kop; bila
// sama banyak yang cocok, dipakai yang hati-hati (sisa selisih tampil untuk diperiksa).
export function koreksiSaldo(trx, info = {}) {
  const hati = koreksiRantai(trx, info, true)
  if (info?.totalK == null && info?.totalD == null) return hati
  const cocok = t => {
    let K = 0, D = 0
    for (const x of t) if (x.nominal != null) { if (x.arah === 'K') K += x.nominal; else if (x.arah === 'D') D += x.nominal }
    return [[K, info.totalK], [D, info.totalD]].filter(([a, b]) => b != null && Math.abs(a - b) < 1).length
  }
  const biasa = koreksiRantai(trx, info, false)
  return cocok(biasa) > cocok(hati) ? biasa : hati
}

function koreksiRantai(trx, info, hatiHati) {
  const t = (trx || []).map(x => ({ ...x }))
  if (t.length > 1 && tglKunci(t[0].tgl) > tglKunci(t.at(-1).tgl)) t.reverse()
  const bulat = n => Math.round(n * 100) / 100
  const MAKS = 2, PUTUS = 5
  const idx = t.map((x, i) => i).filter(i => t[i].saldo != null && !t[i].saldoHitung)
  if (!idx.length) return t
  const arahDari = x => (x.arah ? [x.arah] : ['K', 'D'])
  const geser = (s, x, a, maju) => bulat(s + ((a === 'K') === maju ? x.nominal : -x.nominal))
  // Biaya sambungan p → s untuk baris x: 0 tepat, beda digit nominal bila mirip, PUTUS bila tidak.
  const sambung = (p, s, x, antara = 0) => {
    if (p == null) return { c: 0 }
    p = bulat(p + antara)
    const d = bulat(s - p)
    if (x.nominal == null) return { c: 1, nominal: Math.abs(d), arah: d > 0 ? 'K' : 'D' }
    if (arahDari(x).some(a => Math.abs(geser(p, x, a, true) - s) < 1)) return { c: 0 }
    // Arah terbalik akibat OCR (mis. "DB" terlepas ke keterangan sehingga terbaca kredit): lebih murah daripada putus.
    if (x.arah) {
      const lawan = x.arah === 'K' ? 'D' : 'K'
      if (Math.abs(geser(p, x, lawan, true) - s) < 1) return { c: 1.5, nominal: x.nominal, arah: lawan }
    }
    // Nominal terpotong kelompok ribuan/jutaan oleh OCR (mis. "10,000,000.00" terpecah jadi "10" dan "0,000.00").
    if (x.nominal > 0 && Math.abs(d) >= 1000 && (Math.abs(Math.abs(d) - x.nominal * 1000) < 1 || Math.abs(Math.abs(d) - x.nominal * 1e6) < 1)) {
      return { c: 1.5, nominal: Math.abs(d), arah: d > 0 ? 'K' : 'D' }
    }
    // Nominal loncatan ekstrem akibat OCR (mis. 600 jt terbaca 200 miliar, atau 10.000.600 terpotong jadi 10):
    // bila arah sesuai dengan tanda selisih saldo, perbaiki otomatis dari selisih saldo.
    const arahSel = d > 0 ? 'K' : 'D'
    if (x.nominal > 0 && Math.abs(d) >= 1000 && (!x.arah || x.arah === arahSel)) {
      const meledak = x.nominal >= Math.abs(d) * 50
      const terpotong = Math.abs(d) >= x.nominal * 500 && String(Math.trunc(Math.abs(d))).startsWith(String(Math.trunc(x.nominal)))
      if (meledak || terpotong) return { c: 2, nominal: Math.abs(d), arah: arahSel }
    }
    const b = Math.abs(d) >= 1 ? bedaNominal(x.nominal, d) : 99
    // Nominal sedikit lebih mahal diubah daripada saldo: saldo lebih panjang sehingga lebih sering salah baca.
    return b <= MAKS ? { c: b + 0.5, nominal: Math.abs(d), arah: d > 0 ? 'K' : 'D' } : { c: PUTUS }
  }
  // Saldo terbaca yang nyambung tepat dengan saldo terbaca tetangganya (dua bacaan saling menguatkan) hampir pasti
  // benar: mengubahnya mahal. Ini mencegah baris yang hilang ditutupi dengan mengubah saldo beberapa baris sesudahnya.
  const tepat = (a, b) => a?.saldo != null && b?.saldo != null && b.nominal != null && arahDari(b).some(r => Math.abs(geser(a.saldo, b, r, true) - b.saldo) < 1)
  const kuat = idx.map((i, k) => (k > 0 && tepat(t[idx[k - 1]], t[i])) || (k + 1 < idx.length && tepat(t[i], t[idx[k + 1]])))
  let lapis = [{ s: info?.saldoAwal ?? null, c: 0, dari: null }]
  const jejak = []
  for (let k = 0; k < idx.length; k++) {
    const x = t[idx[k]], n = t[idx[k + 1]]
    // Baris tanpa saldo di antara (saldonya tak terbaca) ikut dihitung lewat nominalnya.
    let antara = 0
    for (let i = k ? idx[k - 1] + 1 : 0; i < idx[k]; i++) { const y = t[i]; if (y.nominal != null && y.arah) antara += y.arah === 'K' ? y.nominal : -y.nominal }
    const calon = new Map([[x.saldo, 0]])
    // Baris pertama tanpa saldo awal hanya diuji satu sambungan, jadi koreksinya dibatasi satu digit supaya tidak
    // menutupi baris yang terlewat.
    const batasIni = k === 0 && info?.saldoAwal == null ? 1 : MAKS
    const tambah = s => {
      if (s == null || calon.has(s)) return
      // OCR sering menghilangkan/menambah satu kelompok ribuan (",000"): 496,404 vs 496,404,000.
      if (x.saldo > 0 && s > 0 && (Math.abs(s - x.saldo * 1000) < 1 || Math.abs(s * 1000 - x.saldo) < 1)) { calon.set(s, 1); return }
      const b = bedaDigit(s, x.saldo)
      if (b <= batasIni) calon.set(s, b)
    }
    const maju = x.nominal == null ? [] : lapis.filter(p => p.s != null).flatMap(p => arahDari(x).map(a => geser(p.s + antara, x, a, true)))
    const mundur = n?.nominal != null ? arahDari(n).map(a => geser(n.saldo, n, a, false)) : !n && info?.saldoAkhir != null ? [info.saldoAkhir] : []
    maju.forEach(tambah); mundur.forEach(tambah)
    // Saldo terbaca rusak (digit lebih/kurang banyak, pemisah desimal salah): dipakai hasil hitung bila hitung maju
    // dari baris sebelumnya dan hitung mundur dari baris berikutnya sama persis.
    // Hitung mundur boleh beda satu digit (saldo baris berikutnya sendiri salah baca).
    for (const s of maju) if (!calon.has(s) && mundur.some(m => Math.abs(m - s) < 1 || bedaDigit(m, s) <= 1)) calon.set(s, 3)
    // Saldo terbaca jelas rusak (jumlah digit beda jauh dari hitung maju atau mundur): dicoba; baris tetangga yang
    // menentukan apakah nyambung.
    for (const s of [...maju, ...mundur]) if (!calon.has(s) && Math.abs(digitSen(s).length - digitSen(x.saldo).length) >= 2) calon.set(s, 3)
    // Selisih kecil (di bawah Rp1.000) bukan transaksi yang hilang, jadi tetap boleh dikoreksi seperti biasa.
    if (hatiHati && kuat[k]) for (const [s, b] of calon) if (Math.abs(s - x.saldo) >= 1000) calon.set(s, b + 3)
    const baru = []
    for (const [s, bs] of calon) {
      let terbaik = null
      for (let j = 0; j < lapis.length; j++) {
        const p = lapis[j], sb = sambung(p.s, s, x, antara), c = p.c + bs + sb.c
        if (!terbaik || c < terbaik.c) terbaik = { s, c, dari: j, sb, bs }
      }
      baru.push(terbaik)
    }
    baru.sort((a, b) => a.c - b.c)
    lapis = baru.slice(0, 12)
    jejak.push(lapis)
  }
  // Saldo akhir di kop ikut jadi patokan baris terakhir (sama beratnya dengan satu sambungan putus).
  const akhir = info?.saldoAkhir
  let j = lapis.reduce((m, p, i) => {
    const c = p.c + (akhir == null || Math.abs(p.s - akhir) < 1 ? 0 : PUTUS)
    return c < m.c ? { c, i } : m
  }, { c: Infinity, i: 0 }).i
  for (let k = idx.length - 1; k >= 0; k--) {
    const p = jejak[k][j], x = t[idx[k]]
    if (p.bs) { x.koreksi = `saldo terbaca ${rupiah(x.saldo)}, dihitung ${rupiah(p.s)}`; x.saldo = p.s }
    if (p.sb.nominal != null && p.sb.c > 0 && p.sb.c < PUTUS) {
      const teks = `nominal terbaca ${rupiah(x.nominal ?? 0)}, dari selisih saldo ${rupiah(p.sb.nominal)}`
      x.koreksi = x.koreksi ? `${x.koreksi}; ${teks}` : teks
      x.nominal = p.sb.nominal; x.arah = p.sb.arah
    } else if (!x.arah && p.sb.c === 0 && k > 0) {
      const q = jejak[k - 1][p.dari].s
      if (q != null && x.nominal != null) x.arah = Math.abs(q + x.nominal - p.s) < 1 ? 'K' : 'D' // (baris tanpa saldo di antara jarang)
    }
    j = p.dari
  }
  // Hitung ulang saldo baris yang saldonya hasil hitung (tanpa saldo tercetak) setelah rantai dikoreksi.
  let sJalan = info?.saldoAwal ?? null
  for (const x of t) {
    if (x.saldoHitung) {
      if (sJalan != null && x.nominal != null && x.arah) { sJalan = bulat(sJalan + (x.arah === 'K' ? x.nominal : -x.nominal)); x.saldo = sJalan }
      else delete x.saldo
    } else if (x.saldo != null) sJalan = x.saldo
  }
  return t
}

// Nomor urut baris (kolom "No") yang melompat: baris di antaranya tidak terbaca atau terpotong saat scan. Supaya
// nomor yang salah baca OCR tidak dianggap lompatan, nomor di kedua sisi harus urut dengan tetangganya.
function nomorLompat(rows) {
  const out = []
  const ada = rows.map((t, i) => ({ t, i })).filter(x => Number.isInteger(x.t.no))
  for (let k = 1; k < ada.length; k++) {
    const a = ada[k - 1], b = ada[k], hilang = b.t.no - a.t.no - 1
    if (hilang < 1 || hilang > 20) continue
    // Urut dengan tetangga: selisih nomor sama dengan selisih posisi baris (baris bernomor tak terbaca ikut dihitung),
    // jadi "3, -, -, -, 4, 8" (7 terbaca 4) bukan lompatan.
    const urut = (x, y) => y.t.no > x.t.no && y.t.no - x.t.no === y.i - x.i
    const urutKiri = k < 2 || urut(ada[k - 2], a), urutKanan = k + 1 >= ada.length || urut(b, ada[k + 1])
    if (!urutKiri || !urutKanan) continue
    // Baris di antaranya yang nomornya tak terbaca (atau ditambahkan dari selisih saldo) tetap mengisi lompatan.
    const diisi = b.i - a.i - 1
    if (diisi < hilang) out.push({ tgl: b.t.tgl, dari: a.t.no, ke: b.t.no, hilang: hilang - diisi, asal: b.t })
  }
  return out
}

const NAMA_CEK = { akhir: 'saldo akhir', kredit: 'total kredit', debit: 'total debit' }
// Selisih bertanda → "kurang Rp…"/"lebih Rp…" (lebih jelas daripada "Rp-…").
export const teksSelisih = x => (x < 0 ? `kurang ${rupiah(-x)}` : `lebih ${rupiah(x)}`)

// Saran nominal dan arah untuk satu baris yang saldonya putus, dihitung langsung dari selisih saldo tercetak
// terhadap saldo sebelumnya (saldo_sebelum = harap ∓ nominal_lama → delta = saldo - saldo_sebelum).
export function saranSelisih(t) {
  if (!t || t.saldo == null || t.harap == null || t.selisih == null) return null
  const lama = t.arah === 'K' ? (t.nominal || 0) : t.arah === 'D' ? -(t.nominal || 0) : 0
  const delta = Math.round((lama + t.selisih) * 100) / 100
  if (Math.abs(delta) < 0.01) return null
  const nominal = Math.abs(delta), arah = delta > 0 ? 'K' : 'D'
  if (t.asal && Math.abs((t.asal.nominal || 0) - nominal) < 0.01 && t.asal.arah === arah) return null
  return { nominal, arah }
}

// Saran selisih saldo yang aman ditampilkan/diterapkan: null bila baris didahului lompatan nomor urut (ada baris
// hilang di antara keduanya, sehingga selisih saldo bukan nominal satu transaksi).
export function saranAman(periksa, t) {
  if (!t || (periksa?.lompat || []).some(l => !l.salahBaca && l.asal === t.asal)) return null
  return saranSelisih(t)
}

// Terapkan semua saran selisih saldo secara berurutan tanpa perlu mengklik satu per satu; mengembalikan jumlah baris
// yang dibetulkan. Baris yang didahului lompatan nomor urut dilewati agar nominal asli tidak tertimpa selisih gabungan.
export function terapkanSemuaSaran(trx, info) {
  if (!trx?.length) return 0
  const sudah = new Set()
  let n = 0
  for (let i = 0; i < trx.length; i++) {
    const p = periksaRekening(trx, info)
    const target = (p.putus || []).find(x => x.asal && !sudah.has(x.asal) && saranAman(p, x))
    if (!target) break
    const s = saranAman(p, target)
    target.asal.nominal = s.nominal
    target.asal.arah = s.arah
    target.asal.dibetulkan = true
    sudah.add(target.asal)
    n++
  }
  return n
}

// Terapkan saran selisih saldo secara otomatis saat baca OCR hanya pada baris yang aman:
// - saldo baris ini terverifikasi oleh baris berikutnya (nyambung tepat) atau sama dengan saldo akhir kop,
// - bukan baris yang memiliki lompatan nomor urut,
// - arah baru tidak bertentangan dengan tanda eksplisit DB/CR di keterangan.
export function terapkanSaranOtomatis(trx, info) {
  if (!trx?.length) return 0
  const sudah = new Set()
  let n = 0
  for (let pass = 0; pass < trx.length; pass++) {
    const p = periksaRekening(trx, info)
    const lompatSet = new Set((p.lompat || []).filter(l => !l.salahBaca).map(l => l.asal))
    const target = (p.putus || []).find(x => {
      if (!x.asal || sudah.has(x.asal) || lompatSet.has(x.asal) || x.asal.saldo == null) return false
      const s = saranSelisih(x)
      if (!s) return false
      const ket = String(x.asal.ket || '')
      if (/\b(?:DB|DEBIT)\b/i.test(ket) && !/\b(?:CR|KREDIT|CREDIT)\b/i.test(ket) && s.arah === 'K') return false
      if (/\b(?:CR|KREDIT|CREDIT)\b/i.test(ket) && !/\b(?:DB|DEBIT)\b/i.test(ket) && s.arah === 'D') return false
      const idx = trx.indexOf(x.asal)
      const next = trx.slice(idx + 1).find(y => y.saldo != null && y.nominal != null && y.arah)
      const terverifikasi = next
        ? Math.abs(x.asal.saldo + (next.arah === 'K' ? next.nominal : -next.nominal) - next.saldo) < 1
        : info?.saldoAkhir != null && Math.abs(x.asal.saldo - info.saldoAkhir) < 1
      return terverifikasi
    })
    if (!target) break
    const s = saranSelisih(target)
    const teks = `nominal terbaca ${rupiah(target.asal.nominal ?? 0)}, dari selisih saldo ${rupiah(s.nominal)}`
    target.asal.koreksi = target.asal.koreksi ? `${target.asal.koreksi}; ${teks}` : teks
    target.asal.nominal = s.nominal
    target.asal.arah = s.arah
    sudah.add(target.asal)
    n++
  }
  return n
}

// Berkas PERIKSA yang hanya bermasalah karena baris hilang/terpotong di scan (tidak ada baris putus >= Rp5 jt,
// tidak ada tahun/tanggal mustahil atau arah kosong): tidak bisa ditebak otomatis dan tidak perlu dipaksa input manual.
export function hanyaHilangTakTertebak(periksa) {
  if (!periksa || periksa.status !== 'periksa') return false
  if (periksa.tahunAneh || periksa.tglAneh?.length || periksa.tanpaArah?.length) return false
  if (saringPutusBesar(periksa.putus).besar.length) return false
  return (periksa.lompat || []).some(l => !l.salahBaca) || (periksa.cek || []).some(c => !c.ok)
}

// Pisahkan baris saldo putus menjadi yang berpengaruh ke sampling (>= batas, bawaan Rp5 juta) dan baris kecil
// (< batas untuk nominal, selisih, maupun saran nominalnya) agar baris biaya kecil otomatis dilewati saat pengecekan.
export function saringPutusBesar(putus, batas = BATAS_SATU_NAMA) {
  const besar = [], kecil = []
  for (const t of putus || []) {
    const saran = saranSelisih(t)?.nominal || 0
    if ((t.nominal || 0) < batas && Math.abs(t.selisih || 0) < batas && saran < batas) kecil.push(t)
    else besar.push(t)
  }
  return { besar, kecil }
}
// Butir pemeriksaan untuk daftar berkas: { teks, ok }.
export function butirPeriksa(p) {
  if (!p) return []
  const out = []
  if (p.diuji) out.push({ teks: `Saldo nyambung ${p.cocok}/${p.diuji} baris`, ok: p.cocok === p.diuji })
  if (p.salahBaca) out.push({ teks: `${p.salahBaca} saldo tercetak salah baca, dibetulkan dari baris sesudahnya`, ok: true })
  for (const c of p.cek) {
    const nama = NAMA_CEK[c.k][0].toUpperCase() + NAMA_CEK[c.k].slice(1)
    const teks = c.ragu === 'mirip' ? `cocok dengan rantai saldo ${rupiah(c.hitung)} (angka kop terbaca ${rupiah(c.tertulis)}, kemungkinan salah baca)`
      : c.ragu ? `terbaca ${rupiah(c.hitung)}, tidak bisa dicek (angka kop terbaca ${rupiah(c.tertulis)} tidak selaras dengan saldo kop)`
      : c.ok ? 'cocok' : `TIDAK cocok (terbaca ${rupiah(c.hitung)}, tercetak ${rupiah(c.tertulis)}; ${teksSelisih(c.hitung - c.tertulis)})`
    out.push({ teks: `${nama}: ${teks}`, ok: c.ok })
  }
  if (p.tahunAneh) out.push({ teks: `${p.tahunAneh} transaksi bertahun di masa depan (tahun salah baca OCR)`, ok: false })
  if (p.tglAneh?.length) out.push({ teks: `${p.tglAneh.length} transaksi bertanggal mustahil (${[...new Set(p.tglAneh)].slice(0, 3).join(', ')}; salah baca OCR)`, ok: false })
  if (p.tanpaArah.length) out.push({ teks: `${p.tanpaArah.length} transaksi arah tak terbaca`, ok: false })
  if (p.ditambah?.length) out.push({ teks: `${p.ditambah.length} baris tidak ada di scan (ditambahkan dari selisih saldo; cek dokumen asli)`, ok: false })
  for (const l of p.lompat || []) {
    out.push(l.salahBaca ? { teks: `Nomor baris melompat ${l.dari} → ${l.ke} (sebelum ${l.tgl}), tetapi saldo dan total kop cocok: nomor salah baca`, ok: true }
      : { teks: `Nomor baris melompat ${l.dari} → ${l.ke}: ${l.hilang} baris tidak terbaca/terpotong (sebelum ${l.tgl})`, ok: false })
  }
  return out
}
// Ringkasan satu baris untuk kepala Notepad dan daftar berkas.
export function ringkasPeriksa(p) {
  if (!p) return ''
  const butir = butirPeriksa(p)
  if (!butir.length) return 'saldo per baris tidak tercetak, kesinambungan tidak bisa diperiksa'
  return (p.status === 'cocok' ? 'COCOK: ' : 'PERIKSA: ') + butir.map(b => b.teks[0].toLowerCase() + b.teks.slice(1)).join('; ')
}

// Saldo awal dan akhir tahun per rekening dari transaksi terbaca, untuk dicocokkan dengan laporan keuangan (kas dan
// setara kas). Awal = saldo sebelum transaksi pertama tahun itu, akhir = saldo transaksi terakhir s.d. 31 Desember.
// Laporan keuangan dibulatkan ke rupiah, jadi dianggap cocok bila selisihnya kurang dari Rp1.
export function saldoTahun(trx, tahun) {
  const rows = (trx || []).map((t, i) => ({ t, i, k: tglKunci(t.tgl) }))
    .filter(x => x.t.saldo != null && x.k.startsWith(String(tahun)))
    .sort((a, b) => a.k.localeCompare(b.k) || a.i - b.i)
  if (!rows.length) return { awal: null, akhir: null }
  const f = rows[0].t
  return { awal: f.arah ? f.saldo - (f.arah === 'K' ? f.nominal : -f.nominal) : null, akhir: rows.at(-1).t.saldo }
}
export const cocokLapkeu = (baca, lapkeu) => baca != null && lapkeu != null && Math.abs(baca - lapkeu) < 1

// Baris yang tidak ada di dokumen (terpotong/terlewat saat scan), dari selisih saldo pada baris putus `p` (hasil
// periksaRekening). Hanya dipakai bila saldo awal + kredit − debit sesudah ditambah sama dengan saldo akhir kop;
// tanpa saldo akhir kop atau bila tetap tidak sama, hasilnya null (baris itu tetap perlu dicek manual).
const sisip = (trx, p) => {
  const i = trx.indexOf(p.asal)
  if (i < 0 || Math.abs(p.selisih) < 0.01) return null
  const nominal = Math.round(Math.abs(p.selisih) * 100) / 100, arah = p.selisih > 0 ? 'K' : 'D'
  const sebelum = p.harap - (p.asal.arah === 'K' ? p.asal.nominal : -p.asal.nominal)
  // Nomor urut sesudah baris sebelumnya; tanggal antara baris sebelumnya dan baris putus (awalnya tanggal baris
  // sebelumnya, bisa diubah pengguna).
  const lalu = trx[i - 1], no = Number.isInteger(lalu?.no) ? lalu.no + 1 : Number.isInteger(p.asal.no) ? p.asal.no - 1 : undefined
  const baris = { ...p.asal, ket: '(baris tidak ada di dokumen; ditambahkan dari selisih saldo)', nominal, arah,
    saldo: Math.round((sebelum + p.selisih) * 100) / 100, koreksi: undefined, no, tgl: lalu?.tgl || p.asal.tgl,
    tglSampai: p.asal.tgl, ditambah: true }
  return { trx: [...trx.slice(0, i), baris, ...trx.slice(i)], baris }
}
const cocokAkhir = (trx, info) => { const a = periksaRekening(trx, info).cek.find(c => c.k === 'akhir'); return !!a?.ok && !a.ragu }
export function barisTerlewat(trx, info, p) {
  if (info?.saldoAwal == null || info?.saldoAkhir == null) return null
  const r = sisip(trx, p)
  return r && cocokAkhir(r.trx, info) ? r : null
}
// Baris putus ditambahkan otomatis bila hasilnya sama dengan saldo akhir kop (dan rantai saldo jadi nyambung);
// bila tidak, transaksi dikembalikan apa adanya supaya tetap ditandai PERIKSA.
// Rekening koran satu bulan (mutasi September isinya September): bulan dan tahun tiap transaksi diambil dari periode
// kop, dari hasil OCR hanya harinya (dibatasi akhir bulan). Bulan hasil OCR bisa salah baca (30-09 terbaca 30/08).
// Periode lintas tahun (15/12/2024 s/d 14/01/2025): baris tanpa tahun memakai tahun awal periode, jadi baris Januari
// dipindah ke tahun akhir periode.
// Tahun di masa depan pasti salah baca (mis. 2026 terbaca 2028). Penggantinya tahun periode kop, atau tahun terbanyak di
// berkas yang sama; bila keduanya tidak ada, tahun tidak ditebak (periksaRekening menandai PERIKSA).
const tahunDari = t => (t?.length === 10 ? +t.slice(6) : null)
// Tanggal kalender mustahil (mis. 31/02/2025, 29/02/2025, 31/04/2025): baris tetap disimpan tapi ditandai PERIKSA.
export function tanggalMustahil(tgl) {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(String(tgl || '').trim())
  if (!m) return false
  const [d, mo, y] = [+m[1], +m[2], +m[3]]
  if (mo < 1 || mo > 12 || d < 1) return true
  return d > new Date(y, mo, 0).getDate()
}
// Perbaiki otomatis tanggal kalender mustahil hasil OCR (mis. 30/02/2025, 31/04/2025) berdasarkan baris sebelum &
// sesudahnya (mutasi urut tanggal), lalu catat di `koreksi`.
export function betulTanggalMustahil(trx) {
  if (!trx?.some(t => tanggalMustahil(t.tgl))) return trx
  const pecah = s => {
    const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(String(s || '').trim())
    return m ? [+m[1], +m[2], +m[3]] : null
  }
  const fmt = (d, mo, y) => `${String(d).padStart(2, '0')}/${String(mo).padStart(2, '0')}/${y}`
  return trx.map((t, i) => {
    if (!tanggalMustahil(t.tgl)) return t
    const p = pecah(t.tgl)
    if (!p) return t
    const [d, mo, y] = p
    let prev = null, next = null
    for (let k = i - 1; k >= 0 && !prev; k--) if (!tanggalMustahil(trx[k].tgl) && pecah(trx[k].tgl)) prev = pecah(trx[k].tgl)
    for (let k = i + 1; k < trx.length && !next; k++) if (!tanggalMustahil(trx[k].tgl) && pecah(trx[k].tgl)) next = pecah(trx[k].tgl)
    let baru = ''
    if (prev && next && prev[1] === next[1] && prev[2] === next[2]) {
      const maks = new Date(prev[2], prev[1], 0).getDate()
      const hari = Math.min(maks, Math.max(prev[0], Math.min(next[0], d)))
      baru = fmt(hari, prev[1], prev[2])
    } else if (mo >= 1 && mo <= 12 && y >= 2000) {
      const maks = new Date(y, mo, 0).getDate()
      baru = fmt(Math.max(1, Math.min(maks, d)), mo, y)
    } else if (prev) {
      baru = fmt(prev[0], prev[1], prev[2])
    } else if (next) {
      baru = fmt(next[0], next[1], next[2])
    }
    if (!baru || baru === t.tgl) return t
    const teks = `tanggal terbaca ${t.tgl}, disesuaikan ${baru}`
    return { ...t, tgl: baru, tglTerbaca: t.tgl, koreksi: t.koreksi ? `${t.koreksi}; ${teks}` : teks }
  })
}
export function betulTahunMustahil(trx, info, kini = new Date().getFullYear(), tahunCadangan = null) {
  const wajar = y => y != null && y <= kini
  const hitung = new Map()
  for (const t of trx) { const y = tahunDari(t.tgl); if (wajar(y)) hitung.set(y, (hitung.get(y) || 0) + 1) }
  const terbanyak = [...hitung].sort((a, b) => b[1] - a[1])[0]?.[0]
  const dari = tahunDari(info?.dari), sampai = tahunDari(info?.sampai)
  const cadangan = wajar(tahunCadangan) ? tahunCadangan : null
  const hasil = trx.map(t => {
    const y = tahunDari(t.tgl)
    if (y == null || y <= kini) return t
    let ganti = terbanyak || cadangan
    if (wajar(dari) && wajar(sampai)) ganti = dari === sampai || +t.tgl.slice(3, 5) >= +info.dari.slice(3, 5) ? dari : sampai
    return ganti ? { ...t, tgl: `${t.tgl.slice(0, 6)}${ganti}`, tglTerbaca: t.tgl } : t
  })
  return hasil.some((t, n) => t !== trx[n]) ? hasil : trx
}
export function betulTahun(trx, info, tahunCadangan = null) {
  trx = betulTahunMustahil(trx, info, new Date().getFullYear(), tahunCadangan)
  const dari = info?.dari, sampai = info?.sampai
  if (!dari || !sampai || dari.length < 10 || sampai.length < 10 || dari.slice(6) === sampai.slice(6)) return trx
  const bDari = +dari.slice(3, 5), tDari = dari.slice(6), tSampai = sampai.slice(6)
  return trx.map(t => (t.tgl?.length === 10 && t.tgl.slice(6) === tDari && +t.tgl.slice(3, 5) < bDari
    ? { ...t, tgl: `${t.tgl.slice(0, 6)}${tSampai}` } : t))
}
export function betulTanggal(trx, info) {
  const dari = info?.dari, sampai = info?.sampai
  if (!dari || !sampai || dari.slice(3) !== sampai.slice(3)) return trx
  const bulan = sampai.slice(3), akhir = +sampai.slice(0, 2)
  return trx.map(t => {
    if (!t.tgl || t.tgl.slice(3) === bulan) return t
    const hari = Math.min(+t.tgl.slice(0, 2) || 1, akhir)
    return { ...t, tgl: `${String(hari).padStart(2, '0')}/${bulan}`, tglTerbaca: t.tgl }
  })
}
export function lengkapiTerlewat(trx, info) {
  if (info?.saldoAwal == null || info?.saldoAkhir == null) return trx
  let t = trx
  for (let n = 0; n < 5; n++) {
    const p = periksaRekening(t, info)
    if (!p.putus.length) break
    const r = sisip(t, p.putus[0])
    if (!r) return trx
    t = r.trx
  }
  if (t === trx) return trx
  const p = periksaRekening(t, info)
  // Total kop yang terbaca harus ikut cocok persis: dua baris tambahan yang saling meniadakan (+x lalu −x, karena satu
  // saldo salah baca) tetap membuat saldo akhir cocok, tapi tidak total debit/kreditnya. Tanpa total kop hanya satu baris.
  const tot = p.cek.filter(c => c.k !== 'akhir')
  const totalOk = tot.length ? tot.every(c => Math.abs(c.hitung - c.tertulis) < 1) : t.length - trx.length === 1
  return !p.putus.length && cocokAkhir(t, info) && totalOk ? t : trx
}

// Kopra by Mandiri: sel keterangan berlapis dan diletakkan di tengah baris, jadi barisnya mulai di atas baris tanggal
// dan kadang berlanjut ke halaman berikutnya. Potongan teks tabel dikumpulkan per blok (dipisah jarak kosong), lalu
// semuanya ditaruh sejajar baris tanggal yang ada di blok itu; blok tanpa tanggal (lanjutan di awal halaman) ikut
// transaksi sebelumnya. Hasilnya satu baris per transaksi untuk bacaRekening.
export function susunKopra(items) {
  if (!items.some(i => /koprabymandiri/i.test(i.str))) return items
  const TGL = /^\d{1,2} [A-Z][a-z]{2} \d{4},?$/
  const out = [], hal = [...new Set(items.map(i => i.page))].sort((a, b) => a - b)
  let akhir = null
  for (const p of hal) {
    const isi = items.filter(i => i.page === p)
    const kepala = isi.find(i => /^Posting Date$/i.test(String(i.str).trim()))
    const kaki = isi.find(i => /For further questions/i.test(i.str))
    const diTabel = i => kepala && i.y < kepala.y - 2 && (!kaki || i.y > kaki.y + 2)
    const luar = isi.filter(i => !diTabel(i)), tabel = isi.filter(diTabel)
    out.push(...luar)
    const urut = [...tabel].sort((a, b) => b.y - a.y)
    const blok = []
    for (const i of urut) {
      const b = blok.at(-1)
      if (b && b.bawah - i.y < 15) { b.isi.push(i); b.bawah = i.y } else blok.push({ isi: [i], bawah: i.y })
    }
    for (const b of blok) {
      const tgl = b.isi.find(i => TGL.test(String(i.str).trim()))
      const jangkar = tgl || akhir
      if (!jangkar) { out.push(...b.isi); continue }
      if (tgl) akhir = tgl
      // Urutan asli (atas ke bawah per kolom) dipertahankan; sort susunBaris per x stabil.
      for (const i of tabel.filter(x => b.isi.includes(x))) out.push(i === jangkar ? i : { ...i, y: jangkar.y, page: jangkar.page })
    }
  }
  return out
}

// Kelompok nama untuk sampling: nama sama, terpotong (awalan >= 6 huruf), atau kata-katanya termuat di nama lain
// (minimal dua kata, mis. "SUTIAWATI UMROH" di "SUTIAWATI DP UMROH") dianggap satu pihak. Transaksi tanpa nama
// berdiri sendiri. Hasil: Map baris → { kunci, nama } (nama tampil = bentuk terpanjang).
export function kelompokPihak(rows) {
  const kunciDari = r => { const n = namaTrx(r); return n === '(tanpa nama)' ? null : { n, k: kunciNama(n) } }
  const induk = new Map(), tampil = new Map()
  const akar = k => { while (induk.get(k) !== k) k = induk.get(k); return k }
  const satukan = (a, b) => { const x = akar(a), y = akar(b); if (x !== y) induk.set(y, x) }
  const per = rows.map(r => kunciDari(r))
  for (const p of per) if (p) {
    if (!induk.has(p.k)) induk.set(p.k, p.k)
    if (!tampil.has(p.k) || p.n.length > tampil.get(p.k).length) tampil.set(p.k, p.n)
  }
  const kunci = [...induk.keys()], kata = new Map(kunci.map(k => [k, new Set(k.split(' '))]))
  for (const a of kunci) for (const b of kunci) {
    if (a === b || a.length > b.length) continue
    const awalan = a.length >= 6 && b.startsWith(a)
    const termuat = kata.get(a).size >= 2 && [...kata.get(a)].every(w => kata.get(b).has(w))
    if (awalan || termuat) satukan(b, a)
  }
  const namaAkar = new Map()
  for (const k of kunci) { const r = akar(k), n = tampil.get(k); if (!namaAkar.has(r) || n.length > namaAkar.get(r).length) namaAkar.set(r, n) }
  const out = new Map()
  rows.forEach((r, i) => { const p = per[i]; out.set(r, p ? { kunci: akar(p.k), nama: namaAkar.get(akar(p.k)) } : { kunci: null, nama: '(tanpa nama)' }) })
  return out
}

// Sampel per nama (permintaan tim, 10 Des 2026): sampel dipilih seperti biasa sampai target, lalu untuk setiap nama
// yang terpilih, mutasinya yang lain di bawah nominal minimal ikut (`tambahan`, sudah dibatasi BATAS_SATU_NAMA dan
// aturan bulat), ditandai alasan 'satu nama', supaya satu nama tidak terpotong di sampel. Kolom kelompok = nama
// tampil kelompoknya (nama mirip/terpotong disatukan).
export const BATAS_SATU_NAMA = 5_000_000
export function pilihPerNama(layak, tambahan, target) {
  const ekstra = tambahan.map(t => ({ ...t, alasan: 'satu nama' }))
  const grup = kelompokPihak([...layak, ...ekstra])
  const pilih = pilihTarget(layak, target)
  const kunciDipilih = new Set(pilih.map(r => grup.get(r)?.kunci).filter(Boolean))
  const ikut = ekstra.filter(r => kunciDipilih.has(grup.get(r).kunci))
  return [...pilih, ...ikut].map(r => ({ ...r, kelompok: grup.get(r).nama }))
    .sort((x, y) => tglKunci(x.tgl).localeCompare(tglKunci(y.tgl)))
}
