// OCR di browser (tesseract.js) untuk dokumen tanpa teks: PDF hasil scan, foto, dan gambar. Berkas tesseract (worker,
// inti wasm, data bahasa) disajikan dari server sendiri (vite.config.js, __OCR__), bukan CDN; gambar tidak dikirim ke
// mana pun. Satu pekerja dipakai bersama semua tab halaman Sampling.
import { kataDariBaris } from './ocrKata.js'

let pekerja = null
export function pekerjaOcr(lapor = () => {}) {
  if (!pekerja) {
    pekerja = (async () => {
      lapor('Menyiapkan pembaca gambar (sekali, sekitar 7 MB)…')
      const { createWorker } = await import('tesseract.js')
      const dasar = new URL(`./${__OCR__}/`, document.baseURI).href
      return createWorker('eng', 1, { workerPath: dasar + 'worker.min.js', corePath: dasar, langPath: dasar.replace(/\/$/, ''), gzip: true })
    })()
    pekerja.catch(() => { pekerja = null })
  }
  return pekerja
}

// Kanvas → potongan teks { str, x, w, y, h, page } dalam satuan halaman (skala = satuan per piksel, tinggi = tinggi
// halaman dalam satuan itu).
export async function kataKanvas(kanvas, { page = 1, skala = 1, tinggi = null, lapor } = {}) {
  const w = await pekerjaOcr(lapor)
  const { data } = await w.recognize(kanvas, {}, { blocks: true })
  const lines = (data.blocks || []).flatMap(b => b.paragraphs.flatMap(p => p.lines))
  return kataDariBaris(lines, { page, skala, tinggi: tinggi ?? kanvas.height * skala })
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
