import { describe, it, expect } from 'vitest'
import { jsPDF } from 'jspdf'
import { invoiceManual, tanggalPanjang, tanggalPendek, nomorInvoice, terbilang, susunInvoice, kunciTrx, kunciInvoice, dariIso, keIso } from '../invoice.js'
import { invoicePdf, invoicePdfName, rp, TEMA, temaUntuk } from '../invoicePdf.js'

// Data fiktif.
const trx = (tgl, nama, nominal, bank = 'BCA') => ({ tgl, ket: `Transfer Dari ${nama} via BRImo 8888301`, nominal, bank })

describe('invoice', () => {
  it('tanggal, nomor dari pola, terbilang', () => {
    expect(tanggalPanjang('05/01/2025')).toBe('5 Januari 2025')
    expect(tanggalPendek('23/06/2025')).toBe('23 Jun 2025')
    expect(dariIso('2025-06-20')).toBe('20/06/2025')
    expect(keIso('5/8/2025')).toBe('2025-08-05')
    expect(nomorInvoice('INV/{n}/{bln}/{thn}', 7, '15/12/2025')).toBe('INV/007/XII/2025')
    expect(nomorInvoice('{n}/RK/{bln}/{thn}', 28, '20/06/2025')).toBe('028/RK/VI/2025')
    expect(terbilang(1_250_000)).toBe('satu juta dua ratus lima puluh ribu rupiah')
    expect(terbilang(1_115)).toBe('seribu seratus lima belas rupiah')
    expect(terbilang(0)).toBe('nol rupiah')
  })
  it('satu invoice per nama: transfer beberapa kali digabung di note pembayaran', () => {
    const rows = [trx('30/06/2025', 'Grup Contoh', 91_000_000), trx('23/06/2025', 'Grup Contoh', 135_000_000),
      trx('16/07/2025', 'Grup Contoh', 40_000_000, 'BSI'), trx('25/06/2025', 'Andi Pratama', 30_000_000)]
    const inv = susunInvoice(rows, { pola: '{n}/RK/{bln}/{thn}', mulai: 28, uraian: 'Paket Umrah Reguler' })
    expect(inv.map(x => [x.kepada, x.nomor, x.total])).toEqual([['Grup Contoh', '028/RK/VI/2025', 266_000_000], ['Andi Pratama', '029/RK/VI/2025', 30_000_000]])
    expect(inv[0].bayar).toEqual([{ tanggal: '23 Jun 2025', bank: 'BCA', nominal: 135_000_000 }, { tanggal: '30 Jun 2025', bank: 'BCA', nominal: 91_000_000 },
      { tanggal: '16 Jul 2025', bank: 'BSI', nominal: 40_000_000 }])
    expect(inv[0]).toMatchObject({ tanggal: '23 Jun 2025', uraian: 'Paket Umrah Reguler', pax: 1, harga: 266_000_000, diskon: 0 })
  })
  it('isian pengguna: pindah nama, lewati transaksi, tanggal, pax, diskon, nomor', () => {
    const rows = [trx('23/06/2025', 'Grup Contoh', 135_000_000), trx('30/06/2025', 'Budi Santoso', 131_000_000), trx('01/07/2025', 'Sari Wulandari', 5_000_000)]
    const ubahTrx = { [kunciTrx(rows[1])]: { kepada: 'grup contoh' }, [kunciTrx(rows[2])]: { pakai: false } }
    const ubahInv = { [kunciInvoice('Grup Contoh')]: { tanggal: '2025-06-20', pax: 8, diskon: 0, uraian: 'Paket Umrah 02 Agu 2025' } }
    const [a, ...lain] = susunInvoice(rows, { pola: '{n}/RK/{bln}/{thn}', mulai: 28 }, ubahTrx, ubahInv)
    expect(lain).toEqual([])
    expect(a).toMatchObject({ nomor: '028/RK/VI/2025', tanggal: '20 Jun 2025', pax: 8, harga: 33_250_000, subtotal: 266_000_000, total: 266_000_000 })
    const [b] = susunInvoice(rows.slice(0, 1), {}, {}, { [kunciInvoice('Grup Contoh')]: { pax: 2, diskon: 5_000_000, nomor: 'X-1' } })
    expect(b).toMatchObject({ nomor: 'X-1', subtotal: 140_000_000, harga: 70_000_000, diskon: 5_000_000, total: 135_000_000 })
  })
  it('kop surat diunggah: gambar dipasang di setiap halaman', () => {
    const daftar = susunInvoice([trx('23/06/2025', 'Grup Contoh', 135_000_000), trx('25/06/2025', 'Andi Pratama', 30_000_000)])
    const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='
    const tanpa = invoicePdf(daftar, { isian: {} }, jsPDF).output()
    const dengan = invoicePdf(daftar, { isian: { kop: { data: png, w: 1, h: 1 } } }, jsPDF)
    expect(dengan.getNumberOfPages()).toBe(invoicePdf(daftar, { isian: {} }, jsPDF).getNumberOfPages())
    expect(dengan.output()).toContain('/Subtype /Image')
    expect(tanpa).not.toContain('/Subtype /Image')
  })

  it('note pembayaran hanya nama bank, tanpa nomor rekening', async () => {
    const { namaBank } = await import('../invoice.js')
    expect(namaBank('BSI 5432')).toBe('BSI')
    expect(namaBank('BRI')).toBe('BRI')
    expect(susunInvoice([trx('23/06/2025', 'Grup Contoh', 1_000_000, 'BRI 5563')])[0].bayar[0].bank).toBe('BRI')
  })

  it('total dan Hormat kami tetap di halaman yang sama bila ruangnya cukup', () => {
    const rows = Array.from({ length: 14 }, (_, i) => ({ tanggal: `2025-01-${String(i + 1).padStart(2, '0')}`, ket: 'BRI', nominal: '30000000' }))
    const daftar = invoiceManual([{ kepada: 'Grup Contoh', tanggal: '2025-01-20', uraian: 'Paket', pax: 24, harga: '32000000', diskon: '50000', bayar: rows }], {})
    expect(invoicePdf(daftar, { isian: { hormat: 'PT Contoh Fiktif' } }, jsPDF).getNumberOfPages()).toBe(1)
  })

  it('satu halaman per invoice berapa pun note pembayaran, semua tata letak', async () => {
    const { aturNote, TATA, tataUntuk } = await import('../invoicePdf.js')
    expect(aturNote(10, 150)).toEqual({ kolom: 1, baris: 6, huruf: 9.5 })
    expect(aturNote(20, 120).kolom).toBe(1)
    expect(aturNote(60, 120).kolom).toBe(2)
    const sempit = aturNote(400, 100)
    expect(sempit.kolom).toBe(2)
    expect(5 + Math.ceil(400 / 2) * sempit.baris + sempit.baris + 2).toBeLessThanOrEqual(100.01)
    const rows = n => Array.from({ length: n }, (_, i) => ({ tanggal: `2025-01-${String((i % 28) + 1).padStart(2, '0')}`, ket: 'BRI', nominal: '30000000' }))
    const daftar = invoiceManual([10, 45, 150].map(n => ({ kepada: 'Grup Contoh', tanggal: '2025-01-20', uraian: 'Paket', pax: 24, harga: '32000000', bayar: rows(n) })), {})
    for (const t of [...TATA.map(x => x.k), 'acak']) expect(invoicePdf(daftar, { isian: { tata: t, hormat: 'PT Contoh Fiktif' } }, jsPDF).getNumberOfPages()).toBe(3)
    expect([0, 1, TATA.length].map(i => tataUntuk('acak', i).k)).toEqual(['t1', 't2', 't1'])
  })

  it('isian tambahan per template: hanya milik template itu, kosong tidak ditulis, tetap satu halaman', async () => {
    const { jatuhTempo } = await import('../invoice.js')
    const { TATA, isianTambahan, ISIAN_TAMBAHAN } = await import('../invoicePdf.js')
    expect(jatuhTempo('25 Jan 2025', 14)).toBe('8 Feb 2025')
    expect(jatuhTempo('25 Jan 2025', 0)).toBe('')
    expect(jatuhTempo('bukan tanggal', 7)).toBe('')
    const t11 = TATA.find(x => x.k === 't11')
    expect(t11.tambahan).toEqual(['termasuk', 'tidakTermasuk', 'jabatan', 'jatuhTempo'])
    expect(TATA.find(x => x.k === 't1').tambahan).toEqual([])
    expect(isianTambahan(t11, { jabatan: ' Finance Manager ', alamat: 'Jl. Contoh', termasuk: '  ' })).toEqual({ jabatan: 'Finance Manager' })
    const isi = Object.fromEntries(ISIAN_TAMBAHAN.map(f => [f.k, f.k === 'jatuhTempo' ? '14' : f.k === 'termasuk' || f.k === 'tidakTermasuk' ? 'Tiket pesawat\nHotel\nVisa' : 'Isian ' + f.k]))
    const rows = n => Array.from({ length: n }, (_, i) => ({ tanggal: `2025-01-${String((i % 28) + 1).padStart(2, '0')}`, ket: 'BRI', nominal: '30000000' }))
    const daftar = invoiceManual([{ kepada: 'Grup Contoh', tanggal: '2025-01-20', uraian: 'Paket', pax: 24, harga: '32000000', bayar: rows(30) }], {})
    for (const t of TATA) {
      const doc = invoicePdf(daftar, { isian: { tata: t.k, hormat: 'PT Contoh Fiktif', tambahan: isi } }, jsPDF)
      expect(doc.getNumberOfPages()).toBe(1)
      const teks = doc.output()
      if (t.tambahan.includes('jabatan')) expect(teks).toMatch(/Isian jabatan|ISIAN JABATAN/)
      if (!t.tambahan.includes('alamat')) expect(teks).not.toContain('Isian alamat')
    }
  })

  it('kop surat dibaca otomatis: satu halaman (kertas berkop) atau pita yang dipotong tepi kosongnya', async () => {
    const { bacaKop } = await import('../invoicePdf.js')
    const isi = (n, ...rentang) => Array.from({ length: n }, (_, i) => rentang.some(([a, b]) => i >= a && i < b))
    // Kertas berkop 1000 x 1414 px: kop di 40-180, footer di 1340-1390.
    const hal = bacaKop(isi(1414, [40, 180], [1340, 1390]), isi(1000, [50, 950]))
    expect(hal.mode).toBe('halaman')
    expect(hal.atas).toBe(Math.ceil((179 / 1414) * 297 + 5))
    expect(hal.bawah).toBe(Math.floor((1340 / 1414) * 297 - 5))
    // Kop berlapis (pita tipis di atas, jeda, lalu nama dan alamat) tetap dibaca satu blok.
    expect(bacaKop(isi(2200, [0, 40], [120, 306], [2100, 2200]), isi(1700, [0, 1700])).atas).toBe(Math.ceil((305 / 2200) * 297 + 5))
    // Pita 2000 x 500 px dengan tulisan di 300-1700 x 100-400: dipotong (bantalan 1%).
    expect(bacaKop(isi(500, [100, 400]), isi(2000, [300, 1700]))).toEqual({ mode: 'pita', potong: { x: 280, y: 80, w: 1440, h: 340 } })
    expect(bacaKop(isi(10), isi(10))).toBeNull()
    // Kop halaman: gambar direntangkan penuh dan isi dibatasi footer, tetap satu halaman.
    const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='
    const rows = Array.from({ length: 80 }, () => ({ tanggal: '2025-01-02', ket: 'BSI', nominal: '1000000' }))
    const daftar = invoiceManual([{ kepada: 'Grup Contoh', tanggal: '2025-01-20', pax: 1, harga: '80000000', bayar: rows }], {})
    expect(invoicePdf(daftar, { isian: { ruangAtas: hal.atas, kop: { data: png, w: 1, h: 1.414, ...hal } } }, jsPDF).getNumberOfPages()).toBe(1)
  })

  it('note pembayaran bertanggal sama digabung jadi satu baris berisi totalnya', async () => {
    const { gabungNote } = await import('../invoicePdf.js')
    expect(gabungNote([
      { tanggal: '28 Feb 2025', bank: 'BRI', nominal: 69_690_000 }, { tanggal: '11 Mar 2025', bank: 'BRI', nominal: 71_700_000 },
      { tanggal: '28 Feb 2025', bank: 'BRI', nominal: 18_000_000 }, { tanggal: '28 Feb 2025', bank: 'BSI', nominal: 15_000_000 },
      { tanggal: '11 Mar 2025', bank: 'BRI', nominal: 23_900_000 },
    ])).toEqual([{ tanggal: '28 Feb 2025', bank: 'BRI, BSI', nominal: 102_690_000 }, { tanggal: '11 Mar 2025', bank: 'BRI', nominal: 95_600_000 }])
  })

  it('diskon di PDF ditulis dalam kurung', async () => {
    const { rpDiskon } = await import('../invoicePdf.js')
    expect(rpDiskon(1_150_000)).toBe('(Rp 1.150.000)')
    expect(rpDiskon(0)).toBe('Rp -')
  })

  it('PDF A4 tegak, satu invoice per halaman, tanpa kop', () => {
    const daftar = susunInvoice([trx('23/06/2025', 'Grup Contoh', 135_000_000), trx('25/06/2025', 'Andi Pratama', 30_000_000)])
    const doc = invoicePdf(daftar, { isian: { hormat: 'PT Contoh Fiktif' } }, jsPDF)
    expect(doc.getNumberOfPages()).toBe(2)
    const { width, height } = doc.internal.pageSize
    expect([Math.round(width), Math.round(height)]).toEqual([210, 297])
    // Note pembayaran panjang (60 transfer) tetap satu halaman.
    const banyak = susunInvoice(Array.from({ length: 60 }, (_, i) => trx(`${(i % 28) + 1}/0${(i % 9) + 1}/2025`, 'Grup Contoh', 1_000_000 + i)))
    expect(banyak).toHaveLength(1)
    expect(invoicePdf(banyak, { isian: { ruangAtas: 60 } }, jsPDF).getNumberOfPages()).toBe(1)
    expect(invoicePdfName(daftar.slice(0, 1))).toBe('Sampling - Invoice INV-001-VI-2025.pdf')
    expect(rp(266_000_000)).toBe('Rp 266.000.000')
    // Tema: pilihan tetap, atau bergiliran per invoice; semua tema bisa dipakai.
    expect(temaUntuk('marun', 3).k).toBe('marun')
    expect([0, 1, TEMA.length].map(i => temaUntuk('acak', i).k)).toEqual(['teal', 'navy', 'teal'])
    expect(temaUntuk('tidak-ada', 0).k).toBe('teal')
    for (const t of TEMA) expect(invoicePdf(daftar, { isian: { tema: t.k } }, jsPDF).getNumberOfPages()).toBe(2)
  })
  it('isi manual tanpa rekening koran: sub total = pax x harga, total = sub total - diskon, note dari isian', () => {
    const [a, b] = invoiceManual([
      { id: 'a', kepada: ' Grup Contoh ', tanggal: '2025-06-20', uraian: 'Paket Umrah 02 Agu 2025', pax: 8, harga: '33.250.000', diskon: '',
        bayar: [{ tanggal: '2025-06-23', nominal: 135_000_000 }, { tanggal: '2025-06-30', ket: 'BCA', nominal: '91000000' }, { tanggal: '', nominal: '' }] },
      { id: 'b', kepada: 'Andi Pratama', tanggal: '2025-07-01', nomor: 'X-9', pax: 0, harga: 10_000_000, diskon: 500_000 },
    ], { pola: '{n}/RK/{bln}/{thn}', mulai: 28 })
    expect(a).toMatchObject({ nomor: '028/RK/VI/2025', tanggal: '23 Jun 2025', kepada: 'Grup Contoh', pax: 8, harga: 33_250_000, subtotal: 266_000_000, diskon: 0, total: 266_000_000 })
    expect(a.bayar).toEqual([{ tanggal: '23 Jun 2025', bank: '', nominal: 135_000_000 }, { tanggal: '30 Jun 2025', bank: 'BCA', nominal: 91_000_000 }])
    expect(b).toMatchObject({ nomor: 'X-9', pax: 1, subtotal: 10_000_000, total: 9_500_000, bayar: [] })
    expect(invoicePdf([a, b], { isian: {} }, jsPDF).getNumberOfPages()).toBe(2)
  })

  it('invoice manual: tanggal dan bulan Romawi nomor mengikuti pembayaran paling awal', () => {
    const [a, b] = invoiceManual([
      { id: 'a', kepada: 'Grup A', tanggal: '2025-04-06', pax: 1, harga: 100, bayar: [{ tanggal: '2025-03-03', ket: 'BRI', nominal: 50 }, { tanggal: '2025-02-17', ket: 'BSI', nominal: 50 }, { tanggal: '2025-01-01', ket: 'BRI', nominal: '' }] },
      { id: 'b', kepada: 'Grup B', tanggal: '2025-04-06', pax: 1, harga: 100, bayar: [] },
    ], { pola: 'INV/{n}/{bln}/{thn}' })
    expect([a.tgl, a.nomor]).toEqual(['17/02/2025', 'INV/001/II/2025'])
    expect([b.tgl, b.nomor]).toEqual(['06/04/2025', 'INV/002/IV/2025'])
  })

  it('susunInvoice tanpa diskonBerlebih; invoiceManual tandai diskonBerlebih dan nominal berisi kata satuan seperti juta', () => {
    const [dariRek] = susunInvoice([trx('23/06/2025', 'Grup Contoh', 10_000_000)])
    expect('diskonBerlebih' in dariRek).toBe(false)
    const [lebih, satuan, normal] = invoiceManual([
      { id: '1', kepada: 'A', tanggal: '2025-06-20', pax: 1, harga: '200', diskon: '500' },
      { id: '2', kepada: 'B', tanggal: '2025-06-20', pax: 1, harga: '10 juta', diskon: '500 ribu', bayar: [{ tanggal: '2025-06-20', ket: 'BCA', nominal: '5jt' }] },
      { id: '3', kepada: 'C', tanggal: '2025-06-20', pax: 1, harga: '1.250.000,00', diskon: '250.000', bayar: [{ tanggal: '2025-06-20', ket: 'BCA', nominal: '1.000.000' }] },
    ])
    expect(lebih).toMatchObject({ total: 0, diskonBerlebih: true, nominalPeringatan: [] })
    expect(satuan.nominalPeringatan).toEqual(['harga "10 juta"', 'diskon "500 ribu"', 'pembayaran "5jt"'])
    expect(normal).toMatchObject({ harga: 1_250_000, total: 1_000_000, diskonBerlebih: false, nominalPeringatan: [] })
  })
})

