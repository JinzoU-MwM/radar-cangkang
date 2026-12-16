// Template 47–58: meniru susunan contoh invoice tim nomor 47–58 (lihat invoiceContoh.js untuk aturan umum).
// Hanya susunannya yang ditiru (posisi judul, kotak, tabel, warna kepala tabel, gaya ringkasan, huruf); isinya selalu
// dari isian invoice. Kolom contoh yang tidak punya isian (Due date, Tax, Include/Exclude, Type) dilewati atau diganti
// riwayat pembayaran.
import { alat, data, uraianSel, paketBaris, riwayat, rekeningDi, hormatDi, jabatanDi, hex, angka, rp, TINTA, PUTIH } from './invoiceContoh.js'

const tunai = b => /cash|tunai/i.test(b.bank || '')
// Garis putus-putus (bingkai kotak teks di contoh); dipulihkan ke garis penuh sesudahnya.
function putus(doc, A, x, y, w, h, warna = [170, 170, 170]) {
  doc.setLineDashPattern([0.8, 0.8], 0); A.kotak(x, y, w, h, { garis: warna, tebal: 0.2 }); doc.setLineDashPattern([], 0)
}
// Satu baris tabel selebar w dengan garis tegak di pecahan batas (0..1 dari lebar).
function barisTabel(A, x, y, w, h, batas = [], { isi = null, warna = TINTA, tebal = 0.25 } = {}) {
  if (isi) A.kotak(x, y, w, h, { isi })
  A.kotak(x, y, w, h, { garis: warna, tebal })
  batas.forEach(f => A.garis(x + w * f, y, x + w * f, y + h, warna, tebal))
}
// Riwayat pembayaran sebagai baris tabel bergaris: tiap baris digambar sebagai sel (garis per kolom riwayat), teks
// ditulis lewat isi(b, i, x, yy, huruf, w). Mengembalikan y bawah baris terakhir dan kolom yang terpakai (untuk kepala).
function riwayatTabel(A, note, x0, w, y0, ruang, batas, isi, opsi = {}) {
  let akhir = y0
  const kolom = new Map()
  riwayat(A, note, x0, w, y0, ruang, (b, i, x, yy, h, wk, bs) => {
    // Baris pertama tepat di y0 (riwayat menaruh garis dasar baris i di y0 + (i + 1) * bs).
    const atas = yy - bs
    barisTabel(A, x, atas, wk, bs, batas, opsi)
    isi(b, i, x, yy - bs * 0.3, h, wk)
    akhir = Math.max(akhir, atas + bs); kolom.set(x, wk)
  })
  return { y: akhir, kolom: [...kolom] }
}

// 47. INVOICE kecil di tengah, Kepada/Perihal/Date/Invoice No tebal, DETAIL TRANSAKSI berkepala biru muda bergaris tebal,
// ringkasan kecil di kiri (TOTAL PEMBAYARAN/TAGIHAN merah miring serif berlatar toska muda), NOTICE, kotak rekening
// putus-putus biru miring, lalu Hormat Kami.
function c47(doc, inv, isian, y, bawah, ctx) {
  const A = alat(doc, ctx, 'helvetica'), S = alat(doc, ctx, 'times'), d = data(inv, isian), { KI, KA, LB } = A
  const BIRU = hex('8DB4E2'), TOSKA = hex('B7DEE8'), MERAH = hex('FF0000'), BIRU_TUA = hex('0070C0')
  A.t(d.judul, KI + LB / 2, y + 4, { size: 10, align: 'center' })
  const info = [['Kepada', d.kepada], ['Perihal', (d.uraian[0] || '-').toUpperCase()], ['Date', inv.tanggal], ['Invoice No', inv.nomor]]
  info.forEach(([l, v], i) => { A.t(l, KI + 2, y + 13 + i * 5.2, { size: 9, bold: true }); A.tm(': ' + v, KI + 24, y + 13 + i * 5.2, LB - 26, { size: 9, bold: true }) })
  y += 40
  A.t('DETAIL TRANSAKSI:', KI + 2, y, { size: 9, bold: true })
  y += 5
  const x = [KI, KI + 9, KI + 88, KI + 103, KI + 136, KA]
  A.kotak(KI, y, LB, 9, { isi: BIRU })
  ;['NO', 'DESKRIPSI', 'PAX', 'HARGA /PAX', 'TOTAL'].forEach((s, i) => A.t(s, (x[i] + x[i + 1]) / 2, y + 3.6, { size: 7.5, bold: true, align: 'center' }))
  const ur = uraianSel(A, d, x[2] - x[1] - 6, 8.5, 4)
  const h = Math.max(14, ur.length * 6 + 4)
  ur.forEach((u, i) => A.t(u, x[1] + 3.5, y + 15 + i * 6, { size: 8.5 }))
  A.t('1', (x[0] + x[1]) / 2, y + 15, { size: 8.5, align: 'center' }); A.t(String(inv.pax), (x[2] + x[3]) / 2, y + 15, { size: 8.5, align: 'center' })
  A.tm(rp(inv.harga), x[3] + 3, y + 15, x[4] - x[3] - 5, { size: 8.5 })
  A.t('Rp', x[4] + 3, y + 15, { size: 8.5 }); A.t(angka(inv.subtotal), KA - 3, y + 15, { size: 8.5, align: 'right' })
  A.kotak(KI, y, LB, 9 + h, { garis: TINTA, tebal: 0.5 }); A.garis(KI, y + 9, KA, y + 9, TINTA, 0.5)
  for (let i = 1; i < 5; i++) A.garis(x[i], y, x[i], y + 9 + h, TINTA, 0.5)
  y += 9 + h + 2
  // Ringkasan kecil di kiri dalam bingkai putus-putus.
  const xs = [KI, KI + 52, KI + 61, KI + 87]
  const ring = [['', inv.subtotal, null], ...(inv.diskon ? [['DISKON', inv.diskon, null]] : []), ['TOTAL PEMBAYARAN', d.bayar, TOSKA], ['TOTAL TAGIHAN', d.sisa, TOSKA]]
  ring.forEach(([l, v, isi], i) => {
    const y1 = y + 1 + i * 5.3
    if (isi) { A.kotak(KI, y1, xs[3] - KI, 5.3, { isi }); A.kotak(KI, y1, xs[3] - KI, 5.3, { garis: TINTA, tebal: 0.2 }) }
    A.kotak(xs[1], y1, xs[3] - xs[1], 5.3, { garis: TINTA, tebal: 0.2 }); A.garis(xs[2], y1, xs[2], y1 + 5.3, TINTA, 0.2)
    const o = isi ? { size: 9, bold: true, italic: true, color: MERAH } : { size: 7.5, bold: true }
    S.t(l, xs[1] - 2, y1 + 3.9, { ...o, align: 'right' })
    S.t('Rp', (xs[1] + xs[2]) / 2, y1 + 3.9, { ...o, align: 'center' }); S.t((l === 'DISKON' ? '(' : '') + angka(v) + (l === 'DISKON' ? ')' : ''), xs[3] - 1, y1 + 3.9, { ...o, align: 'right' })
  })
  putus(doc, A, KI, y, xs[3] - KI, ring.length * 5.3 + 6)
  y += ring.length * 5.3 + 13
  const hRek = d.rek.length ? 4 + d.rek.length * 5 : 0
  const sesudah = (hRek ? hRek + 8 : 0) + (d.hormat ? 12 : 0) + 4
  if (d.note.length) {
    A.t('NOTICE:', KI + 2, y, { size: 9, bold: true })
    y = riwayat(A, d.note, KI + 18, LB - 20, y - 4, bawah - y - sesudah + 4, (b, i, x0, y1, hh, w) => {
      A.tm(`${i ? 'Pembayaran ' + (i + 1) : 'DP'} Dibayarkan Secara ${tunai(b) ? 'Cash' : 'Transfer' + (b.bank ? ' ' + b.bank : '')} - ${b.tanggal} Rp. ${angka(b.nominal)}`, x0, y1, w, { size: hh, bold: true })
    }) + 4
  }
  if (hRek) {
    putus(doc, A, KI, y, 88, hRek)
    d.rek.forEach((r, i) => A.tm(r, KI + 10, y + 4.5 + i * 5, 76, { size: 10, bold: true, italic: true, color: BIRU_TUA }))
    A.t('Pembayaran dapat ditransfer:', KI + 89, y + hRek - 1, { size: 8.5, bold: true })
    y += hRek + 8
  }
  if (d.hormat) { A.t('Hormat Kami,', KI + 2, y, { size: 8.5, bold: true }); A.tm(d.hormat, KI + 2, y + 5.5, LB - 4, { size: 10.5, bold: true, italic: true }) }
}

