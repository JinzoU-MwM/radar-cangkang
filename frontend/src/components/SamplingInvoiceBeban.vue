<script setup>
// Tab khusus Invoice Beban Usaha pada halaman Sampling:
// Saling terhubung dengan tab Beban Usaha (identitas PT, KAP tujuan, dan daftar pos/transaksi terpilih),
// menyediakan 12 gaya invoice vendor eksternal lintas KAP dengan pelacakan anti-kembar per KAP,
// preset vendor & pemecah nominal otomatis agar pas dengan target Buku Besar/Lapkeu, serta ekspor PDF & ZIP.
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import {
  DAFTAR_KAP,
  FORMAT_INVOICE_BEBAN,
  KATEGORI_VENDOR,
  PRESET_VENDOR,
  KATALOG_ITEM_VENDOR,
  deteksiKategoriVendor,
  pilihVendorBawaan,
  buatNoInvoiceVendor,
  buatSampelInvoiceKategori,
  pecahNominalKeItem,
  hitungRingkasanInvoice,
  bangunInvoiceDariBeban,
  muatPemakaianInvBeban,
  simpanPemakaianInvBeban,
  catatPemakaianInvBeban,
  hapusPemakaianInvBeban,
  cekBentrokInvKap,
  pilihFormatInvBelumDipakai,
  rupiah,
} from '../lib/invoiceBeban.js'
import { buatPdfInvoiceBeban, kemasZipInvoiceBeban } from '../lib/invoiceBebanPdf.js'

const props = defineProps({
  namaPt: { type: String, default: '' },
  dataBeban: { type: Object, default: null },
})
const emit = defineEmits(['nama-pt', 'ringkas', 'ke-beban'])

// Identitas klien & KAP tujuan (tersinkron otomatis dengan tab Beban Usaha)
const klien = reactive({
  namaPt: props.namaPt || '',
  alamatPt: '',
  kota: 'Jakarta',
  kapTujuan: DAFTAR_KAP[0],
})

watch(() => props.namaPt, v => { if (v && v !== klien.namaPt) klien.namaPt = v })
watch(() => klien.namaPt, v => { if (v !== props.namaPt) emit('nama-pt', v) })

const formatId = ref(FORMAT_INVOICE_BEBAN[0].id)
// Gaya invoice terpilih per kategori pos Beban Usaha (muncul sebagai dropdown per pos yang sering ada di Lapkeu).
const gayaPerKategori = reactive(
  Object.fromEntries(KATEGORI_VENDOR.map(k => [k.id, k.formatBawaan]))
)
const pemakaian = ref(muatPemakaianInvBeban())
const sertakanGaji = ref(false)
const invoices = ref([])
const bukaInv = reactive({})
const filterPos = ref('semua')
const pesan = ref(''), err = ref('')

// Daftar PT pemakai format (anti-kembar per KAP)
const ptManual = ref('')
const kapManual = ref(DAFTAR_KAP[0])
const filterKapDaftar = ref('semua')
watch(() => klien.kapTujuan, v => { if (v) kapManual.value = v })

const formatAktif = computed(() => FORMAT_INVOICE_BEBAN.find(f => f.id === formatId.value) || FORMAT_INVOICE_BEBAN[0])
const daftarBentrokPos = computed(() => {
  const hasil = []
  for (const k of KATEGORI_VENDOR) {
    const fId = gayaPerKategori[k.id] || formatId.value
    const b = cekBentrokInvKap(pemakaian.value, fId, klien.kapTujuan, klien.namaPt)
    if (b.length) {
      const f = FORMAT_INVOICE_BEBAN.find(x => x.id === fId)
      hasil.push({ pos: k.nama, gaya: f?.nama || fId, pts: b.map(x => x.pt).join(', ') })
    }
  }
  return hasil
})

const daftarPemakai = computed(() => {
  const rows = []
  for (const f of FORMAT_INVOICE_BEBAN) {
    for (const x of (pemakaian.value[f.id] || [])) {
      if (filterKapDaftar.value !== 'semua' && x.kap !== filterKapDaftar.value) continue
      rows.push({ formatId: f.id, no: f.no, namaFormat: f.nama, pt: x.pt, kap: x.kap })
    }
  }
  return rows
})

function pilihOtomatisBelumDipakai() {
  const bebas = FORMAT_INVOICE_BEBAN.filter(f => cekBentrokInvKap(pemakaian.value, f.id, klien.kapTujuan, klien.namaPt).length === 0)
  const kolam = bebas.length ? bebas : FORMAT_INVOICE_BEBAN
  formatId.value = kolam[0].id
  KATEGORI_VENDOR.forEach((k, idx) => {
    gayaPerKategori[k.id] = kolam[idx % kolam.length].id
  })
}

function formatEfektifInvoice(inv) {
  return inv.formatId || gayaPerKategori[inv.kategori] || formatId.value
}

