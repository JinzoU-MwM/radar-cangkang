import { describe, it, expect } from 'vitest'
import { tabelDariItems, trxDariKolom } from '../bacaKolom.js'
import { kataDariBaris, kemiringan } from '../ocrKata.js'
import { betulTanggal, butirPeriksa, koreksiSaldo, periksaRekening, barisTerlewat, lengkapiTerlewat, saldoTahun, cocokLapkeu, bacaRekening, susunBaris } from '../rekeningKoran.js'
import { trxDariPotongan, posisiTampil } from '../bacaBerkas.js'

// Potongan teks fiktif: kata { str, x, y (naik ke atas), w, h }, satu halaman.
const kata = (str, x, y, w = str.length * 4) => ({ str, x, y, w, h: 7, page: 1 })
function baris(y, sel) { return sel.map(([x, s]) => kata(s, x, y)) }

describe('pembaca kolom rekening koran', () => {
  // Tata letak rata atas: tanggal + jam bertumpuk, keterangan terlipat, nominal rata kanan melewati awal judul.
  const items = [
    ...baris(500, [[20, 'No'], [45, 'Waktu'], [70, 'Transaksi'], [200, 'Deskripsi'], [400, 'Debet'], [480, 'Kredit'], [560, 'Saldo'], [585, 'Riil']]),
    ...baris(480, [[20, '1'], [45, '02-01-2024'], [200, 'TRF Dari - ANI'], [470, '1,500,000.00'], [550, '11,500,000.00']]),
    ...baris(471, [[45, '08.15'], [200, 'SETIAWAN']]),
    ...baris(455, [[20, '2'], [45, '03-01-2024'], [200, 'Biaya'], [380, 'Rp'], [395, '2,500.00-'], [550, '11,497,500.00']]),
    ...baris(446, [[45, '17.08'], [200, 'Admin']]),
    ...baris(420, [[20, 'Total'], [395, '2,500.00'], [470, '1,500,000.00']]),
  ]
  it('judul dikenali, sel bertumpuk digabung, jam tidak dianggap tanggal, "Rp" dibuang', () => {
    const t = tabelDariItems(items, { tahun: 2024 })
    expect(t.rows[0]).toEqual(['No', 'Tanggal', 'Keterangan', 'Debet', 'Kredit', 'Saldo'])
    expect(t.rows.slice(1)).toEqual([
      ['1', '02-01-2024 08.15', 'TRF Dari - ANI SETIAWAN', '', '1,500,000.00', '11,500,000.00'],
      ['2', '03-01-2024 17.08', 'Biaya Admin', '2,500.00-', '', '11,497,500.00'],
    ])
    expect(trxDariKolom(items, { tahun: 2024 }).map(r => [r.no, r.tgl, r.arah, r.nominal, r.saldo]))
      .toEqual([[1, '02/01/2024', 'K', 1_500_000, 11_500_000], [2, '03/01/2024', 'D', 2_500, 11_497_500]])
  })
  it('judul salah eja OCR ("Debst", "Saldo Ril") tetap dikenali; tanpa judul tabel → null', () => {
    const salah = items.map(i => ({ ...i, str: i.str === 'Debet' ? 'Debst' : i.str === 'Riil' ? 'Ril' : i.str }))
    expect(trxDariKolom(salah, { tahun: 2024 })).toHaveLength(2)
    expect(tabelDariItems(items.filter(i => i.y < 490), { tahun: 2024 })).toBeNull()
  })
  it('OCR: kemiringan halaman diluruskan memakai garis dasar baris', () => {
    const garis = (y0, y1, kataKata) => ({ baseline: { x0: 0, y0, x1: 1000, y1 }, words: kataKata })
    const w = (text, x0, y) => ({ text, bbox: { x0, x1: x0 + 60, y0: y - 20, y1: y } })
    // Baris miring 1%: kata di kanan 10 px lebih rendah, setelah diluruskan sebaris.
    const lines = [garis(100, 110, [w('Tanggal', 0, 100), w('Saldo', 940, 110)]), garis(200, 210, [w('586.,77', 0, 200)])]
    expect(kemiringan(lines, 1000)).toBeCloseTo(0.01)
    const k = kataDariBaris(lines, { tinggi: 1000 })
    expect(Math.abs(k[0].y - k[1].y)).toBeLessThan(0.5)
    expect(k[2].str).toBe('586,77')
  })
})

