// Template 11–22: meniru susunan contoh invoice tim nomor 11–22 (lihat invoiceContoh.js untuk aturan umum). Yang ditiru
// hanya susunan (letak judul, kotak/tabel, warna kepala tabel, gaya ringkasan, label, huruf); isiannya sama dengan
// template lain. Riwayat pembayaran selalu lewat riwayat() dengan ruang = sisa ruang dikurangi tinggi bagian sesudahnya,
// supaya tetap satu halaman berapa pun banyaknya note.
import { alat, data, uraianSel, paketBaris, riwayat, rekeningDi, hormatDi, jabatanDi, hex, angka, W, TINTA, PUTIH } from './invoiceContoh.js'

// Posisi kolom ditulis untuk lebar isi 174 mm (tepi 18–192) lalu disebandingkan dengan lebar sebenarnya.
const skala = A => v => A.KI + v * A.LB / 174
const idr = v => 'IDR ' + angka(v) + ',00'
const tunai = b => /cash|tunai/i.test(b.bank || '')

// Kotak bergaris putus-putus (sel tabel Word tanpa garis yang tampil sebagai garis bantu).
function putus(doc, A, x, y, w, h, warna = [160, 160, 160]) {
  doc.setLineDashPattern([0.8, 0.8], 0)
  A.kotak(x, y, w, h, { garis: warna, tebal: 0.2 })
  doc.setLineDashPattern([], 0)
}

// Tinggi dan jumlah kolom riwayat untuk n note dalam ruang (hitungannya sama dengan riwayat()), dipakai untuk
// menggambar latar/bingkai sebelum barisnya ditulis.
function ukur(A, n, ruang) {
  if (!n) return { h: 0, kolom: 1, baris: 0 }
  const a = A.atur(n, ruang)
  return { ...a, h: (Math.ceil(n / a.kolom) + 0.6) * a.baris }
}

// 11. Judul besar di kiri dengan garis tebal, DATE/NO/CLIENT, baris rincian tanpa kepala tabel, ringkasan SUB TOTAL /
// INVOICE PAYMENT / transfer miring / AMOUNT DUE di kiri, FINANCE STAFF di tengah, BANK ACCOUNT berlatar biru tua.
function c11(doc, inv, isian, y, bawah, ctx) {
  const A = alat(doc, ctx, 'helvetica'), d = data(inv, isian), { KI } = A, X = skala(A)
  const NAVY = hex('0F2341')
  A.t(d.judul, KI, y + 6, { size: 16 })
  A.garis(KI, y + 9.5, X(166), y + 9.5, TINTA, 0.6)
  ;[['DATE', inv.tanggal], ['NO', inv.nomor], ['CLIENT', d.kepada], ...(d.tempo ? [['DUE DATE', d.tempo.toUpperCase()]] : [])].forEach(([l, v], i) => {
    A.t(l, KI + 1.5, y + 14.5 + i * 5, { size: 7.5, bold: true }); A.tm(': ' + v, KI + 15, y + 14.5 + i * 5, 120, { size: 7.5 })
  })
  y += 36
  const ur = uraianSel(A, d, X(72) - X(16), 7.5, 10)
  A.t('1', X(8), y, { size: 7.5 })
  A.t(ur[0] || '', X(44), y, { size: 7.5, align: 'center' })
  ur.slice(1).forEach((u, i) => A.t(u, X(17), y + (i + 1) * 4.6, { size: 7.5 }))
  A.t(inv.pax + 'Pax', X(76), y, { size: 7.5 }); A.t(angka(inv.harga), X(90), y, { size: 7.5 }); A.t(angka(inv.subtotal), X(137), y, { size: 7.5, bold: true, align: 'right' })
  y += Math.max(2, ur.length) * 4.6 + 10
  // Ringkasan di kiri: label tebal, nilai sejajar di kolom kedua.
  const xL = KI + 5, xV = KI + 33
  const baris = (l, v, yy) => { A.t(l, xL, yy, { size: 7.5, bold: true }); A.t(v, xV, yy, { size: 7.5, bold: true }) }
  baris('SUB TOTAL', 'Rp. ' + angka(inv.subtotal), y); y += 5.5
  if (inv.diskon) { baris('DISKON', '(Rp. ' + angka(inv.diskon) + ')', y); y += 5.5 }
  baris('INVOICE PAYMENT', 'Rp. ' + angka(inv.total), y)
  const sesudah = 8 + (d.hormat ? 28 : 0) + (d.rek.length ? 12 + d.rek.length * 5 : 0)
  y = riwayat(A, d.note, xL, 62, y, bawah - y - sesudah, (b, i, x, yy, h, w) => {
    const k = Math.min(28, w * 0.5)
    A.tm(`${tunai(b) ? 'Cash' : 'Transfer'} ${b.tanggal}`, x, yy, k - 1, { size: Math.min(h, 7.5), italic: true })
    A.tm('Rp. ' + angka(b.nominal), x + k, yy, w - k, { size: Math.min(h, 7.5), italic: true })
  }) + (d.note.length ? 3 : 5.5)
  baris('AMOUNT DUE', 'Rp. ' + angka(d.sisa), y)
  y += 6
  if (d.hormat) {
    A.t((d.jabatan || 'FINANCE STAFF').toUpperCase(), X(60), y, { size: 6.5, bold: true, align: 'center' })
    A.tm(d.hormat.toUpperCase(), X(60), y + 18, 80, { size: 6.5, bold: true, align: 'center' })
    y += 28
  }
  if (d.rek.length) {
    A.t('BANK ACCOUNT', KI + 1.5, y + 4, { size: 8.5, bold: true })
    A.kotak(KI, y + 6, X(71) - KI, 3 + d.rek.length * 5, { isi: NAVY })
    d.rek.forEach((r, i) => A.tm(r, KI + 1.5, y + 10.5 + i * 5, X(71) - KI - 3, { size: 8.5, color: PUTIH }))
  }
}

// 12. Judul tebal bergaris bawah di kanan, nomor dan Date di kiri, To, tabel tiga kolom berkepala abu dengan baris
// Payment dan Sisa Pembayaran, Term and Condition berisi riwayat, Bank Account tebal, Hormat Kami.
function c12(doc, inv, isian, y, bawah, ctx) {
  const A = alat(doc, ctx, 'helvetica'), d = data(inv, isian), { KI, KA, LB } = A, X = skala(A)
  const ABU3 = hex('D9D9D9')
  A.t(d.judul, KA, y + 6, { size: 16, bold: true, align: 'right' })
  A.garis(KA - A.lebar(d.judul, 16, true), y + 7.2, KA, y + 7.2, TINTA, 0.5)
  A.t(d.judul + ' #' + inv.nomor, KI, y + 18, { size: 8.5 }); A.t('Date: ' + inv.tanggal, KI, y + 23, { size: 8.5 })
  A.tm('To : ' + d.kepada, KI + 5, y + 33, LB - 10, { size: 8.5, bold: true })
  if (d.alamat) { A.tm('Address : ' + d.alamat, KI + 5, y + 37.5, LB - 10, { size: 8.5 }); y += 4.5 }
  y += 39
  const x = [KI, X(37), X(117), KA]
  A.kotak(KI, y, LB, 12, { isi: ABU3 })
  ;['JUMLAH', 'DESCRIPTION', 'KETERANGAN'].forEach((s, i) => A.t(s, (x[i] + x[i + 1]) / 2, y + 5, { size: 8, bold: true, align: 'center' }))
  const ur = [...uraianSel(A, d, x[2] - x[1] - 4, 8, 6), ...A.pecah(`Untuk ${inv.pax} Pax @ Rp. ${angka(inv.harga)},-`, x[2] - x[1] - 4, 8)]
  const hR = Math.max(26, ur.length * 4.2 + 8)
  A.t(inv.pax + ' Pax', (x[0] + x[1]) / 2, y + 19, { size: 8, align: 'center' })
  ur.forEach((u, i) => A.t(u, x[1] + 1.5, y + 17 + i * 4.2, { size: 8 }))
  A.tm('Rp' + angka(inv.subtotal) + ',-', x[2] + 1.5, y + 23, KA - x[2] - 3, { size: 8 })
  const yy = y + 12 + hR
  // Baris ringkasan: label di tengah sel gabungan kiri, nilai tebal di kolom KETERANGAN.
  const ring = [...(inv.diskon ? [['Diskon', '(Rp ' + angka(inv.diskon) + ',-)']] : []), ['Payment', 'Rp ' + angka(d.bayar) + ',-'], ['Sisa Pembayaran', d.sisa ? 'Rp ' + angka(d.sisa) + ',-' : 'Rp -']]
  ring.forEach(([l, v], i) => { A.t(l, (KI + x[2]) / 2, yy + 5 + i * 8.5, { size: 8, bold: true, align: 'center' }); A.tm(v, x[2] + 1.5, yy + 5.5 + i * 8.5, KA - x[2] - 3, { size: 8, bold: true }) })
  A.kotak(KI, y, LB, yy - y + ring.length * 8.5, { garis: TINTA, tebal: 0.25 })
  A.garis(KI, y + 12, KA, y + 12, TINTA, 0.25); A.garis(x[1], y, x[1], yy, TINTA, 0.25); A.garis(x[2], y, x[2], yy + ring.length * 8.5, TINTA, 0.25)
  ring.forEach((_, i) => A.garis(KI, yy + i * 8.5, KA, yy + i * 8.5, TINTA, 0.25))
  y = yy + ring.length * 8.5 + 4
  A.t('Term and Condition :', KI + 3, y, { size: 8, bold: true })
  A.t('Jumlah di atas dalam bentuk Rupiah', KI, y + 4.5, { size: 8 })
  const sesudah = 6 + (d.rek.length ? 8 + d.rek.length * 4.6 : 0) + (d.hormat ? 26 : 0)
  y = riwayat(A, d.note, KI, LB * 0.6, y + 4.5, bawah - y - 4.5 - sesudah, (b, i, x0, y1, h, w) => {
    A.tm(`Pembayaran ${tunai(b) ? 'cash' : 'by transfer' + (b.bank ? ' ' + b.bank : '')} tgl ${b.tanggal}`, x0, y1, w * 0.62, { size: h })
    A.t('Rp ' + angka(b.nominal) + ',-', x0 + w, y1, { size: h, align: 'right' })
  }) + 6
  if (d.rek.length) {
    A.t('Bank Account:', KI, y, { size: 8 })
    d.rek.forEach((r, i) => A.t(r, KI, y + 4.6 + i * 4.6, { size: 8, bold: true }))
    y += 8 + d.rek.length * 4.6
  }
  if (d.hormat) { A.t('Hormat Kami', KI, y + 3, { size: 8 }); A.t(d.hormat.toUpperCase(), KI, y + 21, { size: 8, bold: true }) }
}

