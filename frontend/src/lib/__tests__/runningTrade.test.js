import { describe, expect, it } from 'vitest'
import { kelasSinyal, ringkasSinyal, dataChart, barisArus, kelasArus, alurPerMenit, bacaOrderbook, bacaTradebook, barisOrderbook, bukuOrder, infoQuote, jamMenit, jedaSegar, kelasPeristiwa, ketPeristiwa, labelSkor, porsiHaka, posisiAkum, warnaHarga } from '../runningTrade.js'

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
    expect(o[1]).toContain('relatif seimbang')
    expect(o[2]).toContain('Tembok bid 283.982 lot di Rp66')
    expect(bacaOrderbook(null)).toEqual([])
    const tb = { pctHaka: 43, harga: [{ harga: 70, lotHaka: 1470666, lotHaki: 792008 }, { harga: 69, lotHaka: 1392834, lotHaki: 2119769 },
      { harga: 68, lotHaka: 57528, lotHaki: 1243027 }] }
    const t = bacaTradebook(tb)
    expect(t[0]).toContain('43% lot terjadi lewat HAKA')
    expect(t[1]).toContain('Transaksi terbanyak di Rp69')
    expect(t[1]).toContain('penjual lebih banyak menghajar bid')
    expect(t[2]).toContain('Rentang transaksi Rp68–Rp70')
    expect(bacaTradebook({ harga: [] })).toEqual([])
  })
  it('gaya Stockbit: data asli SMKM 30 Nov 2026', () => {
    // Angka dari layar Stockbit dan /api/running-trade pukul 14.53 (sama persis).
    const ob = { prev: 74, bid: [{ harga: 75, lot: 490, antrean: 3 }, { harga: 74, lot: 20, antrean: 1 }],
      offer: [{ harga: 76, lot: 1395, antrean: 6 }, { harga: 77, lot: 1555, antrean: 7 }, { harga: 81, lot: 48564, antrean: 24 }],
      tembokOffer: { harga: 81 }, info: { open: '74', high: '78', low: '74', volume: '259000', value: '19430000', average: '75' } }
    const b = barisOrderbook(ob)
    expect(b.baris).toHaveLength(3)
    expect(b.baris[2].bid).toBeNull()
    expect(b.baris[2].offer.tembok).toBe(true)
    expect(b.total).toEqual({ lotBid: 510, lotOffer: 51514, frekBid: 4, frekOffer: 37, pctBid: 1 })
    const q = infoQuote(ob)
    expect(q.map(x => x.label)).toEqual(['Open', 'Prev', 'High', 'Low', 'Lot', 'Val', 'Avg'])
    expect(q.find(x => x.label === 'High')).toMatchObject({ teks: '78', kelas: 'naik' })
    expect(q.find(x => x.label === 'Lot').teks).toMatch(/^2,59\s?rb$/)
    expect(warnaHarga(74, 74)).toBe('sama')
    // ARA/ARB dari order book Stockbit ("ara": {"value": "81"}), diratakan server ke info.
    const q2 = infoQuote({ ...ob, info: { ...ob.info, ara: '81', arb: '67', notasi: 'X' } })
    expect(q2.map(x => x.label)).toEqual(['Open', 'Prev', 'High', 'ARA', 'Low', 'ARB', 'Lot', 'Val', 'Avg', 'Notasi'])
    expect(q2.find(x => x.label === 'ARB')).toMatchObject({ teks: '67', kelas: 'turun' })
    expect(posisiAkum({ lotHaka: 1046, lotHaki: 1542 })).toBe(40)
    expect(posisiAkum({})).toBe(50)
    const a = alurPerMenit([{ detik: 32400, harga: 75, lot: 10, aksi: 'haka' }, { detik: 32410, harga: 74, lot: 4, aksi: 'haki' },
      { detik: 32470, harga: 76, lot: 1, aksi: 'haka' }])
    expect(a).toEqual([{ menit: 540, harga: 74, net: 75000 - 29600, netLot: 6 }, { menit: 541, harga: 76, net: 7600, netLot: 1 }])
    expect(jamMenit(540)).toBe('09:00')
  })
  it('arus dana', () => {
    expect(kelasArus('Akumulasi')).toBe('t-good')
    expect(kelasArus('Cenderung distribusi')).toBe('t-strong')
    expect(kelasArus('Netral')).toBe('t-calm')
    const b = barisArus({ dasar: 'nilai', ambang: 100e6, big: { n: 3, haka: 730e6, haki: 112e6, net: 618e6 }, ritel: { n: 37, haka: 48e6, haki: 114e6, net: -66e6 } })
    expect(b.map(x => x.nama)).toEqual(['Big money', 'Ritel'])
    expect(barisArus({ dasar: 'persentil', ambang: 2e6, big: { n: 5 }, ritel: { n: 40 } })[0].nama).toBe('10% terbesar')
    expect(barisArus(null)).toEqual([])
    expect(ketPeristiwa({ jenis: 'serap_bid', harga: 75, transaksi: 900, sisa: 1200 })).toContain('Bid diserap di Rp75')
    expect(kelasPeristiwa({ jenis: 'serap_offer' })).toBe('neg')
  })
  it('data chart seharian', () => {
    const c = dataChart([{ menit: 540, harga: 74 }, { menit: 900, harga: 76 }], [{ menit: 540, netNilai: -2e6 }, { menit: 541, netNilai: 0 }],
      [{ detik: 54000, harga: 76, lot: 5, aksi: 'haka' }])
    expect([c.sumberHarga, c.sumberBatang]).toEqual(['stockbit', 'stockbit'])
    expect(c.batang).toEqual([{ menit: 540, net: -2e6 }])
    expect([c.m0, c.m1]).toEqual([540, 900])
    expect(dataChart([], [], [])).toBeNull()
    const d = dataChart([], [], [{ detik: 54000, harga: 76, lot: 5, aksi: 'haka' }])
    expect([d.sumberHarga, d.sumberBatang, d.batang[0].net]).toEqual(['terkumpul', 'terkumpul', 38000])
  })
  it('sinyal', () => {
    expect(kelasSinyal('BELI')).toBe('t-good')
    expect(kelasSinyal('JUAL')).toBe('t-strong')
    expect(kelasSinyal('TUNGGU')).toBe('t-calm')
    expect(ringkasSinyal({ aksi: 'BELI', tahap: [{ harga: 350 }, { harga: 346 }, { harga: 330 }], stop: 326 })).toBe('Antre 350 / 346 / 330 · stop Rp326')
    expect(ringkasSinyal({ aksi: 'JUAL', tahap: [{ harga: 2030 }, { harga: 2010 }] })).toBe('Jual 2.030 / 2.010')
    expect(ringkasSinyal({ aksi: 'TUNGGU', tahap: [] })).toBe('')
  })
})