describe('koreksi angka dari rantai saldo', () => {
  const t = (tgl, arah, nominal, saldo) => ({ tgl, arah, nominal, saldo, ket: 'x' })
  it('nominal salah baca satu digit dikoreksi; saldo salah baca dihitung ulang; beda jauh dibiarkan', () => {
    const trx = [
      t('01/01/2024', 'K', 305_000_000, 625_562_715.77),
      t('02/01/2024', 'D', 282_500_000, 333_062_715.77),   // tercetak 292.500.000
      t('03/01/2024', 'D', 1_633_228, 331_420_487.77),     // saldo tercetak 331.429.487,77
      t('04/01/2024', 'D', 3_000, 331_426_487.77),
      t('05/01/2024', 'D', 2_500, 300_000_000),            // baris terlewat sebelum ini: tidak dikoreksi
    ]
    const k = koreksiSaldo(trx, { saldoAwal: 320_562_715.77 })
    expect(k[1]).toMatchObject({ nominal: 292_500_000, arah: 'D' })
    expect(k[2].saldo).toBe(331_429_487.77)
    expect(k[4]).toMatchObject({ nominal: 2_500, saldo: 300_000_000 })
    expect(k[4].koreksi).toBeUndefined()
    const p = periksaRekening(k, { saldoAwal: 320_562_715.77 })
    expect(p.putus.map(x => x.tgl)).toEqual(['05/01/2024'])
    expect(p.putus[0].asal).toBe(k[4])
  })
  it('total kop dihitung sampai baris bersaldo akhir kop; periode dan saldo riil terbaca dari kop', () => {
    const { info } = bacaRekening(['Periode : 01/01/2024 s/d 30/01/2024', 'Total Kredit (Dalam Periode) : 1,000.00',
      'Saldo riil awal per 01/01/2024: 500.00', 'Saldo riil akhir per 30/01/2024: 1,500.00'])
    expect(info).toMatchObject({ sampai: '30/01/2024', totalK: 1000, saldoAwal: 500, saldoAkhir: 1500 })
    const trx = [t('10/01/2024', 'K', 1000, 1500), t('30/01/2024', 'D', 100, 1400)]
    expect(periksaRekening(trx, info).cek.every(c => c.ok)).toBe(true)
  })
  it('saldo awal/akhir tahun untuk dicocokkan dengan laporan keuangan', () => {
    const trx = [t('15/12/2023', 'K', 10, 110), t('02/01/2024', 'D', 10, 100), t('31/12/2024', 'K', 5.4, 105.4), t('02/01/2025', 'D', 5, 100.4)]
    expect(saldoTahun(trx, 2024)).toEqual({ awal: 110, akhir: 105.4 })
    expect(cocokLapkeu(105.4, 105)).toBe(true)
    expect(cocokLapkeu(105.4, 107)).toBe(false)
  })
})

describe('pilih cara baca terbaik', () => {
  it('potongan teks PDF: per kolom dipilih bila saldonya lebih nyambung dari per baris', () => {
    const items = [
      ...baris(500, [[45, 'Tanggal'], [200, 'Keterangan'], [400, 'Debet'], [480, 'Kredit'], [560, 'Saldo']]),
      ...baris(480, [[45, '02/01/2024'], [200, 'Setoran'], [470, '1,000.00'], [550, '2,000.00']]),
      ...baris(460, [[45, '03/01/2024'], [200, 'Tarik'], [395, '500.00'], [550, '1,500.00']]),
    ]
    const r = trxDariPotongan(items)
    expect(r.trx.map(x => [x.arah, x.nominal])).toEqual([['K', 1000], ['D', 500]])
    expect(susunBaris(items).length).toBe(3)
  })
})

