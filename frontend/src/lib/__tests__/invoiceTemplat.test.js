import { describe, it, expect } from 'vitest'
import { jsPDF } from 'jspdf'
import { susunRun, petaTemplat, isiTemplat, namaPemesan, latarBaris, warnaTeks, tanggalSeperti, tanggalDariTeks, blokBawah, areaMutasi, tglAwalBayar, tepiKanan, urutTanggal } from '../invoiceTemplat.js'
import { invoicePdf } from '../invoicePdf.js'

// Potongan teks contoh invoice fiktif (pt, garis dasar dari atas), dipecah seperti keluaran pdf.js.
const k = (str, x, y, w, size = 10) => ({ str, x, y, w, size })
const ITEMS = [
  k('PT CONTOH FIKTIF', 320, 67, 120, 13),
  k('Kepada', 81, 135, 30), k(':', 114, 135, 3), k('Grup Contoh', 81, 148, 45),
  k('No.', 322, 134, 14), k('Invoice', 339, 134, 30), k('INV', 454, 134, 14), k('01', 469, 134, 9), k('ABC2025', 479, 134, 40),
  k('Tanggal Invoice', 322, 148, 62), k('02', 467, 148, 9), k('-', 477, 148, 3), k('Jan-25', 480, 148, 26),
  k('Rencana Keberangkatan', 322, 161, 95), k('20-Jan-25', 467, 161, 39),
  k('Total Pembayaran', 322, 174, 70), k('Rp', 409, 174, 11), k('754.850.000', 475, 174, 50),
  k('Pembayaran', 82, 221, 50), k('Deskripsi', 158, 221, 40), k('Pax', 287, 221, 15), k('Harga /pax', 341, 221, 45), k('Total', 456, 221, 22),
  k('1', 106, 248, 5), k('Paket Umroh 20 Januari 2025', 137, 248, 120), k('24', 289, 248, 11),
  k('Rp', 328, 248, 11), k('31', 355, 248, 9), k('.', 365, 248, 2), k('5', 367, 248, 5), k('00.000', 372, 248, 27),
  k('Rp', 409, 248, 11), k('756.000.000', 477, 248, 50),
  k('Diskon', 321, 276, 28), k('(', 407, 276, 3), k('Rp', 410, 276, 11), k('1.150.000', 483, 276, 40), k(')', 523, 276, 3),
  k('Jumlah Terbayar', 302, 306, 70), k('Rp', 409, 306, 11), k('754.850.000', 475, 306, 50),
  k('REK BRI 0000 / REK BSI 1111', 134, 562, 300),
]
const INV = { kepada: 'Grup Safar 2', nomor: 'INV/007', tgl: '05/03/2025', uraian: 'Paket Umrah 22 Maret 2025', pax: 30, harga: 32_000_000, subtotal: 960_000_000, diskon: 2_160_000, total: 957_840_000, bayar: [] }

