import { describe, expect, it } from 'vitest'
import { namaPtDariJalur, namaUnduhan } from '../daftarBerkas.js'

describe('nama unduhan', () => {
  it('nama PT dari jalur folder', () => {
    expect(namaPtDariJalur(['PT CONTOH MAJU/MUTASI REKENING/2025/BANK BCA 1234/1. JANUARI.pdf'])).toBe('PT CONTOH MAJU')
    expect(namaPtDariJalur(['BANK BCA 1234/1. JANUARI.pdf', ''])).toBe('')
  })
  it('format nama berkas', () => {
    expect(namaUnduhan('PT CONTOH MAJU', 'Rekening Koran', 'xlsx')).toBe('PT CONTOH MAJU - Rekening Koran.xlsx')
    expect(namaUnduhan('', 'Invoice', 'pdf')).toBe('Sampling - Invoice.pdf')
    expect(namaUnduhan('PT A/B', 'Invoice', 'pdf')).toBe('PT A B - Invoice.pdf')
  })
})
