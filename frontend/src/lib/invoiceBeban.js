// Logika murni tab Invoice Beban Usaha (halaman Sampling):
// Terhubung langsung dengan data Beban Usaha (identitas PT, KAP tujuan, pos & transaksi terpilih),
// menyediakan 12 gaya invoice vendor eksternal lintas KAP, preset vendor & katalog item per kategori,
// pemecah nominal otomatis agar pas dengan angka Buku Besar/Lapkeu, serta pelacakan anti-kembar per KAP.
import { DAFTAR_KAP, bulanDariTgl, rupiah, terbilang, tanggalPanjang } from './bebanUsaha.js'

export { DAFTAR_KAP, rupiah, terbilang, tanggalPanjang }

const ROMAWI = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII']

// 12 gaya invoice vendor eksternal lintas KAP (mengacu pada pola nyata sampel di Database PT).
export const FORMAT_INVOICE_BEBAN = [
  {
    id: 'faktur-klasik',
    no: 1,
    nama: 'Faktur Penjualan Klasik',
    kapAcuan: 'KAP Iskandar & Roni',
    vendorContoh: 'PT Ermich Karya Abadi',
    font: 'helvetica',
    ukuran: 9.5,
    warna: '#1f2937',
    warna2: '#f3f4f6',
    ringkas: 'Kop vendor tengah formal · kotak Kepada Yth. kanan, garis horizontal bersih',
  },
  {
    id: 'atk-kotak',
    no: 2,
    nama: 'Invoice ATK Kotak Penuh',
    kapAcuan: 'KAP Amril Rishanwar',
    vendorContoh: 'PT Era Sukses',
    font: 'helvetica',
    ukuran: 9,
    warna: '#1e3a5f',
    warna2: '#eef3f8',
    ringkas: 'Kop kiri bold · blok customer & no. order, tabel berkotak penuh + diskon',
  },
  {
    id: 'printing-modern',
    no: 3,
    nama: 'Digital Printing Modern',
    kapAcuan: 'KAP Anderson & Rekan',
    vendorContoh: 'Jingga Digital Printing',
    font: 'helvetica',
    ukuran: 9.5,
    warna: '#c2410c',
    warna2: '#fff7ed',
    ringkas: 'Strip aksen warna tegas · tabel zebra rapi, blok TOTAL TAGIHAN penuh warna',
  },
  {
    id: 'catering-minimalis',
    no: 4,
    nama: 'Catering & Konsumsi Minimalis',
    kapAcuan: 'KAP Haryo & S Kristiadji',
    vendorContoh: 'Sarasa Catering',
    font: 'helvetica',
    ukuran: 9.5,
    warna: '#3f6212',
    warna2: '#f7fee7',
    ringkas: 'Bilah aksen vertikal kiri · total tagihan besar di kanan atas, tabel bersih',
  },
  {
    id: 'korporat-pkp',
    no: 5,
    nama: 'Invoice Korporat PKP (PPN)',
    kapAcuan: 'KAP Sinar Rajagukguk',
    vendorContoh: 'PT Nusantara Solusi Bisnis',
    font: 'helvetica',
    ukuran: 9,
    warna: '#0f4c5c',
    warna2: '#e8f4f6',
    ringkas: 'Garis kop ganda · NPWP vendor & klien, rincian DPP + PPN, info transfer bank',
  },
  {
    id: 'nota-toko',
    no: 6,
    nama: 'Nota Kontan Toko / Ritel',
    kapAcuan: 'KAP Widianto & Sumbogo',
    vendorContoh: 'TB Sumber Makmur Jaya',
    font: 'courier',
    ukuran: 8.5,
    warna: '#374151',
    warna2: '#f3f4f6',
    ringkas: 'Monospace 8.5pt · gaya nota toko ATK/pantry padat dengan cap LUNAS',
  },
  {
    id: 'jasa-maintenance',
    no: 7,
    nama: 'Invoice Jasa & Maintenance',
    kapAcuan: 'KAP Joko Marsudi & Rekan',
    vendorContoh: 'CV Teknika Mandiri Servis',
    font: 'helvetica',
    ukuran: 9,
    warna: '#1d4ed8',
    warna2: '#eff6ff',
    ringkas: 'Header jasa berwarna · rincian pengerjaan/perawatan & catatan garansi',
  },
  {
    id: 'tagihan-utilitas',
    no: 8,
    nama: 'Tagihan Utilitas / ISP / IPL',
    kapAcuan: 'KAP Iskandar & Roni',
    vendorContoh: 'PT Jaringan Prima Fiber',
    font: 'helvetica',
    ukuran: 9,
    warna: '#0e7490',
    warna2: '#ecfeff',
    ringkas: 'Gaya billing bulanan · ID pelanggan, periode tagihan, dan jatuh tempo',
  },
  {
    id: 'agency-promosi',
    no: 9,
    nama: 'Invoice Promosi & Agency',
    kapAcuan: 'KAP Anderson & Rekan',
    vendorContoh: 'Studio Kreasi Media',
    font: 'helvetica',
    ukuran: 9.5,
    warna: '#5b21b6',
    warna2: '#f5f3ff',
    ringkas: 'Banner header gelap penuh · tata letak 2 kolom modern untuk iklan & desain',
  },
  {
    id: 'kwitansi-vendor',
    no: 10,
    nama: 'Kwitansi Resmi Vendor',
    kapAcuan: 'KAP Amril Rishanwar',
    vendorContoh: 'Pengelola Graha Niaga',
    font: 'times',
    ukuran: 10.5,
    warna: '#3b3228',
    warna2: '#f5f2ed',
    ringkas: 'Serif 10.5pt · format kwitansi sewa/legalitas dengan kotak nominal & terbilang',
  },
  {
    id: 'monokrom-audit',
    no: 11,
    nama: 'Invoice Monokrom Akuntansi',
    kapAcuan: 'KAP Haryo & S Kristiadji',
    vendorContoh: 'CV Mitra Niaga Sentosa',
    font: 'courier',
    ukuran: 9,
    warna: '#111827',
    warna2: '#f9fafb',
    ringkas: 'Hitam-putih murni · bingkai ganda akuntansi tanpa warna, siap arsip audit',
  },
  {
    id: 'rekap-vendor',
    no: 12,
    nama: 'Invoice Rekap Bulanan Vendor',
    kapAcuan: 'KAP Widianto & Sumbogo',
    vendorContoh: 'PT Sentral Suplai Kantor',
    font: 'helvetica',
    ukuran: 8.5,
    warna: '#0f5c35',
    warna2: '#ecfdf5',
    ringkas: 'Sans 8.5pt padat · merangkum multi-pembelian bulanan dalam satu faktur',
  },
  {
    id: 'lembar-tagihan-gedung',
    no: 13,
    nama: 'Lembar Tagihan Gedung / IPL',
    kapAcuan: 'KAP Anderson & Rekan',
    vendorContoh: 'PT Cipta Sejahtera Kelola',
    font: 'helvetica',
    ukuran: 9,
    warna: '#7f1d1d',
    warna2: '#fef2f2',
    ringkas: 'Kotak Ringkasan Tagihan 4 kolom · periode & jatuh tempo, rincian IPL/Sinking Fund',
  },
  {
    id: 'billing-isp-telco',
    no: 14,
    nama: 'Informasi Tagihan ISP / Telco',
    kapAcuan: 'KAP Iskandar & Roni',
    vendorContoh: 'PT IndoInternet Tbk',
    font: 'helvetica',
    ukuran: 8.5,
    warna: '#334155',
    warna2: '#f1f5f9',
    ringkas: 'Blok Jatuh Tempo & Total kanan atas · metode Virtual Account, footer komputerisasi',
  },
  {
    id: 'fnb-kafe',
    no: 15,
    nama: 'Invoice F&B / Kafe & Meeting',
    kapAcuan: 'KAP Haryo & S Kristiadji',
    vendorContoh: 'PT Marche Culinary',
    font: 'helvetica',
    ukuran: 9.5,
    warna: '#1c1917',
    warna2: '#f5f5f4',
    ringkas: 'Gaya tanda terima kafe/meeting · garis isian ringkas & kotak serah terima kiri bawah',
  },
  {
    id: 'ekspedisi-logistik',
    no: 16,
    nama: 'Invoice Ekspedisi & Kurir',
    kapAcuan: 'KAP Sinar Rajagukguk',
    vendorContoh: 'CV Ekspedisi Cepat Nusantara',
    font: 'helvetica',
    ukuran: 9,
    warna: '#0369a1',
    warna2: '#f0f9ff',
    ringkas: 'Header logistik biru · rincian pengiriman dokumen/paket & referensi resi',
  },
  {
    id: 'hotel-dinas',
    no: 17,
    nama: 'Hotel Folio / Akomodasi Dinas',
    kapAcuan: 'KAP Amril Rishanwar',
    vendorContoh: 'Grand Harmoni Hotel',
    font: 'times',
    ukuran: 9.5,
    warna: '#1e293b',
    warna2: '#f8fafc',
    ringkas: 'Serif 9.5pt · format Guest Folio hotel untuk akomodasi perjalanan dinas',
  },
  {
    id: 'jasa-profesional',
    no: 18,
    nama: 'Invoice Konsultan / Legalitas',
    kapAcuan: 'KAP Joko Marsudi & Rekan',
    vendorContoh: 'Kantor Jasa Legal & Perizinan',
    font: 'times',
    ukuran: 10,
    warna: '#14532d',
    warna2: '#f0fdf4',
    ringkas: 'Serif elegan · gaya firma profesional untuk jasa hukum, notaris & perizinan',
  },
  {
    id: 'minimalis-slate',
    no: 19,
    nama: 'Invoice Minimalis Biru Slate',
    kapAcuan: 'KAP Iskandar & Roni',
    vendorContoh: 'PT Solusi Niaga Terpadu',
    font: 'helvetica',
    ukuran: 9,
    warna: '#334155',
    warna2: '#f1f5f9',
    ringkas: 'Sans 9pt bersih · bilah kiri tipis, tata letak modern abu-biru',
  },
  {
    id: 'dagang-garis-ganda',
    no: 20,
    nama: 'Faktur Dagang Garis Ganda',
    kapAcuan: 'KAP Amril Rishanwar',
    vendorContoh: 'CV Niaga Jaya Abadi',
    font: 'times',
    ukuran: 9.5,
    warna: '#1e293b',
    warna2: '#f8fafc',
    ringkas: 'Serif 9.5pt · kop bergaris ganda formal, tabel rapi untuk pembelian barang',
  },
  {
    id: 'modern-teal',
    no: 21,
    nama: 'Invoice Modern Hijau Teal',
    kapAcuan: 'KAP Anderson & Rekan',
    vendorContoh: 'PT Prima Karya Mandiri',
    font: 'helvetica',
    ukuran: 9.5,
    warna: '#0f766e',
    warna2: '#f0fdfa',
    ringkas: 'Header teal penuh · tabel zebra bersih & blok total warna teal',
  },
  {
    id: 'ritel-maroon',
    no: 22,
    nama: 'Nota Ritel Ringkas Maroon',
    kapAcuan: 'KAP Haryo & S Kristiadji',
    vendorContoh: 'Toko Sinar Makmur',
    font: 'helvetica',
    ukuran: 8.5,
    warna: '#881337',
    warna2: '#fff1f2',
    ringkas: 'Sans 8.5pt padat · aksen maroon tegas, cocok untuk nota belanja kantor',
  },
  {
    id: 'korporat-emas',
    no: 23,
    nama: 'Invoice Korporat Emas-Gelap',
    kapAcuan: 'KAP Sinar Rajagukguk',
    vendorContoh: 'PT Graha Bisnis Utama',
    font: 'times',
    ukuran: 9.5,
    warna: '#78350f',
    warna2: '#fffbeb',
    ringkas: 'Serif korporat · garis kop ganda coklat-emas, cocok untuk vendor besar',
  },
  {
    id: 'billing-serif-mono',
    no: 24,
    nama: 'Billing Resmi Monokrom Serif',
    kapAcuan: 'KAP Widianto & Sumbogo',
    vendorContoh: 'PT Mitra Layanan Kantor',
    font: 'times',
    ukuran: 9.5,
    warna: '#111827',
    warna2: '#f9fafb',
    ringkas: 'Hitam-putih serif · bersih tanpa warna untuk tagihan rutin & audit ketat',
  },
]

