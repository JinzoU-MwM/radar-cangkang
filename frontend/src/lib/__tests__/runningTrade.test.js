import { describe, expect, it } from 'vitest'
import { bacaOrderbook, bacaTradebook, bukuOrder, jedaSegar, kelasPeristiwa, ketPeristiwa, labelSkor, porsiHaka } from '../runningTrade.js'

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
  it('keterangan peristiwa order book', () => {
    const e = { jenis: 'offer_haka', sisi: 'offer', harga: 106, lot: 9000, turun: true }
    expect(ketPeristiwa(e)).toBe('Tembok offer muncul setelah HAKA (offer) 9.000 lot di Rp106, lalu harga turun 2 fraksi atau lebih')
    expect(kelasPeristiwa(e)).toBe('neg')
    expect(ketPeristiwa({ jenis: 'ditarik', sisi: 'bid', harga: 102, lot: 9000, transaksi: 0 })).toContain('hanya 0 lot')
    expect(kelasPeristiwa({ jenis: 'dimakan' })).toBe('pos')
  })
  it('bacaan order book dan trade book', () => {
    const ob = { bid: [{ harga: 67, lot: 13378 }, { harga: 66, lot: 283982 }], offer: [{ harga: 68, lot: 173694 }, { harga: 69, lot: 202713 }],
      tembokOffer: null, tembokBid: { harga: 66, lot: 283982 } }
    const o = bacaOrderbook(ob)
    expect(o[0]).toContain('Bid terbaik Rp67 (13.378 lot) dan offer terbaik Rp68 (173.694 lot)')
    expect(o[1]).toContain('bid 297.360 lot (44%)')
    expect(o[2]).toContain('Tembok bid 283.982 lot di Rp66')
    expect(bacaOrderbook(null)).toEqual([])
    const tb = { pctHaka: 43, harga: [{ harga: 70, lotHaka: 1470666, lotHaki: 792008 }, { harga: 69, lotHaka: 1392834, lotHaki: 2119769 },
      { harga: 68, lotHaka: 57528, lotHaki: 1243027 }] }
    const t = bacaTradebook(tb)
    expect(t[0]).toContain('43% lot terjadi lewat HAKA')
    expect(t[0]).toContain('relatif seimbang')
    expect(t[1]).toContain('Transaksi terbanyak di Rp69')
    expect(t[1]).toContain('penjual lebih banyak menghajar bid')
    expect(t[2]).toContain('Rentang transaksi Rp68–Rp70')
    expect(bacaTradebook({ harga: [] })).toEqual([])
  })
})
