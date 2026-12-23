import { describe, it, expect } from 'vitest'
import { bacaRekening, trxDariTabel, deteksiBank, periksaRekening } from '../rekeningKoran.js'

describe('perbaikan baca rekening (BJB, Mandiri ekspor, BCA/BSI)', () => {
  it('trxDariTabel: kolom DB/CR tidak tertukar dengan kolom Debet dan menerima D/K serta C/D', () => {
    const bjb = trxDariTabel([
      ['No', 'Tanggal', 'Keterangan', 'Mutasi', 'DB/CR', 'Saldo'],
      ['1', '20/01/2025', 'SETORAN UMROH', '18,500,000.00', 'K', '20,393,000.00'],
      ['2', '25/01/2025', 'Biaya Adm', '6,000.00', 'D', '20,387,000.00'],
    ])
    expect(bjb.map(x => [x.arah, x.nominal, x.saldo])).toEqual([
      ['K', 18500000, 20393000],
      ['D', 6000, 20387000],
    ])
    const mandiri = trxDariTabel([
      ['Tanggal', 'Keterangan', 'Jenis Trans', 'Amount', 'Saldo'],
      ['2025-01-02', 'SETORAN', 'C', '135000000.00', '515384494.97'],
      ['2025-01-02', 'PEMBAYARAN', 'D', '212000000.00', '303384494.97'],
    ])
    expect(mandiri.map(x => [x.arah, x.nominal, x.saldo])).toEqual([
      ['K', 135000000, 515384494.97],
      ['D', 212000000, 303384494.97],
    ])
  })

  it('bacaRekening: baris ekspor tabel Mandiri tanpa koma ribuan dan tanggal ISO di tengah (termasuk remark kosong)', () => {
    const { trx } = bacaRekening([
      'PT CONTOH WISATA  1630001000001  2025-01-02  16307 SA Cash Deposit  C  SETORAN UMROH  135000000.00  515384494.97',
      'PT CONTOH WISATA  1630001000001  2025-01-02  16307 SA Overbooking CA  D  PEMBAYARAN TIKET  212000000.00  303384494.97',
      'PT CONTOH WISATA  1630001000001  2025-01-19  99105 ATMLINK DR Transfer  D  6500.00  303377994.97',
    ])
    expect(trx).toHaveLength(3)
    expect(trx[0]).toMatchObject({ tgl: '02/01/2025', nominal: 135000000, arah: 'K', saldo: 515384494.97 })
    expect(trx[1]).toMatchObject({ tgl: '02/01/2025', nominal: 212000000, arah: 'D', saldo: 303384494.97 })
    expect(trx[2]).toMatchObject({ tgl: '19/01/2025', nominal: 6500, arah: 'D', saldo: 303377994.97 })
    expect(periksaRekening(trx, {}).status).toBe('cocok')
  })

  it('bacaRekening: SALDO AKHIR eksplisit mengalahkan tebakan dari SALDO AWAL ganda', () => {
    const { info } = bacaRekening([
      '01/02 SALDO AWAL 349,000.00',
      '04/02 TRSF E-BANKING CR 20,000,000.00 20,349,000.00',
      'SALDO AWAL : 349,000.00',
      'SALDO AKHIR : 20,349,000.00',
    ], { tahun: 2025 })
    expect(info.saldoAwal).toBe(349000)
    expect(info.saldoAkhir).toBe(20349000)
  })

  it('bacaRekening: gabungan beberapa bulan BSI memakai Ending Balance bulan terakhir', () => {
    const { info } = bacaRekening([
      'Period : 20250101 s/d 20250131',
      'Beginning Balance (20250101) : 10,000,000.00',
      'Ending Balance (20250131) : 4,000,000.00',
      'Period : 20251201 s/d 20251231',
      'Beginning Balance (20251201) : 4,000,000.00',
      'Ending Balance (20251231) : 15,500,000.00',
    ], { tahun: 2025 })
    expect(info.saldoAwal).toBe(10000000)
    expect(info.saldoAkhir).toBe(15500000)
  })

  it('deteksiBank: nama nasabah PT ... MANDIRI tidak salah terbaca sebagai bank MANDIRI', () => {
    expect(deteksiBank('Nama Nasabah : PT CONTOH WISATA MANDIRI\nNama Produk : TABUNGAN IB MASLAHAH')).toBe('BJB')
    expect(deteksiBank('PT BANK MANDIRI (PERSERO) TBK\nREKENING KORAN')).toBe('MANDIRI')
  })
})
