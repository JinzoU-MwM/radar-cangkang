import { describe, expect, it } from 'vitest'
import { alasanBuang } from '../rekeningKoran.js'
import { trxDariExcel } from '../penggabungan.js'

// Keterangan fiktif berformat BCA.
describe('transaksi yang tidak dimasukkan', () => {
  const t = ket => ({ ket, arah: 'K', nominal: 10_000_000, tgl: '05/03/2025' })
  it('setoran via CDM = setoran tunai, setoran dari rekening lain = pindah buku', () => {
    expect(alasanBuang(t('SETORAN VIA CDM 16/07 WSID:ZJ2C1 BUDI'))).toBe('setoran tunai')
    expect(alasanBuang(t('SETORAN TUNAI SETOR 1234'))).toBe('setoran tunai')
    expect(alasanBuang(t('SETORAN TRSF DR 1234567890 1234'))).toBe('pindah buku')
    expect(alasanBuang(t('REFUND TIKET BUDI'))).toBe('refund')
    expect(alasanBuang(t('TRSF E-BANKING CR pelunasan haji BUDI'))).toBe('haji')
    expect(alasanBuang(t('TRSF E-BANKING CR dp umroh haji BUDI'))).not.toBe('haji')
    expect(alasanBuang(t('TRSF E-BANKING CR masok 70 jutah umr oh haji BUDI'))).not.toBe('haji')
    expect(alasanBuang(t('TRSF E-BANKING CR biaya umroh BUDI'))).not.toMatch(/setoran|pindah|refund|haji/)
  })
  it('Excel unggahan: baris setoran, pindah buku, refund, dan haji dibuang', () => {
    const data = [['Tanggal', 'Remark', 'Credit'], ['01/03/2025', 'SETORAN TRSF DR 1234567890', 120_000_000], ['02/03/2025', 'SETORAN VIA CDM BUDI', 9_000_000],
      ['03/03/2025', 'TRSF E-BANKING CR biaya umroh SITI', 30_000_000], ['04/03/2025', 'REFUND BUDI', 5_000_000], ['05/03/2025', 'BI-FAST CR pelunasan haji ANI', 50_000_000]]
    expect(trxDariExcel([{ sheet: 'Pendapatan BCA', data }]).map(r => r.nominal)).toEqual([30_000_000])
  })
})
