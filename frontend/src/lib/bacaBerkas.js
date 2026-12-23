// Membaca satu berkas rekening koran apa pun bentuknya: PDF e-statement (teks), PDF hasil scan, foto/gambar (PNG, JPG,
// WEBP), Excel (.xlsx, semua sheet), CSV, atau TXT. Dipakai tab Rekening Koran (dan berkas yang diteruskan ke sana dari
// tab Pendapatan/Invoice). Semua dibaca di browser; berkas tidak dikirim ke server.
// - PDF teks dibaca dua cara (per baris, lib/rekeningKoran.js bacaRekening; dan per kolom judul tabel,
//   lib/bacaKolom.js) lalu dipilih yang saldonya paling banyak nyambung.
// - Halaman tanpa teks dan gambar dibaca dengan OCR (lib/ocr.js), lalu angka yang salah baca dikoreksi dari rantai
//   saldo (koreksiSaldo). Baris yang tetap tidak nyambung ditandai untuk diperiksa.
import { susunBaris, bacaRekening, trxDariTabel, bacaCsv, deteksiBank, kopTeks, nomorRekening, tebakTahun, periksaRekening, koreksiSaldo, terapkanSaranOtomatis, lengkapiTerlewat, betulTanggal, betulTanggalMustahil, betulTahun, susunKopra } from './rekeningKoran.js'
import { trxDariKolom } from './bacaKolom.js'

export const JENIS_DITERIMA = /\.(pdf|csv|txt|xlsx|png|jpe?g|webp|bmp|gif|tiff?)$/i
export const AKSEN_TERIMA = '.pdf,.csv,.txt,.xlsx,.png,.jpg,.jpeg,.webp,.bmp,image/*,application/pdf'
const GAMBAR = /\.(png|jpe?g|webp|bmp|gif|tiff?)$/i

const nilai = (trx, info) => {
  const p = periksaRekening(trx, info)
  // Saldo akhir yang tidak cocok dengan kop (mis. angka tergabung nomor resi jadi miliaran) kalah dari hasil lain
  // walau barisnya lebih banyak.
  const meleset = p.cek.filter(c => c.k === 'akhir' && !c.ok).length
  return p.cocok * 3 + trx.filter(t => t.arah).length - p.putus.length - meleset * (trx.length * 2 + 50)
}

// Potongan teks (PDF atau OCR) → { trx, info } terbaik dari dua cara baca.
export function trxDariPotongan(items, { ocr = false, tahunCadangan = null } = {}) {
  items = susunKopra(items)
  const h = items.map(i => i.h || 0).sort((a, b) => a - b)[Math.floor(items.length / 2)] || 6
  const baris = susunBaris(items, ocr ? Math.max(2.5, h * 0.6) : 2.5)
  const semua = baris.map(b => b.text).join('\n')
  const tahun = tebakTahun(semua) || tahunCadangan
  const perBaris = bacaRekening(baris, { tahun })
  const info = perBaris.info
  const calon = [perBaris.trx]
  const kolom = trxDariKolom(items, { tahun })
  if (kolom?.length) calon.push(kolom)
  const siap = ocr ? calon.map(t => { const k = koreksiSaldo(t, info); terapkanSaranOtomatis(k, info); return k }) : calon
  const trx = siap.reduce((a, b) => (nilai(b, info) > nilai(a, info) ? b : a))
  const rapi = ocr ? betulTanggalMustahil(betulTanggal(lengkapiTerlewat(trx, info), info)) : trx
  return { trx: betulTahun(rapi, info, tahunCadangan), info, baris }
}

// Halaman scan/berbingkai: hasil cepat dipakai dulu. Bila hasilnya belum COCOK, hanya halaman yang punya baris
// putus/tanpa arah (plus halaman sebelumnya, jaga-jaga ada baris terlewat di batas halaman) yang dibaca ulang lebih
// teliti, lalu tiap halaman ditukar bila rantai saldo dan total kop jadi lebih cocok.
const hasilPotongan = items => {
  const { trx, info } = trxDariPotongan(items, { ocr: true })
  const p = periksaRekening(trx, info)
  const halamanPutus = new Set()
  for (const x of [...(p.putus || []), ...(p.tanpaArah || [])]) {
    if (x.page > 0) { halamanPutus.add(x.page); if (x.page > 1) halamanPutus.add(x.page - 1) }
  }
  return { skor: nilai(trx, info) + p.cek.filter(c => c.ok && !c.ragu).length * 5 - (p.lompat?.filter(l => !l.salahBaca).length || 0) * 3, cocok: p.status === 'cocok', halamanPutus }
}
export async function pilihHalaman(halaman, lapor) {
  const pilih = halaman.map(h => h.dasar)
  let terbaik = hasilPotongan(pilih.flat())
  if (terbaik.cocok) return pilih.flat()
  const semuaCalon = halaman.map((h, i) => i).filter(i => halaman[i].bacaSel)
  const ulang = terbaik.halamanPutus.size ? semuaCalon.filter(i => terbaik.halamanPutus.has(i + 1)) : semuaCalon
  if (!ulang.length) return pilih.flat()
  let selesai = 0
  lapor?.(`Membaca ulang 0/${ulang.length} halaman bermasalah…`)
  const sel = await Promise.all(ulang.map(async i => {
    const r = await halaman[i].bacaSel()
    lapor?.(`Membaca ulang ${++selesai}/${ulang.length} halaman bermasalah…`)
    return r
  }))
  ulang.forEach((i, n) => {
    const coba = pilih.map((x, j) => (j === i ? sel[n] : x))
    const h = hasilPotongan(coba.flat())
    if (h.skor > terbaik.skor) { terbaik = h; pilih[i] = sel[n] }
  })
  return pilih.flat()
}

