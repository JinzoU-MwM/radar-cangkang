import { describe, it, expect } from 'vitest'
import { tanggalPanjang, nomorInvoice, terbilang, susunInvoice, kunciTrx } from '../invoice.js'

describe('invoice', () => {
  it('tanggal panjang dan nomor dari pola', () => {
    expect(tanggalPanjang('05/01/2025')).toBe('5 Januari 2025')
    expect(tanggalPanjang('2025-01-05')).toBe('2025-01-05')
    expect(nomorInvoice('INV/{n}/{bln}/{thn}', 7, '15/12/2025')).toBe('INV/007/XII/2025')
    expect(nomorInvoice('{thn}{bulan}-{n}', 12, '03/02/2025')).toBe('202502-012')
  })
  it('terbilang', () => {
    expect(terbilang(1_250_000)).toBe('satu juta dua ratus lima puluh ribu rupiah')
    expect(terbilang(11_000)).toBe('sebelas ribu rupiah')
    expect(terbilang(1_115)).toBe('seribu seratus lima belas rupiah')
    expect(terbilang(46_425_008)).toBe('empat puluh enam juta empat ratus dua puluh lima ribu delapan rupiah')
    expect(terbilang(2_000_000_000)).toBe('dua miliar rupiah')
    expect(terbilang(0)).toBe('nol rupiah')
  })
  it('susun dari baris sampel: nama pihak, uraian bawaan, isian pengguna, baris dilewati', () => {
    const rows = [
      { tgl: '05/01/2025', ket: 'Transfer Dari Budi Santoso via BRImo 8888301', nominal: 20_000_000, bank: 'BRI' },
      { tgl: '06/02/2025', ket: 'Transfer Dari Sari Wulandari via BRImo 8888302', nominal: 10_000_000, bank: 'BRI' },
      { tgl: '07/03/2025', ket: 'Transfer Dari Andi Pratama via BRImo 8888303', nominal: 5_000_000, bank: 'BRI' },
    ]
    const ubah = { [kunciTrx(rows[1])]: { pakai: false }, [kunciTrx(rows[2])]: { kepada: 'PT Contoh Fiktif', uraian: 'Paket B' } }
    const inv = susunInvoice(rows, { pola: 'INV/{n}/{bln}/{thn}', mulai: 1, uraian: 'Paket umroh' }, ubah)
    expect(inv.map(x => x.nomor)).toEqual(['INV/001/I/2025', 'INV/002/III/2025'])
    expect(inv[0]).toMatchObject({ kepada: 'Budi Santoso', uraian: 'Paket umroh', jumlah: 20_000_000, tanggal: '5 Januari 2025' })
    expect(inv[1]).toMatchObject({ kepada: 'PT Contoh Fiktif', uraian: 'Paket B' })
  })
})
