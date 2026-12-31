// Generator PDF & ZIP untuk tab Invoice Beban Usaha (12 gaya invoice vendor eksternal lintas KAP).
// Berjalan 100% di browser (jsPDF + fflate), tidak mengirim data ke server.
import { jsPDF } from 'jspdf'
import { zipSync } from 'fflate'
import {
  FORMAT_INVOICE_BEBAN,
  hitungRingkasanInvoice,
  terbilang,
  tanggalPanjang,
} from './invoiceBeban.js'
import { hexKeRgb, campurPutih } from './bebanUsahaPdf.js'

const rp = v => `Rp ${Math.round(Number(v) || 0).toLocaleString('id-ID')}`
const num = v => Math.round(Number(v) || 0).toLocaleString('id-ID')
const kapitalAwal = s => { const t = String(s || '').trim(); return t ? t[0].toUpperCase() + t.slice(1) : '' }

function gambarCapLunas(doc, x, y, rgb) {
  doc.saveGraphicsState?.()
  doc.setDrawColor(...rgb)
  doc.setTextColor(...rgb)
  doc.setLineWidth(0.7)
  doc.roundedRect(x, y, 30, 10, 1.5, 1.5, 'S')
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(11)
  doc.text('LUNAS', x + 15, y + 6.8, { align: 'center' })
  doc.setTextColor(25, 25, 25)
  doc.restoreGraphicsState?.()
}

function gambarTabelItem(doc, items, yStart, {
  m = 16,
  pw = 210,
  font = 'helvetica',
  ukuran = 9,
  utamaRgb = [31, 41, 55],
  tintRgb = [243, 244, 246],
  gayaTabel = 'klasik', // 'klasik' | 'kotak' | 'zebra' | 'minimalis' | 'monokrom'
  ringkas,
  modePpn = 'tanpa',
  tarifPpn = 11,
  formatId = 'faktur-klasik',
}) {
  const lebar = pw - 2 * m
  const cNo = m
  const cNama = m + 10
  const cQty = m + lebar - 78
  const cSat = m + lebar - 62
  const cHarga = m + lebar - 44
  const cTotal = m + lebar
  const rowH = ukuran <= 8.5 ? 6.2 : 7

  let y = yStart
  doc.setFont(font, 'bold')
  doc.setFontSize(ukuran)

  // Header tabel
  if (gayaTabel === 'zebra' || gayaTabel === 'kotak') {
    doc.setFillColor(...utamaRgb)
    doc.rect(m, y, lebar, rowH + 1, 'F')
    doc.setTextColor(255, 255, 255)
  } else if (gayaTabel === 'monokrom') {
    doc.setDrawColor(20, 20, 20)
    doc.setLineWidth(0.5)
    doc.rect(m, y, lebar, rowH + 1, 'S')
    doc.setTextColor(20, 20, 20)
  } else if (gayaTabel === 'minimalis') {
    doc.setDrawColor(...utamaRgb)
    doc.setLineWidth(0.5)
    doc.line(m, y + rowH + 1, pw - m, y + rowH + 1)
    doc.setTextColor(...utamaRgb)
  } else {
    doc.setDrawColor(40, 40, 40)
    doc.setLineWidth(0.45)
    doc.line(m, y, pw - m, y)
    doc.line(m, y + rowH + 1, pw - m, y + rowH + 1)
    doc.setTextColor(25, 25, 25)
  }

  const ty = y + rowH - 1.5
  doc.text('No.', cNo + 2, ty)
  doc.text('Nama Barang / Jasa', cNama + 1, ty)
  doc.text('Qty', cQty + 12, ty, { align: 'right' })
  doc.text('Satuan', cSat + 2, ty)
  doc.text('Harga Satuan', cHarga + 15, ty, { align: 'right' })
  doc.text('Jumlah', cTotal - 2, ty, { align: 'right' })
  y += rowH + 1

  doc.setFont(font, 'normal')
  doc.setTextColor(25, 25, 25)
  const daftar = items?.length ? items : [{ nama: 'Keperluan Operasional', qty: 1, satuan: 'Paket', harga: 0, total: 0 }]

  daftar.forEach((it, idx) => {
    const namaLines = doc.splitTextToSize(String(it.nama || '-'), cQty - cNama - 3)
    const h = Math.max(rowH, namaLines.length * 4.4 + 2.4)
    if (gayaTabel === 'zebra' && idx % 2 === 1) {
      doc.setFillColor(...tintRgb)
      doc.rect(m, y, lebar, h, 'F')
    }
    if (gayaTabel === 'kotak' || gayaTabel === 'monokrom') {
      doc.setDrawColor(gayaTabel === 'monokrom' ? 30 : 180)
      doc.setLineWidth(0.25)
      doc.rect(m, y, lebar, h, 'S')
      doc.line(cNama, y, cNama, y + h)
      doc.line(cQty, y, cQty, y + h)
      doc.line(cSat, y, cSat, y + h)
      doc.line(cHarga, y, cHarga, y + h)
      doc.line(cTotal - 28, y, cTotal - 28, y + h)
    } else {
      doc.setDrawColor(220, 220, 220)
      doc.setLineWidth(0.2)
      doc.line(m, y + h, pw - m, y + h)
    }
    const lineY = y + 4.7
    doc.text(String(idx + 1), cNo + 2, lineY)
    doc.text(namaLines, cNama + 1, lineY)
    doc.text(String(it.qty ?? 1), cQty + 12, lineY, { align: 'right' })
    doc.text(String(it.satuan || 'Unit'), cSat + 2, lineY)
    doc.text(num(it.harga), cHarga + 15, lineY, { align: 'right' })
    doc.text(num((Number(it.qty) || 0) * (Number(it.harga) || 0)), cTotal - 2, lineY, { align: 'right' })
    y += h
  })

  // Garis penutup tabel
  doc.setDrawColor(gayaTabel === 'minimalis' ? utamaRgb[0] : 50, gayaTabel === 'minimalis' ? utamaRgb[1] : 50, gayaTabel === 'minimalis' ? utamaRgb[2] : 50)
  doc.setLineWidth(0.45)
  doc.line(m, y, pw - m, y)

  // Blok ringkasan total (label rata kiri, nominal rata kanan)
  y += 3
  const xLabel = cSat + 2
  const xVal = cTotal - 2
  const barisRingkas = []
  if (ringkas.diskon > 0 || ringkas.ppn > 0) {
    barisRingkas.push(['Subtotal', rp(ringkas.subtotal)])
  }
  if (ringkas.diskon > 0) {
    barisRingkas.push(['Diskon', `- ${rp(ringkas.diskon)}`])
  }
  if (modePpn !== 'tanpa' && ringkas.ppn > 0) {
    barisRingkas.push(['DPP', rp(ringkas.dpp)])
    barisRingkas.push([`PPN ${tarifPpn}%${modePpn === 'include' ? ' (Inc.)' : ''}`, rp(ringkas.ppn)])
  }

  doc.setFont(font, 'normal')
  doc.setFontSize(ukuran)
  for (const [lbl, val] of barisRingkas) {
    doc.text(lbl, xLabel, y + 4)
    doc.text(val, xVal, y + 4, { align: 'right' })
    y += 5.5
  }

  // Baris Grand Total
  if (formatId === 'printing-modern' || formatId === 'agency-promosi' || formatId === 'ritel-maroon' || formatId === 'modern-teal') {
    doc.setFillColor(...utamaRgb)
    doc.rect(xLabel - 3, y, cTotal - (xLabel - 3), 9, 'F')
    doc.setTextColor(255, 255, 255)
    doc.setFont(font, 'bold')
    doc.setFontSize(ukuran + 1)
    doc.text('TOTAL TAGIHAN', xLabel, y + 6.1)
    doc.text(rp(ringkas.total), xVal, y + 6.1, { align: 'right' })
    doc.setTextColor(25, 25, 25)
    y += 12
  } else {
    doc.setFillColor(...tintRgb)
    doc.rect(xLabel - 3, y, cTotal - (xLabel - 3), 8, 'F')
    doc.setDrawColor(...utamaRgb)
    doc.setLineWidth(0.4)
    doc.line(xLabel - 3, y, cTotal, y)
    doc.line(xLabel - 3, y + 8, cTotal, y + 8)
    doc.setFont(font, 'bold')
    doc.setFontSize(ukuran + 0.5)
    doc.text('TOTAL', xLabel, y + 5.5)
    doc.text(rp(ringkas.total), xVal, y + 5.5, { align: 'right' })
    y += 11
  }

  return y
}