// 48. INVOICE tipis di kiri, BILL TO kecil, nomor dan tanggal terbit, tabel bergaris berkepala abu sangat muda (baris
// kedua berisi keterangan hotel), Noted, TOTAL (IDR), daftar Deposit, lalu TOTAL DUE (IDR) besar dan Finance di kanan bawah.
function c48(doc, inv, isian, y, bawah, ctx) {
  const A = alat(doc, ctx, 'helvetica'), d = data(inv, isian), { KI, KA, LB } = A
  A.t(d.judul, KI + 1, y + 5, { size: 13 })
  A.t('BILL TO', KI + 3.5, y + 15, { size: 7, bold: true }); A.tm(d.kepada, KI + 3.5, y + 20, 110, { size: 7 })
  y += 32
  const lb = (l, v, yy) => { A.t(l, KI + 3.5, yy, { size: 7, bold: true }); A.tm(v, KI + 4.5 + A.lebar(l, 7, true), yy, 100, { size: 7 }) }
  lb('Invoice No :', inv.nomor, y); lb('Issue date :', inv.tanggal, y + 5)
  if (d.tempo) { lb('Due date :', d.tempo, y + 10); y += 3 }
  y += 14
  const x = [KI, KI + 76, KI + 112, KI + 148, KA]
  A.kotak(KI, y, LB, 7, { isi: hex('F2F2F2') })
  A.t('DESCRIPTION', KI + 5, y + 4.8, { size: 7, bold: true }); A.t('QTY.', (x[1] + x[2]) / 2, y + 4.8, { size: 7, bold: true, align: 'center' })
  A.t('UNIT PRICE (IDR)', (x[2] + x[3]) / 2, y + 4.8, { size: 7, bold: true, align: 'center' }); A.t('AMOUNT (IDR)', KA - 2, y + 4.8, { size: 7, bold: true, align: 'right' })
  const utama = A.pecah(d.uraian[0] || '', x[1] - KI - 7, 8.5).slice(0, 2)
  const lain = d.uraian.slice(1).flatMap(u => A.pecah(u, x[1] - KI - 3, 8)).slice(0, 4)
  const h1 = Math.max(1, utama.length) * 5 + 3, h2 = lain.length ? lain.length * 4.4 + 2 : 0
  utama.forEach((u, i) => A.t(u, KI + 4, y + 12 + i * 5, { size: 8.5 }))
  A.t(inv.pax + ' Pax', (x[1] + x[2]) / 2, y + 12, { size: 8.5, align: 'center' }); A.t(angka(inv.harga) + '.00', (x[2] + x[3]) / 2, y + 12, { size: 8.5, align: 'center' })
  A.tm(angka(inv.subtotal) + '.00', KA - 1, y + 12, KA - x[3] - 2, { size: 8.5, align: 'right' })
  lain.forEach((u, i) => A.t(u, KI + 1, y + 7 + h1 + 3.6 + i * 4.4, { size: 8 }))
  const hT = 7 + h1 + h2
  A.kotak(KI, y, LB, hT, { garis: TINTA, tebal: 0.25 }); A.garis(KI, y + 7, KA, y + 7, TINTA, 0.25)
  if (h2) A.garis(KI, y + 7 + h1, KA, y + 7 + h1, TINTA, 0.25)
  for (let i = 1; i < 4; i++) A.garis(x[i], y, x[i], y + hT, TINTA, 0.25)
  y += hT + 18
  A.t('Noted :', KI + 0.5, y, { size: 11 })
  y += 11
  const baris = [...(inv.diskon ? [['SUBTOTAL', inv.subtotal], ['DISKON', -inv.diskon]] : []), ['TOTAL', inv.total]]
  baris.forEach(([l, v], i) => { A.t(l, KI + 0.5, y + i * 4.5, { size: 7, bold: true }); A.t('(IDR)', KI + 16, y + i * 4.5, { size: 7, bold: true }); A.t('IDR ' + (v < 0 ? '(' + angka(-v) + '.00)' : angka(v) + '.00'), KI + 30, y + i * 4.5, { size: 7, bold: true }) })
  y += (baris.length - 1) * 4.5 + 1
  const hRek = d.rek.length ? 5 + d.rek.length * 4.6 : 0
  const sesudah = 14 + (hRek ? hRek + 4 : 0) + (d.hormat ? 8 + (d.jabatan ? 4.5 : 0) : 0)
  y = riwayat(A, d.note, KI + 0.5, 82, y, bawah - y - sesudah, (b, i, x0, y1, hh, w) => {
    const xv = x0 + Math.min(39, w * 0.55)
    A.tm(`Deposit ${b.bank || 'Transfer'} ${b.tanggal}`, x0, y1, xv - x0 - 1.5, { size: hh })
    A.tm('IDR ' + angka(b.nominal) + '.00', xv, y1, x0 + w - xv, { size: hh, bold: true })
  })
  y += 8
  A.t('TOTAL DUE (IDR)', KI + 0.5, y, { size: 12, bold: true }); A.t('IDR ' + angka(d.sisa) + '.00', KI + 45, y, { size: 11, bold: true })
  y += 10
  const yRek = rekeningDi(A, d, KI + 0.5, y, { judul: 'Payment to:', size: 8 })
  if (d.hormat) {
    const yH = Math.min(bawah - (d.jabatan ? 4.5 : 0), Math.max(yRek + 4, y + 30))
    A.tm(d.hormat, KA - 1, yH, 80, { size: 7.5, bold: true, align: 'right' })
    jabatanDi(A, d, KA - 1, yH + 4.5, 'right', 7.5)
  }
}

// 49. Serif kecil abu kebiruan: To, nama tebal, INVOICE, Invoice Amount bersorot abu, nomor dan tanggal; tabel tinggi
// berkepala abu (Description, Quantity, Unit Price, Discount, Amount), ringkasan bergaris di kanan bawah tabel dengan
// Total Amount berlatar abu, lalu Payment To tebal.
function c49(doc, inv, isian, y, bawah, ctx) {
  const A = alat(doc, ctx, 'times'), d = data(inv, isian), { KI, KA, LB } = A
  const G = hex('44546A'), ABU5 = hex('BFBFBF')
  A.t('To :', KI, y + 2, { size: 7.5, color: G })
  A.tm(d.kepada, KI, y + 11, 120, { size: 7.5, bold: true })
  if (d.alamat) A.tm('Address : ' + d.alamat, KI, y + 15.5, 120, { size: 7.5, color: G })
  A.t(d.judul, KI, y + 21, { size: 7.5, bold: true, color: G })
  A.t('Invoice Amount', KI, y + 27, { size: 7.5, bold: true, color: G })
  const jml = 'Rp' + angka(d.sisa) + '.00'
  A.kotak(KI + 38, y + 29.2, A.lebar(jml, 7.5) + 1, 3.8, { isi: ABU5 }); A.t(jml, KI + 38.5, y + 32, { size: 7.5 })
  A.t('Invoice Number', KI, y + 43, { size: 7, color: G }); A.t('Invoice Date', KI + 40, y + 43, { size: 7, color: G })
  A.tm(inv.nomor, KI + 4, y + 49, 34, { size: 7, bold: true }); A.t(inv.tanggal, KI + 44, y + 49, { size: 7, bold: true })
  if (d.tempo) { A.t('Due Date', KI + 80, y + 43, { size: 7, color: G }); A.t(d.tempo, KI + 84, y + 49, { size: 7, bold: true }) }
  y += 57
  const x = [KI, KI + 64, KI + 82, KI + 109, KI + 132, KA]
  A.kotak(KI, y, LB, 10, { isi: ABU5 })
  ;['Description', 'Quantity', 'Unit Price', 'Discount', 'Amount'].forEach((s, i) => A.t(s, i ? (x[i] + x[i + 1]) / 2 : KI + 3, y + 8, { size: 7, bold: true, align: i ? 'center' : 'left' }))
  const ur = uraianSel(A, d, x[1] - KI - 6, 7.5, 12)
  const h = Math.max(30, ur.length * 6 + 10)
  ur.forEach((u, i) => A.t(u, KI + 3, y + 16 + i * 6, { size: 7.5 }))
  const yb = y + 19
  A.t(inv.pax + ' Pax', x[2] - 1.5, yb, { size: 7.5, align: 'right' })
  A.tm('Rp' + angka(inv.harga) + '.00/Pax', (x[2] + x[3]) / 2, yb, x[3] - x[2] - 2, { size: 7.5, align: 'center' })
  A.tm(inv.diskon ? 'Rp' + angka(inv.diskon) + '.00' : 'Rp -', (x[3] + x[4]) / 2, yb, x[4] - x[3] - 2, { size: 7.5, align: 'center' })
  A.tm('Rp' + angka(inv.subtotal) + '.00', (x[4] + x[5]) / 2, yb, x[5] - x[4] - 2, { size: 7.5, align: 'center' })
  A.kotak(KI, y, LB, 10 + h, { garis: TINTA, tebal: 0.25 }); A.garis(KI, y + 10, KA, y + 10, TINTA, 0.25)
  for (let i = 1; i < 5; i++) A.garis(x[i], y, x[i], y + 10 + h, TINTA, 0.25)
  y += 10 + h
  // Ringkasan bergaris di kanan; ruang kosong di kiri dipakai untuk riwayat pembayaran.
  const xs = KI + 120, xv = KI + 146
  const ring = [['Subtotal', 'Rp' + angka(inv.subtotal) + '.00'], ['Discount', inv.diskon ? '- Rp' + angka(inv.diskon) + '.00' : 'Rp -'], ['Total Payment', '- Rp' + angka(d.bayar) + '.00'], ['Total Amount', 'Rp' + angka(d.sisa) + '.00']]
  ring.forEach(([l, v], i) => {
    const y1 = y + i * 6.5, akhir = i === ring.length - 1
    if (akhir) A.kotak(xs, y1, KA - xs, 6.5, { isi: ABU5 })
    A.kotak(xs, y1, KA - xs, 6.5, { garis: TINTA, tebal: 0.25 }); A.garis(xv, y1, xv, y1 + 6.5, TINTA, 0.25)
    A.t(l, xs + 2, y1 + 4.6, { size: 6.5, bold: true }); A.tm(v, xv + 1.5, y1 + 4.6, KA - xv - 2.5, { size: 6.5, bold: true })
  })
  const hRek = d.rek.length ? 5 + d.rek.length * 4.6 : 0
  const sesudah = 10 + Math.max(hRek, d.hormat || d.jabatan ? 26 + (d.jabatan ? 4.5 : 0) : 0) + 2
  let yL = y
  if (d.note.length) {
    A.t('Payment History', KI + 3, y + 5, { size: 7, bold: true, color: G })
    yL = riwayat(A, d.note, KI + 3, xs - KI - 8, y + 5.5, bawah - y - 5.5 - sesudah, (b, i, x0, y1, hh, w) => {
      A.tm(`${b.tanggal}${b.bank ? ' ' + b.bank : ''}`, x0, y1, w - A.lebar('Rp' + angka(b.nominal) + '.00', hh) - 2, { size: hh }); A.t('Rp' + angka(b.nominal) + '.00', x0 + w, y1, { size: hh, align: 'right' })
    })
  }
  const yBawah = Math.max(yL + 1, y + ring.length * 6.5)
  A.garis(KI, y, KI, yBawah, TINTA, 0.25)
  y = yBawah + 10
  rekeningDi(A, d, KI, y, { judul: 'Payment To:', size: 9, tebalIsi: true })
  hormatDi(A, d, KA, y, 'right', { size: 9 })
}

