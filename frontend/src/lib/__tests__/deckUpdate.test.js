import { describe, expect, it } from 'vitest'
import PptxGenJS from 'pptxgenjs'
import { THEMES } from '../deckThemes.js'
import { tglWib, collectUpdate, awalPeriode, dalamPeriode, hargaPeriode, susunUpdate, kalimatUpdate, buildUpdateDeck, updateFileName } from '../deckUpdate.js'

const NOW = Date.parse('2026-12-01T10:00:00Z')
// Data contoh rekaan untuk uji (bukan emiten/angka sungguhan).
const ROWS = [
  { id: 'sb-report-1', ticker: 'ABCD', date: '2026-11-28', title: 'Keterbukaan Informasi Rencana Akuisisi', type: 'pengendali', summary: 'Inti: pengendali baru membeli 60% saham.' },
  { id: 'n-1', ticker: 'ABCD', date: '2026-11-26', title: 'ABCD bidik proyek baru', type: 'lainnya', source: 'Media A' },
  { id: 'n-1', ticker: 'ABCD', date: '2026-11-26', title: 'ABCD bidik proyek baru', type: 'lainnya' },   // duplikat
  { id: 'sb-report-2', ticker: 'ABCD', date: '2026-11-10', title: 'Laporan Bulanan Registrasi', type: 'lainnya' },
  { id: 'sb-report-3', ticker: 'ABCD', date: '2026-09-01', title: 'Kabar lama', type: 'lainnya' },
]
const bar = (d, c, v = 1000) => ({ d, o: c, h: c + 5, l: c - 5, c, v })
const BARS = [bar('2026-10-30', 100, 500), bar('2026-11-03', 102, 500), bar('2026-11-20', 110, 500), bar('2026-11-23', 100, 500),
  bar('2026-11-24', 105, 1000), bar('2026-11-27', 115, 1500), bar('2026-11-30', 120, 2000)]

describe('update perkembangan', () => {
  it('memilih kabar dalam periode, terbaru dulu, tanpa duplikat', () => {
    expect(awalPeriode(7, NOW)).toBe('2026-11-24')
    expect(dalamPeriode(ROWS, 7, NOW).map(u => u.date)).toEqual(['2026-11-28', '2026-11-26'])
    expect(dalamPeriode(ROWS, 30, NOW).length).toBe(3)
  })

  it('harga acuan = penutupan terakhir sebelum periode', () => {
    const h = hargaPeriode(BARS, 7, NOW)
    expect(h.acuan).toBe(100)
    expect(h.akhir).toBe(120)
    expect(h.ubah).toBeCloseTo(0.2)
    expect(h.hari).toBe(3)
    expect(hargaPeriode([], 7, NOW)).toBeNull()
  })

  it('menyusun ringkasan dan presentasi biasa serta infografis', async () => {
    const { jsPDF } = await import('jspdf')
    const { deckToPdf } = await import('../deckPdf.js')
    const th = Object.values(THEMES).flat()[0]
    for (const hari of [7, 30]) {
      const U = susunUpdate({ t: 'ABCD', name: 'PT Abcd Tbk', rows: ROWS, bars: BARS, hari, now: NOW })
      expect(U.nRep).toBe(hari === 7 ? 1 : 2)
      expect(kalimatUpdate(U)).toMatch(/keterbukaan.*bersinyal/)
      for (const info of [false, true]) {
        const pres = buildUpdateDeck(PptxGenJS, U, th, { info })
        expect(pres.slides.length).toBe(5)   // sampul, ringkasan, linimasa, harga, penutup
        expect((await deckToPdf(pres, jsPDF)).getNumberOfPages()).toBe(5)
      }
    }
  }, 60000)

  it('tanpa kabar baru tetap jadi, linimasa dilewati', () => {
    const U = susunUpdate({ t: 'ABCD', rows: [], bars: BARS, hari: 7, now: NOW })
    expect(kalimatUpdate(U)).toMatch(/tidak ada berita/)
    expect(buildUpdateDeck(PptxGenJS, U, Object.values(THEMES).flat()[0]).slides.length).toBe(4)
  })

  it('tanggal mengikuti WIB, bukan UTC', () => {
    expect(tglWib(Date.parse('2026-12-01T22:30:00Z'))).toBe('2026-12-02')   // 05.30 WIB 2 Des
    expect(tglWib(Date.parse('2026-12-01T16:59:00Z'))).toBe('2026-12-01')   // 23.59 WIB 1 Des
  })

  it('emiten di luar radar memakai berita-saham, tanpa memanggil laporan radar', async () => {
    const dipanggil = []
    const api = { get: async (p, q) => { dipanggil.push(p)
      if (p === '/api/berita-saham') return { nama: 'PT Abcd Tbk. ', items: ROWS.filter(u => u.id !== 'n-1') }
      if (p === '/api/ohlc') return { bars: BARS }
      throw new Error('tidak tersedia di versi publik') } }
    const U = await collectUpdate('ABCD', 30, { store: { items: [], updates: [] }, api, now: NOW })
    expect(dipanggil).not.toContain('/api/reports')
    expect(U.name).toBe('PT Abcd Tbk.')
    expect(U.nRep).toBe(2)
    expect(U.harga.akhir).toBe(120)
    expect(U.radar).toBe(false)
  })

  it('nama berkas', () => {
    expect(updateFileName('ABCD', 7, '2026-12-01', { name: 'Biru Laut' })).toBe('ABCD_Update-1-Minggu_2026-12-01_Biru-Laut.pptx')
    expect(updateFileName('ABCD', 30, '2026-12-01', { name: 'Biru Laut' }, true)).toBe('ABCD_Update-1-Bulan_Infografis_2026-12-01_Biru-Laut.pptx')
  })
})