function gambarHalamanKwitansi(doc, inv, { fmt, utamaRgb, tintRgb, klien }) {
  const pw = 210, m = 18
  const ringkas = hitungRingkasanInvoice(inv.items, inv)
  const v = inv.vendor || {}
  const tglTeks = tanggalPanjang(inv.tgl) || inv.tgl || '-'

  doc.setDrawColor(...utamaRgb)
  doc.setLineWidth(0.9)
  doc.rect(m - 4, 14, pw - 2 * (m - 4), 135, 'S')
  doc.setLineWidth(0.25)
  doc.rect(m - 2.5, 15.5, pw - 2 * (m - 2.5), 132, 'S')

  doc.setFont(fmt.font, 'bold')
  doc.setFontSize(14)
  doc.setTextColor(...utamaRgb)
  doc.text(String(v.nama || 'VENDOR').toUpperCase(), m, 24)
  doc.setFont(fmt.font, 'normal')
  doc.setFontSize(9)
  doc.setTextColor(70, 70, 70)
  doc.text(String(v.alamat || ''), m, 29.5)
  doc.text([v.telp ? `Telp. ${v.telp}` : '', v.email || ''].filter(Boolean).join(' · '), m, 34)

  doc.setFont(fmt.font, 'bold')
  doc.setFontSize(15)
  doc.setTextColor(...utamaRgb)
  doc.text('KWITANSI', pw - m, 25, { align: 'right' })
  doc.setFont(fmt.font, 'normal')
  doc.setFontSize(9)
  doc.setTextColor(40, 40, 40)
  doc.text(`No. ${inv.noInvoice || '-'}`, pw - m, 31, { align: 'right' })

  doc.setDrawColor(...utamaRgb)
  doc.setLineWidth(0.5)
  doc.line(m, 38, pw - m, 38)

  let y = 47
  const baris = [
    ['Sudah terima dari', klien.namaPt || '-'],
    ['Alamat', klien.alamatPt || '-'],
    ['Uang sejumlah', kapitalAwal(terbilang(ringkas.total))],
    ['Untuk pembayaran', inv.uraian || inv.posNama || 'Biaya Operasional'],
  ]
  doc.setFontSize(10.5)
  for (const [lbl, val] of baris) {
    doc.setFont(fmt.font, 'bold')
    doc.text(lbl, m, y)
    doc.text(':', m + 38, y)
    doc.setFont(fmt.font, lbl === 'Uang sejumlah' ? 'italic' : 'normal')
    const lines = doc.splitTextToSize(String(val), pw - 2 * m - 44)
    doc.text(lines, m + 42, y)
    y += Math.max(8, lines.length * 5.2 + 3)
  }

  // Rincian singkat item bila lebih dari 1
  if ((inv.items || []).length > 0) {
    y += 2
    doc.setFont(fmt.font, 'normal')
    doc.setFontSize(9)
    doc.setTextColor(70, 70, 70)
    const ringkasItem = inv.items.slice(0, 4).map(it => `${it.nama} (${it.qty} ${it.satuan})`).join('; ')
    const lines = doc.splitTextToSize(`Rincian: ${ringkasItem}`, pw - 2 * m)
    doc.text(lines, m, y)
    y += lines.length * 4.5 + 4
  }

  // Kotak nominal kiri & tanda tangan kanan
  const yBawah = Math.max(y + 4, 108)
  doc.setFillColor(...tintRgb)
  doc.setDrawColor(...utamaRgb)
  doc.setLineWidth(0.6)
  doc.rect(m, yBawah, 74, 14, 'FD')
  doc.setFont(fmt.font, 'bold')
  doc.setFontSize(12.5)
  doc.setTextColor(...utamaRgb)
  doc.text(rp(ringkas.total), m + 37, yBawah + 9, { align: 'center' })

  if (inv.lunas) gambarCapLunas(doc, m + 82, yBawah + 2, utamaRgb)

  doc.setFont(fmt.font, 'normal')
  doc.setFontSize(10)
  doc.setTextColor(30, 30, 30)
  doc.text(`${klien.kota || 'Jakarta'}, ${tglTeks}`, pw - m, yBawah + 2, { align: 'right' })
  doc.text('Penerima,', pw - m - 18, yBawah + 8, { align: 'center' })
  doc.setFont(fmt.font, 'bold')
  doc.text(v.nama || 'Vendor', pw - m - 18, yBawah + 28, { align: 'center' })
}