// 50. INVOICE hijau zaitun tebal dengan nomor di bawahnya, BILL TO dan FOR merah, tabel kisi DETAILS/PAX/PRICE/AMOUNT
// (PAX disatukan setinggi rincian, Rp di sel sendiri), kotak di bawahnya (di contoh Include/Exclude) berisi riwayat
// pembayaran, PEMBAYARAN dan SISA PEMBAYARAN bersel merah, lalu PAYMENT TRANSFER TO biru.
function c50(doc, inv, isian, y, bawah, ctx) {
  const A = alat(doc, ctx, 'helvetica'), d = data(inv, isian), { KI, KA, LB } = A
  const HIJAU = hex('4F6228'), MERAH = hex('FF0000'), BIRU = hex('0070C0')
  A.t(d.judul, KI + 8, y + 5, { size: 13, bold: true, color: HIJAU })
  A.t(inv.nomor, KI + 8, y + 11, { size: 9.5 })
  A.t('BILL TO', KI + 5, y + 25, { size: 8.5, color: MERAH }); A.tm(d.kepada, KI + 5, y + 30, 75, { size: 9.5 })
  A.t('FOR', KI + 85, y + 25, { size: 8.5, color: MERAH }); A.tm((d.uraian[0] || '-').toUpperCase(), KI + 85, y + 30, KA - KI - 86, { size: 9.5 })
  y += 35
  const f = [0, 0.46, 0.52, 0.6, 0.75, 0.835, 1], x = f.map(v => KI + LB * v)
  const rh = 5.2
  A.t('DETAILS', (x[0] + x[1]) / 2, y + 3.8, { size: 8.5, bold: true, align: 'center' }); A.t('PAX', (x[1] + x[2]) / 2, y + 3.8, { size: 8.5, bold: true, align: 'center' })
  A.t('PRICE (IDR)', (x[2] + x[4]) / 2, y + 3.8, { size: 8.5, bold: true, align: 'center' }); A.t('AMOUNT', (x[4] + x[6]) / 2, y + 3.8, { size: 8.5, bold: true, align: 'center' })
  const ur = uraianSel(A, d, x[1] - KI - 3, 8.5, 6)
  const n = Math.max(4, ur.length), y1 = y + rh
  ur.forEach((u, i) => A.t(u, KI + 1.5, y1 + i * rh + 3.8, { size: 8.5 }))
  const yh = y1 + rh + 3.8
  A.t(String(inv.pax), (x[1] + x[2]) / 2, y1 + n * rh / 2 + 1.3, { size: 9, align: 'center' })
  A.t('Rp', x[2] + 2, yh, { size: 8.5 }); A.tm(angka(inv.harga), x[4] - 1, yh, x[4] - x[3] - 2, { size: 8.5, align: 'right' })
  A.t('Rp', x[4] + 2, yh, { size: 8.5 }); A.tm(angka(inv.subtotal), KA - 1, yh, KA - x[5] - 2, { size: 8.5, align: 'right' })
  A.kotak(KI, y, LB, rh * (n + 1), { garis: TINTA, tebal: 0.25 })
  for (let i = 0; i < n; i++) { const g = y1 + i * rh; A.garis(KI, g, x[1], g, TINTA, 0.25); A.garis(x[2], g, KA, g, TINTA, 0.25) }
  A.garis(x[1], y1, x[2], y1, TINTA, 0.25)
  ;[1, 2, 4].forEach(i => A.garis(x[i], y, x[i], y1 + n * rh, TINTA, 0.25))
  ;[3, 5].forEach(i => A.garis(x[i], y1 + rh, x[i], y1 + 2 * rh, TINTA, 0.25))
  y = y1 + n * rh
  // Ringkasan di bawah kotak riwayat.
  const ring = [...(inv.diskon ? [['SUBTOTAL', inv.subtotal], ['DISKON', inv.diskon]] : []), ['TOTAL', inv.total], ['PEMBAYARAN', d.bayar], ['SISA PEMBAYARAN', d.sisa]]
  const hRek = d.rek.length ? 5 + d.rek.length * 4.6 : 0
  const sesudah = ring.length * rh + 3 + (d.terbilang ? 5 : 0) + 8 + Math.max(hRek, d.hormat ? 26 : 0) + 2
  if (d.note.length) {
    A.t('Pembayaran:', KI + 1.5, y + 4, { size: 7, bold: true })
    const yA = riwayat(A, d.note, KI + 1.5, LB * 0.6, y + 4.5, bawah - y - 4.5 - sesudah, (b, i, x0, yy, hh, w) => {
      A.tm(`${b.tanggal}${b.bank ? ' ' + b.bank : ''}`, x0, yy, w - A.lebar('Rp ' + angka(b.nominal), hh) - 2, { size: hh }); A.t('Rp ' + angka(b.nominal), x0 + w, yy, { size: hh, align: 'right' })
    })
    A.kotak(KI, y, LB, yA - y, { garis: TINTA, tebal: 0.25 })
    y = yA
  }
  ring.forEach(([l, v], i) => {
    const yy = y + i * rh, akhir = i === ring.length - 1, kosong = akhir && !v
    if (akhir) A.kotak(x[4], yy, KA - x[4], rh, { isi: MERAH })
    A.kotak(KI, yy, LB, rh, { garis: TINTA, tebal: 0.25 }); A.garis(x[4], yy, x[4], yy + rh, TINTA, 0.25); A.garis(x[5], yy, x[5], yy + rh, TINTA, 0.25)
    A.t(l, (x[0] + x[4]) / 2, yy + 3.8, { size: 8.5, bold: true, align: 'center' }); A.t('Rp', x[4] + 2, yy + 3.8, { size: 8.5, bold: true })
    A.tm(l === 'DISKON' ? '(' + angka(v) + ')' : kosong ? '-' : angka(v), kosong ? (x[5] + KA) / 2 : KA - 1, yy + 3.8, KA - x[5] - 2, { size: 8.5, bold: true, align: kosong ? 'center' : 'right' })
  })
  y += ring.length * rh + 3
  if (d.terbilang) { A.tm('Note : ' + d.terbilang, KI + 0.5, y + 1, LB - 1, { size: 7, bold: true }); y += 5 }
  y += 8
  if (d.rek.length) {
    A.t('PAYMENT TRANSFER TO', KI + 20, y, { size: 8.5 })
    d.rek.forEach((r, i) => A.tm(r, KI + 4, y + 5 + i * 4.6, 105, { size: 8.5, bold: true, color: BIRU }))
  }
  hormatDi(A, d, KA - 25, y, 'center', { size: 8.5, garisNama: true })
}