// 13. Judul kecil di kiri, nomor tebal di tengah, Kepada dan Tanggal Inv, tabel bergaris berisi rincian, SUB TOTAL abu,
// baris kepala TGL DEPOSIT merah muda dengan daftar deposit di dalam tabel, TOTAL DEPOSIT dan PELUNASAN merah muda,
// rekening tebal, CATATAN, garis tanda tangan.
function c13(doc, inv, isian, y, bawah, ctx) {
  const A = alat(doc, ctx, 'helvetica'), d = data(inv, isian), { KI, KA, LB } = A, X = skala(A)
  const PINK = hex('DA9694'), PINK2 = hex('E6B8B7'), ABU4 = hex('BFBFBF')
  A.t(d.judul, KI, y + 3, { size: 10 })
  A.t('No. ' + inv.nomor, X(97), y + 9, { size: 7.5, bold: true, align: 'center' })
  A.t('Kepada', KI + 2, y + 17, { size: 7 }); A.tm(': ' + d.kepada, KI + 15, y + 17, LB - 20, { size: 7 })
  A.t('Tanggal Inv', KI + 2, y + 22, { size: 7 }); A.t(': ' + inv.tanggal, KI + 17, y + 22, { size: 7 })
  y += 27
  const x = [KI, X(8.5), X(27), X(107), X(119.5), X(147), X(154), KA]
  const y0 = y
  ;[['NO', 0], ['TANGGAL', 1], ['KETERANGAN', 2], ['JUMLAH', 3], ['HARGA', 4]].forEach(([s, i]) => A.t(s, (x[i] + x[i + 1]) / 2, y + 4, { size: 7, bold: true, align: 'center' }))
  A.t('(PAX)', (x[3] + x[4]) / 2, y + 8, { size: 7, bold: true, align: 'center' }); A.t('TOTAL', (x[5] + KA) / 2, y + 4, { size: 7, bold: true, align: 'center' })
  y += 10
  const ur = uraianSel(A, d, x[3] - x[2] - 4, 7, 5)
  const hR = Math.max(16, ur.length * 4 + 10)
  const yb = y + 8
  A.t('1', (x[0] + x[1]) / 2, yb, { size: 7, align: 'center' }); A.t(inv.tanggal, x[1] + 1.5, yb, { size: 7 })
  ur.forEach((u, i) => A.t(u, x[2] + 2, yb + i * 4, { size: 7 }))
  A.t(String(inv.pax), (x[3] + x[4]) / 2, yb, { size: 7, align: 'center' })
  A.t('Rp', x[4] + 2, yb, { size: 7 }); A.t(angka(inv.harga), x[5] - 2, yb, { size: 7, align: 'right' })
  A.t('Rp', x[5] + 1.2, yb, { size: 7 }); A.t(angka(inv.subtotal), KA - 1, yb, { size: 7, align: 'right' })
  A.t('Rp', x[5] + 1.2, yb + 4, { size: 7 }); A.t(inv.diskon ? '(' + angka(inv.diskon) + ')' : '-', KA - 1, yb + 4, { size: 7, align: 'right' })
  y += hR
  // SUB TOTAL abu di kolom HARGA sampai TOTAL.
  A.kotak(x[4], y - 5, KA - x[4], 5, { isi: ABU4 })
  A.t('SUB TOTAL', (x[4] + x[5]) / 2, y - 1.4, { size: 7, bold: true, align: 'center' }); A.t('Rp', x[5] + 1.2, y - 1.4, { size: 7, bold: true }); A.t(angka(inv.total), KA - 1, y - 1.4, { size: 7, bold: true, align: 'right' })
  A.garis(x[4], y - 5, KA, y - 5)
  // Kepala deposit merah muda selebar tabel.
  A.kotak(KI, y, LB, 5, { isi: PINK })
  A.t('TGL DEPOSIT', x[1] + 1.5, y + 3.6, { size: 7, bold: true }); A.t('KETERANGAN', x[2] + 2, y + 3.6, { size: 7, bold: true })
  A.garis(KI, y, KA, y)
  y += 5
  const sesudah = 3 * 5.5 + 7 + (d.rek.length ? 6 + d.rek.length * 4.6 : 0) + 12 + (d.hormat ? 18 + (d.jabatan ? 4 : 0) : 0)
  const ruang = bawah - y - sesudah
  const u = ukur(A, d.note.length, ruang)
  const ya = riwayat(A, d.note, KI, LB, y - u.baris * 0.3, ruang, (b, i, x0, y1, h, w) => {
    const p = v => x0 + w * v / 174, bank = String(b.bank || 'Transfer').toUpperCase()
    if (u.kolom > 1) {
      // Dua kolom: nomor, tanggal, keterangan dirapatkan; nominal rata kanan.
      A.tm(`${i + 1}  ${b.tanggal}  ${bank}`, x0 + 1, y1, w - 26, { size: h * 0.85 }); A.t('Rp ' + angka(b.nominal), x0 + w - 1, y1, { size: h * 0.85, align: 'right' })
      return
    }
    A.t(String(i + 1), p(4.3), y1, { size: h * 0.85, align: 'center' }); A.t(b.tanggal, p(10), y1, { size: h * 0.85 })
    A.tm(bank, p(29), y1, p(105) - p(29), { size: h * 0.85 })
    A.t('Rp', p(148), y1, { size: h * 0.85 }); A.t(angka(b.nominal), x0 + w - 1, y1, { size: h * 0.85, align: 'right' })
  })
  const yd = d.note.length ? ya - u.baris * 0.3 : y + 5
  // Garis tegak tabel; untuk riwayat dua kolom garis tegak berhenti di atas daftar deposit.
  const ujung = u.kolom === 1 ? yd : y - 5
  ;[1, 2, 3, 4, 5].forEach(i => A.garis(x[i], y0, x[i], ujung))
  A.garis(x[6], y0 + 10, x[6], ujung)
  A.kotak(KI, y0, LB, yd - y0, { garis: TINTA, tebal: 0.25 }); A.garis(KI, y0 + 10, KA, y0 + 10)
  y = yd
  // TOTAL DEPOSIT, baris kosong, PELUNASAN merah muda; bingkai kiri diteruskan.
  const ring = [['TOTAL DEPOSIT', d.bayar], ['', null], ['PELUNASAN', d.sisa]]
  ring.forEach(([l, v], i) => {
    const y1 = y + i * 5.5
    if (l === 'PELUNASAN') A.kotak(x[5], y1, KA - x[5], 5.5, { isi: PINK2 })
    A.kotak(x[4], y1, KA - x[4], 5.5, { garis: TINTA, tebal: 0.25 }); A.garis(x[5], y1, x[5], y1 + 5.5)
    if (l) A.t(l, x[4] + 2, y1 + 3.9, { size: 7, bold: true })
    if (v != null) A.t('Rp ' + angka(v), KA - 1, y1 + 3.9, { size: 7, bold: true, align: 'right' })
  })
  A.garis(KI, y, KI, y + 3 * 5.5)
  y += 3 * 5.5 + 7
  d.rek.forEach((r, i) => A.tm(r, KI + 2, y + i * 4.6, LB - 4, { size: 7, bold: true }))
  y += d.rek.length ? 6 + d.rek.length * 4.6 : 0
  A.t('CATATAN :', KI + 2, y, { size: 7, bold: true })
  A.tm(d.terbilang ? 'Terbilang: ' + d.terbilang : '-', KI, y + 4, LB, { size: 7, italic: true })
  y += 6
  if (d.hormat) {
    const w = Math.max(20, A.lebar(d.hormat, 7, true) + 4)
    A.garis(X(87) - w / 2, y + 12, X(87) + w / 2, y + 12, TINTA, 0.25)
    A.t(d.hormat, X(87), y + 16, { size: 7, bold: true, align: 'center' })
    jabatanDi(A, d, X(87), y + 20, 'center', 7)
  }
}

