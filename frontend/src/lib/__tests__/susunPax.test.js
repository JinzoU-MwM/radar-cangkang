import { describe, expect, it } from 'vitest'
import bacaSemua from 'read-excel-file/node'
import { susunPax, lembarPax, bulanKe, lapkeuDariExcel, invoiceDariKotak, invoiceDariExcel, namaHpp, trxDariExcel, PAX, PAX_JENIS, invoicePax, satukanNama, susunDariHpp } from '../penggabungan.js'
import { xlsxDariLembar } from '../rekeningKoran.js'

// Data fiktif: tiga bulan pembayaran, keberangkatan disusun di bulan sesudahnya.
const P = [['10/01/2026', 150_000_000], ['20/01/2026', 170_000_000], ['05/02/2026', 200_000_000], ['18/02/2026', 130_000_000], ['03/03/2026', 12_345_678]]
  .map(([tgl, nominal], id) => ({ id, tgl, nominal, ket: 'Transfer', nama: `Agen ${id}` }))
const H = [['12/01/2026', 140_000_000], ['22/01/2026', 130_000_000], ['07/02/2026', 180_000_000], ['20/02/2026', 110_000_000]]
  .map(([tgl, nominal], id) => ({ id, tgl, nominal, ket: 'Transfer', nama: `Vendor ${id}` }))

describe('susunPax', () => {
  it('menyusun keberangkatan yang memenuhi semua aturan per pax', () => {
    const r = susunPax(P, H, { totalPendapatan: 1_000_000_000, totalHpp: 900_000_000 })
    expect(r.keberangkatan.length).toBeGreaterThan(0)
    const dipakai = new Set()
    for (const k of r.keberangkatan) {
      expect(k.pax).toBeGreaterThanOrEqual(10)
      expect(k.harga % 1_000_000).toBe(0)
      expect(k.harga).toBeGreaterThanOrEqual(29_000_000); expect(k.harga).toBeLessThanOrEqual(35_000_000)
      expect(k.hppPax % 50_000).toBe(0)
      expect(k.hppPax).toBeGreaterThanOrEqual(27_000_000); expect(k.hppPax).toBeLessThanOrEqual(33_000_000)
      expect(k.harga - k.hppPax).toBeGreaterThanOrEqual(2_000_000)
      expect(k.pendapatan.reduce((s, x) => s + x.nominal, 0)).toBe(k.pax * k.harga)
      expect(k.hpp.reduce((s, x) => s + x.nominal, 0)).toBe(k.pax * k.hppPax)
      for (const x of [...k.pendapatan, ...k.hpp]) { expect(bulanKe(x.tgl)).toBeLessThan(k.bulan); expect(dipakai.has(x)).toBe(false); dipakai.add(x) }
    }
    expect(new Set(r.keberangkatan.map(k => k.bulan)).size).toBe(r.keberangkatan.length)
    expect(r.target.pendapatan).toBe(500_000_000)
  })
  it('pax yang dikunci dipakai apa adanya; 0 = bulan dilewati', () => {
    const r = susunPax(P, H, { paxTetap: { [bulanKe('01/03/2026')]: 10 } })
    const maret = r.keberangkatan.find(k => k.nama === 'Maret 2026')
    expect(maret?.pax).toBe(10)
    const r2 = susunPax(P, H, { paxTetap: { [bulanKe('01/03/2026')]: 0 } })
    expect(r2.keberangkatan.some(k => k.nama === 'Maret 2026')).toBe(false)
  })
  it('Excel: sheet Info, Pendapatan, HPP, Data invoice', () => {
    const r = susunPax(P, H, { totalPendapatan: 1_000_000_000, totalHpp: 900_000_000 })
    expect(lembarPax(r, P, H).map(l => l.nama)).toEqual(['Info', 'Pendapatan', 'HPP', 'Data invoice'])
  })
})

describe('lapkeuDariExcel', () => {
  it('membaca total laporan keuangan dan persen target dari kotak pengaturan', () => {
    const sheets = [
      { sheet: 'Pendapatan', data: [['Tanggal', 'Remark', 'Credit', '', '', 'Pendapatan laporan keuangan 2025', 1_000_000_000], ['', '', '', '', '', 'Target sampel', 0.5]] },
      { sheet: 'HPP', data: [['Tanggal', 'Remark', 'Debit', '', '', 'HPP laporan keuangan 2025', 900_000_000]] },
    ]
    expect(lapkeuDariExcel(sheets)).toEqual({ pendapatan: 1_000_000_000, hpp: 900_000_000, persen: 50 })
  })
})

