// Template 35–46: meniru susunan contoh invoice tim nomor 35–46 (lihat invoiceContoh.js untuk aturan umum).
// Yang ditiru hanya susunan (letak judul, kotak, tabel, warna kepala tabel, ringkasan, huruf); isinya dari isian invoice.
// Kolom contoh yang tidak punya isian (jatuh tempo, alamat, referensi pelanggan, include/exclude) dilewati.
import { alat, data, uraianSel, riwayat, rekeningDi, hormatDi, jabatanDi, hex, angka, rp, TINTA, ABU, PUTIH } from './invoiceContoh.js'

// Garis kotak bertitik pada contoh.
const TITIK = [170, 170, 170]
// Garis putus-putus dinyalakan/dimatikan.
const putus = (doc, ya) => doc.setLineDashPattern(ya ? [0.8, 0.6] : [], 0)
// Posisi x yang ditulis untuk tepi bawaan 18–192 mm digeser sebanding dengan tepi sebenarnya.
const skala = A => v => A.KI + v * A.LB / 174
// "INVOICE" → "Invoice" untuk contoh yang judulnya tidak berhuruf besar semua.
const kapital = s => s.charAt(0) + s.slice(1).toLowerCase()
// Angka berpemisah koma (gaya 1,000,000).
const koma = v => angka(v).replace(/\./g, ',')

// Riwayat pembayaran sebagai tabel bergaris: tiap note satu baris setinggi jarak riwayat, garis kolom di pecahan
// lebar kol (0..1). Bila riwayat dibagi 2 kolom, tiap kolom jadi tabel sendiri. isi(b, i, xs, yBaris, huruf) menulis
// sel (xs = batas sel). kepala(x, w, yAtas) menggambar kepala tabel setinggi hKepala di atas y0 untuk tiap kolom.
// Mengembalikan y bawah tabel (selalu di dalam y0 + ruang).
function tabelNote(A, d, x0, w, y0, ruang, kol, isi, { warna = TINTA, tebal = 0.2, kepala = null, hKepala = 0 } = {}) {
  if (!d.note.length) return y0
  const a = A.atur(d.note.length, ruang), b = a.baris, perKol = Math.ceil(d.note.length / a.kolom)
  riwayat(A, d.note, x0, w, y0 - 0.25 * b, ruang, (n, i, x, yy, h, wk) => isi(n, i, [x, ...kol.map(f => x + f * wk), x + wk], yy, h))
  const wKol = (w - (a.kolom - 1) * 4) / a.kolom, yb = y0 + perKol * b
  for (let k = 0; k < a.kolom; k++) {
    const x = x0 + k * (wKol + 4)
    if (kepala) kepala(x, wKol, y0 - hKepala)
    A.kotak(x, y0, wKol, yb - y0, { garis: warna, tebal })
    kol.forEach(f => A.garis(x + f * wKol, y0, x + f * wKol, yb, warna, tebal))
    if (b >= 3.6) for (let r = 1; r < perKol; r++) A.garis(x, y0 + r * b, x + wKol, y0 + r * b, warna, tebal)
  }
  return yb
}

// 35. INVOICE besar tebal rata kanan, No.Invoice dan Tanggal di kanan, Tagihan Untuk dengan nama jingga bergaris
// bawah, tabel berkepala kuning dengan isi abu (Produk, Deskripsi, Qty, Price, Total), ringkasan berkotak kuning
// di kanan, kotak rekening berisi kuning, pita abu Sisa Tagihan, Terima Kasih lalu nama.
function c35(doc, inv, isian, y, bawah, ctx) {
  const A = alat(doc, ctx, 'helvetica'), d = data(inv, isian), { KI, KA, LB } = A, X = skala(A)
  const KUNING = hex('F0C030'), ABU5 = hex('EDEDED'), JINGGA = hex('C55A11'), MERAH = hex('9C0006'), ABU6 = hex('A6A6A6')
  A.t(d.judul, KA, y + 6, { size: 20, bold: true, align: 'right' })
  A.t('No.Invoice', X(110), y + 14, { size: 9 }); A.tm(inv.nomor, X(132), y + 14, KA - X(132), { size: 9 })
  A.t('Tanggal', X(110), y + 19.5, { size: 9 }); A.t(inv.tanggal, X(132), y + 19.5, { size: 9 })
  A.t('Tagihan Untuk', KI + 6, y + 28, { size: 9.5 })
  A.tm(d.kepada, KI + 6, y + 34.5, 120, { size: 9.5, color: JINGGA })
  A.garis(KI + 6, y + 35.3, KI + 6 + Math.min(120, A.lebar(d.kepada, 9.5)), y + 35.3, JINGGA, 0.2)
  y += 42
  const x = [KI, X(28), X(90), X(103), X(140), KA]
  A.kotak(KI, y, LB, 9, { isi: KUNING })
  ;['Produk', 'Deskripsi', 'Qty', 'Price (Rp)', 'Total (Rp)'].forEach((s, i) => A.t(s, (x[i] + x[i + 1]) / 2, y + 5.8, { size: 9, bold: true, align: 'center' }))
  const prod = A.pecah(d.uraian[0] || '', x[1] - x[0] - 4, 8.5).slice(0, 4)
  const desk = uraianSel(A, { uraian: d.uraian.slice(1) }, x[2] - x[1] - 4, 8.5, 6)
  const h = Math.max(20, Math.max(prod.length, desk.length) * 4.4 + 8)
  A.kotak(KI, y + 9, LB, h, { isi: ABU5 })
  for (let i = 1; i < 5; i++) A.garis(x[i], y + 9, x[i], y + 9 + h, PUTIH, 0.5)
  const yTengah = y + 9 + h / 2 - (prod.length - 1) * 2.2 + 1
  prod.forEach((s, i) => A.t(s, (x[0] + x[1]) / 2, yTengah + i * 4.4, { size: 8.5, align: 'center' }))
  desk.forEach((s, i) => A.t(s, x[1] + 2, y + 14 + i * 4.4, { size: 8.5 }))
  const yNilai = y + 9 + h - 5
  A.t(String(inv.pax), (x[2] + x[3]) / 2, yNilai, { size: 8.5, align: 'center' })
  A.t('Rp' + angka(inv.harga), x[4] - 1.5, yNilai, { size: 8.5, align: 'right' }); A.t('Rp' + angka(inv.subtotal), KA - 1.5, yNilai, { size: 8.5, align: 'right' })
  y += 9 + h + 4
  // Ringkasan: label rata kanan, nilai dalam kotak kuning di kanan.
  const ring = [...(inv.diskon ? [['Subtotal', rp(inv.subtotal)], ['Diskon', '(' + rp(inv.diskon) + ')']] : []), ['Total Tagihan', 'Rp' + angka(inv.total)], ['Terbayar', 'Rp' + angka(d.bayar)]]
  ring.forEach(([l, v], i) => {
    const y1 = y + i * 6, akhir = i === ring.length - 1
    A.kotak(x[3], y1, KA - x[3], 5.5, { isi: KUNING })
    A.t(l, x[3] - 1, y1 + 4.2, { size: 9.5, bold: true, align: 'right' }); A.t(v, KA - 1.5, y1 + 4.2, { size: akhir ? 8 : 9.5, bold: true, align: 'right', color: akhir ? MERAH : TINTA })
  })
  y += ring.length * 6 + 1
  // Sesudah riwayat: kotak rekening, pita Sisa Tagihan, Terima Kasih dan nama.
  const sesudah = 3 + (d.rek.length ? 8 + d.rek.length * 4.4 : 0) + 13 + (d.hormat ? 16 + (d.jabatan ? 4.5 : 0) : 2)
  y = riwayat(A, d.note, x[3] + 1.5, KA - x[3] - 3, y - 2, bawah - y - sesudah, (b, i, x0, y1, hh, w) => {
    A.tm(`${b.tanggal}${b.bank ? ' ' + b.bank : ''}`, x0, y1, w - A.lebar('Rp' + angka(b.nominal), hh) - 2, { size: hh, color: ABU })
    A.t('Rp' + angka(b.nominal), x0 + w, y1, { size: hh, align: 'right', color: ABU })
  }) + 3
  // Kotak rekening (kepala putih, isi kuning), lalu pita abu Sisa Tagihan di sebelah kanannya.
  const wK = X(78) - KI
  if (d.rek.length) {
    A.kotak(KI, y, wK, 6, { garis: TINTA, tebal: 0.2 }); A.t('Mohon Pembayaran ditransfer ke rekening kami:', KI + 2, y + 4.2, { size: 7.5 })
    A.kotak(KI, y + 6, wK, 2 + d.rek.length * 4.4, { isi: KUNING, garis: TINTA, tebal: 0.2 })
    d.rek.forEach((r, i) => A.tm(r, KI + 2, y + 10 + i * 4.4, wK - 4, { size: 7.5 }))
    y += 8 + d.rek.length * 4.4
  }
  putus(doc, true); A.kotak(KI, y, wK, 5.5, { garis: TITIK, tebal: 0.2 }); putus(doc, false)
  A.kotak(KI + wK, y, X(150) - KI - wK, 5.5, { isi: ABU6 })
  A.t('Sisa Tagihan', KI + wK + 0.5, y + 4.2, { size: 9 }); A.t('Rp' + angka(d.sisa), X(150) - 0.5, y + 4.2, { size: 9, align: 'right' })
  y += 13
  A.t('Terima Kasih,', KI + 6, y, { size: 9.5 })
  if (d.hormat) { A.t(d.hormat, KI + 6, y + 14, { size: 8, bold: true }); jabatanDi(A, d, KI + 6, y + 18.5, 'left', 8) }
}

