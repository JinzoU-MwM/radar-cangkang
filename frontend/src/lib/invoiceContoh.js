// Template invoice yang meniru susunan contoh invoice pendapatan tim (16 Des 2026), satu fungsi per contoh: kepala,
// tabel rincian, ringkasan, riwayat pembayaran, terbilang, rekening, dan tanda tangan diletakkan seperti contohnya.
// Isian sama dengan tata letak lain (judul, tanggal, nomor, kepada, uraian, pax, harga, diskon, total, note pembayaran,
// rekening, Hormat kami). Riwayat pembayaran memakai note pembayaran yang tanggalnya sama digabung; tingginya menyesuaikan
// sisa ruang (aturNote) supaya tetap satu halaman.
import { aturNote, gabungNote } from './invoicePdf.js'
import { jatuhTempo } from './invoice.js'

export const W = 210
export const TINTA = [20, 20, 20], ABU = [110, 110, 110], PUTIH = [255, 255, 255], GARIS = [170, 170, 170]
export const hex = h => [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]
export const angka = v => Math.round(Number(v) || 0).toLocaleString('id-ID')
export const rp = v => 'Rp ' + angka(v)

// Alat tulis satu halaman: huruf (helvetica/times), tepi kiri/kanan, dan ukuran huruf riwayat bersama (maksHuruf).
export function alat(doc, ctx, huruf) {
  const KI = ctx.kiri, KA = ctx.kanan, LB = KA - KI
  const t = (s, x, y, { size = 10, bold = false, italic = false, color = TINTA, align = 'left', spasi = 0 } = {}) => {
    doc.setFont(huruf, bold && italic ? 'bolditalic' : bold ? 'bold' : italic ? 'italic' : 'normal')
    doc.setFontSize(size); doc.setTextColor(...color)
    doc.text(String(s ?? ''), x, y, { align, charSpace: spasi })
  }
  // Teks dikecilkan seperlunya supaya muat lebar maks.
  const tm = (s, x, y, maks, o = {}) => {
    let size = o.size || 10
    doc.setFont(huruf, o.bold ? 'bold' : 'normal'); doc.setFontSize(size)
    const w = doc.getTextWidth(String(s ?? ''))
    if (w > maks && maks > 0) size = Math.max(size * 0.55, size * maks / w)
    t(s, x, y, { ...o, size })
  }
  const kotak = (x, y, w, h, { isi = null, garis = null, tebal = 0.3 } = {}) => {
    if (isi) { doc.setFillColor(...isi); doc.rect(x, y, w, h, 'F') }
    if (garis) { doc.setDrawColor(...garis); doc.setLineWidth(tebal); doc.rect(x, y, w, h, 'S') }
  }
  const garis = (x1, y1, x2, y2, warna = TINTA, tebal = 0.3) => { doc.setDrawColor(...warna); doc.setLineWidth(tebal); doc.line(x1, y1, x2, y2) }
  const pecah = (s, w, size, bold = false) => { doc.setFont(huruf, bold ? 'bold' : 'normal'); doc.setFontSize(size); return doc.splitTextToSize(String(s ?? ''), w) }
  const lebar = (s, size, bold = false) => { doc.setFont(huruf, bold ? 'bold' : 'normal'); doc.setFontSize(size); return doc.getTextWidth(String(s ?? '')) }
  // Riwayat pembayaran: n baris dalam ruang (mm); mengembalikan { baris, huruf, kolom } dan mencatat huruf untuk
  // penyamaan ukuran antarhalaman.
  const atur = (n, ruang) => { const a = aturNote(Math.max(1, n), Math.max(12, ruang), ctx.maksHuruf ?? 9.5); ctx.catat?.(a.huruf); return a }
  return { KI, KA, LB, t, tm, kotak, garis, pecah, lebar, atur }
}

// Isian tambahan (isian.tambahan, sudah disaring untuk template ini oleh invoicePdf): termasuk / tidakTermasuk berupa
// daftar (satu per baris, tanda daftar di depan dibuang), tempo = tanggal jatuh tempo, kotaTgl = "Kota, tanggal invoice".
export function data(inv, isian) {
  const note = gabungNote(inv.bayar || [])
  const bayar = note.reduce((s, b) => s + b.nominal, 0)
  const tb = isian.tambahan || {}
  const daftar = v => String(v || '').split(/\r?\n/).map(s => s.trim().replace(/^[-*•√✓]\s*/, '')).filter(Boolean)
  const kota = String(tb.kota || '').trim()
  return {
    termasuk: daftar(tb.termasuk), tidakTermasuk: daftar(tb.tidakTermasuk),
    jabatan: String(tb.jabatan || '').trim(), alamat: String(tb.alamat || '').trim(),
    tempo: jatuhTempo(inv.tanggal, tb.jatuhTempo), kota, kotaTgl: kota ? `${kota}, ${inv.tanggal}` : '',
    judul: String(isian.judul || 'INVOICE').toUpperCase(),
    kepada: String(inv.kepada || '').toUpperCase(),
    uraian: String(inv.uraian || '').split(/\r?\n/).map(s => s.trim()).filter(Boolean),
    note, bayar, sisa: Math.max(0, (Number(inv.total) || 0) - bayar),
    rek: String(isian.rekening || '').split(/\r?\n/).map(s => s.trim()).filter(Boolean).slice(0, 5),
    hormat: String(isian.hormat || '').trim(),
    terbilang: String(inv.terbilang || '').trim(),
  }
}

// Baris uraian di sel selebar w (paling banyak maks baris), lalu daftar harga termasuk / tidak termasuk (bila diisi)
// seperti di sel deskripsi contoh.
export function uraianSel(A, d, w, size, maks = 4) {
  const baris = d.uraian.flatMap(u => A.pecah(u, w, size))
  return [...(baris.length > maks ? [...baris.slice(0, maks - 1), baris[maks - 1].replace(/\s*\S*$/, ' …')] : baris), ...paketBaris(A, d, w, size)]
}

// Daftar harga termasuk / tidak termasuk sebagai baris teks selebar w: judul lalu "- butir"; paling banyak 14 baris.
export function paketBaris(A, d, w, size, maks = 14) {
  const baris = []
  for (const [judul, isi] of [['Harga termasuk:', d.termasuk], ['Harga tidak termasuk:', d.tidakTermasuk]]) {
    if (!isi?.length) continue
    baris.push(judul, ...isi.flatMap(s => A.pecah('- ' + s, w, size)))
  }
  return baris.length > maks ? [...baris.slice(0, maks - 1), '- …'] : baris
}

// Daftar riwayat: baris (b, i, y, huruf) ditulis di antara y0 dan y0 + ruang; bila sangat banyak, 2 kolom
// (x0..x0+w dibagi dua). Mengembalikan y akhir.
export function riwayat(A, note, x0, w, y0, ruang, tulis) {
  if (!note.length) return y0
  const a = A.atur(note.length, ruang)
  const kol = a.kolom, perKol = Math.ceil(note.length / kol), wKol = (w - (kol - 1) * 4) / kol
  note.forEach((b, i) => tulis(b, i, x0 + Math.floor(i / perKol) * (wKol + 4), y0 + ((i % perKol) + 1) * a.baris, a.huruf, wKol, a.baris))
  return y0 + (perKol + 0.6) * a.baris
}