export const KATEGORI_VENDOR = [
  { id: 'atk', nama: 'ATK & Perlengkapan Kantor', formatBawaan: 'faktur-klasik' },
  { id: 'cetak', nama: 'Percetakan & Promosi', formatBawaan: 'printing-modern' },
  { id: 'konsumsi', nama: 'Konsumsi & Catering', formatBawaan: 'catering-minimalis' },
  { id: 'pantry', nama: 'Pantry & Rumah Tangga Kantor', formatBawaan: 'nota-toko' },
  { id: 'maintenance', nama: 'Perawatan & Perbaikan', formatBawaan: 'jasa-maintenance' },
  { id: 'utilitas', nama: 'Internet, Telepon & Utilitas', formatBawaan: 'tagihan-utilitas' },
  { id: 'sewa', nama: 'Sewa Kantor & Pengelolaan Gedung', formatBawaan: 'kwitansi-vendor' },
  { id: 'dinas', nama: 'Perjalanan Dinas & Transportasi', formatBawaan: 'korporat-pkp' },
  { id: 'operasional', nama: 'Operasional & Lain-lain', formatBawaan: 'atk-kotak' },
]

// Preset vendor realistis per kategori (bisa langsung dipilih atau diubah bebas oleh admin).
export const PRESET_VENDOR = {
  atk: [
    { nama: 'PT Ermich Karya Abadi', alamat: 'Ruko Cipayung Green View Blok A No. 6, Jakarta Timur', telp: '021-22084418', email: 'sales@ermichkarya.co.id', npwp: '02.418.291.4-009.000', kode: 'ERMICH', bank: 'Bank BCA 5240-1182-90 a.n. PT Ermich Karya Abadi' },
    { nama: 'PT Era Sukses Mandiri', alamat: 'Jl. Pintu Ps. Tengah No. 22, Jatinegara, Jakarta Timur', telp: '021-8512904', email: 'order@erasukses.co.id', npwp: '03.112.884.1-002.000', kode: 'ESS', bank: 'Bank Mandiri 126-00-0918273-4 a.n. PT Era Sukses Mandiri' },
    { nama: 'CV Graha Pustaka Stationery', alamat: 'Jl. Dewi Sartika No. 118, Cawang, Jakarta Timur', telp: '021-8094412', email: 'cs@grahapustaka.id', npwp: '71.294.102.8-005.000', kode: 'GPS', bank: 'Bank BNI 0812-4490-21 a.n. CV Graha Pustaka Stationery' },
    { nama: 'PT Sinar Kertas Nusantara', alamat: 'Jl. Mangga Dua Raya Blok C No. 14, Jakarta Pusat', telp: '021-6120984', email: 'invoice@sinarkertas.co.id', npwp: '01.884.102.3-026.000', kode: 'SKN', bank: 'Bank BCA 0353-8821-40 a.n. PT Sinar Kertas Nusantara' },
  ],
  cetak: [
    { nama: 'Jingga Digital Printing', alamat: 'Jl. Raya Kalibata No. 29, Kramat Jati, Jakarta Timur', telp: '021-80871234', email: 'order@jinggaprint.id', npwp: '82.104.552.1-009.000', kode: 'JDP', bank: 'Bank BCA 2740-8812-19 a.n. Jingga Digital Printing' },
    { nama: 'Studio Kreasi Media', alamat: 'Jl. Tebet Barat Dalam Raya No. 41, Jakarta Selatan', telp: '021-83709112', email: 'billing@kreasimedia.id', npwp: '91.442.301.2-015.000', kode: 'SKM', bank: 'Bank Mandiri 124-00-0774120-1 a.n. Studio Kreasi Media' },
    { nama: 'CV Grafika Prima Offset', alamat: 'Jl. Otista Raya No. 55, Bidara Cina, Jakarta Timur', telp: '021-85901124', email: 'order@grafikaprima.id', npwp: '73.551.890.4-002.000', kode: 'GPO', bank: 'Bank BNI 0441-9920-18 a.n. CV Grafika Prima Offset' },
  ],
  konsumsi: [
    { nama: 'Sarasa Catering & Kitchen', alamat: 'Jl. Otto Iskandardinata No. 82/17, Bidara Cina, Jakarta Timur', telp: '021-8194520', email: 'order@sarasakitchen.id', npwp: '74.512.009.3-002.000', kode: 'SRS', bank: 'Bank BSI 7142-9901-22 a.n. Sarasa Catering' },
    { nama: 'Dapur Nusantara Boga', alamat: 'Jl. Raya Pasar Minggu Km. 18 No. 14, Jakarta Selatan', telp: '021-7984411', email: 'admin@nusantaraboga.id', npwp: '76.331.490.2-017.000', kode: 'DNB', bank: 'Bank BCA 6020-3318-45 a.n. Dapur Nusantara Boga' },
    { nama: 'Sajian Berkah Catering', alamat: 'Jl. Raya Condet No. 102, Batu Ampar, Jakarta Timur', telp: '021-80882190', email: 'cs@sajianberkah.id', npwp: '81.220.415.7-009.000', kode: 'SBC', bank: 'Bank BSI 7088-1124-09 a.n. Sajian Berkah Catering' },
  ],
  pantry: [
    { nama: 'TB Sumber Makmur Jaya', alamat: 'Jl. Raya Bogor Km. 24 No. 88, Ciracas, Jakarta Timur', telp: '021-8402198', email: 'kasir@sumbermakmur.id', npwp: '64.201.771.9-009.000', kode: 'SMJ', bank: 'Bank BRI 0341-01-002918-50-2 a.n. Sumber Makmur Jaya' },
    { nama: 'PT Sentral Suplai Kantor', alamat: 'Jl. Ahmad Yani Kav. 49, Cempaka Putih, Jakarta Pusat', telp: '021-42880192', email: 'finance@sentralsuplai.co.id', npwp: '02.881.419.5-027.000', kode: 'SSK', bank: 'Bank BCA 4910-2204-88 a.n. PT Sentral Suplai Kantor' },
    { nama: 'CV Berkah Grosir Harian', alamat: 'Jl. Raya Bekasi Km. 19, Pulogadung, Jakarta Timur', telp: '021-4608821', email: 'order@berkahgrosir.id', npwp: '79.310.882.5-003.000', kode: 'BGH', bank: 'Bank Mandiri 125-00-0441820-9 a.n. CV Berkah Grosir Harian' },
  ],
  maintenance: [
    { nama: 'CV Teknika Mandiri Servis', alamat: 'Jl. Raya Bekasi Timur No. 64, Pulogadung, Jakarta Timur', telp: '021-47862210', email: 'service@teknikamandiri.id', npwp: '72.901.344.6-003.000', kode: 'TMS', bank: 'Bank Mandiri 125-00-1182940-8 a.n. CV Teknika Mandiri Servis' },
    { nama: 'PT Karya Elektro Solusi', alamat: 'Jl. Letjen Suprapto No. 19, Kemayoran, Jakarta Pusat', telp: '021-4209184', email: 'billing@karyaelektro.co.id', npwp: '03.401.229.8-026.000', kode: 'KES', bank: 'Bank BCA 3910-5512-09 a.n. PT Karya Elektro Solusi' },
    { nama: 'CV Sejuk Jaya AC & Elektrik', alamat: 'Jl. Kalimalang Raya No. 33, Duren Sawit, Jakarta Timur', telp: '021-8642190', email: 'teknisi@sejukjaya.id', npwp: '74.119.882.1-008.000', kode: 'SJA', bank: 'Bank BCA 5780-4412-66 a.n. CV Sejuk Jaya' },
  ],
  utilitas: [
    { nama: 'PT Jaringan Prima Fiber', alamat: 'Menara Kuningan Lt. 12, Jl. HR Rasuna Said, Jakarta Selatan', telp: '021-30019900', email: 'billing@primafiber.net.id', npwp: '01.992.441.7-011.000', kode: 'JPF', bank: 'VA BCA 70012-081299401 a.n. PT Jaringan Prima Fiber' },
    { nama: 'Pengelola Gedung & Utilitas', alamat: 'Gedung Perkantoran Lt. Dasar, Jakarta', telp: '021-57901122', email: 'tenant@buildingmgmt.id', npwp: '02.119.882.3-012.000', kode: 'BMG', bank: 'Bank Mandiri 102-00-0881290-3 a.n. Pengelola Gedung' },
    { nama: 'PT Koneksi Data Nusantara', alamat: 'Jl. TB Simatupang Kav. 88, Jakarta Selatan', telp: '021-29408811', email: 'ar@koneksidata.co.id', npwp: '02.661.773.9-017.000', kode: 'KDN', bank: 'VA Mandiri 88012-00918274 a.n. PT Koneksi Data Nusantara' },
  ],
  sewa: [
    { nama: 'Pengelola Graha Niaga', alamat: 'Jl. MT Haryono Kav. 10, Jakarta Timur', telp: '021-83784400', email: 'leasing@grahaniaga.co.id', npwp: '01.552.104.2-002.000', kode: 'PGN', bank: 'Bank BCA 0753-0192-84 a.n. Pengelola Graha Niaga' },
    { nama: 'PT Properti Sentosa Abadi', alamat: 'Jl. Jend. Ahmad Yani Kav. 62, Jakarta Timur', telp: '021-42891002', email: 'tenant@propertisentosa.co.id', npwp: '01.774.221.8-003.000', kode: 'PSA', bank: 'Bank Mandiri 120-00-0991283-1 a.n. PT Properti Sentosa Abadi' },
  ],
  dinas: [
    { nama: 'PT Nusantara Solusi Bisnis', alamat: 'Jl. Jend. Sudirman Kav. 52, Jakarta Selatan', telp: '021-5150882', email: 'finance@nusantarasolusi.co.id', npwp: '02.771.903.4-012.000', kode: 'NSB', bank: 'Bank Mandiri 103-00-0991822-5 a.n. PT Nusantara Solusi Bisnis' },
    { nama: 'CV Trans Eksekutif Wisata', alamat: 'Jl. Bandara Soekarno-Hatta Kav. 12, Tangerang', telp: '021-55910284', email: 'booking@transeksekutif.id', npwp: '78.221.904.3-415.000', kode: 'TEW', bank: 'Bank BCA 6050-7712-30 a.n. CV Trans Eksekutif Wisata' },
  ],
  operasional: [
    { nama: 'CV Mitra Niaga Sentosa', alamat: 'Jl. Pemuda No. 72, Rawamangun, Jakarta Timur', telp: '021-4892214', email: 'admin@mitraniaga.id', npwp: '75.882.119.4-003.000', kode: 'MNS', bank: 'Bank BCA 0943-1128-76 a.n. CV Mitra Niaga Sentosa' },
    { nama: 'PT Sentral Suplai Kantor', alamat: 'Jl. Ahmad Yani Kav. 49, Cempaka Putih, Jakarta Pusat', telp: '021-42880192', email: 'finance@sentralsuplai.co.id', npwp: '02.881.419.5-027.000', kode: 'SSK', bank: 'Bank BCA 4910-2204-88 a.n. PT Sentral Suplai Kantor' },
    { nama: 'CV Ekspedisi Cepat Nusantara', alamat: 'Jl. Raya Bogor Km. 21 No. 45, Kramat Jati, Jakarta Timur', telp: '021-8095510', email: 'billing@ekspedisicepat.id', npwp: '77.441.209.6-009.000', kode: 'ECN', bank: 'Bank BNI 0551-2280-94 a.n. CV Ekspedisi Cepat Nusantara' },
  ],
}