function tambahCatatManual() {
  const pt = ptManual.value.trim()
  if (!pt) return
  pemakaian.value = catatPemakaianInvBeban(pemakaian.value, formatId.value, pt, kapManual.value)
  simpanPemakaianInvBeban(pemakaian.value)
  ptManual.value = ''
}

function hapusCatatFormat(fId, pt, kap) {
  pemakaian.value = hapusPemakaianInvBeban(pemakaian.value, fId, pt, kap)
  simpanPemakaianInvBeban(pemakaian.value)
}

// Sinkronisasi dari tab Beban Usaha
const jumlahPosBeban = computed(() => (props.dataBeban?.posList || []).filter(p => p.jenis !== 'lewati').length)

function tarikDariBeban(diam = false) {
  const db = props.dataBeban
  if (!db?.posList?.length) {
    if (!diam) err.value = 'Belum ada data di tab Beban Usaha. Unggah Buku Besar di tab Beban Usaha dulu, atau tambah invoice manual di bawah.'
    return
  }
  err.value = ''
  if (db.identitas) {
    if (db.identitas.namaPt) klien.namaPt = db.identitas.namaPt
    if (db.identitas.alamatPt) klien.alamatPt = db.identitas.alamatPt
    if (db.identitas.kota) klien.kota = db.identitas.kota
    if (db.identitas.kapTujuan) klien.kapTujuan = db.identitas.kapTujuan
  }
  const baru = bangunInvoiceDariBeban(db.posList, {
    modeCakupan: db.modeCakupan || '55',
    sertakanGaji: sertakanGaji.value,
  })
  invoices.value = baru
  filterPos.value = 'semua'
  if (!diam) {
    pesan.value = `${baru.length} invoice beban usaha berhasil ditarik dari tab Beban Usaha (${klien.kapTujuan}).`
  }
}

// Ikuti perubahan identitas/KAP dari tab Beban Usaha secara real-time, dan otomatis tarik saat pertama kali data Beban Usaha terisi.
watch(() => props.dataBeban?.identitas, idt => {
  if (!idt) return
  if (idt.namaPt && idt.namaPt !== klien.namaPt) klien.namaPt = idt.namaPt
  if (idt.alamatPt && !klien.alamatPt) klien.alamatPt = idt.alamatPt
  if (idt.kota && idt.kota !== klien.kota) klien.kota = idt.kota
  if (idt.kapTujuan && idt.kapTujuan !== klien.kapTujuan) klien.kapTujuan = idt.kapTujuan
}, { deep: true })

watch(() => props.dataBeban?.posList?.length || 0, (len, prev) => {
  if (len > 0 && (!prev || !invoices.value.length)) {
    tarikDariBeban(true)
  }
})

// Tambah invoice manual (simulasi mandiri tanpa harus unggah Buku Besar)
function tambahInvoiceManual(kategori = 'atk') {
  err.value = ''
  const urut = invoices.value.length + 1
  const tahun = props.dataBeban?.tahunData || new Date().getFullYear()
  const inv = buatSampelInvoiceKategori(kategori, { tahun, urut })
  invoices.value.push(inv)
  bukaInv[inv.id] = true
}

function muatSemuaContohKategori() {
  err.value = ''
  const tahun = props.dataBeban?.tahunData || new Date().getFullYear()
  const baru = KATEGORI_VENDOR.map((k, idx) => buatSampelInvoiceKategori(k.id, { tahun, urut: invoices.value.length + idx + 1 }))
  invoices.value.push(...baru)
  pesan.value = `${baru.length} contoh invoice lintas 9 kategori Beban Usaha berhasil ditambahkan.`
}

function hapusInvoice(id) {
  invoices.value = invoices.value.filter(x => x.id !== id)
}

function gantiKategoriInvoice(inv, katBaru) {
  inv.kategori = katBaru
  const v = pilihVendorBawaan(katBaru, 0)
  inv.vendor = { ...v }
  inv.noInvoice = buatNoInvoiceVendor(v.kode, inv.tgl, 1)
}

function gantiPresetVendor(inv, namaVendor) {
  const daftar = PRESET_VENDOR[inv.kategori] || PRESET_VENDOR.operasional
  const v = daftar.find(x => x.nama === namaVendor)
  if (!v) return
  inv.vendor = { ...v }
  inv.noInvoice = buatNoInvoiceVendor(v.kode, inv.tgl, Math.max(1, invoices.value.indexOf(inv) + 1))
}

function susunUlangItemPasTarget(inv) {
  const target = inv.targetNominal > 0 ? inv.targetNominal : hitungRingkasanInvoice(inv.items, inv).total
  if (!target) return
  inv.items = pecahNominalKeItem(target, inv.kategori, Math.floor(Math.random() * 7))
}

