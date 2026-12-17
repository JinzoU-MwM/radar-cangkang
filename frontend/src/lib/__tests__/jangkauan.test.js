import { describe, it, expect } from 'vitest'
import { jangkauan } from '../penggabungan.js'

// Cara lama (satu per satu dari jumlah terbesar ke terkecil) sebagai pembanding tabel bitset.
function polos(rows, unit, batas) {
  const w = rows.map(r => Math.round(r.nominal) / unit)
  const cap = Math.max(0, Math.min(w.reduce((s, x) => s + x, 0), Math.floor(batas / unit)))
  const bisa = new Uint8Array(cap + 1), dari = new Int16Array(cap + 1).fill(-1)
  bisa[0] = 1
  w.forEach((x, i) => { for (let s = cap; s >= x; s--) if (!bisa[s] && bisa[s - x]) { bisa[s] = 1; dari[s] = i } })
  return { cap, bisa, dari, w }
}

describe('jangkauan (tabel bitset)', () => {
  it('sama dengan cara lama: jumlah terjangkau, transaksi yang diambil, dan jumlah terjangkau di bawah', () => {
    let benih = 7
    const acak = n => { benih = (benih * 1103515245 + 12345) % 2147483648; return benih % n }
    for (let uji = 0; uji < 40; uji++) {
      const rows = Array.from({ length: 5 + acak(30) }, (_, i) => ({ id: i, nominal: (1 + acak(400)) * 10_000 }))
      const batas = (1 + acak(3000)) * 10_000
      const urut = (a, b) => b.nominal - a.nominal
      const j = jangkauan(rows, [10_000], batas, urut)
      const pakai = rows.filter(r => r.nominal <= batas).sort(urut).slice(0, 60)
      const p = polos(pakai, 10_000, batas)
      let bawahLama = -1
      for (let s = 1; s <= p.cap; s++) {
        if (p.bisa[s]) bawahLama = s
        expect(j.ada(s * 10_000)).toBe(p.bisa[s] === 1)
        expect(j.bawah(s * 10_000)).toBe(bawahLama > 0 ? bawahLama * 10_000 : -1)
        if (p.bisa[s]) {
          const lama = []; for (let t = s; t > 0; t -= p.w[p.dari[t]]) lama.push(pakai[p.dari[t]])
          expect(j.ambil(s * 10_000)).toEqual(lama)
        }
      }
    }
  })
})