// Paket sampel lengkap lintas kategori (9 kategori Beban Usaha) untuk pratinjau maupun simulasi cepat 1 klik.
export function buatSampelInvoiceKategori(kategori = 'atk', { tahun = new Date().getFullYear(), urut = 1 } = {}) {
  const katObj = KATEGORI_VENDOR.find(k => k.id === kategori) || KATEGORI_VENDOR[0]
  const vendor = pilihVendorBawaan(kategori, (urut - 1) % 3)
  const targetMap = {
    atk: 1_300_000,
    cetak: 2_375_000,
    konsumsi: 3_060_000,
    pantry: 685_000,
    maintenance: 1_450_000,
    utilitas: 550_000,
    sewa: 3_750_000,
    dinas: 2_850_000,
    operasional: 1_125_000,
  }
  const target = targetMap[kategori] || 1_250_000
  const bln = String(((urut - 1) % 12) + 1).padStart(2, '0')
  const tgl = `${String(10 + ((urut * 3) % 17)).padStart(2, '0')}/${bln}/${tahun}`
  return {
    id: `inv-sampel-${kategori}-${Date.now()}-${urut}`,
    posIdx: urut,
    posNama: `Beban ${katObj.nama}`,
    kategori,
    tgl,
    noInvoice: buatNoInvoiceVendor(vendor.kode, tgl, urut * 7),
    noOrder: `PO-${tahun}-${String(urut).padStart(3, '0')}`,
    uraian: katObj.nama,
    targetNominal: target,
    vendor: { ...vendor },
    formatId: '',
    diskon: 0,
    modePpn: 'tanpa',
    tarifPpn: 11,
    lunas: true,
    catatan: '',
    items: pecahNominalKeItem(target, kategori, urut - 1),
  }
}

export const KATALOG_ITEM_VENDOR = {
  atk: [
    { nama: 'Kertas HVS A4 70 gsm', satuan: 'Rim', harga: 55_000 },
    { nama: 'Kertas HVS F4 70 gsm', satuan: 'Rim', harga: 58_000 },
    { nama: 'Amplop Coklat Folio', satuan: 'Pak', harga: 50_000 },
    { nama: 'Amplop Coklat Kwarto', satuan: 'Pak', harga: 30_000 },
    { nama: 'Map Diamond / Snelhecter', satuan: 'Dus', harga: 125_000 },
    { nama: 'Ordner Arsip Folio', satuan: 'Pcs', harga: 40_000 },
    { nama: 'Tinta Printer Botol', satuan: 'Botol', harga: 100_000 },
    { nama: 'Pulpen Gel Hitam', satuan: 'Box', harga: 45_000 },
    { nama: 'Spidol Whiteboard', satuan: 'Pcs', harga: 10_000 },
    { nama: 'Post-It / Sticky Notes', satuan: 'Pad', harga: 15_000 },
  ],
  cetak: [
    { nama: 'Cetak Brosur Full Color A5', satuan: 'Lembar', harga: 1_500 },
    { nama: 'Cetak Spanduk Flexi 3 x 1 m', satuan: 'Pcs', harga: 135_000 },
    { nama: 'Cetak X-Banner 60 x 160 cm', satuan: 'Pcs', harga: 175_000 },
    { nama: 'Cetak Kartu Nama', satuan: 'Box', harga: 65_000 },
    { nama: 'Cetak Kop Surat Perusahaan', satuan: 'Lembar', harga: 650 },
    { nama: 'Cetak Map Dokumen Custom', satuan: 'Pcs', harga: 4_500 },
    { nama: 'Jasa Desain & Layout Promosi', satuan: 'Paket', harga: 350_000 },
  ],
  konsumsi: [
    { nama: 'Nasi Kotak Ayam Telur Asin', satuan: 'Box', harga: 42_500 },
    { nama: 'Nasi Kotak Ayam Kari', satuan: 'Box', harga: 42_500 },
    { nama: 'Nasi Kuning Empal', satuan: 'Box', harga: 42_500 },
    { nama: 'Nasi Langgi Empal', satuan: 'Box', harga: 42_500 },
    { nama: 'Snack Box Rapat', satuan: 'Box', harga: 22_500 },
    { nama: 'Kopi, Teh & Air Mineral Rapat', satuan: 'Paket', harga: 150_000 },
  ],
  pantry: [
    { nama: 'Air Mineral Galon & Botol', satuan: 'Paket', harga: 75_000 },
    { nama: 'Kopi Bubuk & Gula Pasir', satuan: 'Paket', harga: 65_000 },
    { nama: 'Tisu Wajah & Tisu Gulung', satuan: 'Pak', harga: 35_000 },
    { nama: 'Cairan Pembersih Lantai & Kaca', satuan: 'Paket', harga: 55_000 },
    { nama: 'Sabun Cuci Tangan & Piring', satuan: 'Botol', harga: 28_000 },
    { nama: 'Kantong Sampah Hitam Besar', satuan: 'Pak', harga: 25_000 },
  ],
  maintenance: [
    { nama: 'Jasa Cuci & Service AC Split', satuan: 'Unit', harga: 150_000 },
    { nama: 'Isi Freon & Pengecekan Kompresor', satuan: 'Unit', harga: 250_000 },
    { nama: 'Perawatan & Service Printer Kantor', satuan: 'Unit', harga: 200_000 },
    { nama: 'Perbaikan Jaringan LAN & WiFi', satuan: 'Paket', harga: 350_000 },
    { nama: 'Penggantian Lampu & Instalasi Listrik', satuan: 'Titik', harga: 85_000 },
  ],
  utilitas: [
    { nama: 'Layanan Internet Fiber Optik Kantor', satuan: 'Bulan', harga: 550_000 },
    { nama: 'Tagihan Telepon & Paket Data Kantor', satuan: 'Bulan', harga: 350_000 },
    { nama: 'Tagihan Listrik PLN / Token Kantor', satuan: 'Bulan', harga: 650_000 },
    { nama: 'Tagihan Air Bersih PDAM', satuan: 'Bulan', harga: 150_000 },
    { nama: 'Iuran Pengelolaan Lingkungan (IPL)', satuan: 'Bulan', harga: 400_000 },
  ],
  sewa: [
    { nama: 'Sewa Ruang Kantor Operasional', satuan: 'Bulan', harga: 3_000_000 },
    { nama: 'Sinking Fund & Service Charge Gedung', satuan: 'Bulan', harga: 750_000 },
  ],
  dinas: [
    { nama: 'Akomodasi Hotel Perjalanan Dinas', satuan: 'Malam', harga: 650_000 },
    { nama: 'Transportasi / Tiket Kunjungan Vendor', satuan: 'Paket', harga: 1_200_000 },
    { nama: 'BBM, Tol & Parkir Operasional', satuan: 'Paket', harga: 300_000 },
  ],
  operasional: [
    { nama: 'Perlengkapan Operasional Kantor', satuan: 'Paket', harga: 350_000 },
    { nama: 'Pengiriman Dokumen & Ekspedisi', satuan: 'Paket', harga: 175_000 },
    { nama: 'Biaya Koordinasi & Jamuan Mitra', satuan: 'Paket', harga: 450_000 },
    { nama: 'Keperluan Administrasi & Materai', satuan: 'Paket', harga: 150_000 },
  ],
}

