// Logika murni tab Beban Usaha (halaman Sampling):
// 1. Baca sumber mutasi: Buku Besar Rinci (PDF Accurate), Laba Rugi (PDF Accurate), Excel Daftar Beban, atau hasil Tab 1 Rekening Koran.
// 2. Tahap 1 (100%): rekonsiliasi Laporan Keuangan vs Buku Besar + ekspor Excel 3 sheet (Beban dan Rincian, Rekap, Daftar Beban).
// 3. Tahap 2 (Filter >55% / 100% / Keduanya): gabung per tanggal, pilih nominal terbesar sampai sedikit di atas 55% (atau 100%), tetap bisa centang manual.
//    Pos Sewa & Penyusutan bawaannya dikosongkan (lewati) pada cetak bukti, tetapi tetap masuk 100% di rekonsiliasi & Excel Tahap 1.
// 4. Katalog 11 format dokumen internal lintas KAP + pencatatan pemakaian format per KAP & PT.
import { xlsxDariLembar, rupiah } from './rekeningKoran.js'
import { terbilang, tanggalPanjang, keIso } from './invoice.js'

export const DAFTAR_KAP = [
  'KAP Iskandar & Roni',
  'KAP Amril Rishanwar',
  'KAP Widianto & Sumbogo',
  'KAP Joko Marsudi & Rekan',
  'KAP Haryo & S Kristiadji',
  'KAP Sinar Rajagukguk',
  'KAP Anderson & Rekan',
  'KAP Lainnya',
]

// 11 format dokumen internal nyata lintas KAP (berbeda font, ukuran, margin, gaya tabel, dan tata letak).
export const FORMAT_BEBAN = [
  { id: 'bina-insani', no: 1, nama: 'Formal Klasik', kapAcuan: 'KAP Iskandar & Roni', ptContoh: 'PT Bina Insani Tour', font: 'helvetica', fontWord: 'Calibri', ukuran: 9.5, warna: '#0f5c35', warna2: '#f6e7a8', ringkas: 'Sans 9.5pt · tabel kotak penuh, header gelap, kotak total sorot kuning' },
  { id: 'fadilah', no: 2, nama: 'Kotak Periode Kanan', kapAcuan: 'KAP Amril Rishanwar', ptContoh: 'PT Fadilah Artha Wisata', font: 'helvetica', fontWord: 'Trebuchet MS', ukuran: 9, warna: '#1f5a4c', warna2: '#e6f1ee', ringkas: 'Sans 9pt · judul kiri + kotak periode kanan, tabel garis horizontal tipis' },
  { id: 'charis', no: 3, nama: 'Banner Total Gelap', kapAcuan: 'KAP Iskandar & Roni', ptContoh: 'PT Charis Berkah Abadi', font: 'helvetica', fontWord: 'Verdana', ukuran: 10, warna: '#1b4d3e', warna2: '#e7f0ec', ringkas: 'Sans 10pt · bilah aksen kiri, tabel zebra tanpa garis vertikal, banner total gelap' },
  { id: 'bintang-madani', no: 4, nama: 'Surat Bernomor Romawi', kapAcuan: 'KAP Amril Rishanwar', ptContoh: 'PT Bintang Madani Indonesia', font: 'times', fontWord: 'Georgia', ukuran: 10, warna: '#1d4f3f', warna2: '#eef4f1', ringkas: 'Serif 10pt · struktur I–III bernomor Romawi, header & footer tabel gelap' },
  { id: 'noorhana', no: 5, nama: 'HRIS 2-Kolom', kapAcuan: 'KAP Iskandar & Roni', ptContoh: 'PT Noor Hana Pertiwi', font: 'helvetica', fontWord: 'Tahoma', ukuran: 8.5, warna: '#264653', warna2: '#f0f4f5', ringkas: 'Sans 8.5pt padat · badge kanan atas, tabel 2 kolom berdampingan' },
  { id: 'delta-cipta', no: 6, nama: 'Rekap Multi-Tanggal', kapAcuan: 'KAP Iskandar & Roni', ptContoh: 'PT Delta Cipta Globalindo', font: 'helvetica', fontWord: 'Arial', ukuran: 8.5, warna: '#2d3a4b', warna2: '#eef1f5', ringkas: 'Sans 8.5pt · 1 halaman merangkum banyak tanggal dalam tabel bernomor' },
  { id: 'wardah', no: 7, nama: 'Surat Resmi Serif', kapAcuan: 'KAP Sinar Rajagukguk', ptContoh: 'PT Wardah', font: 'times', fontWord: 'Times New Roman', ukuran: 11, warna: '#5b2a6e', warna2: '#f5eef8', ringkas: 'Serif 11pt lega · gaya surat resmi tanpa kotak berat, kalimat pernyataan' },
  { id: 'sinar-cahaya', no: 8, nama: 'Minimalis Monokrom', kapAcuan: 'KAP Amril Rishanwar', ptContoh: 'PT Sinar Cahaya Madinah', font: 'helvetica', fontWord: 'Arial', ukuran: 9.5, warna: '#1f2937', warna2: '#f3f4f6', ringkas: 'Hitam-putih murni · tabel kotak tegas tanpa warna, terbilang tebal miring' },
  { id: 'catur', no: 9, nama: 'Slip Ringkas Serif', kapAcuan: 'KAP Widianto & Sumbogo', ptContoh: 'PT Cahaya Bukit Tursina', font: 'times', fontWord: 'Cambria', ukuran: 10.5, warna: '#3b3228', warna2: '#f5f2ed', ringkas: 'Serif 10.5pt · tabel polos tanpa bingkai, garis total ganda, 2 TTD' },
  { id: 'voucher', no: 10, nama: 'Bukti Kas Keluar (Voucher)', kapAcuan: 'KAP Joko Marsudi & Rekan', ptContoh: 'PT Menan Ekspresindo', font: 'courier', fontWord: 'Courier New', ukuran: 9, warna: '#1e3a5f', warna2: '#ebf1f7', ringkas: 'Monospace 9pt · bingkai ganda akuntansi, kotak BKK, 3 kolom TTD berkotak' },
  { id: 'ahmada', no: 11, nama: 'Daftar Bukti BKK Bulanan', kapAcuan: 'KAP Widianto & Sumbogo', ptContoh: 'PT Ahmada Berkah Utama', font: 'courier', fontWord: 'Consolas', ukuran: 8.5, warna: '#1f3b4d', warna2: '#edf2f5', ringkas: 'Monospace 8.5pt · rekap bulanan bernomor BKK/YYYY/MM/NNN' },
  { id: 'navy-eksekutif', no: 12, nama: 'Eksekutif Navy Modern', kapAcuan: 'KAP Anderson & Rekan', ptContoh: 'PT Contoh Eksekutif', font: 'helvetica', fontWord: 'Segoe UI', ukuran: 9.5, warna: '#1e3a8a', warna2: '#eff6ff', ringkas: 'Sans 9.5pt · aksen biru navy tegas, header bersih & total berbingkai' },
  { id: 'emerald-ringkas', no: 13, nama: 'Ringkas Hijau Emerald', kapAcuan: 'KAP Haryo & S Kristiadji', ptContoh: 'PT Contoh Emerald', font: 'helvetica', fontWord: 'Calibri', ukuran: 9, warna: '#047857', warna2: '#ecfdf5', ringkas: 'Sans 9pt · palet emerald segar, tabel rapi untuk payroll & operasional' },
  { id: 'maroon-korporat', no: 14, nama: 'Korporat Maroon Klasik', kapAcuan: 'KAP Sinar Rajagukguk', ptContoh: 'PT Contoh Maroon', font: 'times', fontWord: 'Georgia', ukuran: 10, warna: '#7f1d1d', warna2: '#fef2f2', ringkas: 'Serif 10pt · nuansa maroon formal untuk slip gaji & berita acara' },
  { id: 'slate-minimalis', no: 15, nama: 'Minimalis Abu Slate', kapAcuan: 'KAP Amril Rishanwar', ptContoh: 'PT Contoh Slate', font: 'helvetica', fontWord: 'Arial', ukuran: 9, warna: '#334155', warna2: '#f1f5f9', ringkas: 'Sans 9pt · abu slate netral, tata letak lega dan modern' },
  { id: 'teal-hr', no: 16, nama: 'HR Modern Teal', kapAcuan: 'KAP Iskandar & Roni', ptContoh: 'PT Contoh HR Teal', font: 'helvetica', fontWord: 'Tahoma', ukuran: 8.5, warna: '#0f766e', warna2: '#f0fdfa', ringkas: 'Sans 8.5pt padat · cocok untuk slip gaji bulanan & tunjangan' },
  { id: 'serif-dua-garis', no: 17, nama: 'Resmi Serif Dua Garis', kapAcuan: 'KAP Widianto & Sumbogo', ptContoh: 'PT Contoh Serif', font: 'times', fontWord: 'Times New Roman', ukuran: 10.5, warna: '#1c1917', warna2: '#f5f5f4', ringkas: 'Serif 10.5pt · gaya surat formal klasik tanpa warna mencolok' },
  { id: 'indigo-audit', no: 18, nama: 'Audit Indigo Terstruktur', kapAcuan: 'KAP Anderson & Rekan', ptContoh: 'PT Contoh Indigo', font: 'helvetica', fontWord: 'Verdana', ukuran: 9, warna: '#3730a3', warna2: '#eef2ff', ringkas: 'Sans 9pt · header indigo tegas dengan rincian mudah diverifikasi' },
  { id: 'mono-akuntansi', no: 19, nama: 'Formulir Akuntansi Mono', kapAcuan: 'KAP Joko Marsudi & Rekan', ptContoh: 'PT Contoh Akuntansi', font: 'courier', fontWord: 'Courier New', ukuran: 8.5, warna: '#27272a', warna2: '#f4f4f5', ringkas: 'Monospace 8.5pt · gaya formulir pembukuan padat siap arsip' },
  { id: 'amber-hangat', no: 20, nama: 'Klasik Coklat Hangat', kapAcuan: 'KAP Haryo & S Kristiadji', ptContoh: 'PT Contoh Klasik', font: 'times', fontWord: 'Cambria', ukuran: 10, warna: '#78350f', warna2: '#fffbeb', ringkas: 'Serif 10pt · aksen coklat hangat, rapi untuk slip & kwitansi internal' },
]