describe('invoiceDariKotak', () => {
  it('membaca kotak keberangkatan lembar kerja tim tanpa sheet Data invoice', () => {
    const data = [
      ['Tanggal', 'Remark', 'Credit', 'Kategori', 'Nama', 'tanggal transaksi', 'nominal', 'tanggal keberangkatan'],
      ['', '', '', '', '', 46032, 200_000_000, 'Februari 2026'],
      ['', '', '', '', '', 46040, 120_000_000, ''],
      ['', '', '', '', '', 'total', 320_000_000],
      ['', '', '', '', '', 'pembagian minimal 29 juta', 32_000_000, 10, 'OK'],
    ]
    const inv = invoiceDariKotak([{ sheet: 'Pendapatan', data }])
    expect(inv).toHaveLength(1)
    expect(inv[0]).toMatchObject({ tanggal: '2026-02-01', uraian: 'Paket Umrah 27 Februari 2026', pax: 10, harga: '32000000' })
    expect(inv[0].bayar.map(b => b.nominal)).toEqual(['200000000', '120000000'])
  })
})

describe('invoiceDariKotak: variasi lembar kerja', () => {
  const kotak = (kepala, baris) => [{ sheet: 'Pendapatan BSI 1234', data: [['Tanggal', 'Remark', 'Credit', '', '', ...kepala], ...baris.map(b => ['', '', '', '', '', ...b])] }]
  it('tanggal keberangkatan pasti dan label Tanggal/Jumlah', () => {
    const inv = invoiceDariKotak(kotak(['Tanggal', 'Jumlah', 'Keberangkatan'], [['05/01/2026', 150_000_000, '20/02/2026'], ['10/01/2026', 140_000_000, ''], ['Total', 290_000_000], ['Per pax', 29_000_000, 10]]))
    expect(inv[0]).toMatchObject({ tanggal: '2026-02-20', pax: 10, harga: '29000000', uraian: 'Paket Umrah 20 Februari 2026' })
    expect(inv[0].bayar[0].ket).toBe('BSI')
  })
  it('bulan singkat, tanpa baris pembagian: pax dari teks, harga = total / pax', () => {
    const inv = invoiceDariKotak(kotak(['tanggal transaksi', 'nominal', 'tanggal keberangkatan'], [[46030, 330_000_000, 'Mar 2026'], ['', '', '10 pax'], ['total', 330_000_000]]))
    expect(inv[0]).toMatchObject({ tanggal: '2026-03-01', pax: 10, harga: '33000000' })
  })
  it('dua kotak berurutan tanpa baris total', () => {
    const inv = invoiceDariKotak(kotak(['tanggal transaksi', 'nominal', 'tanggal keberangkatan'], [[46030, 300_000_000, '04/2026'], ['', '', '10 pax'],
      ['tanggal transaksi', 'nominal', 'tanggal keberangkatan'], [46040, 320_000_000, 'Mei 2026'], ['', '', '10 pax']]))
    expect(inv.map(i => [i.tanggal, i.harga])).toEqual([['2026-04-01', '30000000'], ['2026-05-01', '32000000']])
  })
})

describe('susunPax per nama (agen)', () => {
  const t = (tgl, nominal, nama, kategori = '') => ({ tgl, nominal, ket: '', nama, kategori })
  // Fiktif: agen umroh "Agen Contoh" dan vendor hotel "Hotel Contoh", keberangkatan Maret.
  const P = [t('05/02/2025', 300_000_000, 'Jamaah A'), t('10/02/2025', 300_000_000, 'Jamaah B'), t('12/02/2025', 200_000_000, 'Jamaah C'), t('14/02/2025', 160_000_000, 'Jamaah E'), t('03/03/2025', 1_000_000, 'Jamaah D')]
  const H = [t('06/02/2025', 140_000_000, 'Agen Contoh'), t('07/02/2025', 140_000_000, 'Agen Contoh'), t('08/02/2025', 120_000_000, 'Hotel Contoh Pt', 'vendor')]
  it('pendapatan selalu umroh; HPP dari satu agen, atau satu vendor tiket + satu vendor hotel', () => {
    const P2 = [t('05/02/2025', 300_000_000, 'Jamaah A'), t('10/02/2025', 300_000_000, 'Jamaah B'), t('03/03/2025', 1_000_000, 'Jamaah D')]
    const H2 = [...H, t('09/02/2025', 150_000_000, 'Maskapai Contoh', 'tiket')]
    const r = susunPax(P2, H2, { perNama: true, perBulan: 2, namaJenis: { 'hotel contoh': 'hotel' } })
    expect(r.keberangkatan.length).toBe(2)
    for (const k of r.keberangkatan) {
      expect(k.harga).toBeGreaterThanOrEqual(PAX.hargaMin); expect(k.harga).toBeLessThanOrEqual(PAX.hargaMaks)
      expect(k.harga - k.hppPax).toBeGreaterThanOrEqual(PAX.selisih)
    }
    const g = r.keberangkatan.find(k => k.jenis === 'gabungan')
    expect(new Set(g.hpp.map(x => x.nama))).toEqual(new Set(['Maskapai Contoh', 'Hotel Contoh Pt']))
    expect(g.hppPax).toBeGreaterThanOrEqual(PAX_JENIS.tiket.hppMin + PAX_JENIS.hotel.hppMin)
    const u = r.keberangkatan.find(k => k.jenis === 'umroh')
    expect(new Set(u.hpp.map(x => x.nama))).toEqual(new Set(['Agen Contoh']))
  })
  it('daftar nama: jenis ditebak, nama tanpa petunjuk ditandai perlu dicek', () => {
    const d = namaHpp([...H, t('09/02/2025', 50_000_000, 'Maskapai Contoh', 'tiket')])
    expect(d.find(x => x.nama === 'Maskapai Contoh')).toMatchObject({ jenis: 'tiket', cek: false })
    expect(d.find(x => x.nama === 'Agen Contoh')).toMatchObject({ jenis: 'umroh', cek: true })
    expect(namaHpp(H, { 'agen contoh': 'umroh' }).find(x => x.nama === 'Agen Contoh').cek).toBe(false)
    expect(namaHpp([t('09/02/2025', 50_000_000, 'Paket Tiket Hotel Contoh')])[0].jenis).toBe('umroh')
  })
  it('HPP yang sudah dikelompokkan per nama (baris Total) terbaca utuh', () => {
    const data = [['Tanggal', 'Remark', 'Debit', 'Kategori', 'Nama'], [new Date('2025-01-06'), 'a', 100, '', 'X'], ['', 'Total', 100, '', ''], [new Date('2025-01-07'), 'b', 200, '', 'Y'], ['TOTAL', '', 300]]
    expect(trxDariExcel([{ sheet: 'HPP BRI 1234', data }], 'hpp').map(r => r.nominal)).toEqual([100, 200])
  })
})

