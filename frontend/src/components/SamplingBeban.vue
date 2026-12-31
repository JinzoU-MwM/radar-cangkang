<script setup>
// Tab khusus Beban Usaha pada halaman Sampling:
// Tahap 1 (100%): baca Buku Besar Rinci (PDF Accurate / Excel) atau Rekening Koran + Laba Rugi → rekonsiliasi & Excel 3 sheet.
// Tahap 2 (Filter): pilih nominal terbesar hingga sedikit di atas 55%, atau Semua (100%), atau Keduanya; Sewa & Penyusutan bawaannya dilewati.
// Tahap 3 (Cetak): 11 format dokumen internal lintas KAP dengan warna ikut kop surat + pencatatan pemakaian format per KAP & PT.
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import {
  DAFTAR_KAP, FORMAT_BEBAN, KAMUS_ITEM,
  parseBukuBesarAccurate, parseLabaRugiAccurate, parseExcelDaftarBeban, bebanDariRekeningKoran,
  susunRekonsiliasi, deteksiJenisPos, deteksiMetodeDetail, rapikanNamaBank, gabungPerTanggal, saringBeban, xlsxDaftarBeban,
  muatPemakaianFormat, simpanPemakaianFormat, catatPemakaianFormat, hapusPemakaianFormat,
  cekBentrokKap, validasiBeban, rupiah,
} from '../lib/bebanUsaha.js'
import { bacaGambarKop, ekstrakWarnaKop, buatPdfPos, buatPdfSisa, kemasZipBeban } from '../lib/bebanUsahaPdf.js'
import { buatDocxPos, buatDocxSisa } from '../lib/bebanUsahaDocx.js'
import {
  FORMAT_INVOICE_BEBAN, KATEGORI_VENDOR, daftarOpsiGayaPos, deteksiKategoriVendor, pilihVendorBawaan,
  buatNoInvoiceVendor, buatSampelInvoiceKategori, pecahNominalKeItem, pecahNominalKeBanyakInvoice,
  muatPemakaianInvBeban, simpanPemakaianInvBeban, catatPemakaianInvBeban,
  hapusPemakaianInvBeban, cekBentrokInvKap,
  muatSidikJariKap, simpanSidikJariKap, catatSidikJariKap, acakKombinasiUnikKap, ekstrakKotaDariAlamat,
} from '../lib/invoiceBeban.js'
import { buatPdfInvoiceBeban } from '../lib/invoiceBebanPdf.js'
import { bacaSheetExcel, bacaBerkasRekening, JENIS_DITERIMA, AKSEN_TERIMA } from '../lib/bacaBerkas.js'

const props = defineProps({
  namaPt: { type: String, default: '' },
  hasil: { type: Object, default: null },
})
const emit = defineEmits(['nama-pt', 'ringkas'])

// Sumber data
const sibuk = ref(false), pesan = ref(''), err = ref('')
const sumberLabel = ref(''), tahunData = ref(String(new Date().getFullYear()))
const akunMentah = ref([]) // [{ kode, nama, rows }]
const metaKasBank = ref(null) // { kas: [...], bank: [...] } dari Buku Besar
const lrPos = ref([]) // [{ nama, nominal }]
const rkPembandingTrx = ref([]) // mutasi keluar (arah === 'D') dari unggahan rekening koran pembanding
const rkPembandingBerkas = ref(0)
const targetLrManual = reactive({}) // { [namaPos]: number }

// Identitas & tampilan PT (semua wajib diisi agar tidak lupa diganti di awal)
const identitas = reactive({
  namaPt: props.namaPt || '',
  alamatPt: '',
  kota: '',
  pemohon: '',
  jabPemohon: '',
  direktur: '',
  jabDirektur: '',
  kapTujuan: '',
})
watch(() => props.namaPt, v => { if (v && v !== identitas.namaPt) identitas.namaPt = v })
watch(() => identitas.namaPt, v => { if (v !== props.namaPt) emit('nama-pt', v) })
watch(() => identitas.alamatPt, v => { identitas.kota = ekstrakKotaDariAlamat(v) }, { immediate: true })

const kop = ref(null), footer = ref(null)
const ikutWarnaKop = ref(true)
const warnaKop = ref(null) // { utama, warna2, gayaKop }
const warnaManual = ref('#0f5c35')
const warnaManualDiubah = ref(false)
const formatId = ref(FORMAT_BEBAN[0].id)
const pemakaian = ref(muatPemakaianFormat())
const pemakaianInv = ref(muatPemakaianInvBeban())
const riwayatSidikJari = ref(muatSidikJariKap())
const kombinasiAktif = ref(null) // { sidikJari, palet, font, tabel, ringkas } | null

// 10 pos Beban Usaha yang paling sering muncul di Lapkeu, masing-masing bisa memilih
// salah satu dari 11 Gaya Dokumen Internal (int:...) atau 12 Gaya Invoice Vendor (inv:...).
const POS_GAYA_LAPKEU = [
  { id: 'gaji', nama: 'Gaji & Tunjangan', bawaan: `int:${FORMAT_BEBAN[0].id}` },
  ...KATEGORI_VENDOR.map(k => ({ id: k.id, nama: k.nama, bawaan: `inv:${k.formatBawaan}` })),
]

// Bangun paket gaya bawaan yang BERBEDA dan bebas bentrok untuk tiap KAP dari 10 opsi khusus tiap pos.
function bangunPaketGayaKap(kap, kapIdx) {
  const hasil = {}
  POS_GAYA_LAPKEU.forEach((p, posIdx) => {
    const opsi = daftarOpsiGayaPos(p.id)
    const bebas = opsi.filter(o =>
      o.tipe === 'inv'
        ? cekBentrokInvKap(pemakaianInv.value, o.formatId, kap, identitas.namaPt).length === 0
        : cekBentrokKap(pemakaian.value, o.formatId, kap, identitas.namaPt).length === 0
    )
    const kolam = bebas.length ? bebas : opsi
    const pilih = kolam[(kapIdx * 3 + posIdx) % kolam.length]
    hasil[p.id] = pilih.val
  })
  return hasil
}

const gayaPerKap = reactive(
  Object.fromEntries(DAFTAR_KAP.map((k, idx) => [k, bangunPaketGayaKap(k, idx)]))
)
const gayaPerPos = reactive({ ...gayaPerKap[DAFTAR_KAP[0]] })
// Override per nama pos Buku Besar agar 2 pos berkategori sama (mis. Wifi & Listrik) bisa beda gaya secara independen.
const gayaPerPosKhusus = reactive({})
const kapAktifPanel = ref('') // kosong dulu → klik tombol KAP dulu baru muncul pilihan gaya

function getGayaPos(katId, namaPosGl = '') {
  if (namaPosGl && gayaPerPosKhusus[namaPosGl]) return gayaPerPosKhusus[namaPosGl]
  return gayaPerPos[katId] || `int:${FORMAT_BEBAN[0].id}`
}

function setGayaPos(katId, namaPosGl, val) {
  if (namaPosGl) gayaPerPosKhusus[namaPosGl] = val
  else gayaPerPos[katId] = val
}

function muatGayaKap(k) {
  if (!k) return
  if (!gayaPerKap[k]) {
    const idx = Math.max(0, DAFTAR_KAP.indexOf(k))
    gayaPerKap[k] = bangunPaketGayaKap(k, idx)
  }
  for (const p of POS_GAYA_LAPKEU) {
    gayaPerPos[p.id] = gayaPerKap[k][p.id]
  }
  for (const key of Object.keys(gayaPerPosKhusus)) delete gayaPerPosKhusus[key]
}

function simpanGayaKapAktif() {
  const k = kapAktifPanel.value || identitas.kapTujuan
  if (!k) return
  if (!gayaPerKap[k]) gayaPerKap[k] = {}
  for (const p of POS_GAYA_LAPKEU) {
    gayaPerKap[k][p.id] = gayaPerPos[p.id]
  }
}

function pilihKapPanel(k) {
  if (kapAktifPanel.value) simpanGayaKapAktif()
  kapAktifPanel.value = k
  identitas.kapTujuan = k
  muatGayaKap(k)
}
const pratinjauPosKey = ref('gaji')
const pratinjauInvFmt = ref(null) // objek dari FORMAT_INVOICE_BEBAN
const pratinjauInvKat = ref('atk')
const pratinjauFmt = ref(null) // objek format dari FORMAT_BEBAN (mode pratinjau format)
const pratinjauPos = ref(null) // objek pos (mode pratinjau pos)
const pratinjauJenis = ref('reimbursement')
const pratinjauHal = ref(1), pratinjauTotalHal = ref(1)
let pratinjauPdfBytes = null
const pratinjauImg = ref('')
const pratinjauSibuk = ref(false)
const ptManual = ref('')
const kapManual = ref(DAFTAR_KAP[0])
const formatManualPil = ref(`int:${FORMAT_BEBAN[0].id}`)
const filterKapDaftar = ref('semua')
watch(() => identitas.kapTujuan, v => {
  if (!v) return
  kapManual.value = v
  if (kapAktifPanel.value !== v) {
    if (kapAktifPanel.value) simpanGayaKapAktif()
    kapAktifPanel.value = v
    muatGayaKap(v)
  }
})
watch(gayaPerPos, () => { if (kapAktifPanel.value) simpanGayaKapAktif() }, { deep: true })

function cekBentrokGayaVal(val) {
  if (!val) return []
  if (val.startsWith('inv:')) return cekBentrokInvKap(pemakaianInv.value, val.slice(4), identitas.kapTujuan, identitas.namaPt)
  return cekBentrokKap(pemakaian.value, val.replace(/^int:/, ''), identitas.kapTujuan, identitas.namaPt)
}

function namaGayaVal(val) {
  if (!val) return ''
  if (val.startsWith('inv:')) return FORMAT_INVOICE_BEBAN.find(f => f.id === val.slice(4))?.nama || val.slice(4)
  const id = val.replace(/^int:/, '')
  return FORMAT_BEBAN.find(f => f.id === id)?.nama || id
}

const daftarBentrokTerpadu = computed(() => {
  const hasil = []
  for (const k of kartuPosTampil.value) {
    const val = getGayaPos(k.katId, k.posGl?.nama)
    const b = cekBentrokGayaVal(val)
    if (b.length) hasil.push({ pos: k.nama, gaya: namaGayaVal(val), pts: b.map(x => x.pt).join(', ') })
  }
  return hasil
})

const daftarPemakai = computed(() => {
  const rows = []
  for (const f of FORMAT_BEBAN) {
    for (const x of (pemakaian.value[f.id] || [])) {
      if (filterKapDaftar.value !== 'semua' && x.kap !== filterKapDaftar.value) continue
      rows.push({ tipe: 'int', formatId: f.id, label: `Internal ${f.no}. ${f.nama}`, pt: x.pt, kap: x.kap })
    }
  }
  for (const f of FORMAT_INVOICE_BEBAN) {
    for (const x of (pemakaianInv.value[f.id] || [])) {
      if (filterKapDaftar.value !== 'semua' && x.kap !== filterKapDaftar.value) continue
      rows.push({ tipe: 'inv', formatId: f.id, label: `Invoice ${f.no}. ${f.nama}`, pt: x.pt, kap: x.kap })
    }
  }
  return rows
})

function pilihOtomatisBelumDipakai() {
  const k = kapAktifPanel.value || identitas.kapTujuan
  const idx = Math.max(0, DAFTAR_KAP.indexOf(k))
  const paket = bangunPaketGayaKap(k, idx)
  for (const p of POS_GAYA_LAPKEU) {
    gayaPerPos[p.id] = paket[p.id]
  }
  for (const key of Object.keys(gayaPerPosKhusus)) delete gayaPerPosKhusus[key]
  simpanGayaKapAktif()
}

function tambahCatatManual() {
  const pt = ptManual.value.trim()
  if (!pt) return
  const val = formatManualPil.value
  if (val.startsWith('inv:')) {
    pemakaianInv.value = catatPemakaianInvBeban(pemakaianInv.value, val.slice(4), pt, kapManual.value)
    simpanPemakaianInvBeban(pemakaianInv.value)
  } else {
    pemakaian.value = catatPemakaianFormat(pemakaian.value, val.replace(/^int:/, ''), pt, kapManual.value)
    simpanPemakaianFormat(pemakaian.value)
  }
  ptManual.value = ''
}

function hapusCatatTerpadu(r) {
  if (r.tipe === 'inv') {
    pemakaianInv.value = hapusPemakaianInvBeban(pemakaianInv.value, r.formatId, r.pt, r.kap)
    simpanPemakaianInvBeban(pemakaianInv.value)
  } else {
    pemakaian.value = hapusPemakaianFormat(pemakaian.value, r.formatId, r.pt, r.kap)
    simpanPemakaianFormat(pemakaian.value)
  }
}