export const JENIS_DOKUMEN = [
  { id: 'slip-gaji', nama: 'Slip Gaji Karyawan' },
  { id: 'reimbursement', nama: 'Form Reimbursement' },
  { id: 'pengajuan-reimburse', nama: 'Form Pengajuan Reimbursement' },
  { id: 'spd', nama: 'Surat Tugas / Perjalanan Dinas' },
  { id: 'rekap-periode', nama: 'Rekap Multi-Tanggal (Per Bulan)' },
  { id: 'fee-agen', nama: 'Surat Pembayaran Fee Agen' },
  { id: 'bkk', nama: 'Bukti Kas/Bank Keluar (BKK)' },
  { id: 'invoice-vendor', nama: 'Invoice Vendor (Eksternal)' },
  { id: 'lewati', nama: 'Kosongkan / Lewati' },
]

// Kamus cepat rincian pembelian operasional (acuan dari sampel nyata PT di Database PT).
export const KAMUS_ITEM = {
  atk: {
    label: 'ATK & Perlengkapan Kantor',
    items: [
      { nama: 'Kertas HVS A4 70 gsm', satuan: 'rim', harga: 55_000 },
      { nama: 'Kertas HVS F4 70 gsm', satuan: 'rim', harga: 58_000 },
      { nama: 'Amplop Coklat Folio', satuan: 'pak', harga: 45_000 },
      { nama: 'Ordner Arsip Folio', satuan: 'pcs', harga: 35_000 },
      { nama: 'Map Snelhecter', satuan: 'pak', harga: 50_000 },
      { nama: 'Pulpen Hitam', satuan: 'box', harga: 45_000 },
      { nama: 'Tinta Printer Botol', satuan: 'botol', harga: 100_000 },
      { nama: 'Binder Clip', satuan: 'dus', harga: 15_000 },
      { nama: 'Staples & Isi Staples', satuan: 'set', harga: 25_000 },
      { nama: 'Lakban Bening 2 Inch', satuan: 'roll', harga: 15_000 },
    ],
  },
  pantry: {
    label: 'Pantry & Kebersihan Kantor',
    items: [
      { nama: 'Air Mineral 600 ml', satuan: 'dus', harga: 55_000 },
      { nama: 'Kopi Bubuk 200 g', satuan: 'pak', harga: 35_000 },
      { nama: 'Gula Pasir 1 kg', satuan: 'pak', harga: 18_000 },
      { nama: 'Teh Celup', satuan: 'kotak', harga: 15_000 },
      { nama: 'Tisu Wajah', satuan: 'pak', harga: 22_000 },
      { nama: 'Sabun Cuci & Pembersih Lantai', satuan: 'paket', harga: 38_000 },
      { nama: 'Kantong Sampah', satuan: 'pak', harga: 17_000 },
    ],
  },
  konsumsi: {
    label: 'Konsumsi Rapat / Tamu',
    items: [
      { nama: 'Nasi Kotak Rapat & Tamu', satuan: 'porsi', harga: 42_500 },
      { nama: 'Snack Box Rapat', satuan: 'box', harga: 20_000 },
      { nama: 'Minuman & Kopi Rapat', satuan: 'paket', harga: 150_000 },
    ],
  },
  cetak: {
    label: 'Percetakan & Promosi',
    items: [
      { nama: 'Cetak Banner Flexi', satuan: 'pcs', harga: 125_000 },
      { nama: 'Cetak Brosur A5 Full Color', satuan: 'lbr', harga: 2_500 },
      { nama: 'ID Card PVC & Lanyard', satuan: 'set', harga: 21_000 },
      { nama: 'Jasa Desain & Layout Promosi', satuan: 'paket', harga: 500_000 },
    ],
  },
  dinas: {
    label: 'Perjalanan Dinas & Operasional',
    items: [
      { nama: 'Transportasi / Tiket Perjalanan Dinas', satuan: 'paket', harga: 1_500_000 },
      { nama: 'Akomodasi / Penginapan Dinas', satuan: 'malam', harga: 600_000 },
      { nama: 'BBM, Tol & Parkir Operasional', satuan: 'paket', harga: 300_000 },
      { nama: 'Ongkos Kirim Dokumen & Perlengkapan', satuan: 'paket', harga: 250_000 },
    ],
  },
}