// 36. INVOICE kecil di kiri atas, kotak bertitik berisi Inv. No dan Date (serif), BILL TO dan nama tebal, tabel
// bergaris penuh berkepala abu (No., DESCRIPTION, AMOUNT) dengan TOTAL/PAYMENT/BILL merah di dalam tabel, Note berisi
// riwayat, lalu kotak ACCOUNT BANK.
function c36(doc, inv, isian, y, bawah, ctx) {
  const A = alat(doc, ctx, 'times'), H = alat(doc, ctx, 'helvetica'), d = data(inv, isian), { KI, KA, LB } = A, X = skala(A)
  const ABU6 = hex('E0E0E0'), MERAH = hex('FF0000')
  H.t(d.judul, KI, y + 3, { size: 9 })
  putus(doc, true); A.kotak(KI, y + 4.5, 54, 15, { garis: TITIK, tebal: 0.2 }); putus(doc, false)
  A.t('Inv. No', KI + 2, y + 10, { size: 9 }); A.t(':', KI + 20, y + 10, { size: 9 }); A.tm(inv.nomor, KI + 52, y + 10, 28, { size: 9, align: 'right' })
  A.t('Date', KI + 4, y + 16, { size: 9 }); A.t(':', KI + 20, y + 16, { size: 9 }); A.t(inv.tanggal, KI + 52, y + 16, { size: 9, align: 'right' })
  H.t('BILL TO', KI + 6, y + 26, { size: 10.5, bold: true }); H.tm(d.kepada, KI + 6, y + 35, LB - 12, { size: 10.5, bold: true })
  y += 41
  const xN = X(10), xA = X(129)
  A.kotak(KI, y, LB, 5.5, { isi: ABU6 })
  H.t('No.', (KI + xN) / 2, y + 3.9, { size: 7.5, bold: true, align: 'center' }); H.t('DESCRIPTION', (xN + xA) / 2, y + 3.9, { size: 7.5, bold: true, align: 'center' }); H.t('AMOUNT', (xA + KA) / 2, y + 3.9, { size: 7.5, bold: true, align: 'center' })
  const ur = uraianSel(A, d, xA - xN - 6, 9.5, 10)
  const baris = [ur[0] || '', '', `${inv.pax} Pack x Rp. ${angka(inv.harga)}`, ...(ur.length > 1 ? ['', ...ur.slice(1)] : [])]
  const hB = baris.length * 4.6 + 5
  A.t('1', (KI + xN) / 2, y + 10, { size: 9.5, align: 'center' })
  baris.forEach((s, i) => A.t(s, xN + 2, y + 10 + i * 4.6, { size: 9.5 }))
  A.t('Rp ' + angka(inv.subtotal), KA - 2, y + 5.5 + hB / 2 + 1.5, { size: 9.5, align: 'right' })
  let yy = y + 5.5 + hB
  const ring = [['TOTAL', angka(inv.subtotal)], ...(inv.diskon ? [['DISKON', '-' + angka(inv.diskon)]] : []), ['PAYMENT', '-' + angka(d.bayar)], ['BILL', d.sisa ? angka(d.sisa) : '-']]
  ring.forEach(([l, v], i) => {
    const akhir = i === ring.length - 1
    if (akhir) A.kotak(KI, yy, LB, 5.5, { isi: ABU6 })
    A.garis(KI, yy, KA, yy)
    H.t(l, xA - 2, yy + 3.9, { size: 7.5, bold: true, align: 'right', color: akhir ? MERAH : TINTA })
    A.t(v, akhir && !d.sisa ? (xA + KA) / 2 : KA - 2, yy + 4, { size: 9.5, bold: true, align: akhir && !d.sisa ? 'center' : 'right', color: akhir ? MERAH : TINTA })
    yy += 5.5
  })
  A.kotak(KI, y, LB, yy - y, { garis: TINTA, tebal: 0.3 }); A.garis(KI, y + 5.5, KA, y + 5.5)
  A.garis(xN, y, xN, y + 5.5 + hB); A.garis(xA, y, xA, yy)
  y = yy + 4.5
  H.t('Note :' + (d.note.length ? '' : '    -'), X(38), y, { size: 9.5 })
  // Sesudah riwayat: kotak ACCOUNT BANK (Hormat kami di sebelah kanannya).
  const sesudah = 3 + Math.max(d.rek.length ? 9 + d.rek.length * 4.4 : 0, d.hormat ? 27 : 0)
  y = riwayat(A, d.note, X(52), 90, y - 4.5, bawah - y + 4.5 - sesudah, (b, i, x0, y1, hh, w) => {
    A.t(`${b.tanggal}${b.bank ? ' - ' + b.bank : ''}`, x0, y1, { size: hh }); A.t('Rp ' + angka(b.nominal), x0 + w, y1, { size: hh, align: 'right' })
  }) + 2.5
  if (d.rek.length) {
    const wK = X(88) - KI
    A.kotak(KI, y, wK, 6 + 2 + d.rek.length * 4.4, { garis: TINTA, tebal: 0.5 }); A.garis(KI, y + 6, KI + wK, y + 6, TINTA, 0.5)
    H.t('ACCOUNT BANK', KI + wK / 2, y + 4.2, { size: 7, bold: true, align: 'center' })
    d.rek.forEach((r, i) => H.tm(r, KI + 1.5, y + 10.5 + i * 4.4, wK - 3, { size: 7, bold: true }))
  }
  hormatDi(H, d, KA, y + 4, 'right', { size: 9.5 })
}

