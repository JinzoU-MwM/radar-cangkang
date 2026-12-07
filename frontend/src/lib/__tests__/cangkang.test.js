import { describe, expect, it } from 'vitest'
import { klasifikasi, tandai, perKode } from '../peringatan.js'
import { skorCangkang, akumDariHolders, potensiGantiPengendali } from '../skorCangkang.js'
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

describe('potensiGantiPengendali', () => {
  const M = 1e9
  const r = o => ({ name: 'X', to: 7.34, mcap: 438 * M, ctrlPct: 38.28, pengendali: false, buyback: false, kustodian: false, ...o })
  it('lolos untuk pihak lain di emiten kecil berpengendali minoritas (PEGE, RELF)', () => {
    expect(potensiGantiPengendali(r())).toBe(true)
    expect(potensiGantiPengendali(r({ to: 3.34, mcap: 206 * M, ctrlPct: 19.44 }))).toBe(true)
  })
  it('menolak pengendali kuat, emiten besar, porsi kecil, dan data kurang', () => {
    expect(potensiGantiPengendali(r({ ctrlPct: 53.01 }))).toBe(false)
    expect(potensiGantiPengendali(r({ ctrlPct: 40 }))).toBe(false)
    expect(potensiGantiPengendali(r({ mcap: 4.7e12 }))).toBe(false)
    expect(potensiGantiPengendali(r({ to: 1.08 }))).toBe(false)
    expect(potensiGantiPengendali(r({ ctrlPct: null }))).toBe(false)
    expect(potensiGantiPengendali(r({ mcap: null }))).toBe(false)
  })
  it('menolak pengendali sendiri, buyback, dan rekening kustodian', () => {
    expect(potensiGantiPengendali(r({ pengendali: true }))).toBe(false)
    expect(potensiGantiPengendali(r({ buyback: true }))).toBe(false)
    expect(potensiGantiPengendali(r({ kustodian: true }))).toBe(false)
    expect(potensiGantiPengendali(null)).toBe(false)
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