const BULAN_NAMA = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember']
const BULAN_SINGKAT = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nop', 'Des']
const BULAN_MAP = {
  jan: 1, feb: 2, mar: 3, apr: 4, mei: 5, may: 5, jun: 6,
  jul: 7, agu: 8, agt: 8, aug: 8, sep: 9, okt: 10, oct: 10,
  nop: 11, nov: 11, des: 12, dec: 12,
}

// "36.851.000,00" atau "36,851,000" → 36851000
export function parseNominalId(teks) {
  const s = String(teks ?? '').trim().replace(/^Rp\.?\s*/i, '').replace(/,-$/, '')
  if (!s || s === '-') return 0
  // Format Indonesia: titik ribuan, koma desimal (",00")
  if (/^-?\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(s)) {
    return Math.round(Number(s.replace(/\./g, '').replace(',', '.'))) || 0
  }
  // Format desimal koma tanpa ribuan ("500,00")
  if (/^-?\d+,\d{1,2}$/.test(s)) {
    return Math.round(Number(s.replace(',', '.'))) || 0
  }
  // Format Inggris: koma ribuan, titik desimal
  if (/^-?\d{1,3}(,\d{3})+(\.\d{1,2})?$/.test(s)) {
    return Math.round(Number(s.replace(/,/g, ''))) || 0
  }
  const n = Number(s.replace(/[^\d.-]/g, ''))
  return Number.isFinite(n) ? Math.round(n) : 0
}

// "08 Jan 2025" / "05 Nop 2025" / "2025-01-08" / "08/01/2025" → "08/01/2025"
export function normalTanggal(teks) {
  if (teks instanceof Date && !Number.isNaN(teks.getTime())) {
    const d = String(teks.getDate()).padStart(2, '0')
    const m = String(teks.getMonth() + 1).padStart(2, '0')
    return `${d}/${m}/${teks.getFullYear()}`
  }
  const s = String(teks || '').trim()
  let m = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/)
  if (m) return `${m[1].padStart(2, '0')}/${m[2].padStart(2, '0')}/${m[3]}`
  m = s.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (m) return `${m[3]}/${m[2]}/${m[1]}`
  m = s.match(/^(\d{1,2})\s+([A-Za-z]{3,})\s+(\d{4})$/)
  if (m) {
    const bln = BULAN_MAP[m[2].slice(0, 3).toLowerCase()]
    if (bln) return `${m[1].padStart(2, '0')}/${String(bln).padStart(2, '0')}/${m[3]}`
  }
  return ''
}

export const bulanDariTgl = tgl => {
  const m = String(tgl || '').match(/^\d{2}\/(\d{2})\/(\d{4})$/)
  return m ? { bulan: +m[1], tahun: +m[2], nama: BULAN_NAMA[+m[1] - 1] || '', singkat: BULAN_SINGKAT[+m[1] - 1] || '' } : null
}

// Normalisasi nama pos untuk pencocokan fuzzy (mis. "Beban Oprasional" ↔ "Beban Operasional").
export function kunciPos(nama) {
  return String(nama || '')
    .toLowerCase()
    .replace(/\boprasional\b/g, 'operasional')
    .replace(/&/g, ' dan ')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\bbeban\b/g, '')
    .trim()
}

// Deteksi jenis dokumen bawaan per pos. Sewa & Penyusutan bawaannya dikosongkan ('lewati').
export function deteksiJenisPos(namaPos) {
  const s = String(namaPos || '').toLowerCase()
  if (/\b(sewa|penyusutan|depresiasi|amortisasi)\b/.test(s)) return 'lewati'
  if (/\b(gaji|tunjangan|payroll|upah|thr|bonus)\b/.test(s)) return 'slip-gaji'
  if (/\b(air|listrik|internet|wifi|telepon|telpon|utilitas|pdam|pln|pulsa|ipkl)\b/.test(s)) return 'pengajuan-reimburse'
  if (/\b(dinas|perjalanan)\b/.test(s)) return 'spd'
  if (/\b(fee\s*agen|komisi\s*agen|ujroh)\b/.test(s)) return 'fee-agen'
  return 'reimbursement'
}

// Kategori label singkat untuk Form Pengajuan Reimbursement.
export function kategoriPos(namaPos) {
  const s = String(namaPos || '').toLowerCase()
  if (/\b(air|listrik|internet|wifi|telepon|utilitas|pdam|pln)\b/.test(s)) return 'Utilitas'
  if (/\b(gaji|tunjangan|payroll)\b/.test(s)) return 'Gaji & Tunjangan'
  if (/\b(dinas|perjalanan)\b/.test(s)) return 'Perjalanan Dinas'
  if (/\b(atk|alat tulis)\b/.test(s)) return 'ATK'
  if (/\b(iklan|promosi|pemasaran|marketing)\b/.test(s)) return 'Pemasaran'
  return 'Operasional'
}

