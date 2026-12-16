// Template 23–34: meniru susunan contoh invoice tim nomor 23–34 (lihat invoiceContoh.js untuk aturan umum).
// Yang ditiru hanya susunan (letak judul, tabel, warna kepala, ringkasan, label); isian tetap dari invoice.
import { alat, data, uraianSel, riwayat, rekeningDi, jabatanDi, hex, angka, rp, TINTA, PUTIH } from './invoiceContoh.js'

// Kolom dari proporsi lebar isi: [0, .1, ..., 1] → x mutlak.
const kolom = (A, p) => p.map(v => A.KI + v * A.LB)
// Garis dasar teks supaya tampak di tengah baris setinggi h.
const tengah = (y, h, size) => y + h / 2 + size * 0.13
// Bingkai tabel dan garis tegak di antara kolom xs (dari y1 sampai y2).
function bingkai(A, xs, y1, y2, warna = TINTA, tebal = 0.3) {
  A.kotak(xs[0], y1, xs[xs.length - 1] - xs[0], y2 - y1, { garis: warna, tebal })
  xs.slice(1, -1).forEach(x => A.garis(x, y1, x, y2, warna, tebal))
}
// Angka Romawi untuk urutan DP (DP I, DP II, ...).
function romawi(n) {
  const r = [[50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']]
  let s = ''
  for (const [v, h] of r) while (n >= v) { s += h; n -= v }
  return s
}
const caraBayar = b => /cash|tunai/i.test(b.bank || '') ? 'CASH' : 'TF'
// Teks serif (times) untuk template yang mencampur huruf sans dan serif.
const serif = doc => (v, x, y, o = {}) => {
  doc.setFont('times', o.bold ? 'bold' : 'normal'); doc.setFontSize(o.size || 9); doc.setTextColor(...(o.color || TINTA))
  doc.text(String(v), x, y, { align: o.align || 'left' })
}

// Daftar pembayaran sebagai baris tabel: tiap baris setinggi a.baris dengan teks di tengahnya, garis pemisah antarbaris
// selebar x1..x2 (bila baris cukup tinggi). Mengembalikan { y: bawah daftar, satu: true bila satu kolom } supaya
// pemanggil hanya menggambar garis tegak antarkolom bila daftar tidak dipecah dua.
function barisTabel(A, note, x0, w, y0, ruang, tulis, { x1 = x0, x2 = x0 + w, warna = TINTA, tebal = 0.2 } = {}) {
  if (!note.length) return { y: y0, satu: true }
  let b = 0, satu = true
  const yAkhir = riwayat(A, note, x0, w, y0, ruang, (n, i, x, yy, h, wk, bb) => {
    b = bb; satu = Math.abs(wk - w) < 0.01
    tulis(n, i, x, yy - bb * 0.3, h, wk, bb)
    if (x === x0 && bb >= 2.5) A.garis(x1, yy, x2, yy, warna, tebal)
  })
  return { y: yAkhir - 0.6 * b, satu }
}

// 23. Judul besar abu kebiruan rata kanan dengan Date/No di kiri, Tagihan Kepada, tabel bergaris berkepala krem,
// Pembayaran (rekening) di kiri dan ringkasan bertitik dua (Sub total, DP I TF ..., Total Pembayaran) di kanan dengan
// Sisa Pembayaran berlatar krem, lalu "Hormat Kami," sebaris dengan namanya.
function c23(doc, inv, isian, y, bawah, ctx) {
  const A = alat(doc, ctx, 'helvetica'), d = data(inv, isian), { KI, KA, LB } = A
  const KREM = hex('DDD9C3'), BATU = hex('323E4F')
  A.t(d.judul, KA, y + 8, { size: 20, bold: true, color: BATU, align: 'right' })
  A.t('Date', KI + 8, y + 3, { size: 9 }); A.t(':', KI + 20, y + 3, { size: 9 }); A.t(inv.tanggal, KI + 28, y + 3, { size: 9 })
  A.t('No', KI + 10, y + 8.5, { size: 9 }); A.t(':', KI + 20, y + 8.5, { size: 9 }); A.t(inv.nomor, KI + 28, y + 8.5, { size: 9 })
  A.t('Tagihan Kepada', KI + 3, y + 18, { size: 9.5, bold: true }); A.tm(d.kepada, KI + 3, y + 23, LB * 0.6, { size: 9.5, bold: true })
  y += 30
  const x = kolom(A, [0, 0.05, 0.495, 0.575, 0.785, 1])
  A.kotak(KI, y, LB, 7, { isi: KREM })
  ;['NO', 'DESCRIPTION', 'QTY', 'PRICE/PAX', 'AMOUNT'].forEach((s, i) => A.t(s, (x[i] + x[i + 1]) / 2, y + 4.9, { size: 9, bold: true, align: 'center' }))
  const ur = uraianSel(A, d, x[2] - x[1] - 4, 8, 5)
  const hU = Math.max(1, ur.length) * 4.2 + 5, yR = y + 7
  A.t('1', (x[0] + x[1]) / 2, yR + 5, { size: 8, align: 'center' })
  ur.forEach((u, i) => A.t(u, x[1] + 2, yR + 5 + i * 4.2, { size: 8 }))
  A.t(String(inv.pax), (x[2] + x[3]) / 2, yR + 5, { size: 8, align: 'center' })
  A.t(angka(inv.harga), x[4] - 2, yR + 5, { size: 8, align: 'right' }); A.t(angka(inv.subtotal), KA - 2, yR + 5, { size: 8, align: 'right' })
  // Sel deskripsi kedua yang kosong di bawah rincian, seperti contohnya.
  A.garis(x[1], yR + hU, x[2], yR + hU)
  const yB = yR + hU + 7
  bingkai(A, x, y, yB); A.garis(KI, yR, KA, yR)
  y = yB + 9
  // Kiri: rekening.
  const yKiri = rekeningDi(A, d, KI + 3, y + 1, { judul: 'Pembayaran:', size: 9, tebalIsi: true })
  // Kanan: ringkasan dengan titik dua sejajar.
  const xL = KI + LB * 0.5, xD = KI + LB * 0.82
  const baris = (l, v, yy, o = {}) => { A.tm(l, xL + 1, yy, xD - xL - 4, { size: 8.5, ...o }); A.t(':', xD, yy, { size: 8.5, ...o }); A.t(v, KA - 2, yy, { size: 8.5, align: 'right', ...o }) }
  baris('Sub total', angka(inv.subtotal), y + 1)
  let yy = y + 1
  if (inv.diskon) { yy += 4.8; baris('Diskon', '(' + angka(inv.diskon) + ')', yy) }
  const sesudah = 5 + 7 + 6 + (d.hormat ? 10 + (d.jabatan ? 4.5 : 0) : 0)
  yy = riwayat(A, d.note, xL + 1, KA - xL - 3, yy, bawah - yy - sesudah, (b, i, x0, y1, h, w) => {
    const satu = w > 60
    A.tm(`DP ${romawi(i + 1)} ${caraBayar(b)} ${b.tanggal}`, x0, y1, satu ? xD - x0 - 3 : w * 0.6, { size: h })
    if (satu) { A.t(':', xD, y1, { size: h }); A.t(angka(b.nominal), KA - 2, y1, { size: h, align: 'right' }) } else A.t(angka(b.nominal), x0 + w, y1, { size: h, align: 'right' })
  }) + 4.4
  baris('Total Pembayaran', angka(d.bayar), yy)
  A.kotak(xL, yy + 2, KA - xL, 6.5, { isi: KREM })
  baris('Sisa Pembayaran', 'Rp. ' + angka(d.sisa), yy + 6.6, { bold: true })
  y = Math.max(yKiri, yy + 8.5) + 8
  if (d.hormat) { A.t('Hormat Kami,', KI + 1, y, { size: 8.5 }); A.tm(d.hormat, KI + 2 + A.lebar('Hormat Kami,', 8.5), y, LB / 2, { size: 8.5, bold: true }); jabatanDi(A, d, KI + 1, y + 4.5, 'left', 8.5) }
}

// 24. Judul polos kecil, INVOICE NO./DATE/KEPADA bertitik dua, keterangan PURCHASE ORDER toska, tabel bergaris berkepala
// biru muda dengan baris TOTAL abu, PAYMENT DETAIL berkepala sama, TOTAL PAYMENT dan TOTAL BILL abu, kalimat penutup,
// lalu kotak biru berisi tujuan transfer di tengah.
function c24(doc, inv, isian, y, bawah, ctx) {
  const A = alat(doc, ctx, 'helvetica'), d = data(inv, isian), { KI, KA, LB } = A
  const BIRU = hex('95B3D7'), ABU3 = hex('D9D9D9'), TOSKA = hex('31849B')
  A.t(d.judul, KI, y + 3, { size: 9.5 })
  ;[['INVOICE NO.', inv.nomor], ['INVOICE DATE', inv.tanggal], ['KEPADA', d.kepada]].forEach(([l, v], i) => { A.t(l, KI + 4, y + 11 + i * 5, { size: 9.5 }); A.tm(': ' + v, KI + 33, y + 11 + i * 5, LB - 36, { size: 9.5 }) })
  A.t('PURCHASE ORDER', KI + 1, y + 28, { size: 9, color: TOSKA })
  y += 30
  const x = kolom(A, [0, 0.07, 0.52, 0.62, 0.81, 1])
  A.kotak(KI, y, LB, 6, { isi: BIRU })
  ;['NO', 'ORDER', 'PAX', 'NOMINAL', 'TOTAL'].forEach((s, i) => A.t(s, (x[i] + x[i + 1]) / 2, y + 4.2, { size: 8, bold: true, align: 'center' }))
  const ur = uraianSel(A, d, x[2] - x[1] - 4, 8.5, 6)
  const yR = y + 6, hR = Math.max(1, ur.length) * 4.6 + 5
  A.t('1', (x[0] + x[1]) / 2, yR + 5, { size: 8.5, bold: true, align: 'center' })
  ur.forEach((u, i) => A.t(i === 0 ? u.toUpperCase() : u, x[1] + 2, yR + 5 + i * 4.6, { size: 8.5, bold: true }))
  A.t(String(inv.pax), (x[2] + x[3]) / 2, yR + 5, { size: 8.5, bold: true, align: 'center' })
  A.t('Rp', x[3] + 2, yR + 5, { size: 8.5, bold: true }); A.t(angka(inv.harga), x[4] - 2, yR + 5, { size: 8.5, bold: true, align: 'right' })
  A.t('Rp', x[4] + 2, yR + 5, { size: 8.5, bold: true }); A.t(angka(inv.subtotal), KA - 2, yR + 5, { size: 8.5, bold: true, align: 'right' })
  let yy = yR + hR
  const akhir = [...(inv.diskon ? [['DISKON', '(' + angka(inv.diskon) + ')', null]] : []), ['TOTAL', angka(inv.total), ABU3]]
  akhir.forEach(([l, v, isi]) => {
    if (isi) A.kotak(KI, yy, LB, 6, { isi })
    A.garis(KI, yy, KA, yy); A.t(l, KI + 1, yy + 4.3, { size: 8.5, bold: true })
    A.t('Rp', x[4] + 2, yy + 4.3, { size: 8.5, bold: true }); A.t(v, KA - 2, yy + 4.3, { size: 8.5, bold: true, align: 'right' })
    yy += 6
  })
  bingkai(A, x, y, yR + hR); A.kotak(KI, yR + hR, LB, yy - yR - hR, { garis: TINTA }); A.garis(KI, yR, KA, yR)
  x.slice(2, -1).forEach(xx => A.garis(xx, yR + hR, xx, yy))
  y = yy
  A.t('PAYMENT DETAIL', KI + 1, y + 4.5, { size: 8.5, bold: true, color: TOSKA })
  A.kotak(KI, y, LB, 6, { garis: TINTA })
  y += 6
  const xp = kolom(A, [0, 0.07, 0.53, 1])
  A.kotak(KI, y, LB, 6, { isi: BIRU })
  ;['NO', 'ORDER', 'TOTAL'].forEach((s, i) => A.t(s, (xp[i] + xp[i + 1]) / 2, y + 4.2, { size: 8, bold: true, align: 'center' }))
  const hKotak = d.hormat ? 28 : 10, hKaki = d.rek.length ? 7 + d.rek.length * 4.6 : 0
  const sesudah = 12 + hKotak + hKaki + 2
  const yP = y + 6
  const daftar = barisTabel(A, d.note, KI, LB, yP, bawah - yP - sesudah, (b, i, x0, y1, h, w) => {
    if (w < LB - 1) { A.t(`${i + 1}. ${b.tanggal}${b.bank ? ' ' + b.bank : ''}`, x0 + 1, y1, { size: h, bold: true }); A.t('Rp ' + angka(b.nominal), x0 + w - 1, y1, { size: h, bold: true, align: 'right' }); return }
    A.t(String(i + 1), (xp[0] + xp[1]) / 2, y1, { size: h, bold: true, align: 'center' })
    A.tm(`DEPOSIT TGL ${b.tanggal}${b.bank ? ' ' + b.bank : ''}`, (xp[1] + xp[2]) / 2, y1, xp[2] - xp[1] - 4, { size: h, bold: true, align: 'center' })
    A.t('Rp', KI + LB * 0.795 + 2, y1, { size: h, bold: true }); A.t(angka(b.nominal), KA - 2, y1, { size: h, bold: true, align: 'right' })
  }, { x1: KI, x2: KA })
  if (daftar.satu) bingkai(A, xp, y, daftar.y); else A.kotak(KI, y, LB, daftar.y - y, { garis: TINTA })
  A.garis(KI, yP, KA, yP)
  y = daftar.y
  const xV = KI + LB * 0.795
  ;[['TOTAL PAYMENT', d.bayar, null], ['TOTAL BILL', d.sisa, ABU3]].forEach(([l, v, isi], i) => {
    const yb = y + i * 6
    if (isi) A.kotak(KI, yb, LB, 6, { isi })
    A.kotak(KI, yb, LB, 6, { garis: TINTA }); A.garis(xV, yb, xV, yb + 6)
    A.t(l, (KI + xV) / 2, yb + 4.3, { size: i ? 8 : 9, bold: true, align: 'center' })
    A.t('Rp', xV + 2, yb + 4.3, { size: 8.5, bold: true }); A.t(angka(v), KA - 2, yb + 4.3, { size: 8.5, bold: true, align: 'right' })
  })
  y += 12
  // Kotak penutup: kalimat terima kasih dan Hormat kami di kanan.
  A.kotak(KI, y, LB, hKotak, { garis: TINTA })
  A.t('Demikian rincian ini kami buat, terima kasih atas perhatiannya.', KI + 3, y + 4.5, { size: 8.5 })
  if (d.hormat) { A.t('Hormat kami,', xV, y + 10, { size: 8.5, bold: true }); A.tm(d.hormat, xV, y + hKotak - (d.jabatan ? 7 : 3), KA - xV - 2, { size: 8.5, bold: true }); jabatanDi(A, d, xV, y + hKotak - 3, 'left', 8.5) }
  y += hKotak
  if (d.rek.length) {
    A.kotak(KI, y, LB, hKaki, { isi: BIRU, garis: TINTA })
    A.t('PEMBAYARAN DAPAT DI TRANSFER MELALUI', KI + LB / 2, y + 4.8, { size: 8.5, bold: true, align: 'center' })
    d.rek.forEach((r, i) => A.tm(r.toUpperCase(), KI + LB / 2, y + 9.4 + i * 4.6, LB - 6, { size: 8.5, bold: true, align: 'center' }))
  }
}

// 25. Judul biru kecil, Kepada, Tanggal tebal dan Invoice No lebih besar, tabel bergaris tebal berkepala biru (huruf putih
// tebal miring) dengan kolom IDR terpisah, baris Grand Total, Total Payment yang tinggi (berisi daftar pembayaran),
// Total Bill Payment, tujuan transfer di tengah, lalu Hormat Kami.
function c25(doc, inv, isian, y, bawah, ctx) {
  const A = alat(doc, ctx, 'helvetica'), d = data(inv, isian), { KI, KA, LB } = A
  const BIRU = hex('4472C4')
  A.t(d.judul, KI, y + 3, { size: 9.5, color: BIRU })
  A.t('Kepada', KI + 6, y + 13, { size: 7.5 }); A.tm(': ' + d.kepada, KI + 25, y + 13, LB - 28, { size: 7.5 })
  A.t('Tanggal', KI + 6, y + 23, { size: 7.5 }); A.t(': ' + inv.tanggal, KI + 32, y + 23, { size: 7.5, bold: true })
  A.t('Invoice No', KI + 6, y + 28, { size: 10.5 }); A.t(': ' + inv.nomor, KI + 32, y + 28, { size: 10.5 })
  if (d.tempo) { A.t('Due Date', KI + 6, y + 33, { size: 7.5 }); A.t(': ' + d.tempo.toUpperCase(), KI + 32, y + 33, { size: 7.5, bold: true }); y += 4 }
  y += 36
  const x = kolom(A, [0, 0.08, 0.51, 0.6, 0.77, 0.83, 1])
  A.kotak(KI, y, LB, 6, { isi: BIRU })
  ;[['No.', 0, 1], ['Description', 1, 2], ['Qty', 2, 3], ['Unit Price', 3, 4], ['Amount', 4, 6]].forEach(([s, a, b]) => A.t(s, a === 1 ? x[1] + 2 : (x[a] + x[b]) / 2, y + 4.3, { size: 8.5, bold: true, italic: true, color: PUTIH, align: a === 1 ? 'left' : 'center' }))
  const ur = uraianSel(A, d, x[2] - x[1] - 4, 7.5, 7)
  const yR = y + 6, hR = Math.max(1, ur.length) * 4 + 6
  ur.forEach((u, i) => A.t(u, x[1] + 2, yR + 5 + i * 4, { size: 7.5, bold: i === 0 }))
  const yA = yR + 5 + Math.min(2, Math.max(0, ur.length - 1)) * 4
  A.t('1', (x[0] + x[1]) / 2, yA, { size: 7.5, align: 'center' }); A.t(String(inv.pax), (x[2] + x[3]) / 2, yA, { size: 7.5, align: 'center' })
  A.t('IDR ' + angka(inv.harga), (x[3] + x[4]) / 2, yA, { size: 7.5, align: 'center' }); A.t('IDR', (x[4] + x[5]) / 2, yA, { size: 7.5, align: 'center' }); A.t(angka(inv.subtotal), KA - 2, yA, { size: 7.5, align: 'right' })
  let yy = yR + hR
  const sel = (l, v, yb) => { A.garis(KI, yb, KA, yb, TINTA, 0.4); A.t(l, (x[1] + x[2]) / 2, yb + 4.2, { size: 7.5, bold: true, align: 'center' }); A.t('IDR', (x[4] + x[5]) / 2, yb + 4.2, { size: 7.5, align: 'center' }); A.t(v, KA - 2, yb + 4.2, { size: 7.5, bold: true, align: 'right' }) }
  if (inv.diskon) { sel('Diskon', '(' + angka(inv.diskon) + ')', yy); yy += 6 }
  sel('Grand Total', angka(inv.total), yy); yy += 6
  sel('Total Payment', angka(d.bayar), yy)
  const hRek = d.rek.length ? 10 + d.rek.length * 4.5 : 0
  const sesudah = 6 + 8 + hRek + (d.hormat ? 26 : 0)
  const yL = riwayat(A, d.note, x[1] + 3, x[2] - x[1] - 6, yy + 5, bawah - yy - 5 - sesudah, (b, i, x0, y1, h, w) => {
    h = Math.min(h, 8)
    A.tm(`${b.tanggal}${b.bank ? ' ' + b.bank : ''}`, x0, y1, w - A.lebar(angka(b.nominal), h) - 2, { size: h }); A.t(angka(b.nominal), x0 + w, y1, { size: h, align: 'right' })
  })
  yy = Math.max(yy + 18, yL + 2)
  sel('Total Bill Payment', angka(d.sisa), yy); yy += 6
  bingkai(A, x, y, yy, TINTA, 0.4); A.garis(KI, yR, KA, yR, TINTA, 0.4)
  y = yy + 8
  if (d.rek.length) {
    A.t('Pembayaran Dapat Melalui Transfer', KI + LB * 0.43, y, { size: 7.5, bold: true, align: 'center' })
    d.rek.forEach((r, i) => A.tm(r, KI + LB * 0.43, y + 5 + i * 4.5, LB * 0.85, { size: 7.5, bold: true, align: 'center' }))
    y += hRek
  }
  if (d.hormat) { A.t('Hormat Kami,', KI + 4, y + 2, { size: 10.5 }); A.tm(d.hormat, KI + 4, y + 22, LB / 2, { size: 7.5, bold: true }) }
}

// Bagian bersama template 26 dan 34: tabel RINCIAN | NOMINAL, tabel PEMBAYARAN | NOMINAL, dan pita "NOMINAL YANG MASIH
// HARUS DIBAYAR". o: posisi bagi kolom, warna kepala, warna sel total, tebal garis, dan cara menulis kolom pembayaran.
// sesudah = tinggi bagian di bawah pita. Mengembalikan y bawah pita.
function rincianBayar(A, d, inv, y, bawah, sesudah, o) {
  const { KI, KA, LB } = A
  const xN = KI + LB * o.bagi, xRp = xN + LB * 0.1
  const kepala = (kiri, kanan, yb) => {
    A.kotak(KI, yb, LB, 5.5, { isi: o.kepala, garis: TINTA, tebal: o.tebal }); A.garis(xN, yb, xN, yb + 5.5, TINTA, o.tebal)
    A.t(kiri, (KI + xN) / 2, yb + 4, { size: 8.5, bold: true, align: 'center' }); A.t(kanan, (xN + KA) / 2, yb + 4, { size: 8.5, bold: true, align: 'center' })
  }
  // Tabel rincian.
  kepala('RINCIAN', 'NOMINAL', y)
  let yy = y + 5.5
  const ur = uraianSel(A, d, xN - KI - 4, 8, 5)
  const baris = [[`1. PAKET Rp.${angka(inv.harga)} x ${inv.pax}PAX`, inv.subtotal], ...ur.map(u => [u, null]), ...(inv.diskon ? [['DISKON', -inv.diskon]] : [])]
  baris.forEach(([l, v], i) => {
    A.tm(l, KI + 1.5, yy + 3.9, xN - KI - 3, { size: 8, italic: o.miring && i > 0 })
    if (v != null) { A.t('Rp', xN + 6, yy + 3.9, { size: 8 }); A.t(v < 0 ? '(' + angka(-v) + ')' : angka(v), KA - 2, yy + 3.9, { size: 8, align: 'right' }) }
    if (i) A.garis(KI, yy, KA, yy, TINTA, 0.2)
    yy += 5.5
  })
  A.kotak(KI, y + 5.5, LB, yy - y - 5.5, { garis: TINTA, tebal: o.tebal }); A.garis(xN, y + 5.5, xN, yy, TINTA, o.tebal)
  const totalBaris = (v, yb) => {
    const xT = KI + LB * 0.24
    A.kotak(xT, yb, KA - xT, 5.5, { isi: o.total }); A.kotak(xT, yb, KA - xT, 5.5, { garis: TINTA, tebal: o.tebal }); A.garis(xN, yb, xN, yb + 5.5, TINTA, o.tebal); A.garis(KI, yb, KI, yb + 5.5, TINTA, o.tebal)
    A.t('TOTAL', (xT + xN) / 2, yb + 4, { size: 8.5, bold: true, align: 'center' }); A.t('Rp', xN + 6, yb + 4, { size: 8.5, bold: true }); A.t(angka(v), KA - 2, yb + 4, { size: 8.5, bold: true, align: 'right' })
  }
  totalBaris(inv.total, yy)
  y = yy + 5.5 + 5
  // Tabel pembayaran.
  kepala('PEMBAYARAN', 'NOMINAL', y)
  const yP = y + 5.5
  const daftar = barisTabel(A, d.note, KI, LB, yP, bawah - yP - sesudah - 21, (b, i, x0, y1, h, w) => {
    if (w < LB - 1) { A.t(`${i + 1}. ${b.tanggal} ${b.bank || ''}`, x0 + 1, y1, { size: h }); A.t('Rp ' + angka(b.nominal), x0 + w - 1, y1, { size: h, align: 'right' }); return }
    o.tulisBayar(b, i, y1, h, xN)
    A.t('Rp', xN + 6, y1, { size: h }); A.t(angka(b.nominal), KA - 2, y1, { size: h, align: 'right' })
  }, { x1: KI, x2: KA, tebal: 0.2 })
  if (d.note.length) {
    A.kotak(KI, yP, LB, daftar.y - yP, { garis: TINTA, tebal: o.tebal })
    if (daftar.satu) { A.garis(xN, yP, xN, daftar.y, TINTA, 0.2); A.garis(xRp, yP, xRp, daftar.y, TINTA, 0.2); o.garisBayar?.(yP, daftar.y) }
  }
  totalBaris(d.bayar, daftar.y)
  y = daftar.y + 5.5 + 5
  // Pita sisa tagihan.
  A.kotak(KI, y, LB, 5.5, { isi: o.total, garis: TINTA, tebal: 0.3 })
  A.t('NOMINAL YANG MASIH HARUS DIBAYAR', o.sisaKiri ? KI + 2 : KI + LB * 0.3, y + 4, { size: 8.5, bold: true, align: o.sisaKiri ? 'left' : 'center' })
  A.t('Rp ' + angka(d.sisa), xN + LB * 0.1, y + 4, { size: 8.5, bold: true })
  return y + 5.5
}

// 26. Judul polos kecil, NOMOR dan TANGGAL sebaris, KEPADA/PAKET, tabel RINCIAN | NOMINAL berkepala abu dengan sel
// TOTAL abu, tabel PEMBAYARAN | NOMINAL, pita NOMINAL YANG MASIH HARUS DIBAYAR, ajakan transfer, lalu nama dan Finance.
function c26(doc, inv, isian, y, bawah, ctx) {
  const A = alat(doc, ctx, 'helvetica'), d = data(inv, isian), { KI, KA, LB } = A
  A.t(d.judul, KI, y + 3, { size: 8.5 })
  A.t('NOMOR : ' + inv.nomor, KI + 8, y + 16, { size: 9.5 }); A.t('TANGGAL :', KI + 85, y + 16, { size: 9.5 }); A.t(inv.tanggal, KI + 107, y + 16, { size: 8.5 })
  A.t('KEPADA :', KI + 8, y + 21, { size: 9.5, bold: true }); A.t('PAKET:', KI + 30, y + 21, { size: 9.5, bold: true })
  A.tm(d.uraian[0] || '-', KI + 52, y + 21, KA - KI - 52, { size: 8.5 })
  A.tm(d.kepada, KI + 8, y + 26, 42, { size: 8.5, bold: true }); if (d.uraian[1]) A.tm(d.uraian[1], KI + 52, y + 26, KA - KI - 52, { size: 8.5 })
  y += 36
  const hRek = d.rek.length ? 6 + d.rek.length * 4.6 : 0, hHormat = d.hormat ? 12 : 0
  const sesudah = 9 + hRek + hHormat
  y = rincianBayar(A, d, inv, y, bawah, sesudah, {
    bagi: 0.655, kepala: hex('D9D9D9'), total: hex('D9D9D9'), tebal: 0.45, miring: true,
    tulisBayar: (b, i, y1, h, xN) => A.tm(`${i + 1}. PEMBAYARAN DP ${b.tanggal}${b.bank ? ' ' + b.bank.toUpperCase() : ''}`, KI + 1.5, y1, xN - KI - 3, { size: h }),
  })
  y += 9
  if (d.rek.length) {
    A.t('Untuk Pembayaran selanjutnya silakan Transfer ke rekening :', KI + 1, y, { size: 8.5 })
    d.rek.forEach((r, i) => A.tm(`${i + 1}. ${r}`, KI + 1, y + 4.6 + i * 4.6, LB, { size: 8.5 }))
    y += hRek
  }
  if (d.hormat) { A.tm(d.hormat, KI + 1, y + 3, LB / 2, { size: 8.5 }); A.t(d.jabatan || 'Finance', KI + 1, y + 7.5, { size: 8.5, bold: true }) }
}

// Kepala bersama template 27 dan 31: kotak bertitik di atas (nama perusahaan, bila Hormat kami diisi), kotak "To:" dengan
// judul hijau toska di sebelahnya. Mengembalikan y sesudahnya.
function kepalaKotak(A, d, y) {
  const { KI, LB } = A
  const BINGKAI = [190, 190, 190]
  if (d.hormat) {
    A.kotak(KI, y, LB, 9, { garis: BINGKAI, tebal: 0.2 })
    A.tm(d.hormat.toUpperCase(), KI + 1, y + 5.8, LB - 2, { size: 8, bold: true })
    y += 11
  }
  // Alamat klien (isian tambahan) di bawah nama di dalam kotak To:.
  const wTo = Math.min(LB * 0.5, Math.max(30, A.lebar('To: ' + d.kepada, 7.5, true) + 3, d.alamat ? A.lebar(d.alamat, 7) + 3 : 0)), hTo = d.alamat ? 12.5 : 9
  A.kotak(KI, y, wTo, hTo, { garis: BINGKAI, tebal: 0.2 })
  A.tm('To: ' + d.kepada, KI + 1, y + 4.5, wTo - 2, { size: 7.5, bold: true })
  if (d.alamat) A.tm(d.alamat, KI + 1, y + 9.5, wTo - 2, { size: 7 })
  A.t(d.judul, KI + wTo + 1, y + hTo - 1.5, { size: 9.5, color: hex('00796B') })
  return y + hTo
}

// 27. Kotak nama perusahaan bertitik, kotak To: dan judul hijau toska, INVOICE NO./DATE, tabel berkepala hitam dengan
// garis hijau tua dan sel abu muda, baris DOWN PAYMENT dan TOTAL INVOICE dengan sel nilai berlatar hitam.
function c27(doc, inv, isian, y, bawah, ctx) {
  const A = alat(doc, ctx, 'helvetica'), d = data(inv, isian), { KI, KA, LB } = A
  const HITAM = hex('0D0D0D'), HIJAU = hex('00602B'), LEMBUT = hex('F2F2F2')
  y = kepalaKotak(A, d, y)
  A.t('INVOICE NO.', KI + 2, y + 12, { size: 7 }); A.t(inv.nomor, KI + 70, y + 12, { size: 7, align: 'right' })
  A.t('INVOICE DATE', KI + 2, y + 17, { size: 7 }); A.t(inv.tanggal, KI + 70, y + 17, { size: 7, align: 'right' })
  y += 24
  const x = kolom(A, [0, 0.055, 0.44, 0.63, 0.815, 1])
  A.kotak(KI, y, LB, 6.5, { isi: HITAM })
  ;['NO.', 'DESCRIPTION', 'QUANTITY', 'UNIT PRICE', 'TOTAL'].forEach((s, i) => A.t(s, (x[i] + x[i + 1]) / 2, y + 4.5, { size: 7, bold: true, color: PUTIH, align: 'center' }))
  const ur = uraianSel(A, d, x[2] - x[1] - 4, 7.5, 6)
  const yR = y + 6.5, hR = Math.max(3, ur.length) * 4.2 + 4
  A.kotak(KI, yR, LB, hR, { isi: LEMBUT })
  ur.forEach((u, i) => A.t(u, x[1] + 2, yR + 5 + i * 4.2, { size: 7.5, bold: i === 0, italic: i === 0 }))
  const yA = yR + hR / 2 + 1
  A.t('1', (x[0] + x[1]) / 2, yR + 5, { size: 7.5, align: 'center' }); A.t(String(inv.pax), (x[2] + x[3]) / 2, yA, { size: 7.5, align: 'center' })
  A.t('Rp', x[3] + 4, yA, { size: 7.5 }); A.t(angka(inv.harga), x[4] - 4, yA, { size: 7.5, align: 'right' })
  A.t('Rp', x[4] + 4, yA, { size: 7.5 }); A.t(angka(inv.subtotal), KA - 4, yA, { size: 7.5, align: 'right' })
  bingkai(A, x, y, yR + hR, HIJAU, 0.3)
  let yy = yR + hR
  const xI = x[3], xV = x[4]
  const sel = (l, v, yb, gelap = false) => {
    A.kotak(KI, yb, LB, 6, { isi: LEMBUT })
    if (gelap) A.kotak(xI, yb, KA - xI, 6, { isi: HITAM })
    A.kotak(KI, yb, LB, 6, { garis: HIJAU }); A.garis(xI, yb, xI, yb + 6, HIJAU); A.garis(xV, yb, xV, yb + 6, HIJAU)
    A.tm(l, (KI + xI) / 2, yb + 4.2, xI - KI - 4, { size: 7.5, bold: true, align: 'center' })
    A.t('IDR', (xI + xV) / 2, yb + 4.2, { size: 7.5, bold: true, align: 'center', color: gelap ? PUTIH : TINTA }); A.t(v, KA - 2, yb + 4.2, { size: 7.5, bold: true, align: 'right', color: gelap ? PUTIH : TINTA })
  }
  if (inv.diskon) { sel('DISKON', '(' + angka(inv.diskon) + ')', yy); yy += 6 }
  const hRek = d.rek.length ? 8 + d.rek.length * 4.6 : 0
  const sesudah = 6 + 8 + Math.max(hRek, d.jabatan ? 24 : 0)
  if (d.note.length) {
    // Baris DOWN PAYMENT per pembayaran di dalam tabel.
    A.kotak(KI, yy, LB, 1, { isi: LEMBUT })
    const daftar = barisTabel(A, d.note, KI, LB, yy, bawah - yy - sesudah, (b, i, x0, y1, h, w) => {
      if (w < LB - 1) { A.t(`DP ${i + 1} - ${b.tanggal}${b.bank ? ' ' + b.bank : ''}`, x0 + 1, y1, { size: h, bold: true }); A.t('IDR ' + angka(b.nominal), x0 + w - 1, y1, { size: h, bold: true, align: 'right' }); return }
      A.tm(`DOWN PAYMENT ${i + 1} - ${b.tanggal}${b.bank ? ' ' + b.bank : ''}`, (KI + xI) / 2, y1, xI - KI - 4, { size: h, bold: true, align: 'center' })
      A.t('IDR', (xI + xV) / 2, y1, { size: h, bold: true, align: 'center' }); A.t(angka(b.nominal), KA - 2, y1, { size: h, bold: true, align: 'right' })
    }, { x1: KI, x2: KA, warna: HIJAU })
    A.kotak(KI, yy, LB, daftar.y - yy, { garis: HIJAU })
    if (daftar.satu) { A.garis(xI, yy, xI, daftar.y, HIJAU); A.garis(xV, yy, xV, daftar.y, HIJAU) }
    yy = daftar.y
  }
  sel('TOTAL INVOICE', angka(d.sisa), yy, true)
  y = yy + 6 + 8
  rekeningDi(A, d, KI, y, { size: 8.5 })
  // Jabatan (isian tambahan) di kanan bawah, tempat tanda tangan di contoh.
  jabatanDi(A, d, KA - 2, y + 22, 'right', 8.5, { bold: true })
}

// 28. Kepala dua kolom bergaris biru tua: nama klien di kiri bawah, judul besar di atas pita biru muda serta nomor dan
// tanggal tebal di kanan; baris Deskripsi | Harga | Total, label Paket, kotak rincian dengan Deposit dan TOTAL INVOICE
// berhuruf serif, PAYMENT INFO di kiri dan Signed by bergaris bawah di kanan.
function c28(doc, inv, isian, y, bawah, ctx) {
  const A = alat(doc, ctx, 'helvetica'), d = data(inv, isian), { KI, KA, LB } = A
  const BIRU = hex('95B3D7'), NAVY = hex('1F3864'), s = serif(doc)
  const x = kolom(A, [0, 0.52, 0.74, 1])
  // Kepala dua kolom.
  A.garis(KI, y, KI, y + 26, NAVY, 0.4); A.garis(x[1], y, x[1], y + 26, NAVY, 0.4); A.garis(KA, y, KA, y + 26, NAVY, 0.4)
  A.tm(d.kepada, KI + 2, y + 23, x[1] - KI - 4, { size: 10.5, bold: true })
  const wJ = Math.max(A.lebar(d.judul, 18, true) + 4, 44)
  A.kotak(KA - wJ, y + 1, wJ - 1, 9, { isi: BIRU })
  A.t(d.judul, KA - 1.5, y + 8.5, { size: 18, bold: true, align: 'right' })
  A.tm(d.judul.charAt(0) + d.judul.slice(1).toLowerCase() + ' #' + inv.nomor, KA - 1.5, y + 14.5, KA - x[1] - 4, { size: 9, bold: true, align: 'right' })
  A.t(inv.tanggal, KA - 1.5, y + 19, { size: 9, bold: true, align: 'right' })
  A.kotak(KI, y + 26, LB, 6, { garis: NAVY, tebal: 0.4 }); A.garis(x[1], y + 26, x[1], y + 32, NAVY, 0.4); A.garis(x[2], y + 26, x[2], y + 32, NAVY, 0.4)
  ;[['Deskripsi', KI + 4, 'left'], ['Harga', (x[1] + x[2]) / 2, 'center'], ['Total', (x[2] + KA) / 2, 'center']].forEach(([t, xx, align]) => A.t(t, xx, y + 30.3, { size: 8.5, bold: true, align }))
  y += 38
  A.t('Paket', KI + 1, y, { size: 7.5, bold: true })
  y += 2
  // Kotak rincian: uraian di kiri, harga dan total berhuruf serif, lalu Deposit dan TOTAL INVOICE di bawahnya.
  const ur = uraianSel(A, d, x[1] - KI - 18, 7.5, 6)
  ur.forEach((u, i) => A.tm(i === 0 ? `${u} (${inv.pax}Pax)` : u, KI + 15, y + 4.5 + i * 4.2, x[1] - KI - 17, { size: 7.5, bold: true }))
  s('IDR ' + angka(inv.harga), x[1] + 12, y + 4.5, { bold: true, size: 8 }); s('IDR', x[2] + 7, y + 4.5, { bold: true, size: 8 }); s(angka(inv.subtotal), KA - 1.5, y + 4.5, { bold: true, size: 8, align: 'right' })
  let yy = y + 4.5 + Math.max(4, ur.length + 1) * 4.2
  const baris = (l, v, yb) => { s(l, x[2] - 3, yb, { bold: true, size: 8, align: 'right' }); s('IDR', x[2] + 7, yb, { bold: true, size: 8 }); s(v, KA - 1.5, yb, { bold: true, size: 8, align: 'right' }) }
  if (inv.diskon) { baris('Diskon', '(' + angka(inv.diskon) + ')', yy); yy += 4.4 }
  const hInfo = Math.max(d.rek.length ? 8 + d.rek.length * 5 : 0, d.hormat ? 24 + (d.jabatan ? 4.5 : 0) : 0)
  const sesudah = 6 + 7 + 6 + hInfo
  let dua = false
  const yList = yy - 4.4
  yy = riwayat(A, d.note, KI + 15, KA - KI - 16.5, yList, bawah - yy - sesudah, (b, i, x0, y1, h, w) => {
    if (w < LB - 20) { dua = true; s(`Deposit ${b.tanggal}`, x0, y1, { size: h, bold: true }); s('IDR ' + angka(b.nominal), x0 + w, y1, { size: h, bold: true, align: 'right' }); return }
    s(`Deposit ${b.tanggal}${b.bank ? ' ' + b.bank : ''}`, x[2] - 3, y1, { size: h, bold: true, align: 'right' }); s('IDR', x[2] + 7, y1, { size: h, bold: true }); s(angka(b.nominal), KA - 1.5, y1, { size: h, bold: true, align: 'right' })
  }) + 1.5
  s('TOTAL', x[1] + 10, yy, { bold: true, size: 8 }); s('INVOICE', x[1] + 10, yy + 4.2, { bold: true, size: 8 }); s('IDR', x[2] + 7, yy, { bold: true, size: 8 }); s(angka(d.sisa), KA - 1.5, yy, { bold: true, size: 8, align: 'right' })
  yy += 6.5
  A.kotak(KI, y, LB, yy - y, { garis: TINTA, tebal: 0.4 })
  if (dua) { A.garis(x[2], y, x[2], yList + 1, TINTA, 0.4); A.garis(x[2], yy - 9, x[2], yy, TINTA, 0.4) } else A.garis(x[2], y, x[2], yy, TINTA, 0.4)
  y = yy + 7
  if (d.rek.length) {
    A.t('PAYMENT INFO:', KI + 1, y, { size: 8.5, bold: true })
    d.rek.forEach((r, i) => A.tm(r, KI + 1, y + 6 + i * 5, x[1] - KI - 8, { size: 8.5, bold: true }))
  }
  if (d.hormat) {
    const xc = (x[1] + x[2]) / 2 + 2
    A.t('Signed by', xc, y + 6, { size: 8.5, bold: true, align: 'center' })
    s(d.hormat, xc, y + 20, { size: 9, bold: true, align: 'center' })
    doc.setFont('times', 'bold'); doc.setFontSize(9)
    const w = doc.getTextWidth(d.hormat)
    A.garis(xc - w / 2, y + 20.8, xc + w / 2, y + 20.8, TINTA, 0.25)
    jabatanDi(A, d, xc, y + 24.8, 'center', 8.5)
  }
}

// 29. Judul abu kecil, DATE dan INVOICE sebaris, BILL TO, tabel bergaris abu berkepala merah muda dengan satu baris per
// uraian, SUBTOTAL/PAID dan BALANCE DUE merah muda bertulisan merah, NOTED merah berisi pembayaran, garis, Payment
// Transfer To, lalu nama perusahaan di kanan.
function c29(doc, inv, isian, y, bawah, ctx) {
  const A = alat(doc, ctx, 'helvetica'), d = data(inv, isian), { KI, KA, LB } = A
  const MUDA = hex('E6B8B7'), MERAH = hex('C00000'), GARIS = hex('A6A6A6')
  A.t(d.judul, KI, y + 3, { size: 8.5, color: hex('595959') })
  A.t('DATE:', KI + 2, y + 13, { size: 9 }); A.t(inv.tanggal + '  INVOICE :', KI + 28, y + 13, { size: 9 }); A.t(inv.nomor, KI + 72, y + 13, { size: 9 })
  A.tm('BILL TO: ' + d.kepada, KI + 2, y + 23, LB - 4, { size: 9 })
  y += 31
  const x = kolom(A, [0, 0.175, 0.71, 0.845, 1])
  A.kotak(KI, y, LB, 8, { isi: MUDA })
  ;['QUANTITY', 'DESCRIPTION', 'UNIT PRICE', 'TOTAL'].forEach((s, i) => A.t(s, (x[i] + x[i + 1]) / 2, y + 6, { size: 7, bold: true, align: 'center' }))
  const ur = uraianSel(A, d, x[2] - x[1] - 8, 7, 5)
  const baris = [[' ', ur[0] || '', '', angka(inv.subtotal)], [String(inv.pax), `${inv.pax} PAX (${angka(inv.harga)} x ${inv.pax} = ${angka(inv.subtotal)})`, angka(inv.harga), ''], ...ur.slice(1).map(u => ['', u, '', ''])]
  let yy = y + 8
  baris.forEach(r => {
    A.garis(KI, yy, KA, yy, GARIS, 0.2)
    A.t(r[0], (x[0] + x[1]) / 2, yy + 4.2, { size: 7, align: 'center' }); A.tm(r[1], x[1] + (r[0] === ' ' ? 7 : 2), yy + 4.2, x[2] - x[1] - 8, { size: 7 })
    A.t(r[2], x[3] - 2, yy + 4.2, { size: 7, align: 'right' }); A.t(r[3], KA - 2, yy + 4.2, { size: 7, align: 'right' })
    yy += 6
  })
  bingkai(A, x, y, yy, GARIS, 0.2)
  const ring = [['SUBTOTAL', rp(inv.subtotal)], ...(inv.diskon ? [['DISKON', '(' + rp(inv.diskon) + ')']] : []), ['PAID', rp(d.bayar)], ['BALANCE DUE', d.sisa ? rp(d.sisa) : 'Rp -']]
  ring.forEach(([l, v], i) => {
    const akhir = i === ring.length - 1
    if (akhir) A.kotak(KI, yy, LB, 5, { isi: MUDA })
    A.kotak(KI, yy, LB, 5, { garis: GARIS, tebal: 0.2 }); A.garis(x[3], yy, x[3], yy + 5, GARIS, 0.2)
    A.t(l, (KI + x[3]) / 2, yy + 3.6, { size: 7, bold: true, align: 'center', color: akhir ? MERAH : TINTA }); A.t(v, x[3] + 1.5, yy + 3.6, { size: 7, bold: true, color: akhir ? MERAH : TINTA })
    yy += 5
  })
  y = yy + 12
  const hRek = d.rek.length ? 12 + d.rek.length * 4.4 : 0
  const sesudah = 11 + hRek + (d.hormat ? 8 : 0)
  if (d.note.length) {
    A.t('NOTED:', KI, y, { size: 8, bold: true, color: MERAH })
    y = riwayat(A, d.note, KI + 13, LB - 13, y - 3.6, bawah - y - sesudah, (b, i, x0, y1, h, w) => {
      A.tm(`- Pembayaran ${caraBayar(b) === 'CASH' ? 'Cash' : 'Transfer'} ${b.tanggal}- Rp. ${angka(b.nominal)}`, x0, y1, w - 1, { size: h, bold: true, color: MERAH })
    }) + 4
  }
  y += 4
  A.garis(KI, y, KA, y, TINTA, 0.3)
  y += 7
  if (d.rek.length) {
    A.t('Payment Transfer To:', KI + 1, y, { size: 8.5 })
    d.rek.forEach((r, i) => A.tm(r, KI + 1, y + 7 + i * 4.4, LB * 0.6, { size: 8.5, bold: true }))
    y += hRek
  }
  if (d.hormat) A.tm(d.hormat, KI + LB * 0.62, y + 4, LB * 0.38, { size: 8.5, bold: true })
}

// 30. Judul abu besar, nomor tebal bergaris bawah, TAGIHAN KEPADA /INVOICE TO, tabel berkepala hijau zaitun dengan garis
// tegak abu tipis dan baris TOTAL (jumlah pax di sel abu), instruksi pembayaran di kiri, ringkasan Due Balance/
// Payment/Total Payment dengan Total Bill hijau di kanan, kotak tanda tangan bertitik, lalu tanggal.
function c30(doc, inv, isian, y, bawah, ctx) {
  const A = alat(doc, ctx, 'helvetica'), d = data(inv, isian), { KI, KA, LB } = A
  const HIJAU = hex('9BBB59'), GARIS = hex('BFBFBF'), LEMBUT = hex('F2F2F2')
  A.t(d.judul, KI, y + 6, { size: 16, color: hex('7F7F7F') })
  const no = d.judul + ' NO : ' + inv.nomor
  A.t(no, KI + 1.5, y + 11, { size: 7, bold: true }); A.garis(KI + 1.5, y + 11.6, KI + 1.5 + A.lebar(no, 7, true), y + 11.6, TINTA, 0.2)
  A.tm('TAGIHAN KEPADA /INVOICE TO : ' + d.kepada, KI + 1.5, y + 26, LB - 3, { size: 7.5, bold: true })
  y += 33
  const x = kolom(A, [0, 0.505, 0.615, 0.765, 0.795, 1])
  A.kotak(KI, y, LB, 6, { isi: HIJAU })
  ;[['DESCRIPTION', 0, 1], ['QTY', 1, 2], ['PRICE', 2, 3], ['Amount', 4, 5]].forEach(([t, a, b]) => A.t(t, (x[a] + x[b]) / 2, y + 4.2, { size: 7.5, bold: t !== 'Amount', align: 'center' }))
  const ur = uraianSel(A, d, x[1] - KI - 10, 7.5, 8)
  const yR = y + 6, hR = Math.max(3, ur.length) * 4.6 + 6
  ur.forEach((u, i) => A.t(u, KI + (i < 3 ? 7 : 1.5), yR + 5 + i * 4.6, { size: 7.5 }))
  A.t(String(inv.pax), x[2] - 2, yR + 5, { size: 7.5, align: 'right' }); A.t('Rp. ' + angka(inv.harga), x[3] - 2, yR + 5, { size: 7.5, align: 'right' }); A.t('Rp. ' + angka(inv.subtotal), KA - 2, yR + 5, { size: 7.5, align: 'right' })
  A.kotak(KI, yR, LB, hR, { garis: GARIS, tebal: 0.2 }); [x[1] - 3, x[2], x[3] + 1.5].forEach(xx => A.garis(xx, yR, xx, yR + hR, GARIS, 0.2))
  const yy = yR + hR
  // Baris TOTAL.
  const xP = KI + LB * 0.38
  A.kotak(xP, yy, x[4] - 3 - xP, 5, { isi: LEMBUT }); A.kotak(KI, yy, LB, 5, { garis: GARIS, tebal: 0.2 }); A.garis(x[4] - 3, yy, x[4] - 3, yy + 5, GARIS, 0.2); A.garis(x[4] + 0.5, yy, x[4] + 0.5, yy + 5, GARIS, 0.2)
  A.t('TOTAL', KI + 1.5, yy + 3.6, { size: 7, bold: true }); A.t(inv.pax + ' Pax', (xP + x[4]) / 2, yy + 3.6, { size: 7, bold: true, align: 'center' })
  A.t('RP', x[4] - 1.2, yy + 3.6, { size: 7, bold: true, align: 'center' }); A.t(angka(inv.subtotal), KA - 2, yy + 3.6, { size: 7, bold: true, align: 'right' })
  y = yy + 11
  // Kiri: instruksi pembayaran dan rekening.
  const xM = KI + LB * 0.39
  let yKiri = y
  if (d.rek.length) {
    A.t('Pembayaran dapat ditransfer atas nama :', KI + 2, y, { size: 7.5, bold: true })
    d.rek.forEach((r, i) => A.tm(r, (KI + xM) / 2 + 2, y + 5.5 + i * 4.4, xM - KI, { size: 7.5, bold: true, align: 'center' }))
    yKiri = y + 5.5 + d.rek.length * 4.4
  }
  // Kanan: ringkasan.
  const xL = KI + LB * 0.505, xRp = KI + LB * 0.87
  const baris = (l, v, yb, o = {}) => { A.tm(l, xL + 1.5, yb, xRp - xL - 4, { size: 7.5, bold: true, ...o }); A.t('RP', xRp, yb, { size: 7.5, bold: true, ...o }); A.t(angka(v), KA - 3, yb, { size: 7.5, bold: true, align: 'right', ...o }) }
  let yk = y + 1.5
  if (inv.diskon) { baris('Diskon', inv.diskon, yk); yk += 4.6 }
  baris('Due Balance', inv.total, yk)
  const hTtd = d.hormat ? 30 : 0
  const sesudah = 4.2 + 7 + 14 + hTtd + 2
  yk = riwayat(A, d.note, xL + 1.5, KA - xL - 4.5, yk + 1, bawah - yk - 1 - sesudah, (b, i, x0, y1, h, w) => {
    h = Math.min(h, 7.5)
    if (w < 60) { A.t(`Payment ${b.tanggal}`, x0, y1, { size: h, bold: true }); A.t(angka(b.nominal), x0 + w, y1, { size: h, bold: true, align: 'right' }); return }
    A.tm(`Payment ${b.tanggal}${b.bank ? ' ' + b.bank : ''}`, x0, y1, xRp - x0 - 3, { size: h, bold: true }); A.t('RP', xRp, y1, { size: h, bold: true }); A.t(angka(b.nominal), KA - 3, y1, { size: h, bold: true, align: 'right' })
  }) + 4.2
  baris('Total Payment', d.bayar, yk)
  A.kotak(xL, yk + 1.5, KA - xL - 2, 5.5, { isi: HIJAU })
  baris('Total Bill', d.sisa, yk + 5.6, { color: hex('3F3F3F') })
  y = Math.max(yKiri, yk + 7) + 14
  if (d.hormat) {
    A.kotak(KI, y - 6, LB * 0.36, 24, { garis: GARIS, tebal: 0.2 })
    A.tm(d.hormat, KI + 4, y + 15, LB * 0.36 - 6, { size: 8, bold: true })
    y += hTtd
  }
  A.t(d.kotaTgl || inv.tanggal, KI + LB * 0.6, y - 4, { size: 7 })
}

// 31. Kotak nama perusahaan bertitik, kotak To: dan judul hijau toska, tabel berkepala hijau mint dengan sel abu muda dan
// rincian miring, TERM OF PAYMENT (rekening) di kiri dan SUBTOTAL/PAYMENT/TOTAL BILL mint di kanan, lalu tabel kecil
// INVOICE NO. dan INVOICE DATE.
function c31(doc, inv, isian, y, bawah, ctx) {
  const A = alat(doc, ctx, 'helvetica'), d = data(inv, isian), { KI, KA, LB } = A
  const MINT = hex('B4E5C8'), LEMBUT = hex('F2F2F2'), GARIS = hex('3A5F4B')
  y = kepalaKotak(A, d, y) + 4
  const x = kolom(A, [0, 0.055, 0.44, 0.63, 0.815, 1])
  A.kotak(KI, y, LB, 6.5, { isi: MINT })
  ;['NO.', 'DESCRIPTION', 'QUANTITY', 'UNIT PRICE', 'TOTAL'].forEach((s, i) => A.t(s, (x[i] + x[i + 1]) / 2, y + 4.5, { size: 7, bold: true, align: 'center' }))
  const ur = uraianSel(A, d, x[2] - x[1] - 4, 7, 8)
  const yR = y + 6.5, hR = Math.max(3, ur.length) * 4.2 + 4
  A.kotak(KI, yR, LB, hR, { isi: LEMBUT })
  ur.forEach((u, i) => A.t(i === 0 ? u.toUpperCase() : u, x[1] + 2, yR + 4.5 + i * 4.2, { size: 7, bold: i === 0, italic: i > 0 }))
  A.t('1', (x[0] + x[1]) / 2, yR + 4.5, { size: 7, align: 'center' }); A.t(inv.pax + 'Pax', (x[2] + x[3]) / 2, yR + 9, { size: 7, align: 'center' })
  A.t('IDR', x[3] + 3, yR + 9, { size: 7 }); A.t(angka(inv.harga), x[4] - 6, yR + 9, { size: 7, align: 'right' })
  A.t('Rp', x[4] + 3, yR + 9, { size: 7 }); A.t(angka(inv.subtotal), KA - 6, yR + 9, { size: 7, align: 'right' })
  bingkai(A, x, y, yR + hR, GARIS, 0.25)
  y = yR + hR
  // Bagian bawah tabel: kiri TERM OF PAYMENT, kanan ringkasan; baris PAYMENT memuat daftar pembayaran.
  const xa = x[2], xb = x[4], yAwal = y
  const sesudah = 10 + 10 + 10 + (d.hormat ? 24 : 0)
  let yy = y
  const sel = (l, v, yb, h, isi) => {
    if (isi) A.kotak(xa, yb, KA - xa, h, { isi })
    A.garis(xa, yb + h, KA, yb + h, GARIS, 0.25)
    A.t(l, (xa + xb) / 2, yb + h / 2 + 1, { size: 7, bold: true, align: 'center' }); A.t(v, KA - 2, yb + h / 2 + 1, { size: 7, bold: true, align: 'right' })
  }
  sel('SUBTOTAL', rp(inv.subtotal), yy, 8); yy += 8
  if (inv.diskon) { sel('DISKON', '(' + rp(inv.diskon) + ')', yy, 8); yy += 8 }
  const yPay = yy
  const yL = riwayat(A, d.note, xa + 2, KA - xa - 4, yy + 5.5, bawah - yy - 5.5 - sesudah, (b, i, x0, y1, h, w) => {
    h = Math.min(h, 8)
    A.tm(`${b.tanggal}${b.bank ? ' ' + b.bank : ''}`, x0, y1, w - A.lebar(angka(b.nominal), h) - 2, { size: h }); A.t(angka(b.nominal), x0 + w, y1, { size: h, align: 'right' })
  })
  const hPay = Math.max(8, yL - yy + 1)
  A.garis(xa, yy + hPay, KA, yy + hPay, GARIS, 0.25)
  A.t('PAYMENT', (xa + xb) / 2, yy + 5, { size: 7, bold: true, align: 'center' }); A.t(rp(d.bayar), KA - 2, yy + 5, { size: 7, bold: true, align: 'right' })
  yy += hPay
  sel('TOTAL BILL', 'Rp. ' + angka(d.sisa), yy, 10, MINT); yy += 10
  A.garis(xb, yAwal, xb, yPay, GARIS, 0.25); A.garis(xb, yy - 10, xb, yy, GARIS, 0.25)
  // Kiri.
  A.t('TERM OF PAYMENT', KI + 3, y + 4.6, { size: 7, bold: true })
  if (d.rek.length) {
    A.t('Payment method:', KI + 1.5, y + 9, { size: 8.5 })
    d.rek.forEach((r, i) => A.tm(r, KI + 3.5, y + 16 + i * 4.4, xa - KI - 6, { size: 8.5, bold: true }))
  }
  const yBawah = Math.max(yy, y + (d.rek.length ? 18 + d.rek.length * 4.4 : 10))
  A.kotak(KI, y, LB, yBawah - y, { garis: GARIS, tebal: 0.25 }); A.garis(xa, y, xa, yBawah, GARIS, 0.25)
  y = yBawah + 10
  // Tabel kecil nomor dan tanggal.
  ;[['INVOICE NO.', inv.nomor], ['INVOICE DATE', inv.tanggal]].forEach(([l, v], i) => {
    A.kotak(KI, y + i * 5, 62, 5, { garis: TINTA, tebal: 0.25 }); A.garis(KI + 31, y + i * 5, KI + 31, y + i * 5 + 5, TINTA, 0.25)
    A.t(l, KI + 1.5, y + i * 5 + 3.6, { size: 6.5, bold: !i }); A.tm(v, KI + 60.5, y + i * 5 + 3.6, 28, { size: 6.5, bold: !i, align: 'right' })
  })
  if (d.hormat) { A.t('Hormat kami,', KA, y + 2, { size: 8.5, bold: true, align: 'right' }); A.tm(d.hormat, KA, y + 20, LB / 2, { size: 8.5, bold: true, align: 'right' }) }
}

// 32. Judul polos kecil, kotak bertitik berisi nomor dan tanggal (serif), BILL TO dan nama klien besar, tabel tiga kolom
// berkepala abu dengan rincian serif dan jumlah di tengah tinggi baris, lalu TOTAL, PAYMENT (tanggal) dan BILL merah.
function c32(doc, inv, isian, y, bawah, ctx) {
  const A = alat(doc, ctx, 'helvetica'), d = data(inv, isian), { KI, KA, LB } = A
  const ABU3 = hex('E0E0E0'), LEMBUT = hex('F2F2F2'), MERAH = hex('FF0000'), s = serif(doc)
  A.t(d.judul, KI, y + 3, { size: 8.5 })
  A.kotak(KI, y + 5, 55, 15, { garis: [190, 190, 190], tebal: 0.2 })
  s('Inv. No', KI + 2, y + 11, { size: 8.5 }); s(':', KI + 20, y + 11, { size: 8.5 }); s(inv.nomor, KI + 53, y + 11, { size: 8.5, align: 'right' })
  s('Date', KI + 4, y + 17, { size: 8.5 }); s(':', KI + 20, y + 17, { size: 8.5 }); s(inv.tanggal, KI + 53, y + 17, { size: 8.5, align: 'right' })
  A.t('BILL TO', KI + 6, y + 29, { size: 10, bold: true }); A.tm(d.kepada, KI + 6, y + 38, LB - 10, { size: 10, bold: true })
  y += 44
  const x = kolom(A, [0, 0.055, 0.74, 1])
  A.kotak(KI, y, LB, 6, { isi: ABU3 })
  ;['No.', 'DESCRIPTION', 'AMOUNT'].forEach((t, i) => A.t(t, (x[i] + x[i + 1]) / 2, y + 4.3, { size: 7.5, bold: true, align: 'center' }))
  const ur = uraianSel(A, d, x[2] - x[1] - 6, 9, 8)
  const isi = [ur[0] || '', '', `${inv.pax} Pax x Rp. ${angka(inv.harga)}`, '', ...ur.slice(1)]
  const yR = y + 6, hR = isi.length * 4.4 + 5
  s('1', (x[0] + x[1]) / 2, yR + 4.5, { align: 'center' })
  isi.forEach((u, i) => s(u, x[1] + 2, yR + 4.5 + i * 4.4))
  s('Rp ' + angka(inv.subtotal), KA - 1.5, yR + hR / 2 + 1, { align: 'right' })
  bingkai(A, x, y, yR + hR, TINTA, 0.25); A.garis(KI, yR, KA, yR, TINTA, 0.25)
  let yy = yR + hR
  const sel = (l, v, yb, o = {}) => {
    if (o.isi) A.kotak(KI, yb, LB, 5.5, { isi: o.isi })
    A.kotak(KI, yb, LB, 5.5, { garis: TINTA, tebal: 0.25 }); A.garis(x[2], yb, x[2], yb + 5.5, TINTA, 0.25)
    A.tm(l, x[2] - 1.5, yb + 4, x[2] - KI - 3, { size: 7, bold: true, align: 'right', color: o.color || TINTA })
    s(v, KA - 1.5, yb + 4, { size: 9, bold: true, align: 'right', color: o.color || TINTA })
  }
  if (inv.diskon) { sel('DISKON', '(' + angka(inv.diskon) + ')', yy); yy += 5.5 }
  sel('TOTAL', angka(inv.total), yy); yy += 5.5
  const hRek = d.rek.length ? 8 + d.rek.length * 4.6 : 0
  const sesudah = 5.5 + 8 + Math.max(hRek, d.hormat ? 22 : 0)
  if (d.note.length) {
    const daftar = barisTabel(A, d.note, KI + 1, LB - 2, yy, bawah - yy - sesudah, (b, i, x0, y1, h, w) => {
      if (w < LB - 3) { A.tm(`PAYMENT (${b.tanggal}) ${b.bank || ''}`, x0, y1, w * 0.6, { size: h, bold: true }); s('- ' + angka(b.nominal), x0 + w, y1, { size: h, align: 'right' }); return }
      A.tm(`PAYMENT (${b.tanggal}) ${b.bank || 'Transfer'}`, x[2] - 1.5, y1, x[2] - KI - 3, { size: h, bold: true, align: 'right' })
      s('-', x[2] + 1.5, y1, { size: h + 0.5 }); s(angka(b.nominal), KA - 12, y1, { size: h + 0.5, bold: true, align: 'right' })
    }, { x1: KI, x2: KA, tebal: 0.25 })
    A.kotak(KI, yy, LB, daftar.y - yy, { garis: TINTA, tebal: 0.25 }); if (daftar.satu) A.garis(x[2], yy, x[2], daftar.y, TINTA, 0.25)
    yy = daftar.y
  }
  sel('BILL', angka(d.sisa), yy, { isi: LEMBUT, color: MERAH }); yy += 5.5
  y = yy + 8
  rekeningDi(A, d, KI + 1, y, { size: 8.5 })
  if (d.hormat) { A.t('Hormat kami,', KA, y, { size: 8.5, bold: true, align: 'right' }); A.tm(d.hormat, KA, y + 18, LB / 2, { size: 8.5, bold: true, align: 'right' }) }
}

// 33. Judul tebal bergaris bawah di tengah, To dan Invoice No/Date, tabel bergaris berkepala jingga muda dengan rincian
// tebal, baris Grand Total, Pembayaran (tanggal) dan Kekurangan berhuruf besar, lalu Prepared By dan tujuan transfer.
function c33(doc, inv, isian, y, bawah, ctx) {
  const A = alat(doc, ctx, 'helvetica'), d = data(inv, isian), { KI, KA, LB } = A
  const JINGGA = hex('F8CBAD')
  const wJ = A.lebar(d.judul, 11, true)
  A.t(d.judul, KI + LB / 2, y + 4, { size: 11, bold: true, align: 'center' }); A.garis(KI + LB / 2 - wJ / 2, y + 4.8, KI + LB / 2 + wJ / 2, y + 4.8, TINTA, 0.3)
  A.tm('To : ' + d.kepada, KI + 8, y + 15, LB - 10, { size: 8.5 })
  const no = 'Invoice No : ' + inv.nomor + '   Date'
  A.t(no, KI + 8, y + 24.5, { size: 8.5 }); A.t(': ' + inv.tanggal, KI + 16 + A.lebar(no, 8.5), y + 24.5, { size: 8.5 })
  y += 32
  const x = kolom(A, [0, 0.425, 0.66, 0.75, 1])
  A.kotak(KI, y, LB, 6.5, { isi: JINGGA })
  ;['Deskripsi', 'Harga', 'Qty/Pax', 'Amount (in IDR)'].forEach((t, i) => A.t(t, (x[i] + x[i + 1]) / 2, y + 4.8, { size: i === 2 ? 9.5 : 10.5, bold: true, align: 'center' }))
  const ur = uraianSel(A, d, x[1] - KI - 4, 8, 9)
  const yR = y + 6.5, hR = Math.max(4, ur.length) * 4.4 + 10
  ur.forEach((u, i) => A.t(u, KI + 2, yR + 8 + i * 4.4, { size: 8, bold: true }))
  const yA = yR + 8 + Math.min(2, ur.length) * 4.4
  A.t(angka(inv.harga), (x[1] + x[2]) / 2, yA, { size: 8, bold: true, align: 'center' }); A.t(inv.pax + 'Pax', (x[2] + x[3]) / 2, yA, { size: 8, bold: true, align: 'center' }); A.t(angka(inv.subtotal), (x[3] + x[4]) / 2, yA, { size: 8, bold: true, align: 'center' })
  let yy = yR + hR
  const sel = (l, v, yb, h = 6) => {
    A.garis(KI, yb, KA, yb, TINTA, 0.3)
    A.tm(l, (KI + x[1]) / 2, tengah(yb, h, 10), x[1] - KI - 4, { size: 10, bold: true, align: 'center' }); A.t(angka(v), (x[3] + x[4]) / 2, tengah(yb, h, 10), { size: 10, bold: true, align: 'center' })
  }
  if (inv.diskon) { sel('Diskon', inv.diskon, yy); yy += 6 }
  sel('Grand Total', inv.total, yy); yy += 6
  const yBayar = yy
  const hRek = d.rek.length ? 8 + d.rek.length * 5 : 0
  const sesudah = 6 + 10 + (d.hormat ? 22 + (d.jabatan ? 4.5 : 0) : 0) + hRek
  let satu = true
  if (d.note.length) {
    A.garis(KI, yy, KA, yy, TINTA, 0.3)
    const daftar = barisTabel(A, d.note, KI + 1, LB - 2, yy, bawah - yy - sesudah, (b, i, x0, y1, h, w) => {
      if (w < LB - 3) { A.t(`Pembayaran (${b.tanggal})`, x0, y1, { size: h, bold: true }); A.t(angka(b.nominal), x0 + w, y1, { size: h, bold: true, align: 'right' }); return }
      const hh = Math.min(10, h + 1)
      A.tm(`Pembayaran (${b.tanggal})${b.bank ? ' ' + b.bank : ''}`, (KI + x[1]) / 2, y1, x[1] - KI - 4, { size: hh, bold: true, align: 'center' }); A.t(angka(b.nominal), (x[3] + x[4]) / 2, y1, { size: hh, bold: true, align: 'center' })
    }, { x1: KI, x2: KA, tebal: 0.3 })
    satu = daftar.satu; yy = daftar.y
  }
  const yAkhir = yy + 6
  sel('Kekurangan', d.sisa, yy); A.garis(KI, yAkhir, KA, yAkhir, TINTA, 0.3)
  // Garis tegak: penuh dari kepala sampai bawah; bila daftar pembayaran dipecah dua kolom, dilewati di bagian itu.
  x.slice(1, -1).forEach(xx => { A.garis(xx, y, xx, satu ? yAkhir : yBayar, TINTA, 0.3); if (!satu) A.garis(xx, yy, xx, yAkhir, TINTA, 0.3) })
  A.garis(KI, y, KA, y, TINTA, 0.3)
  y = yAkhir + 10
  if (d.hormat) {
    A.t('Prepared By,', KI, y + 12, { size: 8.5, bold: true }); A.tm(d.hormat, KI + A.lebar('Prepared By,', 8.5, true) + 1.5, y + 12, LB / 2, { size: 8.5, bold: true })
    if (d.jabatan) { A.t(d.jabatan.toUpperCase(), KI + A.lebar('Prepared By,', 8.5, true) + 1.5, y + 16.5, { size: 8.5 }); y += 4.5 }
    y += 20
  }
  if (d.rek.length) {
    A.t('Please Transfer Full Amount', KI, y, { size: 8.5 })
    d.rek.forEach((r, i) => A.tm(r, KI + 8, y + 6 + i * 5, LB - 8, { size: 8.5 }))
  }
}

// 34. Judul serif besar, NOMOR/KEPADA dan TANGGAL/PAKET dua kolom, nama klien miring, tabel RINCIAN | NOMINAL dan
// PEMBAYARAN (tanggal | bank) | NOMINAL berkepala khaki dengan sel total krem, pita sisa, TERBILANG miring, ajakan
// transfer, lalu nama dan Finance.
function c34(doc, inv, isian, y, bawah, ctx) {
  const A = alat(doc, ctx, 'times'), d = data(inv, isian), { KI, LB } = A
  A.t(d.judul, KI + 2, y + 9, { size: 26, bold: true })
  A.t('NOMOR : ' + inv.nomor, KI, y + 17, { size: 9.5, bold: true }); A.t('TANGGAL :', KI + LB * 0.42, y + 17, { size: 9.5, bold: true }); A.t(inv.tanggal, KI + LB * 0.58, y + 17, { size: 9.5 })
  A.t('KEPADA :', KI, y + 22, { size: 9.5, bold: true }); A.t('PAKET :', KI + LB * 0.42, y + 22, { size: 9.5, bold: true })
  A.tm(d.uraian[0] || '-', KI + LB * 0.58, y + 22, LB * 0.42, { size: 9.5 })
  A.tm(d.kepada, KI, y + 29, LB * 0.4, { size: 9.5, italic: true })
  y += 34
  const hTb = d.terbilang ? 8 : 0, hRek = d.rek.length ? 8 + d.rek.length * 4.8 : 0, hHormat = d.hormat ? 12 : 0
  const sesudah = 9.5 + hTb + hRek + hHormat
  const xBank = KI + LB * 0.24
  y = rincianBayar(A, d, inv, y, bawah, sesudah, {
    bagi: 0.62, kepala: hex('C4BD97'), total: hex('EEECE1'), tebal: 0.4, miring: true, sisaKiri: true,
    tulisBayar: (b, i, y1, h, xN) => { A.t(b.tanggal, KI + 1.5, y1, { size: h }); A.tm(b.bank || 'Transfer', xBank + 1.5, y1, xN - xBank - 3, { size: h }) },
    garisBayar: (y1, y2) => A.garis(xBank, y1, xBank, y2, TINTA, 0.2),
  })
  y += 5.5
  if (d.terbilang) {
    const lbl = 'TERBILANG : ', w = A.lebar(lbl, 9, true)
    A.t(lbl, KI + 18, y, { size: 9, bold: true }); A.tm(d.terbilang, KI + 18 + w, y, LB - 20 - w, { size: 9, italic: true })
    y += hTb
  }
  y += 4
  if (d.rek.length) {
    A.t('Untuk Pembayaran selanjutnya silakan Transfer ke rekening :', KI + 1, y, { size: 8.5 })
    d.rek.forEach((r, i) => A.tm(r, KI, y + 5 + i * 4.8, LB, { size: 9, bold: true }))
    y += hRek
  }
  if (d.hormat) { A.tm(d.hormat, KI + 1, y + 3, LB / 2, { size: 9, bold: true }); A.t(d.jabatan || 'Finance', KI + 1, y + 7.5, { size: 9 }) }
}

export const GAMBAR = { 23: c23, 24: c24, 25: c25, 26: c26, 27: c27, 28: c28, 29: c29, 30: c30, 31: c31, 32: c32, 33: c33, 34: c34 }