// 14. No. dan Tanggal di atas, Kepada Yth, judul kecil, tabel bergaris (NO, DESCRIPTION, JUMLAH PAX, HARGA, TOTAL),
// ringkasan TOTAL kuning, PAYMENT berisi tanggal transfer kecil, BILL, terbilang miring kecil, nama perusahaan tebal
// bergaris bawah, NOTE berisi rekening.
function c14(doc, inv, isian, y, bawah, ctx) {
  const A = alat(doc, ctx, 'helvetica'), d = data(inv, isian), { KI, KA, LB } = A, X = skala(A)
  const KUNING = hex('FFFF00')
  A.t('No.', KI + 11, y + 4, { size: 10.5 }); A.t(': ' + inv.nomor, KI + 25, y + 4, { size: 10.5 })
  A.t('Tanggal', KI + 11, y + 9.5, { size: 10.5 }); A.t(': ' + inv.tanggal, KI + 25, y + 9.5, { size: 10.5 })
  A.tm('Kepada Yth, ' + d.kepada, KI + 5, y + 19, LB - 5, { size: 10.5 })
  A.t(d.judul, KI, y + 27, { size: 10.5 })
  y += 34
  const x = [KI, X(8), X(92.5), X(115.5), X(144.5), KA]
  ;['NO', 'DESCRIPTION', 'JUMLAH', 'HARGA', 'TOTAL'].forEach((s, i) => A.t(s, x[i] + 1.5, y + 3.8, { size: 7.5, bold: true }))
  A.t('PAX', x[2] + 1.5, y + 7.3, { size: 7.5, bold: true })
  const ur = uraianSel(A, d, x[2] - x[1] - 4, 7.5, 10)
  const hR = Math.max(20, ur.length * 4.4 + 6)
  const yb = y + 13.5
  A.t('1', x[0] + 1.5, yb, { size: 7.5 })
  ur.forEach((u, i) => A.t(u, x[1] + 1.5, yb + i * 4.4, { size: 7.5, bold: i === 0, italic: i > 0 }))
  A.t(String(inv.pax), x[2] + 1.5, yb, { size: 7.5 }); A.tm('Rp' + angka(inv.harga), x[3] + 1.5, yb, x[4] - x[3] - 3, { size: 7.5 }); A.tm('Rp' + angka(inv.subtotal), x[4] + 1.5, yb, KA - x[4] - 3, { size: 7.5 })
  A.kotak(KI, y, LB, 9 + hR, { garis: TINTA, tebal: 0.25 }); A.garis(KI, y + 9, KA, y + 9, TINTA, 0.25)
  for (let i = 1; i < 5; i++) A.garis(x[i], y, x[i], y + 9 + hR, TINTA, 0.25)
  const yT = y + 9 + hR
  y = yT
  // Ringkasan di dua kolom kanan; sel PAYMENT melebar menampung daftar transfer.
  const sel = (l, v, h, isi) => {
    if (isi) A.kotak(x[3], y, KA - x[3], h, { isi })
    A.kotak(x[3], y, KA - x[3], h, { garis: TINTA, tebal: 0.25 }); A.garis(x[4], y, x[4], y + h, TINTA, 0.25)
    A.t(l, x[3] + 1.5, y + 4, { size: 7.5, bold: true }); A.tm(v, x[4] + 1.5, y + 4, KA - x[4] - 3, { size: 7.5, bold: true })
  }
  if (inv.diskon) { sel('SUBTOTAL', 'Rp' + angka(inv.subtotal), 5.5); y += 5.5; sel('DISKON', '(Rp' + angka(inv.diskon) + ')', 5.5); y += 5.5 }
  sel('TOTAL', 'Rp' + angka(inv.total), 5.5, KUNING); y += 5.5
  const sesudah = 5.5 + 16 + (d.hormat ? 9 : 0) + (d.rek.length ? 8 + d.rek.length * 5 : 0)
  const ruang = bawah - y - 5 - sesudah
  const u = ukur(A, d.note.length, ruang)
  const hP = 5.5 + u.h
  sel('PAYMENT', 'Rp' + angka(d.bayar), hP)
  riwayat(A, d.note, x[3] + 1.5, KA - x[3] - 3, y + 4.5, ruang, (b, i, x0, y1, h, w) => {
    A.tm(`${b.tanggal} -${b.bank || 'Transfer'}`, x0, y1, w * 0.48, { size: h * 0.8 }); A.tm('Rp' + angka(b.nominal), x0 + w, y1, w * 0.5, { size: h * 0.8, align: 'right' })
  })
  y += hP
  sel('BILL', 'Rp' + angka(d.sisa), 5.5); y += 5.5
  A.garis(KI, yT, KI, y, TINTA, 0.25)
  A.tm('Terbilang : ' + d.terbilang, KI + 5, y + 5, LB - 10, { size: 6.5, italic: true })
  y += 16
  if (d.hormat) {
    A.tm(d.hormat.toUpperCase(), KI + 5, y, LB - 10, { size: 10, bold: true })
    A.garis(KI + 5, y + 0.8, KI + 5 + Math.min(LB - 10, A.lebar(d.hormat.toUpperCase(), 10, true)), y + 0.8, TINTA, 0.3)
    y += 9
  }
  if (d.rek.length) {
    A.t('NOTE :', KI + 5, y, { size: 7.5, bold: true })
    A.t('Pembayaran dapat dilakukan melalui transfer ke rekening:', KI + 5, y + 5, { size: 9.5 })
    d.rek.forEach((r, i) => A.tm(r, KI + 5, y + 10 + i * 5, LB - 10, { size: 9.5, bold: i === 0 }))
  }
}