function gambarHalamanTagihanGedung(doc, inv, { fmt, utamaRgb, tintRgb, klien }) {
  const pw = 210, m = 16
  const v = inv.vendor || {}
  const ringkas = hitungRingkasanInvoice(inv.items, inv)
  const tglTeks = tanggalPanjang(inv.tgl) || inv.tgl || '-'

  doc.setFont(fmt.font, 'bold')
  doc.setFontSize(13)
  doc.setTextColor(...utamaRgb)
  doc.text(String(v.nama || 'PENGELOLA GEDUNG').toUpperCase(), m, 18)
  doc.setFont(fmt.font, 'normal')
  doc.setFontSize(8.5)
  doc.setTextColor(60, 60, 60)
  doc.text(String(v.alamat || ''), m, 23)
  doc.text([v.telp ? `Telp. ${v.telp}` : '', v.email || ''].filter(Boolean).join(' · '), m, 27.5)
  doc.text(String(inv.noInvoice || ''), pw - m, 18, { align: 'right' })

  doc.setFont(fmt.font, 'bold')
  doc.setFontSize(12)
  doc.setTextColor(25, 25, 25)
  doc.text('LEMBAR TAGIHAN', pw / 2, 37, { align: 'center' })

  // Kotak penerima (kiri) & info tagihan (kanan) ala SOHO Pancoran
  doc.setDrawColor(60, 60, 60)
  doc.setLineWidth(0.35)
  doc.rect(m, 41, 102, 26, 'S')
  doc.rect(m + 102, 41, pw - 2 * m - 102, 26, 'S')
  doc.setFont(fmt.font, 'bold')
  doc.setFontSize(8.5)
  doc.text('Kepada Yth.', m + 3, 46)
  doc.text(klien.namaPt || '-', m + 3, 51)
  doc.setFont(fmt.font, 'normal')
  doc.text(doc.splitTextToSize(klien.alamatPt || '-', 96).slice(0, 3), m + 3, 55.5)

  const rx = m + 105
  doc.text(`No. Invoice : ${inv.noInvoice || '-'}`, rx, 47)
  doc.text(`Tanggal     : ${tglTeks}`, rx, 52.5)
  doc.text(`Pos Beban   : ${inv.posNama || '-'}`, rx, 58)
  doc.text(`Status      : ${inv.lunas ? 'LUNAS' : 'TERTAGIH'}`, rx, 63.5)

  // Kotak Ringkasan Tagihan 4 kolom
  let y = 73
  doc.setFillColor(...tintRgb)
  doc.rect(m, y, pw - 2 * m, 7, 'FD')
  doc.setFont(fmt.font, 'bold')
  doc.setFontSize(9.5)
  doc.text('Ringkasan Tagihan', pw / 2, y + 4.8, { align: 'center' })
  y += 7
  const colW = (pw - 2 * m) / 4
  const ringkasKol = [
    ['Tagihan Periode Ini', rp(ringkas.dpp)],
    ['Biaya Administrasi', 'Rp 0'],
    ['PPN / Pajak', rp(ringkas.ppn)],
    ['Total Tagihan', rp(ringkas.total)],
  ]
  ringkasKol.forEach(([lbl, val], i) => {
    const x = m + i * colW
    doc.rect(x, y, colW, 13, 'S')
    doc.setFont(fmt.font, 'normal')
    doc.setFontSize(8)
    doc.text(lbl, x + colW / 2, y + 4.5, { align: 'center' })
    doc.setFont(fmt.font, 'bold')
    doc.setFontSize(9)
    doc.text(val, x + colW / 2, y + 10.2, { align: 'center' })
  })

  y = gambarTabelItem(doc, inv.items, y + 18, {
    m, pw, font: fmt.font, ukuran: fmt.ukuran, utamaRgb, tintRgb, gayaTabel: 'kotak', ringkas,
    modePpn: inv.modePpn, tarifPpn: inv.tarifPpn, formatId: fmt.id,
  })

  doc.setFont(fmt.font, 'italic')
  doc.setFontSize(8.5)
  doc.text(`Terbilang: ${kapitalAwal(terbilang(ringkas.total))}`, m, y + 2)
  if (v.bank) {
    doc.setFont(fmt.font, 'normal')
    doc.text(`Pembayaran melalui transfer ke: ${v.bank}`, m, y + 8)
  }
  const yTtd = Math.min(252, Math.max(y + 18, 210))
  doc.setFont(fmt.font, 'bold')
  doc.text(String(v.nama || 'Pengelola Gedung'), m, yTtd)
  doc.setFont(fmt.font, 'normal')
  doc.text('Finance & Accounting', m, yTtd + 20)
  if (inv.lunas) gambarCapLunas(doc, pw - m - 32, yTtd + 4, utamaRgb)
}

