import { describe, expect, it } from 'vitest'
import { muatTampilan, simpanTampilan, terapkanTampilan } from '../tampilan.js'

const wadah = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) } }

describe('pilihan tampilan', () => {
  it('bawaan normal dan longgar, lalu tersimpan', () => {
    const s = wadah()
    expect(muatTampilan(s)).toEqual({ ukuran: 'normal', padat: false })
    simpanTampilan({ ukuran: 'besar', padat: true }, s)
    expect(muatTampilan(s)).toEqual({ ukuran: 'besar', padat: true })
  })
  it('localStorage yang menolak akses tidak membuat galat', () => {
    const rusak = { getItem() { throw new Error('diblokir') }, setItem() { throw new Error('diblokir') } }
    expect(muatTampilan(rusak)).toEqual({ ukuran: 'normal', padat: false })
    expect(() => simpanTampilan({ ukuran: 'besar', padat: true }, rusak)).not.toThrow()
  })
  it('memasang dan melepas atribut di elemen', () => {
    const el = { dataset: {} }
    terapkanTampilan(el, { ukuran: 'besar', padat: true })
    expect(el.dataset).toEqual({ ukuran: 'besar', padat: '' })
    terapkanTampilan(el, { ukuran: 'normal', padat: false })
    expect(el.dataset).toEqual({})
  })
})
