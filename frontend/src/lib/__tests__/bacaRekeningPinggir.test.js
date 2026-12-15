import { describe, expect, it } from 'vitest'
import { parseAngka, bacaTanggal, alasanBuang, kategoriBeban, betulTahun, bacaRekening } from '../rekeningKoran.js'

// Data fiktif: kasus pinggir pembacaan rekening koran.
describe('pembacaan rekening koran: kasus pinggir', () => {
  it('debet dalam kurung atau minus di belakang', () => {
    expect(parseAngka('(1.000,00)')).toBe(-1000)
    expect(parseAngka('1.000,00-')).toBe(-1000)
    expect(parseAngka('1.000,00')).toBe(1000)
    const baris = ['05/01/2025 Transfer ke ANI (200.000,00)', '06/01/2025 Transfer ke BUDI 100.000,00-', '07/01/2025 Transfer dari CICI 300.000,00 CR']
      .map((text, i) => ({ text, y: i * 10, page: 1, items: [] }))
    const { trx } = bacaRekening(baris, { tahun: 2025 })
    expect(trx.map(t => t.arah)).toEqual(['D', 'D', 'K'])
    expect(trx[0].ket).not.toMatch(/\(\s*\)/)
  })
  it('singkatan bulan Agt', () => {
    expect(bacaTanggal('5 Agt 2025 transfer')?.tgl).toBe('05/08/2025')
  })
  it('gelar Haji pada nama pengirim tidak dibuang, pembayaran haji dan BPIH dibuang', () => {
    expect(alasanBuang({ ket: 'TRSF E-BANKING CR 0501/FTSCY/WS95031 HAJI ROHLY', arah: 'K', nominal: 10_000_000 })).not.toBe('haji')
    expect(alasanBuang({ ket: 'PELUNASAN BPIH ANI', arah: 'K', nominal: 10_000_000 })).toBe('haji')
    expect(alasanBuang({ ket: 'PELUNASAN HAJI ANI', arah: 'K', nominal: 10_000_000 })).toBe('haji')
    expect(alasanBuang({ ket: 'PAKET HAJI PLUS 2026', arah: 'K', nominal: 10_000_000 })).toBe('haji')
    expect(alasanBuang({ ket: 'DP UMROH DAN HAJI', arah: 'K', nominal: 10_000_000 })).not.toBe('haji')
  })
  it('beban HALO terbaca', () => {
    expect(kategoriBeban('BAYAR HALO 0812')).toBe('Beban Listrik dan Telekomunikasi')
  })
  it('periode lintas tahun memindah baris Januari ke tahun berikutnya', () => {
    const trx = [{ tgl: '20/12/2024' }, { tgl: '05/01/2024' }]
    expect(betulTahun(trx, { dari: '15/12/2024', sampai: '14/01/2025' }).map(t => t.tgl)).toEqual(['20/12/2024', '05/01/2025'])
    expect(betulTahun(trx, { dari: '01/12/2024', sampai: '31/12/2024' })).toBe(trx)
  })
})

describe('pinjaman tidak masuk sampel', () => {
  it('angsuran, perpanjangan akad, dan pencairan pinjaman dibuang', () => {
    expect(alasanBuang({ ket: 'ANGSURAN PINJMN PT CONTOH WISATA', arah: 'D', nominal: 25_000_000 })).toBe('pinjaman')
    expect(alasanBuang({ ket: 'AKAD PRPJGN PT CONTOH WISATA', arah: 'D', nominal: 20_000_000 })).toBe('pinjaman')
    expect(alasanBuang({ ket: 'PENCAIRAN KREDIT MODAL KERJA', arah: 'K', nominal: 500_000_000 })).toBe('pinjaman')
    expect(alasanBuang({ ket: 'TRANSFER DARI ANI PELUNASAN UMROH', arah: 'K', nominal: 30_000_000 })).not.toBe('pinjaman')
  })
})

describe('setoran teller BRI', () => {
  it('TUNAI ; ESB dan catatan lain ; ESB dibuang sebagai setoran tunai', () => {
    expect(alasanBuang({ ket: 'TUNAI ; ESB:INDS:0002800D:abc123 1234567', arah: 'K', nominal: 200_000_000 })).toBe('setoran tunai')
    expect(alasanBuang({ ket: 'Usaha ; ESB:INDS:0002800D:def456 7654321', arah: 'K', nominal: 175_000_000 })).toBe('setoran tunai')
  })
})

describe('angsuran dan rekening pinjaman dibuang (data fiktif)', () => {
  it('ANGSURAN dan FROM…TO…LN0063 termasuk pinjaman', async () => {
    const { PINJAMAN_RX } = await import('../rekeningKoran.js')
    expect(PINJAMAN_RX.test('ANGSURAN 0439161')).toBe(true)
    expect(PINJAMAN_RX.test('FROM:043901001842301 TO:043901000885152 LN0063')).toBe(true)
    expect(PINJAMAN_RX.test('Transfer BI-Fast ke BANK CENTRAL ASIA - 8890407 NAMA FIKTIF')).toBe(false)
  })
})

describe('pengirim transfer masuk dan rekening PT (data fiktif)', () => {
  it('NBMB/ATM X TO Y: pengirim X; rekening PT tanpa spasi badan usaha', async () => {
    const { pengirimMasuk, badanUsaha } = await import('../rekeningKoran.js')
    expect(pengirimMasuk({ arah: 'K', ket: 'NBMB SITI CONTOH TO PT FIKTIF WISATA 8888478' })).toBe('SITI CONTOH')
    expect(pengirimMasuk({ arah: 'K', ket: 'ATM BUDI CONTOH TO PT FIKTIF WIS 9854579' })).toBe('BUDI CONTOH')
    expect(pengirimMasuk({ arah: 'D', ket: 'IBIZ PT FIKTIF TO SITI CONTOH 8890407' })).toBe('')
    expect(pengirimMasuk({ arah: 'K', ket: 'Transfer BI-Fast dari BANK CENTRAL ASIA - SITI CONTOH' })).toBe('')
    expect(badanUsaha('PTFIKTIFWISA')).toBe(true)
    expect(badanUsaha('SITI CONTOH')).toBe(false)
  })
})

describe('nama pengirim di kelompok dan Excel (data fiktif)', () => {
  it('NBMB X TO PT: kelompok memakai pengirim', async () => {
    const { kelompokPihak, namaTrx } = await import('../rekeningKoran.js')
    const rows = [
      { tgl: '01/02/2025', ket: 'NBMB SITI CONTOH TO PT FIKTIF WIS 8888478', nominal: 10_000_000, arah: 'K' },
      { tgl: '02/02/2025', ket: 'NBMB BUDI CONTOH TO PT FIKTIF WIS 8888479', nominal: 20_000_000, arah: 'K' },
    ]
    expect(rows.map(namaTrx)).toEqual(['SITI CONTOH', 'BUDI CONTOH'])
    const k = kelompokPihak(rows)
    expect(k.get(rows[0]).kunci).not.toBe(k.get(rows[1]).kunci)
  })
})

describe('pengirim NBMB dengan awalan jam/koma (data fiktif)', () => {
  it('remark diawali jam atau koma tetap terbaca', async () => {
    const { pengirimMasuk } = await import('../rekeningKoran.js')
    expect(pengirimMasuk({ arah: 'K', ket: '10:47:39 NBMB SITI CONTOH TO PT FIKTIF WIS 8888478' })).toBe('SITI CONTOH')
    expect(pengirimMasuk({ arah: 'K', ket: ', NBMB SITI CONTOH TO PT FIKTIF WIS 8888478' })).toBe('SITI CONTOH')
  })
})
