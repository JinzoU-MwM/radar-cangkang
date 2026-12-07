import { describe, expect, it } from 'vitest'
import { klasifikasi, tandai, perKode } from '../peringatan.js'
import { skorCangkang, akumDariHolders, potensiGantiPengendali, statusPengendali } from '../skorCangkang.js'
import { lonjakanHarga, susunLinimasa } from '../linimasaCa.js'

describe('peringatan', () => {
  it('mengenali judul keterbukaan nyata', () => {
    const k = t => klasifikasi(t)?.k ?? null
    expect(k('Rencana perubahan pengendalian tidak langsung terhadap Emiten atau Perusahaan Publik')).toBe('pengendali')
    expect(k('Penyampaian Bukti Iklan Pengambilalihan PT Idea Indonesia Akademi Tbk')).toBe('pengendali')
    expect(k('Pembelian atau penjualan aset yang sifatnya penting')).toBe('material')
    expect(k('Rencana Penyampaian Laporan Keuangan Kuartal III 2026 Diaudit')).toBe('lkaudit')
    expect(k('Penyampaian Laporan Keuangan Interim Auditan')).toBe('lkaudit')
    expect(k('Penyampaian Laporan Keuangan Interim Yang Tidak Diaudit')).toBe(null)
    expect(k('Ringkasan Risalah Rapat Umum Para Pemegang Saham Luar Biasa')).toBe('rupslb')
    expect(k('Perubahan anggota Direksi dan/atau anggota Dewan Komisaris')).toBe('pengurus')
    expect(k('Penjelasan atas Volatilitas Transaksi')).toBe('volatilitas')
    expect(k('Laporan Bulanan Aktivitas Eksplorasi')).toBe(null)
  })

  it('menyaring jendela waktu, mengurutkan tingkat, dan satu jenis per kode', () => {
    const now = Date.parse('2026-12-04T00:00:00Z')
    const up = [
      { id: 'sb-report-1', ticker: 'SQMI', date: '2026-12-02', title: 'Perubahan Pengurus' },
      { id: 'sb-report-2', ticker: 'SQMI', date: '2026-11-30', title: 'Rencana perubahan pengendalian tidak langsung' },
      { id: 'sb-report-3', ticker: 'SQMI', date: '2026-11-29', title: 'Rencana perubahan pengendalian tidak langsung (KOREKSI)' },
      { id: 'sb-report-4', ticker: 'BSML', date: '2026-10-01', title: 'Penjelasan atas Volatilitas Transaksi' },
      { id: 'news-5', ticker: '', date: '2026-12-03', title: 'OJK melonggarkan aturan private placement' },
      // Artikel berita tidak memicu lencana walau judulnya cocok.
      { id: 'sb-news-6', ticker: 'BSML', date: '2026-12-03', title: 'BSML disebut incar akuisisi tambang' },
    ]
    expect(tandai(up, { hari: 14, now }).map(x => x.aturan.k)).toEqual(['modal', 'material', 'pengendali', 'pengendali', 'pengurus'])
    const m = perKode(up, { hari: 14, now })
    expect([...m.keys()]).toEqual(['SQMI'])
    expect(m.get('SQMI').map(x => x.aturan.k)).toEqual(['pengendali', 'pengurus'])
  })
})