// 15. Judul biru, nomor tebal, Perihal dan Waktu Tagihan, KEPADA rata kanan, DETAIL TAGIHAN, tabel berlatar abu muda
// dengan TOTAL TAGIHAN, PEMBAYARAN DILAKUKAN (waktu, metode, jumlah) dan TOTAL KEKURANGAN, tujuan transfer berbutir.
function c15(doc, inv, isian, y, bawah, ctx) {
  const A = alat(doc, ctx, 'helvetica'), d = data(inv, isian), { KI, KA, LB } = A, X = skala(A)
  const BIRU = hex('2E75B6'), LATAR = hex('F5F5F5'), BINGKAI = hex('D9D9D9'), GELAP = hex('333333')
  A.t(d.judul, KI, y + 3, { size: 9.5, bold: true, color: BIRU })
  A.t(d.judul + ' ' + inv.nomor, KI, y + 13, { size: 8.5, bold: true, color: GELAP })
  A.tm('Perihal : ' + (d.uraian[0] || '-'), KI, y + 19, LB * 0.6, { size: 7 })
  A.t('Waktu Tagihan : ' + inv.tanggal, KI, y + 24.5, { size: 7 })
  A.t('KEPADA', KA, y + 34, { size: 8, bold: true, color: GELAP, align: 'right' }); A.tm(d.kepada, KA, y + 40, 110, { size: 10, color: GELAP, align: 'right' })
  A.t('DETAIL TAGIHAN', W / 2, y + 51, { size: 8, bold: true, color: GELAP, align: 'center' })
  y += 55
  const x = [KI, X(9), X(82), X(116), X(144), KA]
  const ur = uraianSel(A, d, x[2] - x[1] - 6, 7, 10)
  const hR = Math.max(24, ur.length * 5.2 + 10)
  A.kotak(KI, y + 11, LB, hR, { isi: LATAR })
  ;[['NO'], ['DESKRIPSI TAGIHAN'], ['JUMLAH PEMBELIAN'], ['HARGA', 'SATUAN'], ['SUBTOTAL']].forEach((s, i) => s.forEach((p, j) => A.t(p, (x[i] + x[i + 1]) / 2, y + 6.5 + j * 4 - (s.length - 1) * 2, { size: 7.5, bold: true, color: GELAP, align: 'center' })))
  ur.forEach((u, i) => A.t(u, x[1] + 3, y + 18 + i * 5.2, { size: 7 }))
  A.t('1', (x[0] + x[1]) / 2, y + 21, { size: 7, align: 'center' }); A.t(String(inv.pax), (x[2] + x[3]) / 2, y + 21, { size: 7, align: 'center' })
  A.tm(idr(inv.harga), x[4] - 1.5, y + 19, x[4] - x[3] - 3, { size: 7, align: 'right' }); A.tm(idr(inv.subtotal), KA - 1.5, y + 19, KA - x[4] - 3, { size: 7, align: 'right' })
  const yy = y + 11 + hR
  const ring = [...(inv.diskon ? [['DISKON', '(' + idr(inv.diskon) + ')']] : []), ['TOTALTAGIHAN', idr(inv.total)]]
  ring.forEach(([l, v], i) => { A.t(l, (KI + x[4]) / 2, yy + 4.8 + i * 7, { size: 7.5, bold: true, color: GELAP, align: 'center' }); A.tm(v, KA - 1.5, yy + 4.8 + i * 7, KA - x[4] - 3, { size: 7.5, bold: true, color: GELAP, align: 'right' }) })
  A.kotak(KI, y, LB, yy - y + ring.length * 7, { garis: BINGKAI, tebal: 0.25 })
  A.garis(KI, y + 11, KA, y + 11, BINGKAI, 0.4)
  for (let i = 1; i < 5; i++) A.garis(x[i], y, x[i], yy, BINGKAI, 0.25)
  ring.forEach((_, i) => { A.garis(KI, yy + i * 7, KA, yy + i * 7, BINGKAI, 0.25); A.garis(x[4], yy + i * 7, x[4], yy + (i + 1) * 7, BINGKAI, 0.25) })
  y = yy + ring.length * 7 + 9
  // PEMBAYARAN DILAKUKAN: tiga kolom; latar abu digambar dulu dengan tinggi hasil ukur().
  A.t('PEMBAYARAN DILAKUKAN', W / 2, y, { size: 8, bold: true, color: GELAP, align: 'center' })
  y += 4
  const k = [KI, X(64), X(129), KA]
  ;['WAKTU PEMBAYARAN', 'METODE PEMBAYARAN', 'JUMLAH PEMBAYARAN'].forEach((s, i) => A.t(s, (k[i] + k[i + 1]) / 2, y + 4.8, { size: 7.5, bold: true, color: GELAP, align: 'center' }))
  const sesudah = 7 + 10 + Math.max(d.rek.length ? 6 + d.rek.length * 5 : 0, d.hormat ? 24 : 0)
  const ruang = bawah - y - 7 - sesudah
  const u = ukur(A, d.note.length, ruang)
  const ya = d.note.length ? y + 7 + u.h : y + 13
  A.kotak(KI, y + 7, LB, ya - y, { isi: LATAR })
  if (d.note.length) {
    riwayat(A, d.note, KI, LB, y + 7 - u.baris * 0.2, ruang, (b, i, x0, y1, h, w) => {
      const p = v => x0 + w * v / 174
      A.t(b.tanggal, p(32), y1, { size: h * 0.85, align: 'center' }); A.tm(String(b.bank || 'Transfer').toUpperCase(), p(96.5), y1, p(60) - p(0), { size: h * 0.85, align: 'center' })
      A.tm(idr(b.nominal), p(151.5), y1, p(44) - p(0), { size: h * 0.85, align: 'center' })
    })
  } else A.t('-', W / 2, y + 11.5, { size: 7, align: 'center' })
  A.kotak(KI, y, LB, ya - y + 7, { garis: BINGKAI, tebal: 0.25 })
  A.garis(KI, y + 7, KA, y + 7, BINGKAI, 0.4); A.garis(KI, ya, KA, ya, BINGKAI, 0.4)
  if (u.kolom === 1) [1, 2].forEach(i => A.garis(k[i], y, k[i], ya, BINGKAI, 0.25))
  A.garis(k[2], ya, k[2], ya + 7, BINGKAI, 0.25)
  A.t('TOTAL KEKURANGAN PEMBAYARAN', (KI + k[2]) / 2, ya + 4.6, { size: 6.5, bold: true, color: GELAP, align: 'center' }); A.t(idr(d.sisa), (k[2] + KA) / 2, ya + 4.6, { size: 7, bold: true, color: GELAP, align: 'center' })
  y = ya + 17
  if (d.rek.length) {
    A.t('Untuk pembayaran melalui transfer dapat ditujukan ke :', KI + 1, y, { size: 7.5, bold: true, color: GELAP })
    d.rek.forEach((r, i) => { doc.setFillColor(...TINTA); doc.circle(KI + 2, y + 4.2 + i * 5, 0.45, 'F'); A.tm(r, KI + 3.5, y + 5.2 + i * 5, LB * 0.6, { size: 9.5 }) })
  }
  hormatDi(A, d, KA, y, 'right')
}

// 16. Judul kecil, NO dan tanggal sebaris, To besar, tabel bergaris dengan kepala bertingkat (PAX/PRICE: QTY, PRICE),
// baris TOTAL, PAYMENT, DP n per pembayaran, BALANCE DUE; Note, Bank Account serif kecil, Prepared by.
function c16(doc, inv, isian, y, bawah, ctx) {
  const A = alat(doc, ctx, 'helvetica'), S = alat(doc, ctx, 'times'), d = data(inv, isian), { KI, KA, LB } = A, X = skala(A)
  A.t(d.judul, KI, y + 3, { size: 9 })
  A.t('NO', KI + 7, y + 11, { size: 6.5, bold: true }); A.t(': ' + inv.nomor, KI + 14, y + 11, { size: 9.5, bold: true })
  A.tm(d.kotaTgl || inv.tanggal, KI + 20 + A.lebar(': ' + inv.nomor, 9.5, true), y + 11, KA - KI - 21 - A.lebar(': ' + inv.nomor, 9.5, true), { size: 8, bold: true })
  A.t('To', KI + 7, y + 19.5, { size: 11 }); A.tm(':  ' + d.kepada, KI + 19, y + 19.5, LB - 20, { size: 11 })
  if (d.alamat) { A.t('Address', KI + 7, y + 25, { size: 9 }); A.tm(':  ' + d.alamat, KI + 19, y + 25, LB - 20, { size: 9 }); y += 5 }
  y += 25
  const x = [KI, X(9), X(84), X(109), X(142), KA]
  ;[['NO', 0], ['DESCRIPTION', 1]].forEach(([s, i]) => A.t(s, (x[i] + x[i + 1]) / 2, y + 9, { size: 6.5, bold: true, align: 'center' }))
  A.t('PAX/PRICE', (x[2] + x[4]) / 2, y + 6, { size: 6.5, bold: true, align: 'center' }); A.t('AMOUNT', (x[4] + KA) / 2, y + 6, { size: 6.5, bold: true, align: 'center' })
  A.t('QTY', (x[2] + x[3]) / 2, y + 14.3, { size: 6.5, bold: true, align: 'center' }); A.t('PRICE', (x[3] + x[4]) / 2, y + 14.3, { size: 6.5, bold: true, align: 'center' })
  const ur = uraianSel(A, d, x[2] - x[1] - 6, 6.5, 12)
  const hR = Math.max(24, ur.length * 4.8 + 8)
  const yb = y + 16
  ur.forEach((u, i) => A.t(u, x[1] + 2, yb + 5 + i * 4.8, { size: 6.5, bold: i === 0, italic: i > 0 }))
  const ym = yb + hR / 2 + 1
  A.t('1', (x[0] + x[1]) / 2, ym, { size: 6.5, align: 'center' }); A.t(String(inv.pax), (x[2] + x[3]) / 2, ym, { size: 6.5, align: 'center' })
  A.t('Rp. ' + angka(inv.harga), (x[3] + x[4]) / 2, ym, { size: 6.5, align: 'center' }); A.t('Rp. ' + angka(inv.subtotal), (x[4] + KA) / 2, ym, { size: 6.5, align: 'center' })
  A.kotak(KI, y, LB, 16 + hR, { garis: TINTA, tebal: 0.3 })
  A.garis(KI, y + 16, KA, y + 16); A.garis(x[2], y + 11, x[4], y + 11); A.garis(x[1], y, x[1], yb + hR); A.garis(x[2], y, x[2], yb + hR); A.garis(x[3], y + 11, x[3], yb + hR); A.garis(x[4], y, x[4], yb + hR)
  y = yb + hR
  const yT = y
  // Ringkasan selebar tabel, dibagi di garis kolom QTY.
  const baris = (l, v, h = 7) => { A.garis(KI, y + h, KA, y + h); A.garis(x[2], y, x[2], y + h); A.t(l, (KI + x[2]) / 2, y + h / 2 + 1.3, { size: 7, bold: true, align: 'center' }); A.t(v, (x[2] + KA) / 2, y + h / 2 + 1.3, { size: 7, bold: true, align: 'center' }); y += h }
  if (inv.diskon) { baris('SUBTOTAL', 'Rp. ' + angka(inv.subtotal)); baris('DISKON', '(Rp. ' + angka(inv.diskon) + ')') }
  baris('TOTAL', 'Rp. ' + angka(inv.total))
  baris('PAYMENT', 'Rp. ' + angka(d.bayar))
  const sesudah = 7 + 11 + 10 + (d.rek.length ? 8 + d.rek.length * 4 : 0) + (d.hormat ? 24 : 6)
  const ruang = bawah - y - sesudah
  const u = ukur(A, d.note.length, ruang)
  if (d.note.length) {
    // Baris DP: tiap baris diberi garis bawah bila satu kolom; nilai di bawah kolom PAYMENT.
    riwayat(A, d.note, KI, LB, y - u.baris * 0.3, ruang, (b, i, x0, y1, h, w) => {
      const p = v => x0 + w * v / 174
      A.tm(`DP ${i + 1} (${b.tanggal}${b.bank ? ', ' + b.bank : ''})`, p(42), y1, p(76) - p(0), { size: h * 0.8, align: 'center' })
      A.t('Rp' + angka(b.nominal), p(129), y1, { size: h * 0.8, align: 'center' })
      if (u.kolom === 1) A.garis(KI, y1 + u.baris * 0.3, KA, y1 + u.baris * 0.3, TINTA, 0.2)
    })
    const ya = y + u.h - u.baris * 0.6
    if (u.kolom === 1) A.garis(x[2], y, x[2], ya, TINTA, 0.3)
    else A.garis(KI, ya, KA, ya)
    y = ya
  }
  baris('BALANCE DUE', 'Rp. ' + angka(d.sisa))
  A.garis(KI, yT, KI, y); A.garis(KA, yT, KA, y)
  y += 11
  A.tm('Note: ' + (d.terbilang || '-'), KI + 1.5, y, LB - 2, { size: 9.5 })
  y += 10
  if (d.rek.length) {
    S.t('Bank Account:', KI + 7, y, { size: 6.5 })
    d.rek.forEach((r, i) => S.t('-' + r, KI + 7, y + 4.5 + i * 4, { size: 6.5, bold: true }))
    y += 8 + d.rek.length * 4
  }
  A.t('Prepared by', KI + 15, y + 4, { size: 10 })
  if (d.hormat) A.t(d.hormat, KI + 15, y + 22, { size: 10, bold: true })
}

