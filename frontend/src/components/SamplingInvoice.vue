<script setup>
// Tab Invoice halaman Sampling. Tiga sumber: isi manual (berdiri sendiri, tanpa rekening koran), dari penggabungan
// (keberangkatan yang cocok di tab Penggabungan, bisa diubah), atau transaksi hasil
// sampling tab Rekening Koran, satu invoice per nama "Tagihan ke" (transfer beberapa kali dari nama yang sama masuk
// note pembayaran satu invoice). Hasil: PDF A4 tegak,
// satu invoice per halaman, tanpa kop surat (bagian atas kosong untuk kertas berkop); pratinjau memakai PDF yang sama.
// Data tetap di browser.
import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { namaUnduhan } from '../lib/daftarBerkas.js'
import { rupiah } from '../lib/rekeningKoran.js'
import { invoiceManual, isiRekeningKosong } from '../lib/invoice.js'
import { pesanGagalPdf, bacaSheetExcel } from '../lib/bacaBerkas.js'
import { TEMA, temaUntuk, TATA, tataUntuk, bacaKop, ruangUntukKop, ISIAN_TAMBAHAN } from '../lib/invoicePdf.js'
import { pilihTemplat, dipakaiLain, catatPemakaian, rapikanTemplat, gabungTemplat, saringTemplatBawaan } from '../lib/templatPt.js'
import { petaTemplat, blokBawah, areaMutasi, tepiKanan, latarBaris, warnaTeks } from '../lib/invoiceTemplat.js'
import { invoiceDariExcel, invoiceDariKotak, invoiceDariExcelWarna, cekInvoiceRekening, trxDariHasil } from '../lib/penggabungan.js'

const props = defineProps({ namaPt: { type: String, default: '' }, hasil: { type: Object, default: null }, kiriman: { type: Object, default: null }, dariGabung: { type: Array, default: () => [] }, mutasi: { type: Array, default: () => [] } })

// Isian umum dan isian per invoice (nomor, tanggal, keterangan, pax, diskon).
// Detail rekening dan pengaturan (judul, pola, mulai nomor, Hormat kami, ruang atas, tema, tata letak) disimpan di
// browser ini supaya tidak diatur ulang tiap membuka halaman. Kop surat tidak disimpan (gambar besar).
const SIMPAN_REKENING = 'sampling-invoice-rekening', SIMPAN_ISIAN = 'sampling-invoice-isian'
const KUNCI_SIMPAN = ['judul', 'pola', 'mulai', 'hormat', 'ruangAtas', 'tema', 'tata', 'bayarRinci']
const tersimpan = (() => { try { const x = JSON.parse(localStorage.getItem(SIMPAN_ISIAN) || '{}'); return x && typeof x === 'object' ? x : {} } catch { return {} } })()
const isian = reactive({ judul: 'INVOICE', pola: '{n}/RK/{bln}/{thn}', mulai: 1, hormat: '', rekening: (() => { try { return localStorage.getItem(SIMPAN_REKENING) || '' } catch { return '' } })(), ruangAtas: 40, tema: 'teal', tata: 't1', kop: null, bayarRinci: false })
// Hormat kami otomatis mengikuti Nama PT dari tab Rekening Koran selama pengguna belum mengisinya sendiri.
let hormatManual = !!String(tersimpan.hormat || '').trim()
for (const k of KUNCI_SIMPAN) if (tersimpan[k] != null && tersimpan[k] !== '') isian[k] = tersimpan[k]
watch(() => KUNCI_SIMPAN.map(k => isian[k]), v => {
  try { localStorage.setItem(SIMPAN_ISIAN, JSON.stringify(Object.fromEntries(KUNCI_SIMPAN.map((k, i) => [k, k === 'hormat' && !hormatManual ? '' : k === 'ruangAtas' && isian.kop ? (tersimpan.ruangAtas ?? 40) : v[i]])))) } catch { /* penyimpanan penuh: tetap dipakai */ }
})
// Isian tambahan per template (harga termasuk/tidak termasuk, jabatan, jatuh tempo, alamat klien, kota): yang tampil
// hanya isian milik template terpilih (semua isian bila template berbeda tiap invoice). Disimpan di browser ini; kosong =
// tidak ditulis di PDF.
const SIMPAN_TAMBAHAN = 'sampling-invoice-tambahan'
// Kunci "u:<label>" = isian tema unggahan (mis. "u:Airlines"), lihat isiTemplat.
isian.tambahan = (() => { try { const x = JSON.parse(localStorage.getItem(SIMPAN_TAMBAHAN) || '{}'); return { ...Object.fromEntries(Object.entries(x || {}).filter(([k, v]) => k.startsWith('u:') && v != null).map(([k, v]) => [k, String(v)])), ...Object.fromEntries(ISIAN_TAMBAHAN.map(f => [f.k, x && x[f.k] != null ? String(x[f.k]) : ''])) } } catch { return Object.fromEntries(ISIAN_TAMBAHAN.map(f => [f.k, ''])) } })()
watch(() => isian.tambahan, v => { try { localStorage.setItem(SIMPAN_TAMBAHAN, JSON.stringify(v)) } catch { /* penyimpanan penuh: tetap dipakai */ } }, { deep: true })
watch(() => isian.rekening, v => { try { localStorage.setItem(SIMPAN_REKENING, v || '') } catch { /* penyimpanan penuh: tetap dipakai */ } })
watch(() => props.namaPt, v => { if (!hormatManual && v) isian.hormat = v }, { immediate: true })
// Kop surat (opsional): gambar (PNG/JPG/WEBP) atau PDF (halaman pertama). Dibaca otomatis (bacaKop):
// - kop satu halaman (kertas berkop, termasuk yang bukan persis A4) dipasang penuh A4, dan isi invoice diletakkan di
//   antara kop atas dan footer;
// - kop pita dipotong tepi kosongnya lalu dipasang selebar area isi; "Ruang kosong atas" diisi sesuai tingginya.
// Diproses di browser saja.
const kopErr = ref('')
const kopProses = ref(false)
async function kanvasKop(file) {
  const c = document.createElement('canvas')
  if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) {
    const pdfjs = await import('pdfjs-dist')
    pdfjs.GlobalWorkerOptions.workerSrc = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default
    const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise
    const page = await doc.getPage(1)
    const v = page.getViewport({ scale: 1 }), vp = page.getViewport({ scale: 2400 / Math.max(v.width, v.height) })
    c.width = Math.round(vp.width); c.height = Math.round(vp.height)
    const g = c.getContext('2d')
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height)
    await page.render({ canvasContext: g, viewport: vp }).promise
    return c
  }
  if (!file.type.startsWith('image/')) throw new Error('Kop surat harus berupa gambar (PNG, JPG) atau PDF.')
  const gb = await createImageBitmap(file)
  const k = Math.min(1, 3000 / Math.max(gb.width, gb.height))
  c.width = Math.round(gb.width * k); c.height = Math.round(gb.height * k)
  const g = c.getContext('2d')
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height)
  g.drawImage(gb, 0, 0, c.width, c.height)
  return c
}
// Pesan gagal unggah: galat pdf.js (bahasa Inggris) diganti pesan Indonesia. PDF berkata sandi tidak bisa dibuka di sini.
const pesanUnggah = x => x?.name === 'PasswordException' ? 'PDF dikunci kata sandi: simpan ulang tanpa kata sandi (mis. cetak ke PDF) lalu unggah lagi.'
  : /PDFException$/.test(x?.name || '') ? pesanGagalPdf(x) : x?.message || String(x)
