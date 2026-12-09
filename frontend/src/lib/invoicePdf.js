// PDF invoice (A4 tegak, satu invoice per halaman) dari susunInvoice. Bagian atas halaman (isian.ruangAtas mm, bawaan
// 40; bawah 35 mm) dibiarkan kosong untuk kertas berkop, atau diisi gambar kop surat yang diunggah (isian.kop) di
// setiap halaman, diperkecil supaya muat di ruang itu.
// Dibuat di browser dengan jsPDF; tidak ada data yang dikirim ke server.
const W = 210, H = 297, KIRI = 18, KANAN = W - 18
const TINTA = [15, 27, 45], ABU = [90, 104, 124], GARIS = [205, 214, 227], PUTIH = [255, 255, 255]
// Tema: warna aksen, latar lembut (kotak tagihan), gaya kepala tabel ('garis' atau 'blok'), dan letak judul.
// Pilihan 'acak' memakai tema bergiliran per invoice supaya tampilannya berbeda-beda.
export const TEMA = [
  { k: 'teal', nama: 'Teal modern', aksen: [14, 116, 144], lembut: [232, 244, 247], kepala: 'garis', judul: 'kiri' },
  { k: 'navy', nama: 'Biru tua', aksen: [22, 63, 120], lembut: [236, 241, 249], kepala: 'blok', judul: 'tengah' },
  { k: 'hijau', nama: 'Hijau', aksen: [21, 112, 74], lembut: [233, 245, 238], kepala: 'blok', judul: 'kiri' },
  { k: 'marun', nama: 'Marun', aksen: [128, 32, 48], lembut: [248, 236, 238], kepala: 'garis', judul: 'tengah' },
  { k: 'mono', nama: 'Hitam putih', aksen: [30, 30, 30], lembut: [240, 240, 240], kepala: 'garis', judul: 'kiri' },
]
export const temaUntuk = (pilih, i) => (pilih === 'acak' ? TEMA[i % TEMA.length] : TEMA.find(t => t.k === pilih) || TEMA[0])
export const rp = v => 'Rp ' + Math.round(Number(v) || 0).toLocaleString('id-ID')
const rpAtauStrip = v => (Math.round(Number(v) || 0) ? rp(v) : 'Rp -')
// Diskon sebagai pengurang, gaya akuntansi: (Rp 1.150.000); kosong = Rp -.
export const rpDiskon = v => (Math.round(Number(v) || 0) ? `(${rp(v)})` : 'Rp -')

// isian: { judul, hormat, ruangAtas, tema, kop: { data (data URL PNG/JPEG), w, h (piksel) } | null }.
export function invoicePdf(daftar, { isian = {} } = {}, jsPDF) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' })
  const atas = Math.min(150, Math.max(10, Number(isian.ruangAtas) || 40))
  // Halaman baru; mengembalikan posisi awal isi (mm dari atas).
  const halBaru = pertama => { if (!pertama) doc.addPage(); kopSurat(doc, isian.kop, atas); return atas }
  const batas = H - 35
  daftar.forEach((inv, i) => halaman(doc, inv, isian, halBaru(i === 0), halBaru, batas, temaUntuk(isian.tema, i)))
  return doc
}

// Gambar kop surat di ruang atas: selebar area isi (atau lebih kecil bila gambarnya tinggi), rata tengah, 6 mm dari tepi
// atas dan 2 mm di atas isi.
function kopSurat(doc, kop, atas) {
  if (!kop?.data || !(kop.w > 0) || !(kop.h > 0)) return
  const lebar = KANAN - KIRI, tinggi = atas - 8
  if (tinggi <= 0) return
  const k = Math.min(lebar / kop.w, tinggi / kop.h)
  const w = kop.w * k, h = kop.h * k
  const format = /^data:image\/jpe?g/i.test(kop.data) ? 'JPEG' : 'PNG'
  doc.addImage(kop.data, format, KIRI + (lebar - w) / 2, 6, w, h, 'kop', 'FAST')
}

function teks(doc, t, x, y, { size = 10, bold = false, color = TINTA, align = 'left' } = {}) {
  doc.setFont('helvetica', bold ? 'bold' : 'normal')
  doc.setFontSize(size)
  doc.setTextColor(...color)
  doc.text(String(t ?? ''), x, y, { align })
}