// 37 dan 43. TAGIHAN dan nama di kiri atas, label TANGGAL FAKTUR # rata kanan, INVOICE biru, kotak kecil berisi
// tanggal dan nomor rata kanan, tabel bergaris berkepala biru tua (KETERANGAN, HARGA SATUAN, QTY, JUMLAH) dengan
// uraian huruf besar. 37: ringkasan berkotak di kanan dan rekening biasa; 43: total berlatar gelap lalu kotak
// bertitik "Dear Customer" berisi riwayat, sisa, dan rekening.
function faktur(doc, inv, isian, y, bawah, ctx, gelap) {
  const A = alat(doc, ctx, 'helvetica'), d = data(inv, isian), { KI, KA, LB } = A, X = skala(A)
  const BIRU = hex(gelap ? '17365D' : '335A8C'), BIRU_TEKS = hex('2E74B5')
  A.t('TAGIHAN', KI + 2, y + 3, { size: 9 }); A.tm(d.kepada, KI + 2, y + 8.5, 110, { size: 9 })
  A.t('TANGGAL FAKTUR #', KA, y + 16, { size: 9, align: 'right' })
  // Jatuh tempo (isian tambahan): label di bawah TANGGAL FAKTUR #, tanggalnya di kotak ketiga.
  if (d.tempo) A.t('JATUH TEMPO', KA, y + 20.5, { size: 9, align: 'right' })
  A.t(d.judul, KI, y + 20, { size: 9.5, color: BIRU_TEKS })
  const wK = X(48) - KI, kotak = [inv.tanggal, inv.nomor, ...(d.tempo ? [d.tempo] : [])]
  kotak.forEach((s, i) => { A.kotak(KI, y + 24 + i * 5.5, wK, 5.5, { garis: TINTA, tebal: 0.2 }); A.tm(s, KI + wK - 1, y + 28 + i * 5.5, wK - 2, { size: 8, align: 'right' }) })
  y += 40 + (kotak.length - 2) * 5.5
  const x = [KI, X(96), X(126), X(140), KA]
  A.kotak(KI, y, LB, 10, { isi: BIRU })
  A.t('KETERANGAN', (x[0] + x[1]) / 2, y + 6.3, { size: 10, bold: true, color: PUTIH, align: 'center' })
  A.t('HARGA', (x[1] + x[2]) / 2, y + 4.3, { size: 9, bold: true, color: PUTIH, align: 'center' }); A.t('SATUAN (Rp.)', (x[1] + x[2]) / 2, y + 8.3, { size: 9, bold: true, color: PUTIH, align: 'center' })
  A.t('QTY', (x[2] + x[3]) / 2, y + 6.3, { size: 9, bold: true, color: PUTIH, align: 'center' }); A.t('JUMLAH (Rp.)', (x[3] + x[4]) / 2, y + 6.3, { size: 9, bold: true, color: PUTIH, align: 'center' })
  const up = a => a.map(u => u.toUpperCase())
  const ur = uraianSel(A, { ...d, uraian: up(d.uraian), termasuk: up(d.termasuk), tidakTermasuk: up(d.tidakTermasuk) }, x[1] - KI - 8, 7.5, 8).map(s => s.toUpperCase())
  ur.forEach((s, i) => A.t(s, KI + 3, y + 15 + i * 5, { size: 7.5 }))
  const yN = y + 15 + Math.min(1, Math.max(0, ur.length - 1)) * 5
  A.t(angka(inv.harga) + ',00', (x[1] + x[2]) / 2, yN, { size: 7.5, align: 'center' }); A.t(String(inv.pax), (x[2] + x[3]) / 2, yN, { size: 7.5, align: 'center' })
  A.t(angka(inv.subtotal) + ',00', KA - 1.5, yN, { size: 7.5, align: 'right' })
  const h = Math.max(2, ur.length) * 5 + 6
  A.kotak(KI, y, LB, 10 + h, { garis: TINTA, tebal: 0.25 }); for (let i = 1; i < 4; i++) A.garis(x[i], y, x[i], y + 10 + h, TINTA, 0.25)
  y += 10 + h + 4
  if (!gelap) {
    // Ringkasan berkotak di kanan, baris terakhir berlatar biru.
    const ring = [['SUBTOTAL', inv.subtotal], ...(inv.diskon ? [['DISKON', -inv.diskon]] : []), ['TOTAL', inv.total], ['PEMBAYARAN', d.bayar], ['SISA TAGIHAN', d.sisa]]
    ring.forEach(([l, v], i) => {
      const y1 = y + i * 6, akhir = i === ring.length - 1
      A.kotak(x[1], y1, KA - x[1], 6, { isi: akhir ? BIRU : null, garis: TINTA, tebal: 0.25 }); A.garis(x[3], y1, x[3], y1 + 6, TINTA, 0.25)
      A.t(l, x[1] + 2, y1 + 4.2, { size: 8, bold: true, color: akhir ? PUTIH : TINTA })
      A.t((v < 0 ? '(' + angka(-v) + ',00)' : angka(v) + ',00'), KA - 1.5, y1 + 4.2, { size: 8, bold: akhir, color: akhir ? PUTIH : TINTA, align: 'right' })
    })
    y += ring.length * 6 + 7
    // Sesudah riwayat: rekening di kiri, Hormat kami di kanan.
    const sesudah = 4 + Math.max(d.rek.length ? 5 + d.rek.length * 4.6 : 0, d.hormat ? 23 : 0)
    if (d.note.length) {
      A.t('RIWAYAT PEMBAYARAN', KI, y, { size: 8.5, bold: true, color: BIRU })
      y = riwayat(A, d.note, KI, LB * 0.6, y, bawah - y - sesudah, (b, i, x0, y1, hh, w) => {
        A.t(`${i + 1}. ${b.tanggal}${b.bank ? ' ' + b.bank : ''}`, x0, y1, { size: hh }); A.t(angka(b.nominal) + ',00', x0 + w, y1, { size: hh, align: 'right' })
      }) + 4
    }
    rekeningDi(A, d, KI, y, { judul: 'Pembayaran dapat ditransfer ke rekening berikut :', size: 8.5, tebalIsi: true })
    hormatDi(A, d, KA, y, 'right', { size: 9 })
    return
  }
  // Total berlatar gelap, lalu kotak bertitik berisi riwayat, sisa, dan rekening.
  const sTot = angka(inv.total) + ',00', wT = A.lebar(sTot, 8.5, true) + 2
  A.kotak(KI, y, wT, 5.5, { isi: BIRU }); A.t(sTot, KI + 1, y + 4, { size: 8.5, bold: true, color: PUTIH })
  if (inv.diskon) A.t(`Subtotal ${angka(inv.subtotal)},00 dikurangi diskon ${angka(inv.diskon)},00`, KI + wT + 3, y + 4, { size: 7.5, color: ABU })
  y += 6.5
  const yKotak = y
  A.t('Dear Customer :', KI + 2, y + 4.5, { size: 7.5 })
  y += 10
  // Sesudah riwayat: sisa, rekening, tepi kotak, Hormat kami.
  const sesudah = 2 + 8 + (d.rek.length ? 6 + d.rek.length * 4.6 : 0) + 1 + (d.hormat ? 31 : 0)
  if (d.note.length) {
    A.t('Pembayaran yang sudah diterima :', KI + 2, y, { size: 7.5 })
    y = riwayat(A, d.note, KI + 4, LB * 0.55, y, bawah - y - sesudah, (b, i, x0, y1, hh, w) => {
      A.t(`${i + 1}. ${b.tanggal}${b.bank ? ' ' + b.bank : ''}`, x0, y1, { size: hh }); A.t('Rp ' + angka(b.nominal) + ',00', x0 + w, y1, { size: hh, align: 'right' })
    }) + 2
  }
  A.t('Sisa tagihan : Rp ' + angka(d.sisa) + ',00', KI + 2, y + 2, { size: 8.5, bold: true })
  y += 8
  if (d.rek.length) {
    A.tm('Pembayaran dapat dibayarkan bertahap, cash ke kantor kami ataupun ditransfer ke rekening berikut :', KI + 2, y, LB - 4, { size: 7.5 })
    d.rek.forEach((r, i) => A.tm(r, KI + 2, y + 6 + i * 4.6, LB - 4, { size: 9, bold: i === 0 }))
    y += 6 + d.rek.length * 4.6
  }
  putus(doc, true); A.kotak(KI, yKotak, LB, y - yKotak - 2, { garis: TITIK, tebal: 0.2 }); putus(doc, false)
  hormatDi(A, d, KA, y + 5, 'right', { size: 9 })
}
const c37 = (doc, inv, isian, y, bawah, ctx) => faktur(doc, inv, isian, y, bawah, ctx, false)
const c43 = (doc, inv, isian, y, bawah, ctx) => faktur(doc, inv, isian, y, bawah, ctx, true)

// 38. Tagihan Kepada / Invoice / Inv. Date bertitik dua di kiri atas, kepala kolom kecil dalam sel bertitik (ITEM,
// TOTAL PAX, PRICE, TOTAL BILL), uraian dengan baris rincian miring, angka berpemisah koma, SUB TOTAL / TOTAL PAYMENT /
// TOTAL BILL tebal, garis jingga selebar halaman, lalu Payment Info.
function c38(doc, inv, isian, y, bawah, ctx) {
  const A = alat(doc, ctx, 'helvetica'), d = data(inv, isian), { KI, KA, LB } = A, X = skala(A)
  const JINGGA = hex('F4B183')
  const x0 = KI + 5
  A.t('Tagihan Kepada', x0, y + 3, { size: 9.5 }); A.tm(': ' + d.kepada, x0 + 32, y + 3, LB - 37, { size: 9.5 })
  A.t('Invoice', x0, y + 7.5, { size: 9.5 }); A.t(': ' + inv.nomor, x0 + 18, y + 7.5, { size: 9.5 })
  A.t('Inv. Date', x0, y + 12, { size: 9.5 }); A.t(': ' + inv.tanggal, x0 + 21, y + 12, { size: 9.5 })
  y += 14
  const sel = [['ITEM', 8], ['TOTAL PAX', 18], ['PRICE', 9], ['TOTAL BILL', 27]]
  let xs = KI
  putus(doc, true)
  sel.forEach(([s, w], i) => { A.kotak(xs, y, w, 6, { garis: TITIK, tebal: 0.2 }); A.t(s, i === 3 ? xs + w - 0.5 : xs + 0.5, y + 4.2, { size: 7.5, bold: true, align: i === 3 ? 'right' : 'left' }); xs += w })
  putus(doc, false)
  y += 15
  const ur = uraianSel(A, d, LB - 10, 9.5, 9)
  ur.forEach((s, i) => A.t(s, x0, y + i * 4.5 + (i ? 2 : 0), { size: 9.5, italic: i > 0 }))
  y += ur.length * 4.5 + 9
  A.t(String(inv.pax), x0, y, { size: 9.5 }); A.t(koma(inv.harga), x0 + 12, y, { size: 9.5 }); A.t(koma(inv.subtotal), x0 + 45, y, { size: 9.5 })
  y += 12
  // Ringkasan tebal kecil; riwayat di antara TOTAL PAYMENT dan TOTAL BILL.
  const xL = X(28), xV = X(66)
  const ring = [['SUB TOTAL', inv.subtotal], ...(inv.diskon ? [['DISCOUNT', inv.diskon], ['TOTAL', inv.total]] : []), ['TOTAL PAYMENT', d.bayar]]
  ring.forEach(([l, v], i) => { A.t(l, xL, y + i * 7, { size: 7.5, bold: true }); A.t(koma(v), xV, y + i * 7, { size: 7.5, bold: true, align: 'right' }) })
  y += (ring.length - 1) * 7 + 1
  // Sesudah riwayat: TOTAL BILL, garis jingga, Payment Info / Hormat kami.
  const sesudah = 5 + 7 + 10 + Math.max(d.rek.length ? 5 + d.rek.length * 4.6 : 0, d.hormat ? 23 : 0)
  y = riwayat(A, d.note, xL + 4, X(100) - xL - 4, y, bawah - y - sesudah, (b, i, xx, y1, hh, w) => {
    A.tm(`${b.tanggal}${b.bank ? ' ' + b.bank : ''}`, xx, y1, w - A.lebar(koma(b.nominal), hh) - 3, { size: hh }); A.t(koma(b.nominal), xx + w, y1, { size: hh, align: 'right' })
  }) + 5
  A.t('TOTAL BILL', xL, y, { size: 7.5, bold: true }); A.t(koma(d.sisa), xV, y, { size: 7.5, bold: true, align: 'right' })
  y += 7
  A.garis(KI, y, KA - 3, y, JINGGA, 0.5)
  y += 10
  rekeningDi(A, d, x0, y, { judul: 'Payment Info :', size: 8 })
  hormatDi(A, d, KA, y, 'right', { size: 9 })
}