async function unggahKop(e) {
  const file = e.target.files?.[0]
  e.target.value = ''
  if (!file) return
  kopErr.value = ''
  kopProses.value = true
  try {
    const c = await kanvasKop(file)
    // Tanda tinta per baris/kolom: piksel yang tidak hampir putih.
    const { data } = c.getContext('2d').getImageData(0, 0, c.width, c.height)
    // Piksel gelap (jumlah per baris/kolom) untuk membaca bingkai kertas berkop yang bergaris dan berwatermark.
    const baris = new Array(c.height).fill(false), kolom = new Array(c.width).fill(false)
    const gelapBaris = new Array(c.height).fill(0), gelapKolom = new Array(c.width).fill(0)
    for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) {
      const p = (y * c.width + x) * 4
      if (data[p + 3] <= 20) continue
      const m = Math.min(data[p], data[p + 1], data[p + 2])
      if (m < 225) { baris[y] = true; kolom[x] = true }
      if (m < 110) { gelapBaris[y]++; gelapKolom[x]++ }
    }
    const hasil = bacaKop(baris, kolom, { baris: gelapBaris, kolom: gelapKolom })
    if (!hasil) throw new Error('Kop surat kosong (tidak ada tulisan atau gambar).')
    let kanvas = c
    if (hasil.mode === 'pita') {
      const { x, y, w, h } = hasil.potong
      kanvas = document.createElement('canvas')
      kanvas.width = w; kanvas.height = h
      kanvas.getContext('2d').drawImage(c, x, y, w, h, 0, 0, w, h)
    }
    const kop = { data: kanvas.toDataURL('image/jpeg', 0.92), w: kanvas.width, h: kanvas.height, nama: file.name, mode: hasil.mode, bawah: hasil.bawah, kiri: hasil.kiri, kanan: hasil.kanan }
    isian.kop = kop
    isian.ruangAtas = hasil.mode === 'halaman' ? hasil.atas : ruangUntukKop(kop)
  } catch (x) { kopErr.value = pesanUnggah(x) } finally { kopProses.value = false }
}
// Pemakaian template per PT (browser ini): PT yang sudah punya template memakai template itu lagi; PT baru dipilihkan
// template pertama yang belum dipakai PT lain, mulai Template 1. Dicatat saat PDF diunduh.
const SIMPAN_PEMAKAIAN = 'sampling-template-pt'
const pemakaian = ref((() => { try { const x = JSON.parse(localStorage.getItem(SIMPAN_PEMAKAIAN) || '[]'); return Array.isArray(x) ? x : [] } catch { return [] } })())
watch(pemakaian, v => { try { localStorage.setItem(SIMPAN_PEMAKAIAN, JSON.stringify(v)) } catch { /* penyimpanan penuh: tetap dipakai */ } }, { deep: true })
const URUTAN_TEMPLAT = TATA.map(t => t.k)
const namaTemplat = k => TATA.find(t => t.k === k)?.nama || k
watch(() => props.namaPt, pt => { const t = pilihTemplat(pemakaian.value, pt, URUTAN_TEMPLAT); if (t) isian.tata = t }, { immediate: true })
const ptLain = k => dipakaiLain(pemakaian.value, k, props.namaPt)
const peringatanTemplat = computed(() => { if (isian.tata === 'acak' || !props.namaPt) return ''; const lain = ptLain(isian.tata); return lain.length ? `${namaTemplat(isian.tata)} sudah dipakai ${lain.join(', ')}.` : '' })
function catatTemplat() {
  if (!props.namaPt || templatDipilih.value || isian.tata === 'acak') return
  pemakaian.value = catatPemakaian(pemakaian.value, isian.tata, props.namaPt, new Date().toISOString().slice(0, 10))
}
const isianTambahanTampil = computed(() => {
  // Tema unggahan: satu kolom per isian contoh yang tidak ada datanya (P.O. Number, Airlines, Type, dsb.).
  if (templatDipilih.value) {
    const ada = new Map()
    for (const f of templatDipilih.value.bidang || []) if (f.kunci === 'isian' && f.label && !ada.has(f.label)) ada.set(f.label, { k: 'u:' + f.label, label: f.label, contoh: f.str ? `mis. ${f.str}` : '' })
    return [...ada.values()]
  }
  const punya = isian.tata === 'acak' ? new Set(TATA.flatMap(t => t.tambahan || [])) : new Set(TATA.find(t => t.k === isian.tata)?.tambahan || [])
  return ISIAN_TAMBAHAN.filter(f => punya.has(f.k))
})
const urutPemakaian = computed(() => [...pemakaian.value].sort((a, b) => URUTAN_TEMPLAT.indexOf(a.t) - URUTAN_TEMPLAT.indexOf(b.t)))
const hapusPemakaian = d => { pemakaian.value = pemakaian.value.filter(x => x !== d) }
// Nama template di belakang nama berkas unduhan.
const labelTemplat = () => (templatDipilih.value ? templatDipilih.value.nama : isian.tata === 'acak' ? 'Template acak' : namaTemplat(isian.tata)).replace(/[\\/:*?"<>|]+/g, ' ')
function hapusKop() { isian.kop = null; isian.ruangAtas = 40 }

// Tema unggahan: contoh invoice PDF (yang teksnya bisa dipilih). Tampilannya dipakai apa adanya; isian yang berubah
// per invoice (Kepada, nomor, tanggal, keberangkatan, rincian, diskon, total) dihapus dari gambar dengan warna latar
// di sekitarnya, lalu ditulis ulang per invoice di tempat yang sama. Disimpan di browser (localStorage) dan di server.
const SIMPAN_TEMPLAT = 'radar.invoice.templat', SIMPAN_TEMPLAT_DIBUANG = 'radar.invoice.templat.dibuang'
const templatList = ref((() => { try { return rapikanTemplat(JSON.parse(localStorage.getItem(SIMPAN_TEMPLAT) || '[]')) } catch { return [] } })())
const templatDibuang = ref((() => { try { const x = JSON.parse(localStorage.getItem(SIMPAN_TEMPLAT_DIBUANG) || '[]'); return Array.isArray(x) ? x : [] } catch { return [] } })())
watch(templatDibuang, v => { try { localStorage.setItem(SIMPAN_TEMPLAT_DIBUANG, JSON.stringify(v)) } catch {} }, { deep: true })
// Tema contoh invoice tersimpan yang sudah dihapus: kembali ke tema rekomendasi.
if (String(isian.tema).startsWith('u:') && ((String(isian.tema).startsWith('u:bawaan-') && templatDibuang.value.includes(isian.tema.slice(2))) || (!String(isian.tema).startsWith('u:bawaan-') && !templatList.value.some(t => 'u:' + t.id === isian.tema)))) isian.tema = 'teal'
// Tema bawaan (17 Des 2026): contoh invoice PT Adam (2024 UMRAH REG 04 NOV 9D WILLY LUQMANULLAHIM) yang sudah dipetakan,
// disertakan di aplikasi (public/tema/); bisa dihapus/disembunyikan oleh pengguna di browser ini.
const TEMA_BAWAAN = ['tema/pt-adam.json']
const temaBawaan = ref([])
Promise.all(TEMA_BAWAAN.map(f => fetch(import.meta.env.BASE_URL + f).then(r => (r.ok ? r.json() : null)).catch(() => null)))
  .then(list => { temaBawaan.value = list.filter(Boolean) })
const temaBawaanTampil = computed(() => saringTemplatBawaan(temaBawaan.value, templatDibuang.value))
const semuaTemplat = computed(() => [...temaBawaanTampil.value, ...templatList.value.filter(t => !t.bawaan)])
const templatErr = ref(''), templatProses = ref(false)
const templatDipilih = computed(() => String(isian.tema).startsWith('u:') ? semuaTemplat.value.find(t => 'u:' + t.id === isian.tema) || null : null)
const namaTema = i => templatDipilih.value ? templatDipilih.value.nama : temaUntuk(isian.tema, i).nama
// Tema unggahan lama (sebelum ada tepi sel): tepi kanan sel dibaca dari gambarnya sekali, lalu disimpan.
watch(templatDipilih, async t => {
  if (!t || t.tepi || t.bawaan) return
  try {
    const img = new Image()
    await new Promise((ok, gagal) => { img.onload = ok; img.onerror = gagal; img.src = t.data })
    const c = document.createElement('canvas')
    c.width = img.width; c.height = img.height
    const g = c.getContext('2d')
    g.drawImage(img, 0, 0)
    const k = c.width / t.w
    tepiKanan(t.bidang, c.width, k, y => g.getImageData(0, y, c.width, 1).data)
    t.tepi = true
    templatList.value = [...templatList.value]
    simpanTemplat()
  } catch {}
}, { immediate: true })
// Juga disimpan di server (17 Des 2026) supaya muncul di semua browser tim; dari domain publik server menolak (hanya
// baca), tema tetap tersimpan di browser ini.
function simpanTemplat() {
  const bersih = templatList.value.map(({ lokal: _l, ...x }) => x)
  try { localStorage.setItem(SIMPAN_TEMPLAT, JSON.stringify(templatList.value)) } catch { templatErr.value = 'Tema dipakai, tetapi tidak tersimpan di browser (ruang penyimpanan penuh).' }
  fetch('/api/invoice-tema', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(bersih) })
    .then(r => {
      if (r.ok) {
        if (templatList.value.some(t => t.lokal)) {
          templatList.value = bersih
          try { localStorage.setItem(SIMPAN_TEMPLAT, JSON.stringify(templatList.value)) } catch {}
        }
      } else if (r.status === 403) {
        templatList.value = templatList.value.map(t => ({ ...t, lokal: true }))
        try { localStorage.setItem(SIMPAN_TEMPLAT, JSON.stringify(templatList.value)) } catch {}
      } else {
        templatErr.value = 'Tema tersimpan di browser ini, tetapi gagal disimpan di server.'
      }
    })
    .catch(() => {})
}
// Tema dari server: dirapikan (tanpa duplikat nama) dan digabung dengan tema lokal-saja.
fetch('/api/invoice-tema').then(r => (r.ok ? r.json() : null)).then(server => {
  if (!Array.isArray(server)) return
  const rapi = gabungTemplat(server, templatList.value)
  templatList.value = rapi
  try { localStorage.setItem(SIMPAN_TEMPLAT, JSON.stringify(rapi)) } catch {}
  if (String(isian.tema).startsWith('u:') && !String(isian.tema).startsWith('u:bawaan-') && !rapi.some(t => 'u:' + t.id === isian.tema)) isian.tema = 'teal'
  if (rapi.filter(t => !t.lokal).length !== server.length) simpanTemplat()
}).catch(() => {})
// Warna terbanyak (dibulatkan) di dalam kotak teks (huruf hanya sebagian kecil piksel): dipakai menutup teks lama.
function warnaLatar(data, lebar, tinggi, x0, y0, x1, y1) {
  const hit = new Map()
  const ambil = (x, y) => {
    if (x < 0 || y < 0 || x >= lebar || y >= tinggi) return
    const p = (y * lebar + x) * 4, k = [data[p], data[p + 1], data[p + 2]].map(v => Math.round(v / 8) * 8).join(',')
    hit.set(k, (hit.get(k) || 0) + 1)
  }
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) ambil(x, y)
  const k = [...hit].sort((a, b) => b[1] - a[1])[0]?.[0] || '255,255,255'
  return k.split(',').map(v => Math.min(255, Number(v)))
}
async function unggahTemplat(e) {
  const file = e.target.files?.[0]
  e.target.value = ''
  if (!file) return
  templatErr.value = ''
  templatProses.value = true
  try {
    if (!(file.type === 'application/pdf' || /\.pdf$/i.test(file.name))) throw new Error('Tema unggahan harus PDF contoh invoice (teksnya bisa dipilih), bukan gambar.')
    const pdfjs = await import('pdfjs-dist')
    pdfjs.GlobalWorkerOptions.workerSrc = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default
    const pdf = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise
    const page = await pdf.getPage(1)
    const v = page.getViewport({ scale: 1 })
    const teks = await page.getTextContent()
    // Posisi lewat viewport: halaman yang kotaknya tidak mulai dari 0 (mis. contoh PT Adam, bergeser 8 pt) tetap pas.
    const items = teks.items.map(i => { const [x, y] = v.convertToViewportPoint(i.transform[4], i.transform[5]); return { str: i.str || '', x, y, w: i.width, size: Math.hypot(i.transform[0], i.transform[1]) } })
    const bidang = petaTemplat(items)
    if (!bidang.some(f => f.kunci === 'total') || bidang.length < 3) throw new Error('Isian invoice (No. Invoice, Kepada, Total/Jumlah Terbayar, tabel Harga) tidak terbaca. Pastikan PDF berisi teks, bukan hasil pindai.')
    // Kanvas berukuran A4 (1800 x 2546 px). Contoh dipasang tanpa direntangkan: pas lebar A4 (Letter dan yang lebih
    // pendek), atau pas tinggi dan di tengah bila contoh lebih jangkung. Sisa tinggi dipakai untuk menurunkan footer.
    const c = document.createElement('canvas')
    c.width = 1800; c.height = Math.round(1800 * 297 / 210)
    const k = Math.min(c.width / v.width, c.height / v.height), vp = page.getViewport({ scale: k })
    const ox = Math.round((c.width - vp.width) / 2)
    if (ox) for (const f of bidang) { f.x0 += ox / k; f.x1 += ox / k }
    const g = c.getContext('2d')
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height)
    await page.render({ canvasContext: g, viewport: vp, transform: ox ? [1, 0, 0, 1, ox, 0] : undefined }).promise
    const { data } = g.getImageData(0, 0, c.width, c.height)
    // Per isian: kepekatan tinta (untuk menebak huruf tebal) dan warna teks, lalu ditutup warna latar.
    const kotak = bidang.map(f => ({ f, x0: Math.floor((f.x0 - 0.6) * k), x1: Math.ceil((f.x1 + 0.6) * k), y0: Math.floor((f.y - f.size * 0.8) * k), y1: Math.ceil((f.y + f.size * 0.24) * k) }))
    for (const b of kotak) {
      const latar = warnaLatar(data, c.width, c.height, b.x0, b.y0, b.x1, b.y1)
      let n = 0, tinta = 0
      const jum = [0, 0, 0]
      for (let y = Math.max(0, b.y0); y <= Math.min(c.height - 1, b.y1); y++) for (let x = Math.max(0, b.x0); x <= Math.min(c.width - 1, b.x1); x++) {
        const p = (y * c.width + x) * 4
        n++
        if (Math.abs(data[p] - latar[0]) + Math.abs(data[p + 1] - latar[1]) + Math.abs(data[p + 2] - latar[2]) > 120) { tinta++; jum[0] += data[p]; jum[1] += data[p + 1]; jum[2] += data[p + 2] }
      }
      b.pekat = n ? tinta / n : 0
      b.f.warna = tinta ? warnaTeks(jum.map(x => Math.round(x / tinta))) : [0, 0, 0]
      b.latar = latar
      b.baris = latarBaris(data, c.width, c.height, b, latar)
    }
    const urut = kotak.map(b => b.pekat).sort((a, b) => a - b), tengah = urut[Math.floor(urut.length / 2)] || 0
    for (const b of kotak) {
      b.f.tebal = tengah > 0 && b.pekat > tengah * 1.35
      // Ditutup per baris piksel (latarBaris): kotak yang sebagian mengenai pita abu-abu tidak ikut abu-abu seluruhnya.
      b.baris.forEach((w, i) => { if (i < b.y1 - b.y0) { g.fillStyle = `rgb(${w.join(',')})`; g.fillRect(b.x0, b.y0 + i, b.x1 - b.x0, 1) } })
    }
    // Tanda tinta per baris (footer = blok tinta terakhir, lihat blokBawah).
    const sesudah = g.getImageData(0, 0, c.width, c.height).data
    const baris = new Array(c.height).fill(false)
    for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x += 2) {
      const p = (y * c.width + x) * 4
      if (Math.min(sesudah[p], sesudah[p + 1], sesudah[p + 2]) < 225) { baris[y] = true; break }
    }
    // Tepi atas dan bawah dibuat presisi: isi utama (kop sampai tabel) dinaikkan ke margin atas 3%, footer diturunkan ke
    // margin bawah 3%; ruang di antaranya untuk mutasi rekening.
    const margin = Math.round(c.height * 0.03)
    const pindah = (y0, y1, geser) => {
      const potong = g.getImageData(0, y0, c.width, y1 - y0 + 1)
      g.fillStyle = '#fff'; g.fillRect(0, y0, c.width, y1 - y0 + 1)
      g.putImageData(potong, 0, y0 + geser)
    }
    const isiBawah = Math.max(...bidang.map(f => f.y + f.size)) * k
    const blok = blokBawah(baris)
    const adaFooter = blok && blok.y0 > isiBawah
    const atasIsi = baris.indexOf(true), bawahIsi = adaFooter ? blok.y0 - 1 : c.height - 1
    let atasFooter = c.height / k
    if (atasIsi > margin) {
      const naik = atasIsi - margin
      pindah(atasIsi, bawahIsi, -naik)
      for (const f of bidang) f.y -= naik / k
    }
    if (adaFooter) {
      const turun = Math.max(0, c.height - margin - blok.y1)
      if (turun) pindah(blok.y0, blok.y1, turun)
      atasFooter = (blok.y0 + turun) / k
    }
    // Tepi kiri kotak Diskon/Jumlah Terbayar: piksel bertinta pertama di baris diskon, dari kiri tabel ke kanan. Mutasi
    // tidak melewati garis ini.
    let kiriKotak = 0
    const diskon = bidang.find(f => f.kunci === 'diskon') || bidang.find(f => f.kunci === 'total'), kiri = bidang.find(f => f.kunci === 'kepada' || f.kunci === 'no')
    if (diskon && kiri) {
      const yp = Math.round((diskon.y - diskon.size * 0.3) * k)
      const garis = g.getImageData(0, yp, c.width, 1).data
      for (let x = Math.round(kiri.x0 * k); x < diskon.x0 * k; x++) {
        if (Math.min(garis[x * 4], garis[x * 4 + 1], garis[x * 4 + 2]) < 225) { kiriKotak = x / k; break }
      }
    }
    const mutasi = areaMutasi(bidang, { atasFooter, kiriKotak })
    tepiKanan(bidang, c.width, k, y => g.getImageData(0, y, c.width, 1).data)
    const t = { id: Date.now().toString(36), nama: file.name.replace(/\.pdf$/i, ''), data: c.toDataURL('image/jpeg', 0.9), w: c.width / k, h: c.height / k, bidang, mutasi, tepi: true }
    templatList.value = rapikanTemplat([...templatList.value, t])
    simpanTemplat()
    isian.tema = 'u:' + t.id
  } catch (x) { templatErr.value = pesanUnggah(x) } finally { templatProses.value = false }
}
function hapusTemplat(target = templatDipilih.value) {
  const t = target
  if (!t) return
  if (!confirm(`Hapus tema "${t.nama}"?`)) return
  if (t.bawaan) {
    if (!templatDibuang.value.includes(t.id)) templatDibuang.value = [...templatDibuang.value, t.id]
  } else {
    templatList.value = templatList.value.filter(x => x.id !== t.id)
    simpanTemplat()
  }
  if (isian.tema === 'u:' + t.id) isian.tema = 'teal'
}
function hapusSemuaTemplat() {
  if (!semuaTemplat.value.length) return
  if (!confirm(`Hapus semua ${semuaTemplat.value.length} tema contoh invoice?`)) return
  const bawaanId = temaBawaanTampil.value.map(t => t.id)
  if (bawaanId.length) templatDibuang.value = [...new Set([...templatDibuang.value, ...bawaanId])]
  if (templatList.value.length) {
    templatList.value = []
    simpanTemplat()
  }
  if (String(isian.tema).startsWith('u:')) isian.tema = 'teal'
}
function pulihkanTemaBawaan() { templatDibuang.value = [] }
// Sumber invoice: 'manual' (isian kosong, bawaan) atau 'gabung' (dari tab Pendapatan & HPP / Excel hasil Pendapatan & HPP).
const sumber = ref('manual')
const manualDiubah = ref(false)
const lihat = ref(0)
watch(sumber, () => { lihat.value = 0 })
// Isian manual: daftar invoice, masing-masing dengan baris note pembayaran.
let idBaru = 0
const bayarKosong = () => ({ tanggal: '', ket: '', nominal: '' })
const invoiceKosong = () => ({ id: 'm' + ++idBaru, kepada: '', tanggal: '', nomor: '', uraian: '', pax: '', harga: '', diskon: '', bayar: [bayarKosong()] })
const manual = ref([invoiceKosong()])
watch(manual, () => { manualDiubah.value = true }, { deep: true })
// Sumber "Dari penggabungan": daftar sendiri (bisa diubah seperti isi manual), diisi dari keberangkatan yang cocok di
// tab Penggabungan: saat tombol Kirim di sana diklik, saat sumber ini dipilih dan daftarnya masih kosong, atau lewat
// tombol "Muat ulang dari Penggabungan" (isian yang diubah di sini diganti).
const gabung = ref([])
const dariGabung = daftarG => (daftarG || []).map(x => ({ ...invoiceKosong(), ...x, bayar: x.bayar?.length ? x.bayar.map(b => ({ ...b })) : [bayarKosong()] }))
function muatGabung(daftarG = props.dariGabung) { gabung.value = dariGabung(daftarG); lihat.value = 0 }
function pilihGabung() { if (!gabung.value.length) muatGabung(); sumber.value = 'gabung' }
// Excel hasil unduhan tab Pendapatan (sheet "Data invoice"): invoice dimuat lagi tanpa mengulang penggabungan, mis.
// setelah halaman dimuat ulang. Dibaca di browser saja.
const excelErr = ref(''), excelInfo = ref('')
let berkasUnggah = null
async function unggahExcelPendapatan(e) {
  const file = e.target.files?.[0]
  e.target.value = ''
  if (!file) return
  excelErr.value = ''; excelInfo.value = `Membaca ${file.name}…`
  try {
    const sheets = await bacaSheetExcel(file)
    // Urutan: sheet "Data invoice", lalu kotak per keberangkatan di sheet Pendapatan (lembar kerja tim / versi 2).
    let list = invoiceDariExcel(sheets) || invoiceDariKotak(sheets)
    // Excel versi lama (tanpa sheet "Data invoice"): transaksi tiap keberangkatan dibaca dari warna selnya.
    if (!list) {
      const { bacaXlsxBerwarna } = await import('../lib/excelWarna.js')
      list = invoiceDariExcelWarna(bacaXlsxBerwarna(new Uint8Array(await file.arrayBuffer())))
    }
    if (!list) throw new Error('Bukan Excel hasil tab Pendapatan & HPP (sheet Data invoice, kotak keberangkatan di sheet Pendapatan, atau Rekap dan sheet bank tidak ditemukan). Rekening koran asli (PDF, scan, foto, Excel bank) diunggah di tab Rekening Koran atau Pendapatan & HPP.')
    if (!list.length) throw new Error('Sheet "Data invoice" kosong: belum ada keberangkatan yang cocok.')
    muatGabung(list)
    berkasUnggah = file
    sumber.value = 'gabung'
    excelInfo.value = `${list.length} invoice dimuat dari ${file.name}.`
  } catch (x) { excelErr.value = x.message || String(x); excelInfo.value = '' }
}
watch(() => props.kiriman, k => { if (k?.daftar?.length) { muatGabung(k.daftar); sumber.value = 'gabung' } }, { immediate: true })
// Tersambung ke langkah 2: begitu tab Pendapatan punya keberangkatan cocok, sumber "Dari pendapatan" dipakai
// (kecuali isi manual sudah disentuh atau sumber itu sedang dibuka).
watch(() => props.dariGabung.length, n => { if (n && sumber.value !== 'gabung' && !manualDiubah.value) { muatGabung(); sumber.value = 'gabung' } }, { immediate: true })
// Kroscek ke langkah 1: tiap note pembayaran harus ada di transaksi pendapatan rekening koran (tanggal, bank, nominal).
// Mutasi dari tab Pendapatan (hasil Rekening Koran atau Excel unggahan di sana), bila kosong langsung dari tab Rekening Koran.
const mutasiRk = computed(() => (props.mutasi.length ? props.mutasi : trxDariHasil(props.hasil)))
const cekRk = computed(() => (sumber.value === 'gabung' && mutasiRk.value.length ? cekInvoiceRekening(gabung.value, mutasiRk.value) : null))
// Editor invoice dipakai bersama oleh isi manual dan dari penggabungan.
const aktif = computed(() => sumber.value === 'gabung' ? gabung.value : manual.value)
const tambahInvoice = () => { aktif.value.push(invoiceKosong()); lihat.value = aktif.value.length - 1 }
const hapusInvoice = i => { aktif.value.splice(i, 1); if (!aktif.value.length && sumber.value === 'manual') aktif.value.push(invoiceKosong()); lihat.value = Math.max(0, Math.min(lihat.value, aktif.value.length - 1)) }
const daftar = computed(() => invoiceManual(aktif.value, isian))
// Rekening untuk note pembayaran yang keterangannya kosong atau masih "Bank", diisi sekaligus di semua invoice.
const rekeningIsi = ref(''), rekeningInfo = ref('')
const kosongRekening = computed(() => aktif.value.reduce((n, inv) => n + (inv.bayar || []).filter(b => (b.tanggal || String(b.nominal || '').trim()) && (!String(b.ket || '').trim() || /^bank$/i.test(String(b.ket).trim()))).length, 0))
function isiRekening() { const n = isiRekeningKosong(aktif.value, rekeningIsi.value); rekeningInfo.value = n ? `${n} note pembayaran diisi ${rekeningIsi.value.trim()}.` : 'Tidak ada note yang kosong.' }
// Untuk status tab di halaman: invoice yang punya total (isian manual kosong tidak dihitung).
const emit = defineEmits(['jumlah', 'lanjut'])
watch(() => daftar.value.filter(x => x.total > 0).length, n => emit('jumlah', n), { immediate: true })
const total = computed(() => daftar.value.reduce((s, x) => s + x.total, 0))