describe('koreksi rantai saldo: salah baca beruntun', () => {
  const t = (tgl, arah, nominal, saldo) => ({ tgl, arah, nominal, saldo, ket: 'x' })
  it('saldo salah baca dua baris berturut-turut, lalu saldo dan nominal salah sekaligus', () => {
    const trx = [
      t('01/08/2024', 'D', 2_500, 151_549_656.93),
      t('02/08/2024', 'D', 10_000, 151_639_656.93),     // tercetak 151.539.656,93
      t('03/08/2024', 'D', 10_000, 151_520_656.93),     // tercetak 151.529.656,93
      t('04/08/2024', 'K', 18_800_000, 1_704_289_656.93), // tercetak 18.900.000 dan 170.429.656,93
      t('04/08/2024', 'K', 3_300_000, 173_729_656.93),
    ]
    const k = koreksiSaldo(trx, { saldoAwal: 151_552_156.93 })
    expect(k.map(x => x.saldo)).toEqual([151_549_656.93, 151_539_656.93, 151_529_656.93, 170_429_656.93, 173_729_656.93])
    expect(k[3]).toMatchObject({ nominal: 18_900_000, arah: 'K' })
    expect(periksaRekening(k, { saldoAwal: 151_552_156.93 }).putus).toHaveLength(0)
  })
  it('pemisah desimal salah baca ("2,500.00" → 260.000); baris terlewat tetap ditandai', () => {
    const k = koreksiSaldo([t('26/08/2024', 'D', 1_970_450, 208_865_606.93), t('26/08/2024', 'D', 260_000, 208_863_106.93),
      t('27/08/2024', 'K', 250_000, 209_113_106.93), t('28/08/2024', 'D', 5_000, 150_000_000)])
    expect(k[1].nominal).toBe(2_500)
    expect(k[3].koreksi).toBeUndefined()
  })
  it('total kop yang tidak selaras dengan saldo kop tidak dianggap masalah bila saldo akhir cocok', () => {
    const info = { saldoAwal: 100, saldoAkhir: 150, totalK: 80, totalD: 0 }
    const p = periksaRekening([t('01/07/2024', 'K', 50, 150)], info)
    expect(p.status).toBe('cocok')
    expect(p.cek.find(c => c.k === 'kredit')).toMatchObject({ ragu: 'mirip' })
  })
  it('total kop salah baca 1-2 digit tanpa saldo akhir kop: dianggap salah baca; kop selaras tetap masalah', () => {
    const trx = [t('02/05/2024', 'K', 116_789_953.23, 118_365_896.38), t('31/05/2024', 'D', 89_202_388.65, 29_163_507.73)]
    // Kop terbaca: total kredit 116.789.854 (tercetak 116.789.953,23), saldo akhir tak terbaca.
    const ragu = periksaRekening(trx, { saldoAwal: 1_575_943.15, totalK: 116_789_854, totalD: 89_202_388.65 })
    expect(ragu.status).toBe('cocok')
    // Kop selaras dengan dirinya sendiri tetapi beda dengan transaksi: tetap diperiksa.
    const beda = periksaRekening(trx, { saldoAwal: 1_575_943.15, totalK: 119_289_953.23, totalD: 91_702_388.65 })
    expect(beda.status).toBe('periksa')
  })
})

