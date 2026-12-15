import { describe, expect, it } from 'vitest'
import { susunDariHpp, tanggalPasti, ringkasKeberangkatan } from '../penggabungan.js'

// Data fiktif: aturan 15 Des 2026 — jamaah satu nama utuh, pembayaran paling lama 3 bulan sebelum berangkat.
const t = (tgl, nominal, nama, kategori = 'perorangan') => ({ tgl, nominal, nama, kategori, ket: `Transfer ${nama}` })
describe('jarak bayar dan nama jamaah utuh', () => {
  it('pembayaran Januari tidak dipakai untuk keberangkatan Mei', () => {
    const H = [t('10/04/2026', 300_000_000, 'Vendor Visa', 'vendor')]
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
