import { describe, expect, it } from 'vitest'
import { statusBerkas, perluPeriksa, hitungBerkas, kelompokBerkas, teksRingkas, teksCatatan, folderBerkas, dariFolder, lengkapiDariFolder } from '../daftarBerkas.js'

// Data fiktif: bank dan nomor rekening contoh, bukan rekening sungguhan.
const B = (bank, rekening, jumlah, status, galat = '') => ({ bank, rekening, jumlah, galat, periksa: status ? { status } : null })
const daftar = [
  B('BCA', '000-111-222', 40, 'cocok'),
  B('Mandiri', '9990001112', 30, 'periksa'),
  B('bca', '000111222', 25, 'cocok'),
  B('', '', 0, null, 'Gagal dibaca'),
  B('BSI', '7770001', 12, 'tak-teruji'),
  B('BCA', '000111333', 5, null),
]

describe('statusBerkas', () => {
  it('galat mendahului status periksa', () => {
    expect(statusBerkas(B('BCA', '1', 1, 'cocok', 'x'))).toBe('gagal')
    expect(statusBerkas(B('BCA', '1', 1, 'periksa'))).toBe('periksa')
    expect(statusBerkas(B('BCA', '1', 0, null))).toBe('membaca')
    expect(perluPeriksa(daftar[1])).toBe(true)
    expect(perluPeriksa(daftar[3])).toBe(true)
    expect(perluPeriksa(daftar[0])).toBe(false)
  })
})

describe('hitungBerkas', () => {
  it('menjumlah transaksi dan status', () => {
    expect(hitungBerkas(daftar)).toEqual({ berkas: 6, trx: 112, cocok: 2, periksa: 1, gagal: 1, takTeruji: 1, membaca: 1, catatan: 0 })
  })
})

describe('kelompokBerkas', () => {
  const k = kelompokBerkas(daftar)
  it('satu kelompok per bank + rekening, tanpa peduli huruf dan tanda baca', () => {
    expect(k.map(x => x.nama)).toEqual(['BCA 000-111-222', 'BCA 000111333', 'BSI 7770001', 'Mandiri 9990001112', 'Lainnya'])
    expect(k[0].isi.map(x => x.no)).toEqual([1, 3])
    expect(k[0]).toMatchObject({ berkas: 2, trx: 65, cocok: 2, periksa: 0 })
    expect(k[3]).toMatchObject({ berkas: 1, periksa: 1 })
  })
  it('berkas tanpa bank dan rekening masuk Lainnya di akhir', () => {
    expect(k.at(-1)).toMatchObject({ lain: true, berkas: 1, gagal: 1 })
  })
  it('rekening tanpa bank tetap dikelompokkan per rekening', () => {
    expect(kelompokBerkas([B('', '123', 1, 'cocok')])[0]).toMatchObject({ lain: false, nama: 'tanpa bank 123' })
  })
})

describe('teksRingkas', () => {
  it('ringkasan untuk tab', () => {
    expect(teksRingkas([])).toBe('')
    expect(teksRingkas(daftar)).toBe('6 berkas · 1 dibaca · 2 PERIKSA')
    expect(teksRingkas([daftar[0], daftar[2]])).toBe('2 berkas · semua COCOK')
    expect(teksRingkas([daftar[0], daftar[4]])).toBe('2 berkas')
  })
})

describe('berkas teks sebagai catatan', () => {
  it('isi atau nama berkas jadi catatan; tidak dihitung PERIKSA', () => {
    expect(teksCatatan('AGUSTUS TIDAK ADA KARENA 0.txt', '')).toBe('AGUSTUS TIDAK ADA KARENA 0')
    expect(teksCatatan('catatan.txt', '  Rekening ditutup Juni.\n')).toBe('Rekening ditutup Juni.')
    const daftar = [{ catatan: 'Agustus 0', galat: '' }, { bank: 'BSI', jumlah: 3, periksa: { status: 'cocok' } }]
    expect(statusBerkas(daftar[0])).toBe('catatan')
    expect(perluPeriksa(daftar[0])).toBe(false)
    expect(teksRingkas(daftar)).toBe('2 berkas · semua COCOK')
  })
})

describe('unggah folder', () => {
  // Pendeteksi bank sederhana untuk tes.
  const bank = t => (/\bBSI\b/.test(t) ? 'BSI' : /MANDIRI/.test(t) ? 'MANDIRI' : '')
  it('bank dan rekening dari nama folder; nomor lengkap dari berkas sefolder', () => {
    expect(folderBerkas('2024/BANK BSI 3305/1. JANUARI.pdf')).toBe('BANK BSI 3305')
    expect(folderBerkas('JANUARI.pdf')).toBe('')
    expect(dariFolder('BANK MANDIRI USD 5079', bank)).toEqual({ bank: 'MANDIRI', rekening: '5079' })
    const daftar = [
      { jalur: '2024/BANK BSI 3305/1.pdf', bank: 'MANDIRI', rekening: '' },
      { jalur: '2024/BANK BSI 3305/2.pdf', bank: 'BSI', rekening: '7200003305' },
      { jalur: '2024/BANK BSI 3507/catatan.txt', bank: '', rekening: '' },
      { jalur: '', bank: 'BCA', rekening: '123' },
    ]
    lengkapiDariFolder(daftar, bank)
    expect(daftar.map(b => [b.bank, b.rekening])).toEqual([['BSI', '7200003305'], ['BSI', '7200003305'], ['BSI', '3507'], ['BCA', '123']])
  })
  it('folder bank di atas subfolder; nomor dokumen di subfolder dipertahankan', () => {
    const daftar = [
      { jalur: '2025/BANK MANDIRI 0111/SUB/1.pdf', bank: '', rekening: '1660000000001' },
      { jalur: '2025/BANK MANDIRI 0111/SUB/2.pdf', bank: '', rekening: '' },
    ]
    lengkapiDariFolder(daftar, bank)
    expect(daftar.map(b => [b.bank, b.rekening])).toEqual([['MANDIRI', '1660000000001'], ['MANDIRI', '0111']])
  })
})