function tambahBarisItem(inv) {
  const refItem = (KATALOG_ITEM_VENDOR[inv.kategori] || KATALOG_ITEM_VENDOR.operasional)[0]
  inv.items.push({
    nama: refItem?.nama || 'Item Operasional',
    qty: 1,
    satuan: refItem?.satuan || 'Paket',
    harga: refItem?.harga || 100_000,
    total: refItem?.harga || 100_000,
  })
}

function hapusBarisItem(inv, idx) {
  inv.items.splice(idx, 1)
}

// Daftar pos unik untuk filter & grouping
const daftarPosUnik = computed(() => {
  const set = []
  for (const inv of invoices.value) {
    if (!set.includes(inv.posNama)) set.push(inv.posNama)
  }
  return set
})

const invoicesTampil = computed(() => {
  if (filterPos.value === 'semua') return invoices.value
  return invoices.value.filter(x => x.posNama === filterPos.value)
})

const totalSemuaInvoice = computed(() =>
  invoices.value.reduce((s, inv) => s + hitungRingkasanInvoice(inv.items, inv).total, 0)
)

const ringkasanTab = computed(() => {
  if (!invoices.value.length) return jumlahPosBeban.value ? `${jumlahPosBeban.value} pos siap tarik` : 'belum ada invoice'
  return `${invoices.value.length} invoice · ${rupiah(totalSemuaInvoice.value)}`
})
watch(ringkasanTab, v => emit('ringkas', v), { immediate: true })

// Pratinjau modal (mendukung pratinjau 12 gaya × 9 kategori sampel maupun pratinjau invoice aktual)
const pratinjauFmt = ref(null)
const pratinjauInv = ref(null)
const pratinjauKategori = ref('atk')
const pratinjauHal = ref(1), pratinjauTotalHal = ref(1)
let pratinjauPdfBytes = null
const pratinjauImg = ref('')
const pratinjauSibuk = ref(false)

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

async function muatPratinjauFormat() {
  const f = pratinjauFmt.value
  if (!f) return
  pratinjauImg.value = ''
  const tahun = props.dataBeban?.tahunData || new Date().getFullYear()
  const contoh = buatSampelInvoiceKategori(pratinjauKategori.value, { tahun, urut: f.no })
  if (f.id === 'korporat-pkp') contoh.modePpn = 'exclude'
  pratinjauPdfBytes = buatPdfInvoiceBeban([{ ...contoh, formatId: f.id }], {
    formatId: f.id,
    klien: {
      ...klien,
      namaPt: klien.namaPt || 'PT Sinar Cahaya Madinah',
      alamatPt: klien.alamatPt || 'Jl. Cibubur I No. 6, Ciracas, Jakarta Timur',
    },
  })
  await renderHalamanPratinjau(1)
}

function bukaPratinjauFormat(f, kategori = null) {
  pratinjauInv.value = null
  if (kategori) pratinjauKategori.value = kategori
  pratinjauFmt.value = typeof f === 'string' ? (FORMAT_INVOICE_BEBAN.find(x => x.id === f) || FORMAT_INVOICE_BEBAN[0]) : f
  muatPratinjauFormat()
}

async function bukaPratinjauInvoice(inv) {
  pratinjauFmt.value = null
  pratinjauInv.value = inv
  pratinjauImg.value = ''
  pratinjauPdfBytes = buatPdfInvoiceBeban([inv], { formatId: formatEfektifInvoice(inv), klien })
  await renderHalamanPratinjau(1)
}

function tutupPratinjau() {
  pratinjauFmt.value = null
  pratinjauInv.value = null
  pratinjauPdfBytes = null
  pratinjauImg.value = ''
}

function pakaiFormatPratinjau() {
  if (pratinjauFmt.value) {
    gayaPerKategori[pratinjauKategori.value] = pratinjauFmt.value.id
    formatId.value = pratinjauFmt.value.id
  }
  tutupPratinjau()
}

function geserFormatPratinjau(delta) {
  if (!pratinjauFmt.value || pratinjauSibuk.value) return
  const idx = FORMAT_INVOICE_BEBAN.findIndex(f => f.id === pratinjauFmt.value.id)
  pratinjauFmt.value = FORMAT_INVOICE_BEBAN[(idx + delta + FORMAT_INVOICE_BEBAN.length) % FORMAT_INVOICE_BEBAN.length]
  muatPratinjauFormat()
}

function tanganiTombolPratinjau(e) {
  if (!pratinjauFmt.value && !pratinjauInv.value) return
  if (e.key === 'Escape') { e.preventDefault(); tutupPratinjau(); return }
  if (e.key === 'ArrowLeft' && pratinjauFmt.value) { e.preventDefault(); geserFormatPratinjau(-1) }
  else if (e.key === 'ArrowRight' && pratinjauFmt.value) { e.preventDefault(); geserFormatPratinjau(1) }
}
onMounted(() => window.addEventListener('keydown', tanganiTombolPratinjau))
onBeforeUnmount(() => window.removeEventListener('keydown', tanganiTombolPratinjau))