describe('tema invoice dari contoh PDF', () => {
  it('menyatukan potongan teks yang berdempetan', () => {
    const b = susunRun(ITEMS).find(x => x.y === 248)
    expect(b.runs.map(r => r.str)).toEqual(['1', 'Paket Umroh 20 Januari 2025', '24', 'Rp', '31.500.000', 'Rp', '756.000.000'])
  })

  it('mengenali isian dan menulis penggantinya mengikuti gaya contoh', () => {
    const peta = petaTemplat(ITEMS)
    const isi = Object.fromEntries(peta.map(f => [`${f.kunci}@${f.y}`, [isiTemplat(f, INV), f.rata]]))
    expect(isi).toEqual({
      'kepada@148': ['Grup Safar 2', 'kiri'],
      'nomor@134': ['INV/007', 'tengah'],
      'tanggal@148': ['05-Mar-25', 'tengah'],
      'berangkat@161': ['22-Mar-25', 'tengah'],
      'total@174': ['957.840.000', 'kanan'],
      'no@248': ['1', 'kanan'],
      'uraian@248': ['Paket Umrah 22 Maret 2025', 'kiri'],
      'pax@248': ['30', 'kanan'],
      'harga@248': ['32.000.000', 'kanan'],
      'subtotal@248': ['960.000.000', 'kanan'],
      'diskon@276': ['2.160.000)', 'kanan'],
      'total@306': ['957.840.000', 'kanan'],
    })
    // Teks tetap (judul perusahaan, nomor rekening) tidak disentuh.
    expect(peta.some(f => /REK|FIKTIF/.test(f.str))).toBe(false)
    expect(isiTemplat(peta.find(f => f.kunci === 'diskon'), { ...INV, diskon: 0 })).toBe('-)')
  })

  it('tanggal invoice mengikuti mutasi rekening paling awal', () => {
    const bayar = [{ tanggal: '3 Mar 2025' }, { tanggal: '17 Feb 2025' }, { tanggal: '5 Agu 2024' }, { tanggal: 'x' }]
    expect(tglAwalBayar(bayar)).toBe('05/08/2024')
    expect(tglAwalBayar([])).toBe('')
    const f = petaTemplat(ITEMS).find(x => x.kunci === 'tanggal')
    expect(isiTemplat(f, { ...INV, bayar: [{ tanggal: '17 Feb 2025' }, { tanggal: '20 Feb 2025' }] })).toBe('17-Feb-25')
    expect(isiTemplat(f, INV)).toBe('05-Mar-25')
  })

  it('format tanggal mengikuti contoh', () => {
    expect(tanggalSeperti('02-Jan-25', '13/08/2025')).toBe('13-Agu-25')
    expect(tanggalSeperti('02/01/2025', '13/08/2025')).toBe('13/08/2025')
    expect(tanggalSeperti('2 Jan 2025', '13/08/2025')).toBe('13 Agu 2025')
    expect(tanggalDariTeks('Paket Umrah 20 Januari 2025')).toBe('20/01/2025')
  })

  it('PDF dengan tema unggahan: satu halaman per invoice, gambar latar terpasang', () => {
    const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='
    const templat = { data: png, w: 612, h: 792, bidang: petaTemplat(ITEMS) }
    const doc = invoicePdf([INV, { ...INV, nomor: 'INV/008' }], { isian: { templat } }, jsPDF)
    expect(doc.getNumberOfPages()).toBe(2)
    const isi = doc.output()
    expect(isi).toContain('/Subtype /Image')
    expect(isi).toContain('INV/008')
  })

  it('footer = blok tinta terakhir; ruang mutasi di kiri bawah tabel, di atas footer', () => {
    const baris = new Array(1000).fill(false)
    for (let y = 100; y < 400; y++) baris[y] = true         // kop dan tabel
    for (let y = 600; y < 620; y++) baris[y] = true         // nomor rekening
    for (let y = 640; y < 700; y++) baris[y] = true         // alamat kantor (celah 20 px < 5%, satu blok)
    expect(blokBawah(baris)).toEqual({ y0: 600, y1: 699 })
    expect(blokBawah(new Array(10).fill(false))).toBe(null)
    const a = areaMutasi(petaTemplat(ITEMS), { atasFooter: 700 })
    expect(a).toEqual({ x0: 81, x1: 311, y0: 334, y1: 692 })
    expect(areaMutasi(petaTemplat(ITEMS), { atasFooter: 350 })).toBe(null)
    expect(areaMutasi(petaTemplat(ITEMS), { atasFooter: 700, kiriKotak: 252 }).x1).toBe(252)
  })

  it('tema unggahan menulis mutasi rekening (tanggal sama digabung) bila ada ruang', () => {
    const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='
    const bidang = petaTemplat(ITEMS)
    const templat = { data: png, w: 612, h: 792, bidang, mutasi: areaMutasi(bidang, { atasFooter: 700 }) }
    const bayar = [{ tanggal: '02/01/2025', bank: 'BRI', nominal: 500_000_000 }, { tanggal: '02/01/2025', bank: 'BSI', nominal: 100_000_000 }, { tanggal: '10/01/2025', bank: 'BRI', nominal: 357_840_000 }]
    const isi = invoicePdf([{ ...INV, bayar }], { isian: { templat } }, jsPDF).output()
    expect(isi).toContain('Rekap Pembayaran')
    expect(isi).toContain('(600.000.000)')
    expect(isi).toContain('BRI, BSI')
    expect(isi).toContain('(957.840.000)')
  })

  it('tepi kanan sel isian rata kiri: garis sel pertama di kanan teks, dibatasi isian sebelah', () => {
    const lebar = 200, k = 2
    // Baris piksel putih dengan garis gelap di x = 120 px (60 satuan templat).
    const row = new Uint8ClampedArray(lebar * 4).fill(255)
    for (const x of [120]) row.fill(0, x * 4, x * 4 + 3)
    const bidang = [
      { kunci: 'uraian', x0: 10, x1: 40, y: 50, size: 4, rata: 'kiri' },
      { kunci: 'pax', x0: 80, x1: 84, y: 50, size: 4, rata: 'tengah' },
      { kunci: 'kepada', x0: 10, x1: 30, y: 10, size: 4, rata: 'kiri' },
    ]
    tepiKanan(bidang, lebar, k, y => (y > 50 ? row : new Uint8ClampedArray(lebar * 4).fill(255)))
    expect(bidang[0].kanan).toBe(60)
    expect(bidang[1].kanan).toBeUndefined()
    expect(bidang[2].kanan).toBeUndefined()
  })
})