export function rekeningDi(A, d, x, y, { judul = 'Pembayaran ke rekening:', size = 9.5, warnaJudul = TINTA, tebalIsi = false } = {}) {
  if (!d.rek.length) return y
  A.t(judul, x, y, { size, bold: true, color: warnaJudul })
  d.rek.forEach((r, i) => A.t(r, x, y + 5 + i * 4.6, { size, bold: tebalIsi }))
  return y + 5 + d.rek.length * 4.6
}

// Hormat kami: label, ruang tanda tangan, nama, lalu jabatan (isian tambahan) di bawah nama.
export function hormatDi(A, d, x, y, align = 'right', { label = 'Hormat kami,', size = 10, garisNama = false } = {}) {
  if (!d.hormat && !d.jabatan) return
  A.t(label, x, y, { size, bold: true, align })
  if (garisNama) { const w = Math.max(40, A.lebar(d.hormat || d.jabatan, size, true) + 4), x0 = align === 'right' ? x - w : align === 'center' ? x - w / 2 : x; A.garis(x0, y + 18, x0 + w, y + 18) }
  if (d.hormat) A.t(d.hormat, x, y + 22, { size, bold: true, align })
  jabatanDi(A, d, x, y + (d.hormat ? 26.5 : 22), align, size - 0.5)
}

// Jabatan penanda tangan (isian tambahan); kosong tidak ditulis. ganti: label bawaan contoh yang dipakai bila kosong.
export function jabatanDi(A, d, x, y, align = 'left', size = 9, o = {}) {
  const s = d.jabatan || o.ganti
  if (s) A.t(s, x, y, { size, align, ...o })
}

// 1. BILL TO di kiri, nomor dan tanggal invoice, kolom tanpa garis berjudul abu, ringkasan rata kanan, Amount Due,
// lalu Notes / Terms berisi rekening.
function c1(doc, inv, isian, y, bawah, ctx) {
  const A = alat(doc, ctx, 'helvetica'), d = data(inv, isian), { KI, KA } = A
  const ABU2 = [130, 140, 150]
  A.t(d.judul, KA, y + 6, { size: 22, bold: true, color: [76, 82, 87], align: 'right' })
  A.t('BILL TO', KI, y + 3, { size: 8.5, color: ABU2 })
  A.tm(d.kepada, KI, y + 8.5, 100, { size: 10.5, bold: true })
  A.t('Invoice Number:', KI, y + 17, { size: 9.5, bold: true }); A.t(inv.nomor, KI + 30, y + 17, { size: 9.5 })
  A.t('Invoice Date:', KI + 5, y + 23, { size: 9.5, bold: true }); A.t(inv.tanggal, KI + 30, y + 23, { size: 9.5 })
  y += 34
  const kol = [['PEMESANAN', KI], ['QUANTITY', KI + 92], ['HARGA', KI + 125], ['JUMLAH', KA]]
  kol.forEach(([s, x], i) => A.t(s, x, y, { size: 8.5, color: ABU2, align: i === 3 ? 'right' : 'left' }))
  A.garis(KI, y + 2.5, KA, y + 2.5, [200, 205, 210], 0.3)
  y += 8.5
  const ur = uraianSel(A, d, 88, 10)
  ur.forEach((u, i) => A.t(u, KI, y + i * 4.8, { size: 10, bold: i === 0 }))
  A.t(String(inv.pax), KI + 92, y, { size: 10 }); A.t(angka(inv.harga), KI + 125, y, { size: 10 }); A.t(angka(inv.subtotal), KA, y, { size: 10, align: 'right' })
  y += Math.max(1, ur.length) * 4.8 + 6
  A.garis(KI, y - 3, KA, y - 3, [200, 205, 210], 0.3)
  const xL = KI + 105
  A.t('Subtotal:', xL, y + 2, { size: 9.5, bold: true }); A.t(rp(inv.subtotal), KA, y + 2, { size: 9.5, align: 'right' })
  A.t('Discount:', xL, y + 8, { size: 9.5, bold: true }); A.t(inv.diskon ? '(' + rp(inv.diskon) + ')' : '-', KA, y + 8, { size: 9.5, align: 'right' })
  A.t('Total: ' + angka(inv.total), xL, y + 16, { size: 12, bold: true })
  y += 22
  const sesudah = 28 + (d.rek.length ? 8 + d.rek.length * 4.6 : 0) + (d.hormat ? 26 : 0)
  y = riwayat(A, d.note, xL, KA - xL, y - 3, bawah - y - sesudah, (b, i, x, yy, h, w) => {
    A.tm(`Payment on ${b.tanggal}${b.bank ? ' (' + b.bank + ')' : ''}:`, x, yy, w - A.lebar(angka(b.nominal), h) - 3, { size: h })
    A.t(angka(b.nominal), x + w, yy, { size: h, align: 'right' })
  })
  y += 6
  A.t('Amount Due (IDR):', KA - 40, y, { size: 10, align: 'right' }); A.t(angka(d.sisa), KA, y, { size: 10, bold: true, align: 'right' })
  y += 12
  A.t('Notes / Terms', KI, y, { size: 10, bold: true })
  A.t('Pembayaran dapat cash ke kantor kami atau transfer ke:', KI + 2, y + 5, { size: 9 })
  d.rek.forEach((r, i) => A.t(r, KI, y + 10 + i * 4.6, { size: 9.5 }))
  hormatDi(A, d, KA, y, 'right')
}

