import { describe, it, expect } from 'vitest'
import { jsPDF } from 'jspdf'
import { susunRun, petaTemplat, isiTemplat, tanggalSeperti, tanggalDariTeks, blokBawah, areaMutasi, tglAwalBayar, tepiKanan } from '../invoiceTemplat.js'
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