// PDF: pratinjau (invoice terpilih) diperbarui sebentar setelah isian berhenti diubah; unduh berisi semua invoice.
const pratinjau = ref(''), sibuk = ref(false), pdfErr = ref('')
let jeda = null
// Benih acak untuk pilihan "berbeda tiap invoice": sama di pratinjau dan unduhan, diganti lewat "Acak ulang".
const benih = ref(Math.floor(Math.random() * 1e9))
// Huruf tema contoh (tema bawaan PT Adam: Bahnschrift) diambil dari komputer pengguna lewat Local Font Access
// (Chrome/Edge, sekali minta izin), lalu disematkan ke PDF. Berkas hurufnya tidak ikut di repo atau di server (lisensi
// Microsoft). Tanpa izin atau di browser lain: Helvetica.
const hurufTemplat = ref(null), hurufErr = ref('')
// Tema contoh yang punya baris pembayaran (DP-1/...): pilihan per mutasi rekening atau total saja.
const adaBarisBayar = computed(() => !!templatDipilih.value?.bidang?.some(f => f.kunci === 'bayarKet'))
const perluHuruf = computed(() => !!templatDipilih.value?.huruf && hurufTemplat.value?.nama !== templatDipilih.value.huruf)
async function ambilHuruf(minta) {
  const nama = templatDipilih.value?.huruf
  if (!nama || hurufTemplat.value?.nama === nama) return
  if (!('queryLocalFonts' in window)) { if (minta) hurufErr.value = 'Browser ini tidak bisa membaca huruf komputer. Pakai Chrome atau Edge.'; return }
  try {
    if (!minta) {
      const izin = await navigator.permissions?.query({ name: 'local-fonts' }).catch(() => null)
      if (izin?.state !== 'granted') return
    }
    const ada = (await window.queryLocalFonts()).find(f => f.postscriptName === nama || f.fullName === nama)
    if (!ada) { if (minta) hurufErr.value = `Huruf ${nama} tidak ada di komputer ini; PDF memakai Helvetica.`; return }
    const b = new Uint8Array(await (await ada.blob()).arrayBuffer())
    let bin = ''
    for (let i = 0; i < b.length; i += 0x8000) bin += String.fromCharCode(...b.subarray(i, i + 0x8000))
    hurufTemplat.value = { nama, data: btoa(bin) }
    hurufErr.value = ''
  } catch (e) { if (minta) hurufErr.value = 'Huruf tidak bisa dibaca: ' + (e.message || e) }
}
watch(templatDipilih, () => ambilHuruf(false), { immediate: true })
async function buatPdf(isi, tema = isian.tema, tata = isian.tata) {
  const [{ jsPDF }, { invoicePdf, invoicePdfName }] = await Promise.all([import('jspdf'), import('../lib/invoicePdf.js')])
  return { doc: invoicePdf(isi, { isian: { ...isian, tema, tata, benih: benih.value, templat: templatDipilih.value, huruf: hurufTemplat.value } }, jsPDF), nama: invoicePdfName(isi) }
}
watch([daftar, () => ({ ...isian }), lihat, benih, hurufTemplat], () => {
  clearTimeout(jeda)
  jeda = setTimeout(async () => {
    const inv = daftar.value[Math.min(lihat.value, daftar.value.length - 1)]
    if (pratinjau.value) URL.revokeObjectURL(pratinjau.value)
    pratinjau.value = ''
    if (!inv) return
    const i = daftar.value.indexOf(inv)
    try { pdfErr.value = ''; pratinjau.value = String((await buatPdf([inv], temaUntuk(isian.tema, i, benih.value), tataUntuk(isian.tata, i, benih.value))).doc.output('bloburl')) + '#toolbar=0&view=FitH' } catch (e) { pdfErr.value = 'Pratinjau gagal: ' + (e.message || e) }
  }, 400)
}, { deep: true, immediate: true })
// Untuk tab "Unduh semua dokumen": PDF invoice (null bila belum ada invoice bertotal) dan Excel hasil Pendapatan yang
// diunggah di sini (dipakai bila tab Pendapatan belum menghitung).
defineExpose({
  async dokumen() {
    const isi = daftar.value.filter(x => x.total > 0)
    const pdf = isi.length ? (await buatPdf(isi)).doc.output('arraybuffer') : null
    if (pdf) catatTemplat()
    return { pdf, unggahan: sumber.value === 'gabung' ? berkasUnggah : null }
  },
})
async function unduh() {
  // Tema berhuruf contoh (PT Adam: Bahnschrift): izin membaca huruf komputer diminta saat Unduh diklik (butuh klik
  // pengguna), supaya PDF tidak jatuh ke Helvetica karena tombol huruf terlewat. Ditolak/tidak ada: tetap Helvetica.
  if (perluHuruf.value) await ambilHuruf(true)
  sibuk.value = true
  pdfErr.value = ''
  // Sama dengan isi ZIP: invoice tanpa total (isian manual kosong) tidak ikut, supaya tidak ada halaman kosong.
  try { const { doc, nama } = await buatPdf(daftar.value.filter(x => x.total > 0)); doc.save(props.namaPt ? namaUnduhan(props.namaPt, 'Invoice - ' + labelTemplat(), 'pdf') : nama.replace(/\.pdf$/, ` - ${labelTemplat()}.pdf`)); catatTemplat() } catch (e) { pdfErr.value = 'PDF gagal dibuat: ' + (e.message || e) } finally { sibuk.value = false }
}
onBeforeUnmount(() => { clearTimeout(jeda); if (pratinjau.value) URL.revokeObjectURL(pratinjau.value) })
</script>

