import { describe, it, expect } from 'vitest'
import { pesanGagalPdf } from '../bacaBerkas.js'
import { invoiceManual } from '../invoice.js'

const galat = (name, message) => Object.assign(new Error(message), { name })

describe('pesanGagalPdf', () => {
  it('PDF terkunci: minta kata sandi, atau sebut sandi salah bila sudah diisi', () => {
    expect(pesanGagalPdf(galat('PasswordException', 'No password given'))).toBe('PDF dikunci kata sandi: isi kata sandi lalu klik Baca ulang.')
    expect(pesanGagalPdf(galat('PasswordException', 'Incorrect Password'), { sandi: 'contoh123' })).toMatch(/^Kata sandi PDF salah/)
  })
  it('PDF rusak tidak menampilkan pesan Inggris pdf.js', () => {
    const p = pesanGagalPdf(galat('InvalidPDFException', 'Invalid PDF structure.'))
    expect(p).not.toMatch(/Invalid/)
    expect(p).toMatch(/bukan PDF yang utuh/)
  })
  it('galat lain tetap disebut', () => {
    expect(pesanGagalPdf(new Error('kanvas habis'))).toBe('Gagal dibaca: kanvas habis')
  })
})

describe('invoiceManual: note pembayaran urut tanggal', () => {
  it('baris diisi tidak urut menjadi urut tanggal; tanpa tanggal di akhir; tanggal invoice = bayar pertama', () => {
    const [inv] = invoiceManual([{ id: 'x', kepada: 'Grup Contoh', pax: 2, harga: '30.000.000', diskon: '', bayar: [
      { tanggal: '2025-03-10', ket: 'BANK B', nominal: '20.000.000' },
      { tanggal: '', ket: 'TUNAI', nominal: '5.000.000' },
      { tanggal: '2025-02-01', ket: 'BANK A', nominal: '35.000.000' },
    ] }])
    expect(inv.bayar.map(b => b.bank)).toEqual(['BANK A', 'BANK B', 'TUNAI'])
    expect(inv.tgl).toBe('01/02/2025')
    expect(inv.total).toBe(60_000_000)
  })
})
