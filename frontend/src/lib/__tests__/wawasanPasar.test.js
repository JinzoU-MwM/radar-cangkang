import { describe, expect, it } from 'vitest'
import { BAGIAN } from '../wawasan.js'
import { PILIHAN, fasePasar, kondisiPasar, urutanPasar } from '../wawasanPasar.js'

const semuaId = new Set(BAGIAN.flatMap(b => b.kurang.map(k => k.id)))

describe('fase pasar dari EMA', () => {
  it('empat fase', () => {
    expect(fasePasar({ harga: 5390, ema50: 5499, ema200: 6423 })).toBe('turun')
    expect(fasePasar({ harga: 5600, ema50: 5499, ema200: 6423 })).toBe('pulih')
    expect(fasePasar({ harga: 7200, ema50: 7000, ema200: 6800 })).toBe('naik')
    expect(fasePasar({ harga: 6900, ema50: 6700, ema200: 6800 })).toBe('datar')
    expect(fasePasar({ harga: 6900 })).toBeNull()
    expect(fasePasar(null)).toBeNull()
  })
})

describe('kondisi pasar', () => {
  it('fakta angka dari data asli', () => {
    const k = kondisiPasar({
      tek: { harga: 5390.36, tanggal: '2026-11-30', ema50: 5499.3, ema200: 6422.8, tinggi52: 9174.47 },
      flow: { asing: -932270623800, bulanNama: 'November' },
    })
    expect(k.fase).toBe('turun')
    expect(k.label).toBe('Tren turun')
    expect(k.fakta[0]).toContain('di bawah EMA200')
    expect(k.fakta[1]).toContain('41% di bawah puncak 52 minggu')
    expect(k.fakta[2]).toMatch(/^Asing net jual Rp932,3 M di bulan November/)
    expect(k.asingJual).toBe(true)
  })
  it('tanpa data teknikal: null', () => {
    expect(kondisiPasar({})).toBeNull()
  })
})

describe('urutan sesuai pasar', () => {
  it('semua topik pilihan ada di Wawasan dan tidak dobel', () => {
    for (const [fase, daftar] of Object.entries(PILIHAN)) {
      const ids = daftar.map(([id]) => id)
      expect(new Set(ids).size, fase).toBe(ids.length)
      for (const id of ids) expect(semuaId.has(id), `${fase}: ${id}`).toBe(true)
    }
  })
  it('topik pilihan di depan dengan alasan, sisanya tetap lengkap', () => {
    const { utama, lain } = urutanPasar('turun')
    expect(utama[0].id).toBe('rek-risiko')
    expect(utama.every(k => k.alasanPasar && k.menu)).toBe(true)
    expect(utama.length + lain.length).toBe(semuaId.size)
    expect(lain.some(k => k.id === 'rek-risiko')).toBe(false)
  })
})