// 39. Judul kecil biru dan #nomor besar di kiri atas, Tanggal tebal rata kanan, nama, tabel bergaris berkepala biru
// tua dengan isi abu (DESKRIPSI, KUANTITAS, PRICE, JUMLAH), Subtotal dan Payment di tengah, Account Bank tebal di kiri,
// Dengan Hormat di kanan.
function c39(doc, inv, isian, y, bawah, ctx) {
  const A = alat(doc, ctx, 'helvetica'), S = alat(doc, ctx, 'times'), d = data(inv, isian), { KI, KA, LB } = A, X = skala(A)
  const BIRU = hex('1B3A5C'), BIRU_TEKS = hex('1F4E79'), ABU7 = hex('DCDCDC')
  A.t(d.judul, KI, y + 3, { size: 9, color: BIRU_TEKS })
  A.tm('#' + inv.nomor, KI, y + 9, 100, { size: 12, color: BIRU_TEKS })
  A.t('Tanggal :', KA - 22, y + 21, { size: 8.5, bold: true, align: 'right' }); A.t(inv.tanggal, KA, y + 21, { size: 8.5, bold: true, align: 'right' })
  if (d.tempo) { A.t('Tgl. Jatuh Tempo :', KA - 22, y + 25.5, { size: 8.5, bold: true, align: 'right' }); A.t(d.tempo, KA, y + 25.5, { size: 8.5, bold: true, align: 'right' }) }
  A.tm(d.kepada, KI + 3, y + 33, LB - 6, { size: 9.5 })
  y += 41
  const x = [KI, X(104), X(124), X(150), KA]
  A.kotak(KI, y, LB, 5, { isi: BIRU })
  A.t('DESKRIPSI', KI + 2.5, y + 3.6, { size: 7, bold: true, color: PUTIH }); A.t('KUANTITAS', (x[1] + x[2]) / 2, y + 3.6, { size: 7, bold: true, color: PUTIH, align: 'center' })
  A.t('PRICE', x[3] - 1.5, y + 3.6, { size: 7, bold: true, color: PUTIH, align: 'right' }); A.t('JUMLAH', KA - 1.5, y + 3.6, { size: 7, bold: true, color: PUTIH, align: 'right' })
  const ur = uraianSel(A, d, x[1] - KI - 5, 8, 10)
  const h = Math.max(16, ur.length * 4.4 + 6)
  A.kotak(KI, y + 5, LB, h, { isi: ABU7 })
  ur.forEach((s, i) => i === 0 ? S.tm(s.toUpperCase(), KI + 2.5, y + 9.5, x[1] - KI - 4, { size: 9 }) : A.t(s, KI + 1.5, y + 9.5 + i * 4.4, { size: 8, italic: i === 1 }))
  S.t(String(inv.pax), (x[1] + x[2]) / 2, y + 9.5, { size: 9, align: 'center' })
  S.t('Rp ' + angka(inv.harga), x[3] - 1, y + 9.5, { size: 9, align: 'right' }); S.t('Rp ' + angka(inv.subtotal), KA - 1, y + 9.5, { size: 9, align: 'right' })
  A.kotak(KI, y, LB, 5 + h, { garis: TINTA, tebal: 0.3 }); for (let i = 1; i < 4; i++) A.garis(x[i], y, x[i], y + 5 + h, TINTA, 0.3)
  y += 5 + h + 8
  // Ringkasan di tengah halaman: Subtotal, Diskon, Payment (dengan riwayat), Sisa.
  const xL = X(98), xV = X(118)
  const ring = [['Subtotal', inv.subtotal], ...(inv.diskon ? [['Diskon', inv.diskon], ['Total', inv.total]] : [])]
  ring.forEach(([l, v], i) => { A.t(l, xL, y + i * 6, { size: 9.5 }); A.t('Rp ' + angka(v), xV, y + i * 6, { size: 9.5 }) })
  y += ring.length * 6 + 3
  A.t('Payment', X(49), y, { size: 9.5 }); A.t('Rp ' + angka(d.bayar), X(69), y, { size: 9.5 })
  // Sesudah riwayat: Sisa, Account Bank di kiri, Dengan Hormat di kanan.
  const sesudah = 4 + 9 + Math.max(d.rek.length ? 5 + d.rek.length * 4.3 : 0, d.hormat ? 27 : 0)
  y = riwayat(A, d.note, X(49), xV + 40 - X(49), y, bawah - y - sesudah, (b, i, xx, y1, hh, w) => {
    A.t(`${b.tanggal}${b.bank ? ' ' + b.bank : ''}`, xx + 3, y1, { size: hh, color: ABU }); A.t('Rp ' + angka(b.nominal), xx + w, y1, { size: hh, color: ABU, align: 'right' })
  }) + 4
  A.t('Sisa', xL, y, { size: 9.5, bold: true }); A.t('Rp ' + angka(d.sisa), xV, y, { size: 9.5, bold: true })
  y += 9
  if (d.rek.length) { A.t('Account Bank:', KI, y, { size: 9, bold: true }); d.rek.forEach((r, i) => A.tm(r, KI, y + 4.3 + i * 4.3, X(100) - KI, { size: 9, bold: true })) }
  hormatDi(A, d, X(125), y + 4, 'center', { label: 'Dengan Hormat,', size: 9.5 })
}

// 40. BILL TO dan nama tebal, judul kecil di kiri, satu baris Invoice Date / Invoice Number berlabel tebal, kepala
// kolom tanpa garis (No. Description, Quantity, Unit Price, Amount IDR), uraian bernomor dengan rincian miring, angka
// gaya ".00", lalu SUBTOTAL / INVOICE TOTAL / TOTAL PAYMENT / AMOUNT DUE dengan kolom IDR.
function c40(doc, inv, isian, y, bawah, ctx) {
  const A = alat(doc, ctx, 'helvetica'), d = data(inv, isian), { KI, LB, KA } = A, X = skala(A)
  const x1 = KI + 10
  A.t('BILL TO', x1, y + 3, { size: 9.5, bold: true }); A.tm(d.kepada, x1, y + 7.5, LB - 10, { size: 9.5, bold: true })
  A.t(d.judul, KI, y + 14, { size: 9 })
  let xx = x1
  ;[['Invoice Date : ', true], [inv.tanggal + ' ', false], ['Invoice Number : ', true], [inv.nomor, false]].forEach(([s, b]) => { A.t(s, xx, y + 26, { size: 9.5, bold: b }); xx += A.lebar(s, 9.5, b) })
  y += 38
  const k = [X(14), X(44), X(63), X(85)]
  ;['No. Description', 'Quantity', 'Unit Price', 'Amount IDR'].forEach((s, i) => A.t(s, k[i], y, { size: 9 }))
  y += 9
  const ur = uraianSel(A, d, LB - 30, 8, 10)
  A.t('1.', X(21), y, { size: 8 })
  ur.forEach((s, i) => A.t(s, i === 0 ? X(31) : X(21), y + i * 4.3, { size: 8, italic: i > 1 }))
  y += ur.length * 4.3 + 9
  A.t(inv.pax + 'PAX', X(12), y, { size: 8 }); A.t(koma(inv.harga) + '.00', X(28), y, { size: 8 }); A.t(koma(inv.subtotal) + '.00', X(55), y, { size: 8 })
  y += 14
  // Ringkasan: label, IDR, nilai rata kanan; riwayat di bawah TOTAL PAYMENT.
  const xI = X(38), xV = X(81)
  const baris = (l, v, yy) => { A.t(l, KI + 1, yy, { size: 9 }); A.t('IDR', xI, yy, { size: 9 }); A.t(koma(v) + '.00', xV, yy, { size: 9, align: 'right' }) }
  const ring = [['SUBTOTAL', inv.subtotal], ...(inv.diskon ? [['DISCOUNT', inv.diskon]] : []), ['INVOICE TOTAL', inv.total], ['TOTAL PAYMENT', d.bayar]]
  ring.forEach(([l, v], i) => baris(l, v, y + i * 6.5))
  y += (ring.length - 1) * 6.5 + 1
  // Sesudah riwayat: AMOUNT DUE, lalu rekening di kiri dan Hormat kami di kanan.
  const sesudah = 5 + 12 + Math.max(d.rek.length ? 5 + d.rek.length * 4.6 : 0, d.hormat ? 23 : 0)
  y = riwayat(A, d.note, KI + 5, xV - KI - 5, y, bawah - y - sesudah, (b, i, x0, y1, hh, w) => {
    A.t(`${b.tanggal}${b.bank ? ' ' + b.bank : ''}`, x0, y1, { size: hh, color: ABU }); A.t(koma(b.nominal) + '.00', x0 + w, y1, { size: hh, color: ABU, align: 'right' })
  }) + 5
  baris('AMOUNT DUE', d.sisa, y)
  y += 12
  rekeningDi(A, d, KI + 4, y, { judul: 'Payment To :', size: 8.5 })
  hormatDi(A, d, KA, y, 'right', { size: 9 })
}