// 51. Satu bingkai tebal berisi semuanya: INVOICE besar di tengah, KODE INVOICE/INVOICE TO dan Tanggal, Detail Tagihan,
// tabel berkepala abu (KETERANGAN, BIAYA PER PAX, SUBTOTAL) dengan uang muka di dalam tabel, TOTAL berlatar abu,
// lalu Syarat dan ketentuan (rekening) dan tanda tangan.
function c51(doc, inv, isian, y, bawah, ctx) {
  const A = alat(doc, ctx, 'helvetica'), d = data(inv, isian), { KI, KA, LB } = A
  const ABU6 = hex('A6A6A6')
  const y0 = y
  A.t(d.judul, KI + LB / 2, y + 8.5, { size: 15, bold: true, align: 'center' })
  A.garis(KI, y + 11, KA, y + 11)
  A.t('KODE INVOICE', KI + 2, y + 16, { size: 8 }); A.t(':', KI + 30, y + 16, { size: 8 }); A.tm(inv.nomor, KI + 32, y + 16, 72, { size: 8, bold: true })
  A.t('Tanggal', KI + 108, y + 16, { size: 8 }); A.tm(': ' + inv.tanggal, KI + 126, y + 16, KA - KI - 127, { size: 8 })
  A.t('INVOICE TO', KI + 2, y + 21, { size: 8 }); A.tm(': ' + d.kepada, KI + 30, y + 21, LB - 32, { size: 8 })
  A.garis(KI, y + 23.5, KA, y + 23.5)
  A.t('Detail Tagihan', KI + 2, y + 28, { size: 8 })
  A.garis(KI, y + 30, KA, y + 30)
  y += 30
  const x = [KI, KI + LB * 0.42, KI + LB * 0.63, KA]
  A.kotak(KI, y, LB, 5.5, { isi: ABU6 }); A.kotak(KI, y, LB, 5.5, { garis: TINTA, tebal: 0.25 })
  ;['KETERANGAN', 'BIAYA PER PAX', 'SUBTOTAL'].forEach((s, i) => A.t(s, (x[i] + x[i + 1]) / 2, y + 3.9, { size: 7.5, bold: true, align: 'center' }))
  const yT = y
  const ur = uraianSel(A, d, x[1] - KI - 4, 8.5, 6)
  ur.forEach((u, i) => A.t(u, KI + 2, y + 10 + i * 4.8, { size: 8.5 }))
  A.tm(`${inv.pax} x Rp. ${angka(inv.harga)}`, x[2] - 2, y + 13, x[2] - x[1] - 3, { size: 8.5, align: 'right' }); A.tm('Rp. ' + angka(inv.subtotal), x[2] + 1.5, y + 12.5, KA - x[2] - 3, { size: 8.5 })
  y += 5.5 + Math.max(4, ur.length) * 4.8 + 8
  if (inv.diskon) { A.t('DISKON', x[1] - 2, y, { size: 8, align: 'right' }); A.t('(Rp. ' + angka(inv.diskon) + ')', x[2] + 1.5, y, { size: 8.5 }); y += 5.5 }
  const hRek = d.rek.length ? 6 + d.rek.length * 5 : 0
  const sesudah = 7 + 6 + 6 + hRek + 6 + (d.hormat ? 22 + (d.jabatan ? 4.5 : 0) : 8) + 2
  if (d.note.length) {
    A.t('TOTAL UANG MUKA/DP', x[1] - 2, y, { size: 8, align: 'right' }); A.t('Rp. ' + angka(d.bayar), x[2] + 1.5, y, { size: 8.5 })
    const lebarPenuh = x[1] - KI - 4
    y = riwayat(A, d.note, KI + 2, lebarPenuh, y, bawah - y - sesudah, (b, i, x0, yy, hh, w) => {
      const s = `${tunai(b) ? 'Cash' : 'Transfer'} ${b.tanggal}${b.bank && !tunai(b) ? ' ' + b.bank : ''}`
      if (w > lebarPenuh - 0.5) { A.tm(s, x0 + w, yy, w, { size: hh, align: 'right' }); A.t('Rp. ' + angka(b.nominal), x[2] + 1.5, yy, { size: hh }) }
      else { A.tm(s, x0, yy, w - A.lebar(angka(b.nominal), hh) - 2, { size: hh }); A.t(angka(b.nominal), x0 + w, yy, { size: hh, align: 'right' }) }
    })
  }
  // TOTAL (sisa tagihan) berlatar abu di dua kolom kanan.
  A.kotak(x[1], y, KA - x[1], 7, { isi: ABU6 }); A.kotak(x[1], y, KA - x[1], 7, { garis: TINTA, tebal: 0.25 })
  A.t('TOTAL', (x[1] + x[2]) / 2, y + 3.5, { size: 8, bold: true, align: 'center' }); A.t('Rp. ' + angka(d.sisa), KA - 1, y + 6, { size: 8.5, bold: true, align: 'right' })
  ;[1, 2].forEach(i => A.garis(x[i], yT, x[i], y + 7, TINTA, 0.25))
  y += 7 + 6
  A.garis(KI, y, KA, y)
  y += 6
  A.t('Syarat dan ketentuan perusahaan :', KI + 2, y, { size: 8, bold: true }); A.garis(KI + 2, y + 0.7, KI + 2 + A.lebar('Syarat dan ketentuan perusahaan :', 8, true), y + 0.7, TINTA, 0.2)
  y += 6
  if (d.rek.length) {
    A.t('1. Pembayaran dianggap sah, jika masuk ke rekening perusahaan atas nama :', KI + 2, y, { size: 8 })
    d.rek.forEach((r, i) => A.tm(r, KI + 3, y + 5 + i * 5, LB - 6, { size: 8 }))
    y += hRek
  }
  y += 6
  A.t(d.kotaTgl || inv.tanggal, KI + 4, y, { size: 8 })
  if (d.hormat) {
    A.t('Hormat kami,', KI + 40, y + 5, { size: 8, bold: true, align: 'center' })
    A.tm(d.hormat.toUpperCase(), KI + 40, y + 19, 70, { size: 8, bold: true, align: 'center' })
    if (d.jabatan) { jabatanDi(A, d, KI + 40, y + 23.5, 'center', 8); y += 4.5 }
    y += 22
  } else y += 8
  A.kotak(KI, y0, LB, Math.min(bawah + 2, y + 2) - y0, { garis: TINTA, tebal: 0.5 })
}

// 52. Kepala satu baris tebal (No. Invoice dan Diterbitkan), Bill To, tabel kisi berkepala abu (No., Detail Pemesanan,
// Harga, Qty, Diskon, Total) dengan baris Total, Rincian Pembayaran sebagai tabel (Tanggal, Keterangan, Metode, Nominal),
// Total Payment dan Total Bill bersorot kuning, lalu Pembayaran ke rekening.
function c52(doc, inv, isian, y, bawah, ctx) {
  const A = alat(doc, ctx, 'helvetica'), d = data(inv, isian), { KI, KA, LB } = A
  const ABU7 = hex('C0C0C0'), KUNING = hex('FFFF00')
  A.tm(`No. ${d.judul === 'INVOICE' ? 'Invoice' : d.judul} : ${inv.nomor} Diterbitkan : ${inv.tanggal}`, KI, y + 4, LB, { size: 10, bold: true })
  A.tm('Bill To : ' + d.kepada, KI + 3, y + 16, LB - 3, { size: 10, bold: true })
  y += 25
  const f = [0, 0.05, 0.405, 0.545, 0.62, 0.715, 1], x = f.map(v => KI + LB * v)
  A.kotak(KI, y, LB, 5, { isi: ABU7 })
  ;['No.', 'Detail Pemesanan', 'Harga', 'Qty', 'Diskon', 'Total'].forEach((s, i) => A.t(s, i === 0 || i === 3 ? (x[i] + x[i + 1]) / 2 : x[i] + 2, y + 3.6, { size: 8, align: i === 0 || i === 3 ? 'center' : 'left' }))
  const ur = uraianSel(A, d, x[2] - x[1] - 4, 8, 7)
  const yr = y + 5
  A.t('1', (x[0] + x[1]) / 2, yr + 4.2, { size: 8, align: 'center' }); A.t(ur[0] || '', x[1] + 2, yr + 4.2, { size: 8 })
  ur.slice(1).forEach((u, i) => A.t(u, x[1] + 2, yr + 11 + i * 3.8, { size: 7, bold: true }))
  A.tm('Rp' + angka(inv.harga), x[2] + 2, yr + 4.2, x[3] - x[2] - 3, { size: 8 }); A.t(String(inv.pax), (x[3] + x[4]) / 2, yr + 4.2, { size: 8, align: 'center' })
  A.tm(inv.diskon ? 'Rp' + angka(inv.diskon) : '-', x[4] + 2, yr + 4.2, x[5] - x[4] - 3, { size: 8 }); A.tm('Rp' + angka(inv.subtotal), x[5] + 2, yr + 4.2, KA - x[5] - 3, { size: 8 })
  const h = Math.max(17, 11 + (ur.length - 1) * 3.8 + 1)
  A.kotak(KI, y, LB, 5 + h, { garis: TINTA, tebal: 0.25 }); A.garis(KI, yr, KA, yr, TINTA, 0.25)
  for (let i = 1; i < 6; i++) A.garis(x[i], y, x[i], yr + h, TINTA, 0.25)
  y = yr + h
  A.kotak(KI, y, LB, 5, { garis: TINTA, tebal: 0.25 }); A.garis(x[5], y, x[5], y + 5, TINTA, 0.25)
  A.t('Total', (KI + x[5]) / 2, y + 3.6, { size: 8, align: 'center' }); A.tm('Rp' + angka(inv.total), x[5] + 2, y + 3.6, KA - x[5] - 3, { size: 8 })
  y += 13
  const hRek = d.rek.length ? 6 + d.rek.length * 4.6 : 6
  const sesudah = 10 + 8 + Math.max(hRek, d.hormat ? 26 : 0) + 4
  const g = [0, 0.06, 0.25, 0.5, 0.741, 1]
  if (d.note.length) {
    A.t('Rincian Pembayaran:', KI + 1, y, { size: 10, bold: true })
    y += 3.5
    const yK = y
    const r = riwayatTabel(A, d.note, KI, LB, y + 5, bawah - y - 5 - sesudah, g.slice(1, -1), (b, i, x0, yy, hh, w) => {
      A.t(String(i + 1), x0 + w * g[1] / 2, yy, { size: hh, align: 'center' }); A.tm(b.tanggal, x0 + w * g[1] + 1.5, yy, w * (g[2] - g[1]) - 2.5, { size: hh })
      A.tm((i ? 'Pembayaran ' : 'DP ') + (i + 1), x0 + w * (g[2] + g[3]) / 2, yy, w * (g[3] - g[2]) - 2, { size: hh, align: 'center' }); A.tm(b.bank || 'Transfer', x0 + w * (g[3] + g[4]) / 2, yy, w * (g[4] - g[3]) - 2, { size: hh, align: 'center' })
      A.tm('Rp' + angka(b.nominal), x0 + w * g[4] + 1.5, yy, w * (1 - g[4]) - 2.5, { size: hh })
    })
    r.kolom.forEach(([x0, w]) => {
      barisTabel(A, x0, yK, w, 5, g.slice(1, -1))
      ;['', 'Tanggal', 'Keterangan', 'Metode', 'Nominal'].forEach((s, i) => A.tm(s, i === 1 || i === 4 ? x0 + w * g[i] + 1.5 : x0 + w * (g[i] + g[i + 1]) / 2, yK + 3.6, w * (g[i + 1] - g[i]) - 1, { size: 8, align: i === 1 || i === 4 ? 'left' : 'center' }))
    })
    y = r.y
  }
  const xN = KI + LB * g[4]
  ;[['Total Payment', d.bayar, null], ['Total Bill', d.sisa, KUNING]].forEach(([l, v, isi], i) => {
    barisTabel(A, KI, y + i * 5, LB, 5, [g[4]], { isi })
    A.t(l, KI + 1, y + i * 5 + 3.6, { size: 8, bold: !!isi }); A.t('Rp' + angka(v), xN + 1.5, y + i * 5 + 3.6, { size: 8 })
  })
  y += 10
  A.garis(KI, y, KI, y + 6 + hRek, TINTA, 0.25); A.garis(KA, y, KA, y + 6 + hRek, TINTA, 0.25)
  y += 8
  if (d.rek.length) {
    A.t('Pembayaran :', KI + 3, y + 3, { size: 9.5, bold: true }); A.t('Transfer', KI + 4 + A.lebar('Pembayaran :', 9.5, true), y + 3, { size: 9.5 })
    d.rek.forEach((r, i) => A.tm(r, KI + 3, y + 7.6 + i * 4.6, 110, { size: 9.5, bold: true }))
  }
  hormatDi(A, d, KA - 3, y + 3, 'right', { size: 9 })
}