function halaman(doc, inv, isian, y0, halBaru, batas, t) {
  const AKSEN = t.aksen, LEMBUT = t.lembut
  let y = y0
  const judul = (isian.judul || 'INVOICE').toUpperCase()
  if (t.judul === 'tengah') {
    // Judul di tengah berwarna aksen; tanggal dan nomor di kanan di bawahnya.
    teks(doc, judul, W / 2, y + 8, { size: 24, bold: true, color: AKSEN, align: 'center' })
    y += 6
  } else {
    // Judul di kiri dengan garis aksen.
    teks(doc, judul, KIRI, y + 8, { size: 24, bold: true })
    doc.setFillColor(...AKSEN)
    doc.rect(KIRI, y + 11, 22, 1.4, 'F')
  }
  const yMeta = t.judul === 'tengah' ? y + 10 : y + 3
  teks(doc, 'TANGGAL', 128, yMeta, { size: 8, color: ABU })
  teks(doc, inv.tanggal.toUpperCase(), KANAN, yMeta, { size: 10, bold: true, align: 'right' })
  teks(doc, 'NO. INVOICE', 128, yMeta + 6, { size: 8, color: ABU })
  teks(doc, inv.nomor, KANAN, yMeta + 6, { size: 10, bold: true, align: 'right' })
  if (t.judul === 'tengah') y += 4

  // Tagihan ke: kotak berlatar lembut.
  y += 20
  doc.setFillColor(...LEMBUT)
  doc.rect(KIRI, y, KANAN - KIRI, 15, 'F')
  teks(doc, 'TAGIHAN KE', KIRI + 4, y + 5.5, { size: 8, color: ABU })
  const nama = doc.splitTextToSize(String(inv.kepada || '').toUpperCase(), KANAN - KIRI - 8)
  teks(doc, nama[0] || '', KIRI + 4, y + 11.5, { size: 11, bold: true })

  // Rincian: NO, KETERANGAN, PAX, HARGA SATUAN, TOTAL. Kepala tebal dengan garis tinta, tanpa blok warna.
  y += 24
  const kol = [{ t: 'NO', x: KIRI + 2, a: 'left' }, { t: 'KETERANGAN', x: KIRI + 12, a: 'left' }, { t: 'PAX', x: 120, a: 'center' },
    { t: 'HARGA SATUAN', x: 158, a: 'right' }, { t: 'TOTAL', x: KANAN - 2, a: 'right' }]
  if (t.kepala === 'blok') {
    doc.setFillColor(...AKSEN)
    doc.rect(KIRI, y - 5, KANAN - KIRI, 8, 'F')
    kol.forEach(k => teks(doc, k.t, k.x, y, { size: 8.5, bold: true, color: PUTIH, align: k.a }))
  } else {
    kol.forEach(k => teks(doc, k.t, k.x, y, { size: 8.5, bold: true, color: AKSEN, align: k.a }))
    doc.setDrawColor(...AKSEN)
    doc.setLineWidth(0.6)
    doc.line(KIRI, y + 2.5, KANAN, y + 2.5)
  }
  const ket = doc.setFontSize(10).splitTextToSize(String(inv.uraian || ''), 120 - 12 - KIRI - 14)
  const tinggi = Math.max(1, ket.length) * 5 + 4
  y += 8.5
  teks(doc, '1', KIRI + 2, y)
  doc.setFont('helvetica', 'normal')
  doc.text(ket, KIRI + 12, y)
  teks(doc, String(inv.pax), 120, y, { align: 'center' })
  teks(doc, rp(inv.harga), 158, y, { align: 'right' })
  teks(doc, rp(inv.subtotal), KANAN - 2, y, { align: 'right' })
  y += tinggi - 3
  doc.setDrawColor(...GARIS)
  doc.setLineWidth(0.3)
  doc.line(KIRI, y, KANAN, y)

  // Urutan ke bawah: note pembayaran (transaksi rekening koran, atau isian manual), lalu sub total, diskon, total
  // pembayaran, lalu "Hormat kami," dengan ruang tanda tangan/stempel dan nama. Note panjang berlanjut ke halaman
  // berikutnya; ringkasan dan tanda tangan selalu utuh di satu halaman.
  y += 10
  const lebarNote = 88
  if (inv.bayar.length) {
    teks(doc, 'NOTE PEMBAYARAN', KIRI, y, { size: 8.5, bold: true, color: ABU })
    y += 2
    for (const b of inv.bayar) {
      if (y + 6 > batas - 8) {
        y = halBaru(false) + 4
        teks(doc, `NOTE PEMBAYARAN (lanjutan) · ${inv.nomor}`, KIRI, y, { size: 8.5, bold: true, color: ABU })
        y += 2
      }
      y += 6
      teks(doc, b.tanggal, KIRI + 2, y, { size: 9.5 })
      if (b.bank) teks(doc, b.bank, KIRI + 30, y, { size: 8.5, color: ABU })
      teks(doc, rp(b.nominal), KIRI + lebarNote - 2, y, { size: 9.5, align: 'right' })
      doc.setDrawColor(...GARIS)
      doc.line(KIRI, y + 2, KIRI + lebarNote, y + 2)
    }
    y += 6.5
    teks(doc, 'Total', KIRI + 2, y, { size: 9.5, bold: true })
    teks(doc, rp(inv.bayar.reduce((s, b) => s + b.nominal, 0)), KIRI + lebarNote - 2, y, { size: 9.5, bold: true, align: 'right' })
    y += 8
  }
  // Ringkasan + tanda tangan (sekitar 64 mm) selalu satu halaman. Blok ini boleh turun sampai 15 mm dari tepi bawah
  // (bukan batas 35 mm untuk isi), supaya tidak pindah halaman bila sisa ruangnya sebenarnya cukup.
  if (y + 64 > H - 15) y = halBaru(false) + 4
  const xL = 118
  y += 4
  teks(doc, 'SUB TOTAL', xL, y, { size: 9.5, color: ABU })
  teks(doc, rp(inv.subtotal), KANAN - 2, y, { size: 9.5, align: 'right' })
  y += 6.5
  teks(doc, 'DISKON', xL, y, { size: 9.5, color: ABU })
  teks(doc, rpDiskon(inv.diskon), KANAN - 2, y, { size: 9.5, align: 'right' })
  y += 4
  doc.setFillColor(...AKSEN)
  doc.rect(xL - 3, y, KANAN - xL + 3, 10, 'F')
  teks(doc, 'TOTAL PEMBAYARAN', xL, y + 6.5, { size: 9.5, bold: true, color: PUTIH })
  teks(doc, rp(inv.total), KANAN - 2, y + 6.5, { size: 10.5, bold: true, color: PUTIH, align: 'right' })
  y += 22
  teks(doc, 'Hormat kami,', KANAN - 2, y, { size: 10, bold: true, align: 'right' })
  if (isian.hormat) teks(doc, isian.hormat, KANAN - 2, y + 24, { size: 10, bold: true, align: 'right' })
}

export const invoicePdfName = daftar => (daftar.length === 1
  ? `Invoice-${daftar[0].nomor.replace(/[\\/:*?"<>|]+/g, '-')}.pdf`
  : `Invoice-${daftar.length}-tagihan.pdf`)