// 41. INVOICE dan Date tebal di kiri atas, Billing to di tengah, Invoice No., tabel bergaris berkepala biru muda
// (DESCRIPTION, FARE, PAX, TOTAL AMOUNT), baris TOTAL INVOICE, pita PAYMENT DETAIL, baris pembayaran dalam tabel, TOTAL
// PAYMENT dan TOTAL BILL PAYMENT biru, lalu DEPOSIT & FULLPAYMENT PAYABLE TO dan nama di kiri bawah.
function c41(doc, inv, isian, y, bawah, ctx) {
  const A = alat(doc, ctx, 'helvetica'), d = data(inv, isian), { KI, KA, LB } = A, X = skala(A)
  const BIRU = hex('9DC3E6')
  A.t(d.judul, KI, y + 3, { size: 9 }); A.t('Date : ' + inv.tanggal, KI + 1.5, y + 8, { size: 8.5, bold: true })
  A.tm('Billing to : ' + d.kepada, X(40), y + 24, KA - X(40), { size: 8.5, bold: true })
  A.t('Invoice No. : ' + inv.nomor, KI + 1.5, y + 33, { size: 8.5, bold: true })
  y += 38
  const x = [KI, X(92), X(120), X(135), X(145), KA]
  const sel = (y1, hh, isi) => { if (isi) A.kotak(KI, y1, LB, hh, { isi }); A.kotak(KI, y1, LB, hh, { garis: TINTA, tebal: 0.25 }) }
  sel(y, 5.5, BIRU)
  ;[['DESCRIPTION', 0, 1], ['FARE', 1, 2], ['PAX', 2, 3], ['TOTAL AMOUNT', 3, 5]].forEach(([s, a, b]) => A.t(s, (x[a] + x[b]) / 2, y + 3.9, { size: 8, bold: true, align: 'center' }))
  ;[1, 2, 3].forEach(i => A.garis(x[i], y, x[i], y + 5.5, TINTA, 0.25))
  const ur = uraianSel(A, { uraian: d.uraian.map(u => u.toUpperCase()) }, x[1] - KI - 8, 8, 8)
  const h = Math.max(26, ur.length * 4.4 + 10)
  ur.forEach((s, i) => A.t(s, KI + 4, y + 12 + i * 4.4, { size: 8, bold: true }))
  A.t('Rp', (x[1] + x[2]) / 2, y + 12, { size: 8, bold: true, align: 'center' }); A.t(angka(inv.harga), (x[1] + x[2]) / 2, y + 16.4, { size: 8, bold: true, align: 'center' })
  A.t(String(inv.pax), (x[2] + x[3]) / 2, y + 12, { size: 8, bold: true, align: 'center' })
  A.t('Rp', (x[3] + x[4]) / 2, y + 12, { size: 8, bold: true, align: 'center' }); A.t(angka(inv.subtotal), KA - 1.5, y + 12, { size: 8, bold: true, align: 'right' })
  sel(y + 5.5, h); for (let i = 1; i < 5; i++) A.garis(x[i], y + 5.5, x[i], y + 5.5 + h, TINTA, 0.25)
  y += 5.5 + h
  // Baris total di dalam tabel: label di tengah kolom kiri, Rp, nilai.
  const total = (l, v, isi) => {
    sel(y, 5, isi); A.garis(x[3], y, x[3], y + 5, TINTA, 0.25); A.garis(x[4], y, x[4], y + 5, TINTA, 0.25)
    A.t(l, (KI + x[3]) / 2, y + 3.6, { size: 8, bold: true, align: 'center' }); A.t('Rp', (x[3] + x[4]) / 2, y + 3.6, { size: 8, bold: true, align: 'center' }); A.t(v, KA - 1.5, y + 3.6, { size: 8, bold: true, align: 'right' })
    y += 5
  }
  if (inv.diskon) { total('SUBTOTAL', angka(inv.subtotal)); total('DISKON', '(' + angka(inv.diskon) + ')') }
  total('TOTAL INVOICE', angka(inv.total))
  sel(y, 5, BIRU); A.t('PAYMENT DETAIL', (KI + KA) / 2, y + 3.6, { size: 8, bold: true, align: 'center' })
  y += 5
  // Sesudah tabel pembayaran: dua baris total, rekening, Hormat kami.
  const sesudah = 10 + 4 + (d.rek.length ? 6 + d.rek.length * 4.4 : 0) + (d.hormat ? 21 + (d.jabatan ? 4.5 : 0) : 0)
  if (d.note.length) {
    const f = [x[1], x[3], x[4]].map(v => (v - KI) / LB)
    y = tabelNote(A, d, KI, LB, y, bawah - y - sesudah, f, (b, i, xs, y1, hh) => {
      A.tm('DEPOSIT ' + b.tanggal, xs[0] + 4, y1, xs[1] - xs[0] - 5, { size: hh, bold: true })
      A.tm(String(b.bank || 'TRANSFER').toUpperCase(), (xs[1] + xs[2]) / 2, y1, xs[2] - xs[1] - 2, { size: hh, bold: true, align: 'center' })
      A.t('Rp', (xs[2] + xs[3]) / 2, y1, { size: hh, bold: true, align: 'center' }); A.t(angka(b.nominal), xs[4] - 1.5, y1, { size: hh, bold: true, align: 'right' })
    }, { tebal: 0.25 })
  }
  total('TOTAL PAYMENT', angka(d.bayar))
  total('TOTAL BILL PAYMENT', angka(d.sisa), BIRU)
  y += 4
  if (d.rek.length) {
    A.t('DEPOSIT & FULLPAYMENT PAYABLE TO:', KI + 1.5, y, { size: 8.5 })
    d.rek.forEach((r, i) => A.tm(r, KI + 1.5, y + 4.4 + i * 4.4, LB - 3, { size: 8.5, bold: true }))
    y += 6 + d.rek.length * 4.4
  }
  if (d.hormat) { A.t('Hormat kami,', KI + 1.5, y + 2, { size: 8.5 }); A.t(d.hormat, KI + 1.5, y + 18, { size: 8.5, bold: true }); jabatanDi(A, d, KI + 1.5, y + 22.5, 'left', 8.5) }
}