describe('pembaca kolom: kasus OCR', () => {
  const hdr = baris(500, [[45, 'Tanggal'], [200, 'Keterangan'], [400, 'Debet'], [480, 'Kredit'], [560, 'Saldo']])
  it('garis tabel "|" di depan tanggal dibuang; nomor referensi panjang bukan nominal', () => {
    const items = [...hdr,
      ...baris(480, [[30, '|'], [45, '02/01/2024'], [200, 'Kiriman WU'], [330, '9382402750'], [470, '27,800,000.00'], [550, '28,000,000.00']]),
    ]
    expect(trxDariKolom(items, { tahun: 2024 }).map(r => [r.tgl, r.arah, r.nominal])).toEqual([['02/01/2024', 'K', 27_800_000]])
  })
  it('sel saldo tertimpa cap (tak terbaca) di tabel rata atas: baris tidak hilang atau tergabung', () => {
    // Saldo hanya terbaca di 2 dari 5 baris bertanggal; tidak ada saldo yang berdiri di baris sendiri.
    const items = [...hdr,
      ...baris(480, [[45, '01-11-2024'], [200, 'TRF Dari A'], [470, '250,000,000.00'], [550, '255,975,736.56']]),
      ...baris(470, [[45, '15.23'], [200, 'Group 9']]),
      ...baris(455, [[45, '01-11-2024'], [200, 'TRF Dari B'], [470, '56,000,000.00'], [550, 'Cad']]),
      ...baris(430, [[45, '01-11-2024'], [200, 'TRF Dari C'], [470, '25,000,000.00'], [550, 'a']]),
      ...baris(405, [[45, '01-11-2024'], [200, 'Tarik Tunai'], [395, '2,000,000.00-'], [550, 'Lemp']]),
      ...baris(380, [[45, '01-11-2024'], [200, 'Tarik Tunai'], [395, '500,000.00-'], [550, '334,475,736.56']]),
    ]
    expect(trxDariKolom(items, { tahun: 2024 }).map(r => [r.arah, r.nominal]))
      .toEqual([['K', 250_000_000], ['K', 56_000_000], ['K', 25_000_000], ['D', 2_000_000], ['D', 500_000]])
  })
  it('baris bersaldo tanpa tanggal terbaca menjadi transaksi baru bertanggal baris sebelumnya', () => {
    const items = [...hdr,
      ...baris(480, [[45, '31/05/2024'], [200, 'Bagi Hasil'], [470, '12,553.23'], [550, '29,166,018.38']]),
      ...baris(468, [[200, 'Pajak'], [395, '2,510.65'], [550, '29,163,507.73']]),
    ]
    expect(trxDariKolom(items, { tahun: 2024 }).map(r => [r.tgl, r.arah, r.nominal, r.saldo]))
      .toEqual([['31/05/2024', 'K', 12_553.23, 29_166_018.38], ['31/05/2024', 'D', 2_510.65, 29_163_507.73]])
  })
  it('OCR: simbol salah baca di angka ("§0,000,000.00") dibetulkan', () => {
    const w = (text, x0) => ({ text, bbox: { x0, x1: x0 + 60, y0: 80, y1: 100 } })
    const k = kataDariBaris([{ baseline: { x0: 0, y0: 100, x1: 1000, y1: 100 }, words: [w('§0,000,000.00', 0), w('Syasiah', 100)] }], { tinggi: 1000 })
    expect(k.map(x => x.str)).toEqual(['50,000,000.00', 'Syasiah'])
  })
})

describe('pemeriksaan kop', () => {
  const t = (tgl, arah, nominal, saldo) => ({ tgl, arah, nominal, saldo, ket: 'x' })
  it('saldo akhir kop salah baca: total cocok dan rantai nyambung → dianggap salah baca', () => {
    const trx = [t('05/02/2024', 'K', 1_000, 113_487_375.85), t('29/02/2024', 'D', 0, 113_488_375.85)]
    trx[1] = t('29/02/2024', 'K', 1_000, 113_488_375.85)
    const p = periksaRekening(trx, { saldoAwal: 113_486_375.85, saldoAkhir: 115_488_376, totalK: 2_000, totalD: 0 })
    expect(p.status).toBe('cocok')
    expect(p.cek.find(c => c.k === 'akhir').ragu).toBe('mirip')
  })
  it('nominal dengan digit hilang/lebih tidak dikoreksi (tanda baris terlewat)', () => {
    // Baris D 2.500.000 tidak ada di scan: K 2.983.000 jangan diubah jadi 483.000.
    const k = koreksiSaldo([t('26/01/2024', 'D', 2_500, 318_128_652.77), t('27/01/2024', 'K', 2_983_000, 318_611_652.77),
      t('27/01/2024', 'D', 2_500, 318_609_152.77)])
    expect(k[1].nominal).toBe(2_983_000)
    expect(periksaRekening(k, {}).putus.map(x => x.tgl)).toEqual(['27/01/2024'])
  })
})