// 53. INVOICE kecil di kiri, nomor dan tanggal rata kanan, To, tabel bergaris berkepala abu tua (NO., DESCRIPTION, QTY,
// PRICE, TOTAL) dengan badan tinggi, baris Payment Transfer berisi rekening, PAYMENT, TOTAL BILL kuning miring,
// lalu Sincerely Yours di kanan.
function c53(doc, inv, isian, y, bawah, ctx) {
  const A = alat(doc, ctx, 'helvetica'), d = data(inv, isian), { KI, KA, LB } = A
  const ABU8 = hex('808080'), KUNING = hex('FFFF00')
  A.t(d.judul, KI, y + 3, { size: 9 })
  A.tm('Invoice No.: ' + inv.nomor, KA, y + 11, 110, { size: 9.5, align: 'right' }); A.t('Invoice Date: ' + inv.tanggal, KA, y + 16, { size: 9.5, align: 'right' })
  A.t('To', KI + 2, y + 29, { size: 9 }); A.tm(': ' + d.kepada, KI + 27, y + 29, LB - 28, { size: 9 })
  if (d.alamat) { A.t('Address', KI + 2, y + 34, { size: 9 }); A.tm(': ' + d.alamat, KI + 27, y + 34, LB - 28, { size: 9 }); y += 2 }
  y += 38
  const f = [0, 0.06, 0.44, 0.53, 0.71, 1], x = f.map(v => KI + LB * v)
  A.kotak(KI, y, LB, 7, { isi: ABU8 })
  ;['NO.', 'DESCRIPTION', 'QTY', 'PRICE', 'TOTAL'].forEach((s, i) => A.t(s, (x[i] + x[i + 1]) / 2, y + 5, { size: 9.5, bold: true, align: 'center' }))
  const ur = uraianSel(A, d, x[2] - x[1] - 3, 8.5, 12)
  const h = Math.max(25, ur.length * 4.3 + 8)
  const yr = y + 7
  A.t('1', (x[0] + x[1]) / 2, yr + 4.5, { size: 8.5, align: 'center' })
  ur.forEach((u, i) => A.t(u, x[1] + 1.5, yr + 4.5 + i * 4.3, { size: 8.5, bold: i === 0 }))
  A.t(String(inv.pax), (x[2] + x[3]) / 2, yr + 4.5, { size: 8.5, align: 'center' })
  A.tm('Rp. ' + angka(inv.harga), (x[3] + x[4]) / 2, yr + 4.5, x[4] - x[3] - 2, { size: 8.5, align: 'center' }); A.tm('Rp. ' + angka(inv.subtotal), (x[4] + x[5]) / 2, yr + 4.5, x[5] - x[4] - 2, { size: 8.5, align: 'center' })
  A.kotak(KI, y, LB, 7 + h, { garis: TINTA, tebal: 0.3 }); A.garis(KI, yr, KA, yr, TINTA, 0.3)
  for (let i = 1; i < 5; i++) A.garis(x[i], y, x[i], yr + h, TINTA, 0.3)
  y = yr + h
  // Baris rekening (Payment Transfer) dengan jumlah tagihan di kanan.
  const hR = Math.max(1, d.rek.length) * 4.3 + 2.5
  barisTabel(A, KI, y, LB, hR, [f[4]], { tebal: 0.3 })
  if (d.rek.length) d.rek.forEach((r, i) => A.tm((i ? '' : 'Payment Transfer: ') + r, KI + 1.5, y + 4 + i * 4.3, x[4] - KI - 3, { size: 8.5, bold: true }))
  else A.t('TOTAL', (KI + x[4]) / 2, y + 4, { size: 8.5, bold: true, align: 'center' })
  A.tm('Rp. ' + angka(inv.subtotal), (x[4] + KA) / 2, y + 4, KA - x[4] - 2, { size: 8.5, bold: true, align: 'center' })
  y += hR
  if (inv.diskon) { barisTabel(A, KI, y, LB, 5, [f[4]], { tebal: 0.3 }); A.t('DISKON', (KI + x[4]) / 2, y + 3.7, { size: 8.5, bold: true, align: 'center' }); A.t('(Rp. ' + angka(inv.diskon) + ')', (x[4] + KA) / 2, y + 3.7, { size: 8.5, bold: true, align: 'center' }); y += 5 }
  const sesudah = 10 + 8 + (d.hormat ? 24 : 0) + 2
  if (d.note.length) {
    y = riwayatTabel(A, d.note, KI, LB, y, bawah - y - sesudah, [f[4]], (b, i, x0, yy, hh, w) => {
      A.tm(`PAYMENT ${i + 1} - ${b.tanggal}${b.bank ? ' ' + b.bank : ''}`, x0 + w * 0.355, yy, w * 0.69, { size: hh, align: 'center' }); A.tm('Rp. ' + angka(b.nominal), x0 + w * 0.855, yy, w * 0.28, { size: hh, align: 'center' })
    }, { tebal: 0.3 }).y
  }
  ;[['PAYMENT', d.bayar, null], ['TOTAL BILL', d.sisa, KUNING]].forEach(([l, v, isi], i) => {
    barisTabel(A, KI, y + i * 5, LB, 5, [f[4]], { isi, tebal: 0.3 })
    A.t(l, (KI + x[4]) / 2, y + i * 5 + 3.7, { size: 8.5, bold: true, italic: !!isi, align: 'center' }); A.t('Rp. ' + angka(v), (x[4] + KA) / 2, y + i * 5 + 3.7, { size: 8.5, bold: true, italic: !!isi, align: 'center' })
  })
  y += 10 + 8
  hormatDi(A, d, KA, y, 'right', { label: 'Sincerely Yours,', size: 9 })
}

