import { describe, it, expect } from 'vitest'
import { kunciPt, kunciBerkas, rencanaPembaruan, teksPembaruan, dataSimpan } from '../folderTersambung.js'

describe('folder tersambung', () => {
  it('kunci PT tanpa awalan PT dan tanda baca', () => {
    expect(kunciPt('PT Adam Internasional Tur Dan Travel')).toBe('ADAM INTERNASIONAL TUR DAN TRAVEL')
    expect(kunciPt('pt. adam internasional  tur dan travel')).toBe('ADAM INTERNASIONAL TUR DAN TRAVEL')
    expect(kunciPt('')).toBe('')
  })
  it('kunci berkas: folder tersambung, lalu jalur, lalu nama', () => {
    expect(kunciBerkas({ kunci: 'a:BSI/1.pdf', jalur: 'BSI/1.pdf', nama: '1.pdf' })).toBe('a:BSI/1.pdf')
    expect(kunciBerkas({ kunci: '', jalur: 'BSI/1.pdf', nama: '1.pdf' })).toBe('BSI/1.pdf')
    expect(kunciBerkas({ nama: '1.pdf' })).toBe('1.pdf')
  })
  it('hanya berkas baru atau berubah yang dibaca; yang dihapus pengguna tidak masuk lagi', () => {
    const ada = [{ kunci: 'a:1', ukuran: 10, ubah: 1 }, { kunci: 'a:2', ukuran: 10, ubah: 1 }, { kunci: 'a:3', ukuran: 10, ubah: 1 }]
    const isi = [{ kunci: 'a:1', ukuran: 10, ubah: 1 }, { kunci: 'a:2', ukuran: 12, ubah: 2 }, { kunci: 'a:4', ukuran: 5, ubah: 3 }, { kunci: 'a:5', ukuran: 5, ubah: 3 }]
    const r = rencanaPembaruan(isi, ada, ['a:5'])
    expect(r.baru.map(x => x.kunci)).toEqual(['a:4'])
    expect(r.berubah.map(x => x.kunci)).toEqual(['a:2'])
    expect(r.hilang.map(x => x.kunci)).toEqual(['a:3'])
    expect(teksPembaruan(r)).toBe('1 berkas baru, 1 berubah, 1 terhapus dari folder')
    expect(teksPembaruan(rencanaPembaruan(ada, ada))).toBe('tidak ada berkas baru atau berubah')
  })
  it('data simpan tanpa File dan bisa di-clone', () => {
    const d = dataSimpan({ nama: 'x.pdf', kunci: 'a:x.pdf', file: { besar: 1 }, trx: [{ tgl: '01/01/2025', nominal: 5 }], proses: 'baca' })
    expect(d.file).toBeUndefined()
    expect(d.proses).toBeUndefined()
    expect(d.trx).toEqual([{ tgl: '01/01/2025', nominal: 5 }])
    expect(structuredClone(d)).toEqual(d)
  })
})
