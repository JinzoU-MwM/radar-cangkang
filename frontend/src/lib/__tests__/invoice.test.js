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
    // Note pembayaran panjang (60 transfer) dilanjutkan ke halaman berikutnya.
    const banyak = susunInvoice(Array.from({ length: 60 }, (_, i) => trx(`${(i % 28) + 1}/0${(i % 9) + 1}/2025`, 'Grup Contoh', 1_000_000 + i)))
    expect(banyak).toHaveLength(1)
    expect(invoicePdf(banyak, { isian: { ruangAtas: 60 } }, jsPDF).getNumberOfPages()).toBeGreaterThanOrEqual(3)
    expect(invoicePdfName(daftar.slice(0, 1))).toBe('Invoice-INV-001-VI-2025.pdf')
    expect(rp(266_000_000)).toBe('Rp 266.000.000')
    // Tema: pilihan tetap, atau bergiliran per invoice; semua tema bisa dipakai.
    expect(temaUntuk('marun', 3).k).toBe('marun')
    expect([0, 1, 5].map(i => temaUntuk('acak', i).k)).toEqual(['teal', 'navy', 'teal'])
    expect(temaUntuk('tidak-ada', 0).k).toBe('teal')
    for (const t of TEMA) expect(invoicePdf(daftar, { isian: { tema: t.k } }, jsPDF).getNumberOfPages()).toBe(2)
  })
  it('isi manual tanpa rekening koran: sub total = pax x harga, total = sub total - diskon, note dari isian', () => {
    const [a, b] = invoiceManual([
      { id: 'a', kepada: ' Grup Contoh ', tanggal: '2025-06-20', uraian: 'Paket Umrah 02 Agu 2025', pax: 8, harga: '33.250.000', diskon: '',
        bayar: [{ tanggal: '2025-06-23', nominal: 135_000_000 }, { tanggal: '2025-06-30', ket: 'BCA', nominal: '91000000' }, { tanggal: '', nominal: '' }] },
      { id: 'b', kepada: 'Andi Pratama', tanggal: '2025-07-01', nomor: 'X-9', pax: 0, harga: 10_000_000, diskon: 500_000 },
    ], { pola: '{n}/RK/{bln}/{thn}', mulai: 28 })
    expect(a).toMatchObject({ nomor: '028/RK/VI/2025', tanggal: '20 Jun 2025', kepada: 'Grup Contoh', pax: 8, harga: 33_250_000, subtotal: 266_000_000, diskon: 0, total: 266_000_000 })
    expect(a.bayar).toEqual([{ tanggal: '23 Jun 2025', bank: '', nominal: 135_000_000 }, { tanggal: '30 Jun 2025', bank: 'BCA', nominal: 91_000_000 }])
    expect(b).toMatchObject({ nomor: 'X-9', pax: 1, subtotal: 10_000_000, total: 9_500_000, bayar: [] })
    expect(invoicePdf([a, b], { isian: {} }, jsPDF).getNumberOfPages()).toBe(2)
  })
})
