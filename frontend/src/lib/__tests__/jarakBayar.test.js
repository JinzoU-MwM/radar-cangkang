import { describe, expect, it } from 'vitest'
import { susunDariHpp, tanggalPasti, ringkasKeberangkatan, potongNama, susunPotongNama } from '../penggabungan.js'

// Data fiktif: aturan 15 Des 2026 — jamaah satu nama utuh, pendapatan nama lain paling lama 6 bulan sebelum berangkat.
const t = (tgl, nominal, nama, kategori = 'perorangan') => ({ tgl, nominal, nama, kategori, ket: `Transfer ${nama}` })
describe('jarak bayar dan nama jamaah utuh', () => {
  it('pembayaran Januari tidak dipakai untuk keberangkatan Agustus', () => {
    const H = [t('10/08/2026', 300_000_000, 'Vendor Visa', 'vendor')]
    const P = Array.from({ length: 10 }, (_, i) => t(`${String(i + 5).padStart(2, '0')}/01/2026`, 32_000_000, `Jamaah ${i}`))
    const r = susunDariHpp(P, H, {})
    for (const k of r.keberangkatan) expect(k.pendapatan || []).toHaveLength(0)
  })
  it('HPP jamaah yang membayar dalam rentang 3 bulan tetap satu keberangkatan', () => {
    const H = [t('05/03/2026', 100_000_000, 'Ani Rahmawati'), t('05/04/2026', 100_000_000, 'Ani Rahmawati'), t('05/05/2026', 100_000_000, 'Ani Rahmawati')]
    const P = Array.from({ length: 10 }, (_, i) => t(`${String(i + 1).padStart(2, '0')}/05/2026`, 32_000_000, `Jamaah ${i}`))
    const r = susunDariHpp(P, H, {})
    const berisi = r.keberangkatan.filter(k => (k.hpp || []).some(x => x.nama === 'Ani Rahmawati'))
    expect(berisi).toHaveLength(1)
    expect(berisi[0].hpp).toHaveLength(3)
  })
})

describe('jarak bayar nama sama', () => {
  it('pendapatan bernama sama dengan HPP boleh lebih dari 3 bulan, nama lain tidak', () => {
    const H = [t('10/06/2026', 300_000_000, 'Budi Santoso')]
    const P = [
      ...Array.from({ length: 10 }, (_, i) => t(`${String(i + 5).padStart(2, '0')}/01/2026`, 32_000_000, 'Budi Santoso')),
      ...Array.from({ length: 10 }, (_, i) => t(`${String(i + 5).padStart(2, '0')}/01/2026`, 32_000_000, `Jamaah ${i}`)),
    ]
    const r = susunDariHpp(P, H, {})
    const k = r.keberangkatan.find(x => !x.tanpaPendapatan)
    expect(k).toBeTruthy()
    expect(k.pendapatan.every(x => x.nama === 'Budi Santoso')).toBe(true)
  })
})

describe('jamaah HPP satu nama utuh', () => {
  const t = (tgl, nominal, nama, kategori = 'perorangan') => ({ tgl, nominal, nama, ket: nama, kategori })
  it('semua pembayaran satu nama jadi satu keberangkatan, tanggal mengikuti pembayaran terakhir, pendapatan nama itu disisihkan', () => {
    const H = [t('10/01/2025', 300_000_000, 'Siti Contoh'), t('10/06/2025', 300_000_000, 'Siti Contoh'), t('14/12/2025', 300_000_000, 'Siti Contoh')]
    const P = [t('05/01/2025', 480_000_000, 'Siti Contoh'), t('01/12/2025', 480_000_000, 'Siti Contoh'), t('02/12/2025', 40_000_000, 'Budi Lain')]
    const h = susunDariHpp(P, H, {})
    const k = h.keberangkatan.find(x => (x.hpp || []).some(r => r.nama === 'Siti Contoh'))
    expect(k.tanggal).toBe(tanggalPasti(2025 * 12 + 11, '14/12/2025'))
    expect(k.hpp).toHaveLength(3)
    expect(k.pendapatan.filter(r => r.nama === 'Siti Contoh')).toHaveLength(2)
    const marginPax = (k.totalPendapatan - k.totalHpp) / k.pax
    expect(marginPax).toBeGreaterThanOrEqual(2_000_000)
    expect(marginPax).toBeLessThanOrEqual(3_000_000)
  })
})