describe('susunPax dari HPP saja', () => {
  const t = (tgl, nominal, nama) => ({ tgl, nominal, ket: '', nama, kategori: '' })
  const H = [t('06/02/2025', 140_000_000, 'Agen Contoh'), t('07/02/2025', 140_000_000, 'Agen Contoh'), t('02/03/2025', 1_000_000, 'Lain')]
  it('tanpa pendapatan: keberangkatan dari HPP, harga pendapatan kosong, Excel hanya Info dan HPP', () => {
    const r = susunPax([], H, { hanyaHpp: true, totalHpp: 400_000_000 })
    expect(r.hanyaHpp).toBe(true)
    expect(r.keberangkatan[0]).toMatchObject({ pax: 10, hppPax: 28_000_000, harga: 0, totalHpp: 280_000_000, pendapatan: [] })
    expect(r.capai.hpp).toBe(true)
    expect(lembarPax(r, [], H).map(l => l.nama)).toEqual(['Info', 'HPP'])
  })
})

describe('satu nama satu keberangkatan', () => {
  const t = (tgl, nominal, nama) => ({ tgl, nominal, ket: '', nama })
  it('DP dan pelunasan nama yang sama (beda bulan) masuk keberangkatan yang sama', () => {
    // Fiktif: Jamaah A bayar DP Januari dan pelunasan Februari; 10 pax x Rp30 jt = 300 jt.
    const P = [t('10/01/2025', 100_000_000, 'Jamaah A'), t('05/02/2025', 200_000_000, 'Jamaah A'), t('06/02/2025', 300_000_000, 'Jamaah B'), t('03/04/2025', 1_000_000, 'Jamaah X')]
    const H = [t('07/02/2025', 280_000_000, 'Agen'), t('08/03/2025', 280_000_000, 'Agen')]
    const r = susunPax(P, H, { perBulan: 2 })
    const k = r.keberangkatan.find(x => x.pendapatan.some(p => p.nama === 'Jamaah A'))
    expect(k.pendapatan.filter(p => p.nama === 'Jamaah A')).toHaveLength(2)
    expect(r.keberangkatan.flatMap(x => x.pendapatan).filter(p => p.nama === 'Jamaah A')).toHaveLength(2)
  })
})

describe('bayar awal bulan', () => {
  const t = (tgl, nominal, nama) => ({ tgl, nominal, ket: '', nama })
  it('pelunasan pembayar yang sama tanggal 1-15 boleh untuk keberangkatan akhir bulan yang sama; invoice tanggal 25', () => {
    // Fiktif: Jamaah A bayar 3 x Rp400 jt (Jan, Feb, 5 Mar) = Rp1,2 M = 40 pax x Rp30 jt; HPP 40 x Rp28 jt.
    const P = [t('10/01/2025', 400_000_000, 'Jamaah A'), t('10/02/2025', 400_000_000, 'Jamaah A'), t('05/03/2025', 400_000_000, 'Jamaah A')]
    const H = [t('20/02/2025', 1_120_000_000, 'Agen')]
    const r = susunPax(P, H, {})
    expect(r.keberangkatan).toHaveLength(1)
    expect(r.keberangkatan[0]).toMatchObject({ nama: 'Maret 2025', pax: 40 })
    expect(r.keberangkatan[0].pendapatan).toHaveLength(3)
    expect(invoicePax(r)[0].tanggal).toBe('2025-03-25')
  })
  it('transaksi tunggal di bulan keberangkatan tidak dipakai', () => {
    const r = susunPax([t('05/03/2025', 300_000_000, 'Jamaah B')], [t('20/02/2025', 280_000_000, 'Agen')], {})
    expect(r.keberangkatan).toHaveLength(0)
  })
})