function bersihkanCatatanKapAktif() {
  const k = (kapAktifPanel.value || identitas.kapTujuan || '').toLowerCase()
  if (!k) return
  const salinInt = {}
  for (const [fId, list] of Object.entries(pemakaian.value)) {
    salinInt[fId] = (list || []).filter(x => x.kap.toLowerCase() !== k)
  }
  pemakaian.value = salinInt
  simpanPemakaianFormat(pemakaian.value)
  const salinInv = {}
  for (const [fId, list] of Object.entries(pemakaianInv.value)) {
    salinInv[fId] = (list || []).filter(x => x.kap.toLowerCase() !== k)
  }
  pemakaianInv.value = salinInv
  simpanPemakaianInvBeban(pemakaianInv.value)
}

function acakKombinasiUnik() {
  const k = kapAktifPanel.value || identitas.kapTujuan || DAFTAR_KAP[0]
  if (!kapAktifPanel.value) kapAktifPanel.value = k
  const hasil = acakKombinasiUnikKap({
    kap: k,
    tahun: tahunData.value,
    posIds: POS_GAYA_LAPKEU.map(p => p.id),
    riwayatSidikJari: riwayatSidikJari.value,
    seed: Date.now() + Math.floor(Math.random() * 100000),
  })
  for (const p of POS_GAYA_LAPKEU) {
    gayaPerPos[p.id] = hasil.gayaPerPos[p.id]
  }
  for (const key of Object.keys(gayaPerPosKhusus)) delete gayaPerPosKhusus[key]
  simpanGayaKapAktif()
  kombinasiAktif.value = hasil
  warnaManualDiubah.value = false
  if (!ikutWarnaKop.value || !warnaKop.value) {
    warnaManual.value = hasil.palet.utama
  }
  pesan.value = `Kombinasi unik ${hasil.sidikJari} (${hasil.ringkas}) dibuat untuk ${k}.`
}

function resetKombinasiAktif() {
  kombinasiAktif.value = null
  warnaManualDiubah.value = false
}

function variasiAktifPdf() {
  if (!kombinasiAktif.value) return null
  return {
    warna: kombinasiAktif.value.palet.utama,
    font: kombinasiAktif.value.font.id,
    gayaTabel: kombinasiAktif.value.tabel.id,
  }
}

async function muatPratinjauInv() {
  const f = pratinjauInvFmt.value
  if (!f) return
  pratinjauImg.value = ''
  const kat = pratinjauInvKat.value === 'gaji' ? 'operasional' : pratinjauInvKat.value
  const contoh = buatSampelInvoiceKategori(kat, { tahun: tahunData.value || new Date().getFullYear(), urut: f.no })
  if (f.id === 'korporat-pkp') contoh.modePpn = 'exclude'
  pratinjauPdfBytes = buatPdfInvoiceBeban([{ ...contoh, formatId: f.id }], {
    formatId: f.id,
    variasi: variasiAktifPdf(),
    klien: {
      namaPt: identitas.namaPt || 'PT Sinar Cahaya Madinah',
      alamatPt: identitas.alamatPt || 'Jl. Cibubur I No. 6, Ciracas, Jakarta Timur',
      kota: identitas.kota || 'Jakarta',
    },
  })
  await renderHalamanPratinjau(1)
}

function bukaPratinjauPosGaya(posId) {
  pratinjauPosKey.value = posId
  const val = gayaPerPos[posId] || `int:${FORMAT_BEBAN[0].id}`
  if (val.startsWith('inv:')) {
    pratinjauFmt.value = null
    pratinjauPos.value = null
    pratinjauInvKat.value = posId === 'gaji' ? 'operasional' : posId
    pratinjauInvFmt.value = FORMAT_INVOICE_BEBAN.find(x => x.id === val.slice(4)) || FORMAT_INVOICE_BEBAN[0]
    muatPratinjauInv()
  } else {
    pratinjauInvFmt.value = null
    pratinjauPos.value = null
    const id = val.replace(/^int:/, '')
    pratinjauJenis.value = posId === 'gaji' ? 'slip-gaji' : posId === 'dinas' ? 'spd' : posId === 'utilitas' ? 'pengajuan-reimburse' : 'reimbursement'
    pratinjauFmt.value = FORMAT_BEBAN.find(x => x.id === id) || FORMAT_BEBAN[0]
    muatGambarPratinjau()
  }
}