// 2. Tiga kotak di atas (Bill To, nomor dan tanggal, nama perusahaan), judul di kiri, tabel bergaris penuh berkepala
// ungu muda, ringkasan bergaris dengan baris TOTAL merah, lalu Bank Detail.
function c2(doc, inv, isian, y, bawah, ctx) {
  const A = alat(doc, ctx, 'helvetica'), d = data(inv, isian), { KI, KA, LB } = A
  const UNGU = hex('E5DFEC'), MERAH = hex('EE0000')
  const w3 = LB / 3
  ;[0, 1, 2].forEach(i => A.kotak(KI + i * w3, y, w3, 20, { garis: [190, 190, 190], tebal: 0.2 }))
  A.t('Bill To:', KI + 3, y + 7, { size: 8.5, bold: true }); A.tm(d.kepada, KI + 3, y + 13, w3 - 6, { size: 9, bold: true })
  A.t('Invoice Number:', KI + w3 + 3, y + 7, { size: 8.5, bold: true }); A.tm(inv.nomor, KI + w3 + 3, y + 12, w3 - 6, { size: 8.5 })
  A.t('Invoice Date:', KI + w3 + 3, y + 17, { size: 8.5, bold: true }); A.t(inv.tanggal, KI + 2 * w3 - 3, y + 17, { size: 8.5, align: 'right' })
  if (d.hormat) A.tm(d.hormat.toUpperCase(), KA - 3, y + 8, w3 - 6, { size: 8.5, bold: true, align: 'right' })
  A.t(d.judul, KI, y + 30, { size: 16 })
  y += 38
  const x = [KI, KI + 20, KI + 104, KI + 140, KA]
  A.kotak(KI, y, LB, 7, { isi: UNGU })
  ;['Quantity', 'Description', 'Price (IDR)', 'Amount (IDR)'].forEach((s, i) => A.t(s, i < 2 ? x[i] + 2 : (x[i] + x[i + 1]) / 2, y + 4.8, { size: 8.5, bold: true, align: i < 2 ? 'left' : 'center' }))
  const ur = uraianSel(A, d, x[2] - x[1] - 4, 9, 3)
  const tinggiBaris = [7, ...ur.slice(1).map(() => 6), 6]
  let yy = y + 7
  const rows = [[String(inv.pax), ur[0] || '', 'Rp', 'Rp'], ...ur.slice(1).map(u => ['', u, '', '']), ['', '', '', '']]
  rows.forEach((r, i) => {
    const h = tinggiBaris[i]
    A.t(r[0], (x[0] + x[1]) / 2, yy + 4.5, { size: 9, bold: true, align: 'center' }); A.t(r[1], x[1] + 2, yy + 4.5, { size: 9, bold: true })
    if (i === 0) { A.t('Rp', x[2] + 3, yy + 4.5, { size: 9, bold: true }); A.t(angka(inv.harga), x[3] - 3, yy + 4.5, { size: 9, bold: true, align: 'right' }); A.t('Rp', x[3] + 3, yy + 4.5, { size: 9, bold: true }); A.t(angka(inv.subtotal), KA - 3, yy + 4.5, { size: 9, bold: true, align: 'right' }) }
    yy += h
  })
  A.kotak(KI, y, LB, yy - y, { garis: TINTA, tebal: 0.3 })
  for (let i = 1; i < 4; i++) A.garis(x[i], y, x[i], yy)
  let g = y + 7; for (const h of tinggiBaris.slice(0, -1)) { g += h; A.garis(KI, g, KA, g) }
  A.garis(KI, y + 7, KA, y + 7)
  // Ringkasan bergaris di kanan.
  const ring = [['Subtotal', rp(inv.subtotal)], ['Discount', rp(inv.diskon)], ['Total', rp(inv.total)], ['Deposit', rp(d.bayar)], ['TOTAL', rp(d.sisa)]]
  ring.forEach(([l, v], i) => {
    const y1 = yy + i * 6.5, akhir = i === ring.length - 1
    if (akhir) A.kotak(x[2], y1, KA - x[2], 6.5, { isi: UNGU })
    A.kotak(x[2], y1, KA - x[2], 6.5, { garis: TINTA }); A.garis(x[3], y1, x[3], y1 + 6.5)
    A.t(l, x[2] + 2, y1 + 4.5, { size: 8.5, bold: true, color: akhir ? MERAH : TINTA }); A.t(v, x[3] + 2, y1 + 4.5, { size: 8.5, bold: true, color: akhir ? MERAH : TINTA })
  })
  A.garis(KI, yy, KI, yy + ring.length * 6.5)
  y = yy + ring.length * 6.5 + 8
  const sesudah = (d.rek.length ? 8 + d.rek.length * 4.6 : 0) + (d.hormat ? 28 : 4)
  if (d.note.length) {
    A.t('Payment History', KI, y, { size: 9, bold: true })
    y = riwayat(A, d.note, KI, LB * 0.55, y + 1, bawah - y - sesudah - 4, (b, i, x0, y1, h, w) => {
      A.t(b.tanggal + (b.bank ? '  ' + b.bank : ''), x0, y1, { size: h }); A.t(rp(b.nominal), x0 + w, y1, { size: h, align: 'right' })
    }) + 4
  }
  rekeningDi(A, d, KI, y, { judul: 'Bank Detail :', size: 8.5, tebalIsi: true })
  hormatDi(A, d, KA, y, 'right')
}

// 3. Judul kecil abu di kiri atas, INVOICE/DATE di kanan, TO, tabel berkepala jingga dengan TOTAL dan GRAND TOTAL,
// terbilang miring, kotak keterangan pembayaran dan Hormat Kami, lalu DETAIL PAYMENT.
function c3(doc, inv, isian, y, bawah, ctx) {
  const A = alat(doc, ctx, 'helvetica'), d = data(inv, isian), { KI, KA, LB } = A
  const JINGGA = hex('FFC000')
  A.t(d.judul, KI, y + 2, { size: 9, color: hex('808080') })
  A.t(d.judul, KI + 95, y + 12, { size: 10.5 }); A.t(': ' + inv.nomor, KI + 117, y + 12, { size: 10.5 })
  A.t('DATE', KI + 95, y + 17, { size: 10.5 }); A.t(': ' + inv.tanggal, KI + 117, y + 17, { size: 10.5 })
  A.t('TO :', KI + 3, y + 21, { size: 10.5, bold: true })
  A.tm(d.kepada, KI + 3, y + 29, LB - 6, { size: 10.5, bold: true })
  y += 34
  const xU = KI + 98, xT = KI + 128
  A.kotak(KI, y, LB, 6, { isi: JINGGA })
  A.t('DESCRIPTION', KI + 1, y + 4.3, { size: 9.5, bold: true }); A.t('UNIT PRICE', xU + 1, y + 4.3, { size: 9.5, bold: true }); A.t('TOTAL', xT + 1, y + 4.3, { size: 9.5, bold: true })
  const ur = uraianSel(A, d, xU - KI - 6, 9.5, 3)
  const hBaris = Math.max(2, ur.length + 1) * 4.6 + 2
  ur.forEach((u, i) => A.t(u, KI + 3, y + 10.5 + i * 4.6, { size: 9.5 }))
  A.t(`(${inv.pax} PAX)`, KI + 3, y + 10.5 + ur.length * 4.6, { size: 9.5 })
  A.t('Rp', xU + 1, y + 10.5, { size: 9.5 }); A.t(angka(inv.harga), xT - 4, y + 10.5, { size: 9.5, align: 'right' })
  A.t('Rp', xT + 1, y + 10.5, { size: 9.5 }); A.t(angka(inv.subtotal) + ',-', KA - 1, y + 10.5, { size: 9.5, align: 'right' })
  let yy = y + 6 + hBaris
  const baris = [['TOTAL', inv.subtotal, null], ...(inv.diskon ? [['DISKON', inv.diskon, null]] : []), ['GRAND TOTAL', inv.total, JINGGA]]
  baris.forEach(([l, v, isi]) => {
    if (isi) A.kotak(KI, yy, LB, 6, { isi })
    A.garis(KI, yy, KA, yy); A.t(l, xT - 6, yy + 4.3, { size: 9.5, bold: true, align: 'right' }); A.t('Rp', xT + 1, yy + 4.3, { size: 9.5 }); A.t((l === 'DISKON' ? '(' : '') + angka(v) + (l === 'DISKON' ? ')' : ',-'), KA - 1, yy + 4.3, { size: 9.5, align: 'right' })
    A.garis(xT, yy, xT, yy + 6); A.garis(xT + 7, yy, xT + 7, yy + 6)
    yy += 6
  })
  A.garis(KI, yy, KA, yy)
  A.t('Terbilang : ' + d.terbilang, KI + 1, yy + 4.3, { size: 8.5, italic: true })
  yy += 6
  A.kotak(KI, y, LB, yy - y, { garis: TINTA, tebal: 0.3 }); A.garis(xU, y, xU, y + 6 + hBaris); A.garis(xT, y, xT, y + 6 + hBaris); A.garis(xT + 7, y + 6, xT + 7, y + 6 + hBaris); A.garis(KI, y + 6, KA, y + 6)
  // Kotak keterangan pembayaran, Hormat Kami, Finance.
  const tJab = d.hormat && d.jabatan ? 4.5 : 0
  const hKotak = (d.rek.length ? 6 + d.rek.length * 4.4 : 4) + (d.hormat ? 30 + tJab : 4)
  A.t('Pembayaran dapat melalui cash maupun ditransfer ke rekening:', KI + 3, yy + 5, { size: 8.5 })
  d.rek.forEach((r, i) => A.t(r, KI + 3, yy + 10 + i * 4.4, { size: 8.5, bold: true }))
  if (d.hormat) {
    const yh = yy + hKotak - 26 - tJab
    A.t('Hormat Kami,', KI + 3, yh + 4, { size: 9 }); A.t(d.hormat, KI + 3, yh + 22, { size: 9, bold: true })
    A.garis(KI + 3, yh + 23, KI + 3 + A.lebar(d.hormat, 9, true), yh + 23, TINTA, 0.25)
    jabatanDi(A, d, KI + 3, yh + 27, 'left', 9)
  }
  A.kotak(KI, yy, LB, hKotak, { garis: TINTA, tebal: 0.3 })
  y = yy + hKotak + 8
  if (!d.note.length) return
  A.t('DETAIL PAYMENT:', KI + 3, y, { size: 10, bold: true }); A.t('From ' + (inv.kepada || ''), KI + 3, y + 5, { size: 10, bold: true })
  A.t('DESCRIPTION', KI + 1, y + 10.5, { size: 10, bold: true }); A.t('TOTAL', KA - 6, y + 10.5, { size: 10, bold: true, align: 'right' })
  riwayat(A, d.note, KI + 1, LB - 7, y + 11, bawah - y - 12, (b, i, x0, y1, h, w) => {
    A.t(`Pembayaran ${i + 1}${b.bank ? ' ' + b.bank : ''} - ${b.tanggal}`, x0, y1, { size: h })
    A.t('Rp. ' + angka(b.nominal), x0 + w, y1, { size: h, align: 'right' })
  })
}

