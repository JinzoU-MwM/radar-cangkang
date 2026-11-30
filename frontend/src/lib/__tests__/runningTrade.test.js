import { describe, expect, it } from 'vitest'
import { bukuOrder, jedaSegar, labelSkor, porsiHaka } from '../runningTrade.js'

describe('running trade', () => {
  it('label skor algo', () => {
    expect(labelSkor(80).teks).toBe('Algo kuat')
    expect(labelSkor(40).kelas).toBe('t-warn')
    expect(labelSkor(10).teks).toBe('Tanda lemah')
    expect(labelSkor(null).teks).toBe('Data belum cukup')
    expect(labelSkor(90, false).teks).toBe('Data belum cukup')
  })
  it('porsi HAKA dan jeda penyegaran', () => {
    expect(porsiHaka({ lotHaka: 300, lotHaki: 100 })).toEqual({ haka: 300, haki: 100, pctHaka: 75 })
    expect(porsiHaka({})).toBeNull()
    expect(jedaSegar({ jamBursa: true, publik: false })).toBe(5000)
    expect(jedaSegar({ jamBursa: true, publik: true })).toBe(60000)
    expect(jedaSegar({ jamBursa: false })).toBe(0)
  })
  it('order book: offer terbalik di atas, bid di bawah, tembok ditandai', () => {
    const b = bukuOrder({ offer: [{ harga: 105, lot: 9000 }, { harga: 106, lot: 10 }], bid: [{ harga: 104, lot: 5 }], tembokOffer: { harga: 105 } })
    expect(b.map(x => [x.sisi, x.harga, x.tembok])).toEqual([['offer', 106, false], ['offer', 105, true], ['bid', 104, false]])
    expect(bukuOrder(null)).toEqual([])
  })
})
