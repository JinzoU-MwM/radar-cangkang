import { describe, expect, it } from 'vitest'
import { parseAngka, bacaTanggal, deteksiBank, tebakTahun, trxDariBaris, trxDariTabel, bacaCsv, namaDariKet,
  saringSampling, notepadSampling, susunBaris, bankDiKet, kategoriHpp, pilihTarget, urutkan, kopTeks,
  bacaRekening, periksaRekening, ringkasPeriksa, alasanBuang, rincianBuang, buangGanda, bulanKosong, namaBulan, remarkSingkat, barisExcel, berkasXlsx,
  namaPihak, kelompokNama, bagianTrx, kategoriBeban, pilihPerPos, nomorRekening, akunDari, susunKopra } from '../rekeningKoran.js'
import { trxDariExcel } from '../penggabungan.js'
import { unzipSync, strFromU8 } from 'fflate'

// Aturan lama (bulat jutaan untuk keduanya) dipakai tes yang sudah ada.
const J = { kelipatan: 1_000_000 }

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
  it('saring: bulat ≥5 jt; tanpa setor tunai, pindah buku, refund, angka berekor', () => {
    const h = saringSampling(trx, J)
    expect(h.map(r => [r.tgl, r.nama, r.nominal, r.arah])).toEqual([
      ['02/11/2025', 'ANDI SUSANTO', 15000000, 'K'],
      ['08/11/2025', 'PT TRAVEL BERKAH', 25000000, 'D'],
      ['10/11/2025', 'PT DELTA', 6000000, 'K'],
    ])
    // 12,5 jt tidak bulat pada kelipatan 1 jt, tetapi bulat pada kelipatan 500 rb.
    expect(saringSampling(trx, { kelipatan: 500_000 }).map(r => r.nominal)).toContain(12500000)
    // Opsi lama: umroh di bawah batas.
    expect(saringSampling(trx, { umroh: true, ...J }).map(r => r.nominal)).toContain(2500000)
    expect(saringSampling(trx, { arah: 'K' }).map(r => r.nominal)).toEqual([15000000, 6000000])
    // Kategori HPP dari remark ("TRAVEL" = vendor).
    expect(h[1].kategori).toBe('vendor')
  })
  it('periode: di luar 2025 atau tanpa tahun tidak masuk', () => {
    expect(saringSampling(trxDariBaris(BCA, { tahun: 2026 }))).toEqual([])
    expect(saringSampling(trxDariBaris(BCA.slice(1)))).toEqual([])
    expect(saringSampling(trxDariBaris(BCA, { tahun: 2026 }), { dari: '', sampai: '', ...J })).toHaveLength(3)
  })
})

describe('bulat jutaan', () => {
  it('enam angka terakhir harus 000.000', () => {
    const t = [10_000_000, 10_000_100, 10_000_800, 10_000_999, 10_500_000, 10_000_000.5, 25_000_000]
      .map((nominal, i) => ({ tgl: `0${i + 1}/03/2025`, ket: 'TRF', nominal, arah: 'K' }))
    expect(saringSampling(t, J).map(r => r.nominal)).toEqual([10_000_000, 25_000_000])
  })
  it('bawaan: pendapatan bulat ribuan (000, 000.000, 000.000.000), HPP tidak harus bulat', () => {
    const n = [10_000_000, 10_250_000, 10_000_800, 2_000_000_000, 10_000_000.5]
    const k = n.map((nominal, i) => ({ tgl: `0${i + 1}/03/2025`, ket: 'TRF', nominal, arah: 'K' }))
    expect(saringSampling(k).map(r => r.nominal)).toEqual([10_000_000, 10_250_000, 2_000_000_000])
    expect(saringSampling(k.map(t => ({ ...t, arah: 'D' }))).map(r => r.nominal)).toEqual(n)
    expect(saringSampling(k, { bulatK: 1e9 }).map(r => r.nominal)).toEqual([2_000_000_000])
    expect(saringSampling(k.map(t => ({ ...t, arah: 'D' })), { bulatD: 1e6 }).map(r => r.nominal)).toEqual([10_000_000, 2_000_000_000])
  })
})

describe('kopTeks', () => {
  it('bank hanya dari kop, bukan dari keterangan transaksi', () => {
    const tanpaKop = ['LAPORAN TRANSAKSI', 'No. Rekening : 0000', '02/01/2025  TRF KE BANK MANDIRI PT X  10,000,000.00  1,000,000.00']
    expect(kopTeks(tanpaKop)).toBe('LAPORAN TRANSAKSI\nNo. Rekening : 0000')
    expect(deteksiBank(kopTeks(tanpaKop))).toBe('')
    expect(deteksiBank(kopTeks(['PT. BANK RAKYAT INDONESIA (PERSERO) Tbk', ...tanpaKop]))).toBe('BRI')
  })
})

describe('urutkan', () => {
  it('tanggal (bawaan) atau nominal terbesar dulu', () => {
    const r = [{ tgl: '05/03/2025', nominal: 10e6 }, { tgl: '01/02/2025', nominal: 30e6 }, { tgl: '01/01/2025', nominal: 10e6 }]
    expect(urutkan(r).map(x => x.tgl)).toEqual(['01/01/2025', '01/02/2025', '05/03/2025'])
    expect(urutkan(r, 'nominal').map(x => x.tgl)).toEqual(['01/02/2025', '01/01/2025', '05/03/2025'])
  })
  it('keduanya: per bulan, dalam bulan yang sama terbesar dulu', () => {
    const r = [{ tgl: '02/01/2025', nominal: 5e6 }, { tgl: '01/01/2025', nominal: 7e6 }, { tgl: '02/01/2025', nominal: 9e6 }, { tgl: '01/02/2025', nominal: 90e6 }, { tgl: '20/01/2025', nominal: 7e6 }]
    expect(urutkan(r, { tanggal: true, nominal: true }).map(x => [x.tgl, x.nominal])).toEqual([
      ['02/01/2025', 9e6], ['01/01/2025', 7e6], ['20/01/2025', 7e6], ['02/01/2025', 5e6], ['01/02/2025', 90e6]])
    expect(urutkan(r, { tanggal: false, nominal: true }).map(x => x.nominal)).toEqual([90e6, 9e6, 7e6, 7e6, 5e6])
  })
})

describe('kategori HPP', () => {
  it('tiket/PNR, hotel, visa, LA, manasik, perlengkapan, vendor', () => {
    expect(kategoriHpp('TRSF E-BANKING DB PEMBAYARAN TIKET PNR AB12CD')).toBe('tiket')
    expect(kategoriHpp('PELUNASAN HOTEL MAKKAH')).toBe('hotel')
    expect(kategoriHpp('BAYAR VISA JAMAAH')).toBe('visa')
    expect(kategoriHpp('LAND ARRANGEMENT FEB')).toBe('LA')
    expect(kategoriHpp('DP LA MARET')).toBe('LA')
    expect(kategoriHpp('KONSUMSI MANASIK')).toBe('manasik')
    expect(kategoriHpp('PERLENGKAPAN KOPER IHRAM')).toBe('perlengkapan')
    expect(kategoriHpp('PEMBAYARAN VENDOR')).toBe('vendor')
    expect(kategoriHpp('GAJI KARYAWAN')).toBe('')
    expect(kategoriHpp('SALDO LAMA')).toBe('')
  })
  it('opsi hanyaKategori membuang debit tanpa kategori', () => {
    const t = [{ tgl: '05/02/2025', ket: 'TRF KE PT X', nominal: 10e6, arah: 'D' }, { tgl: '06/02/2025', ket: 'HOTEL MADINAH', nominal: 20e6, arah: 'D' },
      { tgl: '07/02/2025', ket: 'TRF MASUK', nominal: 30e6, arah: 'K' }, { tgl: '08/02/2025', ket: 'GAJI KARYAWAN', nominal: 40e6, arah: 'D' }]
    expect(saringSampling(t, { hanyaKategori: true }).map(r => r.ket)).toEqual(['HOTEL MADINAH', 'TRF MASUK', 'GAJI KARYAWAN'])
  })
})

