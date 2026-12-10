import { describe, expect, it } from 'vitest'
import { bacaBerkasRekening } from '../bacaBerkas.js'

// Data fiktif: rekening koran contoh dalam berkas teks.
const berkas = (nama, isi) => new File([isi], nama, { type: 'text/plain' })

describe('berkas teks (.txt)', () => {
  it('mutasi salinan teks (kolom dipisah spasi) terbaca per baris', async () => {
    const isi = [
      'BANK CONTOH  Rekening 1234567890  Periode 01/09/2024 s/d 30/09/2024',
      'Tanggal     Keterangan                 Debet            Kredit           Saldo',
      'Saldo Awal                                                               1,000,000.00',
      '02/09/2024  TRF DARI PT CONTOH                          5,000,000.00     6,000,000.00',
      '05/09/2024  BAYAR LISTRIK             250,000.00                         5,750,000.00',
    ].join('\n')
    const r = await bacaBerkasRekening(berkas('mutasi sept.txt', isi))
    expect(r.trx.map(t => [t.tgl, t.nominal, t.arah])).toEqual([['02/09/2024', 5_000_000, 'K'], ['05/09/2024', 250_000, 'D']])
  })
  it('berkas teks tabel (titik koma) tetap dibaca sebagai tabel; teks catatan tanpa transaksi', async () => {
    const csv = 'Tanggal;Keterangan;Debet;Kredit;Saldo\n02/09/2024;TRF MASUK;0;5000000;6000000\n'
    expect((await bacaBerkasRekening(berkas('mutasi.txt', csv))).trx).toHaveLength(1)
    expect((await bacaBerkasRekening(berkas('AGUSTUS TIDAK ADA KARENA 0.txt', ''))).trx).toHaveLength(0)
  })
})