function gambarHalamanBillingIsp(doc, inv, { fmt, utamaRgb, tintRgb, klien }) {
  const pw = 210, m = 16
  const v = inv.vendor || {}
  const ringkas = hitungRingkasanInvoice(inv.items, inv)
  const tglTeks = tanggalPanjang(inv.tgl) || inv.tgl || '-'

  doc.setFont(fmt.font, 'bold')
  doc.setFontSize(14)
  doc.setTextColor(...utamaRgb)
  doc.text(String(v.nama || 'PT ISP TELEKOMUNIKASI'), m, 18)
  doc.setFontSize(10.5)
  doc.text('Informasi Tagihan', pw - m, 18, { align: 'right' })
  doc.setFont(fmt.font, 'normal')
  doc.setFontSize(8)
  doc.setTextColor(80, 80, 80)
  doc.text(String(v.alamat || ''), m, 23)
  doc.text([v.telp ? `Telp. ${v.telp}` : '', v.npwp ? `NPWP: ${v.npwp}` : ''].filter(Boolean).join(' · '), m, 27.5)

  doc.setDrawColor(...utamaRgb)
  doc.setLineWidth(0.8)
  doc.line(m, 33, pw - m, 33)

  // Info pelanggan kiri & kotak Jatuh Tempo / Total kanan (ala Indonet)
  doc.setFont(fmt.font, 'bold')
  doc.setFontSize(10)
  doc.setTextColor(25, 25, 25)
  doc.text(klien.namaPt || '-', m, 42)
  doc.setFont(fmt.font, 'normal')
  doc.setFontSize(8.5)
  doc.text(doc.splitTextToSize(klien.alamatPt || '-', 90).slice(0, 3), m, 47)

  const bx = pw - m - 78
  doc.setFillColor(...utamaRgb)
  doc.rect(bx, 37, 38, 6.5, 'F')
  doc.rect(bx + 38, 37, 40, 6.5, 'F')
  doc.setTextColor(255, 255, 255)
  doc.setFont(fmt.font, 'bold')
  doc.setFontSize(8)
  doc.text('Tanggal Tagihan', bx + 19, 41.4, { align: 'center' })
  doc.text('Jumlah Tagihan', bx + 58, 41.4, { align: 'center' })
  doc.setFillColor(...tintRgb)
  doc.rect(bx, 43.5, 78, 7.5, 'F')
  doc.setTextColor(25, 25, 25)
  doc.setFontSize(8.5)
  doc.text(tglTeks, bx + 19, 48.5, { align: 'center' })
  doc.text(rp(ringkas.total), bx + 58, 48.5, { align: 'center' })
  doc.setFont(fmt.font, 'normal')
  doc.setFontSize(8)
  doc.text(`No. Tagihan : ${inv.noInvoice || '-'}`, bx, 56)
  doc.text(`Layanan     : ${inv.posNama || 'Internet & Telekomunikasi'}`, bx, 60.5)

  let y = gambarTabelItem(doc, inv.items, 68, {
    m, pw, font: fmt.font, ukuran: fmt.ukuran, utamaRgb, tintRgb, gayaTabel: 'klasik', ringkas,
    modePpn: inv.modePpn, tarifPpn: inv.tarifPpn, formatId: fmt.id,
  })

  // Kotak metode pembayaran Virtual Account
  y += 6
  doc.setDrawColor(120, 120, 120)
  doc.setLineWidth(0.35)
  doc.rect(m, y, pw - 2 * m, 24, 'S')
  doc.setFont(fmt.font, 'bold')
  doc.setFontSize(8.5)
  doc.text('Informasi Pembayaran:', m + 4, y + 6)
  doc.setFont(fmt.font, 'normal')
  doc.text(String(v.bank || 'Transfer Virtual Account sesuai nomor pelanggan.'), m + 4, y + 12)
  doc.text('Mohon cantumkan nomor tagihan pada berita transfer.', m + 4, y + 18)
  if (inv.lunas) gambarCapLunas(doc, pw - m - 34, y + 7, utamaRgb)

  doc.setFont(fmt.font, 'italic')
  doc.setFontSize(8)
  doc.setTextColor(90, 90, 90)
  doc.text('Proses penagihan ini dilakukan secara komputerisasi, tidak diperlukan tanda tangan yang berwenang.', pw - m, 282, { align: 'right' })
}