// Susunan contoh invoice bergaya "Nomor Invoice" di bawah label, "Nama : ...", daftar nama customer, dan baris DP
// (data fiktif).
describe('tema unggahan bergaya label di atas isian dan baris DP', () => {
  const s = 6.8
  const T = [
    k('Nomor Invoice', 16, 52, 45, s), k('INV01-CONTOH/2024/01', 16, 60.6, 90, s),
    k('Tanggal Invoice', 16, 71, 47, s), k('01/02/2024', 16, 79.4, 35, s),
    k('P.O.NUMBER', 16, 115, 39, s), k(':', 103, 115, 1, s), k('PO-01/I/24', 110, 115, 50, s), k('DETAIL TRANSAKSI', 325, 115, 60, s), k(':', 395, 115, 2, s),
    k('Nama', 16, 142, 18, s), k(':', 103, 142, 1, s), k('MR. CONTOH SATU', 110, 142, 70, s), k('Nama', 325, 142, 18, s), k(': PT CONTOH TRAVEL', 349, 142, 90, s),
    k('Email', 16, 150.6, 17, s), k(':', 103, 150.6, 1, s), k('NPWP', 325, 150.6, 19, s), k(': -', 349, 150.6, 6, s),
    k('NAMA CUSTOMER', 16, 176, 55, s), k('MR. CONTOH SATU', 16, 186, 70, s), k('MRS. CONTOH DUA', 16, 194.4, 65, s),
    k('DETAIL PEMBELIAN', 16, 203.6, 60, s),
    k('Keberangkatan', 16, 221.8, 46, s), k(':', 103, 221.8, 1, s), k('21 OKTOBER 2024', 110, 221.8, 53, s),
    k('Airlines', 16, 230, 24, s), k(':', 103, 230, 1, s), k('CONTOH AIR', 110, 230, 45, s),
    k('No.', 20, 259.6, 10, s), k('Jenis Barang', 52, 259.6, 40, s), k('Deskripsi', 202, 259.6, 29, s), k('Jml', 330, 259.6, 12, s), k('Harga Satuan (IDR)', 390, 259.6, 58, s), k('Total IDR', 522, 259.6, 27, s),
    k('1', 24, 278.2, 2, s), k('UMRAH', 60, 278.2, 23, s), k('PAKET UMRAH 21 OKT 2024', 110, 278.2, 90, s), k('2', 334, 278.2, 4, s), k('32.000.000', 452, 278.2, 33, s), k('64.000.000', 543, 278.2, 33, s),
    k('TOTAL', 349, 474, 19, s), k('64.000.000', 545, 474, 33, s),
    k('DP-1/BM-IDR 09AUG/10.000.000', 349, 513.6, 97, s), k('-', 492, 513.6, 4, s), k('10.000.000', 546, 513.6, 32, s),
    k('DP-2/BM-IDR 28AUG/54.000.000', 349, 526.8, 100, s), k('-', 492, 526.8, 4, s), k('54.000.000', 544, 526.8, 34, s),
    k('SISA OUTSTANDING', 349, 553, 60, s), k('-', 575, 553, 3, s),
  ]
  const peta = petaTemplat(T)
  const per = kunci => peta.filter(f => f.kunci === kunci).map(f => f.str)
  it('mengenali isian, daftar nama, isian kosong, kolom, dan baris DP', () => {
    expect(per('nomor')).toEqual(['INV01-CONTOH/2024/01'])
    expect(per('tanggal')).toEqual(['01/02/2024'])
    expect(per('kepada')).toEqual(['MR. CONTOH SATU', 'MR. CONTOH SATU'])   // nama perusahaan sendiri tidak diambil
    expect(per('kosong')).toEqual(['MRS. CONTOH DUA'])
    expect(peta.filter(f => f.kunci === 'isian').map(f => [f.label, f.str])).toEqual([['P.O.NUMBER', 'PO-01/I/24'], ['Email', ''], ['Airlines', 'CONTOH AIR']])
    expect(per('berangkat')).toEqual(['21 OKTOBER 2024'])
    expect(per('jenis')).toEqual(['UMRAH'])
    expect(per('subtotal')).toEqual(['64.000.000'])
    expect(per('total')).toEqual(['64.000.000'])
    expect(per('sisa')).toEqual(['-'])
    expect(per('bayar')).toEqual(['10.000.000', '54.000.000'])
    expect(peta.some(f => /NPWP|PT CONTOH/.test(f.str))).toBe(false)
  })
  it('menulis isian dari data invoice dan isian tambahan', () => {
    const inv = { kepada: 'GRUP MARET', nomor: 'INV/09', tgl: '05/03/2024', uraian: 'Paket Umrah 22 Maret 2024', pax: 3, harga: 31_000_000, subtotal: 93_000_000, diskon: 0, total: 93_000_000,
      bayar: [{ tanggal: '05 Feb 2024', bank: 'Mandiri', nominal: 30_000_000 }, { tanggal: '20 Feb 2024', bank: 'BSI', nominal: 40_000_000 }, { tanggal: '01 Mar 2024', bank: 'BSI', nominal: 23_000_000 }] }
    const tulis = kunci => peta.filter(f => f.kunci === kunci).map(f => isiTemplat(f, inv, { 'u:Airlines': 'SAUDIA', 'u:Email': '' }))
    expect(tulis('berangkat')).toEqual(['22 MARET 2024'])
    expect(tulis('isian')).toEqual(['', '', 'SAUDIA'])
    expect(tulis('kosong')).toEqual([''])
    expect(tulis('sisa')).toEqual(['-'])
    // Bawaan: total per rekening bank tanpa awalan DP, satu baris per bank (17 Des 2026).
    expect(tulis('bayarKet')).toEqual(['BM-IDR 05FEB/30.000.000', 'BSI-IDR 20FEB-01MAR/63.000.000'])
    expect(tulis('bayar')).toEqual(['30.000.000', '63.000.000'])
    expect(tulis('bayarTanda')).toEqual(['-', '-'])
    const satu = peta.filter(f => f.kunci === 'bayarKet').map(f => isiTemplat(f, { ...inv, bayar: inv.bayar.slice(0, 1), total: 30_000_000 }))
    expect(satu).toEqual(['BM-IDR 05FEB/30.000.000', ''])
    // Pilihan per mutasi rekening: DP-1, DP-2, ...; mutasi lebih banyak dari baris contoh dijumlahkan di baris terakhir.
    const rinci = kunci => peta.filter(f => f.kunci === kunci).map(f => isiTemplat(f, inv, {}, { rinci: true }))
    expect(rinci('bayarKet')).toEqual(['DP-1/BM-IDR 05FEB/30.000.000', 'DP-2-3/BSI-IDR 20FEB-01MAR/63.000.000'])
    expect(rinci('bayar')).toEqual(['30.000.000', '63.000.000'])
  })

  it('Nama di DATA PEMESAN diisi nama grup keberangkatan', () => {
    const f = { kunci: 'kepada', pemesan: true, str: '', x0: 0, x1: 10, y: 10, size: 6 }
    expect(isiTemplat(f, { kepada: 'Grup Safar 2', uraian: 'Paket Umrah 22 Agustus 2025' })).toBe('Grup Safar 2')
    // Nama pembayar diganti nama grup dari bulan Hijriah keberangkatan (20 Januari 2025 = Rajab 1446).
    expect(namaPemesan({ kepada: 'SITI AMINAH', uraian: 'Paket Umrah 20 Januari 2025' })).toBe('Grup Rajab')
    expect(namaPemesan({ kepada: 'SITI AMINAH', uraian: 'Umroh', tgl: '20/01/2025' })).toBe('Grup Rajab')
    expect(namaPemesan({ kepada: 'SITI AMINAH', uraian: '' })).toBe('SITI AMINAH')
    // Daftar NAMA CUSTOMER tetap nama Tagihan ke.
    expect(isiTemplat({ ...f, pemesan: undefined, daftar: true }, { kepada: 'SITI AMINAH', uraian: 'Paket Umrah 20 Januari 2025' })).toBe('SITI AMINAH')
  })

  it('tema bawaan PT Adam: kertas mengikuti PDF contoh (612 x 792 pt), tema lain A4', async () => {
    const { readFileSync } = await import('node:fs')
    const adam = JSON.parse(readFileSync(new URL('../../../public/tema/pt-adam.json', import.meta.url), 'utf8'))
    expect(adam.halaman).toBe('contoh')
    expect(adam.bidang.filter(f => f.pemesan).map(f => f.kunci)).toEqual(['kepada'])
    const ukuran = d => { const p = d.internal.pageSize; return [Math.round(p.getWidth() * 72 / 25.4), Math.round(p.getHeight() * 72 / 25.4)] }
    expect(ukuran(invoicePdf([INV, INV], { isian: { templat: adam } }, jsPDF))).toEqual([612, 792])
    // TOTAL contoh PT Adam = jumlah sebelum diskon; SISA = total setelah diskon dikurangi pembayaran.
    const lunas = { ...INV, bayar: [{ tanggal: '17 Feb 2025', nominal: 957_840_000 }] }
    expect(adam.bidang.filter(f => f.kunci === 'subtotal').map(f => isiTemplat(f, lunas))).toEqual(['960.000.000', '960.000.000'])
    expect(isiTemplat(adam.bidang.find(f => f.kunci === 'sisa'), lunas)).toBe('-')
    // Dua baris pembayaran seperti contoh (baris kosong sebelum SISA OUTSTANDING); bank ketiga dan seterusnya
    // dijumlahkan di baris kedua.
    const empat = { ...INV, bayar: [{ tanggal: '6 Feb 2024', bank: 'BSI', nominal: 500 }, { tanggal: '7 Feb 2024', bank: 'Mandiri', nominal: 300 }, { tanggal: '8 Feb 2024', bank: 'BRI', nominal: 100 },
      { tanggal: '9 Mar 2024', bank: 'BNI', nominal: 50 }, { tanggal: '15 Sep 2024', bank: 'BSI', nominal: 200 }] }
    expect(adam.bidang.filter(f => f.kunci === 'bayarKet').map(f => isiTemplat(f, empat))).toEqual(['BSI-IDR 06FEB-15SEP/700', 'BM, BRI, BNI-IDR 07FEB-09MAR/450'])
    expect(isiTemplat(adam.bidang.find(f => f.kunci === 'bayarKet'), { ...INV, bayar: [{ tanggal: '24 Okt 2024', bank: 'Mandiri', nominal: 63_000_000 }] })).toBe('BM-IDR 24OKT/63.000.000')
    expect(isiTemplat(adam.bidang.find(f => f.kunci === 'berangkat'), { ...INV, uraian: 'Paket Umrah 04 November 2024' })).toBe('04 NOVEMBER 2024')
    // Isian angka contoh yang dikosongkan tetap terisi.
    const isi = k => isiTemplat(adam.bidang.find(f => f.kunci === k), INV)
    expect([isi('harga'), isi('subtotal'), isi('diskon')]).toEqual(['32.000.000', '960.000.000', '2.160.000'])
    const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='
    expect(ukuran(invoicePdf([INV], { isian: { templat: { data: png, w: 612, h: 792, bidang: petaTemplat(ITEMS) } } }, jsPDF))).toEqual([595, 842])
  })

  it('penutup isian per baris piksel: pita abu-abu yang terkena kotak tetap abu-abu, sisanya putih', () => {
    // Gambar 20 x 4 px: baris 0-1 pita abu-abu (200), baris 2-3 putih dengan huruf hitam di x 5-6.
    const lebar = 20, tinggi = 4, data = new Uint8ClampedArray(lebar * tinggi * 4).fill(255)
    const isi = (x, y, v) => { const p = (y * lebar + x) * 4; data[p] = data[p + 1] = data[p + 2] = v }
    for (let x = 0; x < lebar; x++) { isi(x, 0, 200); isi(x, 1, 200) }
    isi(5, 2, 0); isi(6, 2, 0); isi(5, 3, 0)
    expect(latarBaris(data, lebar, tinggi, { x0: 2, y0: 0, x1: 15, y1: 3 })).toEqual([[200, 200, 200], [200, 200, 200], [255, 255, 255], [255, 255, 255]])
  })

  it('teks abu-abu tua hasil rata-rata tepi huruf dianggap hitam, teks berwarna tetap', () => {
    expect(warnaTeks([70, 70, 75])).toEqual([0, 0, 0])
    expect(warnaTeks([20, 60, 160])).toEqual([20, 60, 160])
    expect(warnaTeks([150, 150, 150])).toEqual([150, 150, 150])
  })

  it('PT Adam per mutasi: rekap pembayaran di kolom Deskripsi, baris pembayaran tetap per bank tanpa DP-', async () => {
    const { readFileSync } = await import('node:fs')
    const adam = JSON.parse(readFileSync(new URL('../../../public/tema/pt-adam.json', import.meta.url), 'utf8'))
    expect(adam.rekap).toBeTruthy()
    const inv = { ...INV, bayar: [{ tanggal: '11 Jan 2025', bank: 'BCA', nominal: 20e6 }, { tanggal: '8 Jan 2025', bank: 'BCA', nominal: 30e6 }] }
    const teks = o => invoicePdf([inv], { isian: { templat: adam, bayarRinci: o } }, jsPDF).output()
    const rinci = teks(true), total = teks(false)
    expect(rinci).toContain('REKAP PEMBAYARAN')
    expect(rinci).toContain('11 JAN 2025')
    expect(rinci).toContain('BCA-IDR 08JAN-11JAN/50.000.000')
    expect(rinci).not.toContain('DP-1')
    // Urut tanggal, tanpa baris TOTAL di rekap.
    expect(rinci.indexOf('(8 JAN 2025)')).toBeLessThan(rinci.indexOf('(11 JAN 2025)'))
    expect(rinci).not.toMatch(/\(TOTAL\) Tj/)
    expect(total).not.toContain('REKAP PEMBAYARAN')
    expect(total).toContain('BCA-IDR 08JAN-11JAN/50.000.000')
  })

  it('urutan tanggal pembayaran dari berbagai bentuk tanggal', () => {
    expect(['25 Mei 2025', '8 Jan 2025', '2025-02-03', '04/03/2025', '1 Februari 2025'].sort((a, b) => urutTanggal(a) - urutTanggal(b)))
      .toEqual(['8 Jan 2025', '1 Februari 2025', '2025-02-03', '04/03/2025', '25 Mei 2025'])
  })

  it('huruf contoh disematkan bila berkasnya diberikan', async () => {
    const { readFileSync, existsSync } = await import('node:fs')
    const adam = JSON.parse(readFileSync(new URL('../../../public/tema/pt-adam.json', import.meta.url), 'utf8'))
    expect(adam.huruf).toBe('Bahnschrift')
    const tanpa = invoicePdf([INV], { isian: { templat: adam } }, jsPDF).output()
    expect(tanpa).not.toContain('/FontFile2')
    const berkas = 'C:/Windows/Fonts/bahnschrift.ttf'
    if (!existsSync(berkas)) return
    const dengan = invoicePdf([INV], { isian: { templat: adam, huruf: { nama: 'Bahnschrift', data: readFileSync(berkas).toString('base64') } } }, jsPDF).output()
    expect(dengan).toContain('/FontFile2')
  })

  it('contoh PT Delta Cipta: Total Harga, Discount, Jumlah Tagihan/Pembayaran, dan tabel Metode Pembayaran dikenali penuh', () => {
    const t = (str, x, y, w = 50, size = 10) => ({ str, x, y, w, size })
    const delta = [
      t('Kepada :', 70, 120), t('Grup Elaf', 70, 134),
      t('No. Invoice', 290, 120), t('INV266XIIDCG2025', 420, 120),
      t('Tanggal Invoice', 290, 134), t('01-Des-25', 420, 134),
      t('Rencana Keberangkatan', 290, 148), t('20-Jan-26', 420, 148),
      t('Total Pembayaran', 290, 162), t('Rp', 410, 162, 14), t('672.700.000', 450, 162),
      t('Deskripsi', 70, 200), t('Qty', 260, 200, 30), t('Harga', 310, 200, 60), t('Total Harga', 430, 200, 70),
      t('Umrah Januari 2026', 70, 214), t('20', 265, 214, 20), t('Rp', 310, 214, 14), t('34.000.000', 330, 214), t('Rp', 410, 214, 14), t('680.000.000', 450, 214),
      t('Discount', 330, 228), t('Rp', 410, 228, 14), t('7.300.000', 450, 228),
      t('Jumlah Tagihan', 310, 242), t('Rp', 410, 242, 14), t('672.700.000', 450, 242),
      t('Jumlah Pembayaran', 300, 256), t('Rp', 410, 256, 14), t('672.700.000', 450, 256),
      t('Sisa Tagihan', 330, 270), t('Rp', 410, 270, 14), t('-', 490, 270, 10),
      t('Pembayaran', 70, 310, 45), t('Metode Pembayaran', 130, 310, 110), t('Tgl', 260, 310, 45), t('Rupiah', 330, 310, 60), t('Saldo Pembayaran', 430, 310, 80),
      t('1', 85, 324, 10), t('Transfer BRI', 130, 324, 70), t('01-Des-25', 260, 324, 45), t('Rp', 315, 324, 14), t('202.300.000', 340, 324, 55), t('Rp', 415, 324, 14), t('202.300.000', 450, 324, 55),
      t('2', 85, 338, 10), t('Transfer BRI', 130, 338, 70), t('04-Des-25', 260, 338, 45), t('Rp', 315, 338, 14), t('17.000.000', 340, 338, 55), t('Rp', 415, 338, 14), t('17.000.000', 450, 338, 55),
      t('Jumlah Terbayar', 310, 360), t('Rp', 415, 360, 14), t('672.700.000', 450, 360, 55),
    ]
    const bidang = petaTemplat(delta)
    const kunci = bidang.map(f => f.kunci)
    expect(kunci).toContain('subtotal')
    expect(kunci).toContain('diskon')
    expect(bidang.filter(f => f.kunci === 'total')).toHaveLength(4)
    expect(bidang.filter(f => f.kunci === 'bayar')).toHaveLength(2)
    expect(bidang.filter(f => f.kunci === 'bayarMetode')).toHaveLength(2)
    expect(bidang.filter(f => f.kunci === 'bayarTgl')).toHaveLength(2)
    expect(bidang.filter(f => f.kunci === 'bayarSaldo')).toHaveLength(2)
    const inv = { ...INV, diskon: 0, total: 960_000_000, bayar: [{ tanggal: '2 Jan 2025', bank: 'BRI', nominal: 960_000_000 }] }
    expect(isiTemplat(bidang.find(f => f.kunci === 'diskon'), inv)).toBe('-')
    expect(isiTemplat(bidang.find(f => f.kunci === 'bayarMetode' && f.ke === 0), inv)).toBe('Transfer BRI')
    expect(isiTemplat(bidang.find(f => f.kunci === 'bayarTgl' && f.ke === 0), inv)).toBe('02-Jan-25')
    expect(isiTemplat(bidang.find(f => f.kunci === 'bayar' && f.ke === 0), inv)).toBe('960.000.000')
    expect(isiTemplat(bidang.find(f => f.kunci === 'bayarSaldo' && f.ke === 0), inv)).toBe('960.000.000')
    // Baris pembayaran kedua kosong karena hanya 1 bank.
    expect(isiTemplat(bidang.find(f => f.kunci === 'bayarMetode' && f.ke === 1), inv)).toBe('')
    expect(isiTemplat(bidang.find(f => f.kunci === 'bayar' && f.ke === 1), inv)).toBe('')
  })
})