function unduhPdfPosGaya(posId) {
  const posCocok = posList.value.find(p => p.katGaya === posId && p.jenis !== 'lewati' && (modeCakupan.value === '100' ? p.semua.length : p.terpilih.length))
  if (posCocok) {
    unduhPdfPos(posCocok, modeCakupan.value === '100' ? '100' : '55')
    return
  }
  const val = gayaPerPos[posId] || `int:${FORMAT_BEBAN[0].id}`
  const pMeta = POS_GAYA_LAPKEU.find(x => x.id === posId) || { nama: 'Operasional' }
  const aman = pMeta.nama.replace(/[\\/:*?"<>|]+/g, ' ').trim()
  if (val.startsWith('inv:')) {
    const fId = val.slice(4)
    const kat = posId === 'gaji' ? 'operasional' : posId
    const contoh = buatSampelInvoiceKategori(kat, { tahun: tahunData.value || new Date().getFullYear(), urut: 1 })
    if (fId === 'korporat-pkp') contoh.modePpn = 'exclude'
    const bytes = buatPdfInvoiceBeban([{ ...contoh, formatId: fId }], {
      formatId: fId,
      variasi: variasiAktifPdf(),
      klien: {
        namaPt: identitas.namaPt || 'PT Contoh Wisata',
        alamatPt: identitas.alamatPt || 'Jakarta',
        kota: identitas.kota || 'Jakarta',
      },
    })
    unduhBlob(bytes, `Invoice ${aman}.pdf`, 'application/pdf')
  } else {
    const fId = val.replace(/^int:/, '')
    const jenis = posId === 'gaji' ? 'slip-gaji' : posId === 'dinas' ? 'spd' : posId === 'utilitas' ? 'pengajuan-reimburse' : 'reimbursement'
    const itemsContoh = [
      { id: 'ex1', tgl: `15/01/${tahunData.value || new Date().getFullYear()}`, noJurnal: '1004', ket: pMeta.nama, nominal: 5_000_000, metode: 'transfer' },
    ]
    const bytes = buatPdfPos({ nama: `Beban ${pMeta.nama}`, jenis, terpilih: itemsContoh }, {
      ...opsiPdf(fId),
      identitas: {
        ...identitas,
        namaPt: identitas.namaPt || 'PT Contoh Wisata',
        kota: identitas.kota || 'Jakarta',
        pemohon: identitas.pemohon || 'Admin',
        direktur: identitas.direktur || 'Direktur',
      },
      items: itemsContoh,
    })
    unduhBlob(bytes, `Rekap ${aman}.pdf`, 'application/pdf')
  }
}

function unduhWordPosGaya(posId, posGl = null) {
  const posCocok = posGl || posList.value.find(p => p.katGaya === posId && p.jenis !== 'lewati' && (modeCakupan.value === '100' ? p.semua.length : p.terpilih.length))
  if (posCocok) {
    unduhWordPos(posCocok, modeCakupan.value === '100' ? '100' : '55')
    return
  }
  const val = gayaPerPos[posId] || `int:${FORMAT_BEBAN[0].id}`
  const fId = val.startsWith('int:') ? val.slice(4) : formatId.value
  const pMeta = POS_GAYA_LAPKEU.find(x => x.id === posId) || { nama: 'Operasional' }
  const aman = pMeta.nama.replace(/[\\/:*?"<>|]+/g, ' ').trim()
  const jenis = posId === 'gaji' ? 'slip-gaji' : posId === 'dinas' ? 'spd' : posId === 'utilitas' ? 'pengajuan-reimburse' : 'reimbursement'
  const itemsContoh = [
    { id: 'ex1', tgl: `15/01/${tahunData.value || new Date().getFullYear()}`, noJurnal: '1004', ket: pMeta.nama, nominal: 5_000_000, metode: 'transfer' },
  ]
  const bytes = buatDocxPos({ nama: `Beban ${pMeta.nama}`, jenis, terpilih: itemsContoh }, {
    ...opsiPdf(fId),
    identitas: {
      ...identitas,
      namaPt: identitas.namaPt || 'PT Contoh Wisata',
      kota: identitas.kota || 'Jakarta',
      pemohon: identitas.pemohon || 'Admin',
      direktur: identitas.direktur || 'Direktur',
    },
    items: itemsContoh,
  })
  unduhBlob(bytes, `Rekap ${aman}.docx`, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document')
}

function geserPratinjauInv(delta) {
  if (!pratinjauInvFmt.value || pratinjauSibuk.value) return
  const opsi = daftarOpsiGayaPos(pratinjauPosKey.value).filter(o => o.tipe === 'inv')
  if (opsi.length) {
    const idx = Math.max(0, opsi.findIndex(o => o.formatId === pratinjauInvFmt.value.id))
    const nextId = opsi[(idx + delta + opsi.length) % opsi.length].formatId
    pratinjauInvFmt.value = FORMAT_INVOICE_BEBAN.find(f => f.id === nextId) || FORMAT_INVOICE_BEBAN[0]
  } else {
    const idx = FORMAT_INVOICE_BEBAN.findIndex(f => f.id === pratinjauInvFmt.value.id)
    pratinjauInvFmt.value = FORMAT_INVOICE_BEBAN[(idx + delta + FORMAT_INVOICE_BEBAN.length) % FORMAT_INVOICE_BEBAN.length]
  }
  muatPratinjauInv()
}

async function renderHalamanPratinjau(hal = 1) {
  if (!pratinjauPdfBytes) return
  pratinjauSibuk.value = true
  try {
    const pdfjs = await import('pdfjs-dist')
    pdfjs.GlobalWorkerOptions.workerSrc = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default
    const doc = await pdfjs.getDocument({ data: new Uint8Array(pratinjauPdfBytes) }).promise
    pratinjauTotalHal.value = doc.numPages
    const pNo = Math.max(1, Math.min(doc.numPages, hal))
    pratinjauHal.value = pNo
    const page = await doc.getPage(pNo)
    const vp = page.getViewport({ scale: 1.3 })
    const c = document.createElement('canvas')
    c.width = vp.width; c.height = vp.height
    await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise
    pratinjauImg.value = c.toDataURL('image/png')
  } catch (e) {
    err.value = `Gagal membuat pratinjau: ${e.message || e}`
  } finally {
    pratinjauSibuk.value = false
  }
}

const PRATINJAU_JENIS_LIST = [
  { id: 'reimbursement', label: 'Reimbursement', pos: 'Beban Operasional', ket: 'Biaya Operasional Kantor' },
  { id: 'pengajuan-reimburse', label: 'Pengajuan Reimburse', pos: 'Beban Air & Listrik', ket: 'Tagihan Listrik & PDAM Kantor' },
  { id: 'slip-gaji', label: 'Slip Gaji', pos: 'Beban Gaji dan Tunjangan', ket: 'Gaji Pokok Karyawan' },
  { id: 'spd', label: 'Perjalanan Dinas', pos: 'Beban Perjalanan Dinas', ket: 'Transport & Akomodasi Kunjungan Vendor' },
  { id: 'rekap-periode', label: 'Rekap Bulanan', pos: 'Beban Rumah Tangga Kantor', ket: 'Keperluan Pantry & Kebersihan' },
  { id: 'fee-agen', label: 'Fee Agen', pos: 'Beban Fee Agen', ket: 'Komisi / Ujroh Agen Pemasaran' },
  { id: 'bkk', label: 'BKK', pos: 'Beban ATK & Percetakan', ket: 'Pembelian ATK & Cetak Brosur' },
]

async function muatGambarPratinjau() {
  const f = pratinjauFmt.value
  if (!f) return
  pratinjauImg.value = ''
  const metaJenis = PRATINJAU_JENIS_LIST.find(x => x.id === pratinjauJenis.value) || PRATINJAU_JENIS_LIST[0]
  const posAktif = posList.value.find(p => p.jenis === pratinjauJenis.value && p.terpilih.length) || posList.value.find(p => p.jenis !== 'lewati' && p.terpilih.length)
  const itemsContoh = posAktif?.terpilih?.slice(0, 3) || [
    { id: 'ex1', tgl: '08/01/2025', noJurnal: '1004', ket: metaJenis.ket, nominal: 19_759_000, metode: 'transfer' },
    { id: 'ex2', tgl: '31/01/2025', noJurnal: '1021', ket: 'Perlengkapan & Konsumsi', nominal: 11_540_000, metode: 'transfer' },
  ]
  const posContoh = {
    nama: posAktif?.nama || metaJenis.pos,
    jenis: pratinjauJenis.value,
    terpilih: itemsContoh,
  }
  pratinjauPdfBytes = buatPdfPos(posContoh, {
    ...opsiPdf(f.id),
    identitas: {
      ...identitas,
      namaPt: identitas.namaPt || f.ptContoh,
      pemohon: identitas.pemohon || 'Amalia',
      direktur: identitas.direktur || 'Budi Santoso',
    },
    items: itemsContoh,
  })
  await renderHalamanPratinjau(1)
}

function bukaPratinjau(f) {
  pratinjauPos.value = null
  pratinjauInvFmt.value = null
  pratinjauFmt.value = f
  muatGambarPratinjau()
}
async function bukaPratinjauPos(p) {
  const daftar = modeCakupan.value === '100' ? p.semua : p.terpilih
  if (!daftar.length) return
  pratinjauFmt.value = null
  pratinjauInvFmt.value = null
  pratinjauPos.value = p
  pratinjauImg.value = ''
  pratinjauPdfBytes = buatPdfPosEfektif(p, daftar)
  await renderHalamanPratinjau(1)
}
function tutupPratinjau() {
  pratinjauFmt.value = null
  pratinjauInvFmt.value = null
  pratinjauPos.value = null
  pratinjauPdfBytes = null
  pratinjauImg.value = ''
}
function pakaiFormatPratinjau() {
  if (pratinjauFmt.value) {
    formatId.value = pratinjauFmt.value.id
    gayaPerPos[pratinjauPosKey.value] = `int:${pratinjauFmt.value.id}`
  }
  if (pratinjauInvFmt.value) {
    gayaPerPos[pratinjauPosKey.value] = `inv:${pratinjauInvFmt.value.id}`
  }
  tutupPratinjau()
}
async function geserGayaPratinjauPos(delta) {
  if (!pratinjauPos.value || pratinjauSibuk.value) return
  const p = pratinjauPos.value
  const kat = p.katGaya || 'operasional'
  const opsi = daftarOpsiGayaPos(kat)
  const curVal = getGayaPos(kat, p.nama)
  const idx = Math.max(0, opsi.findIndex(o => o.val === curVal))
  const next = opsi[(idx + delta + opsi.length) % opsi.length]
  setGayaPos(kat, p.nama, next.val)
  const posTerbaru = posList.value.find(x => x.nama === p.nama) || p
  pratinjauPos.value = posTerbaru
  const daftar = modeCakupan.value === '100' ? posTerbaru.semua : posTerbaru.terpilih
  if (!daftar.length) return
  pratinjauPdfBytes = buatPdfPosEfektif(posTerbaru, daftar)
  await renderHalamanPratinjau(Math.min(pratinjauHal.value, daftar.length))
}

function geserFormatPratinjau(delta) {
  if (!pratinjauFmt.value || pratinjauSibuk.value) return
  const opsi = daftarOpsiGayaPos(pratinjauPosKey.value).filter(o => o.tipe === 'int')
  if (opsi.length) {
    const idx = Math.max(0, opsi.findIndex(o => o.formatId === pratinjauFmt.value.id))
    const nextId = opsi[(idx + delta + opsi.length) % opsi.length].formatId
    pratinjauFmt.value = FORMAT_BEBAN.find(f => f.id === nextId) || FORMAT_BEBAN[0]
  } else {
    const idx = FORMAT_BEBAN.findIndex(f => f.id === pratinjauFmt.value.id)
    const next = (idx + delta + FORMAT_BEBAN.length) % FORMAT_BEBAN.length
    pratinjauFmt.value = FORMAT_BEBAN[next]
  }
  muatGambarPratinjau()
}
function tanganiTombolPratinjau(e) {
  if (!pratinjauFmt.value && !pratinjauPos.value && !pratinjauInvFmt.value) return
  if (e.key === 'Escape') { e.preventDefault(); tutupPratinjau(); return }
  if (e.key === 'ArrowLeft') {
    e.preventDefault()
    if (pratinjauFmt.value) geserFormatPratinjau(-1)
    else if (pratinjauInvFmt.value) geserPratinjauInv(-1)
    else if (pratinjauPos.value && pratinjauHal.value > 1 && !pratinjauSibuk.value) renderHalamanPratinjau(pratinjauHal.value - 1)
  } else if (e.key === 'ArrowRight') {
    e.preventDefault()
    if (pratinjauFmt.value) geserFormatPratinjau(1)
    else if (pratinjauInvFmt.value) geserPratinjauInv(1)
    else if (pratinjauPos.value && pratinjauHal.value < pratinjauTotalHal.value && !pratinjauSibuk.value) renderHalamanPratinjau(pratinjauHal.value + 1)
  }
}
onMounted(() => window.addEventListener('keydown', tanganiTombolPratinjau))
onBeforeUnmount(() => window.removeEventListener('keydown', tanganiTombolPratinjau))

// Pengaturan Tahap 2
const modeCakupan = ref('55') // '55' | '100' | 'keduanya'
const targetPersen = ref(55)
const gabungTgl = ref(true)
const sertakanSisa = ref(false)
const sertakanWord = ref(true)
const jenisPerPos = reactive({}) // { [namaPos]: jenisId }
const manualPerPos = reactive({}) // { [namaPos]: { [itemId]: boolean } }
const ketEdit = reactive({}) // { [itemId]: string }
const metodeEdit = reactive({}) // { [itemId]: '' | 'transfer' | 'tunai' }
const rincianItem = reactive({}) // { [itemId]: [{ nama, satuan, qty, harga, total }] }
const bukaPos = reactive({}) // { [namaPos]: boolean }
const bukaRincian = reactive({}) // { [itemId]: boolean }
const lampiranPos = reactive({}) // { [namaPos]: [{ nama, data: Uint8Array }] }

const formatAktif = computed(() => FORMAT_BEBAN.find(f => f.id === formatId.value) || FORMAT_BEBAN[0])
const warnaEfektif = computed(() => (ikutWarnaKop.value && warnaKop.value?.utama) ? warnaKop.value.utama : (warnaManual.value || formatAktif.value.warna))
const warnaSekunderEfektif = computed(() => (ikutWarnaKop.value && warnaKop.value?.warna2) ? warnaKop.value.warna2 : formatAktif.value.warna2)
watch(formatId, id => {
  const f = FORMAT_BEBAN.find(x => x.id === id)
  if (f && (!ikutWarnaKop.value || !warnaKop.value)) warnaManual.value = f.warna
})

const hasilRkPembanding = computed(() => {
  if (!rkPembandingTrx.value.length) return props.hasil
  return {
    ...(props.hasil || {}),
    trx: [...(props.hasil?.trx || []), ...rkPembandingTrx.value],
  }
})

// Daftar pos lengkap hasil Tahap 1 + Tahap 2 (jenis dokumen otomatis sinkron dengan pilihan gaya di panel atas)
const posList = computed(() => akunMentah.value.map((a, idx) => {
  const jenisBawaan = deteksiJenisPos(a.nama)
  const kat = jenisBawaan === 'slip-gaji' ? 'gaji' : deteksiKategoriVendor(a.nama)
  const valPanel = getGayaPos(kat, a.nama)
  let jenisOtomatis = jenisBawaan
  if (jenisBawaan !== 'lewati') {
    jenisOtomatis = valPanel.startsWith('inv:') ? 'invoice-vendor' : jenisBawaan
  }
  const jenis = jenisPerPos[a.nama] || jenisOtomatis
  const gayaLabel = labelOpsiPos(kat, valPanel)
  const itemsDasar = gabungPerTanggal(a.rows, { gabung: gabungTgl.value, namaPos: a.nama }).map(it => {
    const det = deteksiMetodeDetail(it, { hasilRk: hasilRkPembanding.value, metaKasBank: metaKasBank.value })
    const metode = metodeEdit[it.id] ?? det.metode
    const bank = metode === 'transfer' ? (det.bank || 'Bank (RK)') : ''
    return {
      ...it,
      ket: ketEdit[it.id] ?? it.ket,
      metode,
      bank,
      items: rincianItem[it.id]?.length ? rincianItem[it.id] : null,
    }
  })
  const saring55 = saringBeban(itemsDasar, {
    mode: modeCakupan.value === '100' ? '100' : '55',
    targetPersen: targetPersen.value,
    manual: manualPerPos[a.nama] || {},
  })
  return {
    idx: idx + 1,
    kode: a.kode || '',
    nama: a.nama,
    rows: a.rows,
    katGaya: kat,
    gayaLabel,
    jenis,
    ...saring55,
  }
}))

const lrGabung = computed(() => {
  const base = lrPos.value.map(p => ({ ...p }))
  for (const [nama, nom] of Object.entries(targetLrManual)) {
    const idx = base.findIndex(x => x.nama === nama)
    if (idx >= 0) base[idx].nominal = Number(nom) || 0
    else if (Number(nom) > 0) base.push({ nama, nominal: Number(nom) })
  }
  return base
})

const rekonsiliasi = computed(() => susunRekonsiliasi(akunMentah.value, lrGabung.value))
const peringatan = computed(() => {
  const list = [...validasiBeban({ posList: posList.value, rekonsiliasi: rekonsiliasi.value, identitas })]
  if (!String(identitas.namaPt || '').trim()) list.unshift('Nama PT wajib diisi.')
  if (!String(identitas.alamatPt || '').trim()) list.unshift('Alamat PT wajib diisi.')
  if (!String(identitas.kapTujuan || '').trim()) list.unshift('KAP Tujuan wajib dipilih.')
  if (!String(identitas.jabPemohon || '').trim()) list.push('Jabatan Pemohon wajib diisi.')
  if (!String(identitas.jabDirektur || '').trim()) list.push('Jabatan Penyetuju wajib diisi.')
  return list
})

// Kartu pos yang tampil di Bagian 3:
// - Jika Buku Besar sudah diunggah & "Hanya pos di Buku Besar" aktif: tampilkan SETIAP pos aktual
//   dari Buku Besar (sehingga 2 pos berkategori sama, mis. Wifi & Listrik, keduanya tetap muncul).
// - Jika belum unggah Buku Besar (atau toggle dimatikan): tampilkan 10 pos standar Lapkeu.
const hanyaPosBukuBesar = ref(true)
const kartuPosTampil = computed(() => {
  if (posList.value.length && hanyaPosBukuBesar.value) {
    return posList.value
      .filter(p => p.jenis !== 'lewati')
      .map(p => ({
        key: `gl:${p.nama}`,
        katId: p.katGaya,
        nama: `${p.idx}. ${p.nama}`,
        posGl: p,
      }))
  }
  return POS_GAYA_LAPKEU.map(p => ({
    key: `std:${p.id}`,
    katId: p.id,
    nama: p.nama,
    posGl: posList.value.find(x => x.katGaya === p.id && x.jenis !== 'lewati') || null,
  }))
})

// Ringkasan pembanding Rekening Koran / Kas-Bank per pos (100%) untuk tabel rekonsiliasi Tahap 1.
const pembandingPerPos = computed(() => {
  const m = {}
  let totTransfer = 0, totTunai = 0
  for (const p of posList.value) {
    let transfer = 0, tunai = 0
    for (const it of p.semua) {
      if (it.metode === 'transfer') transfer += it.nominal
      else if (it.metode === 'tunai') tunai += it.nominal
    }
    m[p.nama] = { transfer, tunai }
    totTransfer += transfer; totTunai += tunai
  }
  return { per: m, totTransfer, totTunai }
})

// Ringkasan pembanding Rekening Koran / Kas-Bank untuk SEMUA transaksi (dipisah per bank & tunai).
const refRincianPembanding = ref(null)
const sembunyiKategori = reactive({}) // { [katKey]: true } bila tidak dicentang
const ringkasPembanding = computed(() => {
  const rows = []
  const perBank = new Map()
  let nTransfer = 0, totTransfer = 0, nTunai = 0, totTunai = 0, nBelum = 0, totBelum = 0
  for (const p of posList.value) {
    for (const it of p.semua) {
      const bank = it.metode === 'transfer' ? (it.bank || 'Bank (RK)') : ''
      const katKey = it.metode === 'transfer' ? `bank:${bank}` : it.metode === 'tunai' ? 'tunai' : 'belum'
      rows.push({ pos: p.nama, id: it.id, tgl: it.tgl, ket: it.ket, nominal: it.nominal, metode: it.metode, bank, katKey })
      if (it.metode === 'transfer') {
        nTransfer++; totTransfer += it.nominal
        const cur = perBank.get(bank) || { bank, n: 0, total: 0 }
        cur.n++; cur.total += it.nominal
        perBank.set(bank, cur)
      } else if (it.metode === 'tunai') {
        nTunai++; totTunai += it.nominal
      } else {
        nBelum++; totBelum += it.nominal
      }
    }
  }
  const bankList = [...perBank.values()].sort((a, b) => b.total - a.total)
  const totBukuBesar = rows.reduce((s, r) => s + r.nominal, 0)
  const rkKeluar = [
    ...(props.hasil?.semua || []).filter(r => r.arah === 'D' && (Number(r.nominal) || 0) > 0),
    ...rkPembandingTrx.value,
  ]
  const nMutasiRk = rkKeluar.length
  const totMutasiRk = rkKeluar.reduce((s, r) => s + (Number(r.nominal) || 0), 0)
  const selisihTunai = totBukuBesar - totTransfer
  return { rows, bankList, nTransfer, totTransfer, nTunai, totTunai, nBelum, totBelum, totBukuBesar, nMutasiRk, totMutasiRk, selisihTunai }
})

const daftarKategoriPembanding = computed(() => {
  const list = ringkasPembanding.value.bankList.map(b => ({
    key: `bank:${b.bank}`,
    label: `Transfer ${b.bank}`,
    n: b.n,
    total: b.total,
  }))
  if (ringkasPembanding.value.nTunai > 0) {
    list.push({ key: 'tunai', label: 'Tunai / Cash', n: ringkasPembanding.value.nTunai, total: ringkasPembanding.value.totTunai })
  }
  if (ringkasPembanding.value.nBelum > 0) {
    list.push({ key: 'belum', label: 'Belum dicek', n: ringkasPembanding.value.nBelum, total: ringkasPembanding.value.totBelum })
  }
  return list
})

const semuaPembandingTampil = computed(() => daftarKategoriPembanding.value.every(k => !sembunyiKategori[k.key]))
function toggleSemuaPembanding(checked) {
  for (const k of daftarKategoriPembanding.value) sembunyiKategori[k.key] = !checked
  if (refRincianPembanding.value) refRincianPembanding.value.open = true
}
function toggleKategoriPembanding(key, checked) {
  sembunyiKategori[key] = !checked
  if (refRincianPembanding.value) refRincianPembanding.value.open = true
}

const barisPembandingTampil = computed(() => ringkasPembanding.value.rows.filter(r => !sembunyiKategori[r.katKey]))
const totalPembandingTampil = computed(() => barisPembandingTampil.value.reduce((s, r) => s + r.nominal, 0))

const ringkasanTab = computed(() => {
  if (!posList.value.length) return 'belum ada berkas'
  const aktif = posList.value.filter(p => p.jenis !== 'lewati')
  return `${posList.value.length} pos · ${aktif.length} siap cetak`
})
watch(ringkasanTab, v => emit('ringkas', v), { immediate: true })

// Baca teks PDF halaman per halaman memakai pdfjs-dist
async function bacaTeksPdf(file) {
  const pdfjs = await import('pdfjs-dist')
  pdfjs.GlobalWorkerOptions.workerSrc = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise
  const pages = []
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i)
    const c = await page.getTextContent()
    // Susun per baris berdasarkan koordinat y
    const perY = []
    for (const it of c.items) {
      const str = String(it.str || '').trim()
      if (!str) continue
      const y = Math.round((it.transform?.[5] || 0) * 2) / 2
      const x = it.transform?.[4] || 0
      let baris = perY.find(b => Math.abs(b.y - y) <= 2.5)
      if (!baris) { baris = { y, parts: [] }; perY.push(baris) }
      baris.parts.push({ x, str })
    }
    perY.sort((a, b) => b.y - a.y)
    pages.push(perY.map(b => b.parts.sort((a, z) => a.x - z.x).map(p => p.str).join(' ')).join('\n'))
  }
  return pages.join('\n')
}

async function unggahBukuBesar(ev) {
  const file = ev.target.files?.[0]
  ev.target.value = ''
  if (!file) return
  sibuk.value = true; err.value = ''; pesan.value = `Membaca ${file.name}…`
  try {
    let res
    if (/\.xlsx$/i.test(file.name)) {
      const readXlsx = (await import('read-excel-file/browser')).default
      const namaSheets = await (await import('read-excel-file/browser')).readSheetNames(file)
      const sheets = []
      for (const nm of namaSheets) {
        const rows = await bacaSheetExcel(file, f => readXlsx(f, { sheet: nm }))
        sheets.push({ nama: nm, rows })
      }
      res = parseExcelDaftarBeban(sheets)
      sumberLabel.value = `Excel (${file.name})`
    } else {
      const teks = await bacaTeksPdf(file)
      res = parseBukuBesarAccurate(teks)
      sumberLabel.value = `Buku Besar Accurate (${file.name})`
    }
    if (!res.akun.length) throw new Error('Tidak ditemukan akun Beban Usaha pada berkas ini. Pastikan format Buku Besar Rinci Accurate atau Excel Daftar Beban.')
    akunMentah.value = res.akun
    metaKasBank.value = res.metaKasBank || null
    if (res.namaPt && !identitas.namaPt) identitas.namaPt = res.namaPt
    if (res.tahun) tahunData.value = res.tahun
    pesan.value = `Berhasil membaca ${res.akun.length} pos Beban Usaha.`
  } catch (e) {
    err.value = e.message || String(e)
  } finally {
    sibuk.value = false
  }
}

async function unggahLabaRugi(ev) {
  const file = ev.target.files?.[0]
  ev.target.value = ''
  if (!file) return
  sibuk.value = true; err.value = ''; pesan.value = `Membaca Laba Rugi ${file.name}…`
  try {
    const teks = await bacaTeksPdf(file)
    const res = parseLabaRugiAccurate(teks)
    if (!res.pos.length) throw new Error('Tidak ditemukan bagian Beban Operasi / Beban Usaha di PDF Laba Rugi.')
    lrPos.value = res.pos
    if (res.namaPt && !identitas.namaPt) identitas.namaPt = res.namaPt
    pesan.value = `Berhasil membaca ${res.pos.length} pos dari Laba Rugi.`
  } catch (e) {
    err.value = e.message || String(e)
  } finally {
    sibuk.value = false
  }
}

function ambilDariRekeningKoran() {
  err.value = ''
  const res = bebanDariRekeningKoran(props.hasil)
  if (!res.akun.length) {
    err.value = 'Belum ada transaksi beban di Tab 1 (Rekening Koran).'
    return
  }
  akunMentah.value = res.akun
  sumberLabel.value = 'Rekening Koran (Tab 1)'
  if (res.tahun) tahunData.value = res.tahun
  pesan.value = `Mengambil ${res.akun.length} pos dari Rekening Koran.`
}

async function unggahRekeningPembanding(ev) {
  const semua = [...(ev.target.files || [])].filter(f => JENIS_DITERIMA.test(f.name))
  ev.target.value = ''
  if (!semua.length) {
    err.value = 'Tidak ada berkas rekening koran yang didukung (PDF/XLSX/CSV/TXT/gambar) di pilihan tersebut.'
    return
  }
  sibuk.value = true; err.value = ''
  const baru = []
  let ok = 0, gagal = 0
  try {
    for (let i = 0; i < semua.length; i++) {
      const f = semua[i]
      pesan.value = `Membaca rekening koran pembanding (${i + 1}/${semua.length}): ${f.name}…`
      try {
        const r = await bacaBerkasRekening(f, { lapor: t => { pesan.value = `(${i + 1}/${semua.length}) ${f.name}: ${t}` } })
        const namaBank = rapikanNamaBank(r.bank) || rapikanNamaBank(f.name) || ''
        for (const t of (r.trx || [])) {
          if (t.arah === 'D' && t.nominal > 0) baru.push({ tgl: t.tgl, nominal: t.nominal, arah: 'D', bank: namaBank, ket: t.ket })
        }
        ok++
      } catch {
        gagal++
      }
    }
    rkPembandingTrx.value = [...rkPembandingTrx.value, ...baru]
    rkPembandingBerkas.value += ok
    pesan.value = `Rekening koran pembanding dimuat: ${ok} berkas (${baru.length} mutasi keluar)${gagal ? `, ${gagal} berkas gagal dibaca` : ''}. Transaksi yang tidak ada di rekening koran ditandai Tunai (cash).`
  } finally {
    sibuk.value = false
  }
}

function hapusRekeningPembanding() {
  rkPembandingTrx.value = []
  rkPembandingBerkas.value = 0
}

async function unggahKop(ev, jenis) {
  const file = ev.target.files?.[0]
  ev.target.value = ''
  if (!file) return
  sibuk.value = true; err.value = ''
  try {
    const res = await bacaGambarKop(file, { potongHalaman: jenis === 'kop' })
    if (jenis === 'kop') {
      kop.value = res.kop
      if (res.footer && !footer.value) footer.value = res.footer
      const w = await ekstrakWarnaKop(res.kop.dataUrl)
      warnaKop.value = w
      if (w?.utama && ikutWarnaKop.value) warnaManual.value = w.utama
      if (res.footer) pesan.value = 'Kop surat & footer otomatis dipotong dari halaman penuh.'
    } else {
      footer.value = res.kop
    }
  } catch (e) {
    err.value = `Gagal membaca ${jenis}: ${e.message || e}`
  } finally {
    sibuk.value = false
  }
}

function toggleBaris(namaPos, itemId, val) {
  if (!manualPerPos[namaPos]) manualPerPos[namaPos] = {}
  manualPerPos[namaPos][itemId] = val
}

function resetManualPos(namaPos) {
  delete manualPerPos[namaPos]
}

function tambahDariKamus(itemId, katKey, targetNom) {
  const kamus = KAMUS_ITEM[katKey]?.items || []
  if (!kamus.length) return
  const list = []
  let sisa = Math.max(0, Math.round(Number(targetNom) || 0))
  for (const it of kamus.slice(0, 4)) {
    if (sisa <= 0) break
    const qty = Math.max(1, Math.floor((sisa * 0.45) / it.harga))
    const tot = qty * it.harga
    if (tot <= sisa) {
      list.push({ nama: it.nama, satuan: it.satuan, qty, harga: it.harga, total: tot })
      sisa -= tot
    }
  }
  if (sisa > 0) list.push({ nama: kamus[0].nama, satuan: 'paket', qty: 1, harga: sisa, total: sisa })
  rincianItem[itemId] = list
}

function tambahBarisItem(itemId) {
  if (!rincianItem[itemId]) rincianItem[itemId] = []
  rincianItem[itemId].push({ nama: '', satuan: 'pcs', qty: 1, harga: 0, total: 0 })
}

async function tambahLampiranPos(namaPos, ev) {
  const files = [...(ev.target.files || [])]
  ev.target.value = ''
  if (!files.length) return
  if (!lampiranPos[namaPos]) lampiranPos[namaPos] = []
  for (const f of files) {
    lampiranPos[namaPos].push({ nama: f.name, data: new Uint8Array(await f.arrayBuffer()) })
  }
}

function unduhBlob(bytes, nama, tipe) {
  const blob = new Blob([bytes], { type: tipe })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob); a.download = nama; a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}

function unduhExcel() {
  const bytes = xlsxDaftarBeban({
    namaPt: identitas.namaPt,
    tahun: tahunData.value,
    sumber: sumberLabel.value || 'Buku Besar',
    rekonsiliasi: rekonsiliasi.value,
    posList: posList.value,
  })
  const ptAman = (identitas.namaPt || 'Beban_Usaha').replace(/[\\/:*?"<>|]+/g, ' ').trim().replace(/\s+/g, '_')
  unduhBlob(bytes, `Daftar_Beban_${ptAman}_${tahunData.value}.xlsx`, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
}

// Gunakan warna khas masing-masing format (tidak lagi terkunci di warna gaya #1),
// kecuali jika "Ikuti warna kop surat" aktif dan kop sudah diunggah, atau Kombinasi Unik sedang aktif.
function opsiPdf(targetFormatId = null) {
  const fId = targetFormatId || formatId.value
  const fObj = FORMAT_BEBAN.find(x => x.id === fId) || formatAktif.value
  const warnaUtama = (ikutWarnaKop.value && warnaKop.value?.utama)
    ? warnaKop.value.utama
    : warnaManualDiubah.value
      ? warnaManual.value
      : kombinasiAktif.value?.palet?.utama || fObj.warna
  const warnaSekunder = (ikutWarnaKop.value && warnaKop.value?.warna2)
    ? warnaKop.value.warna2
    : kombinasiAktif.value?.palet?.warna2 || fObj.warna2
  return {
    formatId: fId,
    warnaUtama,
    warnaSekunder,
    fontOverride: kombinasiAktif.value?.font?.id || '',
    kop: kop.value,
    footer: footer.value,
    identitas: { ...identitas },
  }
}

function labelOpsiPos(kat, val) {
  const found = daftarOpsiGayaPos(kat).find(o => o.val === val)
  return found ? `${found.no}. ${found.nama}` : namaGayaVal(val)
}

function kunciGayaUntukPos(p) {
  const kat = p.katGaya || (p.jenis === 'slip-gaji' ? 'gaji' : deteksiKategoriVendor(p.nama))
  const val = getGayaPos(kat, p.nama)
  // Hormati pilihan dropdown Tahap 2: jika jenis === 'invoice-vendor' → pakai gaya invoice;
  // jika jenis dokumen internal (reimbursement, slip-gaji, spd, bkk, dll.) → pakai gaya dokumen internal.
  if (p.jenis === 'invoice-vendor') {
    const id = val.startsWith('inv:') ? val.slice(4) : (KATEGORI_VENDOR.find(k => k.id === kat)?.formatBawaan || FORMAT_INVOICE_BEBAN[0].id)
    return { kat, tipe: 'inv', id }
  }
  const id = val.startsWith('int:') ? val.slice(4) : formatId.value
  return { kat, tipe: 'int', id }
}

function buatPdfPosEfektif(p, items) {
  const g = kunciGayaUntukPos(p)
  if (g.tipe === 'inv') {
    const katVendor = g.kat === 'gaji' ? 'operasional' : g.kat
    const invList = []
    let urutInv = 1
    const ROTASI_LAINNYA = ['operasional', 'konsumsi', 'maintenance', 'pantry', 'cetak']
    items.forEach((it, i) => {
      const pecahan = katVendor === 'atk' && !it.items?.length && it.nominal > 2_500_000
        ? pecahNominalKeBanyakInvoice(it.nominal, 2_500_000, 1_800_000)
        : katVendor === 'operasional' && !it.items?.length && it.nominal > 3_500_000
          ? pecahNominalKeBanyakInvoice(it.nominal, 3_500_000, 3_000_000)
          : [it.nominal]
      pecahan.forEach((nomBagian, j) => {
        const subKat = katVendor === 'operasional' && pecahan.length > 1
          ? ROTASI_LAINNYA[(i + j) % ROTASI_LAINNYA.length]
          : katVendor
        const vendor = pilihVendorBawaan(subKat, (p.idx || 1) - 1 + j)
        invList.push({
          posIdx: p.idx || 1,
          posNama: p.nama,
          kategori: subKat,
          tgl: it.tgl || '',
          noInvoice: buatNoInvoiceVendor(vendor.kode, it.tgl, urutInv++),
          noOrder: it.noJurnal || '',
          uraian: it.ket || p.nama,
          vendor,
          formatId: g.id,
          diskon: 0,
          modePpn: g.id === 'korporat-pkp' ? 'exclude' : 'tanpa',
          tarifPpn: 11,
          lunas: true,
          catatan: '',
          items: pecahan.length === 1 && it.items?.length ? it.items : pecahNominalKeItem(nomBagian, subKat, i + j),
        })
      })
    })
    return buatPdfInvoiceBeban(invList, { formatId: g.id, variasi: variasiAktifPdf(), klien: { ...identitas } })
  }
  return buatPdfPos(p, { ...opsiPdf(g.id), items })
}

function namaFilePos(p, akhiran = '', ekst = 'pdf') {
  const bersih = p.nama.replace(/^Beban\s+/i, '')
  const g = kunciGayaUntukPos(p)
  const dasar = p.jenis === 'slip-gaji' ? 'Rekap Gaji Karyawan' : g.tipe === 'inv' ? `Invoice ${bersih}` : `Rekap ${bersih}`
  return `${dasar}${akhiran}.${ekst}`
}

function unduhPdfPos(p, versi = '55') {
  const daftar = versi === '100' ? p.semua : p.terpilih
  if (!daftar.length) return
  const bytes = buatPdfPosEfektif(p, daftar)
  unduhBlob(bytes, namaFilePos(p, versi === '100' ? ' (100%)' : '', 'pdf'), 'application/pdf')
}

function unduhWordPos(p, versi = '55') {
  const daftar = versi === '100' ? p.semua : p.terpilih
  if (!daftar.length) return
  const g = kunciGayaUntukPos(p)
  const bytes = buatDocxPos(p, { ...opsiPdf(g.tipe === 'int' ? g.id : formatId.value), items: daftar })
  unduhBlob(bytes, namaFilePos(p, versi === '100' ? ' (100%)' : '', 'docx'), 'application/vnd.openxmlformats-officedocument.wordprocessingml.document')
}

function kumpulkanDokumenPos({ pakaiPdf = true, pakaiWord = true } = {}) {
  const berkas = []
  const lampiran = []
  const oPdf = opsiPdf()
  for (const p of posList.value) {
    const folder = `${p.idx}. ${p.nama.replace(/^Beban\s+/i, '').replace(/[\\/:*?"<>|]+/g, ' ').trim()}`
    for (const l of (lampiranPos[p.nama] || [])) {
      lampiran.push({ path: `${folder}/${l.nama}`, data: l.data })
    }
    if (p.jenis === 'lewati') continue
    const g = kunciGayaUntukPos(p)
    const fInt = g.tipe === 'int' ? g.id : formatId.value
    const oPos = opsiPdf(fInt)
    if ((modeCakupan.value === '55' || modeCakupan.value === 'keduanya') && p.terpilih.length) {
      if (pakaiPdf) berkas.push({ path: `${folder}/${namaFilePos(p, '', 'pdf')}`, data: buatPdfPosEfektif(p, p.terpilih) })
      if (pakaiWord) berkas.push({ path: `${folder}/${namaFilePos(p, '', 'docx')}`, data: buatDocxPos(p, { ...oPos, items: p.terpilih }) })
      if (sertakanSisa.value && p.sisa.length) {
        if (pakaiPdf) berkas.push({ path: `${folder}/${namaFilePos(p, ' Sisa', 'pdf')}`, data: buatPdfSisa(p, { ...oPos, items: p.sisa }) })
        if (pakaiWord) berkas.push({ path: `${folder}/${namaFilePos(p, ' Sisa', 'docx')}`, data: buatDocxSisa(p, { ...oPos, items: p.sisa }) })
      }
    }
    if ((modeCakupan.value === '100' || modeCakupan.value === 'keduanya') && p.semua.length) {
      const akh = modeCakupan.value === 'keduanya' ? ' (100%)' : ''
      if (pakaiPdf) berkas.push({ path: `${folder}/${namaFilePos(p, akh, 'pdf')}`, data: buatPdfPosEfektif(p, p.semua) })
      if (pakaiWord) berkas.push({ path: `${folder}/${namaFilePos(p, akh, 'docx')}`, data: buatDocxPos(p, { ...oPos, items: p.semua }) })
    }
  }
  return { berkas, lampiran }
}

function buatZipBytes() {
  if (!posList.value.length) return null
  const excelBytes = xlsxDaftarBeban({
    namaPt: identitas.namaPt,
    tahun: tahunData.value,
    sumber: sumberLabel.value || 'Buku Besar',
    rekonsiliasi: rekonsiliasi.value,
    posList: posList.value,
  })
  const { berkas, lampiran } = kumpulkanDokumenPos({ pakaiPdf: true, pakaiWord: sertakanWord.value })
  return kemasZipBeban({ namaPt: identitas.namaPt, excelBytes, berkasPdf: berkas, lampiran })
}

function cekIdentitasWajib() {
  const kurang = []
  if (!String(identitas.namaPt || '').trim()) kurang.push('Nama PT')
  if (!String(identitas.alamatPt || '').trim()) kurang.push('Alamat PT')
  if (!String(identitas.kapTujuan || '').trim()) kurang.push('KAP Tujuan')
  if (!String(identitas.pemohon || '').trim()) kurang.push('Nama Pemohon')
  if (!String(identitas.jabPemohon || '').trim()) kurang.push('Jabatan Pemohon')
  if (!String(identitas.direktur || '').trim()) kurang.push('Nama Direktur / Penyetuju')
  if (!String(identitas.jabDirektur || '').trim()) kurang.push('Jabatan Penyetuju')
  if (kurang.length) {
    throw new Error(`Lengkapi dulu Identitas PT yang wajib diisi (*): ${kurang.join(', ')}.`)
  }
}

function unduhPdfSaja() {
  err.value = ''
  try {
    cekIdentitasWajib()
    const { berkas } = kumpulkanDokumenPos({ pakaiPdf: true, pakaiWord: false })
    if (!berkas.length) throw new Error('Belum ada pos aktif untuk dicetak ke PDF.')
    const bytes = kemasZipBeban({ namaPt: identitas.namaPt, excelBytes: null, berkasPdf: berkas, lampiran: [] })
    const ptAman = (identitas.namaPt || 'Beban_Usaha').replace(/[\\/:*?"<>|]+/g, ' ').trim()
    unduhBlob(bytes, `${ptAman} - Beban Usaha (PDF).zip`, 'application/zip')
  } catch (e) {
    err.value = e.message || String(e)
  }
}

function unduhWordSaja() {
  err.value = ''
  try {
    cekIdentitasWajib()
    const { berkas } = kumpulkanDokumenPos({ pakaiPdf: false, pakaiWord: true })
    if (!berkas.length) throw new Error('Belum ada pos aktif untuk dicetak ke Word.')
    const bytes = kemasZipBeban({ namaPt: identitas.namaPt, excelBytes: null, berkasPdf: berkas, lampiran: [] })
    const ptAman = (identitas.namaPt || 'Beban_Usaha').replace(/[\\/:*?"<>|]+/g, ' ').trim()
    unduhBlob(bytes, `${ptAman} - Beban Usaha (Word).zip`, 'application/zip')
  } catch (e) {
    err.value = e.message || String(e)
  }
}

function unduhZip() {
  err.value = ''
  try {
    cekIdentitasWajib()
    const bytes = buatZipBytes()
    if (!bytes) throw new Error('Belum ada data Beban Usaha.')
    if (identitas.namaPt.trim()) {
      let pemInt = pemakaian.value
      let pemInv = pemakaianInv.value
      for (const p of posList.value) {
        if (p.jenis === 'lewati') continue
        const g = kunciGayaUntukPos(p)
        if (g.tipe === 'inv') pemInv = catatPemakaianInvBeban(pemInv, g.id, identitas.namaPt, identitas.kapTujuan)
        else pemInt = catatPemakaianFormat(pemInt, g.id, identitas.namaPt, identitas.kapTujuan)
      }
      pemakaian.value = pemInt
      simpanPemakaianFormat(pemakaian.value)
      pemakaianInv.value = pemInv
      simpanPemakaianInvBeban(pemakaianInv.value)
      if (kombinasiAktif.value) {
        riwayatSidikJari.value = catatSidikJariKap(riwayatSidikJari.value, {
          kap: identitas.kapTujuan,
          tahun: tahunData.value,
          sidikJari: kombinasiAktif.value.sidikJari,
          pt: identitas.namaPt,
          ringkas: kombinasiAktif.value.ringkas,
        })
        simpanSidikJariKap(riwayatSidikJari.value)
      }
    }
    const ptAman = (identitas.namaPt || 'Beban_Usaha').replace(/[\\/:*?"<>|]+/g, ' ').trim()
    unduhBlob(bytes, `${ptAman} - Beban Usaha.zip`, 'application/zip')
    pesan.value = `ZIP Beban Usaha diunduh dan gaya tiap pos dicatat untuk ${identitas.namaPt || 'PT ini'} (${identitas.kapTujuan}).`
  } catch (e) {
    err.value = e.message || String(e)
  }
}

defineExpose({
  dokumen: () => ({ zip: posList.value.length ? buatZipBytes() : null }),
})
</script>

<template>
  <div class="bu">
    <!-- Bagian 1: Sumber Data & Identitas -->
    <section class="panel">
      <div class="kepala-panel">
        <b>1. Sumber Data &amp; Identitas PT</b>
        <span class="kecil">Semua berkas diproses di browser ini, tidak dikirim ke server.</span>
      </div>
      <div class="baris-aksi">
        <label class="btn utama">
          Unggah Buku Besar (PDF Accurate / Excel)
          <input type="file" accept=".pdf,.xlsx" hidden @change="unggahBukuBesar">
        </label>
        <label class="btn">
          Unggah Laba Rugi (PDF Accurate, opsional)
          <input type="file" accept=".pdf" hidden @change="unggahLabaRugi">
        </label>
        <button type="button" class="btn" :disabled="!hasil?.beban?.rows?.length" @click="ambilDariRekeningKoran">
          Ambil dari Tab Rekening Koran
        </button>
        <label class="btn">
          Unggah Rekening Koran (Pembanding)
          <input type="file" multiple :accept="AKSEN_TERIMA" hidden @change="unggahRekeningPembanding">
        </label>
        <label class="btn">
          Pilih Folder Rekening Koran
          <input type="file" webkitdirectory directory multiple hidden @change="unggahRekeningPembanding">
        </label>
        <span v-if="sumberLabel" class="chip">{{ sumberLabel }}</span>
        <span v-if="rkPembandingBerkas" class="chip">
          Pembanding RK: {{ rkPembandingBerkas }} berkas · {{ rkPembandingTrx.length }} mutasi keluar
          <button type="button" class="x-pt" title="Hapus rekening koran pembanding" @click="hapusRekeningPembanding">×</button>
        </span>
      </div>
      <p v-if="pesan" class="info">{{ pesan }}</p>
      <p v-if="err" class="galat">{{ err }}</p>

      <div class="grid-form">
        <label><span>Nama PT <span class="wajib">*</span></span><input v-model="identitas.namaPt" :class="{ kosong: !identitas.namaPt.trim() }" placeholder="Wajib diisi, mis. PT Bina Insani Tour"></label>
        <label><span>Alamat PT <span class="wajib">*</span><small v-if="identitas.kota" style="font-weight:400;margin-left:4px">(Kota: {{ identitas.kota }})</small></span><input v-model="identitas.alamatPt" :class="{ kosong: !identitas.alamatPt.trim() }" placeholder="Wajib diisi, mis. Jl. Raya No. 10, Rangkasbitung"></label>
        <label><span>KAP Tujuan <span class="wajib">*</span></span>
          <select v-model="identitas.kapTujuan" :class="{ kosong: !identitas.kapTujuan }">
            <option value="">-- Wajib pilih KAP Tujuan --</option>
            <option v-for="k in DAFTAR_KAP" :key="k" :value="k">{{ k }}</option>
          </select>
        </label>
        <label><span>Nama Pemohon <span class="wajib">*</span></span><input v-model="identitas.pemohon" :class="{ kosong: !identitas.pemohon.trim() }" placeholder="Wajib diisi, mis. Amalia"></label>
        <label><span>Jabatan Pemohon <span class="wajib">*</span></span><input v-model="identitas.jabPemohon" :class="{ kosong: !identitas.jabPemohon.trim() }" placeholder="Wajib diisi, mis. Staf Admin"></label>
        <label><span>Nama Direktur / Penyetuju <span class="wajib">*</span></span><input v-model="identitas.direktur" :class="{ kosong: !identitas.direktur.trim() }" placeholder="Wajib diisi, mis. Yos Meilano"></label>
        <label><span>Jabatan Penyetuju <span class="wajib">*</span></span><input v-model="identitas.jabDirektur" :class="{ kosong: !identitas.jabDirektur.trim() }" placeholder="Wajib diisi, mis. Direktur Utama"></label>
      </div>

      <div class="kop-baris">
        <label class="btn">
          {{ kop ? 'Ganti Kop Surat ✓' : 'Unggah Kop Surat (PNG/JPG/PDF)' }}
          <input type="file" accept=".png,.jpg,.jpeg,.webp,.pdf" hidden @change="e => unggahKop(e, 'kop')">
        </label>
        <button v-if="kop" type="button" class="btn kecil-btn" @click="kop = null; warnaKop = null">Hapus kop</button>
        <label class="btn">
          {{ footer ? 'Ganti Footer ✓' : 'Unggah Footer (opsional)' }}
          <input type="file" accept=".png,.jpg,.jpeg,.webp,.pdf" hidden @change="e => unggahKop(e, 'footer')">
        </label>
        <button v-if="footer" type="button" class="btn kecil-btn" @click="footer = null">Hapus footer</button>
        <label class="cek-inline"><input type="checkbox" v-model="ikutWarnaKop"> Ikuti warna kop surat</label>
        <label class="cek-inline">Warna aksen <input type="color" v-model="warnaManual" :disabled="ikutWarnaKop && !!warnaKop" @input="warnaManualDiubah = true"></label>
        <span v-if="warnaKop" class="chip">Warna kop terdeteksi: {{ warnaKop.utama }}</span>
      </div>
    </section>

    <!-- Bagian 2: Tahap 1 Rekonsiliasi & Pembanding RK -->
    <section v-if="posList.length" class="panel">
      <div class="kepala-panel">
        <b>2. Rekonsiliasi (100%) &amp; Pembanding Rekening Koran</b>
        <button type="button" class="btn utama" @click="unduhExcel">Unduh Excel Daftar Beban (100%, 3 sheet)</button>
      </div>

      <div class="tabel-wrap">
        <table class="tbl">
          <thead>
            <tr>
              <th>Kode</th>
              <th>Pos Beban Usaha</th>
              <th class="num">Laporan Keuangan (Rp)</th>
              <th class="num">Buku Besar (Rp)</th>
              <th class="num">Transfer (RK)</th>
              <th class="num">Tunai (Cash)</th>
              <th class="num">Selisih</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="r in rekonsiliasi.rows" :key="r.nama">
              <td>{{ r.kode || '-' }}</td>
              <td>{{ r.nama }}</td>
              <td class="num">
                <input
                  type="number"
                  class="inp-num"
                  :value="r.lapkeu"
                  @change="e => targetLrManual[r.nama] = Number(e.target.value) || 0"
                >
              </td>
              <td class="num">{{ rupiah(r.bukuBesar) }}</td>
              <td class="num">{{ rupiah(pembandingPerPos.per[r.nama]?.transfer || 0) }}</td>
              <td class="num">{{ rupiah(pembandingPerPos.per[r.nama]?.tunai || 0) }}</td>
              <td class="num">{{ rupiah(r.selisih) }}</td>
              <td><span class="status" :class="r.selisih === 0 ? 'ok' : 'warn'">{{ r.status }}</span></td>
            </tr>
          </tbody>
          <tfoot>
            <tr>
              <th colspan="2">Total Beban Usaha</th>
              <th class="num">{{ rupiah(rekonsiliasi.totalLapkeu) }}</th>
              <th class="num">{{ rupiah(rekonsiliasi.totalBukuBesar) }}</th>
              <th class="num">{{ rupiah(pembandingPerPos.totTransfer) }}</th>
              <th class="num">{{ rupiah(pembandingPerPos.totTunai) }}</th>
              <th class="num">{{ rupiah(rekonsiliasi.totalSelisih) }}</th>
              <th><span class="status" :class="rekonsiliasi.totalSelisih === 0 ? 'ok' : 'warn'">{{ rekonsiliasi.totalSelisih === 0 ? 'SESUAI' : 'SELISIH' }}</span></th>
            </tr>
          </tfoot>
        </table>
      </div>

      <!-- Ringkasan hasil pembanding Rekening Koran / Kas-Bank (semua transaksi, dipisah per bank & tunai) -->
      <div v-if="ringkasPembanding.rows.length" class="box-pembanding">
        <div class="baris-aksi">
          <b>Perbandingan Buku Besar vs Rekening Koran:</b>
          <span class="chip">Buku Besar: {{ ringkasPembanding.rows.length }} trx · <b>{{ rupiah(ringkasPembanding.totBukuBesar) }}</b></span>
          <span class="chip">Mutasi Keluar RK: {{ ringkasPembanding.nMutasiRk }} trx · <b>{{ rupiah(ringkasPembanding.totMutasiRk) }}</b></span>
          <span class="status ok">Cocok di RK (Transfer): {{ ringkasPembanding.nTransfer }} trx · {{ rupiah(ringkasPembanding.totTransfer) }}</span>
          <span class="status warn">Selisih / Tunai (tidak di RK): {{ ringkasPembanding.nTunai }} trx · {{ rupiah(ringkasPembanding.selisihTunai) }}</span>
          <span v-if="ringkasPembanding.nBelum" class="chip">Belum dicek: {{ ringkasPembanding.nBelum }} · {{ rupiah(ringkasPembanding.totBelum) }}</span>
        </div>
        <div v-if="ringkasPembanding.bankList.length" class="baris-aksi">
          <span class="kecil"><b>Per Bank:</b></span>
          <span v-for="b in ringkasPembanding.bankList" :key="b.bank" class="status ok">
            Transfer {{ b.bank }}: {{ b.n }} · {{ rupiah(b.total) }}
          </span>
        </div>
        <details ref="refRincianPembanding" class="blok-daftar-pt" style="border-top:0;padding-top:4px">
          <summary class="sub-hdr">
            <b>Lihat rincian hasil pembanding per transaksi</b>
            <div class="cek-pembanding" @click.stop>
              <label class="cek-inline">
                <input type="checkbox" :checked="semuaPembandingTampil" @change="e => toggleSemuaPembanding(e.target.checked)">
                Semua ({{ ringkasPembanding.rows.length }})
              </label>
              <label v-for="k in daftarKategoriPembanding" :key="k.key" class="cek-inline">
                <input type="checkbox" :checked="!sembunyiKategori[k.key]" @change="e => toggleKategoriPembanding(k.key, e.target.checked)">
                {{ k.label }} ({{ k.n }})
              </label>
            </div>
            <span class="kecil">klik untuk buka / ubah metode</span>
          </summary>
          <div class="isi-daftar-pt tabel-wrap">
            <table class="tbl">
              <thead>
                <tr>
                  <th>Pos</th>
                  <th>Tanggal</th>
                  <th>Uraian</th>
                  <th class="num">Nominal (Rp)</th>
                  <th>Masuk ke (Bank / Cash)</th>
                  <th>Ubah Metode</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="r in barisPembandingTampil" :key="r.pos + '|' + r.id">
                  <td>{{ r.pos }}</td>
                  <td>{{ r.tgl }}</td>
                  <td>{{ r.ket }}</td>
                  <td class="num">{{ rupiah(r.nominal) }}</td>
                  <td>
                    <span v-if="r.metode === 'transfer'" class="status ok">Transfer Bank — {{ r.bank }}</span>
                    <span v-else-if="r.metode === 'tunai'" class="status warn">Tunai / Cash</span>
                    <span v-else class="chip">Belum dicek</span>
                  </td>
                  <td>
                    <select class="sel-metode" :value="r.metode" @change="e => metodeEdit[r.id] = e.target.value" aria-label="Hasil pembanding pembayaran">
                      <option value="">Belum dicek</option>
                      <option value="transfer">Transfer Bank{{ r.bank ? ` (${r.bank})` : '' }}</option>
                      <option value="tunai">Tunai / Cash</option>
                    </select>
                  </td>
                </tr>
                <tr v-if="!barisPembandingTampil.length">
                  <td colspan="6" class="kecil">Centang minimal satu kategori di atas untuk menampilkan transaksi.</td>
                </tr>
              </tbody>
              <tfoot v-if="barisPembandingTampil.length">
                <tr>
                  <th colspan="3">Total Ditampilkan ({{ barisPembandingTampil.length }} transaksi)</th>
                  <th class="num">{{ rupiah(totalPembandingTampil) }}</th>
                  <th colspan="2"></th>
                </tr>
              </tfoot>
            </table>
          </div>
        </details>
      </div>
    </section>

    <!-- Bagian 3: Pemilih Format, Gaya & Filter Sampling per Pos Beban Usaha -->
    <section class="panel">
      <div class="kepala-panel">
        <b>3. Pilih Format, Gaya &amp; Sampling per Pos Beban Usaha (Lintas KAP)</b>
        <div v-if="kapAktifPanel" class="baris-aksi">
          <button type="button" class="btn utama kecil-btn" @click="acakKombinasiUnik">
            Acak Kombinasi Unik (Anti-Habis)
          </button>
          <button type="button" class="btn kecil-btn" @click="pilihOtomatisBelumDipakai">
            Pilih gaya belum terpakai
          </button>
        </div>
      </div>

      <div v-if="kombinasiAktif && kapAktifPanel" class="baris-aksi">
        <span class="chip-persen">
          Sidik Jari: {{ kombinasiAktif.sidikJari }} · {{ kombinasiAktif.ringkas }} · Unik di {{ kapAktifPanel }}
        </span>
        <button type="button" class="btn kecil-btn" @click="resetKombinasiAktif">Reset variasi</button>
      </div>

      <!-- Langkah 1: Tombol Pilih KAP -->
      <div class="langkah-kap">
        <span class="kecil"><b>1. Pilih KAP:</b></span>
        <div class="pil-grup" style="flex-wrap:wrap">
          <button
            v-for="k in DAFTAR_KAP"
            :key="k"
            type="button"
            :class="{ on: kapAktifPanel === k }"
            @click="pilihKapPanel(k)"
          >{{ k }}</button>
        </div>
      </div>

      <!-- Filter Sampling (pindah ke sini agar satu tempat dengan pemilihan gaya & unduh pos) -->
      <div class="kontrol-t2">
        <div class="pil-grup" role="group" aria-label="Cakupan cetak">
          <button type="button" :class="{ on: modeCakupan === '55' }" @click="modeCakupan = '55'">Sampling (&gt;55%)</button>
          <button type="button" :class="{ on: modeCakupan === '100' }" @click="modeCakupan = '100'">Semua (100%)</button>
          <button type="button" :class="{ on: modeCakupan === 'keduanya' }" @click="modeCakupan = 'keduanya'">Keduanya (&gt;55% &amp; 100%)</button>
        </div>
        <label class="cek-inline" v-if="modeCakupan !== '100'">
          Target minimal (%) <input type="number" v-model.number="targetPersen" min="10" max="100" class="inp-persen">
        </label>
        <label class="cek-inline"><input type="checkbox" v-model="gabungTgl"> Gabung baris bertanggal sama</label>
        <label class="cek-inline" v-if="modeCakupan !== '100'"><input type="checkbox" v-model="sertakanSisa"> Sertakan PDF Rekap Sisa</label>
      </div>

      <p v-if="!kapAktifPanel" class="kecil">
        Pilih salah satu tombol <b>KAP</b> di atas terlebih dahulu untuk menampilkan pilihan gaya per pos Beban Usaha.
      </p>

      <!-- Langkah 2: Muncul setelah KAP dipilih -->
      <template v-else>
        <div class="sub-hdr">
          <span class="kecil"><b>2. Pilih Gaya &amp; Unduh per Pos Beban Usaha ({{ kapAktifPanel }}):</b></span>
          <label v-if="posList.length" class="cek-inline">
            <input type="checkbox" v-model="hanyaPosBukuBesar">
            Hanya pos di Buku Besar ({{ kartuPosTampil.length }})
          </label>
        </div>
        <p v-if="daftarBentrokTerpadu.length" class="peringatan">
          Ada {{ daftarBentrokTerpadu.length }} pos dengan gaya yang sudah dipakai di <b>{{ kapAktifPanel }}</b>:
          {{ daftarBentrokTerpadu.map(x => `${x.pos} (${x.gaya} — ${x.pts})`).join('; ') }}. Ganti lewat dropdown atau klik tombol otomatis di kanan atas.
        </p>
        <div class="grid-pos-gaya">
          <div
            v-for="k in kartuPosTampil"
            :key="k.key"
            class="baris-pos-gaya"
            :class="{ bentrok: cekBentrokGayaVal(getGayaPos(k.katId, k.posGl?.nama)).length > 0, buka: k.posGl && bukaPos[k.posGl.nama] }"
          >
            <div class="pos-gaya-info">
              <b :title="k.nama">{{ k.nama }}</b>
              <span v-if="cekBentrokGayaVal(getGayaPos(k.katId, k.posGl?.nama)).length" class="tag-pt sama">
                Terpakai di {{ kapAktifPanel.replace(/^KAP\s+/i, '') }}
              </span>
            </div>
            <div v-if="k.posGl" class="baris-aksi">
              <span class="chip-persen">
                {{ k.posGl.terpilih.length }} tgl ·
                {{ rupiah(k.posGl.totalTerpilih) }}
                ({{ k.posGl.persenTerpilih.toFixed(1) }}%)
              </span>
              <button
                type="button"
                class="btn kecil-btn"
                @click="bukaPos[k.posGl.nama] = !bukaPos[k.posGl.nama]"
              >
                {{ bukaPos[k.posGl.nama] ? '▾ Tutup Rincian' : '▸ Rincian' }}
              </button>
              <label class="btn kecil-btn" title="Lampirkan bukti asli (PDF/gambar) ke folder pos ini di ZIP">
                + Lampiran{{ lampiranPos[k.posGl.nama]?.length ? ` (${lampiranPos[k.posGl.nama].length})` : '' }}
                <input type="file" multiple accept=".pdf,.png,.jpg,.jpeg,.webp" hidden @change="e => tambahLampiranPos(k.posGl.nama, e)">
              </label>
            </div>
            <div class="pos-gaya-kontrol">
              <select
                :value="getGayaPos(k.katId, k.posGl?.nama)"
                class="sel-gaya"
                :aria-label="'Gaya ' + k.nama"
                @change="e => setGayaPos(k.katId, k.posGl?.nama, e.target.value)"
              >
                <option v-for="o in daftarOpsiGayaPos(k.katId)" :key="o.val" :value="o.val">
                  {{ o.no }}. {{ o.nama }}{{ cekBentrokGayaVal(o.val).length ? ' (terpakai di KAP ini)' : '' }}
                </option>
              </select>
              <div class="baris-aksi">
                <button type="button" class="btn kecil-btn" @click="k.posGl ? bukaPratinjauPos(k.posGl) : bukaPratinjauPosGaya(k.katId)">
                  Pratinjau
                </button>
                <button type="button" class="btn kecil-btn" @click="k.posGl ? unduhPdfPos(k.posGl, modeCakupan === '100' ? '100' : '55') : unduhPdfPosGaya(k.katId)">
                  PDF
                </button>
                <button type="button" class="btn kecil-btn" @click="unduhWordPosGaya(k.katId, k.posGl)">
                  Word
                </button>
              </div>
            </div>

            <!-- Rincian transaksi & pecah item (muncul saat tombol Rincian diklik) -->
            <div v-if="k.posGl && bukaPos[k.posGl.nama]" class="pos-rincian-wrap">
              <div class="pos-subbar">
                <span class="kecil">Centang tanggal yang dicetak (target &gt;{{ targetPersen }}%) atau pecah item rincian.</span>
                <button v-if="manualPerPos[k.posGl.nama]" type="button" class="btn kecil-btn" @click="resetManualPos(k.posGl.nama)">Reset otomatis</button>
              </div>
              <div class="tabel-wrap">
                <table class="tbl">
                  <thead>
                    <tr>
                      <th style="width:30px">Pilih</th>
                      <th>Tanggal</th>
                      <th>Uraian</th>
                      <th class="num">Nominal (Rp)</th>
                      <th>Rincian</th>
                    </tr>
                  </thead>
                  <tbody>
                    <template v-for="it in k.posGl.semua" :key="it.id">
                      <tr :class="{ tidak: !k.posGl.terpilihId.has(it.id) }">
                        <td><input type="checkbox" :checked="k.posGl.terpilihId.has(it.id)" @change="e => toggleBaris(k.posGl.nama, it.id, e.target.checked)"></td>
                        <td>{{ it.tgl }}</td>
                        <td><input class="inp-ket" :value="it.ket" @input="e => ketEdit[it.id] = e.target.value"></td>
                        <td class="num">{{ rupiah(it.nominal) }}</td>
                        <td>
                          <button type="button" class="btn kecil-btn" @click="bukaRincian[it.id] = !bukaRincian[it.id]">
                            {{ rincianItem[it.id]?.length ? `${rincianItem[it.id].length} item` : 'Pecah' }}
                          </button>
                        </td>
                      </tr>
                      <tr v-if="bukaRincian[it.id]">
                        <td colspan="5" class="box-rincian">
                          <div class="kamus-bar">
                            <span class="kecil">Isi cepat:</span>
                            <button v-for="(km, kKey) in KAMUS_ITEM" :key="kKey" type="button" class="btn kecil-btn" @click="tambahDariKamus(it.id, kKey, it.nominal)">{{ km.label }}</button>
                            <button type="button" class="btn kecil-btn" @click="tambahBarisItem(it.id)">+ Baris</button>
                            <button v-if="rincianItem[it.id]?.length" type="button" class="btn kecil-btn" @click="delete rincianItem[it.id]">Hapus</button>
                          </div>
                          <div v-if="rincianItem[it.id]?.length" class="rincian-list">
                            <div v-for="(ri, rIdx) in rincianItem[it.id]" :key="rIdx" class="rincian-row">
                              <input v-model="ri.nama" placeholder="Nama barang/jasa">
                              <input v-model.number="ri.qty" type="number" min="1" class="w-sm" @input="ri.total = (ri.qty || 1) * (ri.harga || 0)">
                              <input v-model="ri.satuan" placeholder="satuan" class="w-sm">
                              <input v-model.number="ri.harga" type="number" min="0" class="w-md" @input="ri.total = (ri.qty || 1) * (ri.harga || 0)">
                              <span class="num">{{ rupiah(ri.total) }}</span>
                            </div>
                          </div>
                        </td>
                      </tr>
                    </template>
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      </template>

      <!-- Daftar & Tambah Manual PT Pemakai Format & Gaya (terlipat bawaan agar halaman ringkas) -->
      <details class="blok-daftar-pt">
        <summary class="sub-hdr">
          <b>Daftar PT yang Sudah Menggunakan Format &amp; Gaya ({{ daftarPemakai.length }})</b>
          <span class="kecil">klik untuk buka / tutup</span>
        </summary>
        <div class="isi-daftar-pt">
          <div class="sub-hdr">
            <label class="cek-inline">Filter KAP
              <select v-model="filterKapDaftar">
                <option value="semua">Semua KAP</option>
                <option v-for="k in DAFTAR_KAP" :key="k" :value="k">{{ k }}</option>
              </select>
            </label>
            <button type="button" class="btn kecil-btn" @click="bersihkanCatatanKapAktif">
              Bersihkan catatan {{ kapAktifPanel || identitas.kapTujuan }}
            </button>
          </div>
          <form class="form-tambah-pt" @submit.prevent="tambahCatatManual">
            <select v-model="formatManualPil" aria-label="Format atau Gaya">
              <optgroup label="Dokumen Internal (20 Gaya)">
                <option v-for="f in FORMAT_BEBAN" :key="'m-int:' + f.id" :value="'int:' + f.id">Internal {{ f.no }}. {{ f.nama }}</option>
              </optgroup>
              <optgroup label="Invoice Vendor (24 Gaya)">
                <option v-for="f in FORMAT_INVOICE_BEBAN" :key="'m-inv:' + f.id" :value="'inv:' + f.id">Invoice {{ f.no }}. {{ f.nama }}</option>
              </optgroup>
            </select>
            <input v-model="ptManual" placeholder="Nama PT yang sudah memakai gaya ini…" required>
            <select v-model="kapManual" aria-label="KAP">
              <option v-for="k in DAFTAR_KAP" :key="k" :value="k">{{ k }}</option>
            </select>
            <button type="submit" class="btn utama kecil-btn">+ Tambah PT</button>
          </form>
          <div class="tabel-wrap">
            <table class="tbl">
              <thead>
                <tr>
                  <th style="width:250px">Format / Gaya</th>
                  <th>Nama PT</th>
                  <th style="width:210px">KAP</th>
                  <th style="width:70px">Aksi</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="r in daftarPemakai" :key="r.tipe + '|' + r.formatId + '|' + r.pt + '|' + r.kap">
                  <td><b>{{ r.label }}</b></td>
                  <td>{{ r.pt }}</td>
                  <td>{{ r.kap }}</td>
                  <td><button type="button" class="btn kecil-btn" @click="hapusCatatTerpadu(r)">Hapus</button></td>
                </tr>
                <tr v-if="!daftarPemakai.length">
                  <td colspan="4" class="kecil">Belum ada PT tercatat untuk filter ini.</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </details>
    </section>

    <!-- Bagian 4: Validasi & Unduh ZIP -->
    <section v-if="posList.length" class="panel">
      <div class="kepala-panel">
        <b>4. Unduh Paket Beban Usaha (ZIP)</b>
      </div>
      <ul v-if="peringatan.length" class="list-warn">
        <li v-for="(w, i) in peringatan" :key="i">{{ w }}</li>
      </ul>

      <p class="kecil">
        Berisi Excel Daftar Beban (100%, 3 sheet) + subfolder per pos dengan PDF{{ sertakanWord ? ' & Word (.docx)' : '' }} sesuai pilihan cakupan
        (<b>{{ modeCakupan === '55' ? '>55%' : modeCakupan === '100' ? 'Semua 100%' : '>55% & 100%' }}</b>)
        dan lampiran bukti asli yang ditambahkan. Pos Sewa &amp; Penyusutan tetap kosong bila diset Lewati.
      </p>
      <div class="baris-aksi">
        <div class="pil-grup" role="group" aria-label="Cakupan unduhan">
          <button type="button" :class="{ on: modeCakupan === '55' }" @click="modeCakupan = '55'">Sampling (&gt;55%)</button>
          <button type="button" :class="{ on: modeCakupan === '100' }" @click="modeCakupan = '100'">Semua (100%)</button>
          <button type="button" :class="{ on: modeCakupan === 'keduanya' }" @click="modeCakupan = 'keduanya'">Keduanya (&gt;55% &amp; 100%)</button>
        </div>
        <label class="cek-inline"><input type="checkbox" v-model="sertakanWord"> Sertakan file Word (.docx) di dalam ZIP</label>
      </div>
      <div class="baris-aksi">
        <button type="button" class="btn utama" :disabled="sibuk" @click="unduhZip">
          Unduh Semua Beban Usaha (ZIP)
        </button>
        <button type="button" class="btn" :disabled="sibuk" @click="unduhPdfSaja">
          Unduh PDF Saja (.zip)
        </button>
        <button type="button" class="btn" :disabled="sibuk" @click="unduhWordSaja">
          Unduh Word Saja (.zip)
        </button>
        <button type="button" class="btn" :disabled="sibuk" @click="unduhExcel">
          Unduh Excel Saja (.xlsx)
        </button>
      </div>
    </section>

    <!-- Popup Pratinjau Ringkas (Format Dokumen, Gaya Invoice Vendor, maupun Pos) -->
    <div v-if="pratinjauFmt || pratinjauInvFmt || pratinjauPos" class="modal-bg" role="dialog" aria-modal="true" @click.self="tutupPratinjau" @keydown.esc="tutupPratinjau">
      <div class="modal-box">
        <div class="modal-hdr">
          <div v-if="pratinjauFmt" class="baris-aksi">
            <button type="button" class="btn kecil-btn" :disabled="pratinjauSibuk" title="Format sebelumnya (←)" @click="geserFormatPratinjau(-1)">‹</button>
            <b>{{ pratinjauFmt.no }}. {{ pratinjauFmt.nama }}</b>
            <button type="button" class="btn kecil-btn" :disabled="pratinjauSibuk" title="Format berikutnya (→)" @click="geserFormatPratinjau(1)">›</button>
            <span class="kap-tag">{{ pratinjauFmt.kapAcuan }}</span>
          </div>
          <div v-else-if="pratinjauInvFmt" class="baris-aksi">
            <button type="button" class="btn kecil-btn" :disabled="pratinjauSibuk" title="Gaya sebelumnya (←)" @click="geserPratinjauInv(-1)">‹</button>
            <b>{{ pratinjauInvFmt.no }}. {{ pratinjauInvFmt.nama }}</b>
            <button type="button" class="btn kecil-btn" :disabled="pratinjauSibuk" title="Gaya berikutnya (→)" @click="geserPratinjauInv(1)">›</button>
            <span class="kap-tag">{{ pratinjauInvFmt.kapAcuan }}</span>
          </div>
          <div v-else-if="pratinjauPos" class="baris-aksi">
            <b>{{ pratinjauPos.nama }}</b>
            <button type="button" class="btn kecil-btn" :disabled="pratinjauSibuk" title="Gaya sebelumnya" @click="geserGayaPratinjauPos(-1)">‹</button>
            <span class="kap-tag">{{ labelOpsiPos(pratinjauPos.katGaya, getGayaPos(pratinjauPos.katGaya, pratinjauPos.nama)) }}</span>
            <button type="button" class="btn kecil-btn" :disabled="pratinjauSibuk" title="Gaya berikutnya" @click="geserGayaPratinjauPos(1)">›</button>
          </div>
          <button type="button" class="btn kecil-btn" @click="tutupPratinjau" aria-label="Tutup">×</button>
        </div>
        <div class="modal-sub">
          <div v-if="pratinjauFmt" class="pil-grup" style="flex-wrap:wrap">
            <button
              v-for="pj in PRATINJAU_JENIS_LIST"
              :key="pj.id"
              type="button"
              :class="{ on: pratinjauJenis === pj.id }"
              @click="pratinjauJenis = pj.id; muatGambarPratinjau()"
            >{{ pj.label }}</button>
          </div>
          <div v-else-if="pratinjauInvFmt" class="pil-grup" style="flex-wrap:wrap">
            <button
              v-for="k in KATEGORI_VENDOR"
              :key="k.id"
              type="button"
              :class="{ on: pratinjauInvKat === k.id }"
              @click="pratinjauInvKat = k.id; muatPratinjauInv()"
            >{{ k.nama.split(' ')[0] }}</button>
          </div>
          <div v-else-if="pratinjauTotalHal > 1" class="baris-aksi">
            <button type="button" class="btn kecil-btn" :disabled="pratinjauHal <= 1 || pratinjauSibuk" @click="renderHalamanPratinjau(pratinjauHal - 1)">‹</button>
            <span class="kecil">Hal {{ pratinjauHal }} / {{ pratinjauTotalHal }}</span>
            <button type="button" class="btn kecil-btn" :disabled="pratinjauHal >= pratinjauTotalHal || pratinjauSibuk" @click="renderHalamanPratinjau(pratinjauHal + 1)">›</button>
          </div>
          <span v-if="pratinjauFmt" class="kecil">{{ pratinjauFmt.ringkas }}</span>
          <span v-else-if="pratinjauInvFmt" class="kecil">{{ pratinjauInvFmt.ringkas }}</span>
        </div>
        <div class="modal-isi">
          <p v-if="pratinjauSibuk" class="kecil">Menyiapkan pratinjau…</p>
          <img v-else-if="pratinjauImg" :src="pratinjauImg" :alt="'Pratinjau ' + (pratinjauFmt?.nama || pratinjauInvFmt?.nama || pratinjauPos?.nama || '')">
        </div>
        <div class="modal-ftr">
          <span class="kecil" style="margin-right:auto">← / → untuk ganti {{ pratinjauPos ? 'halaman' : 'gaya' }}</span>
          <button v-if="pratinjauFmt || pratinjauInvFmt" type="button" class="btn utama kecil-btn" @click="pakaiFormatPratinjau">Pakai gaya ini</button>
          <template v-else-if="pratinjauPos">
            <button type="button" class="btn utama kecil-btn" @click="unduhPdfPos(pratinjauPos, modeCakupan === '100' ? '100' : '55')">Unduh PDF</button>
            <button type="button" class="btn kecil-btn" @click="unduhWordPos(pratinjauPos, modeCakupan === '100' ? '100' : '55')">Unduh Word</button>
          </template>
          <button type="button" class="btn kecil-btn" @click="tutupPratinjau">Tutup</button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.bu{display:grid;gap:14px}
.panel{display:grid;gap:10px;background:var(--sheet);border:1px solid var(--rule);border-radius:4px;padding:14px}
.kepala-panel{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;border-bottom:2px solid var(--ink);padding-bottom:6px}
.baris-aksi{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.btn{display:inline-flex;align-items:center;gap:6px;border:1px solid var(--rule);background:var(--sheet);color:var(--ink);border-radius:3px;padding:6px 12px;font:600 13px var(--f-body);cursor:pointer}
.btn:hover{border-color:var(--ink)}
.btn.utama{background:var(--accent);color:var(--accent-ink);border-color:var(--accent)}
.btn:disabled{opacity:.5;cursor:default}
.kecil-btn{padding:4px 8px;font-size:12px}
.kecil{font-size:12px;color:var(--ink-2);margin:0}
.info{margin:0;font-size:13px;color:var(--good);font-weight:600}
.galat{margin:0;font-size:13px;color:var(--strong);font-weight:600}
.peringatan{margin:0;padding:8px 10px;background:var(--warn-bg);color:var(--warn);border:1px solid var(--warn);border-radius:3px;font-size:13px}
.chip{display:inline-block;padding:2px 8px;border:1px solid var(--rule);background:var(--sheet-2);border-radius:2px;font-size:12px;color:var(--ink-2)}
.chip-persen{display:inline-block;padding:2px 8px;background:var(--good-bg);color:var(--good);border-radius:2px;font-size:12px;font-weight:600}
.grid-form{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:8px}
.grid-form label{display:grid;gap:3px;font-size:12px;font-weight:600;color:var(--ink-2)}
.grid-form input,.grid-form select,.pos-kanan select{border:1px solid var(--rule);background:var(--sheet);color:var(--ink);border-radius:3px;padding:6px 8px;font:400 13px var(--f-body)}
.grid-form input.kosong,.grid-form select.kosong{border-color:var(--warn);background:var(--warn-bg)}
.wajib{color:var(--strong)}
.kop-baris{display:flex;gap:10px;align-items:center;flex-wrap:wrap;padding-top:4px;border-top:1px solid var(--rule-2)}
.cek-inline{display:inline-flex;align-items:center;gap:5px;font-size:13px;color:var(--ink)}
.grid-format{display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:8px}
.kartu-fmt{display:grid;gap:5px;padding:9px 10px;border:1px solid var(--rule);background:var(--sheet);border-radius:3px;cursor:pointer}
.kartu-fmt:hover{border-color:var(--ink)}
.kartu-fmt.on{border:2px solid var(--accent);background:var(--accent-soft)}
.kartu-fmt.bentrok{border-color:var(--warn)}
.fmt-atas{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.no-fmt{display:inline-grid;place-items:center;width:19px;height:19px;border-radius:2px;background:var(--sheet-2);border:1px solid var(--rule);font:700 11px var(--f-body)}
.kap-tag{margin-left:auto;font-size:11px;padding:1px 6px;border-radius:2px;background:var(--sheet-2);color:var(--ink-2);border:1px solid var(--rule)}
.pemakai{display:flex;gap:4px;flex-wrap:wrap}
.tag-pt{display:inline-flex;align-items:center;gap:3px;font-size:11px;padding:1px 6px;border-radius:2px;background:var(--calm-bg);color:var(--ink)}
.tag-pt.sama{background:var(--warn-bg);color:var(--warn);font-weight:600}
.x-pt{border:0;background:transparent;color:inherit;cursor:pointer;padding:0 2px;font-size:12px;line-height:1}
.blok-daftar-pt{padding-top:10px;border-top:1px solid var(--rule)}
.blok-daftar-pt > summary{cursor:pointer;list-style:none}
.blok-daftar-pt > summary::-webkit-details-marker{display:none}
.blok-daftar-pt > summary b::before{content:'▸ ';color:var(--ink-2)}
.blok-daftar-pt[open] > summary b::before{content:'▾ '}
.isi-daftar-pt{display:grid;gap:8px;padding-top:8px}
.sub-hdr{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap}
.sub-hdr select,.form-tambah-pt select,.form-tambah-pt input{border:1px solid var(--rule);background:var(--sheet);color:var(--ink);border-radius:3px;padding:5px 8px;font:400 13px var(--f-body)}
.form-tambah-pt{display:flex;gap:6px;align-items:center;flex-wrap:wrap}
.form-tambah-pt input{flex:1;min-width:200px}
.tabel-wrap{overflow-x:auto}
.tbl{width:100%;border-collapse:collapse;font-size:13px}
.tbl th,.tbl td{padding:6px 8px;border-bottom:1px solid var(--rule-2);text-align:left}
.tbl thead th{background:var(--sheet-2);border-bottom:1px solid var(--ink);font-size:12px;color:var(--ink-2)}
.tbl .num{text-align:right;font-variant-numeric:tabular-nums}
.tbl tr.tidak{opacity:.55}
.inp-num{width:130px;text-align:right;border:1px solid var(--rule);border-radius:3px;padding:3px 6px;font:inherit;background:var(--sheet);color:var(--ink)}
.inp-persen{width:64px;border:1px solid var(--rule);border-radius:3px;padding:3px 6px;font:inherit;background:var(--sheet);color:var(--ink)}
.inp-ket{width:100%;min-width:160px;border:1px solid var(--rule);border-radius:3px;padding:3px 6px;font:inherit;background:var(--sheet);color:var(--ink)}
.sel-metode{border:1px solid var(--rule);border-radius:3px;padding:3px 6px;font:400 12px var(--f-body);background:var(--sheet);color:var(--ink)}
.status{display:inline-block;padding:1px 7px;border-radius:2px;font-size:11.5px;font-weight:600}
.status.ok{background:var(--good-bg);color:var(--good)}
.status.warn{background:var(--warn-bg);color:var(--warn)}
.kontrol-t2{display:flex;gap:12px;align-items:center;flex-wrap:wrap;padding:8px 0;border-top:1px solid var(--rule-2);border-bottom:1px solid var(--rule-2)}
.pil-grup{display:inline-flex;gap:4px}
.pil-grup button{border:1px solid var(--rule);background:var(--sheet);color:var(--ink);border-radius:999px;padding:4px 11px;font:500 12.5px var(--f-body);cursor:pointer}
.pil-grup button.on{background:var(--ink);color:var(--paper);border-color:var(--ink)}
.daftar-pos{display:grid;gap:8px}
.kartu-pos{border:1px solid var(--rule);border-radius:3px;background:var(--sheet)}
.kartu-pos.lewati{opacity:.72;background:var(--sheet-2)}
.pos-hdr{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;padding:8px 10px}
.pos-toggle{display:inline-flex;align-items:center;gap:6px;border:0;background:transparent;color:var(--ink);cursor:pointer;font:inherit;padding:0;text-align:left}
.pos-kanan{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.pos-isi{padding:0 10px 10px;display:grid;gap:8px}
.pos-subbar{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap}
.box-rincian{background:var(--sheet-2);padding:8px}
.kamus-bar{display:flex;gap:5px;align-items:center;flex-wrap:wrap;margin-bottom:6px}
.rincian-list{display:grid;gap:5px}
.rincian-row{display:flex;gap:6px;align-items:center;flex-wrap:wrap}
.rincian-row input{border:1px solid var(--rule);border-radius:3px;padding:4px 6px;font:inherit;background:var(--sheet);color:var(--ink)}
.w-sm{width:64px}
.w-md{width:110px}
.list-warn{margin:0;padding-left:18px;font-size:13px;color:var(--warn)}
.box-pembanding{display:grid;gap:6px;padding:10px;border:1px solid var(--rule);background:var(--sheet-2);border-radius:3px}
.cek-pembanding{display:flex;gap:10px;align-items:center;flex-wrap:wrap;flex:1;justify-content:center}
.btn-preview{margin-left:auto}
.langkah-kap{display:grid;gap:6px}
.grid-pos-gaya{display:grid;grid-template-columns:repeat(auto-fill,minmax(310px,1fr));gap:10px}
.baris-pos-gaya{min-width:0;overflow:hidden;display:grid;gap:7px;padding:10px 12px;border:1px solid var(--rule);background:var(--sheet);border-radius:4px}
.baris-pos-gaya.buka{grid-column:1 / -1}
.pos-rincian-wrap{display:grid;gap:6px;padding-top:6px;border-top:1px solid var(--rule-2)}
.baris-pos-gaya.bentrok{border-color:var(--warn);background:var(--warn-bg)}
.pos-gaya-info{display:flex;align-items:center;justify-content:space-between;gap:6px;min-width:0;font-size:13px}
.pos-gaya-info b{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.pos-gaya-kontrol{display:grid;gap:6px}
.sel-gaya{width:100%;min-width:0;overflow:hidden;text-overflow:ellipsis;border:1px solid var(--rule);background:var(--sheet);color:var(--ink);border-radius:6px;padding:6px 10px;font:600 13px var(--f-body);cursor:pointer}
.sel-gaya:hover{border-color:var(--ink)}
.modal-bg{position:fixed;inset:0;background:rgb(7 20 15 / .5);display:grid;place-items:center;padding:16px;z-index:1000}
.modal-box{width:min(460px,94vw);max-height:86vh;display:grid;grid-template-rows:auto auto 1fr auto;gap:8px;background:var(--sheet);border:1px solid var(--rule);border-radius:4px;padding:12px;box-shadow:0 24px 64px rgb(7 20 15 / .3)}
.modal-hdr{display:flex;justify-content:space-between;align-items:center;gap:8px;border-bottom:1px solid var(--rule);padding-bottom:6px}
.modal-sub{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap}
.modal-isi{overflow:auto;border:1px solid var(--rule-2);background:var(--sheet-2);padding:6px;display:grid;place-items:center}
.modal-isi img{width:100%;height:auto;display:block;border:1px solid var(--rule)}
.modal-ftr{display:flex;justify-content:flex-end;gap:6px}
</style>