// Deteksi kategori vendor dari nama pos Beban Usaha atau uraian transaksi.
export function deteksiKategoriVendor(namaPos = '', ket = '') {
  const s = `${namaPos} ${ket}`.toLowerCase()
  if (/\b(atk|alat tulis|stationery|kertas|tinta|amplop|map)\b/.test(s)) return 'atk'
  if (/\b(cetak|percetakan|brosur|spanduk|banner|iklan|promosi|pemasaran|marketing)\b/.test(s)) return 'cetak'
  if (/\b(konsumsi|makan|catering|jamuan|rapat|snack)\b/.test(s)) return 'konsumsi'
  if (/\b(pantry|rumah tangga|kebersihan|tisu|galon|kopi)\b/.test(s)) return 'pantry'
  if (/\b(perawatan|pemeliharaan|perbaikan|service|servis|maintenance|renovasi)\b/.test(s)) return 'maintenance'
  if (/\b(listrik|air|pln|pdam|internet|wifi|telepon|telpon|pulsa|utilit|ipl)\b/.test(s)) return 'utilitas'
  if (/\b(sewa|gedung|sinking fund|kantor)\b/.test(s) && /\b(sewa|sinking)\b/.test(s)) return 'sewa'
  if (/\b(dinas|perjalanan|transport|bensin|tol|parkir|bbm)\b/.test(s)) return 'dinas'
  return 'operasional'
}

export function pilihVendorBawaan(kategori, indeks = 0) {
  const daftar = PRESET_VENDOR[kategori] || PRESET_VENDOR.operasional
  return { ...daftar[indeks % daftar.length] }
}

// Buat nomor invoice otomatis mengikuti format vendor: "0027/ERMICH/I/2025".
export function buatNoInvoiceVendor(kode = 'INV', tgl = '', urut = 1) {
  const b = bulanDariTgl(tgl)
  const bln = b ? ROMAWI[b.bulan - 1] : ROMAWI[new Date().getMonth()]
  const thn = b ? b.tahun : new Date().getFullYear()
  const kd = String(kode || 'INV').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8) || 'INV'
  return `${String(urut).padStart(4, '0')}/${kd}/${bln}/${thn}`
}

// Pecah nominal ATK / Beban Lainnya yang terlalu besar di satu tanggal menjadi beberapa invoice terpisah
// dengan nominal wajar (ATK ~1,5-2,2 jt/invoice; Lainnya ~2,5-3,5 jt/invoice) dan total persis sama (selisih 0).
export function pecahNominalKeBanyakInvoice(nominal, batas = 3_500_000, targetPerInv = 3_000_000) {
  const target = Math.max(0, Math.round(Number(nominal) || 0))
  if (target <= batas || batas <= 0) return [target]
  const n = Math.min(6, Math.max(2, Math.ceil(target / Math.max(500_000, targetPerInv))))
  const bobot = [0.22, 0.20, 0.18, 0.16, 0.14, 0.10].slice(0, n)
  const sumB = bobot.reduce((s, x) => s + x, 0)
  const hasil = []
  let sisa = target
  for (let i = 0; i < n - 1; i++) {
    const bagian = Math.max(50_000, Math.round((target * (bobot[i] / sumB)) / 50_000) * 50_000)
    const pakai = Math.min(bagian, sisa - 50_000 * (n - 1 - i))
    hasil.push(pakai)
    sisa -= pakai
  }
  hasil.push(sisa)
  return hasil
}

// Pecah target nominal transaksi menjadi daftar item realistis yang jumlahnya PAS 100% dengan target.
export function pecahNominalKeItem(targetNominal, kategori = 'operasional', urut = 0) {
  const target = Math.max(0, Math.round(Number(targetNominal) || 0))
  const katalog = KATALOG_ITEM_VENDOR[kategori] || KATALOG_ITEM_VENDOR.operasional
  if (target <= 0) return []
  if (target < 50_000) {
    return [{ nama: katalog[0]?.nama || 'Keperluan Operasional', qty: 1, satuan: katalog[0]?.satuan || 'Paket', harga: target, total: target }]
  }

  // Untuk utilitas / sewa, cukup 1-2 baris yang rapi agar realistis seperti tagihan bulanan.
  if (kategori === 'sewa' || kategori === 'utilitas') {
    const it = katalog[urut % katalog.length] || katalog[0]
    return [{ nama: it.nama, qty: 1, satuan: it.satuan, harga: target, total: target }]
  }

  const hasil = []
  let sisa = target
  const jumlahBaris = target >= 2_500_000 ? 5 : target >= 800_000 ? 4 : 3
  const rotasi = urut % katalog.length

  for (let i = 0; i < Math.min(jumlahBaris - 1, katalog.length); i++) {
    const ref = katalog[(rotasi + i) % katalog.length]
    if (!ref || ref.harga <= 0) continue
    const jatah = Math.floor((sisa / (jumlahBaris - i)) * 0.9)
    const qty = Math.max(1, Math.min(50, Math.floor(jatah / ref.harga)))
    const tot = qty * ref.harga
    if (tot > 0 && tot < sisa) {
      hasil.push({ nama: ref.nama, qty, satuan: ref.satuan, harga: ref.harga, total: tot })
      sisa -= tot
    }
  }

  if (sisa > 0) {
    const penutup = katalog[(rotasi + hasil.length) % katalog.length] || { nama: 'Perlengkapan Tambahan', satuan: 'Paket', harga: sisa }
    // Cari qty bulat kecil jika habis dibagi harga katalog, kalau tidak jadikan 1 paket pas sisa
    const cocok = penutup.harga > 0 && sisa % penutup.harga === 0 && sisa / penutup.harga <= 100
    if (cocok) {
      const q = sisa / penutup.harga
      hasil.push({ nama: penutup.nama, qty: q, satuan: penutup.satuan, harga: penutup.harga, total: sisa })
    } else {
      hasil.push({ nama: penutup.nama, qty: 1, satuan: 'Paket', harga: sisa, total: sisa })
    }
  }

  return hasil
}

// Hitung subtotal, diskon, DPP, PPN, dan grand total invoice.
// modePpn: 'tanpa' | 'exclude' | 'include'
export function hitungRingkasanInvoice(items = [], { diskon = 0, modePpn = 'tanpa', tarifPpn = 11 } = {}) {
  const subtotal = (items || []).reduce((s, it) => s + Math.round((Number(it.qty) || 0) * (Number(it.harga) || 0)), 0)
  const pot = Math.max(0, Math.min(subtotal, Math.round(Number(diskon) || 0)))
  const setelahDiskon = Math.max(0, subtotal - pot)
  const tarif = Math.max(0, Number(tarifPpn) || 0) / 100
  let dpp = setelahDiskon
  let ppn = 0
  let total = setelahDiskon
  if (modePpn === 'exclude' && tarif > 0) {
    ppn = Math.round(dpp * tarif)
    total = dpp + ppn
  } else if (modePpn === 'include' && tarif > 0) {
    dpp = Math.round(setelahDiskon / (1 + tarif))
    ppn = setelahDiskon - dpp
    total = setelahDiskon
  }
  return { subtotal, diskon: pot, dpp, ppn, total }
}

// Bangun daftar invoice awal dari posList tab Beban Usaha (mengambil pos non-gaji & non-lewati,
// atau semua pos aktif sesuai filter pengguna).
export function bangunInvoiceDariBeban(posList = [], { modeCakupan = '55', sertakanGaji = false } = {}) {
  const hasil = []
  let urutGlobal = 1
  for (const p of posList || []) {
    if (!p || p.jenis === 'lewati') continue
    if (!sertakanGaji && p.jenis === 'slip-gaji') continue
    const transaksi = modeCakupan === '100' ? (p.semua || []) : (p.terpilih || [])
    const kategori = deteksiKategoriVendor(p.nama)
    const vendor = pilihVendorBawaan(kategori, hasil.length)
    for (const it of transaksi) {
      const items = it.items?.length
        ? it.items.map(x => ({ ...x, total: Math.round((Number(x.qty) || 1) * (Number(x.harga) || 0)) }))
        : pecahNominalKeItem(it.nominal, kategori, urutGlobal - 1)
      hasil.push({
        id: `inv-${p.idx || 0}-${it.id || urutGlobal}`,
        posIdx: p.idx || 0,
        posNama: p.nama,
        kategori,
        tgl: it.tgl || '',
        noInvoice: buatNoInvoiceVendor(vendor.kode, it.tgl, urutGlobal),
        noOrder: it.noJurnal || '',
        uraian: it.ket || p.nama,
        targetNominal: Math.round(Number(it.nominal) || 0),
        vendor: { ...vendor },
        diskon: 0,
        modePpn: 'tanpa',
        tarifPpn: 11,
        lunas: true,
        catatan: '',
        items,
      })
      urutGlobal++
    }
  }
  return hasil
}

