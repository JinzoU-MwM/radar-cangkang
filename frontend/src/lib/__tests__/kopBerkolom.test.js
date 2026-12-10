import { describe, expect, it } from 'vitest'
import { bacaRekening, periksaRekening } from '../rekeningKoran.js'

describe('kop berkolom (label di atas angka)', () => {
  const baris = [
    'Period  Currency  Branch',
    '01 Jan 2025 - 28 Feb 2025  IDR  CABANG CONTOH',
    'Opening Balance  No. of Debit  Total Amount Debited',
    '1,000,000.00  1  250,000.00',
    'Closing Balance  No. of Credit  Total Amount Credited',
    '1,250,000.00  1  500,000.00',
    'Posting Date  Remark  Reference No.  Debit  Credit  Balance',
    '05 Jan 2025,  TRANSFER MASUK  -  0.00  500,000.00  1,500,000.00',
    '10 Feb 2025,  BIAYA CONTOH  -  250,000.00  0.00  1,250,000.00',
  ]
  it('saldo, total, dan periode terbaca; baris periode bukan transaksi', () => {
    const r = bacaRekening(baris)
    expect(r.info).toMatchObject({ saldoAwal: 1_000_000, saldoAkhir: 1_250_000, totalD: 250_000, totalK: 500_000, dari: '01/01/2025', sampai: '28/02/2025' })
    expect(r.trx.map(t => [t.tgl, t.nominal, t.arah])).toEqual([['05/01/2025', 500_000, 'K'], ['10/02/2025', 250_000, 'D']])
    expect(periksaRekening(r.trx, r.info).status).toBe('cocok')
  })
})
