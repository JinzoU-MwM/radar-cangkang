// OCR di browser (tesseract.js) untuk dokumen tanpa teks: PDF hasil scan, foto, dan gambar. Berkas tesseract (worker,
// inti wasm, data bahasa) disajikan dari server sendiri (vite.config.js, __OCR__), bukan CDN; gambar tidak dikirim ke
// mana pun. Beberapa pekerja (setengah jumlah thread prosesor dikurangi satu, paling banyak 6, supaya komputer tetap lancar) dipakai bergantian supaya halaman dibaca
// bersamaan.
import { kataDariBaris } from './ocrKata.js'
import { kemiringanGambar, putar, cariGaris, hapusGaris, kotakKolom, atasTiapBaris, ratakanSel, pecahBaris, perjelasGambar } from './garisTabel.js'

const JUMLAH = Math.max(1, Math.min(6, Math.floor((globalThis.navigator?.hardwareConcurrency || 2) / 2) - 1))
async function bikinPekerja(lapor) {
  lapor('Menyiapkan pembaca gambar (sekali, sekitar 11 MB)…')
  const { createWorker } = await import('tesseract.js')
  const dasar = new URL(`./${__OCR__}/`, document.baseURI).href
  return createWorker('eng', 1, { workerPath: dasar + 'worker.min.js', corePath: dasar, langPath: dasar.replace(/\/$/, ''), gzip: true })
}
// Kolam pekerja OCR dengan batas jumlah bersamaan; bila pembuatan pekerja gagal hingga tidak ada pekerja tersisa,
// semua pemanggil yang sedang mengantre ikut digagalkan (tidak menggantung selamanya).
export function buatKolamPekerja(batas, buat) {
  const kolam = [], antre = []
  let dibuat = 0
  function tambah(lapor) {
    dibuat++
    const p = Promise.resolve().then(() => buat(lapor))
    p.catch(err => {
      dibuat--
      if (!dibuat && !kolam.length) while (antre.length) antre.shift().reject(err)
    })
    return p
  }
  async function pinjam(lapor = () => {}) {
    if (kolam.length) return kolam.pop()
    if (dibuat < batas) return tambah(lapor)
    return new Promise((resolve, reject) => antre.push({ resolve, reject }))
  }
  function lepas(w) {
    const a = antre.shift()
    if (a) a.resolve(w)
    else kolam.push(Promise.resolve(w))
  }
  return { pinjam, lepas }
}
const { pinjam, lepas } = buatKolamPekerja(JUMLAH, bikinPekerja)
export const jumlahPekerja = JUMLAH
// Pekerja sendiri untuk pemakai lain (rekap gabungan), di luar kolam halaman.
let tunggal = null
export function pekerjaOcr(lapor = () => {}) {
  if (!tunggal) { tunggal = bikinPekerja(lapor); tunggal.catch(() => { tunggal = null }) }
  return tunggal
}

