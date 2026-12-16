import { describe, expect, it } from 'vitest'
import { GABUNG, gabungKeberangkatan, lembarGabung, invoiceGabung } from '../penggabungan.js'
import { barisExcel } from '../rekeningKoran.js'

// Data fiktif: dua bank, satu nama membayar di beberapa bulan (rows keberangkatan dikelompokkan per nama).
const jt = 1_000_000
const trx = [
  ['03/03/2025', 20, 'BSI 2222', 'Ani Fiktif'], ['05/03/2025', 22.5, 'BRI 1111', 'Bambang Fiktif'],
  ['09/04/2025', 20, 'BSI 2222', 'Ani Fiktif'], ['10/03/2025', 25, 'BRI 1111', 'Citra Fiktif'],
  ['09/05/2025', 20, 'BSI 2222', 'Ani Fiktif'], ['12/03/2025', 28.3, 'BSI 2222', 'Dodi Fiktif'],
].map(([tgl, n, bank, nama], id) => ({ id, tgl, nominal: n * jt, ket: `TRF DARI ${nama}`, bank, judulBank: bank, sheet: `Pendapatan ${bank}`, kategori: '', nama }))

describe('keluaran sampling', () => {
  it('note pembayaran invoice versi 1 urut tanggal', () => {
    const hasil = gabungKeberangkatan(trx, [{ tgl: '20/05/2025', pax: 4 }], { hargaAwal: 34 * jt, hargaMin: 29 * jt })
    expect(hasil[0].status).toBe('cocok')
    const tgl = invoiceGabung(hasil)[0].bayar.map(b => b.tanggal)
    expect(tgl).toEqual([...tgl].sort())
  })
  it('kotak keberangkatan dua bank: rata-rata, target, harga, diskon di kolom total', () => {
    const hasil = gabungKeberangkatan(trx, [{ tgl: '20/05/2025', pax: 4 }], { hargaAwal: 34 * jt, hargaMin: 29 * jt })
    const b0 = lembarGabung(hasil, trx)[0].baris
    const iKepala = b0.findIndex(r => r[8]?.v && r[10]?.v === 'total')
    for (const label of ['pax', 'diskon']) {
      const r = b0.slice(iKepala).find(x => x[7] === label)
      expect(r[8] ?? '').toBe('')
      expect(typeof r[10].v).toBe('number')
    }
  })
  it('sheet Info Rekening Koran tidak menyebut beban usaha bila tidak dipakai', () => {
    const rows = [{ tgl: '05/01/2025', nominal: 25 * jt, ket: 'TRF DARI ANI FIKTIF', bank: 'BSI', kategori: '' }]
    const info = barisExcel({ pendapatan: { rows }, hpp: { rows: [] }, beban: null })[0].baris.flat().join('\n')
    expect(info).toMatch(/beban usaha tidak dipakai/)
    expect(info).not.toMatch(/beban usaha tanpa minimal/)
  })
})

describe('diskon per pax 0', () => {
  it('transaksi berjumlah pas pax x harga, tanpa diskon dan tanpa pecahan', () => {
    const nom = [12_345_000, 20_000_000, 17_655_000, 30_000_000, 25_000_000, 41_250_000, 8_750_000, 15_000_000]
    const trx = nom.map((n, i) => ({ id: i, tgl: `${String(i + 1).padStart(2, '0')}/01/2025`, nominal: n, ket: `Transfer Dari Fiktif ${i}`, bank: 'BRI 1111', judulBank: 'BRI 1111', sheet: 'Pendapatan BRI 1111', kategori: 'perorangan', nama: `Fiktif${i}` }))
    const [h] = gabungKeberangkatan(trx, [{ tgl: '20/02/2025', pax: 4 }], { ...GABUNG, hargaAwal: 35_000_000, hargaMin: 29_000_000, diskonPax: 0, acak: 0 })
    expect(h.status).toBe('cocok')
    expect(h.diskon).toBe(0)
    expect(h.rows.reduce((s, r) => s + r.nominal, 0)).toBe(h.target)
    expect(h.target % 500_000).toBe(0)
  })
})

describe('saran tanpa diskon', () => {
  it('tidak ada kombinasi pas: disarankan harga lebih rendah atau pax lebih sedikit', () => {
    const nom = [27_000_000, 27_000_000, 27_000_000, 27_000_000]
    const trx = nom.map((n, i) => ({ id: i, tgl: `0${i + 1}/01/2025`, nominal: n, ket: `Transfer Dari Fiktif ${i}`, bank: 'BRI 1111', judulBank: 'BRI 1111', sheet: 'Pendapatan BRI 1111', kategori: 'perorangan', nama: `Fiktif${i}` }))
    const [h] = gabungKeberangkatan(trx, [{ tgl: '20/02/2025', pax: 4 }], { ...GABUNG, hargaAwal: 35_000_000, hargaMin: 29_000_000, diskonPax: 0, acak: 0 })
    expect(h.status).toBe('kurang')
    expect(h.saran).toEqual({ harga: 27_000_000, pax: 0, hargaPax: 0 })
  })
})
