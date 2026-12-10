import { describe, expect, it } from 'vitest'
import { periksaRekening } from '../rekeningKoran.js'

describe('saldo tercetak salah baca', () => {
  const info = { saldoAwal: 1_570_007_500, saldoAkhir: 1_571_107_500 }
  const trx = () => [
    { tgl: '09/07/2025', nominal: 1_200_000, arah: 'K', saldo: 1_525_682 },
    { tgl: '10/07/2025', nominal: 100_000, arah: 'D', saldo: 1_571_107_500 },
  ]
  it('dibetulkan bila baris sesudahnya nyambung', () => {
    const t = trx(), p = periksaRekening(t, info)
    expect(p.status).toBe('cocok')
    expect(p.salahBaca).toBe(1)
    expect(t[0].saldo).toBe(1_571_207_500)
    expect(t[0].saldoTerbaca).toBe(1_525_682)
  })
  it('tetap putus bila baris sesudahnya juga tidak nyambung (ada baris terlewat)', () => {
    const t = trx(); t[1].saldo = 900
    const p = periksaRekening(t, { saldoAwal: info.saldoAwal })
    expect(p.putus.length).toBeGreaterThan(0)
    expect(t[0].saldoTerbaca).toBeUndefined()
  })
})