describe('nama mirip disatukan', () => {
  const t = (tgl, nominal, nama) => ({ tgl, nominal, ket: '', nama })
  it('kata pembayaran (DP, pelunasan) tidak membedakan nama', () => {
    const u = satukanNama([t('10/01/2025', 100, 'ROIS MAHFUD DP'), t('10/02/2025', 200, 'ROIS MAHFUD Pelunasan')])
    expect(u).toHaveLength(1); expect(u[0].nominal).toBe(300)
  })
  it('nama terpotong dan nama dengan kata tambahan dianggap satu pembayar', () => {
    const u = satukanNama([t('10/01/2025', 100, 'SITI AMINAH BIN'), t('10/02/2025', 200, 'Siti Aminah Binti Abdul'), t('03/03/2025', 300, 'BUDI SANTOSO'), t('04/03/2025', 400, 'BUDI SANTOSO DP UMROH'), t('05/03/2025', 500, 'Lain')])
    expect(u.filter(x => x.isi).map(x => x.nominal).sort((a, b) => a - b)).toEqual([300, 700])
    expect(u).toHaveLength(3)
  })
})

describe('susun dari HPP', () => {
  const t = (tgl, nominal, nama) => ({ tgl, nominal, nama, ket: nama, kategori: /^(Jamaah|Jemaah)/.test(nama) ? 'perorangan' : 'vendor' })
  const H = [
    t('05/02/2025', 200_000_000, 'Vendor Visa A'), t('20/03/2025', 130_000_000, 'Vendor Visa A'),
    t('10/04/2025', 310_000_000, 'Tiket B'),
    t('25/06/2025', 300_000_000, 'Agen C'),
    t('01/07/2025', 20_000_000, 'Kecil D'),
    t('20/12/2025', 300_000_000, 'Agen E'),
  ]
  const P = [
    ...Array.from({ length: 22 }, (_, i) => t(`${String(i + 1).padStart(2, '0')}/03/2025`, 32_000_000, `Jamaah ${i}`)),
    ...Array.from({ length: 11 }, (_, i) => t(`${String(i + 1).padStart(2, '0')}/06/2025`, 33_000_000, `Jemaah ${i}`)),
  ]
  it('satu nama utuh ke satu keberangkatan, sesudah pembayaran terakhir', () => {
    const r = susunDariHpp(P, H, { jumlahKeberangkatan: 2 })
    expect(r.keberangkatan.map(k => k.tanggal)).toEqual(['30/04/2025', '31/07/2025'])
    expect(r.keberangkatan[0].nama).toBe('30 April 2025')
    expect(r.keberangkatan[0].hpp.filter(x => x.nama === 'Vendor Visa A')).toHaveLength(2)
    expect(r.keberangkatan[0].totalHpp).toBe(640_000_000)
    expect(r.keberangkatan[0].pendapatan.every(x => x.tgl.endsWith('/03/2025'))).toBe(true)
    expect(r.keberangkatan[0].totalPendapatan).toBeGreaterThanOrEqual(r.keberangkatan[0].totalHpp + 2_000_000 * r.keberangkatan[0].pax)
  })
  it('di bawah harga paket umroh dan sesudah pertengahan Desember tidak dipakai', () => {
    const r = susunDariHpp(P, H, { jumlahKeberangkatan: 2 })
    expect(r.tidakDipakai.map(x => x.nama).sort()).toEqual(['Agen E', 'Kecil D'])
  })
})

describe('saringTrx nama sama ikut', () => {
  it('mutasi kecil nama yang lolos minimal ikut, paling kecil Rp5 juta', async () => {
    const { saringTrx } = await import('../penggabungan.js')
    const t = [
      { tgl: '01/02/2025', nominal: 25_000_000, nama: 'BUDI SANTOSO' },
      { tgl: '05/02/2025', nominal: 10_000_000, nama: 'BUDI SANTOSO' },
      { tgl: '06/02/2025', nominal: 4_000_000, nama: 'BUDI SANTOSO' },
      { tgl: '07/02/2025', nominal: 10_000_000, nama: 'ANI LESTARI' },
    ]
    expect(saringTrx(t, { minimal: 20_000_000 }).map(r => r.nominal)).toEqual([25_000_000])
    expect(saringTrx(t, { minimal: 20_000_000, satuNama: true }).map(r => r.nominal)).toEqual([25_000_000, 10_000_000])
  })
})