// Pesan gagal baca PDF (pdf.js) dalam bahasa Indonesia; pesan asli pdf.js berbahasa Inggris. `sandi`: kata sandi yang
// sudah diisi (PDF terkunci dengan sandi terisi berarti sandinya salah).
export function pesanGagalPdf(e, { sandi = '' } = {}) {
  const nama = e?.name || ''
  if (nama === 'PasswordException') return sandi ? 'Kata sandi PDF salah: periksa kata sandi lalu klik Baca ulang.' : 'PDF dikunci kata sandi: isi kata sandi lalu klik Baca ulang.'
  if (nama === 'InvalidPDFException') return 'Berkas bukan PDF yang utuh (rusak atau terpotong). Unduh ulang berkasnya.'
  if (nama === 'MissingPDFException') return 'Berkas PDF tidak ditemukan atau kosong.'
  const pesan = String(e?.message || e || '')
  return `Gagal dibaca: ${pesan || 'kesalahan tidak dikenal'}`
}

// Excel (.xlsx) yang rusak atau bukan .xlsx: pesan read-excel-file berbahasa Inggris diganti pesan Indonesia. Hanya
// dipakai untuk galat dari pembaca Excel; pesan galat kita sendiri (sudah berbahasa Indonesia) tidak lewat sini.
export const pesanGagalExcel = () => 'Berkas Excel tidak bisa dibaca (rusak, terkunci kata sandi, atau bukan .xlsx). Buka lalu simpan ulang sebagai .xlsx, kemudian unggah lagi.'
export async function bacaSheetExcel(file, baca) {
  baca ||= (await import('read-excel-file/browser')).default
  try { return await baca(file) } catch (e) { throw new Error(pesanGagalExcel(e), { cause: e }) }
}

// Posisi teks PDF seperti tampil di layar (y naik ke atas, seperti koordinat PDF). Halaman berputar (/Rotate 90, mis.
// ACCOUNT STATEMENT Bank Muamalat CMS) menyimpan teks dalam koordinat sebelum diputar: tanpa ini kolom terbaca sebagai
// baris dan tidak ada transaksi terbaca. viewport: page.getViewport({ scale: 1 }).
export function posisiTampil(it, rotate, viewport) {
  const t = it.transform, h = Math.abs(t[3]) || Math.hypot(t[2], t[3]) || it.height || 8
  if (!rotate || !viewport) return { ...it, x: t[4], y: t[5], h }
  const [a, b, c, d, e, f] = viewport.transform
  const vx = a * t[4] + c * t[5] + e, vy = b * t[4] + d * t[5] + f
  return { ...it, x: vx, y: viewport.height - vy, h }
}

// Hasil baca per berkas disimpan di memori selama tab terbuka (bukan di disk): unggah ulang berkas yang sama
// tidak perlu OCR lagi. "Baca ulang" melewati cache ini (`tanpaCache: true`). Kunci: nama, ukuran, dan waktu ubah berkas.
const cacheBaca = new Map()
const kunciBerkas = f => `${f.name}|${f.size}|${f.lastModified}`

async function bacaPdf(file, { sandi, lapor, kemajuan }) {
  const pdfjs = await import('pdfjs-dist')
  pdfjs.GlobalWorkerOptions.workerSrc = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()), password: sandi || undefined }).promise
  let ocr = 0, selesai = 0
  kemajuan?.(0, doc.numPages)
  // Halaman dibaca bersamaan; jumlah yang berjalan sekaligus dibatasi kolam pekerja OCR (ocr.js).
  const halaman = await Promise.all(Array.from({ length: doc.numPages }, async (_, k) => {
    const p = k + 1, page = await doc.getPage(p)
    const c = await page.getTextContent()
    const ada = c.items.filter(it => String(it.str || '').trim()).map(it => posisiTampil(it, page.rotate, page.getViewport({ scale: 1 })))
    // Halaman ber-teks sungguhan punya ratusan huruf/angka; PDF scan kadang membawa lapisan teks acak yang pendek.
    const huruf = ada.reduce((n, it) => n + (String(it.str).match(/[A-Za-z0-9]/g) || []).length, 0)
    if (huruf >= 200) { kemajuan?.(++selesai, doc.numPages); return { dasar: ada.map(it => ({ str: it.str, x: it.x, y: it.y, w: it.width, h: it.h, page: p })) } }
    // Halaman tanpa teks (hasil scan / gambar): OCR. Kanvas dibuat di dalam giliran pekerja supaya memori tidak
    // menumpuk untuk dokumen yang banyak halamannya.
    const { kataKanvas, kanvasHalaman } = await import('./ocr.js')
    ocr++
    const bacaHal = (teliti, kontras = false) => kataKanvas(async () => kanvasHalaman(page), { page: p, lapor, teliti, kontras })
    const kata = await bacaHal(null)
    lapor?.(`OCR ${++selesai}/${doc.numPages} halaman…`); kemajuan?.(selesai, doc.numPages)
    return { dasar: kata, bacaSel: kata.kolomAngka ? () => bacaHal(kata.kolomAngka) : () => bacaHal(null, true) }
  }))
  const items = halaman.some(h => h.bacaSel) ? await pilihHalaman(halaman, lapor) : halaman.flatMap(h => h.dasar)
  return { ...trxDariPotongan(items, { ocr: ocr > 0, tahunCadangan: tebakTahun(file.name) }), ocr, halaman: doc.numPages }
}