// Parse Buku Besar - Rinci (format Accurate PDF teks).
// Mengambil semua akun Beban (kode 6xxx / 52xx / 53xx atau tipe "Beban"), mengecualikan COGS/HPP & Beban Pajak.
const BUKAN_BEBAN_USAHA = /\b(beban pokok|cogs|harga pokok|beban pajak|pajak kini|pajak penghasilan|pph)\b/i
export function parseBukuBesarAccurate(teks) {
  const lines = String(teks || '').split(/\r?\n/).map(l => l.trim()).filter(Boolean)
  let namaPt = '', tahun = ''
  for (const l of lines.slice(0, 12)) {
    if (!namaPt && /^PT\.?\s+/i.test(l)) namaPt = l
    const mt = l.match(/Dari\s+\d{1,2}\s+\w+\s+(\d{4})/i)
    if (mt) tahun = mt[1]
  }
  const akun = []
  const jurnalKas = new Set(), jurnalBank = new Set()
  const bankNamaMap = {}
  let aktif = null, aktifKasBank = '', aktifBankLabel = ''
  // Header akun Accurate: "6203.01 Beban Gaji dan Tunjangan Beban 0,00 Dr" (kadang ada ",00" terlipat dari subtotal akun sebelumnya)
  const rxAkun = /^(\d{3,5}(?:[.-]\d{1,4})*)\s+(.+?)\s+(Kas\/Bank|Piutang|Persediaan|Aset(?:\s+\w+)*|Harta|Utang|Kewajiban|Ekuitas|Modal|Pendapatan(?:\s+\w+)*|Harga Pokok(?:\s+\w+)*|Beban(?:\s+\w+)*)\s+[\d.,-]+\s*(?:Dr|Cr)?(?:\s*,\d{1,2})?$/i
  // Baris mutasi: "08 Jan 2025 Bukti Jurnal 1004 Bukti Jurnal 36.851.000,00 0,00 (Dr) 36.851.000,00"
  const rxBaris = /^(\d{1,2}\s+[A-Za-z]{3,}\s+\d{4})\s+(Bukti Jurnal|Jurnal Umum|Pembayaran|Penerimaan|Faktur|Kas|Bank|Memo|Lainnya|[A-Za-z ]+?)\s+(\d[\w/-]*)\s+(.*?)\s+([\d.,]+)\s+([\d.,]+)\s+\((Dr|Cr)\)\s+([\d.,-]+)$/i

  for (const l of lines) {
    if (/^(ACCURATE|Cetak di|\(\d+\)$|Tanggal Sumber|Buku Besar|Dari \d)/i.test(l)) continue
    const ma = l.match(rxAkun)
    if (ma) {
      const [, kode, nama, tipe] = ma
      const isBeban = (/^beban/i.test(tipe) || /^6\d{2,}/.test(kode)) && !BUKAN_BEBAN_USAHA.test(nama)
      aktif = isBeban ? { kode: kode.trim(), nama: nama.trim(), rows: [] } : null
      if (/^kas\/bank$/i.test(tipe)) {
        aktifKasBank = /\bbank\b/i.test(nama) ? 'bank' : /\bkas\b/i.test(nama) ? 'kas' : ''
        aktifBankLabel = aktifKasBank === 'bank' ? rapikanNamaBank(nama) : ''
      } else {
        aktifKasBank = ''
        aktifBankLabel = ''
      }
      if (aktif) akun.push(aktif)
      continue
    }
    if (!aktif && !aktifKasBank) continue
    const mb = l.match(rxBaris)
    if (mb) {
      const [, tglRaw, , noJurnal, ket, debRaw, kreRaw] = mb
      const tgl = normalTanggal(tglRaw)
      const debit = parseNominalId(debRaw)
      const kredit = parseNominalId(kreRaw)
      if (aktifKasBank && tgl && kredit > 0) {
        const kunci = `${tgl}|${noJurnal.trim()}`
        if (aktifKasBank === 'bank') {
          jurnalBank.add(kunci)
          if (aktifBankLabel) bankNamaMap[kunci] = aktifBankLabel
        } else {
          jurnalKas.add(kunci)
        }
      }
      if (aktif) {
        const nominal = debit - kredit
        if (tgl && nominal !== 0) {
          if (!tahun) tahun = tgl.slice(-4)
          aktif.rows.push({ tgl, noJurnal: noJurnal.trim(), ket: (ket || 'Bukti Jurnal').trim(), debit, kredit, nominal })
        }
      }
    }
  }
  return {
    namaPt,
    tahun: tahun || String(new Date().getFullYear()),
    akun: akun.filter(a => a.rows.length > 0),
    metaKasBank: { kas: [...jurnalKas], bank: [...jurnalBank], bankNama: bankNamaMap },
  }
}

// Rapikan label nama bank dari hasil deteksi Rekening Koran, nama berkas, atau nama akun Buku Besar.
const POLA_BANK = [
  [/\b(bca\s*syariah)\b/i, 'BCA Syariah'],
  [/\b(bca|bank\s*central\s*asia)\b/i, 'BCA'],
  [/\b(bsi|bank\s*syariah\s*indonesia|syariah\s*indonesia)\b/i, 'BSI'],
  [/\b(mandiri|kopra)\b/i, 'Mandiri'],
  [/\b(bri|bank\s*rakyat\s*indonesia)\b/i, 'BRI'],
  [/\b(bni|bank\s*negara\s*indonesia)\b/i, 'BNI'],
  [/\b(cimb|niaga)\b/i, 'CIMB Niaga'],
  [/\b(danamon)\b/i, 'Danamon'],
  [/\b(permata)\b/i, 'Permata'],
  [/\b(btn|tabungan\s*negara)\b/i, 'BTN'],
  [/\b(muamalat)\b/i, 'Muamalat'],
  [/\b(mega)\b/i, 'Bank Mega'],
  [/\b(ocbc|nisp)\b/i, 'OCBC'],
  [/\b(panin)\b/i, 'Panin'],
  [/\b(bjb)\b/i, 'BJB'],
  [/\b(bank\s*dki|\bdki\b)\b/i, 'Bank DKI'],
  [/\b(uob)\b/i, 'UOB'],
  [/\b(maybank)\b/i, 'Maybank'],
  [/\b(btpn|jenius|smbc)\b/i, 'BTPN'],
  [/\b(seabank)\b/i, 'SeaBank'],
]
export function rapikanNamaBank(raw) {
  const s = String(raw || '').trim()
  if (!s || /^umum$/i.test(s)) return ''
  const norm = s.replace(/[_\-./]+/g, ' ')
  for (const [rx, label] of POLA_BANK) {
    if (rx.test(norm)) return label
  }
  const bersih = s.replace(/^bank\s+/i, '').replace(/\s+/g, ' ').trim()
  return bersih || ''
}