describe('pilihTarget (±50% dari total yang diinput)', () => {
  // 12 bulan × 3 transaksi: 10, 20, 30 jt (total 720 jt).
  const rows = []
  for (let m = 1; m <= 12; m++) for (const v of [10, 20, 30]) rows.push({ tgl: `${String(v / 10).padStart(2, '0')}/${String(m).padStart(2, '0')}/2025`, ket: 'X', nominal: v * 1e6, arah: 'K' })
  it('mencapai target atau sedikit di atasnya, tersebar ke semua bulan, urut tanggal', () => {
    const p = pilihTarget(rows, 720e6 * 0.5)
    const jumlah = p.reduce((s, r) => s + r.nominal, 0)
    expect(jumlah).toBeGreaterThanOrEqual(360e6)
    expect(jumlah).toBeLessThan(360e6 + 10e6)
    expect(new Set(p.map(r => r.tgl.slice(3, 5))).size).toBe(12)
    const kunci = p.map(r => r.tgl.split('/').reverse().join(''))
    expect(kunci).toEqual([...kunci].sort())
  })
  it('yang berkategori didahulukan; tanpa target semua baris', () => {
    const r = [{ tgl: '01/01/2025', nominal: 30e6, kategori: '' }, { tgl: '02/01/2025', nominal: 20e6, kategori: 'hotel' }]
    expect(pilihTarget(r, 20e6).map(x => x.kategori)).toEqual(['hotel'])
    // Kurang 5 jt setelah yang muat diambil: ditutup transaksi berikutnya, tidak berhenti di bawah target.
    expect(pilihTarget(r, 25e6)).toHaveLength(2)
    expect(pilihTarget(r, 0)).toHaveLength(2)
  })
  it('contoh laporan: pendapatan Rp10.461.797.500, sampel 50% atau sedikit di atasnya', () => {
    const banyak = Array.from({ length: 400 }, (_, i) => ({ tgl: `${String(i % 28 + 1).padStart(2, '0')}/${String(i % 12 + 1).padStart(2, '0')}/2025`, nominal: (5 + (i * 7) % 90) * 1e6, arah: 'K' }))
    const target = 10_461_797_500 * 0.5
    const jumlah = pilihTarget(banyak, target).reduce((s, r) => s + r.nominal, 0)
    expect(jumlah).toBeGreaterThanOrEqual(target)
    expect(jumlah).toBeLessThan(target + 5e6)
  })
  it('transaksi tidak cukup: semua diambil', () => {
    const r = [{ tgl: '01/01/2025', nominal: 10e6 }, { tgl: '01/02/2025', nominal: 20e6 }]
    expect(pilihTarget(r, 100e6)).toHaveLength(2)
  })
})