// 4. Judul berspasi di tengah dengan nomor di bawahnya, Date dan TO rata kanan, kepala tabel tanpa garis, rincian
// dalam kotak tipis, garis tebal lalu Total/Deposit/Kekurangan, terbilang, PAYMENT TRANSFER TO.
function c4(doc, inv, isian, y, bawah, ctx) {
  const A = alat(doc, ctx, 'helvetica'), d = data(inv, isian), { KI, KA, LB } = A
  A.t(d.judul.split('').join(' '), KI + 70, y + 4, { size: 11, align: 'center', spasi: 0.6 })
  A.t('No. ' + inv.nomor, KI + 70, y + 9.5, { size: 10.5, align: 'center' })
  A.t('Date', KA - 34, y + 22, { size: 10.5 }); A.t(': ' + inv.tanggal, KA, y + 22, { size: 10.5, align: 'right' })
  A.tm('TO: ' + d.kepada, KA, y + 30, 110, { size: 10.5, align: 'right' })
  y += 42
  const xQ = KI + 98, xP = KI + 118, xS = KI + 140
  ;[['DESCRIPTION', KI + 50], ['QTY', xQ], ['PRICE', xP], ['SUBTOTAL', xS]].forEach(([s, x]) => A.t(s, x, y, { size: 10.5, align: 'center' }))
  const ur = uraianSel(A, d, 78, 8.5, 6)
  const h = Math.max(18, ur.length * 5 + 8)
  A.kotak(KI, y + 2, LB, h, { garis: [190, 190, 190], tebal: 0.2 })
  ur.forEach((u, i) => A.t(u, KI + 2, y + 7 + i * 5, { size: 8.5, bold: i === 0 }))
  A.t(String(inv.pax), xQ, y + 7, { size: 8.5, bold: true, align: 'center' }); A.t('PAX', xQ, y + 11, { size: 8.5, bold: true, align: 'center' })
  A.t(angka(inv.harga), xP + 8, y + 7, { size: 8.5, bold: true, align: 'center' }); A.t(angka(inv.subtotal), KA - 2, y + 7, { size: 8.5, bold: true, align: 'right' })
  y += h + 2
  const sesudah = 22 + (d.rek.length ? 8 + d.rek.length * 4.6 : 0) + (d.hormat ? 4 : 0)
  if (d.note.length) {
    A.t('Payment History', KI, y + 7, { size: 8.5, bold: true })
    y = riwayat(A, d.note, KI, LB * 0.5, y + 8, bawah - y - sesudah - 10, (b, i, x0, y1, hh, w) => {
      A.t(b.tanggal + (b.bank ? ' - ' + b.bank : ''), x0, y1, { size: hh }); A.t('IDR ' + angka(b.nominal), x0 + w, y1, { size: hh, align: 'right' })
    })
  }
  y = Math.max(y + 4, y)
  A.garis(KI, y, KA, y, TINTA, 0.6)
  const xL = KA - 58
  const ring = [['Subtotal', inv.subtotal], ...(inv.diskon ? [['Diskon', inv.diskon]] : []), ['Total', inv.total], ['Deposit', d.bayar], ['Kekurangan', d.sisa]]
  ring.forEach(([l, v], i) => { A.t(l, xL, y + 5 + i * 5, { size: 8.5, bold: true, align: 'right' }); A.t('IDR', xL + 4, y + 5 + i * 5, { size: 8.5, bold: true }); A.t(angka(v) + '.00', KA - 2, y + 5 + i * 5, { size: 8.5, bold: true, align: 'right' }) })
  A.tm(d.terbilang, KI + 2, y + 5 + (ring.length - 1) * 5, 80, { size: 8.5, bold: true, italic: true })
  y += 8 + ring.length * 5
  rekeningDi(A, d, KI + 2, y, { judul: 'PAYMENT TRANSFER TO:', size: 8.5, tebalIsi: true })
  hormatDi(A, d, KA, y, 'right', { size: 9 })
}