// 17. Judul tebal, Bill To, Invoice No dan Date menjorok, tabel bergaris berkepala abu muda (NO, DETAIL, HARGA,
// JUMLAH, TOTAL dengan Rp terpisah), baris Jumlah / Payment n / Sisa kuning, rekening, nama perusahaan bergaris bawah.
function c17(doc, inv, isian, y, bawah, ctx) {
  const A = alat(doc, ctx, 'helvetica'), d = data(inv, isian), { KI, KA, LB } = A, X = skala(A)
  const MUDA = hex('F2F2F2'), KUNING = hex('FFFF00')
  A.t(d.judul, KI + 6, y + 4, { size: 11, bold: true })
  A.t('Bill To :', KI + 6, y + 18, { size: 9 }); A.tm(d.kepada, KI + 6, y + 23, LB - 10, { size: 9 })
  A.t('Invoice No : ' + inv.nomor, KI + 16, y + 32, { size: 9 }); A.t('Date : ' + inv.tanggal, KI + 16, y + 37, { size: 9 })
  y += 41
  const x = [KI, X(10), X(83), X(110), X(138), X(148), KA]
  A.kotak(KI, y, LB, 14, { isi: MUDA })
  ;[['NO', 0, 1], ['DETAIL', 1, 2], ['HARGA', 2, 3], ['JUMLAH', 3, 4], ['TOTAL', 4, 6]].forEach(([s, a, b]) => A.t(s, (x[a] + x[b]) / 2, y + 12, { size: 7, bold: true, align: 'center' }))
  const ur = uraianSel(A, d, x[2] - x[1] - 4, 7, 12)
  const hR = Math.max(30, ur.length * 4.7 + 10)
  const yb = y + 18.5
  A.t('1', (x[0] + x[1]) / 2, yb, { size: 7, align: 'center' })
  ur.forEach((u, i) => A.t(u, x[1] + 3, yb + i * 4.7, { size: 7, bold: i === 0 }))
  A.t('Rp. ' + angka(inv.harga), (x[2] + x[3]) / 2, yb + 13, { size: 7, align: 'center' }); A.t(inv.pax + ' PAX', (x[3] + x[4]) / 2, yb + 13, { size: 7, align: 'center' })
  A.t('Rp', x[4] + 1.5, yb + 20, { size: 7 }); A.t(angka(inv.subtotal), KA - 2, yb + 24, { size: 7, align: 'right' })
  A.kotak(KI, y, LB, 14 + hR, { garis: TINTA, tebal: 0.25 }); A.garis(KI, y + 14, KA, y + 14, TINTA, 0.25)
  ;[1, 2, 3, 4].forEach(i => A.garis(x[i], y, x[i], y + 14 + hR, TINTA, 0.25)); A.garis(x[5], y + 14, x[5], y + 14 + hR, TINTA, 0.25)
  y += 14 + hR
  const yT = y
  // Baris ringkasan 5 mm: label tebal di tengah, RP. dan angka di kolom TOTAL.
  const baris = (l, v, isi) => {
    if (isi) A.kotak(KI, y, LB, 5, { isi })
    A.t(l, X(89), y + 3.6, { size: 7, bold: true, align: 'center' }); A.t('RP.', x[4] + 1.5, y + 3.6, { size: 7, bold: true }); A.t(angka(v), KA - 1, y + 3.6, { size: 7, bold: true, align: 'right' })
    A.garis(KI, y + 5, KA, y + 5, TINTA, 0.25); y += 5
  }
  baris('Jumlah', inv.subtotal)
  if (inv.diskon) baris('Diskon', inv.diskon)
  const sesudah = 5 + 8 + (d.rek.length ? 6 + d.rek.length * 4.6 : 0) + (d.hormat ? 12 : 0)
  const ruang = bawah - y - sesudah
  const u = ukur(A, d.note.length, ruang)
  if (d.note.length) {
    riwayat(A, d.note, KI, LB, y - u.baris * 0.3, ruang, (b, i, x0, y1, h, w) => {
      const p = v => x0 + w * v / 174
      A.tm(`Payment ${i + 1} (${b.tanggal})`, p(89), y1, p(50) - p(0), { size: h * 0.8, bold: true, align: 'center' })
      A.t('RP.', p(138) + 1.5, y1, { size: h * 0.8, bold: true }); A.t(angka(b.nominal), x0 + w - 1, y1, { size: h * 0.8, bold: true, align: 'right' })
      if (u.kolom === 1) A.garis(KI, y1 + u.baris * 0.3, KA, y1 + u.baris * 0.3, TINTA, 0.25)
    })
    y += u.h - u.baris * 0.6
    A.garis(KI, y, KA, y, TINTA, 0.25)
  }
  baris('Sisa', d.sisa, KUNING)
  A.garis(KI, yT, KI, y, TINTA, 0.25); A.garis(KA, yT, KA, y, TINTA, 0.25)
  y += 8
  if (d.rek.length) {
    A.t('Bill Transfer to :', x[2], y, { size: 7, bold: true })
    d.rek.forEach((r, i) => A.tm(r, x[2], y + 5 + i * 4.6, KA - x[2], { size: 7, bold: i === 0 }))
    y += 6 + d.rek.length * 4.6
  }
  if (d.hormat) {
    A.tm(d.hormat.toUpperCase(), X(14), y + 8, LB - 20, { size: 8.5, bold: true })
    A.garis(X(14), y + 8.8, X(14) + Math.min(LB - 20, A.lebar(d.hormat.toUpperCase(), 8.5, true)), y + 8.8, TINTA, 0.3)
  }
}

