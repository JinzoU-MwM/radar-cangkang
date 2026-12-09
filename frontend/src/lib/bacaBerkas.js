// Membaca satu berkas rekening koran apa pun bentuknya: PDF e-statement (teks), PDF hasil scan, foto/gambar (PNG, JPG,
// WEBP), Excel (.xlsx, semua sheet), CSV, atau TXT. Dipakai tab Rekening Koran (dan berkas yang diteruskan ke sana dari
// tab Pendapatan/Invoice). Semua dibaca di browser; berkas tidak dikirim ke server.
// - PDF teks dibaca dua cara (per baris, lib/rekeningKoran.js bacaRekening; dan per kolom judul tabel,
//   lib/bacaKolom.js) lalu dipilih yang saldonya paling banyak nyambung.
// - Halaman tanpa teks dan gambar dibaca dengan OCR (lib/ocr.js), lalu angka yang salah baca dikoreksi dari rantai
//   saldo (koreksiSaldo). Baris yang tetap tidak nyambung ditandai untuk diperiksa.
import { susunBaris, bacaRekening, trxDariTabel, bacaCsv, deteksiBank, kopTeks, nomorRekening, tebakTahun, periksaRekening, koreksiSaldo } from './rekeningKoran.js'
import { trxDariKolom } from './bacaKolom.js'

export const JENIS_DITERIMA = /\.(pdf|csv|txt|xlsx|png|jpe?g|webp|bmp|gif|tiff?)$/i
export const AKSEN_TERIMA = '.pdf,.csv,.txt,.xlsx,.png,.jpg,.jpeg,.webp,.bmp,image/*,application/pdf'
const GAMBAR = /\.(png|jpe?g|webp|bmp|gif|tiff?)$/i

const nilai = (trx, info) => {
  const p = periksaRekening(trx, info)
  return p.cocok * 3 + trx.filter(t => t.arah).length - p.putus.length
}

// Potongan teks (PDF atau OCR) → { trx, info } terbaik dari dua cara baca.
export function trxDariPotongan(items, { ocr = false } = {}) {
  const h = items.map(i => i.h || 0).sort((a, b) => a - b)[Math.floor(items.length / 2)] || 6
  const baris = susunBaris(items, ocr ? Math.max(2.5, h * 0.6) : 2.5)
  const semua = baris.map(b => b.text).join('\n')
  const tahun = tebakTahun(semua)
  const perBaris = bacaRekening(baris, { tahun })
  const info = perBaris.info
  const calon = [perBaris.trx]
  const kolom = trxDariKolom(items, { tahun })
  if (kolom?.length) calon.push(kolom)
  const siap = ocr ? calon.map(t => koreksiSaldo(t, info)) : calon
  const trx = siap.reduce((a, b) => (nilai(b, info) > nilai(a, info) ? b : a))
  return { trx, info, baris }
}

async function bacaPdf(file, { sandi, lapor }) {
  const pdfjs = await import('pdfjs-dist')
  pdfjs.GlobalWorkerOptions.workerSrc = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()), password: sandi || undefined }).promise
  const items = []
  let ocr = 0
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p)
    const c = await page.getTextContent()
    const ada = c.items.filter(it => String(it.str || '').trim())
    // Halaman ber-teks sungguhan punya ratusan huruf/angka; PDF scan kadang membawa lapisan teks acak yang pendek.
    const huruf = ada.reduce((n, it) => n + (String(it.str).match(/[A-Za-z0-9]/g) || []).length, 0)
    if (huruf >= 200) {
      for (const it of ada) items.push({ str: it.str, x: it.transform[4], y: it.transform[5], w: it.width, h: Math.abs(it.transform[3]) || it.height || 8, page: p })
      continue
    }
    // Halaman tanpa teks (hasil scan / gambar): OCR.
    const { kataKanvas, kanvasHalaman } = await import('./ocr.js')
    lapor?.(`OCR halaman ${p}/${doc.numPages}…`)
    const k = await kanvasHalaman(page)
    items.push(...await kataKanvas(k.kanvas, { page: p, skala: k.skala, tinggi: k.tinggi, lapor }))
    ocr++
  }
  return { ...trxDariPotongan(items, { ocr: ocr > 0 }), ocr, halaman: doc.numPages }
}

async function bacaGambar(file, { lapor }) {
  const { kataKanvas, kanvasGambar } = await import('./ocr.js')
  lapor?.('OCR gambar…')
  const k = await kanvasGambar(file)
  const items = await kataKanvas(k.kanvas, { page: 1, skala: k.skala, tinggi: k.tinggi, lapor })
  return { ...trxDariPotongan(items, { ocr: true }), ocr: 1, halaman: 1 }
}

async function bacaTabel(file) {
  let lembar
  if (/\.xlsx$/i.test(file.name)) {
    const { default: bacaSemua } = await import('read-excel-file/browser')
    lembar = (await bacaSemua(file)).map(s => s.data.map(r => r.map(v => v ?? '')))
  } else lembar = [bacaCsv(await file.text())]
  // Semua sheet yang punya tabel mutasi digabung (mis. satu sheet per bulan).
  const teksAwal = lembar.flatMap(rows => rows.slice(0, 15).map(r => r.join(' '))).join('\n')
  const tahun = tebakTahun(teksAwal)
  const trx = lembar.flatMap(rows => trxDariTabel(rows, { tahun }))
  const kop = lembar[0]?.map(r => r.join(' ')) || []
  return { trx, info: {}, baris: kop, ocr: 0 }
}

// Berkas → { bank, rekening, trx, info, ocr (jumlah halaman OCR), koreksi (jumlah angka dikoreksi dari saldo) }.
export async function bacaBerkasRekening(file, { sandi = '', lapor } = {}) {
  const r = /\.pdf$/i.test(file.name) || file.type === 'application/pdf' ? await bacaPdf(file, { sandi, lapor })
    : GAMBAR.test(file.name) || String(file.type).startsWith('image/') ? await bacaGambar(file, { lapor })
    : await bacaTabel(file)
  const kop = kopTeks(r.baris)
  const namaBerkas = file.name.toUpperCase().replace(/[_.-]/g, ' ')
  return { bank: deteksiBank(kop) || deteksiBank(namaBerkas), rekening: nomorRekening(kop) || nomorRekening(file.name),
    trx: r.trx, info: r.info, ocr: r.ocr || 0, koreksi: r.trx.filter(t => t.koreksi).length }
}