// 5. Pita hitam selebar halaman, nomor dan tanggal terbit rata kanan, Bill To, data rombongan (keberangkatan, jumlah
// jamaah, program), tabel bergaris, pembayaran dan rincian kekurangan berkepala garis, huruf serif.
function c5(doc, inv, isian, y, bawah, ctx) {
  const A = alat(doc, ctx, 'times'), d = data(inv, isian), { KI, KA, LB } = A
  const MERAH = hex('C00000')
  A.kotak(0, y, W, 7, { isi: [0, 0, 0] })
  A.t(d.judul, KI, y + 5.2, { size: 12, bold: true, color: PUTIH })
  A.t('No. Invoice : ' + inv.nomor, KA, y + 13, { size: 9.5, align: 'right' }); A.t('Diterbitkan : ' + inv.tanggal, KA, y + 18, { size: 9.5, align: 'right' })
  A.t('Bill To', KI, y + 16, { size: 9.5, color: MERAH })
  A.tm(d.kepada, KI + 2, y + 23, 110, { size: 10.5, bold: true })
  y += 30
  const info = [['Program', d.uraian[0] || '-'], ['Jumlah Jamaah', inv.pax + ' Pax'], ['Keterangan', d.uraian.slice(1).join(', ') || '-']]
  info.forEach(([l, v], i) => { A.t(l, KI, y + i * 5.5, { size: 9.5 }); A.tm(': ' + v, KI + 30, y + i * 5.5, LB - 30, { size: 9.5 }) })
  y += info.length * 5.5 + 3
  const x = [KI, KI + 8, KI + 100, KI + 120, KI + 148, KA]
  A.kotak(KI, y, LB, 6.5, { garis: TINTA })
  ;['No.', 'Deskripsi', 'Kuantitas', 'Harga Satuan', 'Total'].forEach((s, i) => A.t(s, i < 2 ? x[i] + 1.5 : x[i + 1] - 1.5, y + 4.5, { size: 9, bold: true, align: i < 2 ? 'left' : 'right' }))
  A.kotak(KI, y + 6.5, LB, 6.5, { garis: TINTA })
  A.t('1', x[0] + 4, y + 11, { size: 9, align: 'center' }); A.tm(d.uraian[0] || '', x[1] + 1.5, y + 11, x[2] - x[1] - 3, { size: 9 })
  A.t(String(inv.pax), x[3] - 10, y + 11, { size: 9, align: 'center' }); A.t('Rp' + angka(inv.harga), x[4] - 1.5, y + 11, { size: 9, align: 'right' }); A.t('Rp' + angka(inv.subtotal), KA - 1.5, y + 11, { size: 9, align: 'right' })
  for (let i = 1; i < 5; i++) A.garis(x[i], y, x[i], y + 13)
  y += 21
  A.t('Pembayaran :' + (d.rek[0] ? ' Transfer ke ' + d.rek[0] : ''), KI + 1, y, { size: 9.5, bold: true })
  A.t('Rincian Pembayaran', KI + 1, y + 7, { size: 9.5 })
  const sesudah = 30 + (d.hormat ? 28 : 0)
  const yAwal = y + 9
  y = riwayat(A, d.note, KI + 1, 110, yAwal, bawah - yAwal - sesudah, (b, i, x0, y1, h, w) => {
    A.t(`${i + 1}. ${b.tanggal}${b.bank ? ' (' + b.bank + ')' : ''}`, x0, y1, { size: h }); A.t('Rp' + angka(b.nominal), x0 + w, y1, { size: h, align: 'right' })
  }) + 3
  const ring = [['Sub-total', inv.subtotal], ['Diskon', inv.diskon], ['Total', inv.total], ['Dibayar', d.bayar], ['Kekurangan', d.sisa]]
  ring.forEach(([l, v], i) => { A.t(l + ' :', KA - 38, y + i * 5, { size: 9.5, bold: true, align: 'right', color: l === 'Kekurangan' ? MERAH : TINTA }); A.t('Rp' + angka(v), KA, y + i * 5, { size: 9.5, align: 'right', bold: l === 'Kekurangan' }) })
  if (d.rek.length > 1) rekeningDi(A, d, KI + 1, y, { judul: 'Rekening:', size: 9 })
  hormatDi(A, d, KA, y + ring.length * 5 + 6, 'right')
}

// 6. Judul kecil tebal, kotak tanggal dan status pembayaran, KEPADA rata kanan, RINCIAN TRANSAKSI berkepala hitam,
// tiga baris ringkasan berlatar hitam, Riwayat Pembayaran, lalu tujuan transfer berbutir.
function c6(doc, inv, isian, y, bawah, ctx) {
  const A = alat(doc, ctx, 'helvetica'), d = data(inv, isian), { KI, KA, LB } = A
  const HITAM = hex('161616'), LEMBUT = hex('F9F9F9'), MERAH = hex('FF0000')
  A.t(d.judul, KI, y + 3, { size: 10.5, bold: true })
  A.kotak(KI, y + 6, 46, 25, { garis: [190, 190, 190], tebal: 0.2 })
  A.t(d.judul + ' ' + inv.nomor, KI + 2, y + 12, { size: 9, bold: true }); A.t('Invoice Date: ' + inv.tanggal, KI + 2, y + 18, { size: 8.5 })
  A.t('Status Pembayaran :', KI + 2, y + 27, { size: 8 }); A.t(d.sisa > 0 ? 'BELUM LUNAS' : 'LUNAS', KI + 30, y + 27, { size: 8, bold: true, color: d.sisa > 0 ? MERAH : hex('008000') })
  A.t('KEPADA', KA, y + 37, { size: 9.5, bold: true, align: 'right' }); A.tm(d.kepada, KA, y + 43, 110, { size: 9.5, align: 'right' })
  y += 55
  A.t('RINCIAN TRANSAKSI:', KI, y, { size: 9.5, bold: true })
  y += 4
  const xJ = KA - 44
  A.kotak(KI, y, LB, 7, { isi: HITAM })
  A.t('DESKRIPSI', (KI + xJ) / 2, y + 4.8, { size: 9, bold: true, color: PUTIH, align: 'center' }); A.t('JUMLAH TAGIHAN', (xJ + KA) / 2, y + 4.8, { size: 9, bold: true, color: PUTIH, align: 'center' })
  const ur = uraianSel(A, d, xJ - KI - 6, 8.5, 5)
  A.tm(`${ur[0] || ''} ${inv.pax}PAX`, KI + 3, y + 12, xJ - KI - 6, { size: 8.5 }); A.t('IDR ' + angka(inv.subtotal) + ',00', KA - 2, y + 12, { size: 8.5, align: 'right' })
  const hRinci = Math.max(10, (ur.length - 1) * 4.4 + 8)
  A.garis(KI, y + 15, KA, y + 15, [210, 210, 210], 0.2)
  A.kotak(KI, y + 15, LB, hRinci, { isi: LEMBUT })
  ur.slice(1).forEach((u, i) => A.t(u, KI + 6, y + 20 + i * 4.4, { size: 7.5 }))
  A.kotak(KI, y + 7, LB, 8 + hRinci, { garis: [210, 210, 210], tebal: 0.2 }); A.garis(xJ, y + 7, xJ, y + 15 + hRinci, [210, 210, 210], 0.2)
  y += 15 + hRinci
  const ring = [['Total Tagihan', inv.total], ['Pembayaran Diterima', d.bayar], ['Kekurangan Pembayaran', d.sisa]]
  ring.forEach(([l, v], i) => {
    A.kotak(KI, y + i * 6.5, LB, 6, { isi: HITAM }); A.garis(KI + 55, y + i * 6.5, KI + 55, y + i * 6.5 + 6, PUTIH, 0.3); A.garis(xJ, y + i * 6.5, xJ, y + i * 6.5 + 6, PUTIH, 0.3)
    A.t(l, KI + 3, y + i * 6.5 + 4.3, { size: 9, bold: true, color: PUTIH }); A.t('IDR ' + angka(v) + ',00', KA - 2, y + i * 6.5 + 4.3, { size: 9, bold: true, color: PUTIH, align: 'right' })
  })
  y += ring.length * 6.5 + 8
  const sesudah = (d.rek.length ? 10 + d.rek.length * 4.8 : 0) + (d.hormat ? 26 : 0)
  if (d.note.length) {
    A.t('Riwayat Pembayaran Dilakukan', KI, y, { size: 9, bold: true })
    y = riwayat(A, d.note, KI, LB * 0.6, y + 1, bawah - y - sesudah - 6, (b, i, x0, y1, h) => {
      A.t(`${b.tanggal} ${b.bank || 'Transfer'} Rp. ${angka(b.nominal)}`, x0, y1, { size: h + 1 })
    }) + 5
  }
  if (d.rek.length) {
    A.t('Untuk pembayaran dapat ke kantor kami ataupun transfer ditujukan ke :', KI, y, { size: 8.5, bold: true })
    d.rek.forEach((r, i) => { doc.setFillColor(...TINTA); doc.circle(KI + 2, y + 4.2 + i * 4.8, 0.5, 'F'); A.t(r, KI + 4, y + 5 + i * 4.8, { size: 9 }) })
  }
  hormatDi(A, d, KA, y + (d.rek.length ? 8 : 0), 'right')
}