// 54. INVOICE tebal agak ke kanan, Kepada Yth. di kiri serta Tanggal/No. Invoice di kanan, tabel kisi berkepala abu muda
// (Rp di sel sendiri), TOTAL TAGIHAN, baris Deposit, TOTAL PEMBAYARAN, KURANG BAYAR miring berlatar abu, sel rekening
// tebal di bawah tabel, lalu Finance.
function c54(doc, inv, isian, y, bawah, ctx) {
  const A = alat(doc, ctx, 'helvetica'), d = data(inv, isian), { KI, KA, LB } = A
  const MUDA = hex('F2F2F2')
  A.t(d.judul, KI + LB * 0.66, y + 5, { size: 12, bold: true, align: 'center' })
  A.t('Kepada Yth.', KI + 2, y + 22, { size: 8.5 }); A.tm(': ' + d.kepada, KI + 26, y + 22, LB * 0.47 - 28, { size: 8.5, bold: true })
  A.t('Tanggal', KI + LB * 0.47, y + 22, { size: 8.5 }); A.t(': ' + inv.tanggal, KI + LB * 0.595, y + 22, { size: 8.5 })
  A.t('No. Invoice', KI + LB * 0.47, y + 27, { size: 8.5 }); A.tm(': ' + inv.nomor, KI + LB * 0.595, y + 27, LB * 0.4, { size: 8.5, bold: true })
  y += 36
  const f = [0, 0.323, 0.356, 0.523, 0.619, 0.768, 1], x = f.map(v => KI + LB * v), dalam = f.slice(1, -1)
  A.kotak(KI, y, LB, 5.5, { isi: MUDA }); A.kotak(KI, y, LB, 5.5, { garis: TINTA, tebal: 0.25 })
  ;[1, 3, 4].forEach(i => A.garis(x[i], y, x[i], y + 5.5, TINTA, 0.25))
  ;[['DESCRIPTION', 0, 1], ['HARGA PER PAX', 1, 3], ['PAX', 3, 4], ['JUMLAH', 4, 6]].forEach(([s, a, b]) => A.t(s, (x[a] + x[b]) / 2, y + 4, { size: 8.5, bold: true, align: 'center' }))
  y += 5.5
  const ur = uraianSel(A, d, x[1] - KI - 3, 7.5, 4)
  const h = Math.max(2, ur.length) * 3.8 + 2
  barisTabel(A, KI, y, LB, h, dalam)
  ur.forEach((u, i) => A.t(u, KI + 1.5, y + 3.6 + i * 3.8, { size: 7.5 }))
  A.t('Rp', x[1] + 1, y + 3.6, { size: 7.5 }); A.tm(angka(inv.harga), x[3] - 1.5, y + 3.6, x[3] - x[2] - 2, { size: 7.5, align: 'right' })
  A.t(String(inv.pax), (x[3] + x[4]) / 2, y + 3.6, { size: 7.5, align: 'center' }); A.t('Rp', x[4] + 1, y + 3.6, { size: 7.5 }); A.tm(angka(inv.subtotal), KA - 1.5, y + 3.6, KA - x[5] - 2, { size: 7.5, align: 'right' })
  y += h
  // Baris berlabel di kiri dengan Rp dan nilai di kolom JUMLAH.
  const baris = (l, v, { pax = '', tebal = false, rata = 'center', kolom = dalam } = {}) => {
    barisTabel(A, KI, y, LB, 5, kolom)
    A.t(l, rata === 'center' ? (x[0] + x[3]) / 2 : KI + 5, y + 3.7, { size: 8.5, bold: tebal, align: rata })
    if (pax) A.t(pax, (x[3] + x[4]) / 2, y + 3.7, { size: 8.5, bold: tebal, align: 'center' })
    A.t('Rp', x[4] + 1, y + 3.7, { size: 8.5, bold: tebal }); A.tm(v, KA - 1.5, y + 3.7, KA - x[5] - 2, { size: 8.5, bold: tebal, align: 'right' })
    y += 5
  }
  if (inv.diskon) baris('Diskon', '(' + angka(inv.diskon) + ')', { rata: 'left' })
  baris('TOTAL TAGIHAN', angka(inv.total), { pax: String(inv.pax), tebal: true, kolom: [f[3], f[4], f[5]] })
  const hRek = d.rek.length ? d.rek.length * 4.3 + 4 : 0
  const sesudah = 10 + hRek + (d.hormat ? 34 : 0) + 4
  if (d.note.length) {
    y = riwayatTabel(A, d.note, KI, LB, y, bawah - y - sesudah, dalam, (b, i, x0, yy, hh, w) => {
      A.tm(`Deposit ${b.tanggal}${b.bank ? ' ' + b.bank : ''}`, x0 + 5, yy, w * 0.323 - 6, { size: hh })
      A.t('Rp', x0 + w * 0.619 + 1, yy, { size: hh }); A.t(angka(b.nominal), x0 + w - 1.5, yy, { size: hh, align: 'right' })
    }).y
  }
  ;[['TOTAL PEMBAYARAN', d.bayar, null, false], ['KURANG BAYAR', d.sisa, MUDA, true]].forEach(([l, v, isi, miring]) => {
    barisTabel(A, KI, y, LB, 5, [f[4]], { isi })
    A.t(l, x[4] - 1.5, y + 3.7, { size: 8.5, bold: true, italic: miring, align: 'right' }); A.t('Rp ' + angka(v), x[4] + 1, y + 3.7, { size: 8.5, bold: true })
    y += 5
  })
  if (hRek) {
    barisTabel(A, KI, y, LB, hRek, [0.356, 0.523])
    d.rek.forEach((r, i) => A.tm(r.toUpperCase(), KI + 1.5, y + 4 + i * 4.3, x[2] - KI - 3, { size: 8.5, bold: true }))
    y += hRek
  }
  hormatDi(A, d, KI + LB * 0.77, y + 10, 'center', { label: 'Finance', size: 8.5 })
}

// 55. INVOICE kecil abu tebal, kotak kecil TANGGAL/NO.INVOICE, DITUJUKAN KEPADA, tabel berkepala biru dongker,
// ringkasan bergaris di kiri (DOWN PAYMENT, TOTAL PEMBAYARAN, TOTAL TAGIHAN, KETERANGAN merah) dengan angka serif, kotak
// NOTES berkepala dongker di kanan berisi rekening, lalu Hormat Kami serif di kanan.
function c55(doc, inv, isian, y, bawah, ctx) {
  const A = alat(doc, ctx, 'helvetica'), S = alat(doc, ctx, 'times'), d = data(inv, isian), { KI, KA, LB } = A
  const NAVY = hex('243F60'), MERAH = hex('FF0000'), ABU9 = hex('595959')
  A.t(d.judul, KI + 1, y + 3, { size: 8.5, bold: true, color: ABU9 })
  y += 15
  ;[['TANGGAL', inv.tanggal], ['NO.INVOICE', inv.nomor]].forEach(([l, v], i) => {
    barisTabel(A, KI + 1, y + i * 5.3, 81, 5.3, [37 / 81]); A.t(l, KI + 4, y + i * 5.3 + 3.8, { size: 8, bold: true }); A.tm(v, KI + 41, y + i * 5.3 + 3.8, 39, { size: 8, bold: true })
  })
  y += 21
  A.tm('DITUJUKAN KEPADA : ' + d.kepada, KI, y, LB, { size: 8.5 })
  y += 12
  const f = [0, 0.044, 0.51, 0.613, 0.801, 1], x = f.map(v => KI + LB * v)
  A.kotak(KI, y, LB, 5.5, { isi: NAVY })
  ;['N0', 'DESKRIPSI', 'QUANTITY', 'HARGA', 'TOTAL'].forEach((s, i) => A.t(s, (x[i] + x[i + 1]) / 2, y + 4, { size: 7.5, bold: true, color: PUTIH, align: 'center' }))
  const ur = uraianSel(A, d, x[2] - x[1] - 12, 8, 6)
  const h = Math.max(10, ur.length * 3.8 + 3)
  const yr = y + 5.5
  ur.forEach((u, i) => A.t(u, x[1] + 10, yr + 3.5 + i * 3.8, { size: 8 }))
  A.t('1', (x[0] + x[1]) / 2, yr + h - 1.5, { size: 8, bold: true, align: 'center' }); A.t(String(inv.pax), (x[2] + x[3]) / 2, yr + h - 2, { size: 9.5, align: 'center' })
  S.tm('Rp.' + angka(inv.harga), (x[3] + x[4]) / 2, yr + h - 2, x[4] - x[3] - 2, { size: 10, align: 'center' }); S.tm('Rp.' + angka(inv.subtotal), (x[4] + x[5]) / 2, yr + h - 2, x[5] - x[4] - 2, { size: 10, align: 'center' })
  A.kotak(KI, y, LB, 5.5 + h, { garis: TINTA, tebal: 0.25 })
  for (let i = 1; i < 5; i++) A.garis(x[i], y, x[i], yr + h, TINTA, 0.25)
  y = yr + h + 6
  // Ringkasan bergaris di kiri.
  const wS = LB * 0.564, pisah = 0.652, xv = KI + wS * pisah
  const yS = y
  const baris = (l, v, warna = TINTA) => {
    barisTabel(A, KI, y, wS, 7, [pisah]); A.tm(l, KI + 1.5, y + 4.8, wS * pisah - 3, { size: 8, bold: true })
    if (warna === TINTA) S.tm(v, xv + 1.5, y + 4.8, wS - wS * pisah - 2.5, { size: 10 }); else A.t(v, (xv + KI + wS) / 2, y + 4.8, { size: 8, bold: true, color: warna, align: 'center' })
    y += 7
  }
  if (inv.diskon) baris('DISKON', '(Rp. ' + angka(inv.diskon) + ')')
  const hNotes = d.rek.length ? 5 + 5 + d.rek.length * 4.5 + 2 : 0
  const sesudah = 3 * 7 + 8 + (d.hormat ? 28 : 0) + 4 + Math.max(0, hNotes - 28)
  if (d.note.length) {
    y = riwayatTabel(A, d.note, KI, wS, y, bawah - y - sesudah, [pisah], (b, i, x0, yy, hh, w) => {
      A.tm(`DOWN PAYMENT (${tunai(b) ? 'Cash' : b.bank || 'Transfer'}- ${b.tanggal})`, x0 + 1.5, yy, w * pisah - 3, { size: hh, bold: true })
      S.tm('Rp. ' + angka(b.nominal), x0 + w * pisah + 1.5, yy, w * (1 - pisah) - 2.5, { size: hh + 1 })
    }).y
  }
  baris('TOTAL PEMBAYARAN', 'Rp. ' + angka(d.bayar)); baris('TOTAL TAGIHAN', 'Rp. ' + angka(d.sisa)); baris('KETERANGAN', d.sisa > 0 ? 'BELUM LUNAS' : 'LUNAS', d.sisa > 0 ? MERAH : hex('008000'))
  // NOTES berisi rekening di kanan ringkasan.
  let yN = yS
  if (hNotes) {
    const xN = KI + LB * 0.566, wN = LB * 0.398, yy = yS + 6
    A.kotak(xN, yy, wN, 4.5, { isi: NAVY }); A.t('NOTES', xN + wN / 2, yy + 3.3, { size: 7.5, bold: true, color: PUTIH, align: 'center' })
    A.t('Bank Transfer', xN + 3, yy + 8, { size: 7, bold: true })
    d.rek.forEach((r, i) => { A.t('-', xN + 10, yy + 12.5 + i * 4.5, { size: 7.5, bold: true }); A.tm(r, xN + 18, yy + 12.5 + i * 4.5, wN - 20, { size: 7.5, bold: true }) })
    A.kotak(xN, yy, wN, hNotes, { garis: TINTA, tebal: 0.25 })
    yN = yy + hNotes
  }
  y = Math.max(y, yN) + 8
  hormatDi(S, d, KI + LB * 0.83, y, 'center', { label: 'Hormat Kami,', size: 9, garisNama: true })
}