describe('lembarPax tanpa rumus rusak', () => {
  it('baris keberangkatan yang tidak ada di daftar ditulis sebagai nilai, bukan rumus Aundefined', async () => {
    const { lembarPax } = await import('../penggabungan.js')
    const P = [{ id: 1, tgl: '01/02/2025', nominal: 320_000_000, nama: 'BUDI' }]
    const H = [{ id: 2, tgl: '01/01/2025', nominal: 300_000_000, nama: 'AGEN' }]
    const hasil = { keberangkatan: [{ bulan: 24301, nama: '28 Februari 2025', tanggal: '28/02/2025', pax: 10, harga: 32_000_000, hppPax: 30_000_000, totalPendapatan: 320_000_000, totalHpp: 300_000_000, pendapatan: [{ ...P[0] }], hpp: [{ id: 99, tgl: '02/01/2025', nominal: 300_000_000, nama: 'LAIN' }] }], target: {}, total: { pendapatan: 320_000_000, hpp: 300_000_000 } }
    const teks = JSON.stringify(lembarPax(hasil, P, H, {}))
    expect(teks).not.toMatch(/undefined/)
  })
})

describe('lembarPax warna daftar lewat id', () => {
  it('baris daftar yang berupa salinan tetap diberi warna dan rumus kotak', async () => {
    const { lembarPax } = await import('../penggabungan.js')
    const P = [{ id: 0, tgl: '01/02/2025', nominal: 320_000_000, nama: 'BUDI' }]
    const H = [{ id: 0, tgl: '01/01/2025', nominal: 300_000_000, nama: 'AGEN' }]
    const hasil = { keberangkatan: [{ bulan: 24301, nama: '28 Februari 2025', tanggal: '28/02/2025', pax: 10, harga: 32_000_000, hppPax: 30_000_000, totalPendapatan: 320_000_000, totalHpp: 300_000_000, pendapatan: [{ ...P[0] }], hpp: [{ ...H[0] }] }], target: {}, total: { pendapatan: 320_000_000, hpp: 300_000_000 } }
    const teks = JSON.stringify(lembarPax(hasil, P, H, {}))
    expect(teks).toMatch(/"rumus":"A2"/)
    expect(teks).toMatch(/"rumus":"C2"/)
  })
})

describe('tanggalBerangkat hari kerja', () => {
  it('hari kerja terakhir bulan; Desember 16 digeser ke hari kerja', async () => {
    const { tanggalBerangkat } = await import('../penggabungan.js')
    expect(tanggalBerangkat(2025 * 12 + 1)).toBe('28/02/2025')
    expect(tanggalBerangkat(2025 * 12 + 4)).toBe('30/05/2025')
    expect(tanggalBerangkat(2025 * 12 + 7)).toBe('29/08/2025')
    expect(tanggalBerangkat(2025 * 12 + 11)).toBe('19/12/2025')
    expect(tanggalBerangkat(2028 * 12 + 11)).toBe('20/12/2028')
  })
  it('Desember seminggu sesudah transaksi terakhir, paling lambat tanggal 20', async () => {
    const { tanggalDesember } = await import('../penggabungan.js')
    expect(tanggalDesember(2025, '04/12/2025')).toBe('11/12/2025')
    expect(tanggalDesember(2025, '11/12/2025')).toBe('18/12/2025')
    expect(tanggalDesember(2025, '15/12/2025')).toBe('19/12/2025')
  })
})

describe('HPP bertanggal di keterangan', () => {
  it('tanggal dari keterangan: terdekat sejak pembayaran', async () => {
    const { tglDariRemark } = await import('../penggabungan.js')
    expect(tglDariRemark({ tgl: '21/01/2025', ket: 'TRSF tiket tgl 30 NAMA FIKTIF' })).toBe('30/01/2025')
    expect(tglDariRemark({ tgl: '27/08/2025', ket: 'pelunasan tgl 3 se p' })).toBe('03/09/2025')
    expect(tglDariRemark({ tgl: '11/12/2025', ket: 'tiket tanggal 16 garuda' })).toBe('16/12/2025')
    expect(tglDariRemark({ tgl: '11/12/2025', ket: 'tiket garuda' })).toBe(null)
  })
  it('HPP bertanggal menjadi keberangkatan di tanggal itu', async () => {
    const { susunDariHpp } = await import('../penggabungan.js')
    const H = [
      { tgl: '05/03/2025', ket: 'umroh tgl 20 AGEN FIKTIF', nama: 'AGEN FIKTIF', nominal: 300_000_000 },
      { tgl: '06/03/2025', ket: 'tiket tgl 18 AGEN FIKTIF', nama: 'AGEN FIKTIF', nominal: 60_000_000 },
    ]
    const P = Array.from({ length: 12 }, (_, i) => ({ tgl: `0${(i % 9) + 1}/02/2025`, ket: `TRF PEMBAYAR ${i}`, nama: `PEMBAYAR ${i}`, nominal: 32_000_000 }))
    const h = susunDariHpp(P, H, {})
    const tgl = h.keberangkatan.filter(x => x.dariRemark).map(x => [x.tanggal, x.totalHpp])
    expect(tgl).toEqual([['18/03/2025', 60_000_000], ['20/03/2025', 300_000_000]])
  })
})