<template>
  <section class="si">
      <div class="kartu">
        <div class="baris">
          <div class="sumber" role="tablist" aria-label="Sumber invoice">
            <button type="button" role="tab" :aria-selected="String(sumber === 'manual')" :class="{ on: sumber === 'manual' }" @click="sumber = 'manual'">Isi manual</button>
            <button type="button" role="tab" :aria-selected="String(sumber === 'gabung')" :class="{ on: sumber === 'gabung' }" :disabled="!dariGabung.length && !gabung.length" @click="pilihGabung">Dari Pendapatan &amp; HPP</button>
            <label class="unggah-excel">Unggah Excel Pendapatan &amp; HPP<input type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" @change="unggahExcelPendapatan"></label>
          </div>
          <span v-if="!dariGabung.length && !gabung.length" class="small muted">Dari Pendapatan &amp; HPP bisa dipakai setelah ada keberangkatan yang cocok di tab Pendapatan &amp; HPP, atau unggah Excel hasil unduhan tab itu.</span>
          <span v-if="excelInfo" class="small muted">{{ excelInfo }}</span>
          <span v-if="excelErr" class="small err">{{ excelErr }}</span>
          <span v-if="sumber === 'gabung'" class="small muted">{{ gabung.length }} invoice dari keberangkatan yang cocok.
            <button type="button" class="link" :disabled="!dariGabung.length" @click="muatGabung()">Muat ulang dari Pendapatan &amp; HPP</button></span>
          <span v-if="cekRk && cekRk.total" :class="['small', 'cek', cekRk.beda.length ? 'err' : 'ok']">{{ cekRk.beda.length ? `${cekRk.beda.length} dari ${cekRk.total} pembayaran tidak ditemukan di rekening koran` : `Semua ${cekRk.total} pembayaran cocok dengan rekening koran` }}</span>
        </div>
        <div class="grid">
          <label>Judul <input v-model="isian.judul"></label>
          <label>Pola nomor <input v-model="isian.pola"></label>
          <div class="duaKecil">
            <label>Mulai nomor <input v-model.number="isian.mulai" type="number" min="1"></label>
            <label>Ruang atas (mm) <input v-model.number="isian.ruangAtas" type="number" min="10" max="150" title="Ruang kosong atas untuk kertas berkop"></label>
          </div>
          <label>Hormat kami (nama) <input v-model="isian.hormat" placeholder="nama perusahaan" @input="hormatManual = true"></label>
          <label>Detail nomor rekening <textarea v-model="isian.rekening" rows="2" placeholder="mis. BCA 1234567890 a.n. PT Contoh"></textarea></label>
          <label>Kop surat (gambar atau PDF, opsional)
            <input type="file" accept="image/png,image/jpeg,image/webp,application/pdf,.pdf" @change="unggahKop">
            <span v-if="kopProses" class="small muted">membaca kop…</span>
            <span v-else-if="isian.kop" class="kop"><img :src="isian.kop.data" alt="Kop surat"> <span class="small muted">{{ isian.kop.mode === 'halaman' ? 'satu halaman' : 'kop atas' }}</span> <button type="button" class="link" @click="hapusKop">hapus kop</button></span>
          </label>
          <label>Tema
            <select v-model="isian.tema">
              <optgroup label="Tema rekomendasi">
                <option v-for="t in TEMA" :key="t.k" :value="t.k">{{ t.nama }}</option>
                <option value="acak">berbeda tiap invoice</option>
              </optgroup>
              <optgroup v-if="semuaTemplat.length" label="Tema contoh invoice">
                <option v-for="t in semuaTemplat" :key="t.id" :value="'u:' + t.id">{{ t.nama }}</option>
              </optgroup>
            </select>
            <button v-if="templatDipilih" type="button" class="link" @click="hapusTemplat()">Hapus tema ini</button>
          </label>
          <label>Unggah tema (contoh invoice PDF)
            <input type="file" accept="application/pdf,.pdf" @change="unggahTemplat">
            <span v-if="templatProses" class="small muted">membaca contoh…</span>
            <span v-else-if="templatDipilih" class="kop"><img :src="templatDipilih.data" alt="Tema unggahan"> <span class="small muted">{{ templatDipilih.bidang.length }} isian</span> <button type="button" class="link" @click="hapusTemplat()">hapus tema</button></span>
          </label>
          <label>Template
            <span v-if="templatDipilih" class="small muted">Mengikuti tema {{ templatDipilih.nama }}</span>
            <span v-if="perluHuruf" class="small"><button type="button" @click="ambilHuruf(true)">Pakai huruf {{ templatDipilih.huruf }} dari komputer ini</button> supaya teks sama dengan contoh</span>
            <span v-if="hurufErr" class="small err">{{ hurufErr }}</span>
            <select v-if="!templatDipilih" v-model="isian.tata">
              <option v-for="t in TATA" :key="t.k" :value="t.k">{{ t.nama }}{{ ptLain(t.k).length ? ' · dipakai ' + ptLain(t.k).join(', ') : '' }}</option>
              <option value="acak">berbeda tiap invoice</option>
            </select>
            <span v-if="peringatanTemplat" class="err small">{{ peringatanTemplat }}</span>
            <button v-if="!templatDipilih && (isian.tata === 'acak' || isian.tema === 'acak')" type="button" class="link" @click="benih = Math.floor(Math.random() * 1e9)">Acak ulang</button>
          </label>
        </div>
        <div v-if="semuaTemplat.length || templatDibuang.length" class="tema-daftar small">
          <b>Tema contoh invoice:</b>
          <span v-for="t in semuaTemplat" :key="t.id" class="tema-chip" :class="{ on: isian.tema === 'u:' + t.id }">
            {{ t.nama }}
            <button v-if="isian.tema !== 'u:' + t.id" type="button" class="link" :aria-label="`Pakai tema ${t.nama}`" @click="isian.tema = 'u:' + t.id">Pakai</button>
            <button type="button" class="link" :aria-label="`Hapus tema ${t.nama}`" @click="hapusTemplat(t)">Hapus</button>
          </span>
          <button v-if="semuaTemplat.length > 1" type="button" class="link" @click="hapusSemuaTemplat">Hapus semua</button>
          <button v-if="templatDibuang.length" type="button" class="link" @click="pulihkanTemaBawaan">Pulihkan bawaan</button>
        </div>
        <div v-if="isianTambahanTampil.length" class="tambahan">
          <span class="small muted">Isian tambahan {{ templatDipilih ? templatDipilih.nama : isian.tata === 'acak' ? 'template' : namaTemplat(isian.tata) }} (kosong = tidak ditulis di PDF)</span>
          <div class="grid">
            <label v-for="f in isianTambahanTampil" :key="f.k">{{ f.label }}
              <textarea v-if="f.baris" v-model="isian.tambahan[f.k]" rows="3" :placeholder="f.contoh"></textarea>
              <input v-else v-model="isian.tambahan[f.k]" :type="f.angka ? 'number' : 'text'" :min="f.angka ? 0 : null" :placeholder="f.contoh">
            </label>
          </div>
          <div v-if="adaBarisBayar" class="small">Baris pembayaran:
            <label><input v-model="isian.bayarRinci" type="radio" :value="true"> {{ templatDipilih?.rekap ? 'per mutasi rekening (rekap pembayaran di tabel)' : 'per mutasi rekening (DP-1, DP-2, ...)' }}</label>
            <label><input v-model="isian.bayarRinci" type="radio" :value="false"> totalnya saja</label>
          </div>
        </div>
        <details class="pemakaian">
          <summary class="small">Daftar pemakaian template ({{ pemakaian.length }} PT)</summary>
          <p v-if="!pemakaian.length" class="small muted">Belum ada. Template tercatat untuk Nama PT saat PDF invoice diunduh.</p>
          <table v-else class="small">
            <thead><tr><th>Template</th><th>PT</th><th>Diunduh</th><th></th></tr></thead>
            <tbody>
              <tr v-for="d in urutPemakaian" :key="d.t + d.pt"><td>{{ namaTemplat(d.t) }}</td><td>{{ d.pt }}</td><td>{{ d.tgl }}</td><td><button type="button" class="link" @click="hapusPemakaian(d)">hapus</button></td></tr>
            </tbody>
          </table>
          <p class="small muted">Template 1–58 meniru 58 contoh invoice tim dan memakai warnanya sendiri; Tema hanya berlaku untuk Template 59–66. PT baru otomatis dipilihkan template pertama yang belum dipakai PT lain. Daftar tersimpan di browser ini.</p>
        </details>
        <p v-if="kopErr" class="err small">{{ kopErr }}</p>
        <p v-if="templatErr" class="err small">{{ templatErr }}</p>
        <p class="small muted">Tema unggahan: unggah contoh invoice PDF yang sudah jadi. Tampilan, kop, dan tata letaknya dipakai apa adanya; yang diganti per invoice hanya isian Kepada, nomor dan tanggal invoice, rencana keberangkatan, rincian (keterangan, pax, harga, total), diskon, dan total. Note pembayaran ditulis sebagai Rekap Pembayaran di ruang kosong kiri bawah tabel, dan footer contoh diturunkan ke dekat tepi bawah halaman. Kop surat dan tata letak di atas tidak dipakai untuk tema unggahan. Tema tersimpan di browser ini.</p>
        <p class="small muted">Setiap invoice tepat satu halaman A4; note pembayaran yang banyak dibagi beberapa kolom dan dirapatkan supaya muat. Kop surat dibaca otomatis: kertas berkop satu halaman (walau bukan persis A4) direntangkan penuh A4 dan isi invoice diletakkan di antara kop dan footer; kop berbentuk pita dipotong tepi kosongnya lalu dipasang selebar halaman, dan "Ruang kosong atas" diisi sesuai tingginya. Tanpa kop, bagian atas tetap kosong untuk kertas berkop.</p>
        <p class="small muted">Pola nomor: {n} nomor urut, {bln} bulan Romawi, {bulan} bulan 2 digit, {thn} tahun tanggal invoice. Invoice terbit saat pembayaran: tanggal invoice mengikuti note pembayaran paling awal (tanpa note, tanggal yang diisi). Nomor yang diisi sendiri dipakai apa adanya.</p>
      </div>

      <div class="kartu">
        <div class="baris">
          <b>{{ daftar.length }} invoice, total {{ rupiah(total) }}</b>
          <span class="aksi">
            <button type="button" class="utama" :disabled="!total || sibuk" @click="unduh">{{ sibuk ? 'Membuat PDF…' : templatDipilih?.halaman === 'contoh' ? 'Unduh PDF (ukuran contoh)' : 'Unduh PDF (A4)' }}</button>
            <button type="button" class="kedua" :disabled="!daftar.length || sibuk" @click="emit('lanjut')">Unduh semua dokumen →</button>
          </span>
        </div>
        <p v-if="pdfErr" class="err small">{{ pdfErr }}</p>
        <p v-if="daftar.some(x => x.diskonBerlebih)" class="err small">Ada {{ daftar.filter(x => x.diskonBerlebih).length }} invoice dengan diskon melebihi subtotal — periksa isian diskon atau harga satuan.</p>
        <p v-if="daftar.some(x => x.nominalPeringatan?.length)" class="err small">Isian nominal tidak boleh memakai kata satuan seperti "juta" atau "ribu" — tulis angka penuh (mis. 10.000.000).</p>
        <div v-if="kosongRekening || rekeningInfo" class="baris">
          <span class="small"><b>{{ kosongRekening }}</b> note pembayaran belum berisi rekening.</span>
          <input v-model="rekeningIsi" placeholder="mis. BCA 7757" aria-label="Rekening untuk note yang kosong" @keydown.enter="isiRekening">
          <button type="button" class="kedua" :disabled="!rekeningIsi.trim() || !kosongRekening" @click="isiRekening">Isi semua yang kosong</button>
          <span v-if="rekeningInfo" class="small muted">{{ rekeningInfo }}</span>
        </div>
        <div class="manual">
          <div v-for="(m, i) in aktif" :key="m.id" class="inv" :class="{ pilih: i === lihat }">
            <div class="baris">
              <b>Invoice {{ i + 1 }}<span class="muted small"> · {{ daftar[i]?.nomor }}</span></b>
              <span class="aksi"><button type="button" class="link" @click="lihat = i">lihat</button>
                <button type="button" class="link" @click="hapusInvoice(i)">hapus</button></span>
            </div>
            <div class="grid">
              <label>Tagihan ke <input v-model="m.kepada" placeholder="nama pelanggan / grup"></label>
              <label>Tanggal <input v-model="m.tanggal" type="date"></label>
              <label>Nomor <input v-model="m.nomor" :placeholder="daftar[i]?.nomor"></label>
              <label class="lebar2">Keterangan <input v-model="m.uraian" placeholder="mis. Paket Umrah Reguler 02 Agu 2025"></label>
              <label>Pax <input v-model.number="m.pax" type="number" min="1"></label>
              <label>Harga satuan <input v-model="m.harga" inputmode="numeric" placeholder="33.250.000"></label>
              <label>Diskon <input v-model="m.diskon" inputmode="numeric" placeholder="0"></label>
            </div>
            <p class="small">Sub total {{ rupiah(daftar[i]?.subtotal) }} · Total pembayaran <b>{{ rupiah(daftar[i]?.total) }}</b>
              <span v-if="daftar[i]?.diskonBerlebih" class="err"> · Diskon melebihi subtotal (periksa isian diskon/harga)</span></p>
            <p v-if="daftar[i]?.nominalPeringatan?.length" class="small err">Nominal berisi kata satuan ({{ daftar[i].nominalPeringatan.join(', ') }}): tulis angka penuh tanpa kata "juta"/"ribu".</p>
            <div class="note">
              <span class="small muted">Note pembayaran (boleh kosong)</span>
              <div v-for="(b, j) in m.bayar" :key="j" class="nbaris">
                <input v-model="b.tanggal" type="date" aria-label="Tanggal pembayaran">
                <input v-model="b.ket" placeholder="keterangan, mis. BCA" aria-label="Keterangan pembayaran">
                <input v-model="b.nominal" inputmode="numeric" placeholder="nominal" aria-label="Nominal pembayaran">
                <button type="button" class="link" aria-label="Hapus baris pembayaran" @click="m.bayar.splice(j, 1)">hapus</button>
              </div>
              <button type="button" class="link" @click="m.bayar.push(bayarKosong())">+ baris pembayaran</button>
            </div>
          </div>
          <button type="button" class="tambah" @click="tambahInvoice">+ Tambah invoice</button>
        </div>
      </div>

      <div v-if="pratinjau" class="kartu">
        <span class="small muted">Pratinjau: {{ daftar[Math.min(lihat, daftar.length - 1)]?.kepada }} <template v-if="templatDipilih"> · tema {{ templatDipilih.nama }}</template><template v-else> · {{ tataUntuk(isian.tata, Math.min(lihat, daftar.length - 1), benih).nama }}<template v-if="!tataUntuk(isian.tata, Math.min(lihat, daftar.length - 1), benih).warna"> · tema {{ namaTema(Math.min(lihat, daftar.length - 1)) }}</template></template></span>
        <iframe :src="pratinjau" title="Pratinjau invoice" class="pdf"></iframe>
      </div>
  </section>