function gambarHalamanFnbKafe(doc, inv, { fmt, utamaRgb, tintRgb, klien }) {
  const pw = 210, m = 18
  const v = inv.vendor || {}
  const ringkas = hitungRingkasanInvoice(inv.items, inv)
  const tglTeks = tanggalPanjang(inv.tgl) || inv.tgl || '-'

  doc.setDrawColor(40, 40, 40)
  doc.setLineWidth(0.5)
  doc.rect(m - 4, 14, pw - 2 * (m - 4), 146, 'S')

  doc.setFont(fmt.font, 'bold')
  doc.setFontSize(13)
  doc.setTextColor(...utamaRgb)
  doc.text(String(v.nama || 'KAFE & KULINER').toUpperCase(), m, 24)
  doc.setFontSize(16)
  doc.text('INVOICE', pw / 2 + 12, 24, { align: 'center' })
  doc.setFontSize(11)
  doc.text(`No. ${inv.noInvoice || '-'}`, pw - m, 24, { align: 'right' })

  doc.setFont(fmt.font, 'normal')
  doc.setFontSize(8.5)
  doc.setTextColor(70, 70, 70)
  doc.text(String(v.alamat || ''), m, 29.5)
  doc.text(v.telp ? `Telp. ${v.telp}` : '', m, 33.8)

  let y = 45
  const rincianText = (inv.items || []).map(it => `${it.nama} (${it.qty} ${it.satuan} x ${num(it.harga)})`).join('; ')
  const baris = [
    ['SUDAH TERIMA DARI', klien.namaPt || '-'],
    ['DIBERIKAN KEPADA', v.nama || '-'],
    ['BERUPA', rincianText || inv.uraian || inv.posNama || 'Konsumsi Rapat / Jamuan'],
    ['TOTAL PEMBAYARAN', `${rp(ringkas.total)} (${kapitalAwal(terbilang(ringkas.total))})`],
  ]
  doc.setFontSize(9.5)
  doc.setTextColor(25, 25, 25)
  for (const [lbl, val] of baris) {
    doc.setFont(fmt.font, 'bold')
    doc.text(lbl, m, y)
    doc.text(':', m + 42, y)
    doc.setFont(fmt.font, 'normal')
    const lines = doc.splitTextToSize(String(val), pw - 2 * m - 48)
    doc.text(lines, m + 46, y)
    const bawah = y + Math.max(6, lines.length * 4.8)
    doc.setDrawColor(160, 160, 160)
    doc.setLineWidth(0.25)
    doc.line(m + 46, bawah, pw - m, bawah)
    y = bawah + 6
  }

  // Kotak serah terima kiri bawah + TTD kanan bawah (ala Mokka Coffee)
  const yBox = Math.max(y + 4, 114)
  doc.setDrawColor(60, 60, 60)
  doc.setLineWidth(0.35)
  doc.rect(m, yBox, 64, 34, 'S')
  doc.setFillColor(...tintRgb)
  doc.rect(m, yBox, 64, 7, 'FD')
  doc.setFont(fmt.font, 'bold')
  doc.setFontSize(8.5)
  doc.text('Diambil / diterima oleh', m + 32, yBox + 4.8, { align: 'center' })
  doc.setFont(fmt.font, 'normal')
  doc.text(`Nama    : ${klien.namaPt || '-'}`, m + 3, yBox + 13)
  doc.text(`Tanggal : ${tglTeks}`, m + 3, yBox + 19.5)
  doc.text('Ttd     : _______________', m + 3, yBox + 27)

  if (inv.lunas) gambarCapLunas(doc, m + 72, yBox + 12, utamaRgb)

  doc.setFont(fmt.font, 'normal')
  doc.setFontSize(9.5)
  doc.text(`${klien.kota || 'Jakarta'}, ${tglTeks}`, pw - m, yBox + 5, { align: 'right' })
  doc.setFont(fmt.font, 'bold')
  doc.text(String(v.nama || 'Vendor'), pw - m - 22, yBox + 29, { align: 'center' })
  doc.setFont(fmt.font, 'normal')
  doc.setFontSize(8)
  doc.text('( Nama Jelas / Cap Perusahaan )', pw - m - 22, yBox + 33, { align: 'center' })
}