// 7. Judul kecil di kiri, nomor dan TO rata kanan, tanggal, tabel bergaris tebal berkepala abu, lalu di bawahnya Note
// (riwayat pembayaran "TF (tgl) = Rp...") di kiri dan TOTAL INVOICE serta terbilang merah di kanan.
function c7(doc, inv, isian, y, bawah, ctx) {
  const A = alat(doc, ctx, 'helvetica'), d = data(inv, isian), { KI, KA, LB } = A
  const ABU3 = hex('D9D9D9'), MERAH = hex('FF0000')
  A.t(d.judul, KI, y + 3, { size: 10 })
  A.t('No: ' + inv.nomor, KA, y + 8, { size: 10, align: 'right' })
  A.t('TO: ', KA - A.lebar(d.kepada, 9.5, true), y + 13, { size: 9, align: 'right' }); A.tm(d.kepada, KA, y + 13, 90, { size: 9.5, bold: true, align: 'right' })
  A.t('Date', KI + 8, y + 17, { size: 9 }); A.t(': ' + inv.tanggal, KI + 22, y + 17, { size: 9 })
  y += 19
  const x = [KI, KI + 8, KI + 98, KI + 117, KI + 142, KA]
  A.kotak(KI, y, LB, 6, { isi: ABU3 })
  ;['NO', 'DESCRIPTION SERVICE', 'PAX', 'PRICE PER UNIT', 'TOTAL AMOUNT'].forEach((s, i) => A.t(s, (x[i] + x[i + 1]) / 2, y + 4.3, { size: i === 1 ? 9.5 : 8, bold: true, align: 'center' }))
  const ur = uraianSel(A, d, x[2] - x[1] - 4, 8.5, 8)
  const h = Math.max(16, ur.length * 4.4 + 6)
  ur.forEach((u, i) => A.t(u, x[1] + 2, y + 10 + i * 4.4, { size: 8.5, bold: i === 0 }))
  A.t('1', (x[0] + x[1]) / 2, y + 12, { size: 8.5, bold: true, align: 'center' }); A.t(String(inv.pax), (x[2] + x[3]) / 2, y + 12, { size: 10, bold: true, align: 'center' })
  A.t('Rp' + angka(inv.harga), (x[3] + x[4]) / 2, y + 12, { size: 9.5, bold: true, align: 'center' }); A.t('Rp' + angka(inv.subtotal), (x[4] + x[5]) / 2, y + 12, { size: 9.5, bold: true, align: 'center' })
  A.kotak(KI, y, LB, 6 + h, { garis: TINTA, tebal: 0.5 }); A.garis(KI, y + 6, KA, y + 6, TINTA, 0.5)
  for (let i = 1; i < 5; i++) A.garis(x[i], y, x[i], y + 6 + h, TINTA, 0.5)
  y += 6 + h
  // Kanan: total invoice berlatar abu, terbilang merah miring.
  A.kotak(x[2], y, KA - x[2], 6.5, { isi: ABU3, garis: TINTA, tebal: 0.5 }); A.garis(x[4], y, x[4], y + 6.5, TINTA, 0.5)
  A.t('TOTAL INVOICE', (x[2] + x[4]) / 2, y + 4.7, { size: 10.5, bold: true, align: 'center' }); A.t('Rp' + angka(inv.total), (x[4] + x[5]) / 2, y + 4.7, { size: 10.5, bold: true, align: 'center' })
  const tb = A.pecah('TERBILANG : #' + d.terbilang.toUpperCase() + '#', KA - x[2] - 4, 8.5, true)
  tb.slice(0, 4).forEach((s, i) => A.t(s, x[2] + 2, y + 11.5 + i * 4.4, { size: 8.5, bold: true, italic: true, color: MERAH }))
  if (inv.diskon) A.t('Diskon: ' + rp(inv.diskon) + ' (dari ' + rp(inv.subtotal) + ')', x[2] + 2, y + 11.5 + Math.min(4, tb.length) * 4.4, { size: 8, color: ABU })
  // Kiri: Note berisi riwayat pembayaran.
  A.t('Note:', KI + 3, y + 5, { size: 9.5, bold: true, color: MERAH }); A.garis(KI + 3, y + 5.8, KI + 3 + A.lebar('Note:', 9.5, true), y + 5.8, MERAH, 0.3)
  const sesudah = (d.rek.length ? 8 + d.rek.length * 4.6 : 0) + (d.hormat ? 28 : 4)
  const yAkhir = riwayat(A, d.note, KI + 3, x[2] - KI - 6, y + 6, bawah - y - sesudah - 10, (b, i, x0, y1, hh) => {
    A.t(`${/cash|tunai/i.test(b.bank) ? 'CASH' : 'TF'} (${b.tanggal}) = Rp.${angka(b.nominal)}`, x0, y1, { size: hh, bold: true })
  })
  const yKotak = Math.max(yAkhir + 2, y + 26)
  A.kotak(x[2], y + 6.5, KA - x[2], yKotak - y - 6.5, { garis: TINTA, tebal: 0.5 }); A.garis(KI, y, KI, yKotak, TINTA, 0.5)
  y = yKotak + 8
  rekeningDi(A, d, KI, y, { size: 9 })
  hormatDi(A, d, KA, y, 'right')
}