// 18. Judul kecil, kotak putus-putus nomor/tanggal dan Invoice To, kepala tabel jingga di bawah garis, rincian dengan
// angka di baris bawah, garis, Total/Deposit/Rest Payment jingga/Amount Paid, kotak rekening dan PAYMENT putus-putus,
// tanggal rata kanan, FINANCE.
function c18(doc, inv, isian, y, bawah, ctx) {
  const A = alat(doc, ctx, 'helvetica'), d = data(inv, isian), { KI, KA, LB } = A, X = skala(A)
  const JINGGA = hex('FABF8F')
  A.t(d.judul, KI, y + 3, { size: 9 })
  putus(doc, A, KI, y + 7, X(65) - KI, 15)
  A.t('Invoice No', X(26), y + 13, { size: 7.5, align: 'right' }); A.t(':', X(30), y + 13, { size: 7.5 }); A.tm(inv.nomor, X(64), y + 13, X(64) - X(33), { size: 7.5, align: 'right' })
  A.t('Invoice Date', X(26), y + 18.5, { size: 7.5, align: 'right' }); A.t(':', X(30), y + 18.5, { size: 7.5 }); A.t(inv.tanggal, X(64), y + 18.5, { size: 7.5, align: 'right' })
  putus(doc, A, X(65), y + 4, X(113) - X(65), 18)
  A.t('Invoice To:', X(67), y + 9, { size: 7.5, bold: true })
  A.pecah(d.kepada, X(112) - X(67), 7.5, true).slice(0, 2).forEach((s, i) => A.t(s, X(67), y + 14 + i * 4, { size: 7.5, bold: true }))
  y += 30
  A.kotak(KI, y, LB, 5.5, { isi: JINGGA }); A.garis(KI, y, KA, y, TINTA, 0.4)
  ;[['Date', X(3)], ['Description', X(22)], ['Qty', X(88)], ['Unit Price', X(105)], ['Amount', X(138)]].forEach(([s, xx]) => A.t(s, xx, y + 4, { size: s === 'Amount' ? 8.5 : 7.5, bold: s === 'Amount' }))
  const ur = uraianSel(A, d, X(84) - X(22), 7.5, 8)
  A.t(inv.tanggal, X(2), y + 10, { size: 7.5 })
  ur.forEach((u, i) => A.t(u, X(22), y + 10 + i * 4.6, { size: 7.5, bold: i === 0, italic: i > 0 }))
  const yAngka = y + 10 + ur.length * 4.6 + 4
  A.t(inv.pax + 'Pax', X(88), yAngka, { size: 7.5 }); A.t('Rp' + angka(inv.harga), X(105), yAngka, { size: 7.5 }); A.t('Rp' + angka(inv.subtotal), X(138), yAngka, { size: 7.5 })
  y = Math.max(yAngka + 10, y + 40)
  A.garis(KI, y, KA, y, TINTA, 0.3)
  y += 1
  // Ringkasan rata kanan; Rest Payment berlatar jingga selebar isi.
  const baris = (l, v, o = {}) => {
    if (o.isi) A.kotak(KI, y, LB, 5, { isi: o.isi })
    A.t(l, X(131), y + 3.7, { size: 7.5, bold: o.bold, align: 'right' }); A.t('Rp', X(140), y + 3.7, { size: 7.5, bold: o.bold }); A.t(angka(v), KA - 1, y + 3.7, { size: 7.5, bold: o.bold, align: 'right' })
    y += 5
  }
  if (inv.diskon) { baris('Subtotal', inv.subtotal); baris('Discount', inv.diskon) }
  baris('Total', inv.total); baris('Deposit', d.bayar); baris('Rest Payment', d.sisa, { isi: JINGGA }); baris('Amount Paid', d.bayar, { bold: true })
  y += 10
  if (d.rek.length) {
    putus(doc, A, KI, y, X(85) - KI, 4 + d.rek.length * 4.6)
    d.rek.forEach((r, i) => A.tm(r, KI + 4, y + 4.2 + i * 4.6, X(85) - KI - 6, { size: 7.5, bold: i > 0 }))
    y += 4 + d.rek.length * 4.6 + 8
  }
  const sesudah = 8 + (d.hormat ? 22 + (d.jabatan ? 4 : 0) : 2)
  if (d.note.length) {
    const ruang = bawah - y - 6 - sesudah
    const u = ukur(A, d.note.length, ruang)
    putus(doc, A, KI, y, LB * 0.55, 6 + u.h)
    A.t('PAYMENT', KI + 2.5, y + 4, { size: 7.5 })
    riwayat(A, d.note, KI + 2.5, LB * 0.55 - 5, y + 4 - u.baris * 0.2, ruang, (b, i, x0, y1, h, w) => {
      A.tm(`${b.tanggal}${b.bank ? ' ' + b.bank : ''}`, x0, y1, w * 0.55, { size: h }); A.tm('Rp' + angka(b.nominal), x0 + w, y1, w * 0.44, { size: h, align: 'right' })
    })
    y += 6 + u.h
  }
  y += 8
  A.t(d.kotaTgl || inv.tanggal, KA, y, { size: 8.5, align: 'right' })
  if (d.hormat) A.tm(d.hormat.toUpperCase(), X(150), y + 20, 60, { size: 8, bold: true, align: 'center' })
  jabatanDi(A, d, X(150), y + (d.hormat ? 24.5 : 20), 'center', 8, { bold: true })
}

// 19. Judul biru muda, kotak INVOICE # / DATE / CUSTOMER ID / TERMS berkepala abu, kotak BILL TO, tabel berkepala abu
// (DESCRIPTION, QTY, UNIT PRICE, AMOUNT), TOTAL BILL, baris DP per pembayaran, TAGIHAN berlatar abu, OUR BANK dan
// FINANCE DEPT dalam kotak putus-putus.
function c19(doc, inv, isian, y, bawah, ctx) {
  const A = alat(doc, ctx, 'helvetica'), S = alat(doc, ctx, 'times'), d = data(inv, isian), { KI, KA, LB } = A, X = skala(A)
  const BIRU = hex('8EAADB'), ABU3 = hex('D9D9D9'), BINGKAI = hex('808080')
  A.t(d.judul, KI, y + 3, { size: 10, color: BIRU })
  // Kotak info: dua pasang kepala abu dan isinya.
  const xi = [KI, X(46), X(72)], yi = y + 5
  ;[[0, ['INVOICE #', 'DATE']], [11.5, ['CUSTOMER ID', 'TERMS']]].forEach(([dy, l]) => {
    A.kotak(KI, yi + dy, xi[2] - KI, 5.5, { isi: ABU3 })
    l.forEach((s, i) => A.t(s, (xi[i] + xi[i + 1]) / 2, yi + dy + 3.8, { size: 5.5, bold: true, align: 'center' }))
  })
  S.tm(inv.nomor, (xi[0] + xi[1]) / 2, yi + 9.8, xi[1] - xi[0] - 3, { size: 7.5, align: 'center' }); S.t(inv.tanggal, (xi[1] + xi[2]) / 2, yi + 9.8, { size: 7.5, align: 'center' })
  S.pecah(d.kepada, xi[1] - xi[0] - 4, 7).slice(0, 2).forEach((s, i) => S.t(s, (xi[0] + xi[1]) / 2, yi + 21.5 + i * 3.8, { size: 7, align: 'center' }))
  ;(d.sisa > 0 ? ['NOT PAID IN', 'FULL'] : ['PAID IN FULL']).forEach((s, i) => S.t(s, (xi[1] + xi[2]) / 2, yi + 21.5 + i * 4.5, { size: 7, align: 'center' }))
  A.kotak(KI, yi, xi[2] - KI, 27, { garis: BINGKAI, tebal: 0.25 }); A.garis(xi[1], yi, xi[1], yi + 27, BINGKAI, 0.25)
  ;[5.5, 11.5, 17].forEach(g => A.garis(KI, yi + g, xi[2], yi + g, BINGKAI, 0.25))
  putus(doc, A, KI, yi + 27, xi[2] - KI, 5)
  // Kotak BILL TO.
  const yb = yi + 40
  A.kotak(KI, yb, X(71) - KI, 5.5, { isi: ABU3 }); A.t('BILL TO', X(70), yb + 3.9, { size: 5.5, bold: true, align: 'right' })
  A.tm(d.kepada, KI + 1, yb + 9.5, X(70) - KI - 2, { size: 6 })
  A.kotak(KI, yb, X(71) - KI, 11, { garis: BINGKAI, tebal: 0.25 })
  y = yb + 20
  const x = [KI, X(99), X(113.5), X(142.5), KA]
  A.kotak(KI, y, LB, 6.5, { isi: ABU3 })
  ;['DESCRIPTION', 'QTY', 'UNIT PRICE', 'AMOUNT'].forEach((s, i) => A.t(s, (x[i] + x[i + 1]) / 2, y + 4.5, { size: 6, bold: true, align: 'center' }))
  const ur = uraianSel(A, d, x[1] - KI - 6, 6.5, 12)
  const hR = Math.max(26, ur.length * 4.4 + 10)
  ur.forEach((u, i) => A.t(u, KI + 2, y + 14 + i * 4.4, { size: 6.5 }))
  A.t(String(inv.pax), (x[1] + x[2]) / 2, y + 14, { size: 6.5, align: 'center' })
  A.t('Rp', x[2] + 3, y + 14, { size: 6.5 }); A.t(angka(inv.harga), x[3] - 3, y + 14, { size: 6.5, align: 'right' })
  A.t('Rp', x[3] + 3, y + 14, { size: 6.5 }); A.t(angka(inv.subtotal), KA - 3, y + 14, { size: 6.5, align: 'right' })
  ;[1, 2, 3].forEach(i => A.garis(x[i], y, x[i], y + 6.5 + hR, BINGKAI, 0.25))
  const yT = y
  y += 6.5 + hR
  // Baris ringkasan: label tebal di tengah kolom QTY–UNIT PRICE, Rp dan angka di kolom AMOUNT.
  const baris = (l, v, h = 5.5) => {
    A.garis(KI, y, KA, y, BINGKAI, 0.25); A.garis(x[3], y, x[3], y + h, BINGKAI, 0.25)
    A.t(l, (x[1] + x[3]) / 2, y + 4, { size: 7.5, bold: true, align: 'center' }); A.t('Rp', x[3] + 3, y + 4, { size: 8, bold: true }); A.t(angka(v), KA - 3, y + 4, { size: 8, bold: true, align: 'right' })
    y += h
  }
  if (inv.diskon) baris('DISKON', inv.diskon)
  baris('TOTAL BILL', inv.total)
  A.garis(KI, y, KA, y, BINGKAI, 0.25)
  const tRek = d.rek.length ? 6 + d.rek.length * 5 : 0
  const sesudah = 9 + 2 + tRek + (d.hormat ? 22 : 0)
  const ruang = bawah - y - sesudah
  const u = ukur(A, d.note.length, ruang)
  if (d.note.length) {
    riwayat(A, d.note, KI, LB, y - u.baris * 0.2, ruang, (b, i, x0, y1, h, w) => {
      const p = v => x0 + w * v / 174
      A.tm(`DP Tgl ${b.tanggal}${b.bank ? ' (' + b.bank + ')' : ''}`, x0 + 2, y1, u.kolom > 1 ? w - 28 : p(138) - x0 - 4, { size: h * 0.8, bold: true })
      if (u.kolom > 1) A.t('Rp ' + angka(b.nominal), x0 + w - 3, y1, { size: h * 0.85, bold: true, align: 'right' })
      else { A.t('Rp', p(142.5) + 3, y1, { size: h * 0.85, bold: true }); A.t(angka(b.nominal), x0 + w - 3, y1, { size: h * 0.85, bold: true, align: 'right' }) }
    })
  }
  const ya = d.note.length ? y + u.h : y + 6
  if (u.kolom === 1) A.garis(x[3], y, x[3], ya, BINGKAI, 0.25)
  y = ya
  A.kotak(KI, y, LB, 9, { isi: ABU3 }); A.garis(KI, y, KA, y, BINGKAI, 0.25); A.garis(x[3], y, x[3], y + 9, BINGKAI, 0.25)
  A.t('TAGIHAN', x[3] - 4, y + 4, { size: 6.5, bold: true, align: 'right' }); A.t('Rp', x[3] + 3, y + 4, { size: 8, bold: true }); A.t(angka(d.sisa), KA - 3, y + 7.8, { size: 8, bold: true, align: 'right' })
  y += 9
  A.kotak(KI, yT, LB, y - yT, { garis: BINGKAI, tebal: 0.25 }); A.garis(KI, yT + 6.5, KA, yT + 6.5, BINGKAI, 0.25)
  y += 1
  if (d.rek.length) {
    putus(doc, A, KI, y, X(56) - KI, tRek)
    A.t('OUR BANK :', KI + 1.5, y + 4.5, { size: 7, bold: true })
    d.rek.forEach((r, i) => A.tm(r, KI + 1.5, y + 9.5 + i * 5, X(56) - KI - 3, { size: 7, bold: true }))
  }
  if (d.hormat) {
    // FINANCE DEPT di sebelah kanan bawah kotak bank, nama di bawahnya.
    const xf = d.rek.length ? X(56) : KI, yf = d.rek.length ? y + tRek - 5 : y + 1
    const jab = (d.jabatan || 'FINANCE DEPT').toUpperCase()
    putus(doc, A, xf, yf, Math.max(26, A.lebar(jab, 6.5) + 2), 5)
    A.t(jab, xf + 1, yf + 3.7, { size: 6.5 })
    A.tm(d.hormat.toUpperCase(), xf + 1, yf + 20, 70, { size: 7, bold: true })
  }
}