// Deteksi metode pembayaran beserta nama bank: { metode: 'transfer' | 'tunai' | '', bank: string }.
// Bila tidak ada data pembanding, mengembalikan { metode: '', bank: '' } (tidak asal coret).
export function deteksiMetodeDetail(item, { hasilRk = null, metaKasBank = null } = {}) {
  const rkRows = [
    ...(hasilRk?.beban?.rows || []),
    ...(hasilRk?.hpp?.rows || []),
    ...(hasilRk?.semua || []).filter(r => r.arah === 'D'),
    ...(hasilRk?.trx || []).filter(r => r.arah === 'D'),
  ]
  const adaRk = rkRows.length > 0
  if (adaRk) {
    const bankPerKunci = new Map()
    for (const r of rkRows) {
      const k = `${normalTanggal(r.tgl)}|${Math.round(Number(r.nominal) || 0)}`
      const nb = rapikanNamaBank(r.bank || r.sumber || '')
      if (!bankPerKunci.has(k) || (!bankPerKunci.get(k) && nb)) bankPerKunci.set(k, nb)
    }
    const kUtama = `${item.tgl}|${Math.round(Number(item.nominal) || 0)}`
    if (bankPerKunci.has(kUtama)) return { metode: 'transfer', bank: bankPerKunci.get(kUtama) || 'Bank (RK)' }
    for (const b of (item.rincianBaris || [])) {
      const kb = `${b.tgl}|${Math.round(Number(b.nominal) || 0)}`
      if (bankPerKunci.has(kb)) return { metode: 'transfer', bank: bankPerKunci.get(kb) || 'Bank (RK)' }
    }
  }
  if (metaKasBank) {
    const setBank = new Set(metaKasBank.bank || [])
    const setKas = new Set(metaKasBank.kas || [])
    const bankNama = metaKasBank.bankNama || {}
    let adaBank = false, adaKas = false, namaBankGl = ''
    const cekList = item.rincianBaris?.length ? item.rincianBaris : [{ tgl: item.tgl, noJurnal: item.noJurnal }]
    for (const b of cekList) {
      for (const nj of String(b.noJurnal || '').split(/,\s*/).filter(Boolean)) {
        const k = `${b.tgl}|${nj}`
        if (setBank.has(k)) {
          adaBank = true
          if (!namaBankGl && bankNama[k]) namaBankGl = bankNama[k]
        }
        if (setKas.has(k)) adaKas = true
      }
    }
    if (adaBank) return { metode: 'transfer', bank: namaBankGl || 'Bank (Buku Besar)' }
    if (adaKas) return { metode: 'tunai', bank: '' }
  }
  if (adaRk) return { metode: 'tunai', bank: '' }
  return { metode: '', bank: '' }
}

// Deteksi metode pembayaran ('transfer' | 'tunai' | '') — pembungkus ringkas dari deteksiMetodeDetail.
export function deteksiMetodeBayar(item, opsi = {}) {
  return deteksiMetodeDetail(item, opsi).metode
}

// Parse Laba/Rugi (Standar) format Accurate PDF teks → daftar pos Beban Usaha & nominalnya.
export function parseLabaRugiAccurate(teks) {
  const lines = String(teks || '').split(/\r?\n/).map(l => l.trim()).filter(Boolean)
  let namaPt = '', inBeban = false
  const pos = []
  const HEADER_SKIP = /^(beban operasi|beban usaha|beban administrasi dan umum|beban penjualan|beban operasional dan umum)$/i
  const STOP_RX = /^(jumlah beban operasi|pendapatan operasi|laba operasi|pendapatan dan beban lain|pendapatan lain)/i

  for (const l of lines) {
    if (!namaPt && /^PT\.?\s+/i.test(l)) namaPt = l
    if (/^Beban Operasi\b/i.test(l)) { inBeban = true; continue }
    if (!inBeban) continue
    if (STOP_RX.test(l)) break
    const m = l.match(/^(.+?)\s+(-?[\d.]+,\d{2})$/)
    if (!m) continue
    const nama = m[1].trim()
    const nominal = parseNominalId(m[2])
    if (HEADER_SKIP.test(nama) || !nominal) continue
    pos.push({ nama, nominal })
  }
  return { namaPt, pos }
}

// Parse Excel Daftar Beban (sheet "Daftar Beban" 6 kolom, atau sheet "Buku Besar" generik).
export function parseExcelDaftarBeban(sheets) {
  const perAkun = new Map()
  const namaSheetDaftar = sheets.find(s => /daftar beban/i.test(s.nama))
  const target = namaSheetDaftar || sheets.find(s => /buku besar|rincian|beban/i.test(s.nama)) || sheets[0]
  if (!target?.rows?.length) return { namaPt: '', tahun: '', akun: [] }

  // Cari baris header
  let hi = 0
  for (let i = 0; i < Math.min(10, target.rows.length); i++) {
    const joined = target.rows[i].map(c => String(c || '').toLowerCase()).join('|')
    if (joined.includes('tanggal') && (joined.includes('jumlah') || joined.includes('debit') || joined.includes('nominal'))) {
      hi = i; break
    }
  }
  const hdr = target.rows[hi].map(c => String(c || '').toLowerCase().trim())
  const iTgl = hdr.findIndex(h => h.includes('tanggal') || h === 'tgl')
  const iJur = hdr.findIndex(h => h.includes('jurnal') || h.includes('bukti') || h.includes('ref'))
  const iKode = hdr.findIndex(h => h.includes('kode'))
  const iNama = hdr.findIndex(h => h.includes('nama akun') || h.includes('pos') || h.includes('akun') || h.includes('kategori'))
  const iKet = hdr.findIndex(h => h.includes('keterangan') || h.includes('uraian') || h.includes('remark'))
  const iJml = hdr.findIndex(h => h.includes('jumlah') || h.includes('nominal') || h.includes('debit'))
  if (iTgl < 0 || iJml < 0) return { namaPt: '', tahun: '', akun: [] }

  let tahun = ''
  for (const r of target.rows.slice(hi + 1)) {
    const tgl = normalTanggal(r[iTgl])
    const nominal = typeof r[iJml] === 'number' ? Math.round(r[iJml]) : parseNominalId(r[iJml])
    if (!tgl || !nominal) continue
    if (!tahun) tahun = tgl.slice(-4)
    const kode = iKode >= 0 ? String(r[iKode] || '').trim() : ''
    const nama = (iNama >= 0 ? String(r[iNama] || '').trim() : '') || 'Beban Operasional'
    if (BUKAN_BEBAN_USAHA.test(nama)) continue
    const k = `${kode}|${nama}`
    if (!perAkun.has(k)) perAkun.set(k, { kode, nama, rows: [] })
    perAkun.get(k).rows.push({
      tgl,
      noJurnal: iJur >= 0 ? String(r[iJur] || '').trim() : '',
      ket: (iKet >= 0 ? String(r[iKet] || '').trim() : '') || 'Bukti Jurnal',
      debit: nominal > 0 ? nominal : 0,
      kredit: nominal < 0 ? -nominal : 0,
      nominal,
    })
  }
  return { namaPt: '', tahun: tahun || String(new Date().getFullYear()), akun: [...perAkun.values()] }
}