// 8. Pita abu muda dengan judul rata kanan, kotak tanggal dan KEPADA, RINCIAN TRANSAKSI berkepala abu, ringkasan
// berlatar abu, RIWAYAT PEMBAYARAN berkepala abu (Payment n - tanggal), lalu tujuan transfer berbutir.
function c8(doc, inv, isian, y, bawah, ctx) {
  const A = alat(doc, ctx, 'helvetica'), d = data(inv, isian), { KI, KA, LB } = A
  const ABU4 = hex('BFBFBF'), MUDA = hex('F2F2F2')
  A.kotak(KI, y, LB, 5.5, { isi: MUDA })
  A.t(d.judul, KA - 1, y + 4.2, { size: 10, bold: true, align: 'right' })
  A.t('Date', KI, y + 13, { size: 9 }); A.t(': ' + inv.tanggal, KI + 13, y + 13, { size: 9 })
  A.t('No', KI, y + 18.5, { size: 9 }); A.t(': ' + inv.nomor, KI + 13, y + 18.5, { size: 9 })
  A.t('KEPADA', KI, y + 27, { size: 9.5, bold: true }); A.tm(d.kepada, KI, y + 33, 110, { size: 10 })
  y += 44
  A.t('RINCIAN TRANSAKSI', KI, y, { size: 10 })
  y += 4
  A.kotak(KI, y, LB, 6.5, { isi: ABU4 })
  A.t('ITEM TAGIHAN', KI + 75, y + 4.6, { size: 9, bold: true, color: PUTIH, align: 'center' }); A.t('JUMLAH TAGIHAN', KA - 2, y + 4.6, { size: 9, bold: true, color: PUTIH, align: 'right' })
  const ur = uraianSel(A, d, 120, 8.5, 6)
  A.tm(`${ur[0] || ''} – ${inv.pax} PAX`, KI + 3, y + 11.5, 125, { size: 8.5 }); A.t('IDR ' + angka(inv.subtotal) + ',00', KA - 2, y + 11.5, { size: 8.5, align: 'right' })
  ur.slice(1).forEach((u, i) => A.t(u, KI + 3, y + 16.5 + i * 5, { size: 8.5, italic: i > 0 }))
  A.t(`${inv.pax} x ${rp(inv.harga)}`, KI + 3, y + 16.5 + (ur.length - 1) * 5, { size: 8.5, italic: true, color: ABU })
  y += 21 + ur.length * 5
  const ring = [['TOTAL TAGIHAN', inv.total], ['PEMBAYARAN', d.bayar], ['KEKURANGAN PEMBAYARAN', d.sisa]]
  A.kotak(KI, y, LB, ring.length * 5.5 + 1, { isi: ABU4 })
  ring.forEach(([l, v], i) => { A.t(l, KI + 3, y + 4.3 + i * 5.5, { size: 9, bold: true, color: PUTIH }); A.t('IDR ' + angka(v) + ',00', KA - 2, y + 4.3 + i * 5.5, { size: 9, bold: true, color: PUTIH, align: 'right' }) })
  if (inv.diskon) A.t('Diskon ' + rp(inv.diskon), KA - 2, y + ring.length * 5.5 + 5, { size: 8, color: ABU, align: 'right' })
  y += ring.length * 5.5 + 10
  const sesudah = (d.rek.length ? 10 + d.rek.length * 4.8 : 0) + (d.hormat ? 26 : 0)
  if (d.note.length) {
    A.t('RIWAYAT PEMBAYARAN', KI, y, { size: 9.5, bold: true })
    A.kotak(KI, y + 4, LB, 6, { isi: ABU4 }); A.t('DESKRIPSI', KI + 2, y + 8.2, { size: 9, bold: true, color: PUTIH }); A.t('PEMBAYARAN', KI + 132, y + 8.2, { size: 9, bold: true, color: PUTIH, align: 'center' })
    y = riwayat(A, d.note, KI + 2, LB - 4, y + 10, bawah - y - sesudah - 14, (b, i, x0, y1, h, w) => {
      A.t(`Payment ${i + 1} - ${b.tanggal} ${b.bank || 'Transfer'}`, x0, y1, { size: h }); A.t('Rp. ' + angka(b.nominal), x0 + w, y1, { size: h, align: 'right' })
    }) + 6
  }
  if (d.rek.length) {
    A.t('Untuk pembayaran melalui transfer dapat ditujukan ke :', KI, y, { size: 9, bold: true })
    d.rek.forEach((r, i) => { doc.setFillColor(...TINTA); doc.circle(KI + 2, y + 4.2 + i * 4.8, 0.5, 'F'); A.t(r, KI + 4, y + 5 + i * 4.8, { size: 9.5 }) })
  }
  hormatDi(A, d, KA, y + (d.rek.length ? 8 : 0), 'right')
}

// 9. Judul besar serif, nama dan Tagihan Kepada, nomor dan tanggal, kepala tabel merah, rincian tanpa garis, TOTAL,
// PEMBAYARAN dengan daftar transfer, pita TAGIHAN merah, Note, Finance Dept, lalu Transfer Kepada.
function c9(doc, inv, isian, y, bawah, ctx) {
  const A = alat(doc, ctx, 'times'), d = data(inv, isian), { KI, KA, LB } = A
  const MERAH = hex('C00000')
  A.t(d.judul, KI, y + 6, { size: 20, bold: true })
  A.t('Tagihan Kepada', KI, y + 13, { size: 10, bold: true }); A.t('Name', KI + 30, y + 13, { size: 9.5 }); A.tm(d.kepada, KI + 44, y + 13, 100, { size: 9.5 })
  A.t('Invoice No.', KI, y + 21, { size: 9.5 }); A.t(inv.nomor, KI + 24, y + 21, { size: 9.5 })
  A.t('Date', KI, y + 26.5, { size: 9.5 }); A.t(inv.tanggal, KI + 24, y + 26.5, { size: 9.5 })
  y += 32
  const x = [KI, KI + 108, KI + 122, KI + 148, KA]
  A.kotak(KI, y, LB, 6, { isi: MERAH })
  ;['Deskripsi', 'Qty', 'Harga', 'Total'].forEach((s, i) => A.t(s, (x[i] + x[i + 1]) / 2, y + 4.3, { size: 9.5, bold: true, color: PUTIH, align: 'center' }))
  const ur = uraianSel(A, d, x[1] - KI - 4, 10, 6)
  ur.forEach((u, i) => A.t(u, KI + 2, y + 11 + i * 4.8, { size: 10, italic: i > 0 }))
  A.t(String(inv.pax), (x[1] + x[2]) / 2, y + 11, { size: 10, align: 'center' }); A.t('Rp' + angka(inv.harga), x[3] - 1, y + 11, { size: 10, align: 'right' }); A.t('Rp' + angka(inv.subtotal), KA - 1, y + 11, { size: 10, align: 'right' })
  y += 11 + ur.length * 4.8 + 4
  if (inv.diskon) { A.t('DISKON', KI, y, { size: 10 }); A.t('(Rp' + angka(inv.diskon) + ')', KI + 30, y, { size: 10 }); y += 5 }
  A.t('TOTAL', KI, y, { size: 10 }); A.t('Rp' + angka(inv.total), KI + 30, y, { size: 10 })
  A.t('PEMBAYARAN', KI, y + 5, { size: 10 }); A.t('Rp' + angka(d.bayar), KI + 30, y + 5, { size: 10 })
  const sesudah = 16 + 14 + (d.rek.length ? 8 + d.rek.length * 5 : 0) + (d.hormat ? 4 : 0)
  y = riwayat(A, d.note, KI, 90, y + 5.5, bawah - y - sesudah - 6, (b, i, x0, y1, h, w) => {
    A.t(`${/cash|tunai/i.test(b.bank) ? 'Cash' : 'Transfer'} ${b.tanggal}`, x0, y1, { size: h + 0.5 }); A.t('Rp' + angka(b.nominal), x0 + w, y1, { size: h + 0.5, align: 'right' })
  })
  A.kotak(KI, y + 0.5, LB, 5.5, { isi: MERAH })
  A.t('TAGIHAN', KI + 1, y + 4.6, { size: 10, color: PUTIH }); A.t('Rp' + angka(d.sisa), KI + 30, y + 4.6, { size: 10, color: PUTIH })
  y += 14
  A.t('Note', KI + 1, y, { size: 10 })
  A.t('Pelunasan invoice paling lambat 1 minggu sebelum keberangkatan', KI + 3, y + 5, { size: 7.5 })
  if (d.hormat) { const jab = d.jabatan || 'Finance Dept.'; A.t(jab, KI + 1, y + 11, { size: 8, bold: true }); A.t(d.hormat.toUpperCase(), KI + 4 + A.lebar(jab, 8, true), y + 11, { size: 8, bold: true }) }
  y += 18
  if (d.rek.length) { A.t('Transfer Kepada:', KI + 1, y, { size: 10.5 }); d.rek.forEach((r, i) => A.t(r, KI + 1, y + 5.5 + i * 5, { size: 10.5 })) }
}

