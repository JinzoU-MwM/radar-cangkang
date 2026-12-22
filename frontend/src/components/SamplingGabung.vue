<script setup>
// Tab Penggabungan halaman Sampling: rekap keberangkatan umroh (tanggal dan jamaah) dicocokkan dengan mutasi
// pendapatan per bank dari Excel hasil sampling (unduhan tab Rekening Koran) atau langsung dari hasil tab itu.
// Logika di lib/penggabungan.js. Hasil: tabel per keberangkatan, Excel "Hasil penggabungan" (sel Credit diwarnai per
// keberangkatan, kotak ringkasan di kanan), dan kiriman ke tab Invoice. Data tetap di browser.
import { computed, nextTick, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { namaUnduhan } from '../lib/daftarBerkas.js'
import { AKSEN_TERIMA, bacaSheetExcel } from '../lib/bacaBerkas.js'
import { alasanHaji, cocokNamaPt, rupiah, xlsxDariLembar, WARNA_XL, bacaCsv, parseAngka, SAMPLING, POLA_BULAT } from '../lib/rekeningKoran.js'
import { ringkasKeberangkatan, saranPaxSusun, namaBulan, saranJamaah, paxCocok, teksRentang, GABUNG, invoiceGabung, namaGrup, saringTrx, satukanBacaan, cekPendapatan, pesanPendapatan, bacaRekap, totalRekap, teksDariTabel, teksDariPdf, trxDariExcel, trxDariHasil, JENIS, PAX, PAX_JENIS, JENIS_PAX, namaHpp, susunPax, lembarPax, invoicePax, idPecah, lapkeuDariExcel, daftarBank, gabungKeberangkatan, cocokkanHpp, keteranganHpp, lembarGabung, warnaKeberangkatan, keteranganStatus, tanggalNama, STATUS, kelompokKurang, cobaPilih, cekTransferSendiri } from '../lib/penggabungan.js'

// nama: nama sub-tab (Pendapatan, HPP, atau Pendapatan & HPP), dipakai untuk mode dan nama berkas unduhan.
const props = defineProps({ hasil: { type: Object, default: null }, nama: { type: String, default: 'Pendapatan' }, namaPt: { type: String, default: '' }, rekapSumber: { type: Array, default: () => [] } })
// Tab HPP membaca sisi debit (sheet HPP, kolom Debit); tab Pendapatan / Pendapatan & HPP sisi kredit.
const jenis = computed(() => props.nama === 'HPP' ? 'hpp' : 'pendapatan')
const gabungHpp = computed(() => props.nama === 'Pendapatan & HPP')
const J = computed(() => JENIS[jenis.value])
const labelMode = computed(() => gabungHpp.value ? 'Pendapatan & HPP' : J.value.nama)
const emit = defineEmits(['ke-invoice', 'invoice', 'mutasi', 'rekening-asli', 'rekap', 'cocok'])

// Mutasi: Excel hasil sampling yang diunggah, atau hasil tab Rekening Koran.
const sumber = ref(''), namaBerkas = ref(''), err = ref(''), trxExcel = ref([]), trxExcelHpp = ref([]), lapkeuExcel = ref(null), memuat = ref('')
let berkasUnggah = null
// Transfer dari rekening PT sendiri (nama pihak mirip Nama PT) ditandai sendiri: hanya cadangan keberangkatan, dengan
// catatan. Transfer ke rekening PT sendiri bukan HPP: dibuang (juga untuk Excel unggahan).
// Transfer dari/ke rekening PT sendiri (nama sama dengan PT) seperti pindah buku: tidak dipakai di pendapatan maupun HPP.
const bukanSendiri = rows => { const sendiri = cocokNamaPt(props.namaPt); return rows.filter(r => !sendiri(r.nama || '')) }
const trx = computed(() => bukanSendiri(sumber.value === 'tab' ? trxDariHasil(props.hasil, jenis.value) : sumber.value === 'excel' ? trxExcel.value : []))
// Tersambung ke langkah 1: begitu tab Rekening Koran punya hasil, dipakai otomatis (kecuali Excel sudah diunggah).
watch(() => !!props.hasil, ada => { if (ada && sumber.value !== 'excel') sumber.value = 'tab'; else if (!ada && sumber.value === 'tab') sumber.value = '' }, { immediate: true })
const banks = computed(() => daftarBank(trx.value))
const ringkasBank = computed(() => banks.value.map(b => { const r = trx.value.filter(x => x.bank === b); return { bank: b, n: r.length, total: r.reduce((s, x) => s + x.nominal, 0) } }))
// Rekening koran asli (PDF, scan, foto, CSV, atau Excel bank) diteruskan ke tab Rekening Koran untuk dibaca dan
// disaring dulu; Excel unduhan tab Rekening Koran langsung dipakai di sini.
async function unggahExcel(e) {
  const file = e.target.files?.[0]
  e.target.value = ''
  if (!file) return
  err.value = ''; memuat.value = `Membaca ${file.name}…`
  try {
    let rows = []
    if (/\.xlsx$/i.test(file.name)) {
      const sheets = await bacaSheetExcel(file)
      rows = trxDariExcel(sheets, jenis.value)
      trxExcelHpp.value = trxDariExcel(sheets, 'hpp')
      lapkeuExcel.value = lapkeuDariExcel(sheets)
    }
    if (!rows.length) { emit('rekening-asli', file); return }
    trxExcel.value = rows
    namaBerkas.value = file.name
    berkasUnggah = file
    sumber.value = 'excel'
    resetPax()
  } catch (x) { err.value = x.message || String(x) } finally { memuat.value = '' }
}

// Rekap keberangkatan: tempel tabel, lalu bisa diubah (pakai, tanggal, jamaah, nominal/pax) atau ditambah baris.
const teksRekap = ref(''), rekap = ref([])
function bacaTeks() {
  const lama = Object.fromEntries(rekap.value.map(k => [k.tgl, k]))
  rekap.value = bacaRekap(teksRekap.value).map(k => ({ ...k, harga: lama[k.tgl]?.harga ?? '', pakai: lama[k.tgl]?.pakai ?? true }))
}
const tambahBaris = () => rekap.value.push({ tgl: '', pax: '', harga: '', pakai: true })
function rapikanHarga(k) { const n = parseAngka(k.harga); k.harga = n > 0 ? n.toLocaleString('id-ID') : '' }
function salinRekap() {
  if (!props.rekapSumber?.length) return
  errRekap.value = ''
  rekap.value = props.rekapSumber.map(k => ({ tgl: k.tgl, pax: k.pax, harga: '', pakai: k.pakai !== false }))
  teksRekap.value = rekap.value.map((k, i) => `${i + 1}  ${k.tgl}  ${k.pax}`).join('\n')
  namaRekap.value = 'Disalin dari Pendapatan'
}
watch(rekap, v => emit('rekap', v.map(k => ({ tgl: k.tgl, pax: k.pax, pakai: k.pakai }))), { deep: true })
// Tanpa dokumen rekap: keberangkatan disusun dari mutasi (cara versi 2), lalu tanggal dan jamaahnya mengisi tabel rekap
// supaya bisa dicek dan diubah sebelum dihitung.
function rekapDariMutasi() {
  proses(h => {
    const inv = invoicePax(h)
    if (!inv.length) { errRekap.value = 'Belum ada keberangkatan yang bisa disusun dari mutasi ini.'; return }
    errRekap.value = ''
    rekap.value = inv.map(v => ({ tgl: v.tanggal.split('-').reverse().join('/'), pax: v.pax, harga: '', pakai: true }))
    teksRekap.value = rekap.value.map((k, i) => `${i + 1}  ${k.tgl}  ${k.pax}`).join('\n')
    namaRekap.value = 'Disusun dari mutasi'
  })
}
// Susun otomatis 2 keberangkatan per bulan (lib/penggabungan.js rekapBulanan), di Web Worker karena tiap tanggal
// dicoba banyak jumlah jamaah. Hasilnya mengisi tabel rekap supaya bisa dicek dan diubah.
const prosesBulanan = ref('')
let pekerjaBulanan = null
onBeforeUnmount(() => pekerjaBulanan?.terminate())
function rekapDuaSebulan() {
  pekerjaBulanan?.terminate()
  const w = new Worker(new URL('../lib/paxCocok.worker.js', import.meta.url), { type: 'module' })
  pekerjaBulanan = w
  prosesBulanan.value = 'Menyusun…'
  w.onmessage = e => {
    if (!e.data.selesai) { prosesBulanan.value = `Menyusun bulan ${e.data.n} dari ${e.data.total}…`; return }
    w.terminate(); pekerjaBulanan = null; prosesBulanan.value = ''
    if (e.data.pesan) { errRekap.value = e.data.pesan; return }
    if (!e.data.rekap.length) { errRekap.value = 'Tidak ada keberangkatan yang cocok dari mutasi ini.'; return }
    errRekap.value = ''
    rekap.value = e.data.rekap
    teksRekap.value = rekap.value.map((k, i) => `${i + 1}  ${k.tgl}  ${k.pax}`).join('\n')
    namaRekap.value = 'Disusun 2 keberangkatan per bulan'
  }
  w.postMessage(JSON.parse(JSON.stringify({ bulanan: true, trx: trxPakai.value, opsi: aturanPakai.value })))
}
// Unggah rekap (PDF, gambar, Excel, CSV, TXT): isinya diubah jadi teks di kotak tempel, lalu tabel terisi otomatis
// (tanggal keberangkatan dan jumlah jamaah). Gambar dan PDF tanpa teks (hasil scan / tangkapan layar) dibaca dengan
// OCR di browser (lib/ocr.js: tesseract.js, berkasnya dari server sendiri); gambarnya tidak dikirim ke mana pun.
const namaRekap = ref(''), errRekap = ref(''), prosesRekap = ref('')
let ocr = null
// Gambar dibaca tiga kali (asli, abu-abu kontras tinggi, dan abu-abu khusus angka); jamaah per keberangkatan hanya
// dipakai bila minimal dua pembacaan sepakat (lib/penggabungan.js satukanBacaan), selain itu ditandai untuk diisi.
async function ocrKanvas(kanvas) {
  // Pekerja OCR dipakai bersama tab Rekening Koran (lib/ocr.js).
  if (!ocr) ocr = await (await import('../lib/ocr.js')).pekerjaOcr(m => { prosesRekap.value = m })
  const abu = olah(kanvas, 'grayscale(1) contrast(1.6)')
  prosesRekap.value = 'Membaca gambar (1/3)…'
  const biasa = (await ocr.recognize(kanvas)).data.text
  prosesRekap.value = 'Membaca gambar (2/3)…'
  const kontras = (await ocr.recognize(abu)).data.text
  prosesRekap.value = 'Membaca angka jamaah (3/3)…'
  await ocr.setParameters({ tessedit_char_whitelist: '0123456789/ ' })
  let angka
  try { angka = (await ocr.recognize(abu)).data.text } finally { await ocr.setParameters({ tessedit_char_whitelist: '' }) }
  return satukanBacaan([{ teks: biasa }, { teks: kontras }, { teks: angka, angka: true }])
}
function olah(kanvas, filter) {
  const c = document.createElement('canvas')
  c.width = kanvas.width; c.height = kanvas.height
  const g = c.getContext('2d')
  g.filter = filter
  g.drawImage(kanvas, 0, 0)
  return c
}
// Gambar diperbesar sampai sisi panjang ±2500 px: angka kecil di tangkapan layar jauh lebih akurat terbaca.
function kanvasDari(sumber, w, h) {
  const k = Math.max(1, Math.min(3, 2500 / Math.max(w, h)))
  const c = document.createElement('canvas')
  c.width = Math.round(w * k); c.height = Math.round(h * k)
  const g = c.getContext('2d')
  g.imageSmoothingQuality = 'high'
  g.drawImage(sumber, 0, 0, c.width, c.height)
  return c
}
async function teksPdf(file) {
  const pdfjs = await import('pdfjs-dist')
  pdfjs.GlobalWorkerOptions.workerSrc = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise
  const hal = []
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i)
    let teks = teksDariPdf((await page.getTextContent()).items)
    if (!bacaRekap(teks).length) {
      // Halaman tanpa teks (gambar ditempel ke Word, hasil scan): render lalu OCR.
      const v = page.getViewport({ scale: 1 }), k = Math.min(4, 2500 / Math.max(v.width, v.height))
      const c = document.createElement('canvas'), vp = page.getViewport({ scale: k })
      c.width = Math.round(vp.width); c.height = Math.round(vp.height)
      await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise
      teks = await ocrKanvas(c)
    }
    hal.push(teks)
  }
  return hal.join('\n')
}
async function unggahRekap(e) {
  const file = e.target.files?.[0]
  e.target.value = ''
  if (!file) return
  errRekap.value = ''
  try {
    let teks
    if (/\.pdf$/i.test(file.name) || file.type === 'application/pdf') teks = await teksPdf(file)
    else if (file.type.startsWith('image/') || /\.(png|jpe?g|webp|bmp)$/i.test(file.name)) {
      const gb = await createImageBitmap(file)
      teks = await ocrKanvas(kanvasDari(gb, gb.width, gb.height))
    } else if (/\.xlsx$/i.test(file.name)) {
      teks = (await bacaSheetExcel(file)).map(s => teksDariTabel(s.data)).join('\n')
    } else if (/\.(csv|txt)$/i.test(file.name) || file.type.startsWith('text/')) {
      teks = teksDariTabel(bacaCsv(await file.text()))
    } else throw new Error('Format rekap harus PDF, gambar (PNG/JPG), Excel (.xlsx), CSV, atau TXT.')
    if (!bacaRekap(teks).length) throw new Error('Tidak ditemukan baris keberangkatan (tanggal dd/mm/yyyy dan jumlah jamaah) di berkas ini.')
    teksRekap.value = teks
    namaRekap.value = file.name
    bacaTeks()
  } catch (x) { errRekap.value = x.message || String(x) } finally { prosesRekap.value = '' }
}
// Saran jamaah minimal–maksimal per periode dari dana pendapatan di periode itu (harga tertinggi dan terendah per pax).
const saran = computed(() => saranJamaah(trxPakai.value, rekap.value, aturan))
// Jamaah dan nominal/pax yang pasti cocok per baris: dicoba dengan pencocokan yang sama (paxCocok & hargaCocok).
// Dihitung bertahap per baris sesudah isian berhenti diubah, supaya halaman tidak membeku.
const bisaPax = ref([]), bisaHarga = ref([])
const luarSaran = i => { const b = bisaPax.value[i], p = Number(rekap.value[i]?.pax) || 0; return Array.isArray(b) && p > 0 && !b.includes(p) }
const luarHarga = i => { const b = bisaHarga.value[i], h = parseAngka(rekap.value[i]?.harga); return Array.isArray(b) && h > 0 && !b.includes(h) }
const totalPax = computed(() => rekap.value.filter(k => k.pakai).reduce((s, k) => s + (Number(k.pax) || 0), 0))
const totalSemua = computed(() => rekap.value.reduce((s, k) => s + (Number(k.pax) || 0), 0))
const totalTertulis = computed(() => totalRekap(teksRekap.value))
const belumPax = computed(() => rekap.value.filter(k => !(Number(k.pax) > 0)).length)

