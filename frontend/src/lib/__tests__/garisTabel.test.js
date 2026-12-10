import { describe, it, expect } from 'vitest'
import { cariGaris, hapusGaris, kotakKolom, kemiringanGambar, putar, ratakanSel, atasTiapBaris } from '../garisTabel.js'

// Gambar buatan: tabel 4 kolom × 4 baris bergaris, plus "teks" kecil di dalam sel.
function gambarTabel(w = 400, h = 300) {
  const g = new Uint8Array(w * h).fill(255)
  for (const y of [40, 100, 160, 220, 280]) for (let x = 20; x < 380; x++) g[y * w + x] = 0
  for (const x of [20, 110, 200, 290, 379]) for (let y = 40; y <= 280; y++) g[y * w + x] = 0
  for (let y = 60; y < 70; y++) for (let x = 130; x < 140; x++) g[y * w + x] = 0     // teks
  return { g, w, h }
}

describe('garis tabel', () => {
  it('menemukan garis, menghapusnya tanpa menghapus teks, dan memberi kotak tiap kolom', () => {
    const { g, w, h } = gambarTabel()
    const garis = cariGaris(g, w, h)
    expect(garis.datar).toEqual([40, 100, 160, 220, 280])
    expect(garis.tegak).toEqual([20, 110, 200, 290, 379])
    expect(kotakKolom(garis).map(k => k.left)).toEqual([23, 113, 203, 293])
    hapusGaris(g, w, h)
    expect(g[40 * w + 200]).toBe(255)
    expect(g[65 * w + 135]).toBe(0)
  })
  it('bukan tabel berbingkai → null', () => {
    const w = 200, h = 100, g = new Uint8Array(w * h).fill(255)
    for (let x = 10; x < 190; x++) g[50 * w + x] = 0
    expect(cariGaris(g, w, h)).toBeNull()
  })
  it('kemiringan diukur dan diluruskan', () => {
    const w = 600, h = 200, g = new Uint8Array(w * h).fill(255)
    const t = Math.tan((0.8 * Math.PI) / 180)
    for (const y0 of [50, 100, 150]) for (let x = 0; x < w; x++) g[Math.round(y0 + x * t) * w + x] = 0
    const s = kemiringanGambar(g, w, h)
    expect(Math.abs((s * 180) / Math.PI - 0.8)).toBeLessThan(0.15)
    const lurus = putar(g, w, h, s)
    const baris = Array.from({ length: h }, (_, y) => { let n = 0; for (let x = 0; x < w; x++) if (lurus[y * w + x] < 200) n++; return n })
    expect(Math.max(...baris)).toBeGreaterThan(w * 0.8)
  })
  it('sel diratakan ke baris tabelnya', () => {
    const batas = [100, 80, 60]
    const tgl = [{ str: '01-11-2024', y: 95 }, { str: '10.44', y: 90 }, { str: '02-11-2024', y: 75 }]
    const nominal = [{ str: '5,000,000.00-', y: 91 }, { str: '10,000.00-', y: 71 }]
    const atas = atasTiapBaris([...tgl, ...nominal], batas)
    expect(ratakanSel(nominal, batas, atas).map(k => k.y)).toEqual([95, 75])
  })
})

import { pecahBaris } from '../garisTabel.js'
describe('pecah baris', () => {
  it('pita berisi dua tanggal dipecah di atas tanggal kedua', () => {
    const kata = [{ str: '01-11-2024', y: 95, h: 6 }, { str: '16.14', y: 88, h: 6 }, { str: '01-11-2024', y: 75, h: 6 }]
    expect(pecahBaris([100, 60], kata)).toEqual([100, 75 + 6 * 0.9, 60])
    expect(pecahBaris([100, 60], kata.slice(0, 2))).toEqual([100, 60])
  })
})