describe('kop berbingkai', () => {
  it('isi diletakkan di dalam bingkai, di bawah kop dan di atas footer dalam bingkai', async () => {
    const { bacaKop } = await import('../invoicePdf.js')
    const w = 1000, h = 1414
    // Watermark membuat semua baris bertinta; bingkai garis di y 220 dan 1320, garis tegak x 80 dan 920 (2 px);
    // footer teks di 1250-1300 di dalam bingkai.
    const baris = Array(h).fill(true), kolom = Array(w).fill(true)
    const gb = Array.from({ length: h }, (_, y) => (y === 220 || y === 221 || y === 1320 || y === 1321 ? 840 : (y > 220 && y < 1320 ? 4 : 0) + (y >= 1250 && y < 1300 ? 60 : 0)))
    const gk = Array.from({ length: w }, (_, x) => (x === 80 || x === 81 || x === 919 || x === 920 ? 1100 : 0))
    const k = bacaKop(baris, kolom, { baris: gb, kolom: gk })
    expect(k).toEqual({ mode: 'halaman', atas: Math.ceil((221 / h) * 297 + 5), bawah: Math.floor((1250 / h) * 297 - 5),
      kiri: Math.ceil((81 / w) * 210 + 4), kanan: Math.floor((919 / w) * 210 - 4) })
  })
  it('tanpa data piksel gelap, ruang isi yang terlalu sempit kembali ke tepi bawaan', async () => {
    const { bacaKop } = await import('../invoicePdf.js')
    expect(bacaKop(Array(1414).fill(true), Array(1000).fill(true))).toEqual({ mode: 'halaman', atas: 40, bawah: 283 })
  })
})