describe('koreksi saldo memakai total kop sebagai penentu', () => {
  const tr = (nominal, arah, saldo) => ({ tgl: '10/03/2024', ket: 'uji', nominal, arah, saldo })
  it('baris debit yang hilang tidak ditutupi dengan mengubah saldo beberapa baris', () => {
    // Sebenarnya ada debit 10.000.000 yang tidak ada di hasil baca, di antara baris 1 dan 2.
    const trx = [tr(1_000_000, 'D', 50_000_000), tr(2_500, 'D', 39_997_500), tr(12_000, 'K', 40_009_500), tr(2_000, 'D', 40_007_500)]
    const k = koreksiSaldo(trx, { saldoAwal: 51_000_000, saldoAkhir: 40_007_500, totalK: 12_000, totalD: 11_004_500 })
    expect(k.map(x => x.saldo)).toEqual([50_000_000, 39_997_500, 40_009_500, 40_007_500])
    expect(periksaRekening(k, { saldoAwal: 51_000_000, saldoAkhir: 40_007_500 }).putus).toHaveLength(1)
  })
  it('dua saldo berurutan salah baca digit yang sama tetap dikoreksi bila total kop cocok', () => {
    const trx = [tr(1_000_000, 'D', 49_000_000), tr(500_000, 'D', 47_500_000), tr(3_000, 'D', 47_497_000), tr(100_000, 'K', 48_597_000)]
    const info = { saldoAwal: 50_000_000, saldoAkhir: 48_597_000, totalK: 100_000, totalD: 1_503_000 }
    const k = koreksiSaldo(trx, info)
    expect(k.map(x => x.saldo)).toEqual([49_000_000, 48_500_000, 48_497_000, 48_597_000])
    expect(periksaRekening(k, info).status).toBe('cocok')
  })
  it('saldo akhir kop yang kehilangan digit depan dianggap salah baca', () => {
    const trx = [tr(1_000_000, 'D', 23_878_443.15)]
    const p = periksaRekening(trx, { saldoAwal: 24_878_443.15, saldoAkhir: 878_443.15, totalK: 0, totalD: 1_000_000 })
    expect(p.status).toBe('cocok')
    expect(p.cek.find(c => c.ragu)).toBeTruthy()
  })
})

describe('baris terlewat', () => {
  const tr = (nominal, arah, saldo) => ({ tgl: '10/03/2024', ket: 'uji', nominal, arah, saldo })
  it('ditambahkan hanya bila cocok dengan saldo akhir kop', () => {
    const trx = [tr(1_000_000, 'D', 50_000_000), tr(2_500, 'D', 39_997_500)]
    const p = periksaRekening(trx, { saldoAwal: 51_000_000, saldoAkhir: 39_997_500 })
    const r = barisTerlewat(trx, { saldoAwal: 51_000_000, saldoAkhir: 39_997_500 }, p.putus[0])
    expect(r.baris).toMatchObject({ nominal: 10_000_000, arah: 'D', saldo: 40_000_000 })
    // Nomor dan tanggal dari baris sebelumnya; batas atas tanggal dari baris putus.
    const bern = [{ ...trx[0], no: 60, tgl: '26/09/2024' }, { ...trx[1], no: 62, tgl: '30/09/2024' }]
    const q = periksaRekening(bern, { saldoAwal: 51_000_000, saldoAkhir: 39_997_500 })
    expect(barisTerlewat(bern, { saldoAwal: 51_000_000, saldoAkhir: 39_997_500 }, q.putus[0]).baris).toMatchObject({ no: 61, tgl: '26/09/2024', tglSampai: '30/09/2024' })
    // Rantai saldo dan saldo akhir jadi cocok, tapi baris itu tidak ada di scan: tetap PERIKSA.
    expect(periksaRekening(r.trx, { saldoAwal: 51_000_000, saldoAkhir: 39_997_500 })).toMatchObject({ status: 'periksa', putus: [], ditambah: [r.baris] })
    // Ditambahkan pengguna sesudah dicek ke dokumen asli: COCOK.
    expect(periksaRekening(r.trx.map(t => (t === r.baris ? { ...t, manual: true } : t)), { saldoAwal: 51_000_000, saldoAkhir: 39_997_500 }).status).toBe('cocok')
    expect(barisTerlewat(trx, { saldoAwal: 51_000_000, saldoAkhir: 41_000_000 }, p.putus[0])).toBeNull()
    expect(barisTerlewat(trx, { saldoAwal: 51_000_000 }, p.putus[0])).toBeNull()
  })
})