// Ambil transaksi beban dari hasil Tab 1 (Rekening Koran) bila pengguna tidak punya Buku Besar.
export function bebanDariRekeningKoran(hasilRk) {
  const rows = hasilRk?.beban?.rows || []
  if (!rows.length) return { namaPt: '', tahun: '', akun: [] }
  const perPos = new Map()
  let tahun = ''
  for (const r of rows) {
    const tgl = normalTanggal(r.tgl)
    if (!tgl || !r.nominal) continue
    if (!tahun) tahun = tgl.slice(-4)
    const ket = String(r.ket || '')
    const kl = ket.toLowerCase()
    let nama = 'Beban Operasional'
    if (/\b(gaji|payroll|salary|thr|tunjangan)\b/.test(kl)) nama = 'Beban Gaji dan Tunjangan'
    else if (/\b(pln|listrik|pdam|air|indihome|biznet|wifi|internet|telkom|pulsa)\b/.test(kl)) nama = 'Beban Air, Listrik & Internet'
    else if (/\b(sewa|rent)\b/.test(kl)) nama = 'Beban Sewa'
    else if (/\b(dinas|hotel|tiket|pesawat|bensin|tol|parkir)\b/.test(kl)) nama = 'Beban Perjalanan Dinas'
    else if (/\b(atk|kertas|tinta|fotocopy|print)\b/.test(kl)) nama = 'Beban ATK'
    else if (/\b(iklan|ads|meta|google|banner|brosur|promosi)\b/.test(kl)) nama = 'Beban Iklan & Promosi'
    if (!perPos.has(nama)) perPos.set(nama, { kode: '', nama, rows: [] })
    perPos.get(nama).rows.push({ tgl, noJurnal: r.bank || '', ket, debit: r.nominal, kredit: 0, nominal: r.nominal })
  }
  return { namaPt: '', tahun: tahun || String(new Date().getFullYear()), akun: [...perPos.values()] }
}

// Rekonsiliasi Laporan Keuangan (Laba Rugi) vs Buku Besar per pos.
export function susunRekonsiliasi(akunList, lrPosList = []) {
  const lrMap = new Map()
  for (const p of lrPosList || []) lrMap.set(kunciPos(p.nama), p)
  const dipakai = new Set()
  const rows = []
  for (const a of akunList || []) {
    const bukuBesar = a.rows.reduce((s, r) => s + r.nominal, 0)
    const kp = kunciPos(a.nama)
    const cocok = lrMap.get(kp) || [...lrMap.entries()].find(([k]) => k && (k.includes(kp) || kp.includes(k)))?.[1]
    if (cocok) dipakai.add(kunciPos(cocok.nama))
    const lapkeu = cocok ? cocok.nominal : bukuBesar
    const selisih = lapkeu - bukuBesar
    rows.push({
      kode: a.kode || '',
      nama: a.nama,
      lapkeu,
      bukuBesar,
      selisih,
      status: selisih === 0 ? 'SESUAI' : 'SELISIH',
      adaDiLr: Boolean(cocok),
    })
  }
  // Pos ada di Laba Rugi tetapi belum ada mutasi di Buku Besar
  for (const p of lrPosList || []) {
    if (dipakai.has(kunciPos(p.nama))) continue
    rows.push({ kode: '', nama: p.nama, lapkeu: p.nominal, bukuBesar: 0, selisih: p.nominal, status: 'BELUM ADA RINCIAN', adaDiLr: true })
  }
  const totalLapkeu = rows.reduce((s, r) => s + r.lapkeu, 0)
  const totalBukuBesar = rows.reduce((s, r) => s + r.bukuBesar, 0)
  return { rows, totalLapkeu, totalBukuBesar, totalSelisih: totalLapkeu - totalBukuBesar }
}

// Gabung baris bertanggal sama dalam satu pos → satu item per tanggal, urut kronologis.
export function gabungPerTanggal(rows, { gabung = true, namaPos = '' } = {}) {
  const urut = [...(rows || [])].sort((a, b) => (keIso(a.tgl) || a.tgl).localeCompare(keIso(b.tgl) || b.tgl))
  if (!gabung) {
    return urut.map((r, i) => ({
      id: `${r.tgl}|${r.noJurnal || ''}|${r.nominal}|${i}`,
      tgl: r.tgl,
      noJurnal: r.noJurnal || '',
      ket: r.ket && !/^bukti jurnal$/i.test(r.ket) ? r.ket : namaPos || 'Operasional',
      nominal: r.nominal,
      jumlahBaris: 1,
      rincianBaris: [r],
    }))
  }
  const per = new Map()
  for (const r of urut) {
    if (!per.has(r.tgl)) per.set(r.tgl, [])
    per.get(r.tgl).push(r)
  }
  return [...per.entries()].map(([tgl, list]) => {
    const nominal = list.reduce((s, x) => s + x.nominal, 0)
    const noJurnal = [...new Set(list.map(x => x.noJurnal).filter(Boolean))].join(', ')
    const ketUnik = [...new Set(list.map(x => x.ket).filter(k => k && !/^bukti jurnal$/i.test(k)))]
    const ket = ketUnik.length ? ketUnik.join(', ') : (namaPos || 'Operasional')
    return { id: `${tgl}|${nominal}|${list.length}`, tgl, noJurnal, ket, nominal, jumlahBaris: list.length, rincianBaris: list }
  })
}

// Tahap 2: Filter transaksi per pos — utamakan nominal terbesar (jika sama, urut dari awal tahun) hingga mencapai >= targetPersen (55%), atau 100%.
// manual: { [item.id]: true | false } untuk timpa pilihan otomatis per baris.
export function saringBeban(items, { mode = '55', targetPersen = 55, manual = {} } = {}) {
  const daftar = items || []
  const totalPos = daftar.reduce((s, x) => s + x.nominal, 0)
  const ambang = Math.round(totalPos * (Math.max(1, Math.min(100, Number(targetPersen) || 55)) / 100))
  const terpilihId = new Set()

  if (mode === '100') {
    for (const x of daftar) terpilihId.add(x.id)
  } else {
    // Urutkan nominal terbesar dulu, lalu tanggal paling awal (awal tahun); berhenti tepat saat kumulatif >= ambang (>55% sedikit).
    const urutBesar = [...daftar].sort((a, b) => b.nominal - a.nominal || (keIso(a.tgl) || '').localeCompare(keIso(b.tgl) || ''))
    let kum = 0
    for (const x of urutBesar) {
      if (kum >= ambang) break
      terpilihId.add(x.id)
      kum += x.nominal
    }
  }
  // Terapkan centang manual
  for (const x of daftar) {
    if (manual[x.id] === true) terpilihId.add(x.id)
    else if (manual[x.id] === false) terpilihId.delete(x.id)
  }

  const terpilih = daftar.filter(x => terpilihId.has(x.id))
  const sisa = daftar.filter(x => !terpilihId.has(x.id))
  const totalTerpilih = terpilih.reduce((s, x) => s + x.nominal, 0)
  const totalSisa = sisa.reduce((s, x) => s + x.nominal, 0)
  return {
    semua: daftar,
    terpilih,
    sisa,
    terpilihId,
    totalPos,
    totalTerpilih,
    totalSisa,
    persenTerpilih: totalPos > 0 ? (totalTerpilih / totalPos) * 100 : 0,
    persenSisa: totalPos > 0 ? (totalSisa / totalPos) * 100 : 0,
  }
}