describe('nama sama ikut walau tidak bulat', () => {
  it('Rp222.900.000 dari nama yang sama ikut', async () => {
    const { saringTrx } = await import('../penggabungan.js')
    const t = [
      { tgl: '11/01/2025', ket: 'Transfer BI-Fast dari BANK FIKTIF - PTCONTOHFIKTIF', nominal: 250_000_000 },
      { tgl: '23/01/2025', ket: 'Transfer BI-Fast dari BANK FIKTIF - PTCONTOHFIKTIF', nominal: 222_900_000 },
      { tgl: '24/01/2025', ket: 'Transfer dari ORANG LAIN FIKTIF', nominal: 22_900_000 },
    ]
    expect(saringTrx(t, { minimal: 20_000_000, kelipatan: 1_000_000, satuNama: true }).map(r => r.nominal)).toEqual([250_000_000, 222_900_000])
    expect(saringTrx(t, { minimal: 20_000_000, kelipatan: 1_000_000 }).map(r => r.nominal)).toEqual([250_000_000])
  })
})

describe('lembarPax & invoicePax perbaikan versi 2', () => {
  it('diskon masuk sheet Pendapatan (rumus harga per pax tetap bulat) dan Data invoice serta terbaca lagi dari Excel', async () => {
    const P = [{ id: 1, tgl: '05/02/2025', nominal: 319_500_000, nama: 'BUDI', bank: 'BRI 1111' }]
    const H = [{ id: 2, tgl: '01/02/2025', nominal: 290_000_000, nama: 'AGEN', bank: 'BRI 1111' }]
    const hasil = {
      keberangkatan: [{
        bulan: 2025 * 12 + 2, kunci: '24302-0', nama: '31 Maret 2025', tanggal: '31/03/2025',
        pax: 10, harga: 32_000_000, diskon: 500_000, hppPax: 29_000_000,
        totalPendapatan: 319_500_000, totalHpp: 290_000_000, pendapatan: P, hpp: H,
      }],
      target: { pendapatan: 0, hpp: 0 }, total: { pendapatan: 319_500_000, hpp: 290_000_000 }, capai: { pendapatan: null, hpp: null },
    }
    const lembar = lembarPax(hasil, P, H, {})
    const pSheet = lembar.find(l => l.nama === 'Pendapatan')
    const hSheet = lembar.find(l => l.nama === 'HPP')
    const teksSel = c => (c && typeof c === 'object' ? c.v : c)
    const barisDiskon = pSheet.baris.find(r => teksSel(r[5]) === 'diskon')
    const barisBagi = pSheet.baris.find(r => String(teksSel(r[5]) || '').startsWith('pembagian'))
    expect(barisDiskon?.[6]).toMatchObject({ v: 500_000 })
    expect(barisBagi?.[6]?.rumus).toMatch(/^\(G\d+\+G\d+\)\/H\d+$/)
    expect(barisBagi?.[6]?.v).toBe(32_000_000)
    // Kolom I kotak: judul "nama" dan nama tiap transaksi di samping nominal (permintaan tim 15 Des 2026); kolom G putih (s: 3).
    expect(pSheet.baris[4][8]?.v).toBe('nama')
    expect(pSheet.baris[5][8]?.rumus).toMatch(/^E\d+$/)
    expect(pSheet.baris[5][6].s).toBe(3)
    expect(hSheet.baris[4][8]?.v).toBe('nama')

    const sheets = await bacaSemua(Buffer.from(xlsxDariLembar(lembar)))
    const dariDataInv = invoiceDariExcel(sheets)
    expect(dariDataInv).toHaveLength(1)
    expect(dariDataInv[0]).toMatchObject({ pax: 10, harga: '32000000', diskon: '500000' })
    const dariKotak = invoiceDariKotak(sheets.filter(s => s.sheet !== 'Data invoice'))
    expect(dariKotak).toHaveLength(1)
    expect(dariKotak[0]).toMatchObject({ pax: 10, harga: '32000000', diskon: '500000' })
  })

  it('mode dariHpp (kelipatanHpp <= 1) tidak memakai MOD pada rumus cek HPP sehingga tetap OK dalam rentang', () => {
    const P = [{ id: 1, tgl: '05/02/2025', nominal: 320_000_000, nama: 'BUDI', bank: 'BRI' }]
    const H = [{ id: 2, tgl: '01/02/2025', nominal: 300_000_000, nama: 'AGEN', bank: 'BRI' }]
    const hasil = {
      keberangkatan: [{
        bulan: 2025 * 12 + 2, kunci: '24302-0', nama: '31 Maret 2025', tanggal: '31/03/2025',
        pax: 11, harga: 32_000_000, diskon: 0, hppPax: 27_272_727,
        totalPendapatan: 320_000_000, totalHpp: 300_000_000, pendapatan: P, hpp: H,
      }],
      target: { pendapatan: 0, hpp: 0 }, total: { pendapatan: 320_000_000, hpp: 300_000_000 }, capai: { pendapatan: null, hpp: null },
    }
    const hSheet = lembarPax(hasil, P, H, { kelipatanHpp: 1 }).find(l => l.nama === 'HPP')
    const barisBagi = hSheet.baris.find(r => String((r[5]?.v ?? r[5]) || '').startsWith('pembagian'))
    expect(barisBagi?.[8]?.rumus).toBe('IF(AND(G8>=$K$2,G8<=$K$3),"OK","cek")')
  })

  it('keberangkatan tanpaPendapatan tidak membuat rumus SUM mundur dan tidak masuk invoicePax/Data invoice', () => {
    const P = [{ id: 1, tgl: '05/02/2025', nominal: 320_000_000, nama: 'BUDI', bank: 'BRI' }]
    const H = [
      { id: 2, tgl: '01/02/2025', nominal: 290_000_000, nama: 'AGEN A', bank: 'BRI' },
      { id: 3, tgl: '02/03/2025', nominal: 290_000_000, nama: 'AGEN B', bank: 'BRI' },
    ]
    const hasil = {
      keberangkatan: [
        { bulan: 2025 * 12 + 2, kunci: '24302-0', nama: '31 Maret 2025', tanggal: '31/03/2025', pax: 10, harga: 0, diskon: 0, hppPax: 29_000_000, totalPendapatan: 0, totalHpp: 290_000_000, pendapatan: [], hpp: [H[0]], tanpaPendapatan: true },
        { bulan: 2025 * 12 + 3, kunci: '24303-1', nama: '30 April 2025', tanggal: '30/04/2025', pax: 10, harga: 32_000_000, diskon: 0, hppPax: 29_000_000, totalPendapatan: 320_000_000, totalHpp: 290_000_000, pendapatan: P, hpp: [H[1]], tanpaPendapatan: false },
      ],
      target: { pendapatan: 0, hpp: 0 }, total: { pendapatan: 320_000_000, hpp: 580_000_000 }, capai: { pendapatan: null, hpp: null },
    }
    expect(invoicePax(hasil)).toHaveLength(1)
    expect(invoicePax(hasil)[0].tanggal).toBe('2025-04-30')
    const lembar = lembarPax(hasil, P, H, {})
    const pText = JSON.stringify(lembar.find(l => l.nama === 'Pendapatan'))
    expect(pText).not.toMatch(/SUM\(G6:G5\)/)
    const dInv = lembar.find(l => l.nama === 'Data invoice')
    expect(dInv.baris).toHaveLength(2) // header + 1 baris pembayaran keberangkatan kedua
    expect(dInv.baris[1][4].rumus).not.toBe('Pendapatan!G7') // merujuk kotak kedua, bukan kotak kosong pertama
  })

  it('susunDariHpp yang memecah 1 bulan menjadi 2 keberangkatan memberi kunci & tanggal unik serta nama grup bernomor', () => {
    // 60 pax HPP di akhir Januari (siap berangkat Februari, dipecah karena batas 45 pax per keberangkatan).
    const H = Array.from({ length: 6 }, (_, i) => ({ tgl: `${String(16 + i * 2).padStart(2, '0')}/01/2025`, nominal: 290_000_000, nama: `Vendor ${i}`, ket: `Vendor ${i}` }))
    const P = Array.from({ length: 60 }, (_, i) => ({ tgl: `${String(1 + (i % 20)).padStart(2, '0')}/01/2025`, nominal: 32_000_000, nama: `Jamaah ${i}`, ket: `Jamaah ${i}` }))
    const h = susunDariHpp(P, H, {})
    const feb = h.keberangkatan.filter(k => k.bulan === 2025 * 12 + 1)
    expect(feb.length).toBeGreaterThanOrEqual(2)
    expect(new Set(feb.map(k => k.kunci)).size).toBe(feb.length)
    expect(new Set(feb.map(k => k.tanggal)).size).toBe(feb.length)
    const inv = invoicePax(h)
    expect(new Set(inv.map(x => x.kepada)).size).toBe(inv.length)
  })

  it('pasangPendapatan mengutamakan pax yang pas tanpa diskon sebelum memakai diskon', async () => {
    const { pasangPendapatan } = await import('../penggabungan.js')
    // Total HPP 300 jt: nTengah = 10 (HPP 30 jt, hMin 32 jt), n = 11 (HPP 27,27 jt, hMin 30 jt).
    // Pendapatan tersedia: 319,5 jt (untuk n=10 butuh diskon 500 rb) dan 341 jt (pas 11 x 31 jt TANPA diskon, bukan kelipatan 10).
    const H = [{ id: 1, tgl: '10/01/2025', nominal: 300_000_000, nama: 'Agen' }]
    const P = [
      { id: 2, tgl: '12/01/2025', nominal: 319_500_000, nama: 'Jamaah A' },
      { id: 3, tgl: '15/01/2025', nominal: 341_000_000, nama: 'Jamaah B' },
    ]
    const h = pasangPendapatan([{ bulan: 2025 * 12 + 1, hpp: H }], P, { selisihMaks: Infinity, kelipatanHarga: 1_000_000 })
    expect(h.keberangkatan[0]).toMatchObject({ pax: 11, harga: 31_000_000, diskon: 0, totalPendapatan: 341_000_000 })
  })

  it('susunDariHpp menghormati paxTetap (mengunci pax > 0 dan melewati bila 0)', () => {
    // Tgl 20/01/2025 (> tanggal 15) → siap berangkat Februari 2025 (bFeb).
    const H = [{ id: 1, tgl: '20/01/2025', nominal: 300_000_000, nama: 'Agen' }]
    const P = [
      { id: 2, tgl: '12/01/2025', nominal: 320_000_000, nama: 'Jamaah A' },
      { id: 3, tgl: '15/01/2025', nominal: 341_000_000, nama: 'Jamaah B' },
    ]
    const bFeb = 2025 * 12 + 1
    const h1 = susunDariHpp(P, H, { paxTetap: { [`${bFeb}-0`]: 11 }, selisihMaks: Infinity })
    expect(h1.keberangkatan[0].pax).toBe(11)
    const h0 = susunDariHpp(P, H, { paxTetap: { [`${bFeb}-0`]: 0 }, selisihMaks: Infinity })
    expect(h0.keberangkatan).toHaveLength(0)
  })

  it('rekomendasi KAP: batas pax wajar mengikuti skala omzet LK dan ringkasan audit tampil di sheet Info', async () => {
    const { cekTransferSendiri } = await import('../penggabungan.js')
    // Omzet Rp5 M → maks ~23 pax per keberangkatan (tidak menumpuk > Rp1 M di satu keberangkatan).
    const H = Array.from({ length: 4 }, (_, i) => ({ tgl: `${16 + i}/01/2025`, nominal: 290_000_000, nama: `Vendor ${i}`, ket: `Vendor ${i}` }))
    const P = Array.from({ length: 40 }, (_, i) => ({ tgl: `${String(1 + (i % 20)).padStart(2, '0')}/01/2025`, nominal: 32_000_000, nama: `Jamaah ${i}`, ket: `Jamaah ${i}` }))
    const h = susunDariHpp(P, H, { totalPendapatan: 5_000_000_000, totalHpp: 4_500_000_000 })
    expect(h.keberangkatan.length).toBeGreaterThanOrEqual(2)
    for (const k of h.keberangkatan) expect(k.totalPendapatan).toBeLessThan(1_000_000_000)

    const info = lembarPax(h, P, H, { totalPendapatan: 5_000_000_000, totalHpp: 4_500_000_000 }).find(l => l.nama === 'Info')
    expect(JSON.stringify(info.baris)).toContain('RINGKASAN AUDIT')
    expect(JSON.stringify(info.baris)).toContain('Pendapatan!K11')
    expect(JSON.stringify(info.baris)).toContain('HPP!K11')

    const sendiri = cekTransferSendiri([
      { tgl: '11/01/2025', nominal: 250_000_000, nama: 'PTKRISMAMAKK', ket: 'Transfer BI-Fast dari BSI - PTKRISMAMAKK' },
      { tgl: '12/01/2025', nominal: 100_000_000, nama: 'SITI MUTHMAI', ket: 'Transfer BI-Fast dari BCA - SITI MUTHMAI' },
    ], 'PT KRISMA MAKKAH WISATA')
    expect(sendiri).toHaveLength(1)
    expect(sendiri[0].nama).toBe('PTKRISMAMAKK')
  })
})

describe('tglDariRemark: angka seperti tanggal', () => {
  it('membaca tgl, dd/mm, dd-mm, dan dd bulan', async () => {
    const { tglDariRemark } = await import('../penggabungan.js')
    expect(tglDariRemark({ tgl: '01/08/2025', ket: 'umroh tgl 13 H SAIPULLAH' })).toBe('13/08/2025')
    expect(tglDariRemark({ tgl: '20/01/2025', ket: 'tiket lion 23 feb MOH HARIS' })).toBe('23/02/2025')
    expect(tglDariRemark({ tgl: '05/11/2025', ket: 'umroh 12/12 rombongan' })).toBe('12/12/2025')
    expect(tglDariRemark({ tgl: '05/11/2025', ket: 'umroh 3-1 rombongan' })).toBe('03/01/2026')
    expect(tglDariRemark({ tgl: '05/11/2025', ket: 'Transfer BI-Fast 8890401 1850100507' })).toBe(null)
  })
})