describe('lengkapi baris terlewat otomatis', () => {
  const tr = (nominal, arah, saldo) => ({ tgl: '10/03/2024', ket: 'uji', nominal, arah, saldo })
  it('ditambahkan bila saldo akhir dan total kop cocok', () => {
    const trx = [tr(1_000_000, 'D', 50_000_000), tr(2_500, 'D', 39_997_500)]
    const info = { saldoAwal: 51_000_000, saldoAkhir: 39_997_500, totalK: 0, totalD: 11_002_500 }
    const t = lengkapiTerlewat(trx, info)
    expect(t).toHaveLength(3)
    expect(t[1]).toMatchObject({ ditambah: true, nominal: 10_000_000, arah: 'D' })
    expect(periksaRekening(t, info)).toMatchObject({ status: 'periksa', putus: [], ditambah: [t[1]] })
  })
  it('tidak ditambahkan bila total kop tidak cocok (satu saldo salah baca, bukan baris hilang)', () => {
    const trx = [tr(1_000_000, 'D', 50_000_000), tr(500_000, 'D', 59_500_000), tr(2_500, 'D', 49_497_500)]
    const info = { saldoAwal: 51_000_000, saldoAkhir: 49_497_500, totalK: 0, totalD: 1_502_500 }
    expect(lengkapiTerlewat(trx, info)).toBe(trx)
  })
  it('tanpa saldo akhir kop: tidak ditambahkan', () => {
    const trx = [tr(1_000_000, 'D', 50_000_000), tr(2_500, 'D', 39_997_500)]
    expect(lengkapiTerlewat(trx, { saldoAwal: 51_000_000 })).toBe(trx)
  })
})

describe('nomor urut baris', () => {
  const tr = (no, nominal, arah, saldo) => ({ no, tgl: '10/03/2024', ket: 'uji', nominal, arah, saldo })
  it('lompatan nomor ditandai, nomor salah baca tunggal tidak', () => {
    const p = periksaRekening([tr(1, 100, 'K', 1100), tr(2, 100, 'K', 1200), tr(4, 100, 'K', 1400), tr(5, 100, 'K', 1500)], { saldoAwal: 1000 })
    expect(p.lompat).toMatchObject([{ dari: 2, ke: 4, hilang: 1 }])
    expect(p.status).toBe('periksa')
    const q = periksaRekening([tr(1, 100, 'K', 1100), tr(2, 100, 'K', 1200), tr(8, 100, 'K', 1300), tr(4, 100, 'K', 1400)], { saldoAwal: 1000 })
    expect(q.lompat).toEqual([])
    // Nomor salah baca sesudah baris bernomor tak terbaca: "3, -, -, -, 4 (7), 8" bukan lompatan; baris hilang sesudah
    // baris tak terbaca tetap terdeteksi.
    const tb = (no, s) => tr(no, 100, 'K', s)
    expect(periksaRekening([tb(2, 1100), tb(3, 1200), tb(undefined, 1300), tb(undefined, 1400), tb(undefined, 1500), tb(4, 1600), tb(8, 1700), tb(9, 1800)], { saldoAwal: 1000 }).lompat).toEqual([])
    expect(periksaRekening([tb(2, 1100), tb(undefined, 1200), tb(4, 1300), tb(6, 1400), tb(7, 1500)], { saldoAwal: 1000 }).lompat).toMatchObject([{ dari: 4, ke: 6 }])
  })
  it('lompatan nomor tidak membuat PERIKSA bila rantai saldo, saldo akhir, dan total kop cocok persis', () => {
    const trx = [tr(1, 100, 'K', 1100), tr(2, 100, 'K', 1200), tr(3, 100, 'K', 1300), tr(4, 100, 'K', 1400), tr(8, 100, 'K', 1500), tr(9, 100, 'K', 1600)]
    const p = periksaRekening(trx, { saldoAwal: 1000, saldoAkhir: 1600, totalK: 600, totalD: 0 })
    expect(p.lompat).toMatchObject([{ dari: 4, ke: 8, salahBaca: true }])
    expect(p.status).toBe('cocok')
    expect(butirPeriksa(p).at(-1)).toMatchObject({ ok: true })
    // Total kop tidak cocok (baris memang hilang): tetap PERIKSA.
    expect(periksaRekening(trx, { saldoAwal: 1000, saldoAkhir: 1600, totalK: 700, totalD: 100 }).status).toBe('periksa')
  })
  it('baris yang ditambahkan dari selisih saldo mengisi lompatan', () => {
    const trx = [tr(1, 100, 'K', 1100), tr(2, 100, 'K', 1200), tr(4, 100, 'K', 1400), tr(5, 100, 'K', 1500)]
    const info = { saldoAwal: 1000, saldoAkhir: 1500, totalK: 500, totalD: 0 }
    const t = lengkapiTerlewat(trx, info)
    expect(t).toHaveLength(5)
    expect(periksaRekening(t, info)).toMatchObject({ status: 'periksa', putus: [], lompat: [] })
  })
})