// 42. Invoice kecil di kiri, Referensi dan Tanggal menjorok, Dari / Kepada berdampingan, tabel bergaris berkepala
// jingga muda (NO., DESCRIPTION, QTY, PRICE (IDR), TOTAL (IDR)) dengan kolom IDR, TOTAL INVOICE berkotak di kanan,
// tabel pembayaran berkepala sama (DP n – tanggal), TOTAL PAYEMENT dan TOTAL BILL miring, lalu Keterangan rekening.
function c42(doc, inv, isian, y, bawah, ctx) {
  const A = alat(doc, ctx, 'helvetica'), d = data(inv, isian), { KI, KA, LB } = A, X = skala(A)
  const PEACH = hex('F8CBAD')
  A.t(kapital(d.judul), KI, y + 3, { size: 9.5 })
  A.t('Referensi', X(14), y + 9, { size: 9.5 }); A.t(inv.nomor, X(37), y + 9, { size: 9.5 })
  A.t('Tanggal', X(14), y + 13.5, { size: 9.5 }); A.t(inv.tanggal, X(31), y + 13.5, { size: 9.5 })
  if (d.tempo) { A.t('Tanggal Jatuh Tempo', X(14), y + 18, { size: 9.5 }); A.t(d.tempo, X(14) + A.lebar('Tanggal Jatuh Tempo', 9.5) + 4, y + 18, { size: 9.5 }) }
  if (d.hormat) { A.t('Dari', X(3), y + 26, { size: 9.5 }); A.tm(d.hormat.toUpperCase(), X(3), y + 30.5, X(28) - X(3), { size: 7.5, bold: true }) }
  const xK = d.hormat ? X(31) : X(3)
  A.t('Kepada', xK, y + 26, { size: 9.5 }); A.tm(d.kepada, xK, y + 30.5, KA - xK, { size: 7.5, bold: true })
  y += 38
  const x = [KI, X(9), X(83), X(97), X(111), X(136), X(145), KA]
  const kepala = (y1, label) => {
    A.kotak(KI, y1, LB, 5, { isi: PEACH, garis: TINTA, tebal: 0.2 })
    label.forEach(([s, a, b]) => { A.t(s, (x[a] + x[b]) / 2, y1 + 3.6, { size: 7.5, bold: true, align: 'center' }); if (a) A.garis(x[a], y1, x[a], y1 + 5, TINTA, 0.2) })
  }
  kepala(y, [['NO.', 0, 1], ['DESCRIPTION', 1, 2], ['QTY', 2, 3], ['PRICE (IDR)', 3, 5], ['TOTAL (IDR)', 5, 7]])
  const ur = uraianSel(A, d, x[2] - x[1] - 4, 7.5, 8)
  const h = Math.max(20, ur.length * 4.2 + 8)
  A.t('1', (x[0] + x[1]) / 2, y + 9, { size: 7.5, align: 'center' })
  ur.forEach((s, i) => A.t(s, x[1] + 1.5, y + 9 + i * 4.2, { size: 7.5, bold: true }))
  A.t(String(inv.pax), (x[2] + x[3]) / 2, y + 9, { size: 7.5, align: 'center' })
  A.t('IDR', x[3] + 1.5, y + 9, { size: 7.5 }); A.t(angka(inv.harga) + ',00', x[5] - 1, y + 9, { size: 7.5, align: 'right' })
  A.t('IDR', x[5] + 1.5, y + 9, { size: 7.5 }); A.t(angka(inv.subtotal) + ',00', KA - 1, y + 9, { size: 7.5, align: 'right' })
  A.kotak(KI, y + 5, LB, h, { garis: TINTA, tebal: 0.2 }); [1, 2, 3, 4, 5, 6].forEach(i => A.garis(x[i], y + 5, x[i], y + 5 + h, TINTA, 0.2))
  y += 5 + h
  // Kotak total di kanan bawah tabel: label, IDR, nilai.
  const kotakTotal = (l, v, gaya = {}) => {
    const xa = X(106)
    A.kotak(xa, y, KA - xa, 5, { garis: TINTA, tebal: 0.2 }); A.garis(x[5], y, x[5], y + 5, TINTA, 0.2); A.garis(x[6], y, x[6], y + 5, TINTA, 0.2)
    A.tm(l, (xa + x[5]) / 2, y + 3.6, x[5] - xa - 2, { size: 7.5, align: 'center', ...gaya }); A.t('IDR', x[5] + 1.5, y + 3.6, { size: 7.5, ...gaya }); A.t(angka(v) + ',00', KA - 1, y + 3.6, { size: 7.5, align: 'right', ...gaya })
    y += 5
  }
  if (inv.diskon) { kotakTotal('SUBTOTAL', inv.subtotal, { bold: true }); kotakTotal('DISKON', inv.diskon, { bold: true }) }
  kotakTotal('TOTAL INVOICE', inv.total, { bold: true })
  y += 5
  // Sesudah tabel pembayaran: dua kotak total, Keterangan rekening, Hormat kami.
  const sesudah = 10 + 6 + (d.rek.length ? 10 + d.rek.length * 4.4 : 0) + (d.hormat ? 26 : 0)
  if (d.note.length) {
    // Kepala tabel pembayaran digambar per kolom riwayat (bila riwayat dibagi dua, kepalanya ikut dua).
    const f = [x[1], x[2], x[3], x[5], x[6]].map(v => (v - KI) / LB)
    const kepalaNote = (x0, w, y1) => {
      A.kotak(x0, y1, w, 5, { isi: PEACH, garis: TINTA, tebal: 0.2 })
      const xs = [x0, ...f.map(v => x0 + v * w), x0 + w]
      ;[['No', 0, 1], ['Description', 1, 2], ['Qty', 2, 3], ['Price (Rp)', 3, 4], ['Total (Rp)', 4, 6]].forEach(([s2, a, b]) => { A.tm(s2, (xs[a] + xs[b]) / 2, y1 + 3.6, xs[b] - xs[a] - 1, { size: 7.5, bold: true, align: 'center' }); if (a) A.garis(xs[a], y1, xs[a], y1 + 5, TINTA, 0.2) })
    }
    y = tabelNote(A, d, KI, LB, y + 5, bawah - y - 5 - sesudah, f, (b, i, xs, y1, hh) => {
      A.t(String(i + 1), (xs[0] + xs[1]) / 2, y1, { size: hh, align: 'center' })
      A.tm(`DP ${i + 1} – ${b.tanggal}${b.bank ? ' ' + b.bank : ''}`, (xs[1] + xs[2]) / 2, y1, xs[2] - xs[1] - 2, { size: hh, align: 'center' })
      A.t('IDR', xs[3] + 1, y1, { size: hh }); A.t('IDR', xs[5] + 1, y1, { size: hh })
      A.tm(angka(b.nominal) + ',00', xs[6] - 1, y1, xs[6] - xs[5] - A.lebar('IDR ', hh) - 2, { size: hh, align: 'right' })
    }, { kepala: kepalaNote, hKepala: 5 })
  }
  kotakTotal('TOTAL PAYEMENT', d.bayar)
  kotakTotal('TOTAL BILL', d.sisa, { bold: true, italic: true })
  y += 6
  if (d.rek.length) {
    A.t('Keterangan :', X(3), y, { size: 9 })
    A.t('Pembayaran dapat dilakukan dalam bentuk transfer melalui nomor rekening berikut ini :', X(3), y + 4.5, { size: 8.5 })
    d.rek.forEach((r, i) => A.tm(r, X(3), y + 9.5 + i * 4.4, LB - 6, { size: 7.5, bold: true }))
    y += 10 + d.rek.length * 4.4
  }
  hormatDi(A, d, KA, y + 2, 'right', { size: 9 })
}

// 44. Pita abu tua berisi judul besar putih, #nomor, TANGGAL dan tanggal rata kanan, TAGIHAN KEPADA, tabel bergaris
// berisi abu muda (NO, DESKRIPSI, HARGA SATUAN, QTY, TOTAL), POTONGAN HARGA dan PEMBAYARAN, kotak bertitik TOTAL
// INVOICE TAGIHAN, tabel DISETUJUI berkepala abu tua, lalu CATATAN berisi rekening.
function c44(doc, inv, isian, y, bawah, ctx) {
  const A = alat(doc, ctx, 'helvetica'), d = data(inv, isian), { KI, KA, LB } = A, X = skala(A)
  const GELAP = hex('434343'), MUDA = hex('EBEBEB')
  A.kotak(KI, y, LB, 15, { isi: GELAP })
  A.t(d.judul, KI + 3, y + 7.5, { size: 16, bold: true, color: PUTIH }); A.tm('#' + inv.nomor, KI + 3, y + 13, 100, { size: 7, bold: true, color: PUTIH })
  A.t('TANGGAL', KA - 1.5, y + 5, { size: 6.5, bold: true, color: PUTIH, align: 'right' }); A.t(String(inv.tanggal).toUpperCase(), KA - 1.5, y + 13, { size: 7.5, bold: true, color: PUTIH, align: 'right' })
  A.t('TAGIHAN KEPADA', KI + 2, y + 26, { size: 7.5 }); A.tm(d.kepada, X(32), y + 26, KA - X(32), { size: 7.5 })
  y += 36
  const x = [KI, X(10), X(89), X(126), X(141), KA]
  A.kotak(KI, y, LB, 7.5, { garis: TINTA, tebal: 0.2 })
  ;['NO', 'DESKRIPSI', 'HARGA SATUAN', 'QTY', 'TOTAL'].forEach((s, i) => A.t(s, i ? (x[i] + x[i + 1]) / 2 : KI + 1.5, y + 5.5, { size: 7.5, align: i ? 'center' : 'left' }))
  const ur = uraianSel(A, d, x[2] - x[1] - 4, 7.5, 8)
  const h = Math.max(12, ur.length * 4 + 5)
  A.kotak(KI, y + 7.5, LB, h, { isi: MUDA, garis: TINTA, tebal: 0.2 })
  ur.forEach((s, i) => A.t(s, (x[1] + x[2]) / 2, y + 12 + i * 4, { size: 7.5, align: 'center' }))
  const yb = y + 7.5 + h - 1.5
  A.t('1', KI + 1.5, yb, { size: 7.5 }); A.t('IDR ' + angka(inv.harga) + ',00', (x[2] + x[3]) / 2, yb, { size: 7.5, align: 'center' })
  A.t(inv.pax + ' PAX', (x[3] + x[4]) / 2, yb, { size: 7.5, align: 'center' }); A.t('IDR ' + angka(inv.subtotal) + ',00', (x[4] + x[5]) / 2, yb, { size: 7.5, align: 'center' })
  for (let i = 1; i < 5; i++) A.garis(x[i], y, x[i], y + 7.5 + h, TINTA, 0.2)
  y += 7.5 + h + 8
  A.t('POTONGAN HARGA', KI + 2, y, { size: 7.5 }); A.t('DISKON : ' + (inv.diskon ? 'IDR ' + angka(inv.diskon) + ',00' : 'IDR -'), X(37), y, { size: 7.5 })
  y += 9
  A.t('PEMBAYARAN', KI + 2, y, { size: 7.5 }); A.t('IDR ' + angka(d.bayar) + ',00', X(29), y, { size: 7.5 })
  // Sesudah riwayat: kotak TOTAL INVOICE TAGIHAN, tabel DISETUJUI, CATATAN.
  const sesudah = 4 + 19 + (d.hormat ? 20.5 : 0) + (d.rek.length ? 12 + d.rek.length * 4.2 : 0)
  y = riwayat(A, d.note, X(29), KA - X(29), y, bawah - y - sesudah, (b, i, xx, y1, hh, w) => {
    A.tm(`${b.tanggal}${b.bank ? ' ' + b.bank : ''}`, xx + 2, y1, w - A.lebar('IDR ' + angka(b.nominal) + ',00', hh) - 5, { size: hh, color: ABU }); A.t('IDR ' + angka(b.nominal) + ',00', xx + w, y1, { size: hh, color: ABU, align: 'right' })
  }) + 4
  const wK = X(74) - KI
  putus(doc, true); A.kotak(KI, y, wK, 7, { garis: TITIK, tebal: 0.2 }); putus(doc, false)
  A.t('TOTAL INVOICE TAGIHAN', KI + 2, y + 4.8, { size: 7.5, bold: true }); A.t('IDR ' + angka(d.sisa) + ',00', KI + wK - 1, y + 4.8, { size: 8, bold: true, align: 'right' })
  y += 19
  if (d.hormat) {
    A.kotak(KI, y, wK, 7.5, { isi: GELAP }); A.t('DISETUJUI', KI + wK / 2, y + 5, { size: 7.5, bold: true, color: PUTIH, align: 'center' })
    A.kotak(KI, y + 7.5, wK, 5.5, { garis: TINTA, tebal: 0.2 }); A.kotak(KI, y + 13, wK, 7.5, { garis: TINTA, tebal: 0.2 })
    jabatanDi(A, d, KI + wK / 2, y + 11.3, 'center', 7.5, { ganti: '', bold: true })
    A.tm(d.hormat.toUpperCase(), KI + wK / 2, y + 18, wK - 4, { size: 7.5, align: 'center' })
    y += 20.5
  }
  if (d.rek.length) {
    const hC = 12 + d.rek.length * 4.2
    putus(doc, true); A.kotak(KI, y, wK, hC, { garis: TITIK, tebal: 0.2 }); putus(doc, false)
    A.t('CATATAN:', KI + 2, y + 3.5, { size: 7.5 })
    A.t('PEMBAYARAN DAPAT MELALUI TRANSFER:', KI + 0.5, y + 10, { size: 7.5 })
    d.rek.forEach((r, i) => A.tm(r.toUpperCase(), KI + 0.5, y + 14.2 + i * 4.2, wK - 1, { size: 7.5 }))
  }
}