// 10. Judul hijau rata kanan, TO, nomor dan tanggal, nama, tabel bergaris berkepala hijau toska, kotak Note di kiri
// dengan TOTAL/PAYEMENT/BILL di kanan, lalu tabel Bank Details.
function c10(doc, inv, isian, y, bawah, ctx) {
  const A = alat(doc, ctx, 'helvetica'), d = data(inv, isian), { KI, KA, LB } = A
  const TOSKA = hex('008080'), HIJAU = hex('008000')
  A.t(d.judul, KA, y + 4, { size: 11, color: HIJAU, align: 'right' })
  A.t('TO', KI + 4, y + 12, { size: 11, color: TINTA })
  A.t('Invoice No', KI + 3, y + 22, { size: 8.5 }); A.t(inv.nomor, KI + 23, y + 22, { size: 10, bold: true })
  A.t('Invoice Date', KI + 3, y + 26.5, { size: 7.5 }); A.t(inv.tanggal, KI + 23, y + 26.5, { size: 7.5 })
  A.tm(d.kepada, KI + 5, y + 35, LB - 10, { size: 11 })
  y += 42
  const x = [KI, KI + 100, KI + 128, KI + 165 - 15, KA]
  A.kotak(KI, y, LB, 6, { isi: TOSKA })
  ;['DESCRIPTION', 'QTY', 'PRICE', 'TOTAL'].forEach((s, i) => A.t(s, (x[i] + x[i + 1]) / 2, y + 4.2, { size: 8, color: PUTIH, align: 'center' }))
  const ur = uraianSel(A, d, x[1] - KI - 4, 7.5, 10)
  const h = Math.max(20, ur.length * 4.2 + 6)
  ur.forEach((u, i) => A.t(u, KI + 1.5, y + 10 + i * 4.2, { size: 7.5 }))
  A.t(String(inv.pax), (x[1] + x[2]) / 2, y + 10, { size: 7.5, align: 'center' }); A.t('Rp ' + angka(inv.harga), (x[2] + x[3]) / 2, y + 10, { size: 7.5, align: 'center' }); A.t('Rp ' + angka(inv.subtotal), KA - 1.5, y + 10, { size: 7.5, align: 'right' })
  A.kotak(KI, y, LB, 6 + h, { garis: TINTA, tebal: 0.3 }); for (let i = 1; i < 4; i++) A.garis(x[i], y, x[i], y + 6 + h)
  y += 6 + h + 5
  // Ringkasan di kanan, Note (riwayat pembayaran) di kiri dalam kotak.
  const xR = KI + 122
  const ring = [['TOTAL', 'Rp ' + angka(inv.total)], ...(inv.diskon ? [['DISKON', '(Rp ' + angka(inv.diskon) + ')']] : []), ['PAYEMENT', 'Rp ' + angka(d.bayar)], ['BILL', d.sisa ? 'Rp ' + angka(d.sisa) : 'Rp -']]
  ring.forEach(([l, v], i) => { A.kotak(xR, y + i * 5.5, KA - xR, 5.5, { garis: TINTA, tebal: 0.3 }); A.garis(xR + 21, y + i * 5.5, xR + 21, y + i * 5.5 + 5.5); A.t(l, xR + 2, y + 4 + i * 5.5, { size: 8, bold: true }); A.t(v, KA - 1.5, y + 4 + i * 5.5, { size: 8, bold: true, align: 'right' }) })
  A.t('Note :' + (d.note.length ? '' : ' -'), KI + 6, y + 5, { size: 7.5 })
  const sesudah = (d.rek.length ? 12 + d.rek.length * 5.5 : 4) + (d.hormat ? 28 : 0)
  const yAkhir = riwayat(A, d.note, KI + 6, xR - KI - 14, y + 5.5, bawah - y - sesudah - 8, (b, i, x0, y1, hh, w) => {
    A.t(`${b.tanggal}${b.bank ? ' ' + b.bank : ''}`, x0, y1, { size: hh }); A.t('Rp ' + angka(b.nominal), x0 + w, y1, { size: hh, align: 'right' })
  })
  const yBank = Math.max(yAkhir + 2, y + ring.length * 5.5 + 2)
  A.garis(KI, y, xR, y); A.garis(KI, y, KI, yBank)
  y = yBank
  if (d.rek.length) {
    A.t('Bank Details:', KI + 6, y + 4.5, { size: 8 })
    d.rek.forEach((r, i) => { A.kotak(KI + 4, y + 6 + i * 5.5, 125, 5.5, { garis: TINTA, tebal: 0.3 }); A.garis(KI + 4, y + 11.5 + i * 5.5, KI + 129, y + 11.5 + i * 5.5, TINTA, 0.6); A.t(i === 0 ? 'Rekening' : '', KI + 6, y + 10 + i * 5.5, { size: 7.5, bold: true }); A.t(r, KI + 44, y + 10 + i * 5.5, { size: 7.5, bold: true }) })
    A.kotak(KI, y, LB, 9 + d.rek.length * 5.5, { garis: [190, 190, 190], tebal: 0.2 })
    y += 9 + d.rek.length * 5.5
  }
  hormatDi(A, d, KA, y + 8, 'right')
}

export const GAMBAR_CONTOH = [c1, c2, c3, c4, c5, c6, c7, c8, c9, c10]
