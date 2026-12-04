import { describe, expect, it } from 'vitest'
import { KELOMPOK, bacaAnalisa, bacaan, bandarRitel, kelompokkan, selPelaku, statKelompok, titikFase } from '../pemburuSpike.js'

const UJI = {
  acak: { n: 21473, naik: 20.2, turun: 31.1 }, breakoutMerah: { n: 44, naik: 40.9, turun: 31.8 },
  breakout: { n: 164, naik: 17.7, turun: 24.4 }, calon: { n: 286, naik: 16.8, turun: 27.6 },
  tidur: { n: 459, naik: 21.4, turun: 15.7 }, lari: { n: 1887, naik: 24.3, turun: 51.8 },
}

describe('kelompokkan', () => {
  it('memisah kategori; penggerak masuk tidak memuat saham yang sudah lari', () => {
    const rows = [
      { t: 'AAAA', kategori: 'breakout', ihsgMerah: true, tanda: { status: 'masuk' } },
      { t: 'BBBB', kategori: 'breakout', ihsgMerah: false },
      { t: 'CCCC', kategori: 'lari', tanda: { status: 'masuk' } },
      { t: 'DDDD', kategori: null },
    ]
    const g = kelompokkan(rows)
    expect(g.masuk.map(x => x.t)).toEqual(['AAAA'])
    expect(g.merah.map(x => x.t)).toEqual(['AAAA'])
    expect(g.breakout.map(x => x.t)).toEqual(['BBBB'])
    expect(g.lari.map(x => x.t)).toEqual(['CCCC'])
    expect(g.semua).toHaveLength(4)
  })

  it('statKelompok memakai rapor hanya bila sudah ada sinyal yang dinilai', () => {
    const g = KELOMPOK.find(x => x.k === 'masuk')
    expect(statKelompok(g, UJI, {})).toEqual({ uji: null, rapor: null })
    expect(statKelompok(g, UJI, { penggerakMasuk: { n: 3, pNaik: 33.3, pTurun: 0 } }).rapor.n).toBe(3)
    expect(statKelompok(KELOMPOK.find(x => x.k === 'tidur'), UJI, {}).uji.naik).toBe(21.4)
  })
})

describe('bacaan', () => {
  it('saham lari diberi peringatan dengan angka uji balik', () => {
    const b = bacaan({ kategori: 'lari', dariDasar10: 45, araKini: true }, { uji: UJI })
    expect(b[0].nada).toBe('waspada')
    expect(b[0].teks).toContain('Jangan kejar')
    expect(b[0].teks).toContain('51,8% turun')
  })

  it('penggerak masuk, posisi harga terhadap rata-rata beli, dan pelepas', () => {
    const x = { kategori: 'tidur', rng10: 12, vol5_60: 0.5, harga: 121,
      penggerak: { kode: 'MG', hadir: 2, dari: 3, pelepas: 'YP' },
      tanda: { status: 'masuk', kode: 'MG', peringkat: 1, val: 9e9, avg: 110 },
      sifatKini: { hasil: 'akumulasi', alasan: ['3 pembeli teratas menguasai 60% nilai beli'] } }
    const t = bacaan(x, { uji: UJI, jenisBroker: { YP: 'ritel' } }).map(z => z.teks).join(' | ')
    expect(t).toContain('Broker penggerak MG')
    expect(t).toContain('pembeli ke-1 (Rp9 M)')
    expect(t).toContain('10% di atas rata-rata belinya (Rp110)')
    expect(t).toContain('ambil untung): YP')
  })

  it('penggerak keluar diberi nada waspada; siklus dan musim tampil sebagai jadwal pantau', () => {
    const x = { kategori: null, penggerak: { kode: 'MG', hadir: 3, dari: 3 },
      tanda: { status: 'keluar', kode: 'MG', peringkat: 2, val: 2e9 },
      siklus: { n: 5, medianJarak: 30, sejak: 25, bulan: { 3: 2, 7: 1 } },
      musim: [{ bulan: 1, n: 10, prob: 80, median: 6.2 }, { bulan: 5, n: 10, prob: 40, median: -2 }] }
    const b = bacaan(x, { uji: UJI })
    expect(b.find(z => z.teks.includes('penjual ke-2')).nada).toBe('waspada')
    const t = b.map(z => z.teks).join(' | ')
    expect(t).toContain('jarak tengah 30 hari bursa')
    expect(t).toContain('Jan (80% dari 10 tahun')
    expect(t).not.toContain('Mei (')
    expect(t).toContain('paling sering spike di Mar (2 episode)')
  })
})

