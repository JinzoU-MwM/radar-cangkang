import { describe, expect, it } from 'vitest'
import { kelompokPihak, pilihPerNama } from '../rekeningKoran.js'

const t = (tgl, nominal, ket, extra = {}) => ({ tgl, nominal, arah: 'K', ket, bagian: 'pendapatan', kategori: 'perorangan', alasan: 'besar', ...extra })

describe('sampel per nama', () => {
  it('nama mirip, terpotong, dan berurutan kata lain digabung', () => {
    const rows = [t('01/01/2025', 1, 'MCM InhouseTrf DARI SUTIAWATI umroh'), t('02/01/2025', 1, 'MCM InhouseTrf DARI SUTIAWATI DP umroh'),
      t('03/01/2025', 1, 'TRANSFER DARI BUDI SANTOSA WIJAYA'), t('04/01/2025', 1, 'TRANSFER DARI BUDI SANTOSA WIJ'), t('05/01/2025', 1, 'TRANSFER DARI CITRA')]
    const g = kelompokPihak(rows), k = rows.map(r => g.get(r).kunci)
    expect(k[0]).toBe(k[1])
    expect(k[2]).toBe(k[3])
    expect(k[4]).not.toBe(k[0])
    expect(g.get(rows[3]).nama).toBe('BUDI SANTOSA WIJAYA')
  })
  it('nama terpilih membawa mutasinya yang di bawah minimal; nama yang tidak terpilih tidak', () => {
    const layak = [t('05/01/2025', 150_000_000, 'TRANSFER DARI ANDI PRATAMA'), t('10/01/2025', 120_000_000, 'TRANSFER DARI CITRA LESTARI')]
    const tambahan = [t('15/01/2025', 25_000_000, 'TRANSFER DARI ANDI PRATAMA'), t('16/01/2025', 20_000_000, 'TRANSFER DARI CITRA LESTARI')]
    const hasil = pilihPerNama(layak, tambahan, 150_000_000)
    expect(hasil.map(r => [r.nominal, r.alasan, r.kelompok])).toEqual([
      [150_000_000, 'besar', 'ANDI PRATAMA'], [25_000_000, 'satu nama', 'ANDI PRATAMA']])
  })
  it('tanpa target: semua yang layak, plus mutasi tambahan namanya', () => {
    const hasil = pilihPerNama([t('05/01/2025', 150_000_000, 'TRANSFER DARI ANDI PRATAMA')], [t('15/01/2025', 25_000_000, 'TRANSFER DARI ANDI PRATAMA')], 0)
    expect(hasil).toHaveLength(2)
  })
})