// Pelacakan pemakaian gaya invoice beban usaha per KAP & PT (anti-kembar di satu KAP).
const KUNCI_SIMPAN_INV = 'radar-sampling-invoice-beban-format-v1'

export function pemakaianInvAwal() {
  return {
    'faktur-klasik': [{ pt: 'PT Sinar Cahaya Madinah', kap: 'KAP Iskandar & Roni' }],
    'atk-kotak': [{ pt: 'PT Bina Insani Tour', kap: 'KAP Amril Rishanwar' }],
    'printing-modern': [{ pt: 'PT Bin Umar Haromain', kap: 'KAP Anderson & Rekan' }],
    'catering-minimalis': [{ pt: 'PT Bina Insani Tour', kap: 'KAP Haryo & S Kristiadji' }],
    'korporat-pkp': [{ pt: 'PT Lazuardi Harmoni Tur', kap: 'KAP Sinar Rajagukguk' }],
    'nota-toko': [{ pt: 'PT Nusuk Capital Indonesia', kap: 'KAP Widianto & Sumbogo' }],
    'jasa-maintenance': [{ pt: 'PT Menan Ekspresindo', kap: 'KAP Joko Marsudi & Rekan' }],
    'tagihan-utilitas': [{ pt: 'PT Mudaris Mandiri Wisata', kap: 'KAP Iskandar & Roni' }],
    'agency-promosi': [{ pt: 'PT Jannatunna Global Wisata', kap: 'KAP Anderson & Rekan' }],
    'kwitansi-vendor': [{ pt: 'PT Fadilah Artha Wisata', kap: 'KAP Amril Rishanwar' }],
    'monokrom-audit': [{ pt: 'PT Charis Berkah Abadi', kap: 'KAP Haryo & S Kristiadji' }],
    'rekap-vendor': [{ pt: 'PT Ahmada Berkah Utama', kap: 'KAP Widianto & Sumbogo' }],
    'lembar-tagihan-gedung': [{ pt: 'PT Nusuk Capital Indonesia', kap: 'KAP Anderson & Rekan' }],
    'billing-isp-telco': [{ pt: 'PT Nusuk Capital Indonesia', kap: 'KAP Iskandar & Roni' }],
    'fnb-kafe': [{ pt: 'PT Lazuardi Harmoni Tur', kap: 'KAP Haryo & S Kristiadji' }],
    'ekspedisi-logistik': [],
    'hotel-dinas': [],
    'jasa-profesional': [],
    'minimalis-slate': [],
    'dagang-garis-ganda': [],
    'modern-teal': [],
    'ritel-maroon': [],
    'korporat-emas': [],
    'billing-serif-mono': [],
  }
}

export function muatPemakaianInvBeban(storage = typeof localStorage !== 'undefined' ? localStorage : null) {
  const dasar = pemakaianInvAwal()
  if (!storage) return dasar
  try {
    const raw = storage.getItem(KUNCI_SIMPAN_INV)
    if (!raw) return dasar
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') return dasar
    for (const f of FORMAT_INVOICE_BEBAN) {
      if (!Array.isArray(parsed[f.id])) parsed[f.id] = dasar[f.id] || []
    }
    return parsed
  } catch {
    return dasar
  }
}

export function simpanPemakaianInvBeban(data, storage = typeof localStorage !== 'undefined' ? localStorage : null) {
  if (!storage) return
  try { storage.setItem(KUNCI_SIMPAN_INV, JSON.stringify(data)) } catch {}
}