describe('garis note presisi', () => {
  it('teks di tengah antara dua garis baris', async () => {
    const { garisNote } = await import('../invoicePdf.js')
    for (const [baris, huruf] of [[6, 9.5], [2.6, 5.2]]) {
      const g = garisNote(baris, huruf), cap = huruf * 0.3528 * 0.72
      // pusat teks (garis dasar - cap/2) sama dengan pusat antara garis atas (g - baris) dan garis bawah (g)
      expect(Math.abs((g - baris / 2) - (-cap / 2))).toBeLessThan(1e-9)
    }
  })
  it('PDF: TOTAL PEMBAYARAN, PAX, dan nama panjang tidak menimpa teks lain, juga di kop berbingkai sempit', () => {
    // Data fiktif; posisi teks direkam lewat jsPDF tiruan lalu dicek tumpang tindihnya.
    const inv = { nomor: 'INV/001', tanggal: '10 Januari 2025', kepada: 'Kelompok Jamaah Contoh Sejahtera Bersama Kota Fiktif Raya', uraian: 'Paket Umrah Fiktif',
      pax: 45, harga: 35_000_000, subtotal: 1_575_000_000, diskon: 5_000_000, total: 1_570_000_000, bayar: [{ tanggal: '10 Jan 2025', bank: 'BRI', nominal: 1_570_000_000 }] }
    const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='
    for (const kop of [null, { data: png, w: 1, h: 1, mode: 'halaman', kiri: 30, kanan: 160, bawah: 262 }]) {
      for (const tata of ['klasik', 'tengah', 'pita', 'kolom']) {
        const kotak = []
        function Rekam(opt) {
          const d = new jsPDF(opt), asli = d.text.bind(d)
          d.text = (t, x, y, o = {}) => {
            [].concat(t).flatMap(q => String(q).split('\n')).forEach((s, i) => {
              const w = d.getTextWidth(s), h = d.getFontSize() * 0.3528, yy = y + i * h * 1.15
              const x0 = o.align === 'right' ? x - w : o.align === 'center' ? x - w / 2 : x
              if (s.trim()) kotak.push({ s, x0, x1: x0 + w, y0: yy - h * 0.72, y1: yy + h * 0.2 })
            })
            return asli(t, x, y, o)
          }
          return d
        }
        invoicePdf([inv], { isian: { tata, kop, hormat: 'PT Contoh Fiktif' } }, Rekam)
        const kiri = kop ? 30 : 18, kanan = kop ? 160 : 192
        for (const a of kotak) expect(a.x0 >= kiri - 0.5 && a.x1 <= kanan + 0.5, `${tata} ${a.s} di luar tepi`).toBe(true)
        for (let i = 0; i < kotak.length; i++) for (let j = i + 1; j < kotak.length; j++) {
          const a = kotak[i], b = kotak[j]
          const tindih = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > 0.3 && Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) > 0.3
          expect(tindih, `${tata} "${a.s}" menimpa "${b.s}"`).toBe(false)
        }
      }
    }
  })
})