describe('nomor urut tak terbaca', () => {
  it('baris yang nomornya tak terbaca tidak dianggap hilang', () => {
    const tr = (no, saldo) => ({ no, tgl: '10/03/2024', ket: 'uji', nominal: 100, arah: 'K', saldo })
    const p = periksaRekening([tr(1, 1100), tr(2, 1200), tr(undefined, 1300), tr(4, 1400), tr(5, 1500)], { saldoAwal: 1000 })
    expect(p.lompat).toEqual([])
  })
})

describe('tanggal di luar periode kop', () => {
  const tr = tgl => ({ tgl, ket: 'uji', nominal: 100, arah: 'K', saldo: 1000 })
  const info = { dari: '01/09/2024', sampai: '30/09/2024' }
  it('rekening koran satu bulan: semua tanggal di luar bulan itu dipindah ke bulan periode', () => {
    const t = betulTanggal([tr('29/09/2024'), tr('30/08/2024'), tr('30/09/2024'), tr('01/10/2024')], info)
    expect(t.map(x => x.tgl)).toEqual(['29/09/2024', '30/09/2024', '30/09/2024', '01/09/2024'])
    expect(betulTanggal([tr('31/08/2024')], info)[0].tgl).toBe('30/09/2024')
    expect(t[1].tglTerbaca).toBe('30/08/2024')
    expect(betulTanggal([tr('29/09/2024'), tr('30/08/2024')], { dari: '01/09/2024', sampai: '31/10/2024' })[1].tgl).toBe('30/08/2024')
    // Deretan dua baris salah baca di tengah.
    expect(betulTanggal([tr('26/09/2024'), tr('30/08/2024'), tr('30/08/2024'), tr('30/09/2024')], info).map(x => x.tgl))
      .toEqual(['26/09/2024', '30/09/2024', '30/09/2024', '30/09/2024'])
  })
})

describe('baris pertama halaman bertanggal rusak', () => {
  const k = (page, y, sel) => sel.map(([x, str]) => ({ str, x, y, w: str.length * 4, h: 7, page }))
  const hdr = p => k(p, 500, [[45, 'Tanggal'], [200, 'Keterangan'], [400, 'Debet'], [480, 'Kredit'], [560, 'Saldo']])
  it('tetap jadi transaksi; bulan diambil dari transaksi sebelumnya', () => {
    const items = [...hdr(1), ...k(1, 480, [[45, '29-05-2024'], [200, 'TRF A'], [395, '1,000,000.00-'], [550, '39,155,965.15']]),
      ...hdr(2), ...k(2, 480, [[45, '30-85-2024'], [200, 'refund dp'], [395, '10,000,000.00-'], [550, '29,155,965.15']]),
      ...k(2, 455, [[45, '30-05-2024'], [200, 'Biaya'], [395, '2,500.00-'], [550, '29,153,465.15']])]
    expect(trxDariKolom(items, { tahun: 2024 }).map(r => [r.tgl, r.nominal])).toEqual([['29/05/2024', 1_000_000], ['30/05/2024', 10_000_000], ['30/05/2024', 2_500]])
  })
})

describe('angka OCR berkurung', () => {
  it('kurung di tengah angka dibaca 0', () => {
    const r = bacaRekening([
      'Saldo Awal Rp 1,000,000.00',
      '2024-11-26 11:22 Pemindahbukuan\\dana umroh Rp - Rp 1,5(0,000.00 Rp 2,500,000.00',
    ], { tahun: 2024 })
    expect(r.trx.map(t => [t.nominal, t.saldo])).toEqual([[1_500_000, 2_500_000]])
  })
})