async function bacaGambar(file, { lapor, kemajuan }) {
  kemajuan?.(0, 1)
  const { kataKanvas, kanvasGambar } = await import('./ocr.js')
  lapor?.('OCR gambar…')
  const bacaHal = (teliti, kontras = false) => kataKanvas(() => kanvasGambar(file), { page: 1, lapor, teliti, kontras })
  const kata = await bacaHal(null)
  kemajuan?.(1, 1)
  const items = await pilihHalaman([{ dasar: kata, bacaSel: kata.kolomAngka ? () => bacaHal(kata.kolomAngka) : () => bacaHal(null, true) }], lapor)
  return { ...trxDariPotongan(items, { ocr: true, tahunCadangan: tebakTahun(file.name) }), ocr: 1, halaman: 1 }
}

async function bacaTabel(file) {
  let lembar
  if (/\.xlsx$/i.test(file.name)) {
    const { default: bacaSemua } = await import('read-excel-file/browser')
    lembar = (await bacaSemua(file)).map(s => s.data.map(r => r.map(v => v ?? '')))
  } else {
    const teks = await file.text()
    lembar = [bacaCsv(teks)]
    // Berkas teks yang bukan tabel (mutasi salinan PDF/internet banking, kolom dipisah spasi): dibaca per baris
    // seperti teks e-statement.
    if (/\.txt$/i.test(file.name) && !lembar.flatMap(rows => trxDariTabel(rows, { tahun: tebakTahun(teks) })).length) {
      const baris = teks.split(/\r?\n/).map(t => t.replace(/\t/g, '  ')).filter(t => t.trim())
      const r = bacaRekening(baris, { tahun: tebakTahun(teks) })
      return { trx: r.trx, info: r.info, baris, ocr: 0 }
    }
  }
  // Semua sheet yang punya tabel mutasi digabung (mis. satu sheet per bulan).
  const teksAwal = lembar.flatMap(rows => rows.slice(0, 15).map(r => r.join(' '))).join('\n')
  const tahun = tebakTahun(teksAwal)
  const trx = lembar.flatMap(rows => trxDariTabel(rows, { tahun }))
  const kop = lembar[0]?.map(r => r.join(' ')) || []
  return { trx, info: {}, baris: kop, ocr: 0 }
}

// Berkas → { bank, rekening, trx, info, ocr (jumlah halaman OCR), koreksi (jumlah angka dikoreksi dari saldo) }.
// `kemajuan(selesai, total)`: jumlah halaman yang sudah dibaca, untuk bilah kemajuan dan perkiraan sisa waktu.
export async function bacaBerkasRekening(file, { sandi = '', lapor, kemajuan, tanpaCache = false } = {}) {
  const pdf = /\.pdf$/i.test(file.name) || file.type === 'application/pdf', gambar = GAMBAR.test(file.name) || String(file.type).startsWith('image/')
  const kunci = (pdf || gambar) && kunciBerkas(file)
  let r = !tanpaCache && kunci && cacheBaca.has(kunci) ? structuredClone(cacheBaca.get(kunci)) : null
  if (!r) {
    r = pdf ? await bacaPdf(file, { sandi, lapor, kemajuan }) : gambar ? await bacaGambar(file, { lapor, kemajuan }) : await bacaTabel(file)
    if (kunci && r.ocr) cacheBaca.set(kunci, structuredClone(r))
  }
  const kop = kopTeks(r.baris)
  const namaBerkas = file.name.toUpperCase().replace(/[_.-]/g, ' ')
  // Kopra by Mandiri tidak menyebut bank di kop, hanya di kaki halaman ("koprabymandiri.com").
  const kopra = (r.baris || []).some(x => /KOPRA\s*BY\s*MANDIRI/i.test(typeof x === 'string' ? x : x.text)) ? 'MANDIRI' : ''
  return { bank: deteksiBank(kop) || kopra || deteksiBank(namaBerkas), rekening: nomorRekening(kop) || nomorRekening(file.name),
    trx: r.trx, info: r.info, ocr: r.ocr || 0, koreksi: r.trx.filter(t => t.koreksi).length }
}