describe('isi rekening sekaligus', () => {
  it('hanya note yang kosong atau "Bank" yang diisi', async () => {
    const { isiRekeningKosong } = await import('../invoice.js')
    const list = [{ bayar: [{ tanggal: '2025-01-01', ket: '', nominal: '10' }, { tanggal: '2025-01-02', ket: 'Bank', nominal: '5' }, { tanggal: '2025-01-03', ket: 'BRI', nominal: '5' }, { tanggal: '', ket: '', nominal: '' }] }]
    expect(isiRekeningKosong(list, 'BCA 7757')).toBe(2)
    expect(list[0].bayar.map(b => b.ket)).toEqual(['BCA 7757', 'BCA 7757', 'BRI', ''])
    expect(isiRekeningKosong(list, '  ')).toBe(0)
  })
})

describe('berbeda tiap invoice dengan benih', () => {
  it('acak, semua tata letak muncul tiap putaran, tidak sama berturut-turut, dan bisa diulang', async () => {
    const { TATA, tataUntuk, TEMA, temaUntuk } = await import('../invoicePdf.js')
    for (const benih of [1, 42, 987654321]) {
      const tata = Array.from({ length: TATA.length * 3 }, (_, i) => tataUntuk('acak', i, benih))
      expect(new Set(tata.slice(0, TATA.length).map(t => t.k)).size).toBe(TATA.length)
      tata.forEach((t, i) => { if (i) expect(t.k).not.toBe(tata[i - 1].k) })
      expect(tata.map(t => JSON.stringify(t))).toEqual(Array.from({ length: TATA.length * 3 }, (_, i) => JSON.stringify(tataUntuk('acak', i, benih))))
      const tema = Array.from({ length: TEMA.length }, (_, i) => temaUntuk('acak', i, benih).k)
      expect(new Set(tema).size).toBe(TEMA.length)
    }
    // Urutan berbeda antarbenih (tidak selalu Klasik dulu).
    expect(new Set([1, 2, 3, 4, 5, 6].map(b => tataUntuk('acak', 0, b).k)).size).toBeGreaterThan(1)
  })
})