describe('ringkasan keberangkatan', () => {
  it('HPP dan pendapatan: pembayaran terakhir, keberangkatan, total, pax', () => {
    const r = (tgl, nominal) => ({ tgl, nominal })
    const k = [
      { tanggal: '28/11/2025', pax: 12, totalHpp: 360_000_000, totalPendapatan: 390_000_000, hpp: [r('01/10/2025', 160_000_000), r('10/11/2025', 200_000_000)], pendapatan: [r('20/11/2025', 390_000_000)] },
      { tanggal: '30/09/2025', pax: 3, totalHpp: 90_000_000, tanpaPendapatan: true, hpp: [r('05/09/2025', 90_000_000)], pendapatan: [] },
    ]
    expect(ringkasKeberangkatan(k)).toEqual({
      hpp: [{ akhir: '10/11/2025', keberangkatan: '28/11/2025', total: 360_000_000, pax: 12 }],
      pendapatan: [{ akhir: '20/11/2025', keberangkatan: '28/11/2025', total: 390_000_000, pax: 12 }],
    })
  })
})

describe('potongan per nama (contoh tim, data fiktif)', () => {
  const t = (tgl, nominal, nama = 'Nama Contoh') => ({ tgl, nominal, nama, ket: nama, kategori: 'perorangan' })
  it('nama kecil utuh walau ada jeda panjang', () => {
    const p = potongNama([t('12/01/2025', 300_000_000), t('14/09/2025', 300_000_000), t('14/12/2025', 180_000_000)])
    expect(p).toHaveLength(1)
  })
  it('nama besar dibagi 2 dengan nominal hampir sama (paling banyak 2 keberangkatan)', () => {
    const p = potongNama([
      t('16/01/2025', 600_000_000), t('03/02/2025', 50_000_000), t('26/04/2025', 7_000_000), t('28/05/2025', 50_000_000),
      t('06/08/2025', 300_000_000), t('03/09/2025', 500_000_000), t('28/10/2025', 80_000_000),
      t('10/11/2025', 40_000_000), t('01/12/2025', 30_000_000),
    ])
    expect(p.map(x => x.total)).toEqual([707_000_000, 950_000_000])
  })
  it('keberangkatan akhir bulan pembayaran terakhir, potongan sebulan digabung, pax HPP = pax pendapatan', () => {
    const H = [t('20/01/2025', 150_000_000, 'Agen A'), t('10/02/2025', 160_000_000, 'Agen A'), t('05/02/2025', 140_000_000, 'Jamaah B')]
    const P = [t('03/01/2025', 260_000_000, 'Jamaah C'), t('04/02/2025', 230_000_000, 'Jamaah D')]
    const h = susunPotongNama(P, H, {})
    expect(h.keberangkatan).toHaveLength(1)
    const k = h.keberangkatan[0]
    expect(k.tanggal).toBe('28/02/2025')
    expect(k.hpp).toHaveLength(3)
    const m = (k.totalPendapatan - k.totalHpp) / k.pax
    expect(m).toBeGreaterThanOrEqual(2_000_000); expect(m).toBeLessThanOrEqual(3_000_000)
  })
})

describe('pendapatan rekening PT dipakai per transaksi (data fiktif)', () => {
  it('transfer PTFIKTIFWISA tidak digabung jadi satu gumpalan', () => {
    const t = (tgl, nominal, nama, kategori = 'perorangan') => ({ tgl, nominal, nama, ket: nama, kategori })
    // HPP 470 jt (16 pax): butuh pendapatan ±Rp500 jt; digabung utuh PTFIKTIFWISA Rp750 jt tidak muat.
    const H = [t('20/01/2025', 330_000_000, 'Agen Contoh', 'vendor'), t('05/02/2025', 140_000_000, 'Agen Contoh', 'vendor')]
    const P = [t('11/01/2025', 250_000_000, 'PTFIKTIFWISA'), t('12/01/2025', 250_000_000, 'PTFIKTIFWISA'), t('16/01/2025', 250_000_000, 'PTFIKTIFWISA')]
    const h = susunPotongNama(P, H, {})
    expect(h.keberangkatan).toHaveLength(1)
    expect(h.keberangkatan[0].pendapatan.length).toBeGreaterThanOrEqual(2)
  })
})

describe('pasangan nama pendapatan dan HPP (data fiktif)', () => {
  it('semua transaksi nama yang sama menjadi satu keberangkatan, tidak terpecah', () => {
    const t = (tgl, nominal, nama, kategori = 'perorangan') => ({ tgl, nominal, nama, ket: nama, kategori })
    const H = [t('10/01/2025', 300_000_000, 'Budi Contoh'), t('10/03/2025', 200_000_000, 'Budi Contoh'), t('05/05/2025', 40_000_000, 'Budi Contoh')]
    const P = [t('05/01/2025', 200_000_000, 'BUDI CONTOH'), t('05/02/2025', 150_000_000, 'BUDI CONTOH'), t('02/05/2025', 225_000_000, 'BUDI CON')]
    const h = susunDariHpp(P, H, {})
    const k = h.keberangkatan.filter(x => x.hpp.some(r => r.nama === 'Budi Contoh'))
    expect(k).toHaveLength(1)
    expect(k[0].hpp).toHaveLength(3)
    expect(k[0].pendapatan).toHaveLength(3)
    expect(k[0].totalPendapatan - k[0].totalHpp).toBeGreaterThanOrEqual(k[0].pax * 2_000_000)
  })
})

