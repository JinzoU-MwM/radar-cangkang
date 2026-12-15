import { describe, it, expect } from 'vitest'
import { pesanGagalPdf, bacaSheetExcel } from '../bacaBerkas.js'
import { invoiceGabung } from '../penggabungan.js'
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

describe('bacaSheetExcel', () => {
  it('Excel rusak: pesan Indonesia, bukan pesan Inggris pembaca Excel', async () => {
    const rusak = async () => { throw new Error("Can't find end of central directory : is this a zip file ?") }
    await expect(bacaSheetExcel({ name: 'contoh.xlsx' }, rusak)).rejects.toThrow(/^Berkas Excel tidak bisa dibaca/)
  })
  it('Excel utuh: hasil pembaca diteruskan apa adanya', async () => {
    const sheets = [{ sheet: 'Pendapatan', data: [['a']] }]
    expect(await bacaSheetExcel({ name: 'contoh.xlsx' }, async () => sheets)).toBe(sheets)
  })
})

describe('invoiceGabung note pembayaran', () => {
  it('urut tanggal, baris tanpa tanggal terbaca di akhir', () => {
    const rows = [{ tgl: '05/02/2025', bank: 'BSI', nominal: 1 }, { tgl: '', bank: 'BSI', nominal: 2 }, { tgl: '01/02/2025', bank: 'BSI', nominal: 3 }]
    const [inv] = invoiceGabung([{ tgl: '20/02/2025', status: 'cocok', pax: 1, harga: 3, diskon: 0, rows }])
    expect(inv.bayar.map(b => b.nominal)).toEqual(['3', '1', '2'])
  })
})
