import { describe, expect, it } from 'vitest'
import { susunKlasemen, perbaruiJejak } from '../klasemen.js'

const now = Date.parse('2026-12-04T10:00:00')
const items = [
  { ticker: 'AAAA', name: 'A', stage: 'spa', flags: { akuisisi: true }, mcap: 80, price: 50, ctrlPct: 18, float: 60,
    tender: { end: '2026-12-10' } },
  { ticker: 'BBBB', name: 'B', stage: 'tender', flags: { akuisisi: true, kbli: true }, mcap: 2000, price: 900 },
  { ticker: 'CCCC', name: 'C', stage: 'radar', flags: {}, mcap: 3000, price: 1500 },
]

describe('klasemen', () => {
  it('urut skor, agenda terdekat, faktor, dan skor cangkang', () => {
    const r = susunKlasemen(items, { now, urut: 'skor', updates: [{ id: 'sb-report-1', ticker: 'BBBB', date: '2026-12-02', title: 'Perubahan Pengurus' }] })
    expect(r.map(x => x.t)).toEqual(['AAAA', 'BBBB', 'CCCC'])   // 25+10+10 = 45, 40, 0
    expect(r[0]).toMatchObject({ pos: 1, skor: 45, agenda: { label: 'Akhir PTW', date: '2026-12-10', hari: 6 } })
    expect(r[0].faktor.map(f => f.label)).toEqual(['Perubahan pengendalian', 'Kapitalisasi mikro', 'Harga rendah'])
    expect(r[0].cangkang.skor).toBe(25 + 20 + 10)
    expect(r[1].peringatan.map(w => w.aturan.k)).toEqual(['pengurus'])
    expect(r.every(x => x.gerak === null && !x.baru)).toBe(true)
  })

  it('perubahan posisi terhadap jejak hari sebelumnya', () => {
    const r = susunKlasemen(items, { now, urut: 'skor', jejak: { AAAA: 2, BBBB: 1 } })
    expect(r.map(x => [x.t, x.gerak, x.baru])).toEqual([['AAAA', 1, false], ['BBBB', -1, false], ['CCCC', null, true]])
    expect(susunKlasemen(items, { now, urut: 'cangkang' })[0].t).toBe('AAAA')
  })

  it('skor potensi gabungan dengan katalis, peringatan, dan sikap analis', () => {
    const r = susunKlasemen(items, { now, sikapOf: t => (t === 'BBBB' ? 'Hindari' : t === 'AAAA' ? 'Asimetri positif' : ''),
      updates: [{ id: 'sb-report-1', ticker: 'BBBB', date: '2026-12-02', title: 'Rencana perubahan pengendalian tidak langsung' }] })
    const a = r.find(x => x.t === 'AAAA').potensi, b = r.find(x => x.t === 'BBBB').potensi
    // AAAA: 45×0,5=23 + cangkang 55×0,2=11 + tahap 10 + PTW 6 hari 10 + sikap 10 = 64
    expect(a).toMatchObject({ skor: 64, tingkat: 'tinggi' })
    // BBBB: 40×0,5=20 + tahap 10 + peringatan tinggi 10 − sikap 10 = 30
    expect(b).toMatchObject({ skor: 30, tingkat: 'sedang' })
    expect(r[0].t).toBe('AAAA')
  })

  it('jejak diganti per hari, bukan per muat ulang', () => {
    const j1 = perbaruiJejak(null, { A: 1 }, now)
    expect(j1).toEqual({ hari: '2026-12-04', pos: { A: 1 }, prev: {} })
    const j2 = perbaruiJejak({ hari: '2026-12-03', pos: { A: 2 }, prev: {} }, { A: 1 }, now)
    expect(j2.prev).toEqual({ A: 2 })
    expect(perbaruiJejak(j2, { A: 3 }, now).prev).toEqual({ A: 2 })
  })
})
