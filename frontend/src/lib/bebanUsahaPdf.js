// Generator PDF & ZIP untuk tab Beban Usaha (11 format dokumen internal lintas KAP + ekstraksi warna kop surat).
// Semua berjalan 100% di browser (jsPDF + fflate), tidak mengirim data ke server.
import { jsPDF } from 'jspdf'
import { zipSync } from 'fflate'
import { FORMAT_BEBAN, bulanDariTgl, kategoriPos, terbilang, tanggalPanjang } from './bebanUsaha.js'

const ROMAWI = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII']
const rp = v => `Rp ${Math.round(Number(v) || 0).toLocaleString('id-ID')}`
const rpStrip = v => (Math.round(Number(v) || 0) === 0 ? 'Rp -' : rp(v))
const kapitalAwal = s => { const t = String(s || '').trim(); return t ? t[0].toUpperCase() + t.slice(1) : '' }

export function hexKeRgb(hex, cadangan = [15, 92, 53]) {
  const m = String(hex || '').trim().match(/^#?([0-9a-f]{6})$/i)
  if (!m) return cadangan
  const n = parseInt(m[1], 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

export function rgbKeHex([r, g, b]) {
  return '#' + [r, g, b].map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')
}

export function campurPutih(rgb, p = 0.88) {
  return rgb.map(v => Math.round(v + (255 - v) * p))
}

// Ekstrak warna dominan dari dataUrl gambar kop surat (abaikan putih, abu, dan hitam pekat).
export async function ekstrakWarnaKop(dataUrl) {
  if (typeof document === 'undefined' || typeof Image === 'undefined' || !dataUrl) return null
  return new Promise(resolve => {
    const img = new Image()
    img.onload = () => {
      try {
        const w = 96, h = Math.max(16, Math.round((img.height / Math.max(1, img.width)) * w))
        const c = document.createElement('canvas')
        c.width = w; c.height = h
        const ctx = c.getContext('2d')
        ctx.drawImage(img, 0, 0, w, h)
        const d = ctx.getImageData(0, 0, w, h).data
        const bucket = new Map()
        for (let i = 0; i < d.length; i += 4) {
          if (d[i + 3] < 180) continue
          const r = d[i], g = d[i + 1], b = d[i + 2]
          const max = Math.max(r, g, b), min = Math.min(r, g, b)
          const sat = max ? (max - min) / max : 0
          if (max > 240 && min > 225) continue // putih / abu sangat muda
          if (max < 25) continue // hitam pekat
          if (sat < 0.18) continue // abu-abu
          // Kuantisasi 16-level per kanal
          const k = `${r >> 4},${g >> 4},${b >> 4}`
          const cur = bucket.get(k) || { n: 0, r: 0, g: 0, b: 0 }
          cur.n++; cur.r += r; cur.g += g; cur.b += b
          bucket.set(k, cur)
        }
        const urut = [...bucket.values()].sort((a, b) => b.n - a.n)
        if (!urut.length) return resolve(null)
        const utamaRgb = [urut[0].r / urut[0].n, urut[0].g / urut[0].n, urut[0].b / urut[0].n]
        // Gelapkan sedikit bila terlalu terang agar teks putih di header terbaca jelas
        const lum = (utamaRgb[0] * 299 + utamaRgb[1] * 587 + utamaRgb[2] * 114) / 1000
        const finalRgb = lum > 155 ? utamaRgb.map(v => v * 0.68) : utamaRgb
        const tintRgb = campurPutih(finalRgb, 0.88)
        resolve({ utama: rgbKeHex(finalRgb), warna2: rgbKeHex(tintRgb), gayaKop: img.width / Math.max(1, img.height) > 3.2 ? 'banner' : 'logo' })
      } catch {
        resolve(null)
      }
    }
    img.onerror = () => resolve(null)
    img.src = dataUrl
  })
}

// Potong otomatis kop (bagian atas) dan footer (bagian bawah) bila gambar/PDF yang diunggah adalah 1 halaman penuh A4/Letter.
function potongKopDanFooter(canvas) {
  const w = canvas.width, h = canvas.height
  if (!w || !h || h / w <= 0.7) {
    return { kop: { dataUrl: canvas.toDataURL('image/png'), w, h, format: 'PNG' }, footer: null }
  }
  const ctx = canvas.getContext('2d')
  const d = ctx.getImageData(0, 0, w, h).data
  // Hitung apakah baris y punya piksel bukan putih (minimal 0.4% lebar baris)
  const ambang = Math.max(3, Math.floor(w * 0.004))
  const adaIsi = y => {
    let n = 0, off = y * w * 4
    for (let x = 0; x < w; x += 2) {
      const i = off + x * 4
      if (d[i + 3] > 30 && (d[i] < 245 || d[i + 1] < 245 || d[i + 2] < 245)) {
        if (++n >= ambang) return true
      }
    }
    return false
  }
  const potong = (y0, y1) => {
    const ch = Math.max(1, y1 - y0 + 1)
    const c2 = document.createElement('canvas')
    c2.width = w; c2.height = ch
    c2.getContext('2d').drawImage(canvas, 0, y0, w, ch, 0, 0, w, ch)
    return { dataUrl: c2.toDataURL('image/png'), w, h: ch, format: 'PNG', dariHalaman: true }
  }
  // Cari pita kop di 35% atas halaman (berhenti saat ketemu celah putih >= 2.5% tinggi)
  const batasAtas = Math.floor(h * 0.35), celahMin = Math.max(10, Math.floor(h * 0.025))
  let kTop = -1, kBot = -1, putih = 0
  for (let y = 0; y < batasAtas; y++) {
    if (adaIsi(y)) {
      if (kTop < 0) kTop = y
      kBot = y; putih = 0
    } else if (kTop >= 0 && ++putih >= celahMin) break
  }
  // Cari pita footer di 25% bawah halaman (scan dari bawah ke atas)
  const batasBawah = Math.floor(h * 0.75)
  let fTop = -1, fBot = -1
  putih = 0
  for (let y = h - 1; y >= batasBawah; y--) {
    if (adaIsi(y)) {
      if (fBot < 0) fBot = y
      fTop = y; putih = 0
    } else if (fBot >= 0 && ++putih >= celahMin) break
  }
  const pad = Math.max(4, Math.floor(h * 0.006))
  const kop = kTop >= 0 ? potong(Math.max(0, kTop - pad), Math.min(h - 1, kBot + pad)) : { dataUrl: canvas.toDataURL('image/png'), w, h, format: 'PNG' }
  const footer = fTop >= 0 && fBot > fTop + 4 ? potong(Math.max(batasBawah, fTop - pad), Math.min(h - 1, fBot + pad)) : null
  return { kop, footer }
}

// Baca berkas gambar (PNG/JPG/WEBP) atau halaman 1 PDF kop surat.
// Bila berkas berupa 1 halaman penuh (A4/Letter), kop atas dan footer bawah dipotong otomatis agar pas lebar halaman.
export async function bacaGambarKop(file, { potongHalaman = true } = {}) {
  if (!file) return null
  let canvas
  if (/\.pdf$/i.test(file.name) || file.type === 'application/pdf') {
    const pdfjs = await import('pdfjs-dist')
    pdfjs.GlobalWorkerOptions.workerSrc = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default
    const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise
    const page = await doc.getPage(1)
    const vp = page.getViewport({ scale: 2.0 })
    canvas = document.createElement('canvas')
    canvas.width = vp.width; canvas.height = vp.height
    await page.render({ canvasContext: canvas.getContext('2d'), viewport: vp }).promise
  } else {
    const dataUrl = await new Promise((res, rej) => {
      const fr = new FileReader()
      fr.onload = () => res(fr.result)
      fr.onerror = rej
      fr.readAsDataURL(file)
    })
    const img = await new Promise((res, rej) => {
      const el = new Image()
      el.onload = () => res(el)
      el.onerror = rej
      el.src = dataUrl
    })
    if (!potongHalaman || img.height / Math.max(1, img.width) <= 0.7) {
      const format = /^data:image\/png/i.test(dataUrl) ? 'PNG' : 'JPEG'
      return { kop: { dataUrl, w: img.width, h: img.height, format }, footer: null }
    }
    canvas = document.createElement('canvas')
    canvas.width = img.width; canvas.height = img.height
    canvas.getContext('2d').drawImage(img, 0, 0)
  }
  return potongHalaman ? potongKopDanFooter(canvas) : { kop: { dataUrl: canvas.toDataURL('image/png'), w: canvas.width, h: canvas.height, format: 'PNG' }, footer: null }
}

// Gambar kop surat di atas halaman dan footer di bawah halaman; mengembalikan y awal isi halaman.
function gambarKopFooter(doc, { kop, footer, namaPt, alamatPt, formatId, utamaRgb, font }) {
  const pw = 210, ph = 297, m = 16
  let y = 14
  if (kop?.dataUrl) {
    const rasio = kop.h / Math.max(1, kop.w)
    if (kop.dariHalaman) {
      // Berkas kop berasal dari 1 halaman penuh A4: margin kiri-kanan asli sudah ada di gambar,
      // jadi pasang penuh selebar A4 (210 mm) agar ukuran & posisinya 1:1 dengan kop surat asli.
      let w = pw, h = w * rasio
      if (h > 45) { h = 45; w = h / rasio }
      try { doc.addImage(kop.dataUrl, kop.format || 'PNG', (pw - w) / 2, 4, w, h) } catch {}
      y = 4 + h + 5
    } else {
      const isBanner = rasio < 0.32
      const maksW = isBanner ? pw - 16 : pw - 2 * m
      let w = maksW, h = w * rasio
      if (h > 40) { h = 40; w = h / rasio }
      const x = isBanner || formatId === 'sinar-cahaya' ? (pw - w) / 2 : m
      try { doc.addImage(kop.dataUrl, kop.format || 'PNG', x, 8, w, h) } catch {}
      y = 8 + h + 6
    }
  } else {
    // Tanpa gambar kop: biarkan ruang kosong di atas (~34 mm) agar bisa ditempel kop surat manual.
    y = 34
  }
  if (footer?.dataUrl) {
    const rasio = footer.h / Math.max(1, footer.w)
    const maksW = footer.dariHalaman ? pw : (rasio < 0.25 ? pw - 16 : pw - 2 * m)
    let w = maksW, h = w * rasio
    if (h > 28) { h = 28; w = h / rasio }
    try { doc.addImage(footer.dataUrl, footer.format || 'PNG', (pw - w) / 2, ph - h - 4, w, h) } catch {}
  }
  return y
}

function judulJenis(jenis) {
  switch (jenis) {
    case 'slip-gaji': return 'SLIP GAJI KARYAWAN'
    case 'pengajuan-reimburse': return 'FORM PENGAJUAN REIMBURSEMENT'
    case 'spd': return 'SURAT PERJALANAN DINAS (SPD)'
    case 'fee-agen': return 'SURAT PERNYATAAN PEMBAYARAN FEE AGEN'
    case 'rekap-periode': return 'REKAP PENGELUARAN BEBAN USAHA'
    case 'bkk': return 'BUKTI KAS / BANK KELUAR'
    default: return 'FORM REIMBURSEMENT'
  }
}

function nomorDokumen(jenis, urut, tgl, kodePt = 'PT') {
  const b = bulanDariTgl(tgl)
  const rom = b ? (ROMAWI[b.bulan - 1] || 'I') : 'I'
  const bln2 = b ? String(b.bulan).padStart(2, '0') : '01'
  const thn = b ? String(b.tahun) : String(new Date().getFullYear())
  const n3 = String(urut).padStart(3, '0')
  const kp = (kodePt || 'PT').replace(/[^A-Z0-9]/gi, '').slice(0, 4).toUpperCase() || 'PT'
  if (jenis === 'bkk') return `BKK/${thn}/${bln2}/${n3}`
  if (jenis === 'spd') return `${n3}/SPD/${rom}/${thn}`
  if (jenis === 'fee-agen') return `${n3}/FEE/${rom}/${thn}`
  return `${kp}/${bln2}/${thn}/${n3}`
}

function gambarTtd(doc, y, { jenis, formatId, kota, tglPanjang, pemohon, jabPemohon, direktur, jabDirektur, font }) {
  const pw = 210, m = 16
  let yStart = Math.max(y + 10, 185)
  if (yStart > 238) {
    doc.addPage()
    yStart = 28
  }
  const tglLabel = `${kota || 'Jakarta'}, ${tglPanjang}`
  const nmPem = String(pemohon || '').trim(), jbPem = String(jabPemohon || 'Staf Admin').trim()
  const nmDir = String(direktur || '').trim(), jbDir = String(jabDirektur || 'Direktur Utama').trim()
  const tampilPem = nmPem || '( ........................... )'
  const tampilDir = nmDir || '( ........................... )'
  const subPem = nmPem && nmPem.toLowerCase() === jbPem.toLowerCase() ? '' : jbPem
  const subDir = nmDir && nmDir.toLowerCase() === jbDir.toLowerCase() ? '' : jbDir
  doc.setFont(font, 'normal'); doc.setFontSize(9.5); doc.setTextColor(30, 30, 30)

  if (formatId === 'voucher' || formatId === 'mono-akuntansi') {
    // 3 kolom berkotak: Dibuat oleh | Diperiksa oleh | Disetujui oleh
    const colW = (pw - 2 * m) / 3
    const cols = [
      ['Dibuat oleh,', jenis === 'slip-gaji' ? '' : tampilPem, jenis === 'slip-gaji' ? 'HR / Payroll' : subPem],
      ['Diperiksa oleh,', '', 'Keuangan / Accounting'],
      ['Disetujui oleh,', tampilDir, subDir],
    ]
    doc.text(tglLabel, pw - m, yStart - 4, { align: 'right' })
    doc.setDrawColor(140, 140, 140); doc.setLineWidth(0.3)
    cols.forEach(([hd, nm, jb], i) => {
      const x = m + i * colW
      doc.rect(x, yStart, colW, 30)
      doc.setFont(font, 'normal'); doc.setFontSize(8.5)
      doc.text(hd, x + colW / 2, yStart + 5, { align: 'center' })
      doc.setFont(font, 'bold'); doc.setFontSize(9)
      if (nm) doc.text(nm, x + colW / 2, yStart + 23, { align: 'center' })
      doc.setFont(font, 'normal'); doc.setFontSize(8)
      if (jb) doc.text(jb, x + colW / 2, yStart + 28, { align: 'center' })
    })
    return
  }

  const satuTtd = jenis === 'slip-gaji'
  if (satuTtd || formatId === 'sinar-cahaya' || formatId === 'wardah' || formatId === 'serif-dua-garis') {
    const cx = formatId === 'sinar-cahaya' || formatId === 'wardah' || formatId === 'serif-dua-garis' ? pw / 2 : 148
    doc.text(tglLabel, cx, yStart, { align: 'center' })
    doc.text('Mengetahui & Menyetujui,', cx, yStart + 5.5, { align: 'center' })
    doc.setFont(font, 'bold')
    doc.text(tampilDir, cx, yStart + 25, { align: 'center' })
    doc.setFont(font, 'normal'); doc.setFontSize(8.5)
    if (subDir) doc.text(subDir, cx, yStart + 30, { align: 'center' })
    return
  }

  // 2 kolom: Kiri (Pemohon / Penerima), Kanan (Direktur / Mengetahui)
  const xL = 52, xR = 152
  doc.text(tglLabel, xR, yStart, { align: 'center' })
  doc.text(formatId === 'catur' ? 'Penerima,' : 'Diajukan oleh,', xL, yStart + 6, { align: 'center' })
  doc.text('Mengetahui & Menyetujui,', xR, yStart + 6, { align: 'center' })
  doc.setFont(font, 'bold')
  doc.text(tampilPem, xL, yStart + 26, { align: 'center' })
  doc.text(tampilDir, xR, yStart + 26, { align: 'center' })
  doc.setFont(font, 'normal'); doc.setFontSize(8.5)
  if (subPem) doc.text(subPem, xL, yStart + 31, { align: 'center' })
  if (subDir) doc.text(subDir, xR, yStart + 31, { align: 'center' })
}

// Render satu halaman transaksi untuk 11 variasi format (berbeda font, ukuran, margin, dan gaya tabel).
function gambarHalamanTransaksi(doc, item, {
  urut, jenis, namaPos, formatId, utamaRgb, warna2Rgb, font, ukuran = 9.5,
  kop, footer, namaPt, alamatPt, kota, pemohon, jabPemohon, direktur, jabDirektur, kodePt,
}) {
  const pw = 210
  const m = formatId === 'wardah' ? 22 : formatId === 'catur' ? 20 : formatId === 'noorhana' ? 14 : 16
  const cw = pw - 2 * m
  const fs = ukuran
  const b = bulanDariTgl(item.tgl)
  const periode = b ? `${b.nama.toUpperCase()} ${b.tahun}` : ''
  const tglPanjang = tanggalPanjang(item.tgl)
  const nomor = nomorDokumen(jenis, urut, item.tgl, kodePt)
  const judul = judulJenis(jenis)
  const kat = kategoriPos(namaPos)
  const tintRgb = campurPutih(utamaRgb, 0.9)
  const terb = kapitalAwal(terbilang(item.nominal))

  // Aksen tepi khusus format tertentu
  if (formatId === 'voucher' || formatId === 'mono-akuntansi') {
    doc.setDrawColor(...utamaRgb); doc.setLineWidth(0.8)
    doc.rect(10, 8, pw - 20, 281)
    doc.setLineWidth(0.25)
    doc.rect(11.5, 9.5, pw - 23, 278)
  } else if (formatId === 'charis' || formatId === 'emerald-ringkas') {
    // Bilah warna tipis di sisi kiri halaman
    doc.setFillColor(...utamaRgb)
    doc.rect(0, 0, formatId === 'emerald-ringkas' ? 3.5 : 5, 297, 'F')
  } else if (formatId === 'maroon-korporat' || formatId === 'serif-dua-garis') {
    // Garis ganda elegan di tepi atas & bawah halaman
    doc.setDrawColor(...utamaRgb); doc.setLineWidth(0.9)
    doc.line(m, 9, pw - m, 9); doc.line(m, 288, pw - m, 288)
    doc.setLineWidth(0.25)
    doc.line(m, 10.4, pw - m, 10.4); doc.line(m, 286.6, pw - m, 286.6)
  }

  let y = gambarKopFooter(doc, { kop, footer, namaPt, alamatPt, formatId, utamaRgb, font })

  // --- HEADER JUDUL BERBEDA PER FORMAT ---
  if (formatId === 'fadilah' || formatId === 'slate-minimalis') {
    doc.setDrawColor(...utamaRgb); doc.setLineWidth(0.9)
    doc.line(m, y, pw - m, y)
    doc.setFillColor(...tintRgb); doc.rect(pw - m - 64, y + 0.5, 64, 11, 'F')
    doc.setFont(font, 'bold'); doc.setFontSize(12.5); doc.setTextColor(...utamaRgb)
    doc.text(judul, m + 1, y + 7.5)
    doc.setFont(font, 'bold'); doc.setFontSize(8.5); doc.setTextColor(40, 40, 40)
    doc.text(`PERIODE : ${periode}`, pw - m - 3, y + 7.2, { align: 'right' })
    doc.setLineWidth(0.5); doc.line(m, y + 12, pw - m, y + 12)
    y += 17
  } else if (formatId === 'noorhana' || formatId === 'teal-hr') {
    doc.setDrawColor(...utamaRgb); doc.setLineWidth(0.5)
    doc.rect(pw - m - 46, y - 1, 46, 9)
    doc.setFont(font, 'bold'); doc.setFontSize(8.5); doc.setTextColor(...utamaRgb)
    doc.text(jenis === 'slip-gaji' ? 'SLIP GAJI' : 'BUKTI BEBAN', pw - m - 23, y + 4.8, { align: 'center' })
    doc.setFont(font, 'bold'); doc.setFontSize(12); doc.setTextColor(30, 30, 30)
    doc.text(judul, m, y + 5)
    doc.setDrawColor(190, 190, 190); doc.line(m, y + 10, pw - m, y + 10)
    y += 15
  } else if (formatId === 'charis' || formatId === 'emerald-ringkas') {
    doc.setFillColor(...utamaRgb); doc.rect(m, y, 2.2, 12, 'F')
    doc.setFont(font, 'bold'); doc.setFontSize(16); doc.setTextColor(...utamaRgb)
    doc.text(judul, m + 5, y + 5.5)
    doc.setFont(font, 'normal'); doc.setFontSize(9.5); doc.setTextColor(80, 80, 80)
    doc.text(`Periode ${periode}`, m + 5, y + 11)
    y += 17
  } else if (formatId === 'navy-eksekutif') {
    doc.setFillColor(...utamaRgb); doc.rect(m, y, cw, 14, 'F')
    doc.setFont(font, 'bold'); doc.setFontSize(13); doc.setTextColor(255, 255, 255)
    doc.text(judul, m + 5, y + 9.2)
    doc.setFont(font, 'normal'); doc.setFontSize(8.5)
    doc.text(`Periode ${periode}  ·  ${nomor}`, pw - m - 5, y + 9.2, { align: 'right' })
    y += 19
  } else if (formatId === 'wardah' || formatId === 'bintang-madani' || formatId === 'serif-dua-garis' || formatId === 'indigo-audit') {
    doc.setFont(font, 'bold'); doc.setFontSize(formatId === 'wardah' || formatId === 'serif-dua-garis' ? 15 : 13.5); doc.setTextColor(25, 25, 25)
    doc.text(judul, pw / 2, y + 4, { align: 'center' })
    const tw = doc.getTextWidth(judul)
    doc.setDrawColor(35, 35, 35); doc.setLineWidth(0.45)
    doc.line((pw - tw) / 2, y + 5.5, (pw + tw) / 2, y + 5.5)
    if (formatId === 'serif-dua-garis') {
      doc.setLineWidth(0.2); doc.line((pw - tw) / 2, y + 6.7, (pw + tw) / 2, y + 6.7)
    }
    doc.setFont(font, 'normal'); doc.setFontSize(fs - 0.5); doc.setTextColor(70, 70, 70)
    doc.text(`Nomor: ${nomor}   |   Tanggal: ${tglPanjang}`, pw / 2, y + 11.5, { align: 'center' })
    y += 17
  } else if (formatId === 'sinar-cahaya') {
    doc.setFont(font, 'bold'); doc.setFontSize(13); doc.setTextColor(15, 15, 15)
    doc.text(judul, pw / 2, y + 4, { align: 'center' })
    doc.setDrawColor(20, 20, 20); doc.setLineWidth(0.6); doc.line(m, y + 7, pw - m, y + 7)
    y += 13
  } else if (formatId === 'voucher' || formatId === 'mono-akuntansi') {
    doc.setFillColor(...tintRgb); doc.setDrawColor(...utamaRgb); doc.setLineWidth(0.5)
    doc.rect(m, y, cw, 13, 'FD')
    doc.setFont(font, 'bold'); doc.setFontSize(12); doc.setTextColor(...utamaRgb)
    doc.text(judul, m + 4, y + 8.5)
    doc.setFont(font, 'normal'); doc.setFontSize(8.5); doc.setTextColor(30, 30, 30)
    doc.text(`NO: ${nomor}`, pw - m - 4, y + 5.5, { align: 'right' })
    doc.text(`TGL: ${tglPanjang}`, pw - m - 4, y + 10.5, { align: 'right' })
    y += 18
  } else {
    doc.setFont(font, 'bold'); doc.setFontSize(formatId === 'catur' || formatId === 'amber-hangat' ? 14 : 13.5); doc.setTextColor(...utamaRgb)
    doc.text(judul, pw / 2, y + 4, { align: 'center' })
    doc.setFont(font, 'bold'); doc.setFontSize(fs); doc.setTextColor(60, 60, 60)
    doc.text(`PERIODE : ${periode}`, pw / 2, y + 10, { align: 'center' })
    y += 16
  }

  // --- BLOK IDENTITAS / META ---
  doc.setFont(font, 'normal'); doc.setFontSize(fs); doc.setTextColor(30, 30, 30)
  if (formatId === 'fadilah' || formatId === 'slate-minimalis' || formatId === 'navy-eksekutif') {
    doc.setFillColor(...tintRgb); doc.setDrawColor(180, 195, 190); doc.setLineWidth(0.3)
    doc.rect(m, y, cw, 16, 'FD')
    doc.setFont(font, 'bold')
    if (jenis === 'slip-gaji') {
      doc.text('Keterangan', m + 3, y + 6)
      doc.text('Periode', m + 3, y + 12)
      doc.text('No. Dokumen', m + cw / 2 + 4, y + 6)
      doc.text('Tanggal', m + cw / 2 + 4, y + 12)
      doc.setFont(font, 'normal')
      doc.text(': Rekap Gaji Seluruh Karyawan', m + 28, y + 6)
      doc.text(`: ${periode}`, m + 28, y + 12)
      doc.text(`: ${nomor}`, m + cw / 2 + 30, y + 6)
      doc.text(`: ${tglPanjang}`, m + cw / 2 + 30, y + 12)
    } else {
      doc.text('Nama Pemohon', m + 3, y + 6)
      doc.text('Jabatan', m + 3, y + 12)
      doc.text('No. Dokumen', m + cw / 2 + 4, y + 6)
      doc.text('Tanggal', m + cw / 2 + 4, y + 12)
      doc.setFont(font, 'normal')
      doc.text(`: ${pemohon || '-'}`, m + 35, y + 6)
      doc.text(`: ${jabPemohon || 'Staf Admin'}`, m + 35, y + 12)
      doc.text(`: ${nomor}`, m + cw / 2 + 30, y + 6)
      doc.text(`: ${tglPanjang}`, m + cw / 2 + 30, y + 12)
    }
    y += 22
  } else if (formatId === 'bintang-madani' || formatId === 'indigo-audit') {
    doc.setFont(font, 'bold'); doc.setTextColor(...utamaRgb)
    doc.text(jenis === 'slip-gaji' ? 'I. KETERANGAN PAYROLL' : 'I. DASAR PENGELUARAN', m, y); y += 5
    doc.setFont(font, 'normal'); doc.setTextColor(40, 40, 40)
    const teksDasar = jenis === 'slip-gaji'
      ? `Pembayaran gaji dan tunjangan seluruh karyawan perusahaan untuk periode ${periode}.`
      : `Pengeluaran ${namaPos} untuk mendukung kegiatan operasional perusahaan periode ${periode}.`
    doc.text(teksDasar, m, y, { maxWidth: cw })
    y += 9
    doc.setFont(font, 'bold'); doc.setTextColor(...utamaRgb)
    doc.text(jenis === 'slip-gaji' ? 'II. REKAP PAYROLL' : 'II. IDENTITAS PENGAJUAN', m, y); y += 5.5
    doc.setFont(font, 'normal'); doc.setTextColor(30, 30, 30)
    if (jenis === 'slip-gaji') {
      doc.text('Cakupan          : Rekap Gaji Seluruh Karyawan', m, y); y += 5.5
    } else {
      doc.text(`Nama / Jabatan   : ${pemohon || '-'} (${jabPemohon || 'Staf Admin'})`, m, y); y += 5.5
    }
    doc.text(`Tanggal / No.    : ${tglPanjang}  ·  ${nomor}`, m, y); y += 9
    doc.setFont(font, 'bold'); doc.setTextColor(...utamaRgb)
    doc.text(jenis === 'slip-gaji' ? 'III. RINCIAN GAJI' : 'III. RINCIAN BIAYA', m, y); y += 4.5
  } else if (formatId === 'wardah' || formatId === 'serif-dua-garis') {
    if (jenis === 'slip-gaji') {
      doc.text(`Periode Gaji    : ${periode}`, m, y); y += 6
      doc.text('Cakupan          : Rekap Gaji Seluruh Karyawan', m, y); y += 6
      doc.text(`Tanggal Bayar : ${tglPanjang}`, m, y); y += 9
    } else {
      doc.text(`Tanggal Pengajuan   : ${tglPanjang}`, m, y); y += 6
      doc.text(`Nama / Jabatan       : ${pemohon || '-'} (${jabPemohon || 'Staf Admin'})`, m, y); y += 6
      doc.text(`Pos Beban                 : ${namaPos}`, m, y); y += 9
    }
  } else if (jenis !== 'slip-gaji') {
    const barisMeta = [
      ['Nama Pemohon', pemohon || '-', 'Nomor', nomor],
      ['Jabatan', jabPemohon || 'Staf Admin', 'Tanggal', tglPanjang],
    ]
    for (const [k1, v1, k2, v2] of barisMeta) {
      doc.setFont(font, 'bold'); doc.text(k1, m, y); doc.setFont(font, 'normal'); doc.text(`: ${v1}`, m + 33, y)
      doc.setFont(font, 'bold'); doc.text(k2, m + cw * 0.56, y); doc.setFont(font, 'normal'); doc.text(`: ${v2}`, m + cw * 0.56 + 20, y)
      y += 5.8
    }
    y += 4
  } else {
    doc.setFont(font, 'bold'); doc.setTextColor(...utamaRgb)
    doc.text('Rekap Gaji Seluruh Karyawan', m, y)
    doc.setFont(font, 'normal'); doc.setTextColor(60, 60, 60)
    doc.text(`${nomor}  ·  ${tglPanjang}`, pw - m, y, { align: 'right' })
    y += 7
  }

  // --- TABEL RINCIAN (BERBEDA GAYA PER FORMAT) ---
  const rincian = item.items?.length
    ? item.items.map((it, i) => ({ no: String(i + 1), tgl: tglPanjang, ket: `${it.nama}${it.qty ? ` (${it.qty} ${it.satuan || 'unit'})` : ''}`, nominal: it.total ?? (it.qty || 1) * (it.harga || 0) }))
    : [{ no: '1', tgl: tglPanjang, ket: jenis === 'slip-gaji' ? 'Gaji Pokok' : (item.ket || namaPos), nominal: item.nominal }]

  const mono = formatId === 'sinar-cahaya' || formatId === 'catur' || formatId === 'wardah' || formatId === 'serif-dua-garis' || formatId === 'mono-akuntansi'
  if (formatId === 'noorhana' || formatId === 'teal-hr') {
    // 2 kolom berdampingan untuk Slip Gaji maupun Reimbursement
    const half = cw / 2 - 3
    doc.setFont(font, 'bold'); doc.setFontSize(fs); doc.setTextColor(...utamaRgb)
    doc.text(jenis === 'slip-gaji' ? 'PENERIMAAN' : 'RINCIAN PENGELUARAN', m, y + 4)
    doc.text(jenis === 'slip-gaji' ? 'POTONGAN' : 'KETERANGAN / POTONGAN', m + half + 6, y + 4)
    doc.setDrawColor(...utamaRgb); doc.setLineWidth(0.5)
    doc.line(m, y + 6, m + half, y + 6); doc.line(m + half + 6, y + 6, pw - m, y + 6)
    y += 11
    doc.setFont(font, 'normal'); doc.setFontSize(fs); doc.setTextColor(30, 30, 30)
    const kiri = jenis === 'slip-gaji'
      ? [['Gaji Pokok', item.nominal], ['Tunjangan & Lembur', 0]]
      : rincian.map(x => [x.ket, x.nominal])
    const kanan = jenis === 'slip-gaji'
      ? [['Potongan Lain-lain', 0], ['PPh 21 / BPJS', 0]]
      : [['Potongan / Koreksi', 0], ['Kategori: ' + kat, 0]]
    const nRow = Math.max(kiri.length, kanan.length)
    for (let idx = 0; idx < nRow; idx++) {
      if (idx % 2 === 0) { doc.setFillColor(244, 247, 248); doc.rect(m, y - 4, half, 7, 'F'); doc.rect(m + half + 6, y - 4, half, 7, 'F') }
      if (kiri[idx]) { doc.text(String(kiri[idx][0]).slice(0, 28), m + 2, y); doc.text(rpStrip(kiri[idx][1]), m + half - 2, y, { align: 'right' }) }
      if (kanan[idx]) { doc.text(String(kanan[idx][0]).slice(0, 28), m + half + 8, y); doc.text(rpStrip(kanan[idx][1]), pw - m - 2, y, { align: 'right' }) }
      y += 7.5
    }
    doc.setDrawColor(160, 160, 160); doc.setLineWidth(0.35)
    doc.line(m, y - 1, m + half, y - 1); doc.line(m + half + 6, y - 1, pw - m, y - 1)
    doc.setFont(font, 'bold')
    doc.text('TOTAL', m + 2, y + 4); doc.text(rp(item.nominal), m + half - 2, y + 4, { align: 'right' })
    doc.text('TOTAL POTONGAN', m + half + 8, y + 4); doc.text('Rp -', pw - m - 2, y + 4, { align: 'right' })
    y += 12
  } else if (formatId === 'catur' || formatId === 'wardah' || formatId === 'serif-dua-garis' || formatId === 'amber-hangat') {
    // Gaya polos tanpa kotak tabel (garis atas-bawah elegan + huruf Serif besar)
    doc.setDrawColor(40, 40, 40); doc.setLineWidth(0.5); doc.line(m, y, pw - m, y)
    doc.setFont(font, 'bold'); doc.setFontSize(fs); doc.setTextColor(25, 25, 25)
    doc.text('Keterangan', m + 1, y + 6); doc.text('Jumlah (Rp)', pw - m - 1, y + 6, { align: 'right' })
    doc.setLineWidth(0.3); doc.line(m, y + 8.5, pw - m, y + 8.5)
    y += 14
    doc.setFont(font, 'normal'); doc.setFontSize(fs)
    const daftarPolos = jenis === 'slip-gaji'
      ? [['Pembayaran Gaji Karyawan', item.nominal]]
      : rincian.map(r => [`${r.tgl} — ${r.ket}`, r.nominal])
    for (const [k, v] of daftarPolos) {
      doc.text(String(k).slice(0, 62), m + 1, y)
      doc.text(rp(v), pw - m - 1, y, { align: 'right' })
      y += 7.5
    }
    doc.setDrawColor(40, 40, 40); doc.setLineWidth(0.3); doc.line(m, y - 2, pw - m, y - 2)
    doc.setFont(font, 'bold')
    doc.text('TOTAL', m + 1, y + 4); doc.text(rp(item.nominal), pw - m - 1, y + 4, { align: 'right' })
    doc.setLineWidth(0.6); doc.line(m, y + 6.5, pw - m, y + 6.5)
    if (formatId === 'catur') { doc.setLineWidth(0.25); doc.line(m, y + 7.5, pw - m, y + 7.5) }
    y += 13
  } else {
    // Tabel kolom (bina-insani = kotak penuh, fadilah/charis = garis horizontal tipis tanpa vertikal, sinar-cahaya = kotak hitam-putih, bintang-madani = header+footer gelap, voucher = monospace grid)
    const adaKat = jenis === 'pengajuan-reimburse'
    const cols = jenis === 'slip-gaji'
      ? [{ label: 'No', w: 14, a: 'center' }, { label: 'Penghasilan', w: cw - 58, a: 'left' }, { label: 'Jumlah (Rp)', w: 44, a: 'right' }]
      : adaKat
        ? [{ label: 'No', w: 12, a: 'center' }, { label: 'Tanggal', w: 32, a: 'left' }, { label: 'Uraian Pembayaran', w: cw - 110, a: 'left' }, { label: 'Kategori', w: 28, a: 'left' }, { label: 'Jumlah (Rp)', w: 38, a: 'right' }]
        : [{ label: 'No', w: 12, a: 'center' }, { label: 'Tanggal', w: 34, a: 'left' }, { label: 'Uraian Pengeluaran', w: cw - 86, a: 'left' }, { label: 'Jumlah (Rp)', w: 40, a: 'right' }]

    const rowH = formatId === 'charis' || formatId === 'emerald-ringkas' ? 9.5 : formatId === 'voucher' || formatId === 'mono-akuntansi' ? 7.5 : 8.2
    const garisHorizSaja = formatId === 'fadilah' || formatId === 'charis' || formatId === 'emerald-ringkas' || formatId === 'slate-minimalis'
    if (mono) {
      doc.setDrawColor(25, 25, 25); doc.setLineWidth(0.5)
      doc.rect(m, y, cw, rowH)
      doc.setTextColor(15, 15, 15)
    } else {
      doc.setFillColor(...utamaRgb); doc.rect(m, y, cw, rowH, 'F')
      doc.setTextColor(255, 255, 255)
    }
    doc.setFont(font, 'bold'); doc.setFontSize(fs - 0.5)
    let cx = m
    for (const c of cols) {
      const tx = c.a === 'center' ? cx + c.w / 2 : c.a === 'right' ? cx + c.w - 2 : cx + 2
      doc.text(c.label, tx, y + rowH * 0.68, { align: c.a })
      cx += c.w
    }
    y += rowH

    const daftarBaris = jenis === 'slip-gaji'
      ? [['1', 'Gaji Pokok', rp(item.nominal)], ['2', 'Lembur & Tunjangan', 'Rp -']]
      : rincian.map(r => (adaKat ? [r.no, r.tgl, r.ket, kat, rp(r.nominal)] : [r.no, r.tgl, r.ket, rp(r.nominal)]))

    doc.setFont(font, 'normal'); doc.setFontSize(fs - 0.3); doc.setTextColor(30, 30, 30)
    daftarBaris.forEach((bRow, rIdx) => {
      if ((formatId === 'charis' || formatId === 'navy-eksekutif' || formatId === 'emerald-ringkas') && rIdx % 2 === 1) {
        doc.setFillColor(...tintRgb); doc.rect(m, y, cw, rowH, 'F')
      }
      doc.setDrawColor(mono ? 40 : 200, mono ? 40 : 205, mono ? 40 : 202); doc.setLineWidth(mono ? 0.35 : 0.25)
      if (garisHorizSaja) doc.line(m, y + rowH, pw - m, y + rowH)
      else doc.rect(m, y, cw, rowH)
      cx = m
      const faktorLebar = font === 'courier' ? 0.48 : 0.58
      cols.forEach((c, idx) => {
        const tx = c.a === 'center' ? cx + c.w / 2 : c.a === 'right' ? cx + c.w - 2 : cx + 2
        const txt = String(bRow[idx] || '').slice(0, Math.max(8, Math.floor(c.w * faktorLebar)))
        doc.text(txt, tx, y + rowH * 0.68, { align: c.a })
        cx += c.w
      })
      y += rowH
    })

    // Baris subtotal tabel
    const footerGelap = formatId === 'bintang-madani' || formatId === 'indigo-audit' || formatId === 'maroon-korporat'
    doc.setFillColor(...(footerGelap ? utamaRgb : mono ? [242, 242, 242] : tintRgb))
    doc.rect(m, y, cw, rowH, garisHorizSaja ? 'F' : 'FD')
    doc.setFont(font, 'bold'); doc.setTextColor(...(footerGelap ? [255, 255, 255] : [25, 25, 25]))
    doc.text(jenis === 'slip-gaji' ? 'Total Penghasilan' : 'Total Pengeluaran', m + 2, y + rowH * 0.68)
    doc.text(rp(item.nominal), pw - m - 2, y + rowH * 0.68, { align: 'right' })
    y += rowH + 6

    if (jenis === 'slip-gaji' && (formatId === 'bina-insani' || formatId === 'fadilah')) {
      doc.setFont(font, 'bold'); doc.setFontSize(fs); doc.setTextColor(...utamaRgb)
      doc.text('B. Rincian Potongan', m, y); y += 3
      doc.setFillColor(...utamaRgb); doc.rect(m, y, cw, rowH, 'F')
      doc.setTextColor(255, 255, 255); doc.setFontSize(fs - 0.5)
      doc.text('No', m + 7, y + rowH * 0.68, { align: 'center' }); doc.text('Potongan', m + 16, y + rowH * 0.68); doc.text('Jumlah (Rp)', pw - m - 2, y + rowH * 0.68, { align: 'right' })
      y += rowH
      doc.setDrawColor(200, 205, 202); doc.rect(m, y, cw, rowH)
      doc.setFont(font, 'normal'); doc.setTextColor(30, 30, 30)
      doc.text('1', m + 7, y + rowH * 0.68, { align: 'center' }); doc.text('Potongan Lain-lain', m + 16, y + rowH * 0.68); doc.text('Rp -', pw - m - 2, y + rowH * 0.68, { align: 'right' })
      y += rowH + 6
    }
  }

  // --- KOTAK TOTAL & TERBILANG BERBEDA PER FORMAT ---
  const labelTot = jenis === 'slip-gaji' ? 'TOTAL GAJI DITERIMA' : jenis === 'pengajuan-reimburse' ? 'TOTAL PENGAJUAN REIMBURSEMENT' : 'TOTAL REIMBURSEMENT'
  if (formatId === 'charis' || formatId === 'navy-eksekutif' || formatId === 'indigo-audit') {
    // Banner pita gelap penuh berisi total besar + terbilang putih (tinggi otomatis bila terbilang 2 baris)
    doc.setFont(font, 'normal'); doc.setFontSize(8)
    const terbLines = doc.splitTextToSize(`(${terb.toUpperCase()})`, cw - 10)
    const banH = Math.max(18, 12.5 + terbLines.length * 4.2)
    doc.setFillColor(...utamaRgb); doc.rect(m, y, cw, banH, 'F')
    doc.setFont(font, 'bold'); doc.setFontSize(11); doc.setTextColor(255, 255, 255)
    doc.text(labelTot, m + 5, y + 8)
    doc.setFontSize(13); doc.text(rp(item.nominal), pw - m - 5, y + 8, { align: 'right' })
    doc.setFont(font, 'normal'); doc.setFontSize(8)
    doc.text(terbLines, pw - m - 5, y + 14, { align: 'right' })
    y += banH + 5
  } else if (formatId === 'bina-insani' || formatId === 'amber-hangat') {
    // Kotak sorot kuning + kotak terbilang abu/tint (tinggi otomatis agar tidak keluar bingkai)
    doc.setFillColor(...warna2Rgb); doc.setDrawColor(...utamaRgb); doc.setLineWidth(0.35)
    doc.rect(m, y, cw, 10, 'FD')
    doc.setFont(font, 'bold'); doc.setFontSize(10); doc.setTextColor(25, 25, 25)
    doc.text(labelTot, m + 4, y + 6.7); doc.text(rp(item.nominal), pw - m - 4, y + 6.7, { align: 'right' })
    y += 14
    doc.setFont(font, 'italic'); doc.setFontSize(9)
    const terbLines = doc.splitTextToSize(terb, cw - 8)
    const boxH = Math.max(13, 7.5 + terbLines.length * 4.4)
    doc.setFillColor(...tintRgb); doc.setDrawColor(195, 205, 200); doc.rect(m, y, cw, boxH, 'FD')
    doc.setFont(font, 'bold'); doc.setFontSize(8.5); doc.setTextColor(...utamaRgb); doc.text('Terbilang :', m + 4, y + 5)
    doc.setFont(font, 'italic'); doc.setFontSize(9); doc.setTextColor(35, 35, 35); doc.text(terbLines, m + 4, y + 10)
    y += boxH + 4
  } else if (formatId === 'fadilah' || formatId === 'emerald-ringkas' || formatId === 'slate-minimalis') {
    // Kotak total berbingkai + terbilang bergaris tebal kiri-kanan
    doc.setFillColor(...tintRgb); doc.setDrawColor(...utamaRgb); doc.setLineWidth(0.5)
    doc.rect(m, y, cw, 10, 'FD')
    doc.setFont(font, 'bold'); doc.setFontSize(10); doc.setTextColor(...utamaRgb)
    doc.text(labelTot, m + 4, y + 6.7); doc.text(rp(item.nominal), pw - m - 4, y + 6.7, { align: 'right' })
    y += 14
    doc.setFont(font, 'italic'); doc.setFontSize(9)
    const terbLines = doc.splitTextToSize(terb, cw - 10)
    const boxH = Math.max(12, 7.5 + terbLines.length * 4.4)
    doc.setFillColor(247, 249, 248); doc.rect(m, y, cw, boxH, 'F')
    doc.setFillColor(...utamaRgb); doc.rect(m, y, 1.5, boxH, 'F'); doc.rect(pw - m - 1.5, y, 1.5, boxH, 'F')
    doc.setFont(font, 'bold'); doc.setFontSize(8.5); doc.setTextColor(50, 50, 50); doc.text('Terbilang :', m + 5, y + 4.8)
    doc.setFont(font, 'italic'); doc.setFontSize(9); doc.text(terbLines, m + 5, y + 9.8)
    y += boxH + 4
  } else if (formatId === 'wardah' || formatId === 'serif-dua-garis') {
    // Total sudah tercantum rapi di garis ganda bawah tabel; cukup tampilkan Terbilang di bawahnya
    doc.setFont(font, 'italic'); doc.setFontSize(9); doc.setTextColor(40, 40, 40)
    const terbLines = doc.splitTextToSize(`Terbilang: ${terb}`, cw)
    doc.text(terbLines, m, y)
    y += 3 + terbLines.length * 4.5
  } else {
    // Minimalis / Catur / Noorhana / Voucher
    doc.setDrawColor(...(mono ? [40, 40, 40] : utamaRgb)); doc.setLineWidth(0.45)
    doc.rect(m, y, cw, 9.5)
    doc.setFont(font, 'bold'); doc.setFontSize(10); doc.setTextColor(25, 25, 25)
    doc.text(labelTot, m + 3, y + 6.3); doc.text(rp(item.nominal), pw - m - 3, y + 6.3, { align: 'right' })
    y += 13
    doc.setFont(font, 'italic'); doc.setFontSize(9); doc.setTextColor(40, 40, 40)
    const terbLines = doc.splitTextToSize(`Terbilang: ${terb}`, cw)
    doc.text(terbLines, m, y + 2)
    y += 4 + terbLines.length * 4.5
  }

  // Metode pembayaran (reimbursement & pengajuan-reimburse): coret hanya bila terverifikasi dari rekening koran / Kas-Bank Buku Besar.
  if (jenis === 'reimbursement' || (jenis === 'pengajuan-reimburse' && item.metode)) {
    doc.setFont(font, 'normal'); doc.setFontSize(9); doc.setTextColor(40, 40, 40)
    const teksMetode = 'Metode pembayaran : Tunai / Transfer Bank (coret yang tidak perlu)'
    doc.text(teksMetode, m, y + 2)
    doc.setDrawColor(40, 40, 40); doc.setLineWidth(0.35)
    if (item.metode === 'transfer') {
      const xTunai = m + doc.getTextWidth('Metode pembayaran : ')
      doc.line(xTunai, y + 1, xTunai + doc.getTextWidth('Tunai'), y + 1)
    } else if (item.metode === 'tunai') {
      const xTrf = m + doc.getTextWidth('Metode pembayaran : Tunai / ')
      doc.line(xTrf, y + 1, xTrf + doc.getTextWidth('Transfer Bank'), y + 1)
    }
    y += 7
  } else if (formatId === 'wardah' || formatId === 'bintang-madani' || formatId === 'serif-dua-garis' || formatId === 'indigo-audit') {
    doc.setFont(font, 'normal'); doc.setFontSize(9); doc.setTextColor(50, 50, 50)
    const pernyataan = jenis === 'slip-gaji'
      ? 'Pembayaran gaji karyawan tersebut telah diverifikasi dan dibayarkan sesuai daftar payroll perusahaan.'
      : 'Pengeluaran tersebut benar untuk kepentingan operasional perusahaan dan telah diverifikasi sesuai bukti pendukung.'
    doc.text(pernyataan, m, y + 2, { maxWidth: cw })
    y += 9
  }

  gambarTtd(doc, y, { jenis, formatId, kota, tglPanjang, pemohon, jabPemohon, direktur, jabDirektur, font })
}

// Render 1 halaman rekap multi-tanggal (format Delta Cipta / Ahmada / jenis rekap-periode / Sisa).
function gambarHalamanRekap(doc, items, {
  judulAtas, subjudul, jenis, namaPos, formatId, utamaRgb, font,
  kop, footer, namaPt, alamatPt, kota, pemohon, jabPemohon, direktur, jabDirektur, kodePt,
}) {
  const pw = 210, m = 16, cw = pw - 2 * m
  const total = items.reduce((s, x) => s + x.nominal, 0)
  const tglAkhir = items.at(-1)?.tgl || ''
  const tglPanjang = tanggalPanjang(tglAkhir) || tanggalPanjang(`31/12/${new Date().getFullYear()}`)
  const terb = kapitalAwal(terbilang(total))
  const perHalaman = 18

  for (let offset = 0; offset < Math.max(1, items.length); offset += perHalaman) {
    if (offset > 0) doc.addPage()
    const chunk = items.slice(offset, offset + perHalaman)
    let y = gambarKopFooter(doc, { kop, footer, namaPt, alamatPt, formatId, utamaRgb, font })

    doc.setFont(font, 'bold'); doc.setFontSize(13); doc.setTextColor(...utamaRgb)
    doc.text(judulAtas, pw / 2, y + 3, { align: 'center' })
    doc.setFont(font, 'normal'); doc.setFontSize(9); doc.setTextColor(70, 70, 70)
    doc.text(subjudul, pw / 2, y + 8.5, { align: 'center' })
    y += 14

    const isAhmada = formatId === 'ahmada'
    const cols = isAhmada
      ? [{ label: 'No. Bukti', w: 32, a: 'left' }, { label: 'Tanggal', w: 28, a: 'left' }, { label: 'Uraian', w: cw - 96, a: 'left' }, { label: 'Nominal (Rp)', w: 36, a: 'right' }]
      : [{ label: 'No', w: 11, a: 'center' }, { label: 'Tanggal', w: 28, a: 'left' }, { label: 'No. Jurnal', w: 22, a: 'left' }, { label: 'Uraian Pengeluaran', w: cw - 97, a: 'left' }, { label: 'Jumlah (Rp)', w: 36, a: 'right' }]

    const rowH = 6.8
    doc.setFillColor(...utamaRgb); doc.rect(m, y, cw, rowH, 'F')
    doc.setFont(font, 'bold'); doc.setFontSize(8.5); doc.setTextColor(255, 255, 255)
    let cx = m
    for (const c of cols) {
      const tx = c.a === 'center' ? cx + c.w / 2 : c.a === 'right' ? cx + c.w - 2 : cx + 2
      doc.text(c.label, tx, y + 4.8, { align: c.a })
      cx += c.w
    }
    y += rowH

    doc.setFont(font, 'normal'); doc.setFontSize(8.2); doc.setTextColor(30, 30, 30)
    chunk.forEach((it, idx) => {
      const no = offset + idx + 1
      doc.setDrawColor(210, 215, 212); doc.setLineWidth(0.2)
      doc.rect(m, y, cw, rowH)
      const vals = isAhmada
        ? [nomorDokumen('bkk', no, it.tgl, kodePt), tanggalPanjang(it.tgl), it.ket || namaPos, rp(it.nominal)]
        : [String(no), tanggalPanjang(it.tgl), it.noJurnal || '-', it.ket || namaPos, rp(it.nominal)]
      cx = m
      cols.forEach((c, ci) => {
        const tx = c.a === 'center' ? cx + c.w / 2 : c.a === 'right' ? cx + c.w - 2 : cx + 2
        doc.text(String(vals[ci]).slice(0, Math.max(8, Math.floor(c.w * 0.65))), tx, y + 4.8, { align: c.a })
        cx += c.w
      })
      y += rowH
    })

    if (offset + perHalaman >= items.length) {
      doc.setFillColor(...campurPutih(utamaRgb, 0.88)); doc.setDrawColor(...utamaRgb); doc.setLineWidth(0.35)
      doc.rect(m, y, cw, 8, 'FD')
      doc.setFont(font, 'bold'); doc.setFontSize(9); doc.setTextColor(25, 25, 25)
      doc.text(`TOTAL (${items.length} transaksi)`, m + 2, y + 5.4)
      doc.text(rp(total), pw - m - 2, y + 5.4, { align: 'right' })
      y += 11
      doc.setFont(font, 'italic'); doc.setFontSize(8.5); doc.setTextColor(40, 40, 40)
      doc.text(`Terbilang: ${terb}`, m, y, { maxWidth: cw })
      gambarTtd(doc, y + 4, { jenis, formatId, kota, tglPanjang, pemohon, jabPemohon, direktur, jabDirektur, font })
    }
  }
}

// Bangun PDF (Uint8Array) untuk satu pos Beban Usaha.
export function buatPdfPos(pos, {
  items, formatId = 'bina-insani', warnaUtama, warnaSekunder, fontOverride = '',
  kop = null, footer = null, identitas = {},
} = {}) {
  const daftar = items || pos.terpilih || []
  const fmt = FORMAT_BEBAN.find(f => f.id === formatId) || FORMAT_BEBAN[0]
  const utamaRgb = hexKeRgb(warnaUtama || fmt.warna)
  const warna2Rgb = hexKeRgb(warnaSekunder || fmt.warna2, campurPutih(utamaRgb, 0.85))
  const font = fontOverride || fmt.font || 'helvetica'
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const kodePt = (identitas.namaPt || 'PT').replace(/^PT\.?\s+/i, '').split(/\s+/).map(w => w[0] || '').join('').slice(0, 4) || 'PT'
  const opsi = {
    jenis: pos.jenis || 'reimbursement',
    namaPos: pos.nama,
    formatId: fmt.id,
    utamaRgb,
    warna2Rgb,
    font,
    ukuran: fmt.ukuran || 9.5,
    kop,
    footer,
    namaPt: identitas.namaPt || '',
    alamatPt: identitas.alamatPt || '',
    kota: identitas.kota || 'Jakarta',
    pemohon: identitas.pemohon || '',
    jabPemohon: identitas.jabPemohon || 'Staf Admin',
    direktur: identitas.direktur || '',
    jabDirektur: identitas.jabDirektur || 'Direktur Utama',
    kodePt,
  }

  if (pos.jenis === 'rekap-periode' || fmt.id === 'delta-cipta' || fmt.id === 'ahmada') {
    gambarHalamanRekap(doc, daftar, {
      ...opsi,
      judulAtas: fmt.id === 'ahmada' ? `DAFTAR BUKTI BEBAN USAHA — ${pos.nama.toUpperCase()}` : `REKAP ${pos.nama.toUpperCase()}`,
      subjudul: `${daftar.length} tanggal terpilih`,
    })
  } else {
    daftar.forEach((item, idx) => {
      if (idx > 0) doc.addPage()
      gambarHalamanTransaksi(doc, item, { ...opsi, urut: idx + 1 })
    })
  }
  return new Uint8Array(doc.output('arraybuffer'))
}

// Bangun PDF Rekap Sisa (transaksi yang belum masuk sampling >55%).
export function buatPdfSisa(pos, { items, formatId = 'bina-insani', warnaUtama, kop = null, footer = null, identitas = {} } = {}) {
  const fmt = FORMAT_BEBAN.find(f => f.id === formatId) || FORMAT_BEBAN[0]
  const utamaRgb = hexKeRgb(warnaUtama || fmt.warna)
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  gambarHalamanRekap(doc, items || [], {
    judulAtas: `FORM REIMBURSEMENT — SISA ${pos.nama.toUpperCase()}`,
    subjudul: `Transaksi belum masuk sampling utama (${(items || []).length} tanggal)`,
    jenis: 'reimbursement',
    namaPos: pos.nama,
    formatId: fmt.id,
    utamaRgb,
    font: fmt.font || 'helvetica',
    kop,
    footer,
    namaPt: identitas.namaPt || '',
    alamatPt: identitas.alamatPt || '',
    kota: identitas.kota || 'Jakarta',
    pemohon: identitas.pemohon || '',
    jabPemohon: identitas.jabPemohon || 'Staf Admin',
    direktur: identitas.direktur || '',
    jabDirektur: identitas.jabDirektur || 'Direktur Utama',
    kodePt: 'SISA',
  })
  return new Uint8Array(doc.output('arraybuffer'))
}

const amanNama = s => String(s || '').replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim() || 'Beban'

// Kemas semua hasil Beban Usaha menjadi satu ZIP terstruktur per subfolder pos.
export function kemasZipBeban({ namaPt = '', excelBytes = null, berkasPdf = [], lampiran = [] }) {
  const isi = {}
  const ptAman = amanNama(namaPt || 'Beban_Usaha').replace(/\s+/g, '_')
  if (excelBytes) isi[`Daftar_Beban_${ptAman}.xlsx`] = new Uint8Array(excelBytes)
  for (const b of berkasPdf) {
    if (b?.data) isi[b.path] = new Uint8Array(b.data)
  }
  for (const l of lampiran) {
    if (l?.data) isi[l.path] = new Uint8Array(l.data)
  }
  return zipSync(isi)
}