describe('skorCangkang', () => {
  it('RELF: cangkang kecil, pengendali lemah, akumulasi pembeli baru', () => {
    const r = skorCangkang({ mcap: 212e9, float: 23.1, ctrlPct: 19.44,
      akum: { name: 'ACHMAD MACHLUS SADAT', from: 0.54, to: 3.34, chg: 2.8, buys: 16, sells: 0 } })
    expect(r.skor).toBe(60)   // 20 mcap + 20 pengendali + 20 akumulasi
    expect(r.tingkat).toBe('tinggi')
  })

  it('emiten besar dengan pengendali kuat bernilai rendah; buyback tidak dihitung', () => {
    const r = skorCangkang({ mcap: 25e12, float: 30, ctrlPct: 65,
      akum: { name: 'INDO TAMBANGRAYA MEGAH', from: 6.36, to: 8.09, chg: 1.7, buys: 28, sells: 0, buyback: true } })
    expect(r.skor).toBe(0)
    expect(r.tingkat).toBe('rendah')
  })

  it('kustodian dan sinyal keterbukaan dibatasi', () => {
    const P = { k: 'pengendali', label: 'Ganti pengendali', poin: 25 }, M = { k: 'material', label: 'Transaksi material', poin: 12 }
    const r = skorCangkang({ mcap: 1.01e12, ctrlPct: 53.5, float: 32,
      akum: { name: 'CGS INTERNATIONAL SECURITIES SINGAPORE', from: 13.35, to: 15.6, chg: 2.25, buys: 15, sells: 1, kustodian: true },
      sinyal: [P, P, M] })
    expect(r.alasan.map(a => a.poin)).toEqual([0, 6, 25, 10])
    expect(r.skor).toBe(41)
  })

  it('akumulator dari ringkasan holders melewati pengendali', () => {
    const a = akumDariHolders([
      { name: 'PT RELIFE PROPERTY', from: 18, to: 19.44, change: 1.44, buys: 3, sells: 0 },
      { name: 'ACHMAD MACHLUS SADAT', from: 0, to: 3.34, change: 3.34, buys: 20, sells: 0 },
      { name: 'PENJUAL', from: 9, to: 4, change: -5, buys: 0, sells: 4 },
    ], 'PT RELIFE PROPERTY')
    expect(a).toMatchObject({ name: 'ACHMAD MACHLUS SADAT', pengendali: false, baru: true, kustodian: false })
    expect(akumDariHolders([], '')).toBe(null)
  })
})

describe('statusPengendali', () => {
  const r = o => ({ name: 'X', from: 5, to: 15, ctrlPct: 22, ctrlName: 'PT INDUK', pengendali: false, buyback: false, kustodian: false, ...o })
  const k = o => statusPengendali(r(o))?.k ?? null
  it('hanya menandai pihak lain yang dekat dengan pengendali tidak mayoritas', () => {
    expect(k()).toBe('dekat')
    expect(statusPengendali(r()).label).toBe('7 poin dari pengendali')
    expect(k({ to: 12, ctrlPct: 22 })).toBe('dekat')            // tepat 10 poin
    expect(k({ to: 22, ctrlPct: 50 })).toBe(null)               // 28 poin: jauh
  })
  it('membuang yang masih jauh (data 7 Des: PEGE, DEFI, SATU)', () => {
    expect(k({ from: 5.87, to: 7.18, ctrlPct: 38.28 })).toBe(null)
    expect(k({ from: 7.16, to: 8.07, ctrlPct: 23.57 })).toBe(null)
    expect(k({ from: 10.3, to: 10.52, ctrlPct: 33.18 })).toBe(null)
  })
  it('naik tingkat saat menyamai pengendali atau lewat 50%', () => {
    expect(k({ to: 30, ctrlPct: 25 })).toBe('lewat')
    expect(k({ awalTakPasti: true, from: null, to: 30, ctrlPct: 25 })).toBe('lewat')
    expect(k({ to: 51, ctrlPct: 60 })).toBe('mayoritas')
  })
  it('mengabaikan pengendali palsu dan pemegang lama di atas pengendali', () => {
    expect(k({ from: 10, to: 10.21, ctrlPct: 11.08, ctrlName: 'SAHAM TREASURY' })).toBe(null)     // YULE
    expect(k({ ctrlName: 'UOB KAY HIAN PTE LTD' })).toBe(null)                                    // DILD
    expect(k({ from: 36.11, to: 36.16, ctrlPct: 24.84 })).toBe(null)                               // SRTG
  })
  it('menolak porsi di bawah 5%, pengendali mayoritas, data kurang, dan pihak bukan pembeli luar', () => {
    expect(k({ from: 0, to: 4, ctrlPct: 8 })).toBe(null)
    expect(k({ to: 45, ctrlPct: 53 })).toBe(null)
    expect(k({ ctrlPct: null })).toBe(null)
    expect(k({ pengendali: true })).toBe(null)
    expect(k({ buyback: true })).toBe(null)
    expect(k({ kustodian: true })).toBe(null)
    expect(statusPengendali(null)).toBe(null)
    expect(potensiGantiPengendali(r())).toBe(true)
  })
  it('masuk besar (blok): DGIK Tokyu 24,29% sekali beli tetap ditandai walau pengendali jauh', () => {
    const dgik = { name: 'TOKYU CONSTRUCTION', from: 0, to: 24.29, buys: 1, sells: 0, blok: true, ctrlPct: 55, ctrlName: 'PT INDUK' }
    expect(statusPengendali(dgik)).toMatchObject({ k: 'blok', label: 'masuk 24,29%' })
    expect(statusPengendali({ ...dgik, ctrlPct: null })).toMatchObject({ k: 'blok' })
    expect(statusPengendali({ ...dgik, pengendali: true })).toMatchObject({ k: 'baru', label: 'pengendali baru' })
    expect(statusPengendali({ ...dgik, ctrlPct: 30 })).toMatchObject({ k: 'dekat' })
    expect(statusPengendali({ ...dgik, kustodian: true })).toBeNull()
    expect(statusPengendali({ ...dgik, blok: false })).toBeNull()
  })
  it('skor: pihak baru masuk sekaligus lalu jadi pengendali dapat poin penuh', () => {
    const { alasan } = skorCangkang({ akum: { name: 'X', from: 0, to: 60, chg: 60, buys: 1, sells: 0, blok: true, pengendali: true } })
    expect(alasan[0]).toMatchObject({ poin: 20 })
  })
})

