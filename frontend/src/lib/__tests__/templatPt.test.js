import { describe, it, expect } from 'vitest'
import { rapikanTemplat, gabungTemplat } from '../templatPt.js'

describe('tema unggahan invoice', () => {
  it('membuang duplikat nama (ambil yang terakhir) dan tema bawaan', () => {
    const hasil = rapikanTemplat([
      { id: 'bawaan-1', nama: 'PT Adam', bawaan: true },
      { id: '1', nama: 'INV20IDCG2025' },
      { id: '2', nama: 'inv20idcg2025 ' },
      { id: '3', nama: 'PT Lain' },
    ])
    expect(hasil.map(x => x.id)).toEqual(['2', '3'])
  })

  it('gabungTemplat: tema yang sudah dihapus di server tidak kembali dari cache lokal', () => {
    const server = [{ id: '2', nama: 'PT Delta' }]
    const lokal = [
      { id: '1', nama: 'INV20IDCG2025' }, // sudah dihapus di server
      { id: '3', nama: 'Tema Lokal', lokal: true }, // belum tersimpan ke server (403)
    ]
    const hasil = gabungTemplat(server, lokal)
    expect(hasil.map(x => x.id)).toEqual(['2', '3'])
  })

  it('gabungTemplat: daftar server kosong menghapus semua tema tersinkron', () => {
    const hasil = gabungTemplat([], [{ id: '1', nama: 'INV20IDCG2025' }])
    expect(hasil).toEqual([])
  })
})