describe('dua keberangkatan di tanggal yang sama (data fiktif)', () => {
  it('label tanggal ikut tanggal yang digeser', () => {
    const t = (tgl, nominal, nama) => ({ tgl, nominal, nama, ket: nama, kategori: 'perorangan' })
    const H = [t('10/11/2025', 300_000_000, 'Ani Contoh'), t('12/11/2025', 300_000_000, 'Budi Contoh')]
    const P = [t('05/11/2025', 325_000_000, 'ANI CONTOH'), t('06/11/2025', 325_000_000, 'BUDI CONTOH')]
    const h = susunDariHpp(P, H, {})
    const tgl = h.keberangkatan.map(k => k.tanggal)
    expect(new Set(tgl).size).toBe(tgl.length)
    for (const k of h.keberangkatan) { const [d, m, y] = k.tanggal.split('/').map(Number); expect(k.nama).toBe(`${String(d).padStart(2, '0')} ${['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'][m - 1]} ${y}`) }
  })
})

describe('satu bulan paling banyak 2 keberangkatan (data fiktif)', () => {
  it('tiga keberangkatan sebulan digabung jadi dua, di awal dan akhir bulan', async () => {
    const { sebulanDua } = await import('../penggabungan.js')
    const r = (tgl, nama, nominal) => ({ tgl, nama, nominal })
    const k = (tanggal, p, h, pax, harga) => ({ tanggal, nama: tanggal, bulan: tanggal.slice(3), pax, harga, diskon: pax * harga - p,
      totalPendapatan: p, totalHpp: h, pendapatan: [r('10/10/2025', 'Fiktif P' + tanggal, p)], hpp: [r('15/10/2025', 'Fiktif H' + tanggal, h)] })
    const h = { keberangkatan: [k('03/12/2025', 310_000_000, 285_000_000, 10, 31_000_000), k('05/12/2025', 93_000_000, 85_500_000, 3, 31_000_000),
      k('19/12/2025', 620_000_000, 570_000_000, 20, 31_000_000)], total: { pendapatan: 0, hpp: 0 } }
    sebulanDua(h)
    expect(h.keberangkatan.length).toBe(2)
    expect(h.total.pendapatan).toBe(1_023_000_000)
    const [a, b] = h.keberangkatan
    expect(a.tanggal).toBe('01/12/2025')
    expect(b.tanggal).toBe('19/12/2025')
    for (const x of h.keberangkatan) {
      expect(x.pax * x.harga - x.diskon).toBe(x.totalPendapatan)
      expect((x.totalPendapatan - x.totalHpp) / x.pax).toBeGreaterThanOrEqual(2_000_000)
      expect((x.totalPendapatan - x.totalHpp) / x.pax).toBeLessThanOrEqual(3_000_000)
    }
  })
})

describe('pax minimal wajib (data fiktif)', () => {
  it('keberangkatan di bawah pax minimal digabung ke yang terdekat', async () => {
    const { paxMinimalWajib } = await import('../penggabungan.js')
    const r = (tgl, nama, nominal) => ({ tgl, nama, nominal })
    const k = (tanggal, p, h, pax, harga) => ({ tanggal, nama: tanggal, bulan: tanggal.slice(3), pax, harga, diskon: pax * harga - p,
      totalPendapatan: p, totalHpp: h, pendapatan: [r('10/08/2025', 'Fiktif P' + tanggal, p)], hpp: [r('15/08/2025', 'Fiktif H' + tanggal, h)] })
    const h = { keberangkatan: [k('30/09/2025', 93_000_000, 85_500_000, 3, 31_000_000), k('31/10/2025', 620_000_000, 570_000_000, 20, 31_000_000)],
      total: { pendapatan: 0, hpp: 0 } }
    paxMinimalWajib(h, { paxMin: 10 })
    expect(h.keberangkatan.length).toBe(1)
    expect(h.keberangkatan[0].tanggal).toBe('31/10/2025')
    expect(h.keberangkatan[0].pax).toBeGreaterThanOrEqual(10)
    expect(h.total.pendapatan).toBe(713_000_000)
  })
})