// Kanvas → potongan teks { str, x, w, y, h, page } dalam satuan halaman (skala = satuan per piksel, tinggi = tinggi
// halaman dalam satuan itu).
//
// Sebelum dibaca, halaman diluruskan dan garis tabel dihapus (garis membuat OCR kacau). Pada tabel berbingkai, tiap
// kolom di antara garis tegak dibaca terpisah sebagai satu blok (jauh lebih akurat untuk kolom angka), lalu sel-selnya
// diratakan ke baris tabel masing-masing.
// `kanvas` boleh berupa fungsi pembuat kanvas ({ kanvas, skala, tinggi }); dipanggil setelah pekerja didapat.
export async function kataKanvas(kanvas, opsiBaca = {}) {
  const w = await pinjam(opsiBaca.lapor)
  try {
    if (typeof kanvas === 'function') { const k = await kanvas(); return await bacaKanvas(w, k.kanvas, { ...opsiBaca, skala: k.skala, tinggi: k.tinggi }) }
    return await bacaKanvas(w, kanvas, opsiBaca)
  } finally { lepas(w) }
}
// `teliti`: daftar indeks kolom angka/tanggal (dari hasil cepat `kolomAngka`); sel-selnya dibaca satu per satu.
// `kontras`: perjelas kontras halaman scan pudar/dot-matrix (dipakai hanya pada percobaan ulang halaman PERIKSA).
async function bacaKanvas(w, kanvas, { page = 1, skala = 1, tinggi = null, teliti = null, kontras = false } = {}) {
  const W = kanvas.width, H = kanvas.height, ctx = kanvas.getContext('2d', { willReadFrequently: true })
  const img = ctx.getImageData(0, 0, W, H), px = img.data
  let g = new Uint8Array(W * H)
  for (let i = 0; i < g.length; i++) g[i] = (px[i * 4] * 299 + px[i * 4 + 1] * 587 + px[i * 4 + 2] * 114) / 1000
  g = putar(g, W, H, kemiringanGambar(g, W, H))
  const garis = cariGaris(g, W, H)
  const T = tinggi ?? H * skala, opsi = { page, skala, tinggi: T }
  const baca = async (rect) => {
    const { data } = await w.recognize(kanvas, rect ? { rectangle: rect } : {}, { blocks: true })
    return kataDariBaris((data.blocks || []).flatMap(b => b.paragraphs.flatMap(p => p.lines)), opsi)
  }
  // Halaman tanpa tabel berbingkai: percobaan pertama dibaca apa adanya; percobaan ulang (`kontras`) diperjelas
  // kontrasnya agar cetakan pudar/dot-matrix lebih terbaca.
  if (!garis) {
    if (kontras) {
      const p = perjelasGambar(g, W, H)
      for (let i = 0; i < p.length; i++) { px[i * 4] = px[i * 4 + 1] = px[i * 4 + 2] = p[i]; px[i * 4 + 3] = 255 }
      ctx.putImageData(img, 0, 0)
    }
    return baca()
  }
  hapusGaris(g, W, H)
  for (let i = 0; i < g.length; i++) { px[i * 4] = px[i * 4 + 1] = px[i * 4 + 2] = g[i]; px[i * 4 + 3] = 255 }
  ctx.putImageData(img, 0, 0)
  let kata = await baca()
  const batas = garis.datar.map(y => T - y * skala)
  const x0 = garis.tegak[0] * skala, x1 = garis.tegak.at(-1) * skala
  kata = kata.filter(k => !(k.y <= batas[0] && k.y >= batas.at(-1) && k.x >= x0 && k.x <= x1))
  // Cara cepat: tiap kolom sebagai satu blok. Cara teliti (dipanggil ulang dengan `teliti` hanya bila hasil cepat
  // tidak cocok dengan rantai saldo): tiap sel kolom angka/tanggal dibaca sendiri-sendiri, kolom lain tetap per blok.
  // Mode segmentasi tidak diubah: bawaan pekerja tesseract.js sudah 6 (satu blok), cocok untuk kotak kolom. Mengubahnya
  // ke mode lain di sini akan terbawa ke halaman/berkas berikutnya yang memakai pekerja yang sama.
  const kotak = kotakKolom(garis), perKolom = []
  for (const [j, r] of kotak.entries()) {
    if (!teliti?.includes(j) || r.width < 10) { perKolom.push(await baca(r)); continue }
    const isi = []
    for (let i = 0; i + 1 < garis.datar.length; i++) {
      const top = garis.datar[i] + 3, height = garis.datar[i + 1] - garis.datar[i] - 6
      if (height >= 10) isi.push(...await baca({ left: r.left, top, width: r.width, height }))
    }
    perKolom.push(isi)
  }
  const pita = pecahBaris(batas, perKolom.flat()), atas = atasTiapBaris(perKolom.flat(), pita)
  const hasil = [...kata, ...perKolom.flatMap(k => ratakanSel(k, pita, atas))]
  // Kolom yang isinya sebagian besar berangka (no, tanggal, nominal, saldo): calon dibaca teliti.
  hasil.kolomAngka = perKolom.map((k, j) => (k.length && k.filter(x => /\d/.test(x.str)).length >= k.length * 0.5 ? j : -1)).filter(j => j >= 0)
  return hasil
}

// Halaman PDF (pdf.js) → kanvas ±300 dpi (sisi panjang paling banyak 3500 px).
export async function kanvasHalaman(page) {
  const v = page.getViewport({ scale: 1 })
  const k = Math.min(300 / 72, 3500 / Math.max(v.width, v.height))
  const vp = page.getViewport({ scale: k })
  const c = document.createElement('canvas')
  c.width = Math.round(vp.width); c.height = Math.round(vp.height)
  const g = c.getContext('2d')
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height)
  await page.render({ canvasContext: g, viewport: vp }).promise
  return { kanvas: c, skala: 1 / k, tinggi: v.height }
}

// Gambar (foto/tangkapan layar/scan) → kanvas; diperbesar sampai sisi panjang ±3000 px supaya angka kecil terbaca.
export async function kanvasGambar(file) {
  const gb = await createImageBitmap(file)
  const k = Math.max(1, Math.min(3, 3000 / Math.max(gb.width, gb.height)))
  const c = document.createElement('canvas')
  c.width = Math.round(gb.width * k); c.height = Math.round(gb.height * k)
  const g = c.getContext('2d')
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height)
  g.imageSmoothingQuality = 'high'
  g.drawImage(gb, 0, 0, c.width, c.height)
  return { kanvas: c, skala: 1, tinggi: c.height }
}