// 20. Judul tebal di tengah, baris sel putus-putus (Invoice No., Tagihan Kepada, Invoice Date), sel ringkasan
// (Total Tagihan, Pembayaran Diterima, Nama Paket), tabel bergaris biru (harga paket/pax, jumlah pax), riwayat dalam
// tabel biru yang sama gayanya, Diserahkan Oleh, nama dalam kurung tebal.
function c20(doc, inv, isian, y, bawah, ctx) {
  const A = alat(doc, ctx, 'helvetica'), d = data(inv, isian), { KI, KA, LB } = A, X = skala(A)
  const BIRU = hex('4472C4'), MUDA = hex('E9EFF7')
  A.t(d.judul, W / 2, y + 4, { size: 11, bold: true, align: 'center' })
  // Sel putus-putus: [isi, lebar (dari 174), tebal].
  const sel = (isi, yy) => {
    let xx = KI
    isi.forEach(([s, w, tebal]) => { const lw = w * LB / 174; putus(doc, A, xx, yy, lw, 6.5); A.tm(s, xx + 1, yy + 4.5, lw - 2, { size: 7, bold: tebal }); xx += lw })
  }
  sel([['Invoice No.', 17], [inv.nomor, 26], ['Tagihan Kepada', 24, true], [d.kepada, 63, true], ['Invoice Date', 20], [inv.tanggal, 24]], y + 10)
  y += 26
  sel([['Total Tagihan', 24, true], [idr(inv.total), 34, true], ['Pembayaran Diterima', 30], [idr(d.bayar), 30], ['Sisa Tagihan', 22, true], [idr(d.sisa), 34, true]], y)
  sel([['Nama Paket', 24], [d.uraian[0] || '-', 94], ...(inv.diskon ? [['Diskon', 22], ['(' + idr(inv.diskon) + ')', 34]] : [])], y + 6.5)
  y += 22
  // Tabel paket bergaris biru.
  const x = [KI, X(46), X(101), X(132), KA]
  A.kotak(KI, y, LB, 5.5, { isi: MUDA })
  ;['Paket', 'Harga Paket/Pax', 'Jumlah Pax', 'Jumlah'].forEach((s, i) => A.t(s, x[i] + 2, y + 4, { size: 7 }))
  const ur = uraianSel(A, d, x[1] - KI - 4, 7, 6)
  const hR = Math.max(5.5, ur.length * 4 + 2)
  ur.forEach((u, i) => A.t(u, KI + 2, y + 9.5 + i * 4, { size: 7 }))
  A.t(idr(inv.harga), x[1] + 2, y + 9.5, { size: 7 }); A.t(inv.pax + ' Pax', x[2] + 2, y + 9.5, { size: 7 }); A.tm(idr(inv.subtotal), x[3] + 2, y + 9.5, KA - x[3] - 3, { size: 7 })
  A.kotak(KI, y, LB, 5.5 + hR, { garis: BIRU, tebal: 0.3 }); A.garis(KI, y + 5.5, KA, y + 5.5, BIRU, 0.3)
  for (let i = 1; i < 4; i++) A.garis(x[i], y, x[i], y + 5.5 + hR, BIRU, 0.3)
  y += 5.5 + hR + 10
  const sesudah = 6 + (d.rek.length ? 8 + d.rek.length * 4.6 : 0) + (d.hormat ? 28 : 0)
  if (d.note.length) {
    const k = [KI, X(46), X(101), KA]
    A.kotak(KI, y, LB, 5.5, { isi: MUDA })
    ;['Tanggal Bayar', 'Metode', 'Jumlah Pembayaran'].forEach((s, i) => A.t(s, k[i] + 2, y + 4, { size: 7 }))
    const ruang = bawah - y - 5.5 - sesudah
    const u = ukur(A, d.note.length, ruang)
    riwayat(A, d.note, KI, LB, y + 5.5 - u.baris * 0.2, ruang, (b, i, x0, y1, h, w) => {
      const p = v => x0 + w * v / 174
      A.tm(b.tanggal, x0 + 2, y1, p(28) - x0 - 3, { size: h * 0.85 }); A.tm(b.bank || 'Transfer', p(46) + 2, y1, p(55) - p(0) - 4, { size: h * 0.85 }); A.tm(idr(b.nominal), p(101) + 2, y1, p(73) - p(0) - 3, { size: h * 0.85 })
    })
    const ya = y + 5.5 + u.h
    A.kotak(KI, y, LB, ya - y, { garis: BIRU, tebal: 0.3 }); A.garis(KI, y + 5.5, KA, y + 5.5, BIRU, 0.3)
    if (u.kolom === 1) [1, 2].forEach(i => A.garis(k[i], y, k[i], ya, BIRU, 0.3))
    y = ya
  }
  y += 6
  if (d.rek.length) y = rekeningDi(A, d, KI, y + 4, { judul: 'Rekening:', size: 7.5 }) + 4
  if (d.hormat) {
    A.t('Diserahkan Oleh', W / 2, y + 4, { size: 8.5, align: 'center' })
    A.tm('(' + d.hormat.toUpperCase() + ')', KI - 2, y + 24, LB, { size: 8.5, bold: true })
  }
}