// Serial tanggal Excel (dd/mm/yyyy)
const serialExcel = tgl => {
  const [d, m, y] = String(tgl || '').split('/').map(Number)
  return y ? (Date.UTC(y, m - 1, d) - Date.UTC(1899, 11, 30)) / 86400000 : null
}

// Ekspor Excel Tahap 1 (100%): 3 sheet — "Beban dan Rincian", "Rekap", "Daftar Beban" (plus penanda Sampling Ya/Tidak).
export function xlsxDaftarBeban({ namaPt = '', tahun = '', sumber = 'Buku Besar - Rinci', rekonsiliasi, posList = [] }) {
  const rekon = rekonsiliasi || susunRekonsiliasi(posList)

  // Sheet 1: "Beban dan Rincian"
  const s1 = []
  s1.push([{ v: 'Beban Administrasi dan Umum :', s: 1 }, '', '', '', '', { v: 'Buku Besar', s: 1 }, { v: 'Selisih', s: 1 }, { v: 'Keterangan', s: 1 }])
  for (const r of rekon.rows) {
    s1.push([r.nama, '', '', { v: r.lapkeu, s: 3 }, '', { v: r.bukuBesar, s: 3 }, { v: r.selisih, s: 3 }, r.status])
  }
  s1.push([])
  s1.push(['', { v: 'Total Beban Usaha', s: 1 }, '', { v: rekon.totalLapkeu, s: 4 }, '', { v: rekon.totalBukuBesar, s: 4 }, { v: rekon.totalSelisih, s: 4 }, { v: rekon.totalSelisih === 0 ? 'SESUAI' : 'SELISIH', s: 1 }])
  s1.push(['', '', '', '', '', `Sumber: ${sumber}`])
  s1.push([{ v: 'Daftar Rincian Beban per Pos dan Bulan', s: 1 }])
  s1.push([])

  // Susun blok per pos bersebelahan (tiap pos = 4 kolom + 1 kolom jeda)
  const kolomPos = posList.map(p => {
    const baris = []
    baris.push([{ v: p.nama, s: 1 }, '', '', ''])
    baris.push([{ v: 'Tanggal', s: 1 }, { v: 'No. Jurnal', s: 1 }, { v: 'Keterangan', s: 1 }, { v: 'Jumlah (Rp)', s: 1 }])
    const perBln = new Map()
    for (const r of [...(p.rows || [])].sort((a, b) => (keIso(a.tgl) || '').localeCompare(keIso(b.tgl) || ''))) {
      const b = bulanDariTgl(r.tgl)?.bulan || 0
      if (!perBln.has(b)) perBln.set(b, [])
      perBln.get(b).push(r)
    }
    let grand = 0
    for (const [b, list] of [...perBln.entries()].sort((x, y) => x[0] - y[0])) {
      baris.push([{ v: BULAN_NAMA[b - 1] || 'Lainnya', s: 1 }, '', '', ''])
      let sub = 0
      for (const r of list) {
        const ser = serialExcel(r.tgl)
        baris.push([ser != null ? { v: ser, s: 2 } : r.tgl, r.noJurnal || '', r.ket || '', { v: r.nominal, s: 3 }])
        sub += r.nominal
      }
      grand += sub
      baris.push([{ v: `Total ${BULAN_NAMA[b - 1] || 'Lainnya'}`, s: 1 }, '', '', { v: sub, s: 4 }])
      baris.push(['', '', '', ''])
    }
    baris.push([{ v: `TOTAL ${p.nama}`, s: 1 }, '', '', { v: grand, s: 4 }])
    return baris
  })
  const maxBaris = Math.max(0, ...kolomPos.map(k => k.length))
  for (let i = 0; i < maxBaris; i++) {
    const row = []
    kolomPos.forEach((k, idx) => {
      if (idx > 0) row.push('')
      const sel = k[i] || ['', '', '', '']
      row.push(...sel)
    })
    s1.push(row)
  }
  const lebar1 = []
  posList.forEach((_, idx) => {
    if (idx > 0) lebar1.push(3)
    lebar1.push(13, 12, 22, 16)
  })

  // Sheet 2: "Rekap" (matriks 12 bulan × pos)
  const s2 = [
    [{ v: namaPt || 'Rekap Beban Usaha', s: 1 }],
    [{ v: `Rekap Beban 1 Januari - 31 Desember ${tahun || ''} (Rp)`.trim() }],
    [{ v: `Sumber: ${sumber}` }],
    [],
    [{ v: 'Bulan', s: 1 }, ...posList.map(p => ({ v: p.nama, s: 1 })), { v: 'Total', s: 1 }],
    [{ v: 'Kode', s: 1 }, ...posList.map(p => p.kode || ''), ''],
  ]
  const totalKol = posList.map(() => 0)
  for (let b = 1; b <= 12; b++) {
    let rowTot = 0
    const vals = posList.map((p, idx) => {
      const v = (p.rows || []).filter(r => bulanDariTgl(r.tgl)?.bulan === b).reduce((sum, r) => sum + r.nominal, 0)
      totalKol[idx] += v
      rowTot += v
      return { v, s: 3 }
    })
    s2.push([BULAN_SINGKAT[b - 1], ...vals, { v: rowTot, s: 4 }])
  }
  const grandTotal = totalKol.reduce((a, b) => a + b, 0)
  s2.push([{ v: 'TOTAL', s: 1 }, ...totalKol.map(v => ({ v, s: 4 })), { v: grandTotal, s: 4 }])
  const lebar2 = [10, ...posList.map(() => 18), 18]

  // Sheet 3: "Daftar Beban" (tabel datar 7 kolom termasuk status Sampling)
  const s3 = [[
    { v: 'Tanggal', s: 1 }, { v: 'No. Jurnal', s: 1 }, { v: 'Kode Akun', s: 1 },
    { v: 'Nama Akun', s: 1 }, { v: 'Keterangan', s: 1 }, { v: 'Jumlah (Rp)', s: 1 }, { v: 'Sampling', s: 1 },
  ]]
  for (const p of posList) {
    const tglTerpilih = new Set((p.terpilih || []).map(x => x.tgl))
    const barisTerpilih = new Set()
    for (const x of (p.terpilih || [])) {
      for (const b of (x.rincianBaris || [])) barisTerpilih.add(`${b.tgl}|${b.noJurnal || ''}|${b.nominal}`)
    }
    for (const r of [...(p.rows || [])].sort((a, b) => (keIso(a.tgl) || '').localeCompare(keIso(b.tgl) || ''))) {
      const ser = serialExcel(r.tgl)
      const cocok = barisTerpilih.size > 0
        ? barisTerpilih.has(`${r.tgl}|${r.noJurnal || ''}|${r.nominal}`)
        : tglTerpilih.has(r.tgl)
      const masuk = p.jenis === 'lewati' ? 'Lewati' : (cocok ? 'Ya' : 'Tidak')
      s3.push([ser != null ? { v: ser, s: 2 } : r.tgl, r.noJurnal || '', p.kode || '', p.nama, r.ket || '', { v: r.nominal, s: 3 }, masuk])
    }
  }
  const lebar3 = [13, 12, 12, 28, 28, 16, 11]

  return xlsxDariLembar([
    { nama: 'Beban dan Rincian', baris: s1, lebar: lebar1.length ? lebar1 : [28, 12, 12, 16, 3, 16, 14, 14], beku: 12 },
    { nama: 'Rekap', baris: s2, lebar: lebar2, beku: 6 },
    { nama: 'Daftar Beban', baris: s3, lebar: lebar3, beku: 1 },
  ])
}