describe('bandar lawan ritel', () => {
  const rk = (bandarNet, ritelNet, totBeli = 10e9) => ({ beli: [], jual: [], bandarNet, ritelNet, totBeli })

  it('bandarRitel memakai ambang 15% nilai beli', () => {
    expect(bandarRitel(rk(2e9, -2e9)).baca).toBe('akumulasi')
    expect(bandarRitel(rk(-2e9, 2e9)).baca).toBe('distribusi')
    expect(bandarRitel(rk(1e9, -1e9)).baca).toBe('seimbang')
    expect(bandarRitel({ beli: [], jual: [] })).toBeNull()
  })

  it('bacaan: 10 hari terakhir, kebiasaan fase naik, dan pola sebelum naik', () => {
    const x = { kini: rk(3e9, -3e9), sifatKini: { konsentrasi: 55 }, penggerak: { kode: 'MG', hadir: 2, dari: 3 },
      faseBroker: [{ jenis: 'naik', broker: rk(4e9, -4e9) }, { jenis: 'naik', broker: rk(-3e9, 3e9) }, { jenis: 'turun', broker: rk(-5e9, 5e9) }],
      polaPra: { n: 2, bandarBeli: 2, penggerakMasuk: 1 } }
    const b = bacaan(x, { uji: UJI })
    const t = b.map(z => z.teks).join(' | ')
    expect(t).toContain('bandar menampung: net beli Rp3 M, ritel net jual Rp3 M; 3 pembeli teratas menguasai 55%')
    expect(t).toContain('Di 2 fase naik terakhir: 1 digerakkan bandar (bandar net beli), 1 kali bandar justru jualan ke ritel')
    expect(b.find(z => z.teks.includes('10 hari sebelum 2 kenaikan')).nada).toBe('baik')
    expect(t).toContain('Pola yang sama terlihat 10 hari terakhir')
    const d = bacaan({ kini: rk(-4e9, 4e9) }, { uji: UJI })
    expect(d[0].nada).toBe('waspada')
    expect(d[0].teks).toContain('membagi barang ke ritel')
  })
})

describe('titikFase', () => {
  it('titik harga terskala 0..1', () => {
    const p = titikFase([{ dari: 'a', ke: 'b', c0: 100, c1: 150, jenis: 'naik' }, { dari: 'b', ke: 'c', c0: 150, c1: 120, jenis: 'turun' }])
    expect(p.map(z => z.y)).toEqual([0, 1, 0.4])
    expect(p.map(z => z.x)).toEqual([0, 0.5, 1])
  })
})

describe('analisa saham', () => {
  const rk = grup => ({ grup })
  it('selPelaku memilih arah net dan harga rata-rata yang sesuai', () => {
    const g = { bandar: { kode: ['MG'], beli: 5e9, avgBeli: 104 },
      bigMoney: { net: -2e9, beli: 1e9, jual: 3e9, avgBeli: 100, avgJual: 118, kodeBeli: ['AK'], kodeJual: ['BK'] },
      ritel: { net: 0, beli: 0, jual: 0 } }
    expect(selPelaku(rk(g), 'bandar')).toEqual({ net: 5e9, avg: 104, kode: ['MG'], arah: 'beli' })
    expect(selPelaku(rk(g), 'bigMoney')).toEqual({ net: -2e9, avg: 118, kode: ['BK'], arah: 'jual' })
    expect(selPelaku(rk(g), 'ritel')).toBeNull()
    expect(selPelaku(null, 'bandar')).toBeNull()
  })

  it('bacaAnalisa: harga di bawah modal bandar, ritel menampung, rencana kurang layak', () => {
    const a = { harga: 95,
      broker: { duapuluh: rk({ bandar: { kode: ['MG', 'AK'], beli: 9e9, avgBeli: 100 } }),
        lima: rk({ bigMoney: { net: -1e9, beli: 0, jual: 1e9, avgJual: 99, kodeJual: ['BK'] },
          ritel: { net: 2e9, beli: 2e9, jual: 0, avgBeli: 97, kodeBeli: ['XL'] } }) },
      rencana: { status: 'tunggu konfirmasi', layak: false, rr: 0.8, entryLo: 90, entryHi: 95 } }
    const b = bacaAnalisa(a)
    const t = b.map(z => z.teks).join(' | ')
    expect(b[0].nada).toBe('baik')
    expect(t).toContain('rata-rata Rp100; harga kini 5% di bawah modal itu')
    expect(t).toContain('Big money (asing) 5 hari net jual Rp1 M di rata-rata Rp99')
    expect(t).toContain('ritel yang menampung')
    expect(t).toContain('tunggu konfirmasi')
    expect(t).toContain('R:R 0.8')
  })
})
