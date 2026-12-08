import { describe, expect, it } from 'vitest'
import { parseAngka, bacaTanggal, deteksiBank, tebakTahun, trxDariBaris, trxDariTabel, bacaCsv, namaDariKet,
  saringSampling, notepadSampling, susunBaris, bankDiKet } from '../rekeningKoran.js'

describe('parseAngka', () => {
  it('format Inggris dan Indonesia', () => {
    expect(parseAngka('15,000,000.00')).toBe(15000000)
    expect(parseAngka('15.000.000,00')).toBe(15000000)
    expect(parseAngka('15.000.000')).toBe(15000000)
    expect(parseAngka('2,500,000.50')).toBe(2500000.5)
    expect(parseAngka('500.00')).toBe(500)
    expect(parseAngka('-1.250.000')).toBe(-1250000)
    expect(parseAngka('')).toBeNull()
  })
})

describe('bacaTanggal', () => {
  it('beragam format, tahun dari periode bila tidak ada', () => {
    expect(bacaTanggal('02/11 TRSF', 2025).tgl).toBe('02/11/2025')
    expect(bacaTanggal('2/11/25 X').tgl).toBe('02/11/2025')
    expect(bacaTanggal('05-Nov-2025 X').tgl).toBe('05/11/2025')
    expect(bacaTanggal('05 Des 2025 X').tgl).toBe('05/12/2025')
    expect(bacaTanggal('2025-11-07 X').tgl).toBe('07/11/2025')
    expect(bacaTanggal('TRSF 02/11')).toBeNull()
    expect(bacaTanggal('45/13 X')).toBeNull()
  })
  it('tahun dan bank dari kop', () => {
    const kop = 'PT BANK CENTRAL ASIA Tbk\nREKENING TAHAPAN\nPERIODE : NOVEMBER 2025\nBank Mandiri disebut di transaksi'
    expect(tebakTahun(kop)).toBe(2025)
    expect(deteksiBank(kop)).toBe('BCA')
    expect(deteksiBank('PT Bank Mandiri (Persero) Tbk')).toBe('MANDIRI')
    // Teks PDF yang dipecah per kata (spasi ganda) dan bank lain disebut di transaksi.
    expect(deteksiBank('PT BANK  CENTRAL  ASIA  Tbk\n04/11  BANK  BRI  DP UMROH')).toBe('BCA')
  })
})

// Pola baris rekening koran BCA (mutasi + saldo, DB di belakang nominal debit, keterangan berlanjut ke baris bawah).
const BCA = [
  'PERIODE : NOVEMBER 2025',
  '01/11  SALDO AWAL  50,000,000.00',
  '02/11  TRSF E-BANKING CR 0211/FTSCY/WS95051  15,000,000.00  65,000,000.00',
  '15000000.00',
  'ANDI SUSANTO',
  '03/11  TRSF E-BANKING DB 0311/FTFVA/WS95031  12,500,000.00 DB  52,500,000.00',
  'BUDI HARTONO',
  '04/11  BI-FAST CR BIF TRANSFER DR  2,500,000.00  55,000,000.00',
  'BANK BRI DP UMROH SITI AMINAH',
  '05/11  SETORAN TUNAI  20,000,000.00  75,000,000.00',
  '06/11  PINDAH BUKU KE REK 1234567  30,000,000.00 DB  45,000,000.00',
  '07/11  TRSF E-BANKING CR 0711/FTSCY/WS1  10,000,800.00  55,000,800.00',
  'CV MAJU',
  '08/11  TRSF E-BANKING DB 0811/FTSCY/WS2  25,000,000.00  30,000,800.00',
  'PT TRAVEL BERKAH',
  '09/11  TRSF E-BANKING CR REFUND PT GAMMA  9,000,000.00  39,000,800.00',
  '10/11  TRSF E-BANKING CR 1011/FTSCY/WS3  6,000,000.00  45,000,800.00',
  'PT DELTA',
  '11/11  TRSF E-BANKING CR PT EPSILON  4,000,000.00  49,000,800.00',
  'Bersambung ke halaman berikut',
]