// 21. Judul kecil hijau zaitun, nomor dan nama menjorok, tabel tanpa garis tegak di antara dua garis (DESCRIPTION, QTY,
// PRICE, AMOUNT), uraian lanjutan miring di bawahnya, ringkasan kanan Subtotal / Total / pembayaran miring / Amount
// Due dengan garis tipis, Mohon transfer ke.
function c21(doc, inv, isian, y, bawah, ctx) {
  const A = alat(doc, ctx, 'helvetica'), d = data(inv, isian), { KI, KA } = A, X = skala(A)
  const ZAITUN = hex('8FA36B'), TIPIS = hex('D9D9D9')
  A.t(d.judul, X(20), y + 3, { size: 8.5, bold: true, color: ZAITUN })
  A.t(inv.nomor, X(40), y + 19, { size: 9 }); A.tm(d.kepada, X(40), y + 25, KA - X(40), { size: 9 })
  y += 33
  const xA = X(166)
  A.garis(KI, y, xA, y, TINTA, 0.3)
  A.t('DESCRIPTION', KI + 3, y + 5.5, { size: 7, bold: true }); A.t('QTY', X(97), y + 5.5, { size: 7, bold: true, align: 'center' })
  A.t('PRICE', X(125), y + 5.5, { size: 7, bold: true, align: 'right' }); A.t('AMOUNT', xA - 1, y + 5.5, { size: 7, bold: true, align: 'right' })
  const semua = d.uraian.flatMap(u => A.pecah(u, X(80) - KI, 7.5))
  const atas = semua.slice(0, 2), lanjut = [...semua.slice(2, 14), ...paketBaris(A, d, X(80) - KI, 8)]
  atas.forEach((u, i) => A.t(u, KI + 3, y + 15.5 + i * 4.4, { size: 7.5 }))
  A.t(String(inv.pax), X(97), y + 15.5, { size: 7.5, align: 'center' }); A.t('Rp' + angka(inv.harga), X(125), y + 15.5, { size: 7.5, align: 'right' }); A.t('Rp' + angka(inv.subtotal), xA - 1, y + 15.5, { size: 7.5, align: 'right' })
  y += 15.5 + Math.max(1, atas.length) * 4.4 + 2
  A.garis(KI, y, xA, y, TINTA, 0.3)
  if (lanjut.length) {
    lanjut.forEach((u, i) => A.t(u, KI + 3, y + 4.5 + i * 4.4, { size: 8, italic: true }))
    y += 4.5 + lanjut.length * 4.4 + 1
    A.garis(KI, y, xA, y, TINTA, 0.3)
  }
  y += 2
  // Ringkasan kanan dengan garis di bawah tiap baris.
  const xs = X(122)
  const baris = (l, v, garis) => {
    A.t(l, xs + 2, y + 5, { size: 7.5 }); A.t(v, KA, y + 5, { size: 7.5, align: 'right' })
    if (garis) A.garis(xs, y + 7, KA, y + 7, garis, garis === TINTA ? 0.3 : 0.2)
    y += 8
  }
  baris('Subtotal', 'Rp' + angka(inv.subtotal), TINTA)
  if (inv.diskon) baris('Discount', '(Rp' + angka(inv.diskon) + ')', TIPIS)
  baris('Total', 'Rp' + angka(inv.total), TIPIS)
  const sesudah = 9 + Math.max(d.rek.length ? 6 + d.rek.length * 4.6 : 0, d.hormat ? 30 : 0)
  const ruang = bawah - y - sesudah, xr = ukur(A, d.note.length, ruang).kolom > 1 ? X(66) : xs + 2
  y = riwayat(A, d.note, xr, KA - xr, y, ruang, (b, i, x0, y1, h, w) => {
    A.tm(`Pay on ${b.tanggal}${b.bank ? ' ' + b.bank : ''}`, x0, y1, w * 0.52, { size: h * 0.85, italic: true }); A.tm('Rp' + angka(b.nominal), x0 + w, y1, w * 0.46, { size: h * 0.85, align: 'right' })
  })
  baris('Amount Due', d.sisa ? 'Rp' + angka(d.sisa) : 'Rp-')
  y += 1
  if (d.rek.length) {
    A.t('Mohon transfer ke :', X(25), y, { size: 8.5 })
    d.rek.forEach((r, i) => A.tm(r, X(25), y + 5 + i * 4.6, xs - X(25) - 4, { size: 8 }))
  }
  hormatDi(A, d, KA, y + 6, 'right', { size: 8.5 })
}

// 22. Judul abu tebal, DATE dan INVOICE berlabel biru tua, BILL TO, tabel berkepala hijau tua dengan baris rincian lanjutan
// berlatar abu dibagi dua kolom miring serif, Bank Account di kiri, ringkasan kanan (SUBTOTAL, DISCOUNT, SUBTOTAL LESS
// DISCOUNT, PAYMENT kuning, Balance Due miring), NOTE berisi PAYMENT n.
function c22(doc, inv, isian, y, bawah, ctx) {
  const S = alat(doc, ctx, 'helvetica'), A = alat(doc, ctx, 'times'), d = data(inv, isian), { KI, KA, LB } = A, X = skala(A)
  const TEAL = hex('17494D'), NAVY = hex('1F3864'), ABUJ = hex('7F7F7F'), MUDA = hex('F2F2F2'), KUNING = hex('FFFF00'), BINGKAI = hex('A6A6A6')
  S.t(d.judul, KI, y + 3, { size: 9, bold: true, color: ABUJ })
  S.t('DATE', KI + 11, y + 12, { size: 7, bold: true, color: NAVY }); S.t(inv.tanggal, KI + 11, y + 17.5, { size: 7 })
  S.t(d.judul, KI + 7, y + 23, { size: 7, bold: true, color: NAVY }); S.t(inv.nomor, KI + 10, y + 28.5, { size: 7 })
  S.t('BILL TO', KI + 3, y + 39, { size: 7, bold: true, color: NAVY }); S.tm(d.kepada, KI + 3, y + 45, LB * 0.6, { size: 7 })
  y += 51
  const x = [KI, X(89), X(113.5), X(143.5), X(152), KA]
  A.kotak(KI, y, LB, 6.5, { isi: TEAL })
  ;[['DESCRIPTION', 0], ['QTY', 1], ['UNIT PRICE', 2], ['TOTAL', 4]].forEach(([s, i]) => S.t(s, (x[i] + x[i + 1]) / 2, y + 4.6, { size: 6, bold: true, color: PUTIH, align: 'center' }))
  const yT = y
  y += 6.5
  A.tm(d.uraian[0] || '', KI + 2, y + 5.5, x[1] - KI - 4, { size: 7.5, bold: true })
  A.t(String(inv.pax), (x[1] + x[2]) / 2, y + 5.5, { size: 7.5, align: 'center' })
  A.t('Rp', x[2] + 2, y + 5.5, { size: 7.5 }); A.t(angka(inv.harga), x[3] - 2, y + 5.5, { size: 7.5, align: 'right' })
  A.t('Rp', (x[3] + x[4]) / 2, y + 5.5, { size: 7.5, align: 'center' }); A.t(angka(inv.subtotal), KA - 2, y + 5.5, { size: 7.5, align: 'right' })
  y += 10
  // Uraian lanjutan berlatar abu, dibagi dua kolom di dalam kolom DESCRIPTION.
  const lanjut = [...d.uraian.slice(1).flatMap(u => A.pecah(u, X(42), 6.5)).slice(0, 16), ...paketBaris(A, d, X(42), 6.5)]
  if (lanjut.length) {
    const per = Math.ceil(lanjut.length / 2), h = Math.max(10, per * 4.2 + 4)
    A.kotak(KI, y, LB, h, { isi: MUDA })
    lanjut.forEach((u, i) => A.t(u, (i < per ? KI : X(44)) + 2, y + 5 + (i % per) * 4.2, { size: 6.5, italic: true }))
    A.garis(KI, y, KA, y, BINGKAI, 0.2)
    if (lanjut.length > 1) A.garis(X(44), y, X(44), y + h, BINGKAI, 0.2)
    y += h
  }
  A.kotak(KI, yT + 6.5, LB, y - yT - 6.5, { garis: BINGKAI, tebal: 0.2 })
  for (let i = 1; i < 5; i++) A.garis(x[i], yT, x[i], y, BINGKAI, 0.2)
  y += 6
  // Kiri: Bank Account; kanan: ringkasan.
  const yR = y
  if (d.rek.length) {
    A.t('Bank Account', KI + 1, y, { size: 7 })
    d.rek.forEach((r, i) => i === 0 ? S.tm(r, KI, y + 6, X(80) - KI, { size: 7, bold: true }) : A.tm(r, KI + 1, y + 6 + i * 6, X(80) - KI, { size: 8 }))
  }
  const ring = [['SUBTOTAL', angka(inv.subtotal)], ['DISCOUNT', inv.diskon ? angka(inv.diskon) : '-'], ['SUBTOTAL LESS DISCOUNT', angka(inv.total)], ['PAYMENT', angka(d.bayar), KUNING]]
  ring.forEach(([l, v, isi], i) => {
    const yy = yR + i * 6.3
    if (isi) S.kotak(x[2], yy - 4, KA - x[2], 6, { isi })
    S.t(l, x[3] - 1, yy, { size: 5, bold: true, color: NAVY, align: 'right' }); A.t('Rp', x[3] + 2, yy, { size: 7.5, bold: !!isi }); A.t(v, KA - 1, yy, { size: 7.5, bold: !!isi, align: 'right' })
    if (!isi) S.garis(x[3] + 1, yy + 1, KA, yy + 1, BINGKAI, 0.15)
  })
  const yD = yR + ring.length * 6.3 + 1.5
  S.t('Balance Due', x[3] - 1, yD, { size: 8.5, italic: true, bold: true, color: hex('404040'), align: 'right' })
  S.t('Rp', x[3] + 2, yD, { size: 8.5, italic: true, bold: true }); S.t(angka(d.sisa), KA - 1, yD, { size: 8.5, italic: true, bold: true, align: 'right' })
  y = Math.max(yD + 6, yR + (d.rek.length ? 6 + d.rek.length * 6 : 0)) + 4
  // NOTE di kiri berisi daftar pembayaran; Hormat kami di kanan sejajar.
  if (d.hormat) hormatDi(A, d, KA, y + 4, 'right', { size: 9 })
  if (d.note.length) {
    A.t('NOTE:', KI, y, { size: 7 })
    riwayat(A, d.note, KI, LB * 0.5, y + 2, bawah - y - 2, (b, i, x0, y1, h, w) => {
      A.tm(`PAYMENT ${i + 1} ${b.tanggal}${b.bank ? ' ' + b.bank : ''}- ${angka(b.nominal)}`, x0, y1, w, { size: h * 0.85 })
    })
  }
}

export const GAMBAR = { 11: c11, 12: c12, 13: c13, 14: c14, 15: c15, 16: c16, 17: c17, 18: c18, 19: c19, 20: c20, 21: c21, 22: c22 }