// Aturan pencocokan (HPP memakai rentang bawaan HPP).
const aturan = reactive({ ...GABUNG, ...(props.nama === 'HPP' ? { hargaAwal: PAX.hppMaks, hargaMin: PAX.hppMin } : {}) })
// Harga per pax acak per keberangkatan (bawaan aktif): berbeda antar keberangkatan dan dalam sebulan. Nomor acak
// tetap selama tidak diacak ulang, jadi hasil tidak berubah saat isian lain diubah.
const pakaiAcak = ref(true), nomorAcak = ref(1)
// Nama yang sama selalu satu keberangkatan, berapa pun totalnya (permintaan tim 14 Des 2026; batas total dihapus).
const aturanPakai = computed(() => ({ ...aturan, acak: pakaiAcak.value ? nomorAcak.value : 0, satuNama: 1, batasNama: 0 }))
const ATURAN = [['hargaAwal', 'Harga tertinggi per pax'], ['langkah', 'Turun harga per langkah'], ['hargaMin', 'Harga terendah per pax'],
  ['hariSebelum', 'Paling lambat (hari sebelum berangkat)'], ['rentangHari', 'Mundur paling jauh (hari)'], ['diskonPax', 'Diskon per pax (Rp)']]

// Target sampel, sama seperti tab Rekening Koran: total laporan keuangan, sampel persen (info: total dibanding target),
// nominal minimal, dan wajib bulat. Minimal dan bulat menyaring transaksi yang boleh dipakai (masing-masing untuk Pendapatan atau HPP).
const totalPendapatan = ref(''), pakaiSampel = ref(true), persenSampel = ref(SAMPLING.persen)
const pakaiMinimal = ref(true), minimalTeks = ref(SAMPLING.besar.toLocaleString('id-ID'))
const pakaiBulat = ref(props.nama !== 'HPP'), kelipatan = ref(SAMPLING.bulatK || 1_000), pendSatuNama = ref(true), hppSatuNama = ref(true)
// Aturan HPP, sama seperti tab Rekening Koran: total laporan keuangan, sampel persen, nominal minimal, dan bulat.
// Minimal dan bulat menyaring transaksi HPP yang dipakai (versi 2 dan Buat dari mutasi); total mengisi target versi 2.
const totalHppTeks = ref(''), pakaiSampelH = ref(true), persenSampelH = ref(SAMPLING.persen)
const pakaiMinimalH = ref(true), minimalHTeks = ref(SAMPLING.besar.toLocaleString('id-ID'))
const pakaiBulatH = ref(false), kelipatanH = ref(1_000)
const POLA_WAJIB = POLA_BULAT.filter(([v]) => v > 0)
const trxPakai = computed(() => saringTrx(trx.value, { minimal: pakaiMinimal.value ? parseAngka(minimalTeks.value) || 0 : 0, kelipatan: pakaiBulat.value ? kelipatan.value : 0, satuNama: pendSatuNama.value }))
// HPP versi 1: tiap keberangkatan yang pendapatannya cocok dicarikan HPP dengan aturan per pax versi 2 (cocokkanHpp).
// Dihitung di Web Worker (paxCocok.worker.js); isian berubah = pekerja lama dihentikan dan dimulai ulang. Dipakai
// tabel rekap (versi 1) dan tabel susun per pax (versi 2): daftar() = [{ tgl, pax, pakai }], hasil ke tujuan (ref).
function pantauSaran(daftar, saranDaftar, tujuan, tujuanHarga = null) {
  let pekerja = null, urutan = 0
  const hentikan = () => { pekerja?.terminate(); pekerja = null }
  onBeforeUnmount(hentikan)
  watch(() => [trxPakai.value, JSON.stringify(daftar()), JSON.stringify(aturanPakai.value)], () => {
    const nomor = ++urutan
    hentikan()
    tujuan.value = daftar().map(() => undefined)
    if (tujuanHarga) tujuanHarga.value = daftar().map(() => undefined)
    setTimeout(() => {
      if (nomor !== urutan || !daftar().length || !trxPakai.value.length) return
      const w = new Worker(new URL('../lib/paxCocok.worker.js', import.meta.url), { type: 'module' })
      pekerja = w
      w.onmessage = e => {
        if (w !== pekerja) return
        if (e.data.selesai) { hentikan(); return }
        tujuan.value[e.data.i] = e.data.hasil
        if (tujuanHarga) tujuanHarga.value[e.data.i] = e.data.harga
      }
      w.postMessage(JSON.parse(JSON.stringify({ trx: trxPakai.value, rekap: daftar(), opsi: aturanPakai.value, saran: saranDaftar() })))
    }, 400)
  }, { immediate: true })
}
pantauSaran(() => rekap.value, () => saran.value, bisaPax, bisaHarga)
const hasilGabung = computed(() => {
  if (!trxPakai.value.length || !rekap.value.length) return []
  const dasar = gabungKeberangkatan(trxPakai.value, rekap.value.filter(k => k.tgl && Number(k.pax) > 0), aturanPakai.value)
  return gabungHpp.value ? cocokkanHpp(dasar, trxHpp.value, { ...PAX, rentangHari: aturanPakai.value.rentangHari, hariSebelum: aturanPakai.value.hariSebelum }) : dasar
})
const adaHppGabung = computed(() => gabungHpp.value && hasilGabung.value.some(h => h.hpp))
const hargaHasil = computed(() => new Map(hasilGabung.value.filter(h => h.harga > 0).map(h => [h.tgl, h.harga])))
const contohHarga = k => {
  const t = String(k.tgl || '').trim().replace(/^(\d)\//, '0$1/').replace(/\/(\d)\//, '/0$1/')
  const h = hargaHasil.value.get(t) || hargaHasil.value.get(String(k.tgl || '').trim())
  return h ? h.toLocaleString('id-ID') : 'otomatis'
}
const warna = computed(() => warnaKeberangkatan(hasilGabung.value))
const warnaCss = h => { const i = warna.value.get(h.tgl); return i == null ? null : { background: '#' + WARNA_XL[i % WARNA_XL.length].slice(2) } }
const cocok = computed(() => hasilGabung.value.filter(h => h.status === 'cocok'))
watch(cocok, v => emit('cocok', v.length), { immediate: true })
// Keberangkatan berurutan yang semuanya TIDAK CUKUP: tawarkan pilih satu (yang lain dilewati) supaya bulan itu tetap
// punya invoice. Tiap pilihan disimulasikan dulu (cocok atau tetap tidak cukup, harga per pax).
const rekapDipakai = computed(() => rekap.value.filter(k => k.tgl && Number(k.pax) > 0))
const saranPilih = computed(() => kelompokKurang(hasilGabung.value).map(tgls => ({
  tgls, opsi: tgls.map(t => cobaPilih(trxPakai.value, rekapDipakai.value, aturanPakai.value, tgls, t)),
})))
function pilihSatu(tgls, pilih) { for (const k of rekap.value) if (tgls.includes(k.tgl)) k.pakai = k.tgl === pilih }
// Nama grup dari bulan Hijriah keberangkatan (Grup Rajab, Grup Safar 1, ...), dipakai sebagai "Tagihan ke" invoice.
const grup = computed(() => namaGrup(hasilGabung.value))
// Total pendapatan laporan keuangan (opsional): hasil tetap tampil semua, hanya diberi info bila melebihi.
const cekTotal = computed(() => cekPendapatan(hasilGabung.value, parseAngka(totalPendapatan.value), pakaiSampel.value ? persenSampel.value : 0))
const buka = ref(null)

// Dua versi: 'rekap' (rekap keberangkatan dicocokkan dengan mutasi, cara lama) dan 'pax' (tanpa rekap: unggah,
// isi total laporan keuangan, klik Proses; keberangkatan disusun per pax dari pendapatan dan HPP, lihat susunPax).
const versi = ref('rekap')
const trxHppSemua = computed(() => bukanSendiri(sumber.value === 'tab' ? trxDariHasil(props.hasil, 'hpp') : sumber.value === 'excel' ? trxExcelHpp.value : []))
const trxHpp = computed(() => saringTrx(trxHppSemua.value, { minimal: pakaiMinimalH.value ? parseAngka(minimalHTeks.value) || 0 : 0, kelipatan: pakaiBulatH.value ? kelipatanH.value : 0, satuNama: hppSatuNama.value }))
const aturanPax = reactive({ ...PAX }), paxTetap = reactive({}), hasilPax = ref(null), prosesPax = ref('')
// Keberangkatan yang dipecah 2 (tombol Pecah 2), diingat per tanggal keberangkatan sampai Proses ulang dari awal.
const pecah = ref([]), pecahOtomatis = ref(true)
function ubahPecah(id) { pecah.value = pecah.value.includes(id) ? pecah.value.filter(x => x !== id) : [...pecah.value, id]; proses() }
// Agen: HPP dikelompokkan per nama di transaksi; tiap keberangkatan dari satu nama dengan harga sesuai jenisnya
// (agen umroh, hotel, tiket). Jenis per nama ditebak lalu bisa diganti; aturan hotel/tiket punya isian sendiri.
// Pilihan jenis per nama diingat di browser ini (localStorage) dan jadi bawaan untuk unggahan berikutnya.
const SIMPAN_JENIS = 'radar.sampling.namaJenis'
const perNama = ref(false), hanyaHpp = ref(false)
// Susun dari HPP (alur 14 Des 2026): HPP disusun urut tanggal per keberangkatan, pendapatan mengikuti.
const dariHpp = ref(false), paxMinWajib = ref(false), namaSama = ref(false)
watch(dariHpp, () => { for (const k of Object.keys(paxTetap)) delete paxTetap[k]; pecah.value = [] })
const namaJenis = reactive((() => { try { return JSON.parse(localStorage.getItem(SIMPAN_JENIS) || '{}') } catch { return {} } })())
watch(namaJenis, v => { try { localStorage.setItem(SIMPAN_JENIS, JSON.stringify(v)) } catch { /* penyimpanan penuh: pilihan tetap dipakai sesi ini */ } }, { deep: true })
function lupakanJenis() { for (const k of Object.keys(namaJenis)) delete namaJenis[k] }
const aturanLain = reactive(Object.fromEntries(Object.entries(PAX_JENIS).map(([j, a]) => [j, { ...a }])))
const daftarNama = computed(() => namaHpp(trxHpp.value, namaJenis))
// Nama kecil (total di bawah Rp100 juta) disembunyikan dari daftar kecuali dicentang. Sendirian nama sekecil itu
// tidak cukup untuk satu keberangkatan (minimal pax x HPP per pax), jadi tidak ikut disusun per nama.
const BATAS_NAMA_KECIL = 100_000_000
const tampilKecil = ref(false)
const namaTampil = computed(() => tampilKecil.value ? daftarNama.value : daftarNama.value.filter(x => x.total >= BATAS_NAMA_KECIL))
const jumlahKecil = computed(() => daftarNama.value.filter(x => x.total < BATAS_NAMA_KECIL).length)
// Centang per nama menyala sendiri setiap data HPP berganti bila ada nama berjenis hotel/tiket (mis. PT Delta Cipta),
// dan mati bila semuanya agen umroh (mis. PT Bin Umar Haromain). Sesudahnya tetap bisa diubah manual.
watch(trxHpp, () => { perNama.value = daftarNama.value.some(x => x.jenis !== 'umroh' && x.jenis !== 'abaikan') })
const ATURAN_LAIN = [['hargaMin', 'Pendapatan per pax terendah'], ['hargaMaks', 'Pendapatan per pax tertinggi'], ['kelipatanHarga', 'Kelipatan pendapatan'],
  ['hppMin', 'HPP per pax terendah'], ['hppMaks', 'HPP per pax tertinggi'], ['kelipatanHpp', 'Kelipatan HPP'], ['selisih', 'Selisih minimal']]
// Aturan versi 2 dikelompokkan seperti PENGATURAN lembar kerja tim: Pendapatan, HPP, dan Umroh (keberangkatan).
const ATURAN_PAX = [
  { judul: 'Pendapatan', isi: [['hargaMin', 'Per pax terendah'], ['hargaMaks', 'Per pax tertinggi'], ['kelipatanHarga', 'Kelipatan (bulat)'], ['selisih', 'Selisih minimal dari HPP per pax'], ['diskonMaks', 'Diskon maksimal per keberangkatan (0 = tanpa diskon)'], ['kelipatanTotal', 'Total pendapatan per keberangkatan kelipatan (0 = bebas)']] },
  { judul: 'HPP', isi: [['hppMin', 'Per pax terendah'], ['hppMaks', 'Per pax tertinggi'], ['kelipatanHpp', 'Kelipatan (bulat)']] },
  { judul: 'Umroh', isi: [['paxMin', 'Pax minimal per keberangkatan'], ['paxGabung', 'Di bawah pax ini digabung dengan keberangkatan terdekat (0 = tidak)'], ['perBulan', 'Keberangkatan maksimal per bulan'], ['persen', 'Target sampel (%)']] },
]
// Total laporan keuangan tanpa isian: dari tab Rekening Koran (total yang diisi di sana) atau dari Excel yang diunggah
// (kotak PENGATURAN). Persen target dari Excel bila ada, selain itu bawaan 50%.
const lapkeu = computed(() => {
  const x = sumber.value === 'excel' ? lapkeuExcel.value || {} : { pendapatan: props.hasil?.pendapatan?.total || 0, hpp: props.hasil?.hpp?.total || 0 }
  return { pendapatan: x.pendapatan || 0, hpp: x.hpp || 0, persen: x.persen || 0, asal: sumber.value === 'excel' ? namaBerkas.value : 'tab Rekening Koran' }
})
// Target sampel dari Excel (mis. 0,5 = 50%) mengisi isian sekali saat diunggah; sesudahnya isian yang dipakai.
watch(() => lapkeu.value.persen, p => { if (p > 0) aturanPax.persen = p })
// Total laporan keuangan bisa diisi langsung di sini bila Excel/tab Rekening Koran tidak memuatnya (mis. PT Delta Cipta).
const lkIsi = reactive({ pendapatan: '', hpp: '' })
const angkaRp = v => Number(String(v ?? '').replace(/[^\d]/g, '')) || 0
const lkPakai = computed(() => ({ pendapatan: angkaRp(lkIsi.pendapatan) || angkaRp(totalPendapatan.value) || lapkeu.value.pendapatan, hpp: angkaRp(lkIsi.hpp) || angkaRp(totalHppTeks.value) || lapkeu.value.hpp }))
const opsiPax = () => ({ ...aturanPax, totalPendapatan: lkPakai.value.pendapatan, totalHpp: lkPakai.value.hpp, paxTetap: { ...paxTetap }, pecah: [...pecah.value], pecahOtomatis: pecahOtomatis.value,
  naikOtomatis: !Object.keys(paxTetap).length,
  perNama: perNama.value, hanyaHpp: hanyaHpp.value, dariHpp: dariHpp.value, namaSama: namaSama.value, paxMinWajib: dariHpp.value && paxMinWajib.value, namaJenis: { ...namaJenis }, aturan: JSON.parse(JSON.stringify(aturanLain)) })
// Dihitung di Web Worker (lib/susunPax.worker.js) supaya halaman tetap bisa dipakai; baris hasil dipetakan kembali
// ke transaksi asli lewat id. Tombol Batal menghentikannya.
let pekerja = null
const polos = v => JSON.parse(JSON.stringify(v))
function batalProses() { pekerja?.terminate(); pekerja = null; prosesPax.value = '' }
function resetPax() {
  batalProses()
  hasilPax.value = null
  bukaPax.value = null
  for (const k of Object.keys(paxTetap)) delete paxTetap[k]
  pecah.value = []
}
watch(() => [sumber.value, sumber.value === 'tab' ? props.hasil : null], () => resetPax())
onBeforeUnmount(batalProses)
const ringkas = computed(() => ringkasKeberangkatan(hasilPax.value?.keberangkatan))
const adaDiskonPax = computed(() => !!hasilPax.value?.keberangkatan?.some(k => Number(k.diskon) > 0))
// Saran jamaah versi 2 dengan aturan susun per pax sendiri (saranPaxSusun): jumlah pax isian dibanding pax yang bisa.
const saranV2 = computed(() => hasilPax.value ? saranPaxSusun(trx.value, trxHpp.value, hasilPax.value.keberangkatan, opsiPax()) : [])
const paxIsi = k => Number(paxTetap[k.kunci ?? k.bulan] ?? k.pax) || 0
const luarSaranV2 = (k, i) => { const sr = saranV2.value[i], p = paxIsi(k); return !!sr && p > 0 && !sr.bisa.includes(p) }
const transferSendiriPax = computed(() => cekTransferSendiri((hasilPax.value?.keberangkatan || []).flatMap(k => k.pendapatan || []), props.namaPt))
function proses(lalu) {
  batalProses()
  // Pesan gagal dari proses sebelumnya tidak boleh tertinggal di samping hasil baru.
  err.value = ''
  prosesPax.value = 'Menyusun keberangkatan…'
  const P = trx.value, H = trxHpp.value
  const idP = new Map(P.map(r => [r.id, r])), idH = new Map(H.map(r => [r.id, r]))
  pekerja = new Worker(new URL('../lib/susunPax.worker.js', import.meta.url), { type: 'module' })
  pekerja.onmessage = e => {
    batalProses()
    if (!e.data.ok) { err.value = e.data.pesan; return }
    const h = e.data.hasil
    if (h.perBulanDipakai) aturanPax.perBulan = h.perBulanDipakai
    for (const k of h.keberangkatan) { k.pendapatan = k.pendapatan.map(r => idP.get(r.id) || r); k.hpp = k.hpp.map(r => idH.get(r.id) || r) }
    if (typeof lalu === 'function') lalu(h); else hasilPax.value = h
  }
  pekerja.onerror = e => { batalProses(); err.value = e.message || 'Penyusunan gagal.' }
  pekerja.postMessage({ P: polos(P), H: polos(H), opsi: polos(opsiPax()) })
}
// Pax per bulan bisa dikunci (diisi) lalu Proses ulang; kosong = dipilih otomatis.
function kunciPax(bulan, v) { if (v === '' || v == null) delete paxTetap[bulan]; else paxTetap[bulan] = Math.max(0, Math.round(Number(v) || 0)) }
const bukaPax = ref(null)
// Dari HPP: HPP per pax = total pembayaran / pax, jadi tidak dicek kelipatannya.
const isiExcelPax = () => xlsxDariLembar(lembarPax(hasilPax.value, trx.value, trxHpp.value, { ...opsiPax(), ...(hasilPax.value?.dariHpp ? { kelipatanHpp: 1 } : {}) }))
function unduhPax() {
  const blob = new Blob([isiExcelPax()], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = namaUnduhan(props.namaPt, 'Pendapatan & HPP', 'xlsx')
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
const warnaPax = i => ({ background: '#' + WARNA_XL[i % WARNA_XL.length].slice(2) })

const isiExcel = () => xlsxDariLembar(lembarGabung(hasilGabung.value, trxPakai.value, { ...aturanPakai.value, ...(gabungHpp.value ? { hpp: trxHpp.value } : {}), jenis: jenis.value, totalPendapatan: parseAngka(totalPendapatan.value), persenSampel: pakaiSampel.value ? persenSampel.value : 0 }))
// Untuk tab "Unduh semua dokumen": Excel hasil Pendapatan/HPP (null bila belum dihitung) dan Excel rekening koran yang
// diunggah di sini (dipakai bila tab Rekening Koran tidak punya hasil).
// Tombol "Buat otomatis" di tab Rekening Koran: versi 2, sumber rekening koran, susun dari HPP urut tanggal, lalu
// Excel Pendapatan & HPP per keberangkatan langsung diunduh.
async function otomatis() {
  versi.value = 'pax'; sumber.value = 'tab'; dariHpp.value = true; err.value = ''
  await nextTick()
  if (!trx.value.length || !trxHpp.value.length) { err.value = 'Hasil rekening koran belum berisi pendapatan dan HPP.'; return }
  proses(h => { hasilPax.value = h; if (h.keberangkatan.length) unduhPax(); else err.value = 'Belum ada keberangkatan yang bisa disusun dari HPP dan pendapatan ini.' })
}
defineExpose({ otomatis, dokumen: () => ({ hasil: versi.value === 'pax' ? (hasilPax.value?.keberangkatan.length ? isiExcelPax() : null) : hasilGabung.value.length ? isiExcel() : null, unggahan: sumber.value === 'excel' ? berkasUnggah : null }) })
function unduh() {
  const blob = new Blob([isiExcel()], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = namaUnduhan(props.namaPt, labelMode.value, 'xlsx')
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
// Invoice keberangkatan yang cocok (Tagihan ke = nama grup), selalu dikirim ke tab Invoice untuk sumber "Dari
// penggabungan"; tombol Kirim juga langsung membuka tab Invoice. Hanya untuk sub-tab Pendapatan.
const daftarInvoice = computed(() => jenis.value === 'hpp' ? [] : versi.value === 'pax' ? invoicePax(hasilPax.value) : invoiceGabung(hasilGabung.value))
watch(daftarInvoice, v => { if (jenis.value === 'pendapatan') emit('invoice', v) }, { immediate: true })
// Mutasi yang dipakai (hasil tab Rekening Koran atau Excel unggahan), untuk kroscek pembayaran di tab Invoice.
watch(trx, v => { if (jenis.value === 'pendapatan') emit('mutasi', v) }, { immediate: true })
function keInvoice() { emit('ke-invoice', daftarInvoice.value) }
</script>

<template>
  <section class="sg">
    <div v-if="gabungHpp" class="sumber" role="tablist" aria-label="Versi">
      <button type="button" role="tab" :aria-selected="String(versi === 'rekap')" :class="{ on: versi === 'rekap' }" @click="versi = 'rekap'">Versi 1: rekap keberangkatan</button>
      <button type="button" role="tab" :aria-selected="String(versi === 'pax')" :class="{ on: versi === 'pax' }" @click="versi = 'pax'">Versi 2: susun per pax</button>
    </div>
    <div class="kartu">
      <b>1. Mutasi per bank</b>
      <div class="baris">
        <div class="sumber" role="tablist" aria-label="Sumber mutasi">
          <button type="button" role="tab" :aria-selected="String(sumber === 'tab')" :class="{ on: sumber === 'tab' }" :disabled="!hasil" @click="sumber = 'tab'">Dari rekening koran</button>
          <label :class="['unggah-excel', { on: sumber === 'excel' }]">Unggah rekening koran<input type="file" :accept="AKSEN_TERIMA" @change="unggahExcel"></label>
        </div>
        <span v-if="memuat" class="small muted">{{ memuat }}</span>
      </div>
      <p v-if="err" class="err small">{{ err }}</p>
      <p v-if="!hasil && !sumber" class="small muted">Dari rekening koran bisa dipakai setelah tab Rekening Koran punya hasil (Kirim ke Pendapatan &amp; HPP), atau unggah Excel hasil unduhan tab Rekening Koran (sheet {{ J.nama }} per bank).</p>
      <p v-if="sumber" class="small">Sumber: <b>{{ sumber === 'excel' ? namaBerkas : 'hasil tab Rekening Koran' }}</b> ·
        <span v-for="b in ringkasBank" :key="b.bank" class="bank">{{ b.bank }}: {{ b.n }} transaksi, {{ rupiah(b.total) }}</span></p>
    </div>

    <div v-if="versi === 'pax'" class="kartu">
      <b>2. Susun keberangkatan per pax</b>
      <p class="small muted">Tanpa rekap keberangkatan. Dari {{ trx.length }} transaksi pendapatan dan {{ trxHpp.length }} transaksi HPP, disusun keberangkatan yang jumlahnya pas pax × harga per pax (di mode Susun dari HPP boleh diskon maks. Rp5 juta bila tidak ada kombinasi pas): transaksi dibayar sebelum keberangkatan, pembayaran satu nama tetap diutamakan utuh, dan pax pendapatan dan HPP sama.</p>
      <div class="baris small">
        <span>Laporan keuangan<template v-if="lapkeu.pendapatan || lapkeu.hpp"> (dari {{ lapkeu.asal }})</template>:</span>
        <label>Pendapatan <input v-model="lkIsi.pendapatan" inputmode="numeric" :placeholder="lapkeu.pendapatan ? lapkeu.pendapatan.toLocaleString('id-ID') : 'isi total pendapatan'"></label>
        <label>HPP <input v-model="lkIsi.hpp" inputmode="numeric" :placeholder="lapkeu.hpp ? lapkeu.hpp.toLocaleString('id-ID') : 'isi total HPP'"></label>
        <span v-if="!lkPakai.pendapatan || !lkPakai.hpp" class="err">isi total supaya target {{ aturanPax.persen }}% bisa dicek dan dikejar</span>
      </div>
      <details class="small">
        <summary>Aturan (bawaan, tidak perlu diubah)</summary>
        <div class="kelompok-aturan">
          <fieldset v-for="g in ATURAN_PAX" :key="g.judul" class="isian kolom">
            <legend class="small"><b>{{ g.judul }}</b></legend>
            <label v-for="[k, nama] in g.isi" :key="k">{{ nama }} <input v-model.number="aturanPax[k]" type="number" min="0" :step="1"></label>
          </fieldset>
        </div>
      </details>
      <label class="small"><input v-model="dariHpp" type="checkbox"> Susun dari HPP urut tanggal, pendapatan mengikuti</label>
      <label class="small"><input v-model="pecahOtomatis" type="checkbox"> Keberangkatan di atas 100 pax atau Rp2 M dipecah otomatis (tanggal sama, tiap bagian paling banyak 100 pax dan Rp2 M)</label>
      <label v-if="dariHpp" class="small"><input v-model="paxMinWajib" type="checkbox"> Wajib pax minimal {{ aturanPax.paxMin }} per keberangkatan (keberangkatan kecil digabung ke yang terdekat atau tidak dipakai)</label>
      <label class="small"><input v-model="namaSama" type="checkbox"> Utamakan nama yang sama di pendapatan dan HPP: nama dengan banyak mutasi HPP disusun per periode bulan: pendapatan di periode itu (nama itu dulu, lalu nama lain, diberi catatan), mutasi HPP nama itu dikurangi/ditambah supaya pas, bila tidak bisa periode diperpanjang ke bulan berikutnya; nama lain: satu mutasi HPP = pax x HPP per pax, pendapatan nama itu sesudahnya. Sisanya disusun seperti biasa</label>
      <label v-if="!dariHpp" class="small"><input v-model="hanyaHpp" type="checkbox"> Susun dari HPP saja (pendapatan dicocokkan belakangan)</label>
      <label v-if="!dariHpp" class="small"><input v-model="perNama" type="checkbox"> HPP dikelompokkan per nama di transaksi (agen): tiap keberangkatan dari satu nama, harga per pax sesuai jenisnya</label>
      <template v-if="perNama && !dariHpp && daftarNama.length">
        <div class="tbl">
          <table>
            <thead><tr><th>Nama HPP</th><th class="rp">Transaksi</th><th class="rp">Total</th><th>Jenis</th></tr></thead>
            <tbody>
              <tr v-for="x in namaTampil" :key="x.kunci">
                <td>{{ x.nama }} <span v-if="x.cek" class="tanda-cek small">perlu dicek</span></td>
                <td class="rp">{{ x.n }}</td><td class="rp">{{ rupiah(x.total) }}</td>
                <td><select :value="x.jenis" :aria-label="`Jenis ${x.nama}`" @change="namaJenis[x.kunci] = $event.target.value">
                  <option value="umroh">Agen umroh</option><option value="hotel" title="Hotel dan land arrangement (visa, bus, katering), termasuk pembayaran lewat money changer">Hotel</option><option value="tiket">Tiket</option><option value="abaikan">Tidak dipakai</option>
                </select></td>
              </tr>
            </tbody>
          </table>
        </div>
        <label v-if="jumlahKecil" class="small"><input v-model="tampilKecil" type="checkbox"> Tampilkan {{ jumlahKecil }} nama kecil (total di bawah {{ rupiah(BATAS_NAMA_KECIL) }}); sendirian tidak cukup untuk satu keberangkatan, jadi tidak ikut disusun</label>
        <p class="small muted">Jenis ditebak dari kategori, nama, dan keterangan. Nama bertanda "perlu dicek" belum ada petunjuknya: cek dulu PT/nama itu untuk apa, lalu pilih jenisnya (atau Tidak dipakai). Pilihan jenis disimpan di browser ini dan dipakai lagi untuk unggahan berikutnya<template v-if="Object.keys(namaJenis).length"> ({{ Object.keys(namaJenis).length }} nama tersimpan, <button type="button" class="link" @click="lupakanJenis">hapus pilihan tersimpan</button>)</template>.</p>
        <details class="small">
          <summary>Aturan hotel, tiket, serta tiket &amp; hotel</summary>
          <div class="kelompok-aturan">
            <fieldset v-for="j in Object.keys(PAX_JENIS)" :key="j" class="isian kolom">
              <legend class="small"><b>{{ JENIS_PAX[j] }}</b></legend>
              <label v-for="[k, nama] in ATURAN_LAIN" :key="k">{{ nama }} <input v-model.number="aturanLain[j][k]" type="number" min="0" :step="1"></label>
            </fieldset>
          </div>
        </details>
      </template>
      <div class="baris">
        <button type="button" class="utama" :disabled="(!hanyaHpp && !trx.length) || !trxHpp.length || !!prosesPax" @click="proses">Proses</button>
        <span v-if="prosesPax" class="small muted">{{ prosesPax }} <button type="button" class="link" @click="batalProses">Batal</button></span>
        <span v-else-if="!trxHpp.length && trx.length" class="small err">Belum ada transaksi HPP (sheet HPP di Excel, atau HPP di hasil tab Rekening Koran).</span>
      </div>
      <template v-if="hasilPax">
        <p v-if="!hasilPax.keberangkatan.length" class="err small">Tidak ada keberangkatan yang bisa disusun dengan aturan ini.</p>
        <template v-else>
          <div class="baris">
            <b>{{ hasilPax.keberangkatan.length }} keberangkatan, {{ hasilPax.keberangkatan.reduce((s, k) => s + k.pax, 0) }} pax</b>
            <span class="aksi">
              <button v-if="!hasilPax.hanyaHpp" type="button" class="utama" :disabled="!daftarInvoice.length" @click="keInvoice">Kirim ke Invoice →</button>
              <button type="button" class="kedua" @click="unduhPax">Unduh Excel</button>
            </span>
          </div>
          <p v-if="hasilPax.melanggar?.length" class="small err">Keberangkatan tidak dipakai karena melanggar aturan: {{ hasilPax.melanggar.map(x => `${x.tanggal || '-'} ${x.pax} pax ${rupiah(x.total)} (${x.alasan.join('; ')})`).join(' · ') }}.</p>
          <p v-if="hasilPax.tidakDipakai?.length" class="small muted">HPP tidak dipakai: {{ hasilPax.tidakDipakai.map(x => `${x.nama} ${rupiah(x.total)} (${x.alasan})`).join('; ') }}.</p>
          <p v-if="hasilPax.keberangkatan.some(k => k.tanpaPendapatan)" class="err small">Pendapatan untuk sebagian keberangkatan tidak ketemu (tidak ada pembayaran sebelum tanggalnya yang pas dengan pax x harga umroh).</p>
          <details v-if="transferSendiriPax.length" class="small err">
            <summary>Perhatian audit KAP: {{ transferSendiriPax.length }} transaksi pendapatan di sampel ({{ rupiah(transferSendiriPax.reduce((s, r) => s + r.nominal, 0)) }}) memakai nama pengirim mirip {{ namaPt }} — pastikan bukan pindah buku antar rekening sendiri</summary>
            <ul><li v-for="(t, i) in transferSendiriPax.slice(0, 15)" :key="i">{{ t.tgl }} · {{ rupiah(t.nominal) }} · {{ (t.ket || '').slice(0, 70) }}</li></ul>
          </details>
          <p v-if="hasilPax.perBulanDari" class="small muted">Supaya target tercapai, keberangkatan maksimal per bulan dinaikkan otomatis dari {{ hasilPax.perBulanDari }} menjadi {{ hasilPax.perBulanDipakai }}.</p>
          <p v-for="[j, nama] in (hasilPax.hanyaHpp ? [['hpp', 'HPP']] : [['pendapatan', 'Pendapatan'], ['hpp', 'HPP']])" :key="j" :class="['info', hasilPax.capai[j] === false ? 'lebih' : 'ok']">
            {{ nama }} sampel {{ rupiah(hasilPax.total[j]) }}<template v-if="hasilPax.target[j] > 0">, target {{ aturanPax.persen }}% {{ rupiah(hasilPax.target[j]) }}: {{ hasilPax.capai[j] ? 'tercapai' : `belum tercapai (kurang ${rupiah(hasilPax.target[j] - hasilPax.total[j])})` }}</template><template v-else> (isi total laporan keuangan untuk cek target)</template>.<template v-if="sumber === 'tab' && alasanHaji(hasilPax.total[j], hasilPax.target[j], props.hasil?.hajiNominal?.[j])"><br>{{ alasanHaji(hasilPax.total[j], hasilPax.target[j], props.hasil.hajiNominal[j]) }}</template></p>
          <p v-if="sumber === 'tab' && props.hasil?.haji" class="info">{{ props.hasil.haji }}</p>
          <div v-if="hasilPax.dariHpp && ringkas.hpp.length" class="ringkas">
            <div v-for="[j, judul] in [['hpp', 'HPP'], ['pendapatan', 'Pendapatan']]" :key="j" class="tbl">
              <p class="small"><b>{{ judul }}</b></p>
              <table>
                <thead><tr><th>Pembayaran terakhir</th><th>Keberangkatan</th><th class="rp">Total nominal</th><th class="rp">Pax</th></tr></thead>
                <tbody>
                  <tr v-for="(x, i) in ringkas[j]" :key="j + i"><td class="nw">{{ x.akhir }}</td><td class="nw">{{ x.keberangkatan }}</td><td class="rp">{{ rupiah(x.total) }}</td><td class="rp">{{ x.pax }}</td></tr>
                  <tr class="jumlah"><td colspan="2"><b>Total</b></td><td class="rp"><b>{{ rupiah(ringkas[j].reduce((s, x) => s + x.total, 0)) }}</b></td><td class="rp"><b>{{ ringkas[j].reduce((s, x) => s + x.pax, 0) }}</b></td></tr>
                </tbody>
              </table>
            </div>
          </div>
          <div class="tbl">
            <table>
              <thead><tr><th></th><th>Keberangkatan</th><th class="rp">Pax</th><th class="rp">Pendapatan</th><th v-if="adaDiskonPax" class="rp">Diskon</th><th class="rp">Per pax</th><th class="rp">HPP</th><th class="rp">HPP per pax</th><th class="rp">Selisih</th><th title="Jumlah jamaah yang punya pendapatan pas pax x harga dan HPP pas pax x HPP per pax (aturan Versi 2), dari transaksi yang dibayar sebelum bulan itu dan belum dipakai keberangkatan lain. Ubah isian Pax lalu Proses untuk mengikuti saran.">Saran jamaah</th></tr></thead>
              <tbody>
                <template v-for="{ k, i, b, kosong } in barisPax" :key="kosong ? 'kosong' + b : (k.kunci ?? k.bulan)">
                  <tr v-if="kosong" class="mati">
                    <td></td>
                    <td class="nw">{{ namaBulan(b) }}</td>
                    <td :colspan="adaDiskonPax ? 8 : 7" class="small muted">tidak ada keberangkatan (dana pendapatan/HPP sebelum bulan ini belum cukup)</td>
                  </tr>
                  <tr v-else>
                    <td><span class="warna" :style="warnaPax(i)" aria-hidden="true"></span></td>
                    <td class="nw"><button type="button" class="link" @click="bukaPax = bukaPax === (k.kunci ?? k.bulan) ? null : (k.kunci ?? k.bulan)">{{ k.tanggal || k.nama }}</button><span v-if="k.agen" class="small muted"> · {{ k.agen }} ({{ JENIS_PAX[k.jenis] }})</span>
                      <button v-if="!k.tanpaPendapatan && !k.pecahDari && !prosesPax" type="button" class="link small" title="Pecah keberangkatan ini jadi 2 di tanggal yang sama; pembayaran satu nama tetap di satu bagian" @click="ubahPecah(idPecah(k))"> Pecah 2</button>
                      <button v-if="k.pecahDari && !prosesPax && k.kunci.endsWith('-p1')" type="button" class="link small" title="Satukan lagi kedua bagian" @click="ubahPecah(k.pecahDari)"> Satukan lagi</button><div v-if="k.catatan" class="small err">Catatan: {{ k.catatan }}</div></td>
                    <td class="rp"><input :value="paxTetap[k.kunci ?? k.bulan] ?? k.pax" type="number" min="0" class="kecil" :aria-label="`Pax ${k.tanggal || k.nama || 'keberangkatan'}`" @change="kunciPax(k.kunci ?? k.bulan, $event.target.value)"></td>
                    <td class="rp">{{ k.harga ? rupiah(k.totalPendapatan) : '–' }}</td>
                    <td v-if="adaDiskonPax" class="rp">{{ k.diskon ? rupiah(k.diskon) : '–' }}</td>
                    <td class="rp">{{ k.harga ? rupiah(k.harga) : '–' }}</td>
                    <td class="rp">{{ rupiah(k.totalHpp) }}</td><td class="rp">{{ rupiah(k.hppPax) }}</td><td class="rp">{{ k.harga ? rupiah(Math.round((k.totalPendapatan - k.totalHpp) / k.pax)) : '–' }}</td>
                    <td class="small" :class="luarSaranV2(k, i) ? 'err' : 'muted'">
                      <template v-if="saranV2[i]">
                        <template v-if="saranV2[i].bisa.length">cocok: {{ teksRentang(saranV2[i].bisa) }} jamaah</template>
                        <template v-else>tidak ada jumlah jamaah yang cocok</template>
                        · dana {{ rupiah(saranV2[i].danaP) }}, HPP {{ rupiah(saranV2[i].danaH) }} (dibayar sebelum {{ namaBulan(k.bulan) }}, belum dipakai keberangkatan lain)</template>
                    </td>
                  </tr>
                  <tr v-if="!kosong && bukaPax === (k.kunci ?? k.bulan)" class="rinci">
                    <td></td>
                    <td :colspan="adaDiskonPax ? 9 : 8">
                      <table>
                        <tbody>
                          <tr v-for="r in k.pendapatan" :key="'p' + r.id"><td class="nw">{{ r.tgl }}</td><td class="nw">Pendapatan</td><td class="small">{{ r.nama || r.ket }}</td><td class="rp">{{ rupiah(r.nominal) }}</td></tr>
                          <tr v-for="r in k.hpp" :key="'h' + r.id"><td class="nw">{{ r.tgl }}</td><td class="nw">HPP</td><td class="small">{{ r.nama || r.ket }}</td><td class="rp">{{ rupiah(r.nominal) }}</td></tr>
                        </tbody>
                      </table>
                    </td>
                  </tr>
                </template>
              </tbody>
            </table>
          </div>
          <p class="small muted">Klik tanggal/bulan untuk melihat transaksinya. Jumlah pax bisa diubah (mis. sesuai keberangkatan sebenarnya), lalu klik Proses lagi; isi 0 supaya keberangkatan itu tidak dipakai.</p>
        </template>
      </template>
    </div>

    <div v-if="versi === 'rekap'" class="kartu">
      <b>2. Rekap keberangkatan</b>
      <div class="baris">
        <label class="unggah">Unggah rekap keberangkatan (PDF, gambar, Excel, CSV, TXT)
          <input type="file" accept=".pdf,.png,.jpg,.jpeg,.webp,.xlsx,.csv,.txt,application/pdf,image/*,text/csv,text/plain" @change="unggahRekap">
        </label>
        <button v-if="(jenis === 'hpp' || gabungHpp) && rekapSumber.length" type="button" @click="salinRekap">Salin rekap dari Pendapatan</button>
        <button v-if="gabungHpp" type="button" :disabled="!trx.length || !!prosesPax" title="Tanpa dokumen rekap: tanggal dan jamaah disusun dari mutasi pendapatan dan HPP" @click="rekapDariMutasi">Buat dari mutasi</button>
        <button type="button" :disabled="!trxPakai.length || !!prosesBulanan" title="Dua keberangkatan per bulan, berselang awal+akhir dan pertengahan+akhir. Bila keberangkatan pertama tidak cukup, bulan itu hanya satu di akhir; bila keduanya tidak cukup, bulan itu dilewati dan dananya terbawa ke bulan berikutnya." @click="rekapDuaSebulan">Buat 2 per bulan</button>
        <span v-if="prosesBulanan" class="small muted">{{ prosesBulanan }}</span>
        <span v-if="prosesPax" class="small muted">{{ prosesPax }} <button type="button" class="link" @click="batalProses">Batal</button></span>
        <span v-if="prosesRekap" class="small muted">{{ prosesRekap }}</span>
        <span v-else-if="namaRekap" class="small muted">{{ namaRekap }}: {{ rekap.length }} keberangkatan terbaca</span>
      </div>
      <p v-if="errRekap" class="err small">{{ errRekap }}</p>
      <p v-if="belumPax" class="err small">{{ belumPax }} keberangkatan jamaahnya belum pasti (tidak terbaca atau hasil baca berbeda, ditandai merah). Cek dokumen asli lalu isi; sebelum diisi tidak ikut dihitung.</p>
      <p v-if="rekap.length && totalTertulis != null" :class="['small', totalTertulis === totalSemua ? 'ok' : 'err']">
        Total jamaah di rekap {{ totalTertulis }}, terbaca {{ totalSemua }}{{ totalTertulis === totalSemua ? ': cocok.' : '. Cek angka jamaah dengan dokumen aslinya.' }}</p>
      <label>Atau tempel tabel rekap (No, Keberangkatan, Akhir periode, Durasi, Jamaah). Tanggal keberangkatan dipakai untuk mengecek mutasi sebelum berangkat, Jamaah = pax
        <textarea v-model="teksRekap" rows="5" placeholder="1  20/01/2025  31/01/2025  12 Hari  24" @input="bacaTeks"></textarea>
      </label>
      <div v-if="rekap.length" class="tbl pendek">
        <table>
          <thead><tr><th>Pakai</th><th>Keberangkatan</th><th>Jamaah</th><th>Nominal/pax</th><th>Min–maks nominal/pax</th><th>Saran jamaah</th></tr></thead>
          <tbody>
            <tr v-for="(k, i) in rekap" :key="i" :class="{ mati: !k.pakai, ragu: !(Number(k.pax) > 0) }">
              <td><input v-model="k.pakai" type="checkbox" aria-label="Pakai keberangkatan ini"></td>
              <td><input v-model="k.tgl" placeholder="dd/mm/yyyy" class="sedang" aria-label="Tanggal keberangkatan"></td>
              <td><input v-model.number="k.pax" type="number" min="1" class="kecil" :class="{ luar: luarSaran(i) }" aria-label="Jumlah jamaah"></td>
              <td><input v-model="k.harga" inputmode="numeric" class="nominal angka" :class="{ luar: luarHarga(i) }" :placeholder="contohHarga(k)" aria-label="Nominal per pax" @blur="rapikanHarga(k)"></td>
              <td class="small nw" :class="luarHarga(i) ? 'err' : 'muted'">
                <template v-if="saran[i] && Number(k.pax) > 0">
                  <template v-if="bisaHarga[i] === undefined">menghitung…</template>
                  <template v-else-if="bisaHarga[i]?.length">{{ bisaHarga[i][0] === bisaHarga[i].at(-1) ? rupiah(bisaHarga[i][0]) : `${rupiah(bisaHarga[i][0])} – ${rupiah(bisaHarga[i].at(-1))}` }}</template>
                  <template v-else>tidak ada yang cocok</template>
                </template>
              </td>
              <td class="small" :class="luarSaran(i) ? 'err' : 'muted'">
                <template v-if="saran[i]">
                  <template v-if="bisaPax[i] === undefined">menghitung…</template>
                  <template v-else-if="bisaPax[i]?.length">cocok: {{ teksRentang(bisaPax[i]) }} jamaah</template>
                  <template v-else>tidak ada jumlah jamaah yang cocok</template>
                  · dana {{ rupiah(saran[i].dana) }}{{ saran[i].sendiri ? ` + transfer PT sendiri ${rupiah(saran[i].sendiri)}` : '' }} ({{ saran[i].dari }}–{{ saran[i].sampai }})</template>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <div class="baris">
        <button type="button" class="link" @click="tambahBaris">+ baris keberangkatan</button>
        <span v-if="rekap.length" class="small muted">{{ rekap.length }} keberangkatan, {{ totalPax }} jamaah dipakai. Hapus centang untuk keberangkatan yang tidak dimasukkan (mis. dua tanggal berdekatan).</span>
      </div>
      <p v-if="rekap.length" class="small muted">Nominal/pax opsional: kosong = otomatis ikut rentang harga di bagian 3 (isian abu-abu menampilkan harga hasil pencocokan); bila diisi, keberangkatan itu memakai nominal tersebut. Saran jamaah: jumlah jamaah yang benar-benar cocok (dicoba dengan pencocokan yang sama, keberangkatan lain tetap seperti diisi). Dana = {{ J.kecil }} di periode itu, sesudah batas keberangkatan sebelumnya sampai {{ aturan.hariSebelum }} hari sebelum berangkat. Angka di luar saran ditandai merah; ubah satu baris dapat mengubah saran baris sesudahnya.</p>
      <div>
      </div>
    </div>

    <div v-if="versi === 'rekap'" class="kartu">
      <b>3. Aturan {{ labelMode }}</b>
      <fieldset class="isian target">
        <legend class="small">{{ gabungHpp ? 'Target sampel' : `Filter ${J.nama}` }}</legend>
        <label class="cek small">Total {{ J.kecil }} <input v-model="totalPendapatan" class="field angka" :class="{ wajib: !(parseAngka(totalPendapatan) > 0) }" inputmode="numeric" :placeholder="jenis === 'hpp' ? 'mis. 9.000.000.000' : 'mis. 10.000.000.000'" :aria-label="`Total ${J.kecil} laporan keuangan`"></label>
        <label class="cek small"><input v-model="pakaiSampel" type="checkbox" :aria-label="`Pakai sampel persen ${J.kecil}`"> Sampel</label>
        <span class="cek small"><input v-model.number="persenSampel" type="number" min="1" max="100" class="field pct" :disabled="!pakaiSampel" :aria-label="`Persen sampel ${J.kecil}`"> %</span>
        <label class="cek small"><input v-model="pakaiMinimal" type="checkbox" :aria-label="`Pakai nominal minimal ${J.kecil}`"> Minimal Rp</label>
        <input v-model="minimalTeks" class="field angka" :disabled="!pakaiMinimal" inputmode="numeric" placeholder="5.000.000" :aria-label="`Nominal minimal ${J.kecil}`">
        <label class="cek small"><input v-model="pakaiBulat" type="checkbox" :aria-label="`Wajib bulat ${J.kecil}`"> Bulat</label>
        <select v-model.number="kelipatan" class="field pilih" :disabled="!pakaiBulat" :aria-label="`Pola bulat ${J.kecil}`"><option v-for="[v, l] in POLA_WAJIB" :key="v" :value="v">{{ l }}</option></select>
        <label class="cek small" title="Mutasi lain dari nama yang sudah lolos minimal ikut walau di bawah nominal minimal, paling kecil Rp5 juta"><input v-model="pendSatuNama" type="checkbox" :disabled="!pakaiMinimal" :aria-label="`${J.nama} nama sama ikut walau di bawah minimal`"> Nama sama ikut</label>
        <template v-if="gabungHpp">
          <span class="pisah-baris" aria-hidden="true"></span>
          <label class="cek small">Total HPP <input v-model="totalHppTeks" class="field angka" :class="{ wajib: !(parseAngka(totalHppTeks) > 0) }" inputmode="numeric" placeholder="mis. 9.000.000.000" aria-label="Total HPP laporan keuangan"></label>
          <label class="cek small"><input v-model="pakaiSampelH" type="checkbox" aria-label="Pakai sampel persen HPP"> Sampel</label>
          <span class="cek small"><input v-model.number="persenSampelH" type="number" min="1" max="100" class="field pct" :disabled="!pakaiSampelH" aria-label="Persen sampel HPP"> %</span>
          <label class="cek small"><input v-model="pakaiMinimalH" type="checkbox" aria-label="Pakai nominal minimal HPP"> Minimal Rp</label>
          <input v-model="minimalHTeks" class="field angka" :disabled="!pakaiMinimalH" inputmode="numeric" placeholder="5.000.000" aria-label="Nominal minimal HPP">
          <label class="cek small"><input v-model="pakaiBulatH" type="checkbox" aria-label="Wajib bulat HPP"> Bulat</label>
          <select v-model.number="kelipatanH" class="field pilih" :disabled="!pakaiBulatH" aria-label="Pola bulat HPP"><option v-for="[v, l] in POLA_WAJIB" :key="v" :value="v">{{ l }}</option></select>
          <label class="cek small" title="Mutasi lain dari nama yang sudah lolos minimal ikut walau di bawah nominal minimal, paling kecil Rp5 juta"><input v-model="hppSatuNama" type="checkbox" :disabled="!pakaiMinimalH" aria-label="HPP nama sama ikut walau di bawah minimal"> Nama sama ikut</label>
        </template>
      </fieldset>
      <p class="small muted">Total {{ J.kecil }} dan sampel hanya untuk info (hasil tetap tampil semua). Minimal dan bulat menyaring transaksi yang boleh dipakai: {{ J.kecil }} {{ trxPakai.length }} dari {{ trx.length }}<template v-if="gabungHpp">, HPP {{ trxHpp.length }} dari {{ trxHppSemua.length }}</template> transaksi.</p>
      <div class="grid">
        <label v-for="[k, nama] in ATURAN" :key="k">{{ nama }} <input v-model.number="aturan[k]" type="number" min="0" :step="1"></label>
      </div>
      <div class="baris">
        <label class="cek small"><input v-model="pakaiAcak" type="checkbox"> Harga per pax acak (berbeda tiap keberangkatan)</label>
        <button type="button" class="kedua" :disabled="!pakaiAcak" @click="nomorAcak++">Acak ulang</button>
      </div>
      <p class="small muted">{{ pakaiAcak
        ? 'Tiap keberangkatan mulai dari harga acak antara harga terendah dan tertinggi, berbeda dari keberangkatan sebelumnya dan dari keberangkatan lain di bulan yang sama.'
        : 'Semua keberangkatan mulai dari harga tertinggi.' }}
        Diskon = pax × diskon per pax (mis. Rp50.000 × 25 pax = Rp1.250.000), ditambah sisa yang tidak tertutup transaksi. Bila dana belum cukup (sisa melebihi diskon dasar), harga diturunkan sebesar "turun harga per langkah" (mis. 35 jt → 34,5 jt → 34 jt) sampai harga terendah. Bila di harga terendah tetap kurang, keberangkatan ditandai TIDAK CUKUP.</p>
      <p class="small muted">Transaksi hanya diambil mundur: sisa periode sebelumnya boleh dipakai keberangkatan berikutnya, tetapi keberangkatan tidak mengambil transaksi sesudah batasnya. Satu transaksi hanya untuk satu keberangkatan. Yang tidak cukup tetap dicatat (TIDAK CUKUP) dan transaksinya ikut dipakai.</p>
      <p class="small muted">Nama yang sama (sapaan dan keterangan seperti IBU, AN, PELUNASAN diabaikan, nama terpotong ikut nama lengkapnya) selalu masuk satu keberangkatan dan satu warna, berapa pun totalnya. Dalam satu keberangkatan, baris dikelompokkan per nama.</p>
    </div>

    <div v-if="versi === 'rekap' && hasilGabung.length" class="kartu">
      <div class="baris">
        <b>4. Hasil {{ labelMode }}: {{ cocok.length }} cocok dari {{ hasilGabung.length }} keberangkatan</b>
        <span class="aksi">
          <button v-if="jenis === 'pendapatan'" type="button" class="utama" :disabled="!cocok.length" @click="keInvoice">Kirim ke Invoice →</button>
          <button type="button" class="kedua" @click="unduh">Unduh Excel {{ labelMode }}</button>
        </span>
      </div>
      <p v-if="cekTotal" :class="['info', cekTotal.lebih ? 'lebih' : 'ok']">{{ pesanPendapatan(cekTotal, jenis) }}</p>
      <div v-for="s in saranPilih" :key="s.tgls.join()" class="saran">
        <span class="small"><b>{{ s.tgls.length }} keberangkatan berurutan tidak cukup.</b> Pilih satu supaya dananya terkumpul dan bulan itu tetap punya invoice (yang lain dilewati):</span>
        <span class="pilihan">
          <button v-for="o in s.opsi" :key="o.tgl" type="button" :class="['kedua', { bisa: o.status === 'cocok' }]" @click="pilihSatu(s.tgls, o.tgl)">
            {{ tanggalNama(o.tgl) }} · {{ o.pax }} pax
            <small>{{ o.status === 'cocok' ? `cocok, ${rupiah(o.harga)}/pax · total ${o.cocok} cocok` : 'tetap tidak cukup' }}</small>
          </button>
        </span>
      </div>
      <div class="tbl">
        <table>
          <thead><tr><th></th><th>Keberangkatan</th><th class="rp">Pax</th><th class="rp">Harga/pax</th><th class="rp">Target</th>
            <th v-for="b in banks" :key="b" class="rp">{{ b }}</th><th class="rp">Terkumpul</th><th class="rp">Diskon</th><th>Status</th>
            <template v-if="adaHppGabung"><th class="rp">HPP</th><th class="rp">HPP/pax</th><th class="rp">Selisih/pax</th></template></tr></thead>
          <tbody>
            <template v-for="h in hasilGabung" :key="h.tgl">
              <tr :class="{ mati: h.status === 'dilewati' }">
                <td><span class="warna" :style="warnaCss(h)" aria-hidden="true"></span></td>
                <td class="nw"><button type="button" class="link" :disabled="!h.rows.length" @click="buka = buka === h.tgl ? null : h.tgl">{{ tanggalNama(h.tgl) }}</button><div v-if="grup.get(h.tgl)" class="small muted">{{ grup.get(h.tgl) }}</div></td>
                <td class="rp">{{ h.pax }}</td>
                <td class="rp">{{ h.harga ? rupiah(h.harga) : '' }}</td>
                <td class="rp">{{ h.target ? rupiah(h.target) : '' }}</td>
                <td v-for="b in banks" :key="b" class="rp">{{ h.perBank[b] ? rupiah(h.perBank[b]) : '' }}</td>
                <td class="rp">{{ h.terkumpul ? rupiah(h.terkumpul) : '' }}</td>
                <td class="rp">{{ h.status === 'cocok' ? rupiah(h.diskon) : '' }}</td>
                <td><span :class="['st', h.status]">{{ STATUS[h.status] }}</span> <span class="small" :class="h.catatan ? 'err' : 'muted'">{{ keteranganStatus(h, aturan.hargaMin) }}</span></td>
                <template v-if="adaHppGabung">
                  <template v-if="h.hpp?.status === 'cocok' || h.hpp?.status === 'longgar'">
                    <td class="rp">{{ rupiah(h.hpp.total) }}<div v-if="h.hpp.status === 'longgar'" class="small muted">{{ keteranganHpp(h) }}</div></td><td class="rp">{{ rupiah(Math.round(h.hpp.perPax)) }}</td><td class="rp">{{ rupiah(Math.round((h.terkumpul - h.hpp.total) / h.pax)) }}</td>
                  </template>
                  <td v-else-if="h.hpp" colspan="3"><span class="st kurang">HPP TIDAK CUKUP</span> <span class="small muted">{{ keteranganHpp(h) }}</span></td>
                  <td v-else colspan="3"></td>
                </template>
              </tr>
              <tr v-if="buka === h.tgl" class="rinci">
                <td></td>
                <td :colspan="7 + banks.length + (adaHppGabung ? 3 : 0)">
                  <table>
                    <tbody>
                      <tr v-if="h.hpp?.rows.length"><td colspan="4" class="small"><b>Pendapatan</b></td></tr>
                      <tr v-for="r in h.rows" :key="r.id"><td class="nw">{{ r.tgl }}</td><td class="nw">{{ r.bank }}</td><td class="small">{{ r.ket }}</td><td class="rp">{{ rupiah(r.nominal) }}</td></tr>
                      <tr v-if="h.hpp?.rows.length"><td colspan="4" class="small"><b>HPP</b></td></tr>
                      <tr v-for="(r, j) in h.hpp?.rows || []" :key="'h' + j"><td class="nw">{{ r.tgl }}</td><td class="nw">{{ r.bank }}</td><td class="small">{{ r.ket }}</td><td class="rp">{{ rupiah(r.nominal) }}</td></tr>
                    </tbody>
                  </table>
                </td>
              </tr>
            </template>
          </tbody>
        </table>
      </div>
      <p class="small muted">Klik tanggal untuk melihat transaksi yang dipakai. Warna sama dengan warna sel {{ J.kolom }} di Excel hasil.</p>
    </div>
  </section>
</template>

<style scoped>
.sg{display:grid;gap:14px}
.kartu{background:var(--sheet);border:1px solid var(--rule);border-radius:10px;padding:14px 16px;display:grid;gap:10px}
.baris{display:flex;flex-wrap:wrap;gap:10px 18px;align-items:center}
.aksi{margin-left:auto;display:flex;gap:8px}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:10px}
label{display:grid;gap:3px;font:600 12px var(--f-body);color:var(--ink-2)}
input,textarea{font:14px var(--f-body);color:var(--ink);background:var(--sheet-2);border:1px solid var(--rule);border-radius:6px;padding:5px 8px}
textarea{font-family:var(--f-mono);font-size:13px;resize:vertical}
input[type=checkbox]{padding:0}
.unggah input{border:0;background:none;padding:0}
.sumber{display:flex;gap:4px}
.sumber button{border:1px solid var(--rule);background:var(--sheet);color:var(--ink-2);border-radius:16px;padding:5px 14px;cursor:pointer;font:600 13px var(--f-body)}
.sumber button.on,.sumber .unggah-excel.on{background:var(--accent);color:var(--accent-ink);border-color:var(--accent)}
.sumber button:disabled{opacity:.5;cursor:default}
.sumber .unggah-excel{border:1px dashed var(--accent);background:var(--sheet);color:var(--accent);border-radius:16px;padding:5px 14px;cursor:pointer;font:600 13px var(--f-body);margin-left:6px}
.sumber .unggah-excel input{display:none}
.link{border:0;background:none;color:var(--accent);cursor:pointer;padding:0;font:inherit;text-decoration:underline}
.link:disabled{color:var(--ink);text-decoration:none;cursor:default}
.utama,.kedua{border:1px solid var(--accent);border-radius:6px;padding:7px 14px;cursor:pointer;font:600 13px var(--f-body)}
.utama{background:var(--accent);color:var(--accent-ink)}
.kedua{background:var(--sheet);color:var(--accent)}
.utama:disabled,.kedua:disabled{opacity:.5;cursor:default}
.bank{margin-right:14px;white-space:nowrap}
.tbl{overflow:auto;max-height:520px}
.ringkas{display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:12px;margin-bottom:12px}
.tbl.pendek{max-height:260px}
table{width:100%;border-collapse:collapse;font-size:13px}
th,td{border-bottom:1px solid var(--rule-2);padding:4px 6px;text-align:left;vertical-align:top}
th{position:sticky;top:0;background:var(--sheet);color:var(--ink-2);font-weight:700}
.rp{text-align:right;font-family:var(--f-data);white-space:nowrap}
.nw{white-space:nowrap}
input.sedang{width:120px}
input.nominal{width:130px}
input.kecil{width:80px}
tr.mati{opacity:.45}
tr.ragu input.kecil{border-color:var(--strong)}
input.luar{border-color:var(--strong);color:var(--strong)}
.ok{color:var(--good)}
input.angka{text-align:right;font-family:var(--f-data)}
.isian{display:flex;flex-wrap:wrap;gap:10px 16px;align-items:center;border:1px solid var(--rule);border-radius:8px;padding:10px 12px;margin:0}
.isian legend{padding:0 4px;color:var(--ink-2)}
.tanda-cek{color:var(--warn);background:var(--warn-bg);border-radius:4px;padding:0 4px;margin-left:4px}
.kelompok-aturan{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:10px;margin-top:8px}
.isian.kolom{display:grid;gap:8px;align-content:start}
.isian.kolom label{display:grid;gap:3px}
.cek{display:flex;gap:5px;align-items:center;font-weight:400}
.field.angka{width:160px}
.field.pct{width:64px}
.field.pilih{width:auto}
.field:disabled{opacity:.45;cursor:not-allowed}
.field.wajib{border-color:var(--strong);background:var(--strong-bg)}
.info{margin:0;font-size:13px;padding:6px 10px;border-radius:6px;border:1px solid var(--rule)}
.saran{display:grid;gap:6px;padding:8px 10px;border:1px solid var(--warn);background:var(--warn-bg);border-radius:6px}
.saran .pilihan{display:flex;gap:6px;flex-wrap:wrap}
.saran button{display:grid;text-align:left;gap:1px;padding:5px 10px}
.saran button small{font-weight:500;font-size:11px;color:var(--ink-2)}
.saran button.bisa{border-color:var(--good)}
.saran button.bisa small{color:var(--good);font-weight:600}
.info.lebih{color:var(--strong);background:var(--strong-bg);border-color:var(--strong);font-weight:600}
.warna{display:inline-block;width:12px;height:12px;border-radius:3px;border:1px solid var(--rule)}
.st{font-weight:700}
.st.cocok{color:var(--good)}
.st.kurang{color:var(--strong)}
.st.dilewati{color:var(--ink-2)}
tr.rinci > td{background:var(--sheet-2)}
.small{font-size:12px}
.muted{color:var(--ink-2)}
.err{color:var(--strong)}
.pisah-baris{flex-basis:100%;height:0}
/* Target sampel: baris pendapatan dan HPP dibuat kolom yang sejajar, "Nama sama ikut" tetap di kanan. */
.isian.target{display:grid;grid-template-columns:repeat(8,auto);justify-content:start;gap:10px 12px}
.isian.target .pisah-baris{display:none}
.isian.target .field.angka{width:130px}
@media (max-width:1080px){.isian.target{display:flex}.isian.target .pisah-baris{display:block}}
</style>