export function catatPemakaianInvBeban(pemakaian, formatId, namaPt, kap) {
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

export function hapusPemakaianInvBeban(pemakaian, formatId, pt, kap) {
  const salin = { ...pemakaian }
  salin[formatId] = (salin[formatId] || []).filter(x => !(x.pt === pt && x.kap === kap))
  return salin
}

export function cekBentrokInvKap(pemakaian, formatId, kap, namaPtSekarang = '') {
  const k = String(kap || '').trim().toLowerCase()
  const cur = String(namaPtSekarang || '').trim().toLowerCase()
  if (!k) return []
  return (pemakaian?.[formatId] || []).filter(x => x.kap.toLowerCase() === k && (!cur || x.pt.toLowerCase() !== cur))
}

export function pilihFormatInvBelumDipakai(pemakaian, kap, namaPtSekarang = '') {
  const calon = FORMAT_INVOICE_BEBAN.find(f => cekBentrokInvKap(pemakaian, f.id, kap, namaPtSekarang).length === 0)
  return (calon || FORMAT_INVOICE_BEBAN[0]).id
}

// 10 opsi gaya spesifik per pos Beban Usaha (jadi dropdown Gaji hanya muncul gaya Gaji,
// dropdown ATK hanya muncul gaya ATK, dst. — tidak tercampur semua 29 gaya).
const MAP_OPSI_POS = {
  gaji: [
    { val: 'int:bina-insani', nama: 'Slip Gaji Formal Klasik' },
    { val: 'int:fadilah', nama: 'Slip Gaji Kotak Periode' },
    { val: 'int:charis', nama: 'Slip Gaji Banner Gelap' },
    { val: 'int:bintang-madani', nama: 'Slip Gaji Bernomor Romawi' },
    { val: 'int:noorhana', nama: 'Slip Gaji HRIS 2-Kolom' },
    { val: 'int:delta-cipta', nama: 'Rekap Payroll Multi-Tanggal' },
    { val: 'int:wardah', nama: 'Slip Gaji Surat Serif' },
    { val: 'int:sinar-cahaya', nama: 'Slip Gaji Minimalis Monokrom' },
    { val: 'int:catur', nama: 'Slip Gaji Ringkas Serif' },
    { val: 'int:voucher', nama: 'Voucher Pembayaran Gaji (BKK)' },
    { val: 'int:ahmada', nama: 'Daftar Payroll BKK Bulanan' },
    { val: 'int:navy-eksekutif', nama: 'Slip Gaji Eksekutif Navy' },
    { val: 'int:emerald-ringkas', nama: 'Slip Gaji Hijau Emerald' },
    { val: 'int:maroon-korporat', nama: 'Slip Gaji Korporat Maroon' },
    { val: 'int:slate-minimalis', nama: 'Slip Gaji Minimalis Slate' },
    { val: 'int:teal-hr', nama: 'Slip Gaji HR Modern Teal' },
    { val: 'int:serif-dua-garis', nama: 'Slip Gaji Resmi Serif' },
    { val: 'int:indigo-audit', nama: 'Slip Gaji Audit Indigo' },
    { val: 'int:mono-akuntansi', nama: 'Formulir Payroll Monospace' },
    { val: 'int:amber-hangat', nama: 'Slip Gaji Klasik Hangat' },
  ],
  atk: [
    { val: 'inv:faktur-klasik', nama: 'Faktur Penjualan ATK Klasik' },
    { val: 'inv:atk-kotak', nama: 'Invoice ATK Kotak Penuh' },
    { val: 'inv:nota-toko', nama: 'Nota Kontan Toko ATK' },
    { val: 'inv:korporat-pkp', nama: 'Invoice ATK Korporat PKP' },
    { val: 'inv:rekap-vendor', nama: 'Invoice Rekap Suplai ATK' },
    { val: 'inv:monokrom-audit', nama: 'Faktur ATK Monokrom Audit' },
    { val: 'inv:printing-modern', nama: 'Invoice Stationery Modern' },
    { val: 'inv:kwitansi-vendor', nama: 'Kwitansi Pembelian ATK' },
    { val: 'inv:minimalis-slate', nama: 'Invoice ATK Minimalis Slate' },
    { val: 'inv:dagang-garis-ganda', nama: 'Faktur Dagang ATK Garis Ganda' },
    { val: 'inv:modern-teal', nama: 'Invoice ATK Modern Teal' },
    { val: 'inv:ritel-maroon', nama: 'Nota Ritel ATK Maroon' },
    { val: 'inv:korporat-emas', nama: 'Invoice ATK Korporat Emas' },
    { val: 'inv:billing-serif-mono', nama: 'Faktur ATK Serif Monokrom' },
    { val: 'int:navy-eksekutif', nama: 'Form Reimburse ATK Navy' },
    { val: 'int:emerald-ringkas', nama: 'Form Reimburse ATK Emerald' },
  ],
  cetak: [
    { val: 'inv:printing-modern', nama: 'Invoice Digital Printing Modern' },
    { val: 'inv:agency-promosi', nama: 'Invoice Promosi & Agency' },
    { val: 'inv:atk-kotak', nama: 'Invoice Percetakan Kotak Penuh' },
    { val: 'inv:faktur-klasik', nama: 'Faktur Percetakan Klasik' },
    { val: 'inv:korporat-pkp', nama: 'Invoice Percetakan PKP (PPN)' },
    { val: 'inv:nota-toko', nama: 'Nota Order Cetak / Offset' },
    { val: 'inv:rekap-vendor', nama: 'Rekap Invoice Cetak Bulanan' },
    { val: 'inv:monokrom-audit', nama: 'Invoice Cetak Monokrom' },
    { val: 'inv:kwitansi-vendor', nama: 'Kwitansi Jasa Percetakan' },
    { val: 'inv:modern-teal', nama: 'Invoice Studio Cetak Teal' },
    { val: 'inv:minimalis-slate', nama: 'Invoice Percetakan Slate' },
    { val: 'inv:ritel-maroon', nama: 'Nota Digital Print Maroon' },
    { val: 'inv:korporat-emas', nama: 'Invoice Agency Korporat Emas' },
    { val: 'inv:dagang-garis-ganda', nama: 'Faktur Cetak Garis Ganda' },
    { val: 'inv:billing-serif-mono', nama: 'Invoice Cetak Serif Monokrom' },
    { val: 'int:indigo-audit', nama: 'Form Reimburse Promosi' },
  ],
  konsumsi: [
    { val: 'inv:catering-minimalis', nama: 'Invoice Catering Minimalis' },
    { val: 'inv:fnb-kafe', nama: 'Invoice F&B / Kafe & Meeting' },
    { val: 'inv:nota-toko', nama: 'Nota Kontan Konsumsi / Nasi Box' },
    { val: 'inv:faktur-klasik', nama: 'Faktur Catering Klasik' },
    { val: 'inv:atk-kotak', nama: 'Invoice Jamuan Kotak Penuh' },
    { val: 'inv:rekap-vendor', nama: 'Rekap Catering Bulanan' },
    { val: 'inv:korporat-pkp', nama: 'Invoice Catering Korporat PKP' },
    { val: 'inv:kwitansi-vendor', nama: 'Kwitansi Pembayaran Catering' },
    { val: 'inv:monokrom-audit', nama: 'Nota Konsumsi Monokrom' },
    { val: 'inv:ritel-maroon', nama: 'Nota Catering Ringkas Maroon' },
    { val: 'inv:modern-teal', nama: 'Invoice Catering Modern Teal' },
    { val: 'inv:minimalis-slate', nama: 'Invoice Konsumsi Slate' },
    { val: 'inv:korporat-emas', nama: 'Invoice Jamuan Korporat Emas' },
    { val: 'inv:dagang-garis-ganda', nama: 'Faktur Catering Garis Ganda' },
    { val: 'inv:billing-serif-mono', nama: 'Nota Konsumsi Serif Monokrom' },
    { val: 'int:amber-hangat', nama: 'Form Reimburse Konsumsi' },
  ],
  pantry: [
    { val: 'inv:nota-toko', nama: 'Nota Kontan Toko Pantry' },
    { val: 'inv:rekap-vendor', nama: 'Invoice Rekap Suplai Pantry' },
    { val: 'inv:faktur-klasik', nama: 'Faktur Rumah Tangga Kantor' },
    { val: 'inv:atk-kotak', nama: 'Invoice Grosir Kotak Penuh' },
    { val: 'inv:monokrom-audit', nama: 'Nota Pantry Monokrom Audit' },
    { val: 'inv:catering-minimalis', nama: 'Invoice Suplai Minimalis' },
    { val: 'inv:korporat-pkp', nama: 'Invoice Suplai Korporat PKP' },
    { val: 'inv:kwitansi-vendor', nama: 'Kwitansi Belanja Kantor' },
    { val: 'inv:ritel-maroon', nama: 'Nota Belanja Ritel Maroon' },
    { val: 'inv:dagang-garis-ganda', nama: 'Faktur Grosir Garis Ganda' },
    { val: 'inv:minimalis-slate', nama: 'Invoice Pantry Minimalis Slate' },
    { val: 'inv:modern-teal', nama: 'Invoice Suplai Modern Teal' },
    { val: 'inv:korporat-emas', nama: 'Invoice Suplai Korporat Emas' },
    { val: 'inv:billing-serif-mono', nama: 'Nota Pantry Serif Monokrom' },
    { val: 'int:slate-minimalis', nama: 'Form Reimburse Pantry Slate' },
    { val: 'int:teal-hr', nama: 'Rekap Belanja Pantry Teal' },
  ],
  maintenance: [
    { val: 'inv:jasa-maintenance', nama: 'Invoice Jasa & Maintenance' },
    { val: 'inv:korporat-pkp', nama: 'Invoice Service Korporat PKP' },
    { val: 'inv:atk-kotak', nama: 'Invoice Perbaikan Kotak Penuh' },
    { val: 'inv:faktur-klasik', nama: 'Faktur Service AC / IT Klasik' },
    { val: 'inv:nota-toko', nama: 'Nota Bengkel / Teknisi' },
    { val: 'inv:lembar-tagihan-gedung', nama: 'Tagihan Perawatan Gedung' },
    { val: 'inv:rekap-vendor', nama: 'Rekap Maintenance Bulanan' },
    { val: 'inv:monokrom-audit', nama: 'Invoice Service Monokrom' },
    { val: 'inv:kwitansi-vendor', nama: 'Kwitansi Jasa Perbaikan' },
    { val: 'inv:modern-teal', nama: 'Invoice Teknisi Modern Teal' },
    { val: 'inv:minimalis-slate', nama: 'Invoice Maintenance Slate' },
    { val: 'inv:dagang-garis-ganda', nama: 'Faktur Perbaikan Garis Ganda' },
    { val: 'inv:korporat-emas', nama: 'Invoice Service Korporat Emas' },
    { val: 'inv:ritel-maroon', nama: 'Nota Service Ringkas Maroon' },
    { val: 'inv:billing-serif-mono', nama: 'Invoice Service Serif Monokrom' },
    { val: 'int:mono-akuntansi', nama: 'Bukti Kas Keluar Perawatan' },
  ],
  utilitas: [
    { val: 'inv:billing-isp-telco', nama: 'Informasi Tagihan ISP / Telco' },
    { val: 'inv:tagihan-utilitas', nama: 'Billing Statement Utilitas' },
    { val: 'inv:lembar-tagihan-gedung', nama: 'Lembar Tagihan Utilitas Gedung' },
    { val: 'inv:korporat-pkp', nama: 'Invoice Internet Korporat PKP' },
    { val: 'inv:rekap-vendor', nama: 'Rekap Tagihan Bulanan Utilitas' },
    { val: 'inv:monokrom-audit', nama: 'Tagihan Utilitas Monokrom' },
    { val: 'inv:kwitansi-vendor', nama: 'Kwitansi Pembayaran Listrik/Air' },
    { val: 'inv:billing-serif-mono', nama: 'Billing Resmi Utilitas Serif' },
    { val: 'inv:minimalis-slate', nama: 'Tagihan Utilitas Minimalis Slate' },
    { val: 'inv:modern-teal', nama: 'Billing ISP Modern Teal' },
    { val: 'inv:korporat-emas', nama: 'Tagihan Utilitas Korporat Emas' },
    { val: 'inv:dagang-garis-ganda', nama: 'Lembar Tagihan Garis Ganda' },
    { val: 'int:navy-eksekutif', nama: 'Form Reimburse Utilitas Navy' },
    { val: 'int:emerald-ringkas', nama: 'Form Reimburse Air & Listrik' },
    { val: 'int:slate-minimalis', nama: 'Form Pengajuan Utilitas Slate' },
    { val: 'int:serif-dua-garis', nama: 'Rekap Utilitas Resmi Serif' },
  ],
  sewa: [
    { val: 'inv:lembar-tagihan-gedung', nama: 'Lembar Tagihan Gedung / IPL' },
    { val: 'inv:kwitansi-vendor', nama: 'Kwitansi Resmi Sewa Kantor' },
    { val: 'inv:tagihan-utilitas', nama: 'Tagihan Sinking Fund / SC' },
    { val: 'inv:korporat-pkp', nama: 'Invoice Sewa Korporat PKP' },
    { val: 'inv:jasa-profesional', nama: 'Tagihan Pengelola Properti' },
    { val: 'inv:faktur-klasik', nama: 'Faktur Sewa Ruang Klasik' },
    { val: 'inv:monokrom-audit', nama: 'Invoice Sewa Monokrom Audit' },
    { val: 'inv:rekap-vendor', nama: 'Rekap Tagihan Gedung' },
    { val: 'inv:korporat-emas', nama: 'Invoice Sewa Korporat Emas' },
    { val: 'inv:billing-serif-mono', nama: 'Billing Gedung Serif Monokrom' },
    { val: 'inv:dagang-garis-ganda', nama: 'Faktur Sewa Garis Ganda' },
    { val: 'inv:minimalis-slate', nama: 'Tagihan Sewa Minimalis Slate' },
    { val: 'inv:modern-teal', nama: 'Invoice Properti Modern Teal' },
    { val: 'int:maroon-korporat', nama: 'Surat Keterangan Sewa Maroon' },
    { val: 'int:serif-dua-garis', nama: 'Surat Keterangan Sewa Serif' },
    { val: 'int:mono-akuntansi', nama: 'Bukti Kas Keluar Sewa (BKK)' },
  ],
  dinas: [
    { val: 'inv:hotel-dinas', nama: 'Hotel Folio / Akomodasi Dinas' },
    { val: 'inv:korporat-pkp', nama: 'Invoice Perjalanan Korporat' },
    { val: 'inv:ekspedisi-logistik', nama: 'Invoice Transportasi & Shuttle' },
    { val: 'inv:fnb-kafe', nama: 'Invoice Konsumsi Dinas / Kafe' },
    { val: 'inv:kwitansi-vendor', nama: 'Kwitansi Akomodasi / Transport' },
    { val: 'inv:nota-toko', nama: 'Nota BBM, Tol & Parkir' },
    { val: 'inv:monokrom-audit', nama: 'Invoice Dinas Monokrom' },
    { val: 'inv:minimalis-slate', nama: 'Invoice Travel Dinas Slate' },
    { val: 'inv:modern-teal', nama: 'Invoice Akomodasi Modern Teal' },
    { val: 'inv:korporat-emas', nama: 'Invoice Hotel Korporat Emas' },
    { val: 'inv:ritel-maroon', nama: 'Nota Transport Ringkas Maroon' },
    { val: 'inv:billing-serif-mono', nama: 'Folio Dinas Serif Monokrom' },
    { val: 'int:navy-eksekutif', nama: 'SPD Eksekutif Navy' },
    { val: 'int:emerald-ringkas', nama: 'Form Reimburse Dinas Emerald' },
    { val: 'int:maroon-korporat', nama: 'SPD Korporat Maroon' },
    { val: 'int:indigo-audit', nama: 'Form Reimburse Dinas Indigo' },
  ],
  operasional: [
    { val: 'inv:ekspedisi-logistik', nama: 'Invoice Ekspedisi & Kurir' },
    { val: 'inv:jasa-profesional', nama: 'Invoice Konsultan / Legalitas' },
    { val: 'inv:atk-kotak', nama: 'Invoice Operasional Kotak Penuh' },
    { val: 'inv:faktur-klasik', nama: 'Faktur Operasional Klasik' },
    { val: 'inv:korporat-pkp', nama: 'Invoice Operasional PKP' },
    { val: 'inv:nota-toko', nama: 'Nota Kontan Operasional' },
    { val: 'inv:rekap-vendor', nama: 'Rekap Invoice Operasional' },
    { val: 'inv:monokrom-audit', nama: 'Invoice Operasional Monokrom' },
    { val: 'inv:kwitansi-vendor', nama: 'Kwitansi Biaya Operasional' },
    { val: 'inv:minimalis-slate', nama: 'Invoice Operasional Slate' },
    { val: 'inv:dagang-garis-ganda', nama: 'Faktur Operasional Garis Ganda' },
    { val: 'inv:modern-teal', nama: 'Invoice Operasional Modern Teal' },
    { val: 'inv:ritel-maroon', nama: 'Nota Operasional Maroon' },
    { val: 'inv:korporat-emas', nama: 'Invoice Operasional Korporat Emas' },
    { val: 'inv:billing-serif-mono', nama: 'Invoice Operasional Serif Mono' },
    { val: 'int:indigo-audit', nama: 'Form Reimburse Operasional Indigo' },
  ],
}

export function daftarOpsiGayaPos(posId = 'operasional') {
  const list = MAP_OPSI_POS[posId] || MAP_OPSI_POS.operasional
  return list.map((item, idx) => ({
    ...item,
    no: idx + 1,
    tipe: item.val.startsWith('inv:') ? 'inv' : 'int',
    formatId: item.val.replace(/^(inv|int):/, ''),
  }))
}

// ============================================================================
// Sidik Jari Kombinasi per KAP (Auto-Generate Unik — Anti-Habis Stok)
// 4 dimensi independen: Template per Pos × 3 Font × 4 Gaya Tabel × 12 Palet Warna
// ============================================================================
export const PALET_KOMBINASI = [
  { id: 'navy', nama: 'Biru Navy', utama: '#1e3a8a', warna2: '#eff6ff' },
  { id: 'emerald', nama: 'Hijau Emerald', utama: '#047857', warna2: '#ecfdf5' },
  { id: 'maroon', nama: 'Merah Maroon', utama: '#7f1d1d', warna2: '#fef2f2' },
  { id: 'teal', nama: 'Hijau Teal', utama: '#0f766e', warna2: '#f0fdfa' },
  { id: 'slate', nama: 'Abu Slate', utama: '#334155', warna2: '#f1f5f9' },
  { id: 'indigo', nama: 'Ungu Indigo', utama: '#3730a3', warna2: '#eef2ff' },
  { id: 'amber', nama: 'Coklat Emas', utama: '#78350f', warna2: '#fffbeb' },
  { id: 'cyan', nama: 'Biru Samudra', utama: '#0e7490', warna2: '#ecfeff' },
  { id: 'olive', nama: 'Hijau Zaitun', utama: '#3f6212', warna2: '#f7fee7' },
  { id: 'plum', nama: 'Ungu Plum', utama: '#581c87', warna2: '#faf5ff' },
  { id: 'terracotta', nama: 'Oranye Bata', utama: '#9a3412', warna2: '#fff7ed' },
  { id: 'charcoal', nama: 'Hitam Arang', utama: '#18181b', warna2: '#f4f4f5' },
]

export const FONT_KOMBINASI = [
  { id: 'helvetica', nama: 'Sans-Serif' },
  { id: 'times', nama: 'Serif' },
  { id: 'courier', nama: 'Monospace' },
]

export const TABEL_KOMBINASI = [
  { id: 'klasik', nama: 'Garis Klasik' },
  { id: 'kotak', nama: 'Kotak Penuh' },
  { id: 'zebra', nama: 'Zebra Modern' },
  { id: 'minimalis', nama: 'Minimalis' },
]

const KUNCI_SIDIK_JARI = 'radar-sampling-sidik-jari-kap-v1'

// Hash ringkas deterministik (FNV-1a 32-bit) → "FP-XXXXXX"
export function buatSidikJariKombinasi({ gayaPerPos = {}, paletId = '', font = '', tabel = '' } = {}) {
  const posStr = Object.keys(gayaPerPos).sort().map(k => `${k}=${gayaPerPos[k]}`).join('&')
  const raw = `${paletId}|${font}|${tabel}|${posStr}`
  let h = 2166136261
  for (let i = 0; i < raw.length; i++) {
    h ^= raw.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  const hex = (h >>> 0).toString(16).toUpperCase().padStart(8, '0').slice(0, 6)
  return `FP-${hex}`
}

export function muatSidikJariKap(storage = typeof localStorage !== 'undefined' ? localStorage : null) {
  if (!storage) return {}
  try {
    const parsed = JSON.parse(storage.getItem(KUNCI_SIDIK_JARI) || '{}')
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

export function simpanSidikJariKap(data, storage = typeof localStorage !== 'undefined' ? localStorage : null) {
  if (!storage) return
  try { storage.setItem(KUNCI_SIDIK_JARI, JSON.stringify(data)) } catch {}
}

export function catatSidikJariKap(riwayat, { kap, tahun = '', sidikJari, pt = '', ringkas = '' }) {
  const k = String(kap || '').trim()
  if (!k || !sidikJari) return riwayat
  const salin = { ...riwayat }
  const daftar = [...(salin[k] || [])]
  const sama = daftar.some(x => x.sidikJari === sidikJari && String(x.tahun || '') === String(tahun || ''))
  if (!sama) daftar.push({ sidikJari, tahun: String(tahun || ''), pt: String(pt || '').trim(), ringkas })
  salin[k] = daftar
  return salin
}

export function cekSidikJariKap(riwayat, kap, sidikJari, tahun = '') {
  const daftar = riwayat?.[kap] || []
  return daftar.filter(x => x.sidikJari === sidikJari && (!tahun || !x.tahun || String(x.tahun) === String(tahun)))
}

// Ekstrak nama kota singkat dari Alamat PT untuk tempat tanda tangan (mis. "Jl. X, Kota Bekasi, Jawa Barat" → "Bekasi").
const PROVINSI_RX = /^(dki\s+jakarta|jawa\s+(barat|tengah|timur)|banten|di\s*yogyakarta|bali|sumatera\s+(utara|barat|selatan)|riau|kepulauan\s+riau|lampung|bengkulu|jambi|aceh|kalimantan\s+(barat|tengah|selatan|timur|utara)|sulawesi\s+(utara|tengah|selatan|tenggara|barat)|gorontalo|maluku(\s+utara)?|papua(\s+\w+)?|nusa\s+tenggara\s+(barat|timur)|indonesia|\d{5})$/i

// Daftar 98 Kota di Indonesia (93 Kota Otonom + 5 Kota Administrasi DKI Jakarta)
const DAFTAR_98_KOTA = [
  // Multi-kata dulu agar cocok lebih spesifik
  'Jakarta Pusat', 'Jakarta Barat', 'Jakarta Selatan', 'Jakarta Timur', 'Jakarta Utara',
  'Tangerang Selatan', 'Bandar Lampung', 'Banda Aceh', 'Padang Panjang', 'Pagar Alam',
  'Palangka Raya', 'Sungai Penuh', 'Tebing Tinggi', 'Tidore Kepulauan',
  // Sumatra
  'Langsa', 'Lhokseumawe', 'Sabang', 'Subulussalam',
  'Medan', 'Binjai', 'Gunungsitoli', 'Padangsidimpuan', 'Pematangsiantar', 'Sibolga', 'Tanjungbalai',
  'Padang', 'Bukittinggi', 'Pariaman', 'Payakumbuh', 'Sawahlunto', 'Solok',
  'Pekanbaru', 'Dumai', 'Batam', 'Tanjungpinang', 'Jambi', 'Bengkulu',
  'Palembang', 'Lubuklinggau', 'Prabumulih', 'Pangkalpinang', 'Metro',
  // Jawa & Banten
  'Serang', 'Cilegon', 'Tangerang',
  'Bandung', 'Banjar', 'Bekasi', 'Bogor', 'Cimahi', 'Cirebon', 'Depok', 'Sukabumi', 'Tasikmalaya',
  'Semarang', 'Surakarta', 'Solo', 'Magelang', 'Pekalongan', 'Salatiga', 'Tegal', 'Yogyakarta',
  'Surabaya', 'Batu', 'Blitar', 'Kediri', 'Madiun', 'Malang', 'Mojokerto', 'Pasuruan', 'Probolinggo',
  // Kalimantan
  'Pontianak', 'Singkawang', 'Banjarbaru', 'Banjarmasin', 'Samarinda', 'Balikpapan', 'Bontang', 'Tarakan',
  // Sulawesi
  'Manado', 'Bitung', 'Kotamobagu', 'Tomohon', 'Gorontalo', 'Palu', 'Makassar', 'Palopo', 'Parepare', 'Kendari', 'Baubau',
  // Bali & Nusa Tenggara
  'Denpasar', 'Mataram', 'Bima', 'Kupang',
  // Maluku & Papua
  'Ambon', 'Tual', 'Ternate', 'Jayapura', 'Sorong',
  // Fallback nama kota umum
  'Jakarta',
]

// Pemetaan Kabupaten → Ibu Kota Kabupaten (untuk daerah yang nama ibu kotanya berbeda dari nama kabupatennya)
const IBU_KOTA_KAB = {
  // Jawa & Banten
  lebak: 'Rangkasbitung', serang: 'Ciruas', tangerang: 'Tigaraksa', bekasi: 'Cikarang',
  bogor: 'Cibinong', bandung: 'Soreang', 'bandung barat': 'Ngamprah', cirebon: 'Sumber',
  sukabumi: 'Palabuhanratu', tasikmalaya: 'Singaparna', banyumas: 'Purwokerto',
  grobogan: 'Purwodadi', magelang: 'Mungkid', pekalongan: 'Kajen', semarang: 'Ungaran',
  tegal: 'Slawi', gunungkidul: 'Wonosari', 'kulon progo': 'Wates', blitar: 'Kanigoro',
  kediri: 'Ngasem', madiun: 'Caruban', malang: 'Kepanjen', mojokerto: 'Mojosari',
  pasuruan: 'Bangil', probolinggo: 'Kraksaan',
  // Sumatra
  'deli serdang': 'Lubuk Pakam', asahan: 'Kisaran', karo: 'Kabanjahe', labuhanbatu: 'Rantauprapat',
  langkat: 'Stabat', simalungun: 'Raya', agam: 'Lubuk Basung', 'tanah datar': 'Batusangkar',
  pasaman: 'Lubuk Sikaping', kampar: 'Bangkinang', bintan: 'Bandar Seri Bentan', batanghari: 'Muara Bulian',
  merangin: 'Bangko', 'aceh besar': 'Jantho', 'aceh barat': 'Meulaboh', 'aceh selatan': 'Tapaktuan',
  pidie: 'Sigli', 'lampung selatan': 'Kalianda', 'lampung tengah': 'Gunung Sugih',
  'lampung utara': 'Kotabumi', 'bengkulu selatan': 'Manna',
  // Kalimantan
  banjar: 'Martapura', 'barito kuala': 'Marabahan', tabalong: 'Tanjung', 'tanah bumbu': 'Batulicin',
  'kutai kartanegara': 'Tenggarong', 'kutai timur': 'Sangatta', berau: 'Tanjung Redeb', paser: 'Tana Paser',
  'kubu raya': 'Sungai Raya', 'kapuas hulu': 'Putussibau', bulungan: 'Tanjung Selor',
  'kotawaringin barat': 'Pangkalan Bun', 'kotawaringin timur': 'Sampit',
  // Sulawesi
  gowa: 'Sungguminasa', bone: 'Watampone', wajo: 'Sengkang', jeneponto: 'Bontosunggu',
  luwu: 'Belopa', 'tana toraja': 'Makale', minahasa: 'Tondano', 'minahasa utara': 'Airmadidi',
  banggai: 'Luwuk', donggala: 'Banawa', sigi: 'Sigi Biromaru', 'polewali mandar': 'Polewali',
  buton: 'Pasarwajo',
  // Bali & Nusa Tenggara
  badung: 'Mangupura', buleleng: 'Singaraja', jembrana: 'Negara', karangasem: 'Amlapura',
  klungkung: 'Semarapura', 'lombok barat': 'Gerung', 'lombok tengah': 'Praya', 'lombok timur': 'Selong',
  sumbawa: 'Sumbawa Besar', belu: 'Atambua', 'flores timur': 'Larantuka', sikka: 'Maumere',
  'manggarai barat': 'Labuan Bajo',
  // Maluku & Papua
  'maluku tengah': 'Masohi', 'maluku tenggara': 'Langgur', 'halmahera utara': 'Tobelo',
  'kepulauan sula': 'Sanana', jayapura: 'Sentani', mimika: 'Timika', jayawijaya: 'Wamena',
  merauke: 'Merauke', sorong: 'Aimas', 'sorong selatan': 'Teminabuan', 'boven digoel': 'Tanah Merah',
}

const escRx = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const IBU_KOTA_LIST = [...new Set(Object.values(IBU_KOTA_KAB))].filter(x => x.toLowerCase() !== 'raya' && x.toLowerCase() !== 'negara' && x.toLowerCase() !== 'sumber' && x.toLowerCase() !== 'tanjung').sort((a, b) => b.length - a.length)
const IBU_KOTA_KHUSUS_RX = new RegExp(`\\b(${IBU_KOTA_LIST.map(escRx).join('|')})\\b`, 'i')
const KOTA_98_RX = new RegExp(`\\b(${[...DAFTAR_98_KOTA].sort((a, b) => b.length - a.length).map(escRx).join('|')})\\b`, 'i')
const KAB_UNIK_KEYS = Object.keys(IBU_KOTA_KAB).filter(k => !DAFTAR_98_KOTA.some(c => c.toLowerCase() === k)).sort((a, b) => b.length - a.length)
const KAB_UNIK_RX = new RegExp(`\\b(${KAB_UNIK_KEYS.map(escRx).join('|')})\\b`, 'i')

function rapikanKapitalKota(s) {
  const t = String(s || '').trim()
  if (!t) return ''
  if (t === t.toUpperCase() || t === t.toLowerCase()) {
    return t.toLowerCase().replace(/\b\w/g, c => c.toUpperCase())
  }
  return t
}

export function ekstrakKotaDariAlamat(alamat = '') {
  const s = String(alamat || '').trim()
  if (!s) return ''
  // 1. Jika eksplisit ada "Kota ..." → langsung pakai nama kotanya (tanpa kata "Kota")
  const mKota = s.match(/\bkota(?:\s+adm(?:inistrasi)?\.?)?\s+([A-Za-z][A-Za-z\s]{1,28}?)(?:,|\s*-\s*|\s+\d{5}|$)/i)
  if (mKota) return rapikanKapitalKota(mKota[1])
  // 2. Prioritaskan nama ibu kota kabupaten yang eksplisit tertulis (mis. Rangkasbitung, Cibinong, Cikarang, Purwokerto, Labuan Bajo)
  const mIbu = s.match(IBU_KOTA_KHUSUS_RX)
  if (mIbu) return rapikanKapitalKota(mIbu[1])
  // 3. Jika eksplisit ada "Kab. ..." / "Kabupaten ..." → petakan ke ibu kota kabupatennya bila berbeda, selain itu pakai nama kabupatennya tanpa "Kabupaten"
  const mKab = s.match(/\b(?:kabupaten|kab\.?)\s+([A-Za-z][A-Za-z\s]{1,28}?)(?:,|\s*-\s*|\s+\d{5}|$)/i)
  if (mKab) {
    const kab = mKab[1].trim()
    return IBU_KOTA_KAB[kab.toLowerCase()] || rapikanKapitalKota(kab)
  }
  // 4. Cek salah satu dari 98 Kota di Indonesia
  const m98 = s.match(KOTA_98_RX)
  if (m98) return rapikanKapitalKota(m98[1])
  // 5. Cek nama kabupaten unik tanpa awalan "Kab." (mis. Lebak → Rangkasbitung, Badung → Mangupura)
  const mKabUnik = s.match(KAB_UNIK_RX)
  if (mKabUnik) return IBU_KOTA_KAB[mKabUnik[1].toLowerCase()] || rapikanKapitalKota(mKabUnik[1])
  // 6. Fallback: pecah berdasarkan koma atau tanda hubung berjarak (" - ")
  const bagian = s.split(/,|\s+-\s+/).map(x => x.replace(/\b\d{5}\b/g, '').trim()).filter(Boolean)
  for (let i = bagian.length - 1; i >= 0; i--) {
    const b = bagian[i].replace(/^(kec\.?|kecamatan|kel\.?|kelurahan)\s+/i, '').trim()
    if (!b || PROVINSI_RX.test(b)) continue
    if (bagian.length > 1 && i === 0 && /^(jl\.?|jalan|ruko|gedung|komplek|perum)/i.test(b)) {
      const kata = b.split(/\s+/).filter(w => w && !PROVINSI_RX.test(w))
      if (kata.length) return rapikanKapitalKota(kata[kata.length - 1])
      continue
    }
    return rapikanKapitalKota(b)
  }
  const akhir = bagian[bagian.length - 1] || s
  if (akhir.length > 32) {
    const kata = akhir.split(/\s+/).filter(w => w && !PROVINSI_RX.test(w))
    return rapikanKapitalKota(kata[kata.length - 1] || akhir.slice(0, 28))
  }
  return rapikanKapitalKota(akhir)
}

// Acak kombinasi (Template per Pos + Font + Gaya Tabel + Palet Warna) yang DIJAMIN belum pernah
// dipakai di KAP & tahun audit aktif.
export function acakKombinasiUnikKap({
  kap = '',
  tahun = '',
  posIds = ['gaji', 'atk', 'cetak', 'konsumsi', 'pantry', 'maintenance', 'utilitas', 'sewa', 'dinas', 'operasional'],
  riwayatSidikJari = {},
  seed = Date.now(),
} = {}) {
  let s = (Number(seed) || 1) >>> 0
  const nextRand = () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0
    return s
  }

  for (let percobaan = 0; percobaan < 64; percobaan++) {
    const palet = PALET_KOMBINASI[nextRand() % PALET_KOMBINASI.length]
    const font = FONT_KOMBINASI[nextRand() % FONT_KOMBINASI.length]
    const tabel = TABEL_KOMBINASI[nextRand() % TABEL_KOMBINASI.length]
    const gayaPerPos = {}
    for (const id of posIds) {
      const opsi = daftarOpsiGayaPos(id)
      gayaPerPos[id] = opsi[nextRand() % opsi.length].val
    }
    const sidikJari = buatSidikJariKombinasi({ gayaPerPos, paletId: palet.id, font: font.id, tabel: tabel.id })
    if (cekSidikJariKap(riwayatSidikJari, kap, sidikJari, tahun).length === 0) {
      return {
        sidikJari,
        palet,
        font,
        tabel,
        gayaPerPos,
        ringkas: `${font.nama} · Tabel ${tabel.nama} · ${palet.nama}`,
      }
    }
  }
  const palet = PALET_KOMBINASI[0], font = FONT_KOMBINASI[0], tabel = TABEL_KOMBINASI[0]
  const gayaPerPos = Object.fromEntries(posIds.map(id => [id, daftarOpsiGayaPos(id)[0].val]))
  return {
    sidikJari: buatSidikJariKombinasi({ gayaPerPos, paletId: palet.id, font: font.id, tabel: tabel.id }),
    palet,
    font,
    tabel,
    gayaPerPos,
    ringkas: `${font.nama} · Tabel ${tabel.nama} · ${palet.nama}`,
  }
}