describe('linimasaCa', () => {
  const bar = (d, c) => ({ d, c })
  it('lonjakan harga digabung per kejadian', () => {
    const bars = [43, 43, 43, 43, 43, 43, 50, 58, 66, 70, 72, 71, 70, 70, 70, 70, 70].map((c, i) => bar(`2026-09-${String(i + 1).padStart(2, '0')}`, c))
    const l = lonjakanHarga(bars)
    expect(l).toHaveLength(1)
    expect(l[0]).toMatchObject({ naik: true, date: '2026-09-11', c0: 43, c1: 72 })
  })

  it('lonjakan sebelum keterbukaan penting diberi catatan mendahului', () => {
    const bars = [43, 43, 43, 43, 43, 43, 60, 75, 90, 99, 100, 95].map((c, i) => bar(`2026-09-${String(i + 10).padStart(2, '0')}`, c))
    const reports = [
      { date: '2026-10-15', title: 'Rencana perubahan pengendalian tidak langsung', url: 'u1' },
      { date: '2026-10-15', title: 'Rencana perubahan pengendalian tidak langsung', url: 'u2' },
      { date: '2026-10-12', title: 'Laporan Bulanan Aktivitas Eksplorasi' },
    ]
    const insider = [
      { date: '2026-11-20', name: 'WILTON', prev: 54.18, cur: 53.5, action: 'SELL', source: 'IDX' },
      { date: '2026-11-20', name: 'WILTON', prev: 54.18, cur: 53.5, action: 'SELL', source: 'KSEI' },
      { date: '2026-10-22', name: 'CGS', prev: 4.5, cur: 5.2, action: 'BUY', source: 'KSEI' },
    ]
    const l = susunLinimasa({ reports, insider, bars, now: Date.parse('2026-12-04') })
    expect(l.map(x => x.jenis)).toEqual(['insider', 'keterbukaan', 'harga'])
    expect(l[0].judul).toBe('CGS 4,5 → 5,2%')
    expect(l[2].ket).toMatch(/^Mendahului .* 2\d hari kemudian$/)
    expect(l[2].tingkat).toBe('tinggi')
  })
})
