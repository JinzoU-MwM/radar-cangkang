import { describe, expect, it } from 'vitest'
import { namaPihak } from '../rekeningKoran.js'

// Keterangan fiktif berformat BCA: berita transfer lalu nama dari bank dalam huruf besar di ujung.
describe('nama pengirim/penerima BCA tidak terpotong', () => {
  it('nama huruf besar di ujung dipakai utuh, berita transfer tidak ikut', () => {
    expect(namaPihak('TRSF E-BANKING CR 0101/FTSCY/WS95031 biaya umroh BUDI SANTOSO MB')).toBe('BUDI SANTOSO MB')
    expect(namaPihak('TRSF E-BANKING DB 0101/FTSCY/WS95031 tiket tgl 13 H AHMAD')).toBe('H AHMAD')
    expect(namaPihak('TRSF E-BANKING CR 0101/FTSCY/WS95031 plunasan Andi SITI AMINAH')).toBe('SITI AMINAH')
  })
  it('kata satu huruf di nama huruf besar tetap ikut', () => {
    expect(namaPihak('TRSF E-BANKING CR 0101/FTSCY/WS95031 ROHMAN H')).toBe('ROHMAN H')
  })
})