describe('sampah OCR di baris mutasi', () => {
  it('saldo bertitik dua, spasi ribuan, titik di awal baris, kolom 0.00 dan -Rp', () => {
    const r = bacaRekening([
      'Saldo Pembukaan 9,077,912.50',
      '02/12/2024 14:01:26 TRF MASUK - 0.00 601,250.00 9,679,16:1.50',
      '. 19/12/2024 07:22:34 BAYAR - 801,000.00 0.00 8,878,161.50',
      '31/12/2024 23:59:00 - 1:,500.00 0.00 8,876,661.50',
      '31/12/2024 23:59:30 - 0.00 1,000.00 8,877661.50',
      '31/12/2024 23:59:40 - 4142.97 0.00 8,873,518.53',
      '2024-12-22 15:22 Transfer ke rek bsi Rp - Rp 50,000.00 Rp 8,923  ,518.53',
      '4  2024-12-31 20:33 Biaya Administrasi -Rp 25,000.00 Rp - Rp 8,898,518.53',
    ], { tahun: 2024 })
    expect(r.trx.map(t => [t.nominal, t.arah, t.saldo])).toEqual([
      [601_250, 'K', 9_679_161.5], [801_000, 'D', 8_878_161.5], [1_500, 'D', 8_876_661.5], [1_000, 'K', 8_877_661.5], [4_142.97, 'D', 8_873_518.53], [50_000, 'K', 8_923_518.53], [25_000, 'D', 8_898_518.53]])
  })
})

describe('deteksiBank: BRI IBIZ', () => {
  it('nama berkas IBIZ_ terbaca BRI', async () => {
    const { deteksiBank } = await import('../rekeningKoran.js')
    expect(deteksiBank('1. IBIZ_000100200300400_20250101_20250131_1111111111111111111.pdf')).toBe('BRI')
    expect(deteksiBank('Laporan Qlola rekening giro')).toBe('BRI')
    expect(deteksiBank('BIZNET invoice')).toBe('')
  })
})

describe('ACCOUNT STATEMENT Muamalat CMS (halaman diputar 90°)', () => {
  // Posisi seperti tampil (x, y naik ke atas) hasil posisiTampil dari berkas asli April 2025, dipersingkat.
  const P = (str, x, y, w) => ({ str, x, y, w, h: 10, page: 1 })
  const items = [
    P('Reference', 59, 386, 46), P('Transaction', 145, 386, 52), P('Effective', 223, 386, 38),
    P('Debit', 321, 381, 23), P('Credit', 430, 381, 27), P('Balance', 536, 381, 36), P('Description', 686, 381, 50),
    P('Number', 65, 375, 36), P('Date', 160, 375, 21), P('Date', 231, 375, 21),
    P('000DCTC250990547', 35, 362, 94), P('09-Apr-2025', 143, 362, 56), P('09-Apr-2025', 214, 362, 56),
    P('500,000,000.00', 428, 362, 70), P('801,758,789.46 6019233330010545 MADINA', 540, 362, 205),
    P('HIJRAH HAJI DAN UMRAH PT KE', 611, 350, 156),
    P('305RTGC251050001', 35, 338, 94), P('15-Apr-2025', 143, 338, 56), P('15-Apr-2025', 214, 338, 56),
    P('1,300,000,000.00', 309, 338, 81), P('1,758,789.46 6019233050129798 TID305', 551, 338, 190),
    P('RTGS OUT TRF', 732, 326, 60),
  ]
  it('judul bertumpuk satu kolom, saldo yang menempel deskripsi dipisah', () => {
    const trx = trxDariKolom(items, { tahun: 2025 })
    expect(trx.map(t => [t.tgl, t.arah, t.nominal, t.saldo])).toEqual([
      ['09/04/2025', 'K', 500_000_000, 801_758_789.46],
      ['15/04/2025', 'D', 1_300_000_000, 1_758_789.46],
    ])
    expect(trx[0].ket).toMatch(/^6019233330010545 MADINA HIJRAH HAJI/)
  })
  it('posisiTampil memutar koordinat halaman /Rotate 90', () => {
    const v = { transform: [0, 1, 1, 0, 0, 0], height: 595 }
    const q = posisiTampil({ str: 'Debit', transform: [0, 10, -10, 0, 214.46, 320.83], width: 23 }, 90, v)
    expect([Math.round(q.x), Math.round(q.y), q.h]).toEqual([321, 381, 10])
    const biasa = posisiTampil({ str: 'x', transform: [10, 0, 0, 10, 50, 700], width: 5 }, 0, v)
    expect([biasa.x, biasa.y, biasa.h]).toEqual([50, 700, 10])
  })
})