// Ekspor PDF & ZIP
function unduhBlob(bytes, nama, mime) {
  const blob = new Blob([bytes], { type: mime })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = nama
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}

function unduhPdfSatu(inv) {
  const bytes = buatPdfInvoiceBeban([inv], { formatId: formatEfektifInvoice(inv), klien })
  const aman = `${inv.posNama} - ${inv.noInvoice}`.replace(/[\\/:*?"<>|]+/g, '-').trim()
  unduhBlob(bytes, `${aman}.pdf`, 'application/pdf')
}

function buatZipBytes() {
  if (!invoices.value.length) return null
  const perPos = new Map()
  for (const inv of invoices.value) {
    const key = inv.posNama || 'Operasional'
    if (!perPos.has(key)) perPos.set(key, [])
    perPos.get(key).push({ ...inv, formatId: formatEfektifInvoice(inv) })
  }
  const berkasPdf = []
  let idxPos = 1
  for (const [posNama, daftar] of perPos.entries()) {
    const folder = `${idxPos}. ${posNama.replace(/^Beban\s+/i, '').replace(/[\\/:*?"<>|]+/g, ' ').trim()}`
    const namaFile = `Invoice ${posNama.replace(/^Beban\s+/i, '').replace(/[\\/:*?"<>|]+/g, ' ').trim()}.pdf`
    berkasPdf.push({
      path: `${folder}/${namaFile}`,
      data: buatPdfInvoiceBeban(daftar, { formatId: formatId.value, klien }),
    })
    idxPos++
  }
  return kemasZipInvoiceBeban({ namaPt: klien.namaPt, berkasPdf })
}

function unduhZip() {
  err.value = ''
  try {
    const bytes = buatZipBytes()
    if (!bytes) throw new Error('Belum ada invoice beban usaha untuk diunduh.')
    if (klien.namaPt.trim()) {
      const gayaTerpakai = new Set(invoices.value.map(inv => formatEfektifInvoice(inv)))
      let pemBaru = pemakaian.value
      for (const gId of gayaTerpakai) {
        pemBaru = catatPemakaianInvBeban(pemBaru, gId, klien.namaPt, klien.kapTujuan)
      }
      pemakaian.value = pemBaru
      simpanPemakaianInvBeban(pemakaian.value)
    }
    const ptAman = (klien.namaPt || 'Invoice_Beban_Usaha').replace(/[\\/:*?"<>|]+/g, ' ').trim()
    unduhBlob(bytes, `${ptAman} - Invoice Beban Usaha.zip`, 'application/zip')
    pesan.value = `ZIP Invoice Beban Usaha diunduh dan gaya yang dipakai dicatat untuk ${klien.namaPt || 'PT ini'} (${klien.kapTujuan}).`
  } catch (e) {
    err.value = e.message || String(e)
  }
}

defineExpose({
  dokumen: () => ({ zip: invoices.value.length ? buatZipBytes() : null }),
})
</script>

<template>
  <div class="ibu">
    <!-- Bagian 1: Koneksi dengan Beban Usaha & Identitas Klien -->
    <section class="panel">
      <div class="kepala-panel">
        <b>1. Sumber Beban Usaha &amp; Identitas Klien</b>
        <span class="kecil">Tersambung langsung dengan tab Beban Usaha; bisa juga tambah invoice manual.</span>
      </div>

      <div class="baris-aksi">
        <button type="button" class="btn utama" :disabled="!jumlahPosBeban" @click="tarikDariBeban(false)">
          Tarik Ulang dari Tab Beban Usaha{{ jumlahPosBeban ? ` (${jumlahPosBeban} pos)` : '' }}
        </button>
        <button type="button" class="btn" @click="emit('ke-beban')">← Kembali ke Beban Usaha</button>
        <label class="cek-inline">
          <input type="checkbox" v-model="sertakanGaji" @change="jumlahPosBeban && tarikDariBeban(true)">
          Sertakan pos Gaji
        </label>
        <span v-if="invoices.length" class="chip-persen">
          {{ invoices.length }} invoice · Total {{ rupiah(totalSemuaInvoice) }}
        </span>
      </div>

      <p v-if="pesan" class="info">{{ pesan }}</p>
      <p v-if="err" class="galat">{{ err }}</p>

      <div class="grid-form">
        <label><span>Nama PT (Ditagihkan Kepada)</span><input v-model="klien.namaPt" placeholder="mis. PT Sinar Cahaya Madinah"></label>
        <label><span>KAP Tujuan</span>
          <select v-model="klien.kapTujuan">
            <option v-for="k in DAFTAR_KAP" :key="k" :value="k">{{ k }}</option>
          </select>
        </label>
        <label><span>Alamat PT</span><input v-model="klien.alamatPt" placeholder="Jl. Contoh No. 1, Jakarta"></label>
        <label><span>Kota</span><input v-model="klien.kota" placeholder="Jakarta"></label>
      </div>
    </section>

    <!-- Bagian 2: Pilih Gaya Invoice per Pos Beban Usaha (Dropdown per Pos Lintas KAP) -->
    <section class="panel">
      <div class="kepala-panel">
        <b>2. Pilih Gaya Invoice per Pos Beban Usaha (12 Gaya Lintas KAP)</b>
        <button type="button" class="btn kecil-btn" @click="pilihOtomatisBelumDipakai">
          Pilih gaya belum terpakai di {{ klien.kapTujuan }}
        </button>
      </div>

      <p v-if="daftarBentrokPos.length" class="peringatan">
        Ada {{ daftarBentrokPos.length }} pos dengan gaya yang sudah dipakai di <b>{{ klien.kapTujuan }}</b>:
        {{ daftarBentrokPos.map(x => `${x.pos} (${x.gaya} — ${x.pts})`).join('; ') }}. Ganti lewat dropdown atau klik tombol otomatis di kanan atas.
      </p>

      <div class="grid-pos-gaya">
        <div
          v-for="k in KATEGORI_VENDOR"
          :key="k.id"
          class="baris-pos-gaya"
          :class="{ bentrok: cekBentrokInvKap(pemakaian, gayaPerKategori[k.id], klien.kapTujuan, klien.namaPt).length > 0 }"
        >
          <div class="pos-gaya-info">
            <b>{{ k.nama }}</b>
            <span
              v-if="cekBentrokInvKap(pemakaian, gayaPerKategori[k.id], klien.kapTujuan, klien.namaPt).length"
              class="tag-pt sama"
            >
              Sudah dipakai di {{ klien.kapTujuan.replace(/^KAP\s+/i, '') }}
            </span>
          </div>
          <div class="pos-gaya-kontrol">
            <select
              v-model="gayaPerKategori[k.id]"
              class="sel-gaya"
              :aria-label="'Gaya invoice ' + k.nama"
            >
              <option v-for="f in FORMAT_INVOICE_BEBAN" :key="f.id" :value="f.id">
                {{ f.no }}. {{ f.nama }}{{ cekBentrokInvKap(pemakaian, f.id, klien.kapTujuan, klien.namaPt).length ? ' (terpakai di KAP ini)' : '' }}
              </option>
            </select>
            <button type="button" class="btn kecil-btn" @click="bukaPratinjauFormat(gayaPerKategori[k.id], k.id)">
              Pratinjau
            </button>
            <button type="button" class="btn kecil-btn" title="Tambah contoh invoice untuk pos ini" @click="tambahInvoiceManual(k.id)">
              + Buat
            </button>
          </div>
        </div>
      </div>

      <details class="blok-daftar-pt">
        <summary class="sub-hdr">
          <b>Daftar PT yang Sudah Menggunakan Gaya Invoice ({{ daftarPemakai.length }})</b>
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
          </div>
          <form class="form-tambah-pt" @submit.prevent="tambahCatatManual">
            <select v-model="formatId" aria-label="Gaya Invoice">
              <option v-for="f in FORMAT_INVOICE_BEBAN" :key="f.id" :value="f.id">{{ f.no }}. {{ f.nama }}</option>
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
                  <th style="width:230px">Gaya Invoice</th>
                  <th>Nama PT</th>
                  <th style="width:210px">KAP</th>
                  <th style="width:70px">Aksi</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="r in daftarPemakai" :key="r.formatId + '|' + r.pt + '|' + r.kap">
                  <td><b>{{ r.no }}. {{ r.namaFormat }}</b></td>
                  <td>{{ r.pt }}</td>
                  <td>{{ r.kap }}</td>
                  <td><button type="button" class="btn kecil-btn" @click="hapusCatatFormat(r.formatId, r.pt, r.kap)">Hapus</button></td>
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

    <!-- Bagian 3: Daftar & Simulasi Invoice per Pos Beban Usaha -->
    <section class="panel">
      <div class="kepala-panel">
        <b>3. Daftar Invoice Beban Usaha ({{ invoicesTampil.length }})</b>
        <div class="baris-aksi">
          <select v-if="daftarPosUnik.length > 1" v-model="filterPos" class="sel-kecil" aria-label="Filter Pos">
            <option value="semua">Semua Pos ({{ invoices.length }})</option>
            <option v-for="pos in daftarPosUnik" :key="pos" :value="pos">{{ pos }}</option>
          </select>
          <button type="button" class="btn utama kecil-btn" @click="muatSemuaContohKategori">+ Muat 9 Contoh Lengkap</button>
          <button type="button" class="btn kecil-btn" @click="tambahInvoiceManual('atk')">+ ATK</button>
          <button type="button" class="btn kecil-btn" @click="tambahInvoiceManual('cetak')">+ Percetakan</button>
          <button type="button" class="btn kecil-btn" @click="tambahInvoiceManual('konsumsi')">+ Konsumsi</button>
          <button type="button" class="btn kecil-btn" @click="tambahInvoiceManual('pantry')">+ Pantry</button>
          <button type="button" class="btn kecil-btn" @click="tambahInvoiceManual('maintenance')">+ Perawatan</button>
          <button type="button" class="btn kecil-btn" @click="tambahInvoiceManual('utilitas')">+ Utilitas</button>
          <button type="button" class="btn kecil-btn" @click="tambahInvoiceManual('sewa')">+ Sewa</button>
          <button type="button" class="btn kecil-btn" @click="tambahInvoiceManual('dinas')">+ Dinas</button>
          <button type="button" class="btn kecil-btn" @click="tambahInvoiceManual('operasional')">+ Lainnya</button>
        </div>
      </div>

      <p v-if="!invoices.length" class="kecil">
        Belum ada invoice. Unggah Buku Besar di tab <b>Beban Usaha</b> agar otomatis tertarik ke sini, atau klik tombol <b>+ ATK / + Percetakan / + Konsumsi</b> di atas untuk simulasi cepat.
      </p>

      <div v-else class="daftar-inv">
        <div v-for="inv in invoicesTampil" :key="inv.id" class="kartu-inv">
          <div class="inv-hdr">
            <button type="button" class="pos-toggle" @click="bukaInv[inv.id] = !bukaInv[inv.id]">
              <span>{{ bukaInv[inv.id] ? '▾' : '▸' }}</span>
              <b>{{ inv.posNama }}</b>
              <span class="kecil">{{ inv.tgl }} · {{ inv.noInvoice }} · {{ inv.vendor.nama }}</span>
            </button>
            <div class="pos-kanan">
              <span class="status" :class="inv.targetNominal && hitungRingkasanInvoice(inv.items, inv).total !== inv.targetNominal ? 'warn' : 'ok'">
                {{ rupiah(hitungRingkasanInvoice(inv.items, inv).total) }}
                <template v-if="inv.targetNominal && hitungRingkasanInvoice(inv.items, inv).total !== inv.targetNominal">
                  (target {{ rupiah(inv.targetNominal) }})
                </template>
              </span>
              <button type="button" class="btn kecil-btn" @click="bukaPratinjauInvoice(inv)">Pratinjau</button>
              <button type="button" class="btn kecil-btn" @click="unduhPdfSatu(inv)">PDF</button>
              <button type="button" class="btn kecil-btn" title="Hapus invoice" @click="hapusInvoice(inv.id)">×</button>
            </div>
          </div>

          <div v-if="bukaInv[inv.id]" class="inv-isi">
            <div class="grid-form">
              <label><span>Kategori Vendor</span>
                <select :value="inv.kategori" @change="e => gantiKategoriInvoice(inv, e.target.value)">
                  <option v-for="k in KATEGORI_VENDOR" :key="k.id" :value="k.id">{{ k.nama }}</option>
                </select>
              </label>
              <label><span>Preset Vendor</span>
                <select :value="inv.vendor.nama" @change="e => gantiPresetVendor(inv, e.target.value)">
                  <option v-for="v in (PRESET_VENDOR[inv.kategori] || PRESET_VENDOR.operasional)" :key="v.nama" :value="v.nama">{{ v.nama }}</option>
                </select>
              </label>
              <label><span>Gaya Khusus (opsional)</span>
                <select v-model="inv.formatId">
                  <option value="">Ikut Gaya Pos ({{ (FORMAT_INVOICE_BEBAN.find(x => x.id === gayaPerKategori[inv.kategori]) || formatAktif).nama }})</option>
                  <option v-for="f in FORMAT_INVOICE_BEBAN" :key="f.id" :value="f.id">{{ f.no }}. {{ f.nama }}</option>
                </select>
              </label>
              <label><span>No. Invoice</span><input v-model="inv.noInvoice"></label>
              <label><span>Tanggal (DD/MM/YYYY)</span><input v-model="inv.tgl"></label>
              <label><span>Nama Vendor</span><input v-model="inv.vendor.nama"></label>
              <label><span>Alamat Vendor</span><input v-model="inv.vendor.alamat"></label>
              <label><span>Rekening Pembayaran</span><input v-model="inv.vendor.bank"></label>
              <label><span>PPN</span>
                <select v-model="inv.modePpn">
                  <option value="tanpa">Tanpa PPN (Non-PKP)</option>
                  <option value="exclude">PPN 11% (Exclude)</option>
                  <option value="include">PPN 11% (Include)</option>
                </select>
              </label>
              <label><span>Diskon (Rp)</span><input type="number" min="0" v-model.number="inv.diskon"></label>
              <label><span>Target Nominal (Rp)</span><input type="number" min="0" v-model.number="inv.targetNominal"></label>
              <label class="cek-inline" style="align-self:end;padding-bottom:6px">
                <input type="checkbox" v-model="inv.lunas"> Tampilkan cap LUNAS
              </label>
            </div>

            <div class="baris-aksi">
              <button type="button" class="btn kecil-btn" @click="susunUlangItemPasTarget(inv)">Susun Item Pas Target</button>
              <button type="button" class="btn kecil-btn" @click="tambahBarisItem(inv)">+ Tambah Item</button>
            </div>

            <div class="tabel-wrap">
              <table class="tbl">
                <thead>
                  <tr>
                    <th>Nama Barang / Jasa</th>
                    <th style="width:70px">Qty</th>
                    <th style="width:90px">Satuan</th>
                    <th style="width:120px" class="num">Harga (Rp)</th>
                    <th style="width:120px" class="num">Jumlah</th>
                    <th style="width:44px"></th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="(it, idx) in inv.items" :key="idx">
                    <td><input class="inp-ket" v-model="it.nama"></td>
                    <td><input type="number" min="1" class="inp-sm" v-model.number="it.qty" @input="it.total = (it.qty || 1) * (it.harga || 0)"></td>
                    <td><input class="inp-sm" v-model="it.satuan"></td>
                    <td class="num"><input type="number" min="0" class="inp-num" v-model.number="it.harga" @input="it.total = (it.qty || 1) * (it.harga || 0)"></td>
                    <td class="num">{{ rupiah((Number(it.qty) || 0) * (Number(it.harga) || 0)) }}</td>
                    <td><button type="button" class="btn kecil-btn" @click="hapusBarisItem(inv, idx)">×</button></td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>

      <div v-if="invoices.length" class="baris-aksi" style="padding-top:6px;border-top:1px solid var(--rule-2)">
        <button type="button" class="btn utama" @click="unduhZip">
          Unduh Semua Invoice Beban Usaha (ZIP)
        </button>
      </div>
    </section>

    <!-- Popup Pratinjau (Format maupun Invoice) -->
    <div v-if="pratinjauFmt || pratinjauInv" class="modal-bg" role="dialog" aria-modal="true" @click.self="tutupPratinjau">
      <div class="modal-box">
        <div class="modal-hdr">
          <div v-if="pratinjauFmt" class="baris-aksi">
            <button type="button" class="btn kecil-btn" :disabled="pratinjauSibuk" title="Gaya sebelumnya (←)" @click="geserFormatPratinjau(-1)">‹</button>
            <b>{{ pratinjauFmt.no }}. {{ pratinjauFmt.nama }}</b>
            <button type="button" class="btn kecil-btn" :disabled="pratinjauSibuk" title="Gaya berikutnya (→)" @click="geserFormatPratinjau(1)">›</button>
            <span class="kap-tag">{{ pratinjauFmt.kapAcuan }}</span>
          </div>
          <div v-else-if="pratinjauInv">
            <b>{{ pratinjauInv.posNama }} · {{ pratinjauInv.noInvoice }}</b>
          </div>
          <button type="button" class="btn kecil-btn" @click="tutupPratinjau" aria-label="Tutup">×</button>
        </div>
        <div v-if="pratinjauFmt" class="modal-sub">
          <div class="pil-grup">
            <button
              v-for="k in KATEGORI_VENDOR"
              :key="k.id"
              type="button"
              :class="{ on: pratinjauKategori === k.id }"
              @click="pratinjauKategori = k.id; muatPratinjauFormat()"
            >{{ k.nama.split(' ')[0] }}</button>
          </div>
          <span class="kecil">{{ pratinjauFmt.ringkas }}</span>
        </div>
        <div class="modal-isi">
          <p v-if="pratinjauSibuk" class="kecil">Menyiapkan pratinjau…</p>
          <img v-else-if="pratinjauImg" :src="pratinjauImg" :alt="'Pratinjau ' + (pratinjauFmt?.nama || pratinjauInv?.noInvoice || '')">
        </div>
        <div class="modal-ftr">
          <span v-if="pratinjauFmt" class="kecil" style="margin-right:auto">← / → untuk ganti gaya</span>
          <button v-if="pratinjauFmt" type="button" class="btn utama kecil-btn" @click="pakaiFormatPratinjau">Pakai gaya ini</button>
          <button v-else-if="pratinjauInv" type="button" class="btn utama kecil-btn" @click="unduhPdfSatu(pratinjauInv)">Unduh PDF</button>
          <button type="button" class="btn kecil-btn" @click="tutupPratinjau">Tutup</button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.ibu{display:grid;gap:14px}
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
.chip-persen{display:inline-block;padding:2px 8px;background:var(--good-bg);color:var(--good);border-radius:2px;font-size:12px;font-weight:600}
.grid-form{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:8px}
.grid-form label{display:grid;gap:3px;font-size:12px;font-weight:600;color:var(--ink-2)}
.grid-form input,.grid-form select,.sel-kecil{border:1px solid var(--rule);background:var(--sheet);color:var(--ink);border-radius:3px;padding:6px 8px;font:400 13px var(--f-body)}
.cek-inline{display:inline-flex;align-items:center;gap:5px;font-size:13px;color:var(--ink)}
.grid-pos-gaya{display:grid;grid-template-columns:repeat(auto-fill,minmax(320px,1fr));gap:8px}
.baris-pos-gaya{display:grid;gap:6px;padding:9px 10px;border:1px solid var(--rule);background:var(--sheet);border-radius:4px}
.baris-pos-gaya.bentrok{border-color:var(--warn);background:var(--warn-bg)}
.pos-gaya-info{display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;font-size:13px}
.pos-gaya-kontrol{display:flex;align-items:center;gap:6px}
.sel-gaya{flex:1;min-width:0;border:1px solid var(--rule);background:var(--sheet);color:var(--ink);border-radius:6px;padding:6px 10px;font:600 13px var(--f-body);cursor:pointer}
.sel-gaya:hover{border-color:var(--ink)}
.kap-tag{margin-left:auto;font-size:11px;padding:1px 6px;border-radius:2px;background:var(--sheet-2);color:var(--ink-2);border:1px solid var(--rule)}
.pemakai{display:flex;gap:4px;flex-wrap:wrap}
.tag-pt{display:inline-flex;align-items:center;gap:3px;font-size:11px;padding:1px 6px;border-radius:2px;background:var(--calm-bg);color:var(--ink)}
.tag-pt.sama{background:var(--warn-bg);color:var(--warn);font-weight:600}
.x-pt{border:0;background:transparent;color:inherit;cursor:pointer;padding:0 2px;font-size:12px;line-height:1}
.btn-preview{margin-left:auto}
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
.daftar-inv{display:grid;gap:8px}
.kartu-inv{border:1px solid var(--rule);border-radius:3px;background:var(--sheet)}
.inv-hdr{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;padding:8px 10px}
.pos-toggle{display:inline-flex;align-items:center;gap:6px;border:0;background:transparent;color:var(--ink);cursor:pointer;font:inherit;padding:0;text-align:left}
.pos-kanan{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.inv-isi{padding:10px;border-top:1px solid var(--rule-2);display:grid;gap:10px;background:var(--sheet-2)}
.tabel-wrap{overflow-x:auto}
.tbl{width:100%;border-collapse:collapse;font-size:13px;background:var(--sheet)}
.tbl th,.tbl td{padding:6px 8px;border-bottom:1px solid var(--rule-2);text-align:left}
.tbl thead th{background:var(--sheet-2);border-bottom:1px solid var(--ink);font-size:12px;color:var(--ink-2)}
.tbl .num{text-align:right;font-variant-numeric:tabular-nums}
.inp-ket{width:100%;min-width:160px;border:1px solid var(--rule);border-radius:3px;padding:3px 6px;font:inherit;background:var(--sheet);color:var(--ink)}
.inp-sm{width:70px;border:1px solid var(--rule);border-radius:3px;padding:3px 6px;font:inherit;background:var(--sheet);color:var(--ink)}
.inp-num{width:110px;text-align:right;border:1px solid var(--rule);border-radius:3px;padding:3px 6px;font:inherit;background:var(--sheet);color:var(--ink)}
.status{display:inline-block;padding:1px 7px;border-radius:2px;font-size:11.5px;font-weight:600}
.status.ok{background:var(--good-bg);color:var(--good)}
.status.warn{background:var(--warn-bg);color:var(--warn)}
.modal-bg{position:fixed;inset:0;background:rgb(7 20 15 / .5);display:grid;place-items:center;padding:16px;z-index:1000}
.modal-box{width:min(460px,94vw);max-height:86vh;display:grid;grid-template-rows:auto auto 1fr auto;gap:8px;background:var(--sheet);border:1px solid var(--rule);border-radius:4px;padding:12px;box-shadow:0 24px 64px rgb(7 20 15 / .3)}
.modal-hdr{display:flex;justify-content:space-between;align-items:center;gap:8px;border-bottom:1px solid var(--rule);padding-bottom:6px}
.modal-sub{display:grid;gap:6px}
.pil-grup{display:flex;gap:4px;flex-wrap:wrap}
.pil-grup button{border:1px solid var(--rule);background:var(--sheet);color:var(--ink);border-radius:999px;padding:3px 9px;font:500 12px var(--f-body);cursor:pointer}
.pil-grup button.on{background:var(--ink);color:var(--paper);border-color:var(--ink)}
.modal-isi{overflow:auto;border:1px solid var(--rule-2);background:var(--sheet-2);padding:6px;display:grid;place-items:center}
.modal-isi img{width:100%;height:auto;display:block;border:1px solid var(--rule)}
.modal-ftr{display:flex;justify-content:flex-end;gap:6px}
</style>
