import { describe, expect, it } from 'vitest'
import { judulHalaman } from '../judulHalaman.js'

describe('judul tab per halaman', () => {
  it('menu dan halaman emiten', () => {
    expect(judulHalaman({ name: 'berita' })).toBe('Berita · Radar Backdoor')
    expect(judulHalaman({ name: 'seasonality' })).toBe('IHSG · Radar Backdoor')
    expect(judulHalaman({ name: 'runningtrade' })).toBe('Running Trade · Radar Backdoor')
    expect(judulHalaman({ name: 'emiten', params: { ticker: 'pack' } })).toBe('PACK · Radar Backdoor')
  })
  it('rute tak dikenal atau kode tidak sah memakai nama situs saja', () => {
    expect(judulHalaman({ name: 'lain' })).toBe('Radar Backdoor')
    expect(judulHalaman({ name: 'emiten', params: { ticker: '<b>' } })).toBe('Radar Backdoor')
    expect(judulHalaman(null)).toBe('Radar Backdoor')
  })
})
