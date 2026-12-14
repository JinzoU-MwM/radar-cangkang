import { describe, expect, it } from 'vitest'
import { bacaRekening, periksaRekening, deteksiBank } from '../rekeningKoran.js'

// Data fiktif berformat BCA: dua periode dalam satu berkas, debit bertanda DB, kredit tanpa tanda, saldo hanya
// tercetak di sebagian baris, ringkasan di akhir tiap bulan.
const baris = [
  'REKENING TAHAPAN', 'PERIODE  :  JANUARI 2025',
  '01/01  SALDO AWAL  1,000,000.00',
  '02/01  BI-FAST CR BIF TRANSFER DR  500,000.00',
  '03/01  TRSF E-BANKING DB  100,000.00  DB', '03/01  TARIKAN ATM 03/01  50,000.00  DB',
  '04/01  BYR VIA E-BANKING  10,000.00  DB', '04/01  TRANSAKSI DEBIT QR  20,000.00  DB',
  '05/01  SETORAN TUNAI  200,000.00  1,520,000.00',
  'SALDO AWAL  :  1,000,000.00', 'MUTASI CR  :  700,000.00  2', 'MUTASI DB  :  180,000.00  4', 'SALDO AKHIR  :  1,520,000.00',
  'PERIODE  :  FEBRUARI 2025',
  '01/02  SALDO AWAL  1,520,000.00',
  '02/02  TRSF E-BANKING DB  300,000.00  DB', '03/02  KR OTOMATIS  80,000.00  1,300,000.00',
  'SALDO AWAL  :  1,520,000.00', 'MUTASI CR  :  80,000.00  1', 'MUTASI DB  :  300,000.00  1', 'SALDO AKHIR  :  1,300,000.00',
]

describe('rekening koran BCA beberapa bulan dalam satu berkas', () => {
  it('kredit tanpa tanda terbaca, ringkasan bulan dijumlah, saldo akhir dari bulan terakhir', () => {
    const { trx, info } = bacaRekening(baris, { tahun: 2025 })
    expect(trx.filter(t => t.arah === 'K').map(t => t.nominal)).toEqual([500000, 200000, 80000])
    expect(info).toMatchObject({ saldoAwal: 1000000, saldoAkhir: 1300000, totalK: 780000, totalD: 480000 })
    expect(periksaRekening(trx, info).status).toBe('cocok')
  })
  it('kop "REKENING TAHAPAN" dikenali sebagai BCA', () => {
    expect(deteksiBank('REKENING TAHAPAN\nKCU BANGKALAN')).toBe('BCA')
  })
})