describe('trxDariBaris (BCA)', () => {
  const trx = trxDariBaris(BCA, { tahun: 2025 })
  it('membaca nominal, arah, dan keterangan lanjutan; angka mentah di keterangan diabaikan', () => {
    expect(trx).toHaveLength(10)
    expect(trx[0]).toMatchObject({ tgl: '02/11/2025', nominal: 15000000, arah: 'K', saldo: 65000000 })
    expect(trx[0].ket).toContain('ANDI SUSANTO')
    expect(trx[0].ket).not.toContain('15000000')
    expect(trx[1]).toMatchObject({ nominal: 12500000, arah: 'D' })
    expect(trx[2]).toMatchObject({ nominal: 2500000, arah: 'K' })
    // Tanpa penanda: arah dari selisih saldo.
    expect(trx[6]).toMatchObject({ nominal: 25000000, arah: 'D' })
  })
  it('saring: bulat ≥5 jt, umroh di bawah 5 jt; tanpa setor tunai, pindah buku, refund, angka berekor', () => {
    const h = saringSampling(trx)
    expect(h.map(r => [r.tgl, r.nama, r.nominal, r.arah, r.alasan])).toEqual([
      ['02/11/2025', 'ANDI SUSANTO', 15000000, 'K', 'besar'],
      ['04/11/2025', 'DP UMROH SITI AMINAH', 2500000, 'K', 'umroh'],
      ['08/11/2025', 'PT TRAVEL BERKAH', 25000000, 'D', 'besar'],
      ['10/11/2025', 'PT DELTA', 6000000, 'K', 'besar'],
    ])
    // 12,5 jt tidak bulat pada kelipatan 1 jt, tetapi bulat pada kelipatan 500 rb.
    expect(saringSampling(trx, { kelipatan: 500_000 }).map(r => r.nominal)).toContain(12500000)
  })
  it('periode: di luar 2025 atau tanpa tahun tidak masuk', () => {
    expect(saringSampling(trxDariBaris(BCA, { tahun: 2026 }))).toEqual([])
    expect(saringSampling(trxDariBaris(BCA.slice(1)))).toEqual([])
    expect(saringSampling(trxDariBaris(BCA, { tahun: 2026 }), { dari: '', sampai: '' })).toHaveLength(4)
  })
  it('notepad: kredit = pendapatan PT, debit = HPP PT, CRLF', () => {
    const h = saringSampling(trx).map(r => ({ ...r, bank: 'BCA', bankLawan: bankDiKet(r.ket, 'BCA') }))
    const txt = notepadSampling(h, { berkas: [{ nama: 'bca-nov.pdf', bank: 'BCA', jumlah: trx.length }], dibuat: new Date(2026, 11, 8) })
    expect(txt).toContain('\r\n')
    expect(txt).toContain('Periode  : 01/01/2025 s.d. 31/12/2025')
    expect(txt).toMatch(/=== KREDIT - PENDAPATAN PT: 3 transaksi, total Rp23\.500\.000 ===/)
    expect(txt).toMatch(/=== DEBIT - HPP PT: 1 transaksi, total Rp25\.000\.000 ===/)
    expect(txt).toMatch(/BCA\s+\| 02\/11\/2025 \| ANDI SUSANTO\s+\|\s+Rp15\.000\.000 \| TRSF E-BANKING CR/)
    expect(txt).toContain('[umroh] [bank lawan BRI]')
    expect(txt).not.toContain('ARAH TIDAK TERBACA')
  })
})

describe('kolom debit/kredit terpisah (pola Mandiri)', () => {
  it('3 angka: debit, kredit, saldo', () => {
    const t = trxDariBaris([
      '01/11/2025  Transfer dari ANDI  0.00  20,000,000.00  70,000,000.00',
      '02/11/2025  Transfer ke BUDI  11,000,000.00  0.00  59,000,000.00',
    ])
    expect(t.map(x => [x.nominal, x.arah])).toEqual([[20000000, 'K'], [11000000, 'D']])
  })
})

describe('tabel CSV', () => {
  it('kolom Debet/Kredit', () => {
    const rows = bacaCsv('Tanggal;Keterangan;Debet;Kredit;Saldo\r\n02/11/2025;"TRF DARI ANDI; LUNAS";0;15.000.000;65.000.000\r\n03/11/2025;SETOR TUNAI;0;20.000.000;85.000.000\r\n04/11/2025;BAYAR UMROH KE PT ARMINA;3.500.000;0;81.500.000\r\n')
    const t = trxDariTabel(rows)
    expect(t.map(x => [x.tgl, x.nominal, x.arah])).toEqual([['02/11/2025', 15000000, 'K'], ['03/11/2025', 20000000, 'K'], ['04/11/2025', 3500000, 'D']])
    expect(saringSampling(t).map(r => r.nama)).toEqual(['ANDI LUNAS', 'UMROH PT ARMINA'])
  })
  it('kolom Mutasi dengan penanda DB/CR', () => {
    const t = trxDariTabel([['Tanggal', 'Keterangan', 'Mutasi', 'Saldo'], ['02/11/2025', 'TRSF X', '15,000,000.00 CR', '1'], ['03/11/2025', 'TRSF Y', '10,000,000.00 DB', '1']])
    expect(t.map(x => x.arah)).toEqual(['K', 'D'])
  })
})

describe('susunBaris dan namaDariKet', () => {
  it('potongan teks PDF disusun per baris', () => {
    const b = susunBaris([{ str: 'ANDI', x: 50, y: 690, page: 1 }, { str: '02/11', x: 10, y: 700, page: 1 }, { str: 'TRSF', x: 50, y: 700.8, page: 1 }])
    expect(b.map(x => x.text)).toEqual(['02/11  TRSF', 'ANDI'])
  })
  it('kode dan kata kanal dibuang', () => {
    expect(namaDariKet('TRSF E-BANKING CR 0211/FTSCY/WS95051 15000000.00 ANDI SUSANTO')).toBe('ANDI SUSANTO')
    expect(namaDariKet('BI-FAST CR BIF TRANSFER DARI BANK BRI SITI')).toBe('SITI')
  })
})