// Pencatatan pemakaian format per KAP & PT (agar dua PT di KAP yang sama tidak kembar).
const KUNCI_SIMPAN = 'radar-sampling-beban-format-v1'
export function pemakaianAwal() {
  return {
    'bina-insani': [{ pt: 'PT Bina Insani Tour', kap: 'KAP Iskandar & Roni' }],
    'fadilah': [{ pt: 'PT Fadilah Artha Wisata', kap: 'KAP Amril Rishanwar' }],
    'charis': [{ pt: 'PT Charis Berkah Abadi', kap: 'KAP Iskandar & Roni' }],
    'bintang-madani': [{ pt: 'PT Bintang Madani Indonesia', kap: 'KAP Amril Rishanwar' }],
    'noorhana': [{ pt: 'PT Noor Hana Pertiwi', kap: 'KAP Iskandar & Roni' }],
    'delta-cipta': [{ pt: 'PT Delta Cipta Globalindo', kap: 'KAP Iskandar & Roni' }],
    'wardah': [{ pt: 'PT Wardah', kap: 'KAP Sinar Rajagukguk' }],
    'sinar-cahaya': [{ pt: 'PT Sinar Cahaya Madinah', kap: 'KAP Amril Rishanwar' }],
    'catur': [{ pt: 'PT Cahaya Bukit Tursina', kap: 'KAP Widianto & Sumbogo' }],
    'voucher': [{ pt: 'PT Menan Ekspresindo', kap: 'KAP Joko Marsudi & Rekan' }],
    'ahmada': [{ pt: 'PT Ahmada Berkah Utama', kap: 'KAP Widianto & Sumbogo' }],
  }
}

export function muatPemakaianFormat(storage = typeof localStorage !== 'undefined' ? localStorage : null) {
  const dasar = pemakaianAwal()
  if (!storage) return dasar
  try {
    const raw = storage.getItem(KUNCI_SIMPAN)
    if (!raw) return dasar
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') return dasar
    for (const f of FORMAT_BEBAN) {
      if (!Array.isArray(parsed[f.id])) parsed[f.id] = dasar[f.id] || []
    }
    return parsed
  } catch {
    return dasar
  }
}

export function simpanPemakaianFormat(data, storage = typeof localStorage !== 'undefined' ? localStorage : null) {
  if (!storage) return
  try { storage.setItem(KUNCI_SIMPAN, JSON.stringify(data)) } catch {}
}

export function catatPemakaianFormat(pemakaian, formatId, namaPt, kap) {
  const pt = String(namaPt || '').trim()
  const k = String(kap || '').trim()
  if (!pt || !formatId) return pemakaian
  const salin = { ...pemakaian }
  const daftar = [...(salin[formatId] || [])]
  const sama = daftar.some(x => x.pt.toLowerCase() === pt.toLowerCase() && x.kap.toLowerCase() === k.toLowerCase())
  if (!sama) daftar.push({ pt, kap: k })
  salin[formatId] = daftar
  return salin
}

export function hapusPemakaianFormat(pemakaian, formatId, pt, kap) {
  const salin = { ...pemakaian }
  salin[formatId] = (salin[formatId] || []).filter(x => !(x.pt === pt && x.kap === kap))
  return salin
}

export function cekBentrokKap(pemakaian, formatId, kap, namaPtSekarang = '') {
  const k = String(kap || '').trim().toLowerCase()
  const cur = String(namaPtSekarang || '').trim().toLowerCase()
  if (!k) return []
  return (pemakaian?.[formatId] || []).filter(x => x.kap.toLowerCase() === k && (!cur || x.pt.toLowerCase() !== cur))
}

export function pilihFormatBelumDipakai(pemakaian, kap, namaPtSekarang = '') {
  const calon = FORMAT_BEBAN.find(f => cekBentrokKap(pemakaian, f.id, kap, namaPtSekarang).length === 0)
  return (calon || FORMAT_BEBAN[0]).id
}

// Validasi anti-kesalahan sebelum cetak: cek selisih, tanggal, nama penanda tangan.
// Pos yang diset "lewati" (termasuk Sewa & Penyusutan) tidak menimbulkan peringatan.
export function validasiBeban({ posList = [], rekonsiliasi, identitas = {} }) {
  const peringatan = []
  if (rekonsiliasi && rekonsiliasi.totalSelisih !== 0) {
    peringatan.push(`Total Buku Besar berbeda ${rupiah(Math.abs(rekonsiliasi.totalSelisih))} dari Laporan Keuangan.`)
  }
  if (!String(identitas.pemohon || '').trim()) {
    peringatan.push('Nama Pemohon wajib diisi agar tidak kosong di kolom tanda tangan.')
  }
  if (!String(identitas.direktur || '').trim()) {
    peringatan.push('Nama Direktur / Penyetuju wajib diisi agar tidak kosong di kolom tanda tangan.')
  }
  for (const p of posList) {
    if (p.jenis === 'lewati') continue
    const daftar = p.cetak || p.terpilih || []
    if (!daftar.length) {
      peringatan.push(`Pos "${p.nama}" tidak memiliki transaksi terpilih untuk dicetak.`)
    }
    const tanpaTgl = daftar.filter(x => !x.tgl).length
    if (tanpaTgl) peringatan.push(`Pos "${p.nama}" memiliki ${tanpaTgl} transaksi tanpa tanggal.`)
  }
  return peringatan
}

export { terbilang, tanggalPanjang, rupiah }