// 45. Kepada (nama serif tebal) dan Tanggal di kiri atas, judul merah serif besar, No:, tabel bergaris tebal (Item,
// Item Description, Qty, Unit Price, Amount), ringkasan kecil bersel titik (SubTotal, Discount, Pembayaran) dengan
// Keterangan di kanannya, Terbilang dalam kurung, lalu Kirim Ke Rekening dan Dibuat Oleh.
function c45(doc, inv, isian, y, bawah, ctx) {
  const A = alat(doc, ctx, 'helvetica'), S = alat(doc, ctx, 'times'), d = data(inv, isian), { KI, KA, LB } = A, X = skala(A)
  const MERAH = hex('FF0000'), NAVY = hex('1F2A44')
  A.t('Kepada', KI, y + 3, { size: 8.5 }); A.t(':', X(19), y + 3, { size: 8.5 }); S.tm(d.kepada, X(21), y + 3, LB - 25, { size: 11, bold: true, color: NAVY })
  // Alamat klien (isian tambahan) di antara Kepada dan Tanggal seperti contohnya; bagian bawahnya turun 6 mm.
  const tA = d.alamat ? 6 : 0
  if (d.alamat) { A.t('Alamat', KI, y + 9.5, { size: 8.5 }); A.tm(': ' + d.alamat, X(19), y + 9.5, LB - (X(19) - KI), { size: 8.5 }) }
  A.t('Tanggal', KI, y + 9.5 + tA, { size: 8.5 }); A.t(': ' + inv.tanggal, X(19), y + 9.5 + tA, { size: 8.5 })
  S.t(kapital(d.judul), KI, y + 24 + tA, { size: 28, bold: true, color: MERAH })
  A.t('No', KI, y + 30 + tA, { size: 8.5, bold: true }); A.t(': ' + inv.nomor, KI + A.lebar('No', 8.5, true), y + 30 + tA, { size: 8 })
  y += 37 + tA
  const x = [KI, X(17), X(103), X(124), X(148), KA]
  A.kotak(KI, y, LB, 6.5, { garis: TINTA, tebal: 0.5 })
  ;['Item', 'Item Description', 'Qty', 'Unit Price', 'Amount'].forEach((s, i) => A.t(s, i === 1 ? (x[1] + x[2]) / 2 : x[i] + 3, y + 4.7, { size: 10, bold: true, align: i === 1 ? 'center' : 'left' }))
  const ur = uraianSel(A, d, x[2] - x[1] - 4, 8.5, 8)
  const h = Math.max(14, ur.length * 4.6 + 4)
  ur.forEach((s, i) => A.t(s, x[1] + 1.5, y + 11 + i * 4.6, { size: 8.5 }))
  A.t('1', (x[0] + x[1]) / 2, y + 11, { size: 8.5, align: 'center' }); A.t(String(inv.pax), x[2] + 3, y + 11, { size: 8.5 })
  A.t(angka(inv.harga), x[3] + 3, y + 11, { size: 8.5 }); A.t(angka(inv.subtotal), x[4] + 3, y + 11, { size: 8.5 })
  A.kotak(KI, y + 6.5, LB, h, { garis: TINTA, tebal: 0.5 }); for (let i = 1; i < 5; i++) A.garis(x[i], y, x[i], y + 6.5 + h, TINTA, 0.5)
  y += 6.5 + h + 5
  // Ringkasan bersel titik di kiri, Keterangan (riwayat) di kanan.
  const wL = X(29) - KI, wV = X(50) - X(29)
  putus(doc, true)
  ;[['SubTotal', inv.subtotal], ['Discount', inv.diskon], ['Pembayaran', d.bayar]].forEach(([l, v], i) => {
    A.kotak(KI, y + i * 5.5, wL, 5.5, { garis: TITIK, tebal: 0.2 }); A.kotak(KI + wL, y + i * 5.5, wV, 5.5, { garis: TITIK, tebal: 0.2 })
    A.t(l, KI + 0.5, y + 4 + i * 5.5, { size: 8 }); A.tm(v ? angka(v) : '0', KI + wL + wV / 2, y + 4 + i * 5.5, wV - 1, { size: 8, align: 'center' })
  })
  putus(doc, false)
  const xR = X(54)
  A.t('Keterangan', xR + 1, y + 4, { size: 9.5, bold: true })
  // Sesudah riwayat: Terbilang dan total (24), Kirim Ke Rekening / Dibuat Oleh.
  const sesudah = 6 + 24 + Math.max(d.rek.length ? 5 + d.rek.length * 4.4 : 0, d.hormat ? 21 : 0)
  const yAkhir = riwayat(A, d.note, xR, KA - xR, y + 4.5, bawah - y - 4.5 - sesudah, (b, i, xx, y1, hh, w) => {
    A.t(`Pembayaran ${b.tanggal}${b.bank ? ' ' + b.bank : ''}`, xx, y1, { size: hh }); A.t(angka(b.nominal), xx + w, y1, { size: hh, align: 'right' })
  })
  y = Math.max(yAkhir, y + 16.5) + 6
  A.t('Terbilang', KI + 4, y, { size: 9.5, bold: true })
  A.tm('[ ' + d.terbilang.toUpperCase() + ' ]', KI + 1.5, y + 8, X(95) - KI, { size: 8.5 })
  A.t('Total Invoice', X(100), y + 8, { size: 8.5 }); A.t(angka(inv.total), X(125), y + 8, { size: 8.5, bold: true })
  A.t('Sisa Tagihan', X(100), y + 13, { size: 8.5 }); A.t(angka(d.sisa), X(125), y + 13, { size: 8.5, bold: true })
  y += 24
  if (d.rek.length) {
    A.t('Kirim Ke Rekening :', KI, y, { size: 9.5, bold: true })
    const wR = Math.min(LB * 0.55, Math.max(...d.rek.map(r => A.lebar(r, 8.5))) + 2)
    putus(doc, true); A.kotak(KI, y + 2, wR, 2 + d.rek.length * 4.4, { garis: TITIK, tebal: 0.2 }); putus(doc, false)
    d.rek.forEach((r, i) => A.tm(r, KI + 1, y + 6 + i * 4.4, wR - 2, { size: 8.5 }))
  }
  if (d.hormat) { A.t('Dibuat Oleh', X(120), y, { size: 9.5, bold: true }); A.tm(d.hormat, X(120), y + 20, KA - X(120), { size: 9, bold: true }) }
}