</template>

<style scoped>
.si{display:grid;gap:14px}
.kartu{background:var(--sheet);border:1px solid var(--rule);border-radius:10px;padding:14px 16px;display:grid;gap:10px;margin:0}
summary{cursor:pointer;font:600 13px var(--f-body)}
.sumber{display:flex;gap:4px}
.sumber button{border:1px solid var(--rule);background:var(--sheet);color:var(--ink-2);border-radius:16px;padding:5px 14px;cursor:pointer;font:600 13px var(--f-body)}
.sumber button.on{background:var(--accent);color:var(--accent-ink);border-color:var(--accent)}
.sumber button:disabled{opacity:.5;cursor:default}
.sumber .unggah-excel{border:1px dashed var(--accent);background:var(--sheet);color:var(--accent);border-radius:16px;padding:5px 14px;cursor:pointer;font:600 13px var(--f-body);margin-left:6px}
.sumber .unggah-excel input{display:none}
.manual{display:grid;gap:12px}
.kop{display:flex;gap:8px;align-items:center}
.tema-daftar{display:flex;flex-wrap:wrap;gap:6px 10px;align-items:center}
.tema-chip{display:inline-flex;gap:6px;align-items:center;padding:3px 8px;border:1px solid var(--rule);border-radius:6px;background:var(--sheet-2)}
.tema-chip.on{border-color:var(--accent)}
.pemakaian{margin:8px 0}
.tambahan{display:grid;gap:6px}
.tambahan textarea{font:14px var(--f-body);color:var(--ink);background:var(--sheet-2);border:1px solid var(--rule);border-radius:6px;padding:5px 8px;resize:vertical}
.pemakaian table{margin:6px 0}
.kop img{max-height:36px;max-width:220px;border:1px solid var(--rule);border-radius:4px;background:var(--sheet)}
.inv{border:1px solid var(--rule);border-radius:8px;padding:10px 12px;display:grid;gap:8px}
.inv.pilih{border-color:var(--accent);box-shadow:0 0 0 1px var(--accent)}
.inv p{margin:0}
.aksi{margin-left:auto;display:flex;gap:12px}
.lebar2{grid-column:span 2}
.note{display:grid;gap:6px;justify-items:start}
.nbaris{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.tambah{justify-self:start;border:1px dashed var(--accent);background:none;color:var(--accent);border-radius:6px;padding:6px 12px;cursor:pointer;font:600 13px var(--f-body)}
.baris{display:flex;flex-wrap:wrap;gap:12px 20px;align-items:flex-end}
.baris .utama{margin-left:auto}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:10px}
.duaKecil{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.duaKecil input{min-width:0;width:100%}
label{display:grid;gap:3px;font:600 12px var(--f-body);color:var(--ink-2)}
input,select{font:14px var(--f-body);color:var(--ink);background:var(--sheet-2);border:1px solid var(--rule);border-radius:6px;padding:5px 8px}
input[type=checkbox]{padding:0}
.link{border:0;background:none;color:var(--accent);cursor:pointer;padding:0;font:inherit;text-decoration:underline}
.utama,.kedua{border:1px solid var(--accent);border-radius:6px;padding:7px 14px;cursor:pointer;font:600 13px var(--f-body)}
.utama{background:var(--accent);color:var(--accent-ink)}
.kedua{background:var(--sheet);color:var(--accent)}
.utama:disabled,.kedua:disabled{opacity:.5;cursor:default}
.tbl{overflow:auto;max-height:420px}
table{width:100%;border-collapse:collapse;font-size:13px}
th,td{border-bottom:1px solid var(--rule-2);padding:4px 6px;text-align:left}
th{position:sticky;top:0;background:var(--sheet);color:var(--ink-2);font-weight:700}
td input{box-sizing:border-box;width:100%;min-width:150px}
td input.pendek,input.pendek{min-width:0;width:70px}
td input.sedang{min-width:0;width:130px}
td input.lebar{min-width:220px}
td input[type=checkbox],td input[type=date]{width:auto;min-width:0}
.rp{text-align:right;font-family:var(--f-data);white-space:nowrap}
.nw{white-space:nowrap}
tr.mati{opacity:.45}
tr.pilih td{background:var(--accent-soft)}
.pdf{width:100%;max-width:820px;height:1080px;border:1px solid var(--rule);border-radius:6px;background:var(--sheet-2)}
.small{font-size:12px}
.muted{color:var(--ink-2)}
.err{color:var(--strong)}
.cek.ok{color:var(--good);font-weight:600}
.cek.err{font-weight:600}
</style>
