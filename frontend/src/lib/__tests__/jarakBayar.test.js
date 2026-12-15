import { describe, expect, it } from 'vitest'
import { susunDariHpp } from '../penggabungan.js'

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