function gambarHalamanInvoice(doc, inv, { formatId, klien, variasi = null }) {
  const fmtDasar = FORMAT_INVOICE_BEBAN.find(f => f.id === formatId) || FORMAT_INVOICE_BEBAN[0]
  const fmt = variasi ? { ...fmtDasar, font: variasi.font || fmtDasar.font, warna: variasi.warna || fmtDasar.warna } : fmtDasar
  const utamaRgb = hexKeRgb(fmt.warna, [31, 41, 55])
  const tintRgb = campurPutih(utamaRgb, 0.9)

  if (formatId === 'kwitansi-vendor') {
    gambarHalamanKwitansi(doc, inv, { fmt, utamaRgb, tintRgb, klien })
    return
  }
  if (formatId === 'lembar-tagihan-gedung') {
    gambarHalamanTagihanGedung(doc, inv, { fmt, utamaRgb, tintRgb, klien })
    return
  }
  if (formatId === 'billing-isp-telco') {
    gambarHalamanBillingIsp(doc, inv, { fmt, utamaRgb, tintRgb, klien })
    return
  }
  if (formatId === 'fnb-kafe') {
    gambarHalamanFnbKafe(doc, inv, { fmt, utamaRgb, tintRgb, klien })
    return
  }

  const pw = 210, ph = 297, m = formatId === 'catering-minimalis' ? 20 : 16
  const v = inv.vendor || {}
  const ringkas = hitungRingkasanInvoice(inv.items, inv)
  const tglTeks = tanggalPanjang(inv.tgl) || inv.tgl || '-'

  // Aksen latar khusus per gaya
  if (formatId === 'catering-minimalis' || formatId === 'minimalis-slate') {
    doc.setFillColor(...utamaRgb)
    doc.rect(8, 12, 4, ph - 24, 'F')
  } else if (formatId === 'printing-modern' || formatId === 'ritel-maroon') {
    doc.setFillColor(...utamaRgb)
    doc.rect(0, 0, pw, 6, 'F')
    doc.rect(0, ph - 8, pw, 8, 'F')
    doc.setTextColor(255, 255, 255)
    doc.setFont(fmt.font, 'normal')
    doc.setFontSize(8)
    doc.text('Terima kasih atas kepercayaan Anda.', pw / 2, ph - 3, { align: 'center' })
    doc.setTextColor(25, 25, 25)
  } else if (formatId === 'agency-promosi' || formatId === 'jasa-maintenance' || formatId === 'tagihan-utilitas' || formatId === 'ekspedisi-logistik') {
    doc.setFillColor(...utamaRgb)
    doc.rect(0, 0, pw, 32, 'F')
  } else if (formatId === 'modern-teal') {
    doc.setFillColor(...utamaRgb)
    doc.rect(0, 0, 6, ph, 'F')
    doc.setFillColor(...tintRgb)
    doc.rect(6, 0, pw - 6, 30, 'F')
  } else if (formatId === 'hotel-dinas' || formatId === 'jasa-profesional' || formatId === 'dagang-garis-ganda') {
    doc.setDrawColor(...utamaRgb)
    doc.setLineWidth(1.2)
    doc.line(m, 11, pw - m, 11)
    doc.setLineWidth(0.3)
    doc.line(m, 12.6, pw - m, 12.6)
  } else if (formatId === 'korporat-emas') {
    doc.setDrawColor(...utamaRgb)
    doc.setLineWidth(0.9)
    doc.rect(10, 10, pw - 20, ph - 20, 'S')
    doc.setFillColor(...utamaRgb)
    doc.rect(10, 10, pw - 20, 4, 'F')
  } else if (formatId === 'monokrom-audit' || formatId === 'nota-toko' || formatId === 'billing-serif-mono') {
    doc.setDrawColor(25, 25, 25)
    doc.setLineWidth(formatId === 'monokrom-audit' ? 0.8 : 0.5)
    doc.rect(10, 10, pw - 20, ph - 20, 'S')
    if (formatId === 'monokrom-audit') {
      doc.setLineWidth(0.25)
      doc.rect(11.8, 11.8, pw - 23.6, ph - 23.6, 'S')
    }
  }

  let y = 18
  // Header Vendor & Judul Dokumen sesuai gaya
  if (formatId === 'faktur-klasik') {
    doc.setFont(fmt.font, 'bold')
    doc.setFontSize(13)
    doc.setTextColor(20, 20, 20)
    doc.text(String(v.nama || 'PT VENDOR').toUpperCase(), pw / 2, y, { align: 'center' })
    y += 5
    doc.setFont(fmt.font, 'normal')
    doc.setFontSize(8.5)
    doc.text(String(v.alamat || ''), pw / 2, y, { align: 'center' })
    y += 4.2
    doc.text([v.telp ? `Telp. ${v.telp}` : '', v.email ? `E-mail: ${v.email}` : ''].filter(Boolean).join(' · '), pw / 2, y, { align: 'center' })
    y += 3.5
    doc.setDrawColor(30, 30, 30)
    doc.setLineWidth(0.6)
    doc.line(m, y, pw - m, y)
    doc.setLineWidth(0.2)
    doc.line(m, y + 1.2, pw - m, y + 1.2)
    y += 8
    doc.setFont(fmt.font, 'bold')
    doc.setFontSize(11)
    doc.text('FAKTUR PENJUALAN', pw / 2, y, { align: 'center' })
    doc.line(pw / 2 - 22, y + 1.2, pw / 2 + 22, y + 1.2)
    y += 7
  } else if (formatId === 'agency-promosi' || formatId === 'jasa-maintenance' || formatId === 'tagihan-utilitas' || formatId === 'ekspedisi-logistik') {
    doc.setTextColor(255, 255, 255)
    doc.setFont(fmt.font, 'bold')
    doc.setFontSize(14)
    doc.text(String(v.nama || 'VENDOR').toUpperCase(), m, 14)
    doc.setFont(fmt.font, 'normal')
    doc.setFontSize(8.5)
    doc.text(String(v.alamat || ''), m, 20)
    doc.text([v.telp || '', v.email || ''].filter(Boolean).join(' · '), m, 25)

    const judul = formatId === 'tagihan-utilitas' ? 'BILLING STATEMENT' : formatId === 'jasa-maintenance' ? 'SERVICE INVOICE' : formatId === 'ekspedisi-logistik' ? 'FREIGHT INVOICE' : 'INVOICE'
    doc.setFont(fmt.font, 'bold')
    doc.setFontSize(16)
    doc.text(judul, pw - m, 17, { align: 'right' })
    doc.setFont(fmt.font, 'normal')
    doc.setFontSize(9)
    doc.text(`No. ${inv.noInvoice || '-'}`, pw - m, 24, { align: 'right' })
    doc.setTextColor(25, 25, 25)
    y = 40
  } else if (formatId === 'catering-minimalis') {
    doc.setFont(fmt.font, 'bold')
    doc.setFontSize(16)
    doc.setTextColor(...utamaRgb)
    doc.text('INVOICE', m, y)
    doc.text(String(v.nama || 'Catering'), pw - m, y, { align: 'right' })
    y += 5.5
    doc.setFont(fmt.font, 'normal')
    doc.setFontSize(8.5)
    doc.setTextColor(80, 80, 80)
    doc.text(tglTeks, m, y)
    doc.text(String(v.alamat || ''), pw - m, y, { align: 'right' })
    y += 4
    doc.setDrawColor(...utamaRgb)
    doc.setLineWidth(0.5)
    doc.line(m, y, pw - m, y)
    y += 8
    // Total Tagihan besar di kanan atas (khas Sarasa)
    doc.setFont(fmt.font, 'normal')
    doc.setFontSize(8.5)
    doc.setTextColor(90, 90, 90)
    doc.text('Kepada', m, y)
    doc.text('Total Tagihan', pw - m, y, { align: 'right' })
    y += 5.5
    doc.setFont(fmt.font, 'bold')
    doc.setFontSize(11)
    doc.setTextColor(25, 25, 25)
    doc.text(klien.namaPt || '-', m, y)
    doc.setFontSize(15)
    doc.setTextColor(...utamaRgb)
    doc.text(rp(ringkas.total), pw - m, y + 1, { align: 'right' })
    doc.setFont(fmt.font, 'normal')
    doc.setFontSize(8.5)
    doc.setTextColor(70, 70, 70)
    const alm = doc.splitTextToSize(klien.alamatPt || '', 95)
    doc.text(alm, m, y + 5)
    doc.text(`No. Invoice: ${inv.noInvoice || '-'}`, pw - m, y + 7, { align: 'right' })
    y += Math.max(14, alm.length * 4.2 + 8)
  } else {
    // Gaya kop kiri (atk-kotak, printing-modern, korporat-pkp, nota-toko, monokrom-audit, rekap-vendor)
    doc.setFont(fmt.font, 'bold')
    doc.setFontSize(13)
    doc.setTextColor(...utamaRgb)
    doc.text(String(v.nama || 'VENDOR').toUpperCase(), m, y)
    const judul = formatId === 'nota-toko' ? 'NOTA KONTAN' : formatId === 'rekap-vendor' ? 'INVOICE REKAP' : formatId === 'hotel-dinas' ? 'GUEST FOLIO' : formatId === 'jasa-profesional' ? 'TAGIHAN JASA' : formatId === 'korporat-emas' ? 'COMMERCIAL INVOICE' : 'INVOICE'
    doc.setFontSize(15)
    doc.text(judul, pw - m, y, { align: 'right' })
    y += 5
    doc.setFont(fmt.font, 'normal')
    doc.setFontSize(8.5)
    doc.setTextColor(70, 70, 70)
    doc.text(String(v.alamat || ''), m, y)
    doc.text(`No. ${inv.noInvoice || '-'}`, pw - m, y, { align: 'right' })
    y += 4.2
    doc.text([v.telp ? `Telp. ${v.telp}` : '', v.email || '', formatId === 'korporat-pkp' && v.npwp ? `NPWP: ${v.npwp}` : ''].filter(Boolean).join(' · '), m, y)
    doc.text(`Tanggal: ${tglTeks}`, pw - m, y, { align: 'right' })
    y += 4
    doc.setDrawColor(...utamaRgb)
    doc.setLineWidth(formatId === 'korporat-pkp' ? 0.7 : 0.45)
    doc.line(m, y, pw - m, y)
    if (formatId === 'korporat-pkp') {
      doc.setLineWidth(0.2)
      doc.line(m, y + 1.2, pw - m, y + 1.2)
    }
    y += 7
  }

  // Blok metadata klien & faktur (selain catering-minimalis yang sudah gambar di atas)
  if (formatId !== 'catering-minimalis') {
    const yMeta = y
    doc.setFont(fmt.font, 'normal')
    doc.setFontSize(fmt.ukuran)
    doc.setTextColor(25, 25, 25)
    if (formatId === 'faktur-klasik') {
      doc.text(`No. Faktur  : ${inv.noInvoice || '-'}`, m, yMeta)
      doc.text(`Tanggal     : ${tglTeks}`, m, yMeta + 5)
      if (inv.noOrder) doc.text(`Ref. Jurnal : ${inv.noOrder}`, m, yMeta + 10)
      // Kotak Kepada Yth. di kanan (khas Ermich)
      const kx = pw - m - 78
      doc.setDrawColor(80, 80, 80)
      doc.setLineWidth(0.3)
      doc.rect(kx, yMeta - 4, 78, 22, 'S')
      doc.setFont(fmt.font, 'normal')
      doc.setFontSize(8.5)
      doc.text('Kepada Yth,', kx + 3, yMeta)
      doc.setFont(fmt.font, 'bold')
      doc.text(klien.namaPt || '-', kx + 3, yMeta + 5)
      doc.setFont(fmt.font, 'normal')
      const alm = doc.splitTextToSize(klien.alamatPt || '-', 72)
      doc.text(alm.slice(0, 3), kx + 3, yMeta + 9.5)
      y = yMeta + 24
    } else {
      doc.setFont(fmt.font, 'bold')
      doc.setFontSize(8.5)
      doc.setTextColor(...utamaRgb)
      doc.text('DITAGIHKAN KEPADA', m, yMeta)
      doc.setTextColor(25, 25, 25)
      doc.setFontSize(fmt.ukuran + 0.5)
      doc.text(klien.namaPt || '-', m, yMeta + 5)
      doc.setFont(fmt.font, 'normal')
      doc.setFontSize(8.5)
      const alm = doc.splitTextToSize(klien.alamatPt || '-', 95)
      doc.text(alm.slice(0, 3), m, yMeta + 9.5)

      // Kolom kanan metadata
      const rx = pw - m
      doc.text(`Tanggal: ${tglTeks}`, rx, yMeta + 5, { align: 'right' })
      doc.text(`Pos Beban: ${inv.posNama || '-'}`, rx, yMeta + 9.5, { align: 'right' })
      if (inv.noOrder) doc.text(`No. Order / Ref: ${inv.noOrder}`, rx, yMeta + 14, { align: 'right' })
      if (formatId === 'tagihan-utilitas') {
        doc.text(`ID Pelanggan: CUST-${String(inv.posIdx || 1).padStart(3, '0')}`, rx, yMeta, { align: 'right' })
      }
      y = yMeta + Math.max(19, alm.length * 4 + 12)
    }
  }

  // Tabel item
  const gayaTabel =
    variasi?.gayaTabel
      || (formatId === 'atk-kotak' || formatId === 'korporat-emas' || formatId === 'dagang-garis-ganda' ? 'kotak'
        : formatId === 'printing-modern' || formatId === 'agency-promosi' || formatId === 'jasa-maintenance' || formatId === 'tagihan-utilitas' || formatId === 'ritel-maroon' || formatId === 'modern-teal' ? 'zebra'
          : formatId === 'catering-minimalis' || formatId === 'minimalis-slate' ? 'minimalis'
            : formatId === 'monokrom-audit' || formatId === 'nota-toko' || formatId === 'billing-serif-mono' ? 'monokrom'
              : 'klasik')

  y = gambarTabelItem(doc, inv.items, y, {
    m, pw, font: fmt.font, ukuran: fmt.ukuran, utamaRgb, tintRgb, gayaTabel, ringkas,
    modePpn: inv.modePpn, tarifPpn: inv.tarifPpn, formatId,
  })

  // Terbilang
  doc.setFont(fmt.font, 'italic')
  doc.setFontSize(8.5)
  doc.setTextColor(60, 60, 60)
  const terb = doc.splitTextToSize(`Terbilang: ${kapitalAwal(terbilang(ringkas.total))}`, pw - 2 * m)
  doc.text(terb, m, y + 2)
  y += terb.length * 4.2 + 6

  // Info rekening pembayaran & catatan
  if (v.bank || inv.catatan) {
    doc.setFont(fmt.font, 'normal')
    doc.setFontSize(8.5)
    doc.setTextColor(40, 40, 40)
    if (v.bank) {
      doc.setFont(fmt.font, 'bold')
      doc.text('Pembayaran Transfer:', m, y)
      doc.setFont(fmt.font, 'normal')
      doc.text(String(v.bank), m + 36, y)
      y += 4.8
    }
    if (inv.catatan) {
      const cat = doc.splitTextToSize(`Catatan: ${inv.catatan}`, pw - 2 * m - 55)
      doc.text(cat, m, y)
      y += cat.length * 4.2 + 2
    }
  }

  // Cap LUNAS + Tanda tangan vendor (pindah halaman otomatis jika rincian panjang agar tidak bertumpuk)
  let yTtd = Math.max(y + 6, 198)
  if (yTtd > ph - 44) {
    doc.addPage()
    yTtd = 28
  }
  if (inv.lunas) gambarCapLunas(doc, m, yTtd + 4, utamaRgb)

  doc.setFont(fmt.font, 'normal')
  doc.setFontSize(9)
  doc.setTextColor(30, 30, 30)
  doc.text('Hormat kami,', pw - m - 22, yTtd, { align: 'center' })
  doc.setDrawColor(140, 140, 140)
  doc.setLineWidth(0.3)
  doc.line(pw - m - 44, yTtd + 22, pw - m, yTtd + 22)
  doc.setFont(fmt.font, 'bold')
  doc.text(String(v.nama || 'Vendor'), pw - m - 22, yTtd + 27, { align: 'center' })
}

// Buat PDF multi-halaman (1 halaman per invoice) dalam Uint8Array.
export function buatPdfInvoiceBeban(invoiceList = [], { formatId = 'faktur-klasik', klien = {}, variasi = null } = {}) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' })
  const daftar = Array.isArray(invoiceList) ? invoiceList : [invoiceList]
  daftar.forEach((inv, idx) => {
    if (idx > 0) doc.addPage()
    gambarHalamanInvoice(doc, inv, { formatId: inv.formatId || formatId, klien, variasi })
  })
  return new Uint8Array(doc.output('arraybuffer'))
}

// Kemas semua berkas PDF Invoice Beban Usaha menjadi satu ZIP.
export function kemasZipInvoiceBeban({ namaPt = '', berkasPdf = [] } = {}) {
  const ptAman = String(namaPt || 'Invoice_Beban_Usaha').replace(/[\\/:*?"<>|]+/g, ' ').trim()
  const entries = {}
  for (const b of berkasPdf) {
    if (!b?.data) continue
    entries[`${ptAman}/${b.path}`] = b.data instanceof Uint8Array ? b.data : new Uint8Array(b.data)
  }
  return zipSync(entries, { level: 6 })
}