describe('template bernomor', () => {
  it('Template 1–58 dari contoh lalu 59–66 tata letak lama, semua berbeda dan muat satu halaman', async () => {
    const { TATA } = await import('../invoicePdf.js')
    expect(TATA).toHaveLength(66)
    expect(TATA.map(t => t.nama)).toEqual(Array.from({ length: 66 }, (_, i) => 'Template ' + (i + 1)))
    expect(TATA[0].k).toBe('t1')
    expect(TATA[58].k).toBe('klasik')
    const ciri = TATA.map(t => JSON.stringify([t.susun || t.k, t.kepala, t.note, t.total, t.hiasan, t.warna, t.huruf]))
    expect(new Set(ciri).size).toBe(66)
    expect(TATA.slice(0, 58).every(t => t.warna?.aksen?.length === 3 && t.warna?.lembut?.length === 3)).toBe(true)
  })
})

describe('daftar pemakaian template per PT', () => {
  it('PT lama memakai template miliknya, PT baru dapat template pertama yang belum dipakai', async () => {
    const { pilihTemplat, catatPemakaian, dipakaiLain, kunciPt } = await import('../templatPt.js')
    const urutan = ['t1', 't2', 't3']
    let d = []
    expect(pilihTemplat(d, 'PT Contoh Satu', urutan)).toBe('t1')
    d = catatPemakaian(d, 't1', 'PT Contoh Satu', '2026-12-16')
    expect(catatPemakaian(d, 't1', 'pt. contoh  satu', '2026-12-17')).toBe(d)
    expect(kunciPt('PT. Contoh  Satu')).toBe(kunciPt('contoh satu'))
    expect(pilihTemplat(d, 'Contoh Satu', urutan)).toBe('t1')
    expect(pilihTemplat(d, 'PT Contoh Dua', urutan)).toBe('t2')
    d = catatPemakaian(d, 't3', 'PT Contoh Satu', '2026-12-17')
    expect(pilihTemplat(d, 'PT Contoh Satu', urutan)).toBe('t3')
    expect(dipakaiLain(d, 't1', 'PT Contoh Dua')).toEqual(['PT Contoh Satu'])
    expect(dipakaiLain(d, 't1', 'PT CONTOH SATU')).toEqual([])
    d = catatPemakaian(d, 't2', 'PT Contoh Dua', '2026-12-17')
    expect(pilihTemplat(d, 'PT Contoh Tiga', urutan)).toBe(null)
    expect(pilihTemplat(d, '', urutan)).toBe(null)
  })
})