// 56. INVOICE tebal berbingkai putus-putus, Date, ucapan terima kasih, Invoice No./TO tebal, tabel kisi berkepala
// peach, ringkasan selebar tabel (TOTAL, Discount, TOTAL PAYMENT, TOTAL BILL peach), kotak riwayat berkepala peach
// (di contoh Include/Exclude), kotak Note/Bank Account, lalu Hormat Kami di kiri.
function c56(doc, inv, isian, y, bawah, ctx) {
  const A = alat(doc, ctx, 'helvetica'), d = data(inv, isian), { KI, KA, LB } = A
  const PEACH = hex('FBD4B4')
  A.t(d.judul, KI + 0.5, y + 5, { size: 12, bold: true }); putus(doc, A, KI, y, A.lebar(d.judul, 12, true) + 1.5, 6.5, [200, 140, 80])
  A.t('Date', KI + 6, y + 15, { size: 9 }); A.t(': ' + inv.tanggal, KI + 22, y + 15, { size: 9 })
  if (d.hormat) A.tm('Thank you for your interest on: ' + d.hormat, KI + 6, y + 22.5, LB - 7, { size: 9 })
  A.t('Invoice No.', KI + 2, y + 31, { size: 9, bold: true }); A.tm(': ' + inv.nomor, KI + 26, y + 31, LB - 27, { size: 9, bold: true })
  A.t('TO', KI + 2, y + 36, { size: 9, bold: true }); A.tm(': ' + d.kepada, KI + 26, y + 36, LB - 27, { size: 9, bold: true })
  y += 45
  const f = [0, 0.075, 0.596, 0.772, 1], x = f.map(v => KI + LB * v), rh = 5
  A.kotak(KI, y, LB, rh, { isi: PEACH })
  ;['QTY', 'DESCRIPTION', 'PRICE', 'AMOUNT'].forEach((s, i) => A.t(s, (x[i] + x[i + 1]) / 2, y + 3.6, { size: 8, bold: true, align: 'center' }))
  const ur = uraianSel(A, d, x[2] - x[1] - 3, 8, 6)
  const n = Math.max(2, ur.length)
  A.t(String(inv.pax), (x[0] + x[1]) / 2, y + rh + 3.6, { size: 8, align: 'center' })
  ur.forEach((u, i) => A.t(u, (x[1] + x[2]) / 2, y + rh * (i + 1) + 3.6, { size: 8, align: 'center' }))
  A.tm('Rp. ' + angka(inv.harga), x[3] - 1, y + rh + 3.6, x[3] - x[2] - 2, { size: 8, align: 'right' }); A.tm('Rp. ' + angka(inv.subtotal), KA - 1, y + rh + 3.6, KA - x[3] - 2, { size: 8, align: 'right' })
  for (let i = 0; i <= n; i++) barisTabel(A, KI, y + i * rh, LB, rh, f.slice(1, -1))
  y += (n + 1) * rh + 7
  const xL = KI + LB * 0.495
  ;[['TOTAL', 'Rp. ' + angka(inv.subtotal)], ['Discount', inv.diskon ? '-Rp ' + angka(inv.diskon) : 'Rp. -'], ['TOTAL PAYMENT', '-Rp ' + angka(d.bayar)], ['TOTAL BILL PAYMENT', 'Rp. ' + angka(d.sisa)]].forEach(([l, v], i, a) => {
    barisTabel(A, KI, y, LB, rh, [0.495], { isi: i === a.length - 1 ? PEACH : null })
    A.t(l, xL - 1, y + 3.6, { size: 8, bold: true, align: 'right' }); A.t(v, xL + 1, y + 3.6, { size: 8, bold: true })
    y += rh
  })
  y += 7
  const hRek = d.rek.length ? 2 * rh + d.rek.length * 4.3 + 2 : 0
  const sesudah = (hRek ? hRek + 10 : 0) + (d.hormat ? 26 : 0) + 4
  if (d.note.length) {
    A.kotak(KI, y, LB, rh, { isi: PEACH }); A.t('RIWAYAT PEMBAYARAN', KI + LB / 2, y + 3.6, { size: 8, bold: true, align: 'center' })
    const yA = riwayat(A, d.note, KI + 1.5, LB - 3, y + rh, bawah - y - rh - sesudah, (b, i, x0, yy, hh, w) => {
      A.tm(`${b.tanggal}${b.bank ? ' ' + b.bank : ''}`.toUpperCase(), x0, yy, w - A.lebar('Rp. ' + angka(b.nominal), hh) - 2, { size: hh }); A.t('Rp. ' + angka(b.nominal), x0 + w, yy, { size: hh, align: 'right' })
    })
    A.kotak(KI, y, LB, yA - y, { garis: TINTA, tebal: 0.25 }); A.garis(KI, y + rh, KA, y + rh, TINTA, 0.25)
    y = yA + 10
  }
  if (hRek) {
    barisTabel(A, KI, y, LB, rh); A.t('Note :', KI + 3, y + 3.6, { size: 8, bold: true })
    barisTabel(A, KI, y + rh, LB, rh); A.t('Bank Account', KI + 3, y + rh + 3.6, { size: 8 }); A.t(':', KI + 33, y + rh + 3.6, { size: 8 })
    A.kotak(KI, y + 2 * rh, LB, hRek - 2 * rh, { garis: TINTA, tebal: 0.25 })
    d.rek.forEach((r, i) => A.tm(r, KI + 1.5, y + 2 * rh + 3.6 + i * 4.3, LB - 3, { size: 8, bold: true }))
    y += hRek + 10
  }
  hormatDi(A, d, KI + 6, y, 'left', { label: 'Hormat Kami,', size: 8.5 })
}

// 57. INVOICE serif, kotak putus-putus rata kanan berisi nomor, tanggal, dan sisa tagihan besar dengan TO, nama serif,
// tabel bergaris atas tebal tanpa garis tegak (QTY, KETERANGAN, DISKON, HARGA SATUAN, JUMLAH), ringkasan bergaris di
// kanan (SUBTOTAL, Diskon, TOTAL, BAYARAN DITERIMA tebal dengan rincian transfer, SISA TAGIHAN), lalu Detail Pembayaran.
function c57(doc, inv, isian, y, bawah, ctx) {
  const H = alat(doc, ctx, 'helvetica'), S = alat(doc, ctx, 'times'), d = data(inv, isian), { KI, KA, LB } = H
  S.t(d.judul, KI, y + 5, { size: 12 })
  putus(doc, H, KI, y + 13, 76, 35)
  H.tm(`NO ${d.judul} # : ${inv.nomor}`, KI + 76, y + 22, 74, { size: 8.5, align: 'right' })
  H.t(inv.tanggal, KI + 76, y + 29, { size: 8.5, align: 'right' })
  if (d.tempo) H.t('Jatuh Tempo : ' + d.tempo, KI + 76, y + 35, { size: 8.5, align: 'right' })
  H.tm('Rp. ' + angka(d.sisa) + ',00', KI + 76, y + 45, 72, { size: 12, bold: true, align: 'right' }); H.t('TO', KI + 76.5, y + 45, { size: 6.5, bold: true })
  S.tm(d.kepada, KI, y + 52, LB, { size: 8 })
  y += 62
  const f = [0, 0.14, 0.484, 0.585, 0.82, 1], x = f.map(v => KI + LB * v)
  H.garis(KI, y, KA, y, TINTA, 0.6)
  ;[['QTY', x[0] + 3, 'left'], ['KETERANGAN', x[1] + 1, 'left'], ['DISKON', x[3] - 1, 'right'], ['HARGA SATUAN (Rp.)', x[4] - 1, 'right'], ['JUMLAH (Rp.)', KA - 1, 'right']].forEach(([s, xx, a]) => H.t(s, xx, y + 4.8, { size: 7.5, bold: true, align: a }))
  H.garis(KI, y + 7, KA, y + 7, TINTA, 0.4)
  const ur = uraianSel(H, d, x[2] - x[1] - 2, 7, 6)
  ur.forEach((u, i) => H.t(u, x[1] + 1, y + 12 + i * 3.8, { size: 7 }))
  H.t(inv.pax + ' - Pax', x[0] + 3, y + 12, { size: 7 }); H.tm(inv.diskon ? angka(inv.diskon) + ',00' : '0.0%', x[3] - 1, y + 12, x[3] - x[2] - 2, { size: 7, align: 'right' })
  H.tm(angka(inv.harga) + ',00', x[4] - 1, y + 12, x[4] - x[3] - 2, { size: 7, align: 'right' }); H.tm(angka(inv.subtotal) + ',00', KA - 1, y + 12, KA - x[4] - 2, { size: 7, align: 'right' })
  y += 7 + Math.max(1, ur.length) * 3.8 + 5
  H.garis(KI, y, KA, y, TINTA, 0.2)
  // Ringkasan di kanan.
  const xR = KI + LB * 0.48, xLabel = x[4] - 1
  ;[['SUBTOTAL', angka(inv.subtotal) + ',00'], ['Diskon', inv.diskon ? '(' + angka(inv.diskon) + ',00)' : '-'], ['TOTAL', angka(inv.total) + ',00']].forEach(([l, v], i) => {
    H.t(l, xLabel, y + 4.4 + i * 6, { size: 7.5, align: 'right' }); H.t(v, KA - 1, y + 4.4 + i * 6, { size: 7.5, align: 'right' })
    H.garis(xR, y + 6 + i * 6, KA, y + 6 + i * 6, TINTA, i === 2 ? 0.6 : 0.2)
  })
  y += 18
  H.t('BAYARAN DITERIMA', xLabel, y + 4.6, { size: 9, bold: true, align: 'right' }); H.t(angka(d.bayar) + ',00', KA - 1, y + 4.6, { size: 9, bold: true, align: 'right' })
  const hRek = d.rek.length ? 6 + d.rek.length * 5.5 : 0
  const sesudah = 9 + 10 + Math.max(hRek, d.hormat ? 26 : 0) + 2
  const wR = KA - xR
  if (d.note.length) {
    y = riwayat(H, d.note, xR, wR, y + 5, bawah - y - 5 - sesudah, (b, i, x0, yy, hh, w) => {
      const s = `${tunai(b) ? 'Cash' : 'Transfer'} ${b.tanggal}`, v = angka(b.nominal) + ',00'
      if (w > wR - 0.5) { H.tm(s, xLabel, yy, xLabel - x0, { size: hh, bold: true, align: 'right' }); H.t(v, KA - 1, yy, { size: hh, align: 'right' }) }
      else { H.tm(s, x0, yy, w - H.lebar(v, hh) - 2, { size: hh, bold: true }); H.t(v, x0 + w, yy, { size: hh, align: 'right' }) }
    })
  } else y += 6
  y += 3
  H.t('SISA TAGIHAN', xLabel, y + 3, { size: 7.5, align: 'right' }); H.t(angka(d.sisa) + ',00', KA - 1, y + 3, { size: 7.5, align: 'right' })
  y += 15
  if (d.rek.length) {
    H.t('Detail Pembayaran', KI, y, { size: 9.5 })
    d.rek.forEach((r, i) => S.tm(r, KI + 7, y + 7 + i * 5.5, LB * 0.6, { size: 8.5 }))
  }
  hormatDi(S, d, KA, y, 'right', { size: 9.5 })
}

