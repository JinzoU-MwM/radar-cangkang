import { describe, it, expect } from 'vitest'
import { buatKolamPekerja } from '../ocr.js'

describe('buatKolamPekerja (ocr.js)', () => {
  it('menggagalkan semua pemanggil yang mengantre bila pembuatan pekerja gagal', async () => {
    const err = new Error('gagal muat wasm')
    const { pinjam } = buatKolamPekerja(2, () => Promise.reject(err))
    const hasil = await Promise.allSettled([pinjam(), pinjam(), pinjam(), pinjam()])
    expect(hasil.every(r => r.status === 'rejected' && r.reason === err)).toBe(true)
  })
})