// 46. INVOICE besar di kiri, Name di kiri dan Date / Invoice di kanan, tabel bergaris tebal (DATE, DESCRIPTION, PAX,
// PRICE PER PAX, TOTAL) dengan baris Total Bill / Total Payment berlatar krem, terbilang miring dalam kotak titik,
// Hormat Kami, PAYMENT DETAILS bertitik, garis, lalu tabel DETAIL PAYMENT dengan TOTAL dan KEKURANGAN berlatar kuning.
function c46(doc, inv, isian, y, bawah, ctx) {
  const A = alat(doc, ctx, 'helvetica'), d = data(inv, isian), { KI, KA, LB } = A, X = skala(A)
  const KREM = hex('DDD9C3'), KUNING = hex('FFFF00')
  A.t(d.judul, KI, y + 5, { size: 15 })
  A.t('Name', KI + 2, y + 14, { size: 7.5 }); A.tm(': ' + d.kepada, X(28), y + 14, X(100) - X(28), { size: 8.5, bold: true })
  A.t('Date', X(102), y + 14, { size: 7.5 }); A.t(': ' + inv.tanggal, X(122), y + 14, { size: 7.5 })
  A.t('Invoice', X(102), y + 19, { size: 7.5 }); A.tm(': ' + inv.nomor, X(122), y + 19, KA - X(122), { size: 7.5 })
  y += 26
  const x = [KI, X(32), X(102), X(115), X(151), KA]
  ;['DATE', 'DESCRIPTION', 'PAX', 'PRICE PER PAX', 'TOTAL'].forEach((s, i) => A.t(s, (x[i] + x[i + 1]) / 2, y + 5.2, { size: 8.5, bold: i === 3, align: 'center' }))
  const ur = uraianSel(A, d, x[2] - x[1] - 4, 7.5, 6)
  const hB = [5, ...(ur.length > 1 ? [Math.max(9, (ur.length - 1) * 4 + 4)] : [])]
  let yy = y + 7.5
  A.t(inv.tanggal, (x[0] + x[1]) / 2, yy + 3.5, { size: 7.5, align: 'center' }); A.t(ur[0] || '', x[1] + 2, yy + 3.5, { size: 7.5 })
  A.t(String(inv.pax), (x[2] + x[3]) / 2, yy + 3.5, { size: 7.5, align: 'center' }); A.t('Rp' + angka(inv.harga), (x[3] + x[4]) / 2, yy + 3.5, { size: 7.5, align: 'center' }); A.t('Rp' + angka(inv.subtotal), x[4] + 1, yy + 3.5, { size: 7.5 })
  ur.slice(1).forEach((s, i) => A.t(s, x[1] + 2, yy + 9 + i * 4, { size: 7.5 }))
  yy += hB.reduce((a, b) => a + b, 0)
  // Baris ringkasan berlatar krem di dalam tabel.
  const ring = [...(inv.diskon ? [['Subtotal', inv.subtotal], ['Diskon', -inv.diskon]] : []), ['Total Bill', inv.total], ['Total Payment', d.bayar]]
  ring.forEach(([l, v], i) => {
    const y1 = yy + i * 5
    A.kotak(KI, y1, x[4] - KI, 5, { isi: KREM }); A.garis(KI, y1, KA, y1, TINTA, 0.3)
    A.t(l, (KI + x[4]) / 2, y1 + 3.7, { size: 8.5, bold: true, align: 'center' }); A.t(v < 0 ? '(Rp' + angka(-v) + ')' : v ? 'Rp' + angka(v) : 'Rp-', x[4] + 1, y1 + 3.7, { size: 8.5, bold: true })
  })
  const yT = yy + ring.length * 5
  A.kotak(KI, y, LB, yT - y, { garis: TINTA, tebal: 0.5 }); A.garis(KI, y + 7.5, KA, y + 7.5, TINTA, 0.5)
  let g = y + 7.5; hB.slice(0, -1).forEach(h => { g += h; A.garis(KI, g, KA, g, TINTA, 0.3) })
  for (let i = 1; i < 5; i++) A.garis(x[i], y, x[i], i === 4 ? yT : yy, TINTA, 0.3)
  y = yT + 1
  // Terbilang miring dalam kotak bertitik.
  const tb = A.pecah(d.terbilang.toUpperCase(), X(84) - KI - 4, 8.5, true).slice(0, 3)
  const hTb = Math.max(13, tb.length * 4.2 + 4)
  putus(doc, true); A.kotak(KI, y, X(84) - KI, hTb, { garis: TITIK, tebal: 0.2 }); putus(doc, false)
  tb.forEach((s, i) => A.t(s, KI + 1.5, y + 4.5 + i * 4.2, { size: 8.5, bold: true, italic: true }))
  y += hTb + 6
  A.t('Terbilang:', KI + 2, y, { size: 8.5 })
  y += 8
  if (d.hormat) { A.t('Hormat Kami,', X(46), y, { size: 8.5, align: 'center' }); A.tm(d.hormat.toUpperCase(), X(46), y + 4.5, 90, { size: 8.5, bold: true, align: 'center' }); y += 12 }
  if (d.rek.length) {
    const wR = Math.min(LB * 0.6, Math.max(A.lebar('PAYMENT DETAILS :', 8.5), ...d.rek.map((r, i) => A.lebar(r, 8.5, i === 0))) + 3)
    putus(doc, true); A.kotak(KI, y, wR, 4 + (d.rek.length + 1) * 4.6, { garis: TITIK, tebal: 0.2 }); putus(doc, false)
    A.t('PAYMENT DETAILS :', KI + 1, y + 4, { size: 8 })
    d.rek.forEach((r, i) => { A.tm(r, KI + 1, y + 8.6 + i * 4.6, wR - 2, { size: 8.5, bold: i === 0 }); if (i === 0) A.garis(KI + 1, y + 9.2, KI + 1 + Math.min(wR - 2, A.lebar(r, 8.5, true)), y + 9.2, TINTA, 0.3) })
    y += 4 + (d.rek.length + 1) * 4.6
  }
  y += 6
  A.garis(KI, y, KA, y, TINTA, 0.3)
  y += 8
  // DETAIL PAYMENT: tabel NO / TANGGAL / URAIAN / NILAI, lalu TOTAL dan KEKURANGAN berlatar kuning (10 mm).
  const wT = X(119) - KI, f = [X(9), X(27), X(79)].map(v => (v - KI) / wT)
  A.t('DETAIL PAYMENT', X(20), y - 1, { size: 8.5, bold: true })
  // Kepala tabel per kolom riwayat.
  const kepalaNote = (x0, w, y1) => {
    A.kotak(x0, y1, w, 5, { garis: TINTA, tebal: 0.3 })
    ;['NO', 'TANGGAL', 'URAIAN', 'NILAI'].forEach((s, i) => { const a = x0 + (i ? f[i - 1] : 0) * w, b = x0 + (i < 3 ? f[i] : 1) * w; A.tm(s, (a + b) / 2, y1 + 3.6, b - a - 1, { size: 8, bold: true, align: 'center' }); if (i) A.garis(a, y1, a, y1 + 5, TINTA, 0.3) })
  }
  if (!d.note.length) { kepalaNote(KI, wT, y); y += 5 }
  else y = tabelNote(A, d, KI, wT, y + 5, bawah - y - 5 - 11, f, (b, i, xs, y1, hh) => {
    A.t(String(i + 1), (xs[0] + xs[1]) / 2, y1, { size: hh, align: 'center' }); A.tm(b.tanggal, (xs[1] + xs[2]) / 2, y1, xs[2] - xs[1] - 1, { size: hh, align: 'center' })
    A.tm('Pembayaran - ' + (b.bank || 'Transfer'), (xs[2] + xs[3]) / 2, y1, xs[3] - xs[2] - 2, { size: hh, align: 'center' }); A.t('Rp' + angka(b.nominal), xs[3] + 1, y1, { size: hh })
  }, { tebal: 0.3, kepala: kepalaNote, hKepala: 5 })
  ;[['TOTAL', 'Rp' + angka(d.bayar)], ['KEKURANGAN', d.sisa ? 'Rp' + angka(d.sisa) : '-']].forEach(([l, v], i) => {
    const y1 = y + i * 5, xN = KI + f[2] * wT
    A.kotak(KI, y1, wT, 5, { isi: KUNING, garis: TINTA, tebal: 0.3 }); A.garis(xN, y1, xN, y1 + 5, TINTA, 0.3)
    A.t(l, (KI + xN) / 2, y1 + 3.7, { size: 8, bold: true, align: 'center' }); A.t(v, i ? (xN + KI + wT) / 2 : KI + wT - 1, y1 + 3.7, { size: 8, bold: true, align: i ? 'center' : 'right' })
  })
}

export const GAMBAR = { 35: c35, 36: c36, 37: c37, 38: c38, 39: c39, 40: c40, 41: c41, 42: c42, 43: c43, 44: c44, 45: c45, 46: c46 }