// 58. INVOICE kecil, tanggal, KEPADA/INV. NO., PROGRAM tebal dan BIAYA PAKET menjorok, daftar keterangan paket,
// tabel berkepala biru muda (NO, KETERANGAN, JUMLAH, HARGA, DP, TOTAL) yang bersambung dengan kepala peach TANGGAL
// PEMBAYARAN/JUMLAH/KEKURANGAN berisi sisa berjalan, lalu rekening biru dan Dengan Hormat.
function c58(doc, inv, isian, y, bawah, ctx) {
  const A = alat(doc, ctx, 'helvetica'), S = alat(doc, ctx, 'times'), d = data(inv, isian), { KI, KA, LB } = A
  const BIRU = hex('C5D9F1'), PEACH = hex('F8CBAD'), BIRU2 = hex('365F91')
  A.t(d.judul, KI, y + 3, { size: 9 })
  A.t(d.kotaTgl || inv.tanggal, KI + 2, y + 13, { size: 7.5 })
  A.t('KEPADA', KI + 3, y + 22, { size: 7 }); A.t(':', KI + 19, y + 22, { size: 7 }); A.tm(d.kepada, KI + 21, y + 22, LB - 22, { size: 9, bold: true })
  A.t('INV. NO.', KI + 3, y + 27, { size: 7 }); A.tm(': ' + inv.nomor, KI + 20, y + 27, LB - 21, { size: 7 })
  A.t('PROGRAM', KI + 3, y + 37, { size: 7 }); A.t(':', KI + 30, y + 37, { size: 7 }); A.tm((d.uraian[0] || '-').toUpperCase(), KI + 32, y + 37, LB - 33, { size: 9, bold: true })
  A.t('BIAYA PAKET', KI + 44, y + 44, { size: 7 }); A.t(': Rp. ' + angka(inv.harga) + ',- / Jamaah', KI + 62, y + 44, { size: 7 })
  y += 44
  if (inv.diskon) { A.t('DISKON', KI + 44, y + 5, { size: 7 }); A.t(': Rp. ' + angka(inv.diskon) + ',-', KI + 62, y + 5, { size: 7 }); y += 5 }
  y += 8
  const lain = [...d.uraian.slice(1).flatMap(u => A.pecah(u, LB - 10, 7)).slice(0, 6), ...paketBaris(A, d, LB - 10, 7)]
  if (lain.length) {
    A.t('KETERANGAN PAKET :', KI + 3, y + 2, { size: 9, bold: true })
    lain.forEach((u, i) => A.t(u, KI + 8, y + 7 + i * 4.6, { size: 7 }))
    y += 7 + lain.length * 4.6 - 2
  }
  const f = [0, 0.052, 0.38, 0.494, 0.627, 0.812, 1], x = f.map(v => KI + LB * v)
  barisTabel(A, KI, y, LB, 5, f.slice(1, -1), { isi: BIRU })
  ;['NO', 'KETERANGAN', 'JUMLAH', 'HARGA', 'DP', 'TOTAL'].forEach((s, i) => A.t(s, i === 1 ? (x[1] + x[2]) / 2 : x[i] + 1.2, y + 3.6, { size: 7, bold: true, align: i === 1 ? 'center' : 'left' }))
  y += 5
  barisTabel(A, KI, y, LB, 10, f.slice(1, -1))
  A.t('01', x[0] + 1.2, y + 4, { size: 7.5 }); A.tm(String(d.uraian[0] || '').toUpperCase(), x[1] + 3, y + 4, x[2] - x[1] - 4, { size: 7.5, bold: true })
  S.t(inv.pax + ' Pax', x[2] + 1.2, y + 4, { size: 8 }); S.tm(angka(inv.harga) + ',-', x[3] + 1.2, y + 4, x[4] - x[3] - 2, { size: 8 })
  S.tm(angka(d.bayar) + ',-', x[4] + 1.2, y + 4, x[5] - x[4] - 2, { size: 8 }); S.tm(angka(inv.total) + ',-', x[5] + 1.2, y + 4, KA - x[5] - 2, { size: 8 })
  y += 10
  A.garis(KI, y, KI, y + 4, TINTA, 0.25); A.garis(KA, y, KA, y + 4, TINTA, 0.25)
  y += 4
  // Riwayat pembayaran sebagai tabel berkepala peach dengan kekurangan berjalan.
  const g = [0, 0.052, 0.627, 0.812, 1]
  // Kepala peach digambar per kolom riwayat (riwayat yang sangat panjang dibagi dua kolom).
  const kepala = (x0, w) => {
    barisTabel(A, x0, yK, w, 5, [], { isi: PEACH })
    A.tm('TANGGAL PEMBAYARAN', x0 + 1.2, yK + 3.6, w * g[2] - 2, { size: 7, bold: true }); A.tm('JUMLAH', x0 + w * g[2] + 1.2, yK + 3.6, w * (g[3] - g[2]) - 2, { size: 7, bold: true }); A.tm('KEKURANGAN', x0 + w * g[3] + 1.2, yK + 3.6, w * (1 - g[3]) - 2, { size: 7, bold: true })
  }
  const yK = y
  y += 5
  let jalan = Number(inv.total) || 0
  const sisaKe = d.note.map(b => (jalan -= b.nominal))
  const hRek = d.rek.length ? 6 + d.rek.length * 4.4 : 0
  const sesudah = 6 + hRek + (d.hormat ? 32 : 0) + 4
  if (d.note.length) {
    const r = riwayatTabel(A, d.note, KI, LB, y, bawah - y - sesudah, g.slice(1, -1), (b, i, x0, yy, hh, w) => {
      S.t(String(i + 1).padStart(2, '0'), x0 + 1.2, yy, { size: hh })
      S.tm(`${b.tanggal}- ${tunai(b) ? 'Cash' : 'Transfer'}${b.bank && !tunai(b) ? ' ' + b.bank : ''} DP ${i + 1}`, x0 + w * g[1] + 1.2, yy, w * (g[2] - g[1]) - 2, { size: hh })
      S.tm(angka(b.nominal) + ',-', x0 + w * g[2] + 1.2, yy, w * (g[3] - g[2]) - 2, { size: hh }); S.tm(angka(Math.max(0, sisaKe[i])) + ',-', x0 + w * g[3] + 1.2, yy, w * (g[4] - g[3]) - 2, { size: hh })
    })
    r.kolom.forEach(([x0, w]) => kepala(x0, w))
    y = r.y
  } else { kepala(KI, LB); barisTabel(A, KI, y, LB, 5, g.slice(1, -1)); y += 5 }
  y += 6
  if (d.rek.length) {
    A.tm('Pembayaran dianggap sah apabila dilakukan di kantor ' + (d.hormat ? d.hormat + ' ' : 'kami ') + 'atau melalui transfer ke rekening dibawah ini :', KI + 7, y, LB - 8, { size: 6.5 })
    d.rek.forEach((r, i) => A.tm(r, KI + 2.5, y + 5 + i * 4.4, LB - 3, { size: 7.5, bold: true, color: BIRU2 }))
    y += hRek
  }
  hormatDi(A, d, KI, y + 8, 'left', { label: 'Dengan Hormat,', size: 8 })
}

export const GAMBAR = { 47: c47, 48: c48, 49: c49, 50: c50, 51: c51, 52: c52, 53: c53, 54: c54, 55: c55, 56: c56, 57: c57, 58: c58 }