describe('notepad', () => {
  const trx = trxDariBaris(BCA, { tahun: 2025 })
  it('PENDAPATAN: Tanggal | Remark | Credit; HPP: Tanggal | Remark | Debit; CRLF', () => {
    const h = saringSampling(trx, J)
    const pend = h.filter(r => r.arah === 'K'), hpp = h.filter(r => r.arah === 'D')
    const txt = notepadSampling({ pendapatan: { rows: pend, total: 42e6, target: 21e6 }, hpp: { rows: hpp, total: 100e6, persen: 25, target: 25e6 } },
      { berkas: [{ nama: 'bca-nov.pdf', bank: 'BCA', jumlah: trx.length }], dibuat: new Date(2026, 11, 8) })
    expect(txt).toContain('\r\n')
    expect(txt).toContain('Periode  : 01/01/2025 s.d. 30/11/2025')
    expect(notepadSampling({}, {})).toContain('bulat pendapatan: ribuan (000); bulat HPP: tidak harus')
    expect(txt).toMatch(/=== PENDAPATAN: 2 transaksi, total Rp21\.000\.000 ===/)
    expect(txt).toContain('Total pendapatan diinput Rp42.000.000, target 50% = Rp21.000.000; sampel 50% dari total')
    expect(txt).toMatch(/Tanggal\s+\| Remark\s+\|\s+Credit/)
    expect(txt).toMatch(/02\/11\/2025 \| TRSF E-BANKING CR 0211\/FTSCY\/WS95051 ANDI SUSANTO\s+\|\s+Rp15\.000\.000/)
    expect(txt).toMatch(/=== HPP: 1 transaksi, total Rp25\.000\.000 ===/)
    // Persen HPP terpisah dari pendapatan.
    expect(txt).toContain('Total hpp diinput Rp100.000.000, target 25% = Rp25.000.000; sampel 25% dari total')
    expect(txt).toMatch(/Tanggal\s+\| Remark\s+\|\s+Debit/)
    expect(txt).toMatch(/08\/11\/2025 \| TRSF E-BANKING DB 0811\/FTSCY\/WS2 PT TRAVEL BERKAH \[vendor\]\s+\|\s+Rp25\.000\.000/)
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
    expect(saringSampling(t).map(r => r.nama)).toEqual(['ANDI LUNAS'])
    expect(saringSampling(t, { umroh: true }).map(r => r.nama)).toEqual(['ANDI LUNAS', 'UMROH PT ARMINA'])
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

describe('periksaRekening (kesinambungan saldo)', () => {
  // Rekening koran rekaan: saldo awal 10 jt, tiga transaksi, total mutasi dan saldo akhir tercetak.
  const RK = [
    'SALDO AWAL 10,000,000.00',
    '02/01/2025  TRSF E-BANKING CR PT ALFA  5,000,000.00 CR  15,000,000.00',
    '05/01/2025  TRSF E-BANKING DB PT BETA  3,000,000.00 DB  12,000,000.00',
    '09/01/2025  TRSF E-BANKING CR PT GAMA  8,000,000.00 CR  20,000,000.00',
    'MUTASI CR : 13,000,000.00',
    'MUTASI DB : 3,000,000.00',
    'SALDO AKHIR 20,000,000.00',
  ]
  it('membaca saldo awal/akhir dan total mutasi tercetak', () => {
    const { trx, info } = bacaRekening(RK, { tahun: 2025 })
    expect(trx).toHaveLength(3)
    expect(info).toEqual({ saldoAwal: 10e6, saldoAkhir: 20e6, totalK: 13e6, totalD: 3e6 })
  })
  it('Muamalat: saldo awal diulang tiap halaman, bagi hasil di bawah Rp1, ringkasan sebaris', () => {
    // Rekaan berformat Muamalat: kolom Dr/Cr di depan nominal, kop "Saldo Awal : 0.00" dicetak ulang di halaman 2.
    const MUA = [
      'Saldo Awal  :  0.00',
      '02-02-2025  02-02-25  446  TRANSFER DARI PT ALFA  C  20,000,000.00  20,000,000.00',
      '15-02-2025  15-02-25  311  BY MATERAI  D  10,000.00  19,990,000.00',
      '28-02-2025  01-03-25  G21  PROFIT GIRO  C  0.31  19,990,000.31',
      'Saldo Awal  :  0.00',
      '31-03-2025  31-03-25  G21  PROFIT GIRO  C  5.23  19,990,005.54',
      '31-03-2025  31-03-25  H00  BIAYA ADM  D  15,000.00  19,975,005.54',
      'Total Debet  :  25,000.00',
      'Total Kredit  :  20,000,005.54',
      'Saldo Akhir  :  19,975,005.54  Saldo Float  :  0.00  Saldo Rata-rata  :  19,980,000.00',
    ]
    const { trx, info } = bacaRekening(MUA, { tahun: 2025 })
    expect(info).toMatchObject({ saldoAwal: 0, saldoAkhir: 19_975_005.54 })
    expect(trx.map(t => t.arah)).toEqual(['K', 'D', 'K', 'K', 'D'])
    expect(periksaRekening(trx, info).cek.every(c => c.ok)).toBe(true)
  })
  it('semua nyambung: COCOK', () => {
    const { trx, info } = bacaRekening(RK, { tahun: 2025 })
    const p = periksaRekening(trx, info)
    expect(p).toMatchObject({ status: 'cocok', diuji: 3, cocok: 3, putus: [] })
    expect(p.cek.every(c => c.ok)).toBe(true)
    expect(ringkasPeriksa(p)).toMatch(/^COCOK: saldo nyambung 3\/3 baris/)
  })
  it('baris terlewat: saldo putus di baris sesudahnya, total tidak cocok', () => {
    const { trx, info } = bacaRekening(RK.filter((_, i) => i !== 2), { tahun: 2025 })
    const p = periksaRekening(trx, info)
    expect(p.status).toBe('periksa')
    expect(p.putus).toHaveLength(1)
    expect(p.putus[0]).toMatchObject({ tgl: '09/01/2025', harap: 23e6, saldo: 20e6, selisih: -3e6 })
    expect(p.cek.find(c => c.k === 'debit')).toMatchObject({ ok: false, hitung: 0, tertulis: 3e6 })
    expect(ringkasPeriksa(p)).toMatch(/^PERIKSA:/)
  })
  it('urutan baru ke lama dibalik dulu', () => {
    const { trx, info } = bacaRekening(RK, { tahun: 2025 })
    expect(periksaRekening([...trx].reverse(), info).status).toBe('cocok')
  })
  it('tanpa saldo per baris: tak teruji', () => {
    const p = periksaRekening([{ tgl: '01/01/2025', nominal: 5e6, arah: 'K', saldo: null }], {})
    expect(p.status).toBe('tak-teruji')
    expect(ringkasPeriksa(p)).toMatch(/tidak bisa diperiksa/)
  })
  it('contoh BCA di atas nyambung', () => {
    const { trx, info } = bacaRekening(BCA, { tahun: 2025 })
    expect(periksaRekening(trx, info).putus).toEqual([])
  })
})

describe('kelengkapan: dibuang, ganda, bulan kosong', () => {
  const t = (tgl, ket, nominal, arah = 'K', saldo = null) => ({ tgl, ket, nominal, arah, saldo })
  it('alasan dibuang', () => {
    expect(alasanBuang(t('02/01/2025', 'SETORAN TUNAI CABANG', 10e6))).toBe('setoran tunai')
    expect(alasanBuang(t('02/01/2025', 'PEMINDAHBUKUAN KE GIRO', 10e6))).toBe('pindah buku')
    // Remark BRI terpotong: "PINDAH BUK".
    expect(alasanBuang(t('18/07/2025', 'PT DELTA CIPTA GLOBALINDO-BSM-PINDAH BUK BRI0372', 500e6))).toBe('pindah buku')
    expect(alasanBuang(t('18/07/2025', 'PINDAH BUKIT INDAH', 500e6))).toBe('')
    expect(alasanBuang(t('02/01/2025', 'REFUND JAMAAH', 10e6, 'D'))).toBe('refund')
    expect(alasanBuang(t('02/01/2024', 'TRF PT A', 10e6))).toBe('di luar periode')
    expect(alasanBuang(t('02/01/2025', 'TRF PT A', 4e6))).toBe('di bawah minimal')
    expect(alasanBuang(t('02/01/2025', 'TRF PT A', 10_000_800))).toBe('tidak bulat')
    expect(alasanBuang(t('02/01/2025', 'TRF PT A', 10e6, ''))).toBe('arah tak terbaca')
    expect(alasanBuang(t('02/01/2025', 'TRF PT A', 10e6, 'D'), { hanyaKategori: true })).toBe('HPP tanpa kategori')
    expect(alasanBuang(t('02/01/2025', 'TRF PT A', 10e6))).toBe('')
  })
  it('rincian: hitung per alasan, daftar hanya yang >= minimal', () => {
    const r = rincianBuang([t('02/01/2025', 'SETORAN TUNAI', 20e6), t('03/01/2025', 'TRF', 1e6), t('04/01/2025', 'TRF', 12_500_000), t('05/01/2025', 'TRF', 9e6)], J)
    expect(r.hitung).toEqual({ 'setoran tunai': 1, 'di bawah minimal': 1, 'tidak bulat': 1 })
    expect(r.baris.map(x => [x.tgl, x.alasanBuang])).toEqual([['02/01/2025', 'setoran tunai'], ['04/01/2025', 'tidak bulat']])
    expect(r.jumlah['tidak bulat'].K).toEqual({ n: 1, nominal: 12_500_000 })
    expect(r.total).toEqual({ K: { n: 3, nominal: 33_500_000 }, D: { n: 0, nominal: 0 } })
  })
  it('ganda antar berkas dibuang dari berkas kemudian; dalam satu berkas tidak', () => {
    const a = t('31/03/2025', 'TRF PT A', 10e6, 'K', 50e6), b = t('01/04/2025', 'TRF PT B', 7e6, 'K', 57e6)
    const g = buangGanda([
      { nama: 'jan-mar.pdf', trx: [a, { ...a }] },
      { nama: 'mar-jun.pdf', trx: [{ ...a, ket: 'TRF  PT A' }, b] },
    ])
    expect(g.perBerkas.map(x => x.length)).toEqual([2, 1])
    expect(g.ganda).toHaveLength(1)
    expect(g.ganda[0]).toMatchObject({ berkas: 'mar-jun.pdf', sama: 'jan-mar.pdf' })
  })
  it('ganda antar berkas rekening sama tetap terdeteksi walau keterangan beda format atau arah kosong', () => {
    const g = buangGanda([
      { nama: 'dotmatrix.pdf', bank: 'MANDIRI', rekening: '163-00-0107377-7', periksa: { cocok: 5 }, trx: [
        t('15/05/2025', 'AGF-OtoGrabFnd', 79735279.87, '', 10000),
        t('16/05/2025', 'AGF-OtoGrabFnd', 18998412.00, '', 1011587.00), // tanpa sen
      ] },
      { nama: 'full.pdf', bank: 'MANDIRI', rekening: '1630001073777', periksa: { cocok: 180 }, trx: [
        t('15/05/2025', '16307 AGF (Auto Grab Fund) Dari 1630001073777', 79735279.87, 'D', 10000),
        t('16/05/2025', '16307 AGF (Auto Grab Fund)', 18998412.35, 'D', 1011587.65),
      ] },
    ])
    // Versi berkas yang lebih bersih (cocok: 180) dipertahankan; versi dotmatrix (rekening ber-strip & tanpa sen) dibuang.
    expect(g.perBerkas.map(x => x.length)).toEqual([0, 2])
    expect(g.ganda).toHaveLength(2)
    expect(g.ganda[0]).toMatchObject({ berkas: 'dotmatrix.pdf', sama: 'full.pdf' })
  })
  it('dua berkas bernama sama tetapi rekening berbeda dengan transaksi identik: keduanya tetap dihitung', () => {
    const a = t('15/05/2025', 'SETORAN', 10e6, 'K', 50e6)
    const g = buangGanda([
      { nama: 'JANUARI - DESEMBER 2025.pdf', bank: 'BJB', rekening: '7040201680521', trx: [a] },
      { nama: 'JANUARI - DESEMBER 2025.pdf', bank: 'BJB', rekening: '7040122683562', trx: [{ ...a }] },
    ])
    expect(g.perBerkas.map(x => x.length)).toEqual([1, 1])
    expect(g.ganda).toHaveLength(0)
  })
  it('dua berkas bernama sama dari rekening sama dengan transaksi identik: ganda tetap dibuang (berdasarkan indeks)', () => {
    const a = t('15/05/2025', 'TRF MASUK', 10e6, 'K', 50e6)
    const g = buangGanda([
      { nama: '1.pdf', bank: 'MANDIRI', rekening: '1630001073777', trx: [a] },
      { nama: '1.pdf', bank: 'MANDIRI', rekening: '163-00-0107377-7', trx: [{ ...a }] },
    ])
    expect(g.perBerkas.map(x => x.length)).toEqual([1, 0])
    expect(g.ganda).toHaveLength(1)
  })
  it('rekening sama tetapi bank kosong di satu berkas: ganda tetap dibuang; bank berbeda tetap dipisah', () => {
    const a = t('15/05/2025', 'TRF MASUK', 10e6, 'K', 50e6)
    const g1 = buangGanda([
      { nama: 'a.pdf', bank: 'MANDIRI', rekening: '1630001073777', trx: [a] },
      { nama: 'b.pdf', bank: '', rekening: '163-00-0107377-7', trx: [{ ...a }] },
    ])
    expect(g1.perBerkas.map(x => x.length)).toEqual([1, 0])
    expect(g1.ganda).toHaveLength(1)
    expect(g1.ganda[0]).toMatchObject({ berkas: 'b.pdf', sama: 'a.pdf' })
    const g2 = buangGanda([
      { nama: 'a.pdf', bank: 'MANDIRI', rekening: '1630001073777', trx: [a] },
      { nama: 'c.pdf', bank: 'BCA', rekening: '1630001073777', trx: [{ ...a }] },
    ])
    expect(g2.perBerkas.map(x => x.length)).toEqual([1, 1])
    expect(g2.ganda).toHaveLength(0)
  })
  it('berkas PERIKSA yang isinya sudah tercakup berkas COCOK dari rekening sama ditandai tercakup dan tidak masuk hitungan', () => {
    const t1 = t('15/01/2025', 'TRF JAN', 10e6, 'K', 50e6)
    const t2 = t('15/05/2025', 'AGF DARI 163', 34_833_630.34, 'D', 10_000)
    const t3 = t('20/11/2025', 'TRF NOV', 20e6, 'K', 30_010_000)
    const g = buangGanda([
      { nama: '1. JANUARI - DESEMBER FULL 2025.pdf', bank: 'MANDIRI', rekening: '1630001073777', periksa: { status: 'cocok', cocok: 184 }, trx: [t1, t2, t3] },
      { nama: 'MEI - NOVEMBER 2025.pdf', bank: 'MANDIRI', rekening: '163-00-0107377-7', periksa: { status: 'periksa', cocok: 1 }, trx: [
        { ...t2 },
        t('16/05/2025', 'AGF-RUSAK-OCR', 34_833_630.34, 'K', 10_000), // baris OCR salah baca
      ] },
    ])
    expect(g.tercakup).toEqual(['', '1. JANUARI - DESEMBER FULL 2025.pdf'])
    expect(g.perBerkas.map(x => x.length)).toEqual([3, 0])
    // Berkas bulan terpisah (Feb tidak ada di berkas utama) tidak pernah ditandai tercakup.
    const gFeb = buangGanda([
      { nama: '1. JANUARI - DESEMBER 2025.pdf', bank: 'BCA', rekening: '5421498998', periksa: { status: 'cocok', cocok: 10 }, trx: [t1, t3] },
      { nama: '2. FEBRUARI 2025.pdf', bank: 'BCA', rekening: '5421498998', periksa: { status: 'periksa', cocok: 1 }, trx: [t('10/02/2025', 'TRF FEB', 5e6, 'K', 55e6)] },
    ])
    expect(gFeb.tercakup).toEqual(['', ''])
    expect(gFeb.perBerkas.map(x => x.length)).toEqual([2, 1])
  })
  it('bacaRekening: ganda antar periode kop tumpang tindih dalam satu PDF dibuang; kembar di periode sama tetap dihitung', () => {
    const baris = [
      'PERIODE : 01/01/2025 s/d 31/01/2025',
      'SALDO AWAL 100,000,000.00',
      '10/01/2025 TRF MASUK A 10,000,000.00 CR 110,000,000.00',
      '10/01/2025 TRF MASUK A 10,000,000.00 CR 110,000,000.00',
      '30/01/2025 TRF MASUK B 5,000,000.00 CR 115,000,000.00',
      'PERIODE : 25/01/2025 s/d 28/02/2025',
      '30/01/2025 TRF MASUK B 5,000,000.00 CR 115,000,000.00',
      '05/02/2025 TRF MASUK C 8,000,000.00 CR 123,000,000.00',
    ]
    const { trx } = bacaRekening(baris, { tahun: 2025 })
    // Dua baris 10/01 di periode yang sama tetap dihitung; baris 30/01 yang muncul lagi di periode kedua dibuang.
    expect(trx.map(x => [x.tgl, x.nominal])).toEqual([
      ['10/01/2025', 10_000_000],
      ['10/01/2025', 10_000_000],
      ['30/01/2025', 5_000_000],
      ['05/02/2025', 8_000_000],
    ])
  })
  it('saringan: Overbooking pembelian/pelunasan/PLNSN ditandai perluCek, Cash Dep jadi setoran tunai', () => {
    const rows = [
      t('10/02/2025', 'SA Overbooking CA PEMBELIAN DOLAR', 20e6, 'D'),
      t('11/02/2025', 'Overbooking PELUNASAN HOTEL', 15e6, 'D'),
      t('12/02/2025', 'SA Overbooking PLNSN TIKET', 12e6, 'D'),
      t('13/02/2025', 'SA Overbooking CA ANTAR REKENING', 25e6, 'D'),
      t('14/02/2025', 'SA Cash Dep NoBook TABUNGAN', 10e6, 'K'),
    ]
    expect(alasanBuang(rows[0])).toBe('')
    expect(alasanBuang(rows[1])).toBe('')
    expect(alasanBuang(rows[2])).toBe('')
    expect(alasanBuang(rows[3])).toBe('pindah buku')
    expect(alasanBuang(rows[4])).toBe('setoran tunai')
    const lolos = saringSampling(rows)
    expect(lolos).toHaveLength(3)
    expect(lolos.every(r => r.perluCek === 'overbooking')).toBe(true)
  })
  it('bulan kosong dalam periode', () => {
    const trx = ['15/01/2025', '02/02/2025', '30/04/2025'].map(d => t(d, 'X', 1))
    expect(bulanKosong(trx, '2025-01-01', '2025-05-31')).toEqual(['2025-03', '2025-05'])
    expect(bulanKosong(trx, '2025-01-01', '2025-02-28')).toEqual([])
    expect(namaBulan('2025-03')).toBe('Mar 2025')
  })
  it('kepala Notepad memuat kelengkapan', () => {
    const teks = notepadSampling({ pendapatan: { rows: [] }, hpp: { rows: [] } },
      { kelengkapan: { bulanKosong: ['2025-03'], ganda: 2, dibuang: { refund: 3 } } })
    expect(teks).toContain('TIDAK ADA transaksi di Mar 2025')
    expect(teks).toContain('Ganda    : 2 transaksi')
    expect(teks).toContain('Dibuang  : refund 3')
  })
})

describe('remarkSingkat (nama rekaan)', () => {
  it('teks asli rekening koran; hanya jam di depan dan teks Terbilang yang tidak ikut', () => {
    const cek = {
      '10:54:15 Transfer BI-Fast dari Bank Lain - SITI 8888669': 'Transfer BI-Fast dari Bank Lain - SITI 8888669',
      '09:15:00 Transfer Dari Budi Santoso via BRImo 8888301': 'Transfer Dari Budi Santoso via BRImo 8888301',
      '13:07:51 RTGS#PT ALFA JAYA ABA#BSMDIDJA 0369891': 'RTGS#PT ALFA JAYA ABA#BSMDIDJA 0369891',
      'Transfer ke BANK CENTRAL ASIA - 8890410 0053030502 - Mitra Wisata Pt': 'Transfer ke BANK CENTRAL ASIA - 8890410 0053030502 - Mitra Wisata Pt',
      'TRSF E-BANKING DB 0811/FTSCY/WS2 PT TRAVEL BERKAH': 'TRSF E-BANKING DB 0811/FTSCY/WS2 PT TRAVEL BERKAH',
      '10:15:07 Transfer Dari Budi Santoso via BRImo 8888301 Terbilang / In Words DUA RATUS LIMA PULUH SATU JUTA RUPIAH': 'Transfer Dari Budi Santoso via BRImo 8888301',
    }
    for (const [a, b] of Object.entries(cek)) expect(remarkSingkat(a)).toBe(b)
  })
  it('nama PT/orang di ujung tidak dipotong; hanya ekor sistem IBIZ/Created By yang dibuang', () => {
    expect(remarkSingkat('Transfer ke BANK MANDIRI (PERSERO), PT - 8890402 1550020152016 - Permata Kencana Mulia Pt'))
      .toBe('Transfer ke BANK MANDIRI (PERSERO), PT - 8890402 1550020152016 - Permata Kencana Mulia Pt')
    expect(remarkSingkat('Transfer ke BANK CENTRAL ASIA - 8890407 7510580308 - Eko Suprihono Se'))
      .toBe('Transfer ke BANK CENTRAL ASIA - 8890407 7510580308 - Eko Suprihono Se')
    expect(remarkSingkat('10:01:11 Transfer Dari Budi Santoso 8888244 IBIZ_123501000865563_20250101_20250131_ Created By IBBIZ 1776826874422421198 04/22/2026 10:01:11'))
      .toBe('Transfer Dari Budi Santoso 8888244')
    expect(remarkSingkat('Transfer ke BANK CENTRAL ASIA - 8890410 0053030502 - Mitra Wisata Pt IBIZ_123501000865563_20250501_20250531_ Created By IBBIZ 1776'))
      .toBe('Transfer ke BANK CENTRAL ASIA - 8890410 0053030502 - Mitra Wisata Pt')
  })
  it('Notepad: remark dari rekening koran dan baris TOTAL di akhir tiap bagian', () => {
    const rows = [{ tgl: '06/01/2025', ket: '10:54:15 Transfer Dari Budi Santoso via BRImo 8888301', nominal: 67_500_000, arah: 'K' },
      { tgl: '08/01/2025', ket: 'RTGS#PT ALFA JAYA 0369891', nominal: 900_000_000, arah: 'K' }]
    const txt = notepadSampling({ pendapatan: { rows }, hpp: { rows: [] } })
    expect(txt).toMatch(/06\/01\/2025 \| Transfer Dari Budi Santoso via BRImo 8888301\s+\|\s+Rp67\.500\.000/)
    expect(txt).toMatch(/TOTAL\s+\| 2 transaksi\s+\|\s+Rp967\.500\.000/)
    // Semua baris sama lebar walau remark panjang (kolom tetap rata).
    const panjang = notepadSampling({ pendapatan: { rows: [...rows, { tgl: '09/01/2025', ket: 'X'.repeat(120), nominal: 5e6, arah: 'K' }] }, hpp: { rows: [] } })
    const tabel = panjang.split('\r\n').filter(l => /^(\d\d\/|TOTAL)/.test(l))
    expect(new Set(tabel.map(l => l.length)).size).toBe(1)
  })
})

describe('Excel (.xlsx)', () => {
  const bagian = {
    pendapatan: { rows: [{ tgl: '06/01/2025', ket: '10:54:15 Transfer Dari Budi Santoso via BRImo 8888301', nominal: 67_500_000, arah: 'K' },
      { tgl: '16/01/2025', ket: 'RTGS#PT ALFA & SONS <JAYA> 0369891', nominal: 900_000_000, arah: 'K' }] },
    hpp: { rows: [{ tgl: '05/02/2025', ket: 'Transfer ke BANK BNI - 8890401 - Garuda Indonesia', nominal: 207_611_730, arah: 'D', kategori: 'tiket' }] },
  }
  it('sheet Info, Pendapatan, HPP; tanggal dan nominal sebagai angka, baris TOTAL', () => {
    const l = barisExcel(bagian, { dibuat: new Date(2026, 11, 8) })
    expect(l.map(x => x.nama)).toEqual(['Info', 'Pendapatan', 'HPP', 'Beban Usaha'])
    expect(l[0].baris[0]).toEqual(['SAMPLING REKENING KORAN'])
    const p = l[1].baris
    expect(p[0].map(c => c.v)).toEqual(['Tanggal', 'Remark', 'Credit', 'Kategori', 'Nama'])
    expect(p[1]).toEqual([{ v: 45663, s: 2 }, 'Transfer Dari Budi Santoso via BRImo 8888301', 67_500_000, '', 'Budi Santoso'])
    expect(p.at(-1)[1].v).toBe('2 transaksi')
    expect(p.at(-1)[2].rumus).toBe('SUM(C2:C3)')
    expect(l[2].baris[0][2].v).toBe('Debit')
    expect(l[2].baris[1][3]).toBe('tiket')
    expect(l[2].baris[1][4]).toBe('Garuda Indonesia')
  })
  it('berkas zip berisi XML yang benar dan aman (karakter khusus di-escape)', () => {
    const z = unzipSync(berkasXlsx(bagian))
    expect(Object.keys(z)).toEqual(expect.arrayContaining(['[Content_Types].xml', 'xl/workbook.xml', 'xl/styles.xml',
      'xl/worksheets/sheet1.xml', 'xl/worksheets/sheet2.xml', 'xl/worksheets/sheet3.xml', 'xl/worksheets/sheet4.xml']))
    expect(strFromU8(z['xl/workbook.xml'])).toContain('<sheet name="Pendapatan" sheetId="2" r:id="rId2"/>')
    const s2 = strFromU8(z['xl/worksheets/sheet2.xml'])
    expect(s2).toContain('RTGS#PT ALFA &amp; SONS &lt;JAYA&gt; 0369891')
    expect(s2).toContain('<c r="C3" s="3"><v>900000000</v></c>')
    expect(s2).toContain('<f>SUM(C2:C3)</f><v>967500000</v>')
  })
})

describe('nama pihak dan kelompok (nama rekaan)', () => {
  it('nama pengirim/penerima dari remark', () => {
    const cek = {
      'Transfer ke BANK MANDIRI (PERSERO), PT - 8890402 1550020152016 - Garuda Indonesia': 'Garuda Indonesia',
      '09:15:00 Transfer Dari Budi Santoso via BRImo 8888301': 'Budi Santoso',
      'Transfer BI-Fast dari Bank Lain - SITI 8888669': 'SITI',
      'RTGS#PT ALFA JAYA ABA#BSMDIDJA 0369891': 'PT ALFA JAYA ABA',
      'DARI TONO 5616052': 'TONO',
      'PTA TO GARUDA INDONESIA 8890405': 'GARUDA INDONESIA',
      '12:37:09 - ; ESB:INDS:0002800D:0e659044842b 4829051': '(tanpa nama)',
    }
    for (const [a, b] of Object.entries(cek)) expect(namaPihak(a)).toBe(b)
  })
  it('nama sama dikelompokkan (huruf besar/kecil, PT, nama terpotong), urut total terbesar', () => {
    const r = [
      { tgl: '01/01/2025', ket: 'Transfer ke BANK BCA - 8890401 - Tom Valasindo Pt', nominal: 100e6, arah: 'D' },
      { tgl: '02/01/2025', ket: 'Transfer ke BANK BCA - 8890402 - Tom Valasindo', nominal: 50e6, arah: 'D' },
      { tgl: '03/01/2025', ket: 'Transfer ke BANK BNI - 8890403 - Elkasaas Wisata Timu', nominal: 70e6, arah: 'D' },
      { tgl: '04/01/2025', ket: 'Transfer ke BANK BNI - 8890404 - Pt Elkasaas Wisata Timur Tengah', nominal: 90e6, arah: 'D' },
      { tgl: '05/01/2025', ket: 'Transfer ke BANK BNI - 8890405 - Garuda Indonesia', nominal: 10e6, arah: 'D' },
    ]
    const g = kelompokNama(r)
    expect(g.map(x => [x.nama, x.rows.length, x.total])).toEqual([
      ['Pt Elkasaas Wisata Timur Tengah', 2, 160e6], ['Tom Valasindo Pt', 2, 150e6], ['Garuda Indonesia', 1, 10e6]])
    const u = urutkan(r, { tanggal: true, nominal: false, nama: true })
    expect(u.map(x => x.kelompok)).toEqual(['Pt Elkasaas Wisata Timur Tengah', 'Pt Elkasaas Wisata Timur Tengah', 'Tom Valasindo Pt', 'Tom Valasindo Pt', 'Garuda Indonesia'])
    expect(u.map(x => x.tgl).slice(0, 2)).toEqual(['03/01/2025', '04/01/2025'])
    const txt = notepadSampling({ hpp: { rows: u } })
    expect(txt).toMatch(/Subtotal Pt Elkasaas Wisata Timur Tengah \(2 transaksi\)\s+\|\s+Rp160\.000\.000/)
    expect(txt).toMatch(/TOTAL\s+\| 5 transaksi\s+\|\s+Rp320\.000\.000/)
    // Label subtotal tidak terpotong dan kolom tetap rata.
    const tabel = txt.split('\r\n').filter(l => /^(\d\d\/|TOTAL|\s{10} \| Subtotal)/.test(l))
    expect(new Set(tabel.map(l => l.length)).size).toBe(1)
  })
})

describe('beban usaha dan kategori', () => {
  const t = (ket, arah = 'D') => ({ tgl: '05/02/2025', ket, nominal: 10e6, arah })
  it('debit operasional ke beban usaha, sisanya HPP; kategori selalu terisi', () => {
    expect(bagianTrx(t('PEMBAYARAN GAJI KARYAWAN FEB'))).toBe('beban')
    expect(bagianTrx(t('BAYAR LISTRIK PLN KANTOR'))).toBe('beban')
    expect(bagianTrx(t('PERLENGKAPAN KANTOR ATK'))).toBe('beban')
    expect(bagianTrx(t('PERLENGKAPAN KOPER JAMAAH'))).toBe('hpp')
    expect(bagianTrx(t('Transfer ke BANK BNI - 8890401 - Garuda Indonesia'))).toBe('hpp')
    expect(bagianTrx(t('TRF MASUK', 'K'))).toBe('pendapatan')
    const h = saringSampling([t('PEMBAYARAN GAJI KARYAWAN FEB'), t('Transfer ke BANK BNI - 8890401 - Garuda Indonesia'),
      t('Transfer ke BANK BCA - 8890402 - Tom Valasindo Pt'), t('Transfer ke BANK BCA - 8890403 - Budi Santoso'),
      t('Transfer ke BANK BCA - 8890404 - Langit Aviasi Indonesia'), t('Transfer ke BANK BCA - 8890405 - Mitra Wisata'),
      t('Transfer Dari Budi Santoso via BRImo 8888301', 'K'), t('RTGS#PT ALFA JAYA 0369891', 'K')])
    expect(h.map(r => [r.bagian, r.kategori])).toEqual([
      ['beban', 'Beban Gaji, Upah & Honorer'], ['hpp', 'tiket'], ['hpp', 'vendor'], ['hpp', 'perorangan'],
      ['hpp', 'tiket'], ['hpp', 'vendor'], ['pendapatan', 'perorangan'], ['pendapatan', 'badan usaha']])
  })
  it('Notepad dan Excel punya bagian BEBAN USAHA', () => {
    const rows = saringSampling([t('PEMBAYARAN GAJI KARYAWAN FEB')])
    const txt = notepadSampling({ pendapatan: { rows: [] }, hpp: { rows: [] }, beban: { rows, total: 20e6, persen: 50, target: 10e6 } })
    expect(txt).toMatch(/=== BEBAN USAHA: 1 transaksi, total Rp10\.000\.000 ===/)
    expect(txt).toContain('Total beban usaha diinput Rp20.000.000, target 50% = Rp10.000.000')
    expect(txt).toMatch(/PEMBAYARAN GAJI KARYAWAN FEB \[Beban Gaji, Upah & Honorer\]/)
    const l = barisExcel({ beban: { rows } })
    expect(l[3].nama).toBe('Beban Usaha')
    expect(l[3].baris[1][3]).toBe('Beban Gaji, Upah & Honorer')
  })
})

describe('kategori HPP tambahan', () => {
  it('handling, asuransi, stiker, batik; Batik Air tetap tiket', () => {
    const d = ket => saringSampling([{ tgl: '05/02/2025', ket, nominal: 10e6, arah: 'D' }])[0]
    expect(d('BIAYA HANDLING JAMAAH').kategori).toBe('handling')
    expect(d('ASURANSI JAMAAH FEB').kategori).toBe('asuransi')
    expect(d('CETAK STIKER KOPER').kategori).toBe('perlengkapan')
    expect(d('KAIN BATIK JAMAAH').kategori).toBe('perlengkapan')
    expect(d('TIKET BATIK AIR CGK').kategori).toBe('tiket')
    expect(d('PENGIRIMAN KOPER JAMAAH').bagian).toBe('hpp')
  })
})

describe('beban usaha tanpa minimal, kata kunci luas', () => {
  const d = (ket, nominal) => ({ tgl: '05/02/2025', ket, nominal, arah: 'D' })
  it('debit beban kecil tetap masuk; HPP kecil tetap dibuang', () => {
    const h = saringSampling([d('BIAYA ADMIN BULANAN', 12_500), d('TOKEN PLN KANTOR', 503_000), d('BAYAR FACEBK ADS', 1_250_750),
      d('Transfer ke BANK BCA - 8890401 - Budi Santoso', 1_000_000), d('HOTEL MAKKAH', 2_000_000)])
    expect(h.map(r => [r.ket, r.bagian, r.kategori, r.alasan])).toEqual([
      ['BIAYA ADMIN BULANAN', 'beban', 'Beban Operasional Lainnya', 'besar'],
      ['TOKEN PLN KANTOR', 'beban', 'Beban Listrik dan Telekomunikasi', 'besar'],
      ['BAYAR FACEBK ADS', 'beban', 'Beban Iklan', 'besar']])
    expect(alasanBuang(d('HOTEL MAKKAH', 2_000_000))).toBe('di bawah minimal')
    expect(alasanBuang(d('BIAYA ADMIN BULANAN', 12_500), { besar: 5e6 })).toBe('')
  })
  it('variasi remark beban', () => {
    const cek = {
      'TRF GJI KARYAWAN MARET': 'Beban Gaji, Upah & Honorer', 'TUNJANGAN STAF': 'Beban Gaji, Upah & Honorer',
      'BAYAR TELKOMSEL HALO': 'Beban Listrik dan Telekomunikasi', 'ONGKIR DOKUMEN': 'Beban Ekspedisi, Pos & Materai',
      'BELI KERTAS DAN TINTA': 'Beban Perlengkapan Kantor', 'SETOR KODE BILLING 1234': 'Beban Pajak Penghasilan',
      'SANTUNAN ANAK YATIM': 'Beban Retribusi & Sumbangan', 'BAYAR KONTRAKAN RUKO': 'Beban Sewa Kantor',
      'GOJEK KANTOR': 'Beban Operasional Lainnya', 'BIAYA NOTARIS': 'Beban Operasional Lainnya',
    }
    for (const [ket, k] of Object.entries(cek)) expect([ket, kategoriBeban(ket)]).toEqual([ket, k])
  })
})

describe('beban usaha per pos', () => {
  const d = (tgl, ket, nominal) => ({ tgl, ket, nominal, arah: 'D' })
  const rows = saringSampling([
    d('05/01/2025', 'BAYAR IKLAN FACEBK ADS', 10_000_000), d('05/02/2025', 'BAYAR IKLAN FACEBK ADS', 9_000_000),
    d('05/03/2025', 'SPANDUK CABANG', 8_000_000), d('05/04/2025', 'BAYAR IKLAN FACEBK ADS', 15_000_000),
    d('25/01/2025', 'GAJI KARYAWAN JAN', 30_000_000), d('25/02/2025', 'GAJI KARYAWAN FEB', 31_000_000),
    d('10/01/2025', 'TOKEN PLN KANTOR', 1_000_000)])
  it('tiap pos mencapai persen dari total posnya; pos kosong tidak diambil', () => {
    const h = pilihPerPos(rows, { 'Beban Iklan': 46_425_008, 'Beban Gaji, Upah & Honorer': 50_000_000 }, 50)
    expect(h.pos.map(p => p.kategori)).toEqual(['Beban Iklan', 'Beban Gaji, Upah & Honorer'])
    const [iklan, gaji] = h.pos
    expect(iklan.target).toBeCloseTo(23_212_504)
    const s = iklan.rows.reduce((a, r) => a + r.nominal, 0)
    expect(s).toBeGreaterThanOrEqual(iklan.target)
    expect(iklan.rows.every(r => r.kategori === 'Beban Iklan')).toBe(true)
    expect(gaji.rows.reduce((a, r) => a + r.nominal, 0)).toBeGreaterThanOrEqual(25_000_000)
    expect(h.rows.some(r => r.kategori === 'Beban Listrik dan Telekomunikasi')).toBe(false)
    expect(h.total).toBe(96_425_008)
    expect(h.rows.map(r => r.tgl)).toEqual([...h.rows].sort((a, b) => a.tgl.split('/').reverse().join('').localeCompare(b.tgl.split('/').reverse().join(''))).map(r => r.tgl))
  })
  it('Notepad menulis rincian per pos, Excel punya sheet Beban per pos', () => {
    const h = pilihPerPos(rows, { 'Beban Iklan': 46_425_008, 'Beban Listrik dan Telekomunikasi': 12_691_329 }, 50)
    const txt = notepadSampling({ beban: h })
    expect(txt).toContain('Per pos (target 50% dari total tiap pos di laporan):')
    expect(txt).toMatch(/Beban Iklan\s+\| total Rp46\.425\.008 \| target Rp23\.212\.504 \| sampel/)
    expect(txt).toMatch(/Beban Listrik dan Telekomunikasi .*KURANG: yang terbaca di rekening koran hanya Rp1\.000\.000/)
    const l = barisExcel({ beban: h })
    const s = l.find(x => x.nama === 'Beban per pos')
    expect(s.baris[1].slice(0, 3)).toEqual(['Beban Iklan', 46_425_008, 23_212_504])
    expect(s.baris.at(-1)[1].rumus).toBe('SUM(B2:B3)')
  })
})

describe('minimal terpisah pendapatan dan HPP', () => {
  it('besarK untuk credit, besarD untuk debit, beban tanpa minimal', () => {
    const t = (ket, nominal, arah) => ({ tgl: '05/02/2025', ket, nominal, arah })
    const o = { besarK: 10_000_000, besarD: 2_000_000 }
    expect(alasanBuang(t('TRF MASUK', 8_000_000, 'K'), o)).toBe('di bawah minimal')
    expect(alasanBuang(t('HOTEL MAKKAH', 3_000_000, 'D'), o)).toBe('')
    expect(alasanBuang(t('HOTEL MAKKAH', 1_500_000, 'D'), o)).toBe('di bawah minimal')
    expect(alasanBuang(t('BIAYA ADMIN', 10_000, 'D'), o)).toBe('')
    expect(notepadSampling({}, { opsi: o })).toContain('Kriteria : minimal pendapatan Rp10.000.000; minimal HPP Rp2.000.000; beban usaha tanpa minimal;')
  })
})

describe('beberapa bank', () => {
  const t = (tgl, bank, nominal) => ({ tgl, ket: 'Transfer Dari Budi Santoso via BRImo 8888301', nominal, arah: 'K', bank })
  it('hasil dipisah per bank: Notepad sub-bagian per bank, Excel sheet per bank', () => {
    const rows = saringSampling([t('05/01/2025', 'BSI', 20_000_000), t('06/01/2025', 'BRI', 10_000_000), t('07/01/2025', 'BRI', 5_000_000)])
    expect(rows.map(r => r.bank)).toEqual(['BSI', 'BRI', 'BRI'])
    const txt = notepadSampling({ pendapatan: { rows } })
    const a = txt.indexOf('--- PENDAPATAN Bank Rakyat Indonesia (BRI): 2 transaksi, total Rp15.000.000 ---'), b = txt.indexOf('--- PENDAPATAN Bank Syariah Indonesia (BSI): 1 transaksi, total Rp20.000.000 ---')
    expect(a).toBeGreaterThan(0)
    expect(b).toBeGreaterThan(a)
    expect(txt).toContain('TOTAL PENDAPATAN SEMUA BANK: 3 transaksi, Rp35.000.000')
    const l = barisExcel({ pendapatan: { rows } })
    expect(l.map(x => x.nama).slice(0, 4)).toEqual(['Info', 'Pendapatan BRI', 'Pendapatan BSI', 'HPP'])
    expect(l[1].baris.at(-1)[2].v).toBe(15_000_000)
    expect(l[1].baris[0][0].v).toBe('Bank Rakyat Indonesia (BRI)')
  })
  it('satu bank: tanpa pemisahan; bulan kosong per bank', () => {
    const rows = saringSampling([t('05/01/2025', 'BRI', 10_000_000)])
    expect(notepadSampling({ pendapatan: { rows } })).not.toContain('SEMUA BANK')
    expect(barisExcel({ pendapatan: { rows } })[1].nama).toBe('Pendapatan')
    const txt = notepadSampling({}, { kelengkapan: { bulanKosong: ['2025-02'], bulanKosongBank: [{ bank: 'BSI', bulan: ['2025-02'] }] } })
    expect(txt).toContain('Bulan    : TIDAK ADA transaksi di BSI: Feb 2025')
  })
})

describe('nomor rekening (angka rekaan)', () => {
  it('dari kop atau nama berkas', () => {
    expect(nomorRekening('PT CONTOH ABADI\nNo. Rekening : 0123-01-000123-30-1\nPeriode 01/01/2025')).toBe('0123-01-000123-30-1')
    expect(nomorRekening('Account No 7001234567 IDR')).toBe('7001234567')
    expect(nomorRekening('NOMOR REKENING: 1234 5678 90')).toBe('1234567890')
    expect(nomorRekening('mutasi_7009998887_jan.pdf')).toBe('7009998887')
    expect(nomorRekening('1. BRI IDR Jan 2025.pdf')).toBe('')
  })
  it('hasil dipisah per bank + rekening', () => {
    const t = (tgl, bank, rekening, nominal) => ({ tgl, ket: 'Transfer Dari Budi Santoso via BRImo 8888301', nominal, arah: 'K', bank, rekening })
    const rows = saringSampling([t('05/01/2025', 'BRI', '0123-01-000123-30-1', 10_000_000), t('06/01/2025', 'BRI', '0456-01-000456-30-2', 20_000_000)])
    expect(akunDari(rows[0])).toBe('BRI 012301000123301')
    expect(akunDari({ bank: 'MANDIRI', rekening: '163-00-0107377-7' })).toBe(akunDari({ bank: 'MANDIRI', rekening: '1630001073777' }))
    const txt = notepadSampling({ pendapatan: { rows } }, { berkas: [{ nama: 'a.pdf', bank: 'BRI', rekening: '0123-01-000123-30-1', jumlah: 1 }] })
    expect(txt).toContain('Berkas   : a.pdf (Bank Rakyat Indonesia (BRI), rekening 0123-01-000123-30-1), 1 transaksi terbaca')
    expect(txt).toContain('--- PENDAPATAN Bank Rakyat Indonesia (BRI), rekening 0123-01-000123-30-1: 1 transaksi, total Rp10.000.000 ---')
    expect(txt).toContain('--- PENDAPATAN Bank Rakyat Indonesia (BRI), rekening 0456-01-000456-30-2: 1 transaksi, total Rp20.000.000 ---')
    const l = barisExcel({ pendapatan: { rows } })
    expect(l.map(x => x.nama).slice(1, 3)).toEqual(['Pendapatan BRI 3301', 'Pendapatan BRI 6302'])
    expect(l[1].baris[0][0].v).toBe('Bank Rakyat Indonesia (BRI), rekening 0123-01-000123-30-1')
    expect(l[1].baris[1][0].v).toBe('Tanggal')
    expect(l[1].baris.at(-1)[2].rumus).toBe('SUM(C3:C3)')
    expect(strFromU8(unzipSync(berkasXlsx({ pendapatan: { rows } }))['xl/worksheets/sheet2.xml'])).toContain('ySplit="2" topLeftCell="A3"')
  })
})

describe('Desember sampai pertengahan', () => {
  it('setelah 15 Desember dibuang walau periode sampai 31 Desember', () => {
    const t = tgl => ({ tgl, ket: 'TRF MASUK', nominal: 10_000_000, arah: 'K' })
    expect(alasanBuang(t('15/12/2025'), { sampai: '2025-12-31' })).toBe('')
    expect(alasanBuang(t('01/12/2025'))).toBe('di luar periode') // bawaan sampai 30 November
    expect(alasanBuang(t('16/12/2025'), { sampai: '2025-12-31' })).toBe('Desember setelah pertengahan')
    expect(alasanBuang(t('31/12/2025'), { sampai: '2025-12-31' })).toBe('Desember setelah pertengahan')
    expect(alasanBuang(t('20/11/2025'))).toBe('')
    expect(saringSampling([t('10/12/2025'), t('20/12/2025')], { sampai: '2025-12-31' }).map(r => r.tgl)).toEqual(['10/12/2025'])
  })
})

describe('haji tidak dimasukkan', () => {
  it('remark haji dibuang, umroh tetap masuk', () => {
    const t = (ket, arah = 'K') => ({ tgl: '05/02/2025', ket, nominal: 10_000_000, arah })
    expect(alasanBuang(t('PELUNASAN HAJI PLUS AN BUDI'))).toBe('haji')
    expect(alasanBuang(t('DP HAJI FURODA 2025'))).toBe('haji')
    expect(alasanBuang(t('BAYAR VISA FURODA', 'D'))).toBe('haji')
    expect(alasanBuang(t('PELUNASAN UMROH AN SITI'))).toBe('')
    expect(alasanBuang(t('PAKET UMROH DAN HAJI'))).toBe('')
    expect(alasanBuang(t('TRF DARI HAJIRAH'))).toBe('')
  })
})

describe('minimal tidak dipakai', () => {
  it('besar 0: semua nominal masuk, Notepad menulis "tidak dipakai"', () => {
    const t = { tgl: '05/02/2025', ket: 'TRF MASUK', nominal: 250_000, arah: 'K' }
    expect(alasanBuang(t, { besarK: 0 })).toBe('')
    expect(alasanBuang(t, { besarK: 5_000_000 })).toBe('di bawah minimal')
    expect(notepadSampling({}, { opsi: { besarK: 0, besarD: 5_000_000 } })).toContain('Kriteria : minimal pendapatan tidak dipakai; minimal HPP Rp5.000.000;')
  })
})

describe('sampel tidak dipakai', () => {
  it('Notepad menulis "Sampel tidak dipakai" dan tidak menulis target', () => {
    const rows = saringSampling([{ tgl: '05/02/2025', ket: 'TRF MASUK', nominal: 10_000_000, arah: 'K' }])
    const txt = notepadSampling({ pendapatan: { rows, total: 40_000_000, semua: true, persen: null, target: 0 } })
    expect(txt).toContain('Sampel tidak dipakai: semua transaksi pendapatan yang lolos saringan diambil (25% dari total diinput Rp40.000.000)')
    expect(txt).not.toContain('target null')
  })
})

describe('beban usaha opsional', () => {
  it('beban null: tidak ada bagian BEBAN USAHA di Notepad dan Excel', () => {
    const rows = saringSampling([{ tgl: '05/02/2025', ket: 'TRF MASUK', nominal: 10_000_000, arah: 'K' }])
    const bag = { pendapatan: { rows }, hpp: { rows: [] }, beban: null }
    expect(notepadSampling(bag)).not.toContain('BEBAN USAHA')
    expect(notepadSampling(bag)).toContain('; beban usaha tidak dipakai')
    expect(notepadSampling(bag)).not.toContain('bulat beban usaha')
    expect(barisExcel(bag).map(x => x.nama)).toEqual(['Info', 'Pendapatan', 'HPP'])
  })
})

describe('teksHaji', () => {
  it('menampilkan total pendapatan, HPP, dan selisih haji yang dipisahkan', async () => {
    const { teksHaji, rincianBuang } = await import('../rekeningKoran.js')
    const trx = [
      { tgl: '12/11/2024', arah: 'K', nominal: 3e9, ket: 'BNK DEPOSIT BIAYA HAJI 2025 Trf Dari - ALIA INDAH WISATA' },
      { tgl: '08/05/2024', arah: 'K', nominal: 172_270_000, ket: 'byr paket haji MCM InhouseTrf DARI CAHAYA RAUDHAH' },
      { tgl: '13/11/2024', arah: 'D', nominal: 3e9, ket: 'PEMBAYARAN MAKTAB HAJI' },
    ]
    expect(teksHaji(rincianBuang(trx).jumlah.haji)).toBe('Haji dipisahkan (tidak masuk sampel umroh): pendapatan 2 transaksi Rp3.172.270.000, HPP 1 transaksi Rp3.000.000.000; selisih pendapatan − HPP Rp172.270.000.')
    expect(teksHaji(undefined)).toBe('')
    expect(teksHaji({ K: { n: 0, nominal: 0 }, D: { n: 1, nominal: 5e6 } })).toMatch(/pendapatan tidak ada, HPP 1 transaksi Rp5\.000\.000; selisih pendapatan − HPP −Rp5\.000\.000/)
  })
})

describe('alasanHaji', () => {
  it('menjelaskan target belum tercapai karena haji dipisahkan', async () => {
    const { alasanHaji } = await import('../rekeningKoran.js')
    expect(alasanHaji(10_771_000_000, 13_794_031_779, 3_543_070_000)).toBe('Haji Rp3.543.070.000 dipisahkan dari sampel umroh; sampel umroh + haji Rp14.314.070.000: target tercapai bila haji dihitung.')
    expect(alasanHaji(9_967_000_000, 12_999_995_185, 3e9)).toBe('Haji Rp3.000.000.000 dipisahkan dari sampel umroh; sampel umroh + haji Rp12.967.000.000: masih kurang Rp32.995.185 walau haji dihitung.')
    expect(alasanHaji(14e9, 13e9, 3e9)).toBe('')   // sudah tercapai
    expect(alasanHaji(9e9, 13e9, 0)).toBe('')      // tidak ada haji
    expect(alasanHaji(9e9, 0, 3e9)).toBe('')       // target belum diisi
  })
})

describe('belanja toko bukan HPP', () => {
  it('toko elektronik, ponsel, dan perabot masuk beban usaha', async () => {
    const { bagianTrx } = await import('../rekeningKoran.js')
    for (const ket of ['78364113 /0000738188/VAP- 4837968807820823 BEST ELECTRIC GIM JAKARTA', 'HCIR INFORMA A.YANI BEKASI', 'CELLINI ID BEKASI', 'SAMSUNG STORE BEKASI ID', 'VIVI CELLULAR JAKARTA', 'Millennium 99107 VE POS SA'])
      expect(bagianTrx({ arah: 'D', ket })).toBe('beban')
    expect(bagianTrx({ arah: 'D', ket: 'MCM InhouseTrf KE FANDI AHMAD Z.Z Transfer Fee' })).toBe('hpp')
    expect(bagianTrx({ arah: 'D', ket: 'INHOUSETRF GARUDA INDONESIA' })).toBe('hpp')
  })
})

describe('nama transfer masuk Mandiri', () => {
  it('nama di depan "014 Trf Inw", bukan bank pengirimnya', async () => {
    const { namaPihak } = await import('../rekeningKoran.js')
    expect(namaPihak('HERU SISWANTO - 014 Trf Inw CN BANK CENTRAL ASIA PEMBAYARAN DP UMROH')).toBe('HERU SISWANTO')
  })
})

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

describe('transaksi yang tidak dimasukkan (format BCA)', () => {
  const t = ket => ({ ket, arah: 'K', nominal: 10_000_000, tgl: '05/03/2025' })
  it('setoran via CDM = setoran tunai, setoran dari rekening lain = pindah buku', () => {
    expect(alasanBuang(t('SETORAN VIA CDM 16/07 WSID:ZJ2C1 BUDI'))).toBe('setoran tunai')
    expect(alasanBuang(t('SETORAN TUNAI SETOR 1234'))).toBe('setoran tunai')
    expect(alasanBuang(t('SETORAN TRSF DR 1234567890 1234'))).toBe('pindah buku')
    expect(alasanBuang(t('REFUND TIKET BUDI'))).toBe('refund')
    expect(alasanBuang(t('TRSF E-BANKING CR pelunasan haji BUDI'))).toBe('haji')
    expect(alasanBuang(t('TRSF E-BANKING CR dp umroh haji BUDI'))).not.toBe('haji')
    expect(alasanBuang(t('TRSF E-BANKING CR masok 70 jutah umr oh haji BUDI'))).not.toBe('haji')
    expect(alasanBuang(t('TRSF E-BANKING CR biaya umroh BUDI'))).not.toMatch(/setoran|pindah|refund|haji/)
  })
  it('Excel unggahan: baris setoran, pindah buku, refund, dan haji dibuang', () => {
    const data = [['Tanggal', 'Remark', 'Credit'], ['01/03/2025', 'SETORAN TRSF DR 1234567890', 120_000_000], ['02/03/2025', 'SETORAN VIA CDM BUDI', 9_000_000],
      ['03/03/2025', 'TRSF E-BANKING CR biaya umroh SITI', 30_000_000], ['04/03/2025', 'REFUND BUDI', 5_000_000], ['05/03/2025', 'BI-FAST CR pelunasan haji ANI', 50_000_000]]
    expect(trxDariExcel([{ sheet: 'Pendapatan BCA', data }]).map(r => r.nominal)).toEqual([30_000_000])
  })
})

describe('rekening koran BCA beberapa bulan dalam satu berkas', () => {
  const baris = [
    'REKENING TAHAPAN', 'PERIODE  :  JANUARI 2025',
    '01/01  SALDO AWAL  1,000,000.00',
    '02/01  BI-FAST CR BIF TRANSFER DR  500,000.00',
    '03/01  TRSF E-BANKING DB  100,000.00  DB', '03/01  TARIKAN ATM 03/01  50,000.00  DB',
    '04/01  BYR VIA E-BANKING  10,000.00  DB', '04/01  TRANSAKSI DEBIT QR  20,000.00  DB',
    '05/01  SETORAN TUNAI  200,000.00  1,520,000.00',
    'SALDO AWAL  :  1,000,000.00', 'MUTASI CR  :  700,000.00  2', 'MUTASI DB  :  180,000.00  4', 'SALDO AKHIR  :  1,520,000.00',
    'PERIODE  :  FEBRUARI 2025',
    '01/02  SALDO AWAL  1,520,000.00',
    '02/02  TRSF E-BANKING DB  300,000.00  DB', '03/02  KR OTOMATIS  80,000.00  1,300,000.00',
    'SALDO AWAL  :  1,520,000.00', 'MUTASI CR  :  80,000.00  1', 'MUTASI DB  :  300,000.00  1', 'SALDO AKHIR  :  1,300,000.00',
  ]
  it('kredit tanpa tanda terbaca, ringkasan bulan dijumlah, saldo akhir dari bulan terakhir', () => {
    const { trx, info } = bacaRekening(baris, { tahun: 2025 })
    expect(trx.filter(t => t.arah === 'K').map(t => t.nominal)).toEqual([500000, 200000, 80000])
    expect(info).toMatchObject({ saldoAwal: 1000000, saldoAkhir: 1300000, totalK: 780000, totalD: 480000 })
    expect(periksaRekening(trx, info).status).toBe('cocok')
  })
  it('kop "REKENING TAHAPAN" dikenali sebagai BCA', () => {
    expect(deteksiBank('REKENING TAHAPAN\nKCU BANGKALAN')).toBe('BCA')
  })
})

describe('kop berkolom (label di atas angka)', () => {
  const baris = [
    'Period  Currency  Branch',
    '01 Jan 2025 - 28 Feb 2025  IDR  CABANG CONTOH',
    'Opening Balance  No. of Debit  Total Amount Debited',
    '1,000,000.00  1  250,000.00',
    'Closing Balance  No. of Credit  Total Amount Credited',
    '1,250,000.00  1  500,000.00',
    'Posting Date  Remark  Reference No.  Debit  Credit  Balance',
    '05 Jan 2025,  TRANSFER MASUK  -  0.00  500,000.00  1,500,000.00',
    '10 Feb 2025,  BIAYA CONTOH  -  250,000.00  0.00  1,250,000.00',
  ]
  it('saldo, total, dan periode terbaca; baris periode bukan transaksi', () => {
    const r = bacaRekening(baris)
    expect(r.info).toMatchObject({ saldoAwal: 1_000_000, saldoAkhir: 1_250_000, totalD: 250_000, totalK: 500_000, dari: '01/01/2025', sampai: '28/02/2025' })
    expect(r.trx.map(t => [t.tgl, t.nominal, t.arah])).toEqual([['05/01/2025', 500_000, 'K'], ['10/02/2025', 250_000, 'D']])
    expect(periksaRekening(r.trx, r.info).status).toBe('cocok')
  })
})

describe('Kopra Mandiri: sel keterangan berlapis', () => {
  const it_ = (str, x, y, page = 1) => ({ str, x, y, w: 10, h: 8, page })
  const items = [
    it_('Posting Date', 34, 300), it_('Remark', 119, 300), it_('Balance', 524, 300),
    it_('06 Mar 2025,', 34, 266), it_('19:09:35', 34, 257),
    it_('MCM InhouseTrf KE', 119, 266), it_('BUDI CONTOH Transfer', 119, 256), it_('Fee', 119, 247), it_('202503061906957418991', 119, 238),
    it_('-', 239, 262), it_('100,000.00', 330, 262), it_('0.00', 460, 262), it_('900,000.00', 524, 262),
    it_('Catatan bebas', 119, 197), it_('MCM InhouseTrf DARI', 119, 187),
    it_('07 Mar 2025,', 34, 179), it_('21:30:31', 34, 169), it_('PT ALFA CONTOH', 119, 178), it_('Transfer Fee', 119, 169),
    it_('0.00', 370, 174), it_('50,000.00', 436, 174), it_('950,000.00', 524, 174),
    it_('For further questions, visit Kopra by Mandiri Help Center: koprabymandiri.com/help', 187, 38),
  ]
  it('satu baris per transaksi, nama tidak tertukar', () => {
    const r = bacaRekening(susunBaris(susunKopra(items), 2.5))
    expect(r.trx.map(t => [t.tgl, t.nominal, t.arah, namaPihak(t.ket)])).toEqual([
      ['06/03/2025', 100_000, 'D', 'BUDI CONTOH'],
      ['07/03/2025', 50_000, 'K', 'PT ALFA CONTOH'],
    ])
  })
  it('kode sistem bukan nama; BIC/nama', () => {
    expect(namaPihak('20250710BMRIIDJA010O9 930792938 99102 -')).toBe('(tanpa nama)')
    expect(namaPihak('930792938 - 10:24:05 CENAIDJA/BUDI CONTOH 202507101020500350991')).toBe('BUDI CONTOH')
  })
})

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
