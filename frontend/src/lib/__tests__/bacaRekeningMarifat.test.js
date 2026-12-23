import { describe, it, expect } from 'vitest'
import { bacaRekening, trxDariTabel, deteksiBank, periksaRekening, butirPeriksa, koreksiSaldo, saranSelisih, saranAman, terapkanSemuaSaran, terapkanSaranOtomatis, hanyaHilangTakTertebak, lengkapiBankDariDaftar, saringPutusBesar, tebakTahun, parseAngka, tanggalMustahil, betulTanggalMustahil, betulTahunMustahil, xlsxDariLembar, alasanBuang, remarkSingkat } from '../rekeningKoran.js'
import { unzipSync, strFromU8 } from 'fflate'
import { invoiceManual } from '../invoice.js'
import { tabelDariItems } from '../bacaKolom.js'
import { perjelasGambar } from '../garisTabel.js'
import { pilihHalaman } from '../bacaBerkas.js'

describe('perbaikan baca rekening (BJB, Mandiri ekspor, BCA/BSI)', () => {
  it('trxDariTabel: kolom DB/CR tidak tertukar dengan kolom Debet dan menerima D/K serta C/D', () => {
    const bjb = trxDariTabel([
      ['No', 'Tanggal', 'Keterangan', 'Mutasi', 'DB/CR', 'Saldo'],
      ['1', '20/01/2025', 'SETORAN UMROH', '18,500,000.00', 'K', '20,393,000.00'],
      ['2', '25/01/2025', 'Biaya Adm', '6,000.00', 'D', '20,387,000.00'],
    ])
    expect(bjb.map(x => [x.arah, x.nominal, x.saldo])).toEqual([
      ['K', 18500000, 20393000],
      ['D', 6000, 20387000],
    ])
    const mandiri = trxDariTabel([
      ['Tanggal', 'Keterangan', 'Jenis Trans', 'Amount', 'Saldo'],
      ['2025-01-02', 'SETORAN', 'C', '135000000.00', '515384494.97'],
      ['2025-01-02', 'PEMBAYARAN', 'D', '212000000.00', '303384494.97'],
    ])
    expect(mandiri.map(x => [x.arah, x.nominal, x.saldo])).toEqual([
      ['K', 135000000, 515384494.97],
      ['D', 212000000, 303384494.97],
    ])
  })

  it('bacaRekening: baris ekspor tabel Mandiri tanpa koma ribuan dan tanggal ISO di tengah (termasuk remark kosong)', () => {
    const { trx } = bacaRekening([
      'PT CONTOH WISATA  1630001000001  2025-01-02  16307 SA Cash Deposit  C  SETORAN UMROH  135000000.00  515384494.97',
      'PT CONTOH WISATA  1630001000001  2025-01-02  16307 SA Overbooking CA  D  PEMBAYARAN TIKET  212000000.00  303384494.97',
      'PT CONTOH WISATA  1630001000001  2025-01-19  99105 ATMLINK DR Transfer  D  6500.00  303377994.97',
    ])
    expect(trx).toHaveLength(3)
    expect(trx[0]).toMatchObject({ tgl: '02/01/2025', nominal: 135000000, arah: 'K', saldo: 515384494.97 })
    expect(trx[1]).toMatchObject({ tgl: '02/01/2025', nominal: 212000000, arah: 'D', saldo: 303384494.97 })
    expect(trx[2]).toMatchObject({ tgl: '19/01/2025', nominal: 6500, arah: 'D', saldo: 303377994.97 })
    expect(periksaRekening(trx, {}).status).toBe('cocok')
  })

  it('bacaRekening: SALDO AKHIR eksplisit mengalahkan tebakan dari SALDO AWAL ganda', () => {
    const { info } = bacaRekening([
      '01/02 SALDO AWAL 349,000.00',
      '04/02 TRSF E-BANKING CR 20,000,000.00 20,349,000.00',
      'SALDO AWAL : 349,000.00',
      'SALDO AKHIR : 20,349,000.00',
    ], { tahun: 2025 })
    expect(info.saldoAwal).toBe(349000)
    expect(info.saldoAkhir).toBe(20349000)
  })

  it('bacaRekening: gabungan beberapa bulan BSI memakai Ending Balance bulan terakhir', () => {
    const { info } = bacaRekening([
      'Period : 20250101 s/d 20250131',
      'Beginning Balance (20250101) : 10,000,000.00',
      'Ending Balance (20250131) : 4,000,000.00',
      'Period : 20251201 s/d 20251231',
      'Beginning Balance (20251201) : 4,000,000.00',
      'Ending Balance (20251231) : 15,500,000.00',
    ], { tahun: 2025 })
    expect(info.saldoAwal).toBe(10000000)
    expect(info.saldoAkhir).toBe(15500000)
  })

  it('deteksiBank: nama nasabah PT ... MANDIRI tidak salah terbaca sebagai bank MANDIRI', () => {
    expect(deteksiBank('Nama Nasabah : PT CONTOH WISATA MANDIRI\nNama Produk : TABUNGAN IB MASLAHAH')).toBe('BJB')
    expect(deteksiBank('PT BANK MANDIRI (PERSERO) TBK\nREKENING KORAN')).toBe('MANDIRI')
  })

  it('bacaRekening: baris Mandiri scan tetap terbaca walau ada watermark CamScanner dan salah baca huruf C/D/5', () => {
    const { trx } = bacaRekening([
      'PT CONTOH WISATA  1630001000001  2025-01-02  16307 SA Cash Deposit  Cc  SETORAN UMROH  135000000.00  51538449497  3',
      'PT CONTOH WISATA  1630001000001  2025-01-27  99105 ATM-MP Iss Dr Tfr  D  REF123  5S000000.00  510384494.97  (@)',
      'PT CONTOH WISATA  1630001000001  2025-05-16  99105 PRMA CR Transfer  [  20000000.00  530384494.97',
    ])
    expect(trx).toHaveLength(3)
    expect(trx.map(x => [x.arah, x.nominal, x.saldo])).toEqual([
      ['K', 135000000, 515384494.97],
      ['D', 5000000, 510384494.97],
      ['K', 20000000, 530384494.97],
    ])
    expect(periksaRekening(trx, {}).status).toBe('cocok')
  })

  it('tabelDariItems: dua nominal utuh dalam satu sel tidak digabung menjadi kuadriliun', () => {
    const items = [
      { str: 'Tanggal', x: 10, w: 40, y: 200, h: 10, page: 1 },
      { str: 'Keterangan', x: 120, w: 60, y: 200, h: 10, page: 1 },
      { str: 'Debet', x: 300, w: 40, y: 200, h: 10, page: 1 },
      { str: 'Saldo', x: 420, w: 40, y: 200, h: 10, page: 1 },
      { str: '01/01/2025', x: 10, w: 50, y: 180, h: 10, page: 1 },
      { str: 'BAYAR', x: 120, w: 40, y: 180, h: 10, page: 1 },
      { str: '11,000,000.00', x: 295, w: 50, y: 180, h: 10, page: 1 },
      { str: '0.00', x: 350, w: 20, y: 180, h: 10, page: 1 },
      { str: '5,000,000.00', x: 415, w: 50, y: 180, h: 10, page: 1 },
    ]
    const tab = tabelDariItems(items, { tahun: 2025 })
    const trx = trxDariTabel(tab.rows, { tahun: 2025 })
    expect(trx[0].nominal).toBe(11000000)
    expect(trx[0].saldo).toBe(5000000)
  })

  it('koreksiSaldo: otomatis perbaiki saldo hilang ribuan (×1000), nominal terpotong (10→10jt), dan arah DB/CR terbalik', () => {
    const trx = [
      { tgl: '09/01/2025', ket: 'AWAL', nominal: 275000, arah: 'D', saldo: 464404000 },
      { tgl: '10/01/2025', ket: 'TRSF CR', nominal: 32000000, arah: 'K', saldo: 496404 }, // hilang ,000
      { tgl: '13/01/2025', ket: 'TRSF DB', nominal: 428000000, arah: 'D', saldo: 428496404, saldoHitung: true },
      { tgl: '13/01/2025', ket: 'BIAYA', nominal: 25000, arah: 'D', saldo: 68379000 },
      { tgl: '26/01/2025', ket: 'SWITCHING CR 0,000.00', nominal: 10, arah: 'K', saldo: 78379000 }, // terpotong 10jt -> 10
      { tgl: '30/01/2025', ket: 'TRSF DB', nominal: 30000000, arah: 'K', saldo: 48379000 }, // arah terbalik K padahal D
    ]
    const hasil = koreksiSaldo(trx, { saldoAwal: 464679000 })
    expect(hasil[1].saldo).toBe(496404000)
    expect(hasil[2].saldo).toBe(68404000)
    expect(hasil[4].nominal).toBe(10000000)
    expect(hasil[5].arah).toBe('D')
    expect(periksaRekening(hasil, { saldoAwal: 464679000 }).status).toBe('cocok')
  })

  it('saranSelisih: menghitung nominal dan arah tepat dari selisih saldo untuk tombol 1-klik', () => {
    const asal = { tgl: '26/01/2025', nominal: 10, arah: 'K', saldo: 93379000 }
    // saldo sebelumnya 83.379.000 + 10 = harap 83.379.010, selisih +9.999.990 → seharusnya kredit 10.000.000
    expect(saranSelisih({ ...asal, harap: 83379010, selisih: 9999990, asal })).toEqual({ nominal: 10000000, arah: 'K' })
    // arah terbalik: saldo sebelumnya 100.000.000 + 30.000.000 = harap 130.000.000, saldo tercetak 70.000.000 (selisih -60.000.000) → debit 30.000.000
    const asalD = { tgl: '30/03/2025', nominal: 30000000, arah: 'K', saldo: 70000000 }
    expect(saranSelisih({ ...asalD, harap: 130000000, selisih: -60000000, asal: asalD })).toEqual({ nominal: 30000000, arah: 'D' })
  })

  it('perjelasGambar: menggelapkan tinta pudar sambil menjaga latar tetap putih', () => {
    const g = new Uint8Array([240, 240, 240, 240, 240, 240, 240, 240, 180, 160])
    const p = perjelasGambar(g)
    expect(p[0]).toBe(255)
    expect(p[8]).toBeLessThan(80)
    expect(p[9]).toBe(0)
  })

  it('pilihHalaman: hanya membaca ulang halaman yang punya baris putus (tidak mengulang halaman bersih)', async () => {
    const baris = (page, y, tgl, ket, nom, sal) => [
      { str: tgl, x: 10, w: 50, y, h: 10, page },
      { str: ket, x: 80, w: 80, y, h: 10, page },
      { str: nom, x: 220, w: 60, y, h: 10, page },
      { str: sal, x: 320, w: 60, y, h: 10, page },
    ]
    const dipanggil = []
    const halaman = [
      { dasar: [...baris(1, 200, '01/01/2025', 'SETORAN', '10,000,000.00 CR', '10,000,000.00'), ...baris(1, 180, '02/01/2025', 'SETORAN', '5,000,000.00 CR', '15,000,000.00')], bacaSel: async () => { dipanggil.push(1); return [] } },
      { dasar: baris(2, 200, '03/01/2025', 'SETORAN', '5,000,000.00 CR', '20,000,000.00'), bacaSel: async () => { dipanggil.push(2); return [] } },
      { dasar: baris(3, 200, '04/01/2025', 'SETORAN', '5,000,000.00 CR', '25,000,000.00'), bacaSel: async () => { dipanggil.push(3); return [] } },
      // Halaman 4 putus: saldo 98.765.432 padahal seharusnya 30 juta (bukan sekadar salah baca 1-2 digit)
      { dasar: baris(4, 200, '05/01/2025', 'SETORAN', '5,000,000.00 CR', '98,765,432.00'), bacaSel: async () => { dipanggil.push(4); return [] } },
    ]
    await pilihHalaman(halaman)
    // Hanya halaman 3 (sebelum putus) dan 4 (putus) yang dibaca ulang; halaman 1 dan 2 dilewati.
    expect(dipanggil.sort()).toEqual([3, 4])
  })

  it('bacaRekening: dukung tanggal dipisah spasi (Mandiri MCM) dan YYYYMMDD (BSI) serta Begining Balance', () => {
    const mcm = bacaRekening([
      '05/  11  /202  2  13.28.45  05/  11  /202  2  SETORAN  0.00  75,000,000.00  96,193,206.52',
      '06/  11  /202  2  09.07.16  06/  11  /202  2  BAYAR  75,000,000.00  0.00  21,193,206.52',
    ])
    expect(mcm.trx).toHaveLength(2)
    expect(mcm.trx[0]).toMatchObject({ tgl: '05/11/2022', nominal: 75000000, arah: 'K', saldo: 96193206.52 })
    expect(periksaRekening(mcm.trx, mcm.info).status).toBe('cocok')

    const bsi = trxDariTabel([
      ['No', 'Tanggal', 'D/K', 'Mutasi', 'Saldo', 'Keterangan'],
      ['1', '20220701', 'D', '50,000,000.00-', '1,195,024,785', 'DP 1'],
      ['2', '20220702', 'K', '25,000,000.00', '1,220,024,785', 'PELUNASAN'],
    ])
    expect(bsi.map(x => [x.tgl, x.arah, x.nominal])).toEqual([
      ['01/07/2022', 'D', 50000000],
      ['02/07/2022', 'K', 25000000],
    ])

    const beg = bacaRekening(['Begining Balance : 1,870,075.61', 'Ending Balance : 1,331,926.91'])
    expect(beg.info.saldoAwal).toBe(1870075.61)
    expect(beg.info.saldoAkhir).toBe(1331926.91)
  })

  it('saringPutusBesar: memisahkan baris putus kecil (< Rp5 juta) agar dilewati otomatis', () => {
    const putus = [
      { tgl: '08/01/2025', nominal: 25000, arah: 'D', saldo: 10000000, harap: 10005000, selisih: -5000 }, // kecil
      { tgl: '26/01/2025', nominal: 10, arah: 'K', saldo: 93379000, harap: 83379010, selisih: 9999990 }, // besar karena selisih >= 5jt
      { tgl: '30/03/2025', nominal: 20000000, arah: 'K', saldo: 50000000, harap: 50001000, selisih: -1000 }, // besar karena nominal >= 5jt
    ]
    const { besar, kecil } = saringPutusBesar(putus)
    expect(kecil.map(x => x.tgl)).toEqual(['08/01/2025'])
    expect(besar.map(x => x.tgl)).toEqual(['26/01/2025', '30/03/2025'])
  })

  it('tebakTahun: menolak tahun masa depan hasil salah baca OCR (2028) dan memilih tahun mayoritas', () => {
    expect(tebakTahun('PERIODE : JANUARI 2028\nPERIODE : MARET 2025\nPERIODE : APRIL 2025')).toBe(2025)
  })

  it('parseAngka & invoiceManual: 5.000.000,- tetap positif dan 1.250.000,00 tidak terbaca 100x', () => {
    expect(parseAngka('5.000.000,-')).toBe(5000000)
    expect(parseAngka('50,000,000.00-')).toBe(-50000000)
    const [inv] = invoiceManual([{ id: '1', kepada: 'A', tanggal: '2025-01-10', pax: 1, harga: '1.250.000,00', diskon: '50.000,-', bayar: [{ tanggal: '2025-01-10', ket: 'BCA', nominal: '1.200.000,00' }] }])
    expect(inv.harga).toBe(1250000)
    expect(inv.diskon).toBe(50000)
    expect(inv.total).toBe(1200000)
    expect(inv.bayar[0].nominal).toBe(1200000)
  })

  it('tanggalMustahil & periksaRekening: 31/02/2025, 29/02/2025, 31/04/2025 ditandai PERIKSA tanpa membuang baris', () => {
    expect(tanggalMustahil('31/02/2025')).toBe(true)
    expect(tanggalMustahil('29/02/2025')).toBe(true)
    expect(tanggalMustahil('29/02/2024')).toBe(false) // kabisat
    expect(tanggalMustahil('31/04/2025')).toBe(true)
    const trx = [
      { tgl: '28/02/2025', ket: 'A', nominal: 1000000, arah: 'K', saldo: 1000000 },
      { tgl: '29/02/2025', ket: 'B', nominal: 1000000, arah: 'K', saldo: 2000000 },
    ]
    const p = periksaRekening(trx, { saldoAwal: 0 })
    expect(p.status).toBe('periksa')
    expect(p.tglAneh).toEqual(['29/02/2025'])
    expect(butirPeriksa(p).some(b => /mustahil/i.test(b.teks) && !b.ok)).toBe(true)
  })

  it('invoiceManual: diskon lebih besar dari subtotal menandai diskonBerlebih', () => {
    const [inv] = invoiceManual([{ id: '1', kepada: 'A', tanggal: '2025-01-10', pax: 1, harga: '200', diskon: '500', bayar: [] }])
    expect(inv.subtotal).toBe(200)
    expect(inv.total).toBe(0)
    expect(inv.diskonBerlebih).toBe(true)
  })

  it('betulTahunMustahil: fallback ke tahunCadangan dari nama berkas bila semua transaksi bertahun masa depan', () => {
    const trx = [
      { tgl: '05/01/2028', ket: 'A', nominal: 1000000, arah: 'K', saldo: 1000000 },
      { tgl: '10/02/2028', ket: 'B', nominal: 500000, arah: 'D', saldo: 500000 },
    ]
    const hasil = betulTahunMustahil(trx, {}, 2026, 2025)
    expect(hasil.map(t => t.tgl)).toEqual(['05/01/2025', '10/02/2025'])
  })

  it('koreksiSaldo: perbaiki nominal meledak (200 miliar vs 600 jt) dan terpotong (10 vs 10.000.600) otomatis', () => {
    const trx = [
      { tgl: '25/01/2025', ket: 'A', nominal: 1000000, arah: 'K', saldo: 83_379_000 },
      { tgl: '26/01/2025', ket: 'SWITCHING CR', nominal: 10, arah: 'K', saldo: 93_379_600 },
      { tgl: '22/03/2025', ket: 'TRSF E-BANKING CR', nominal: 200_000_000_000, arah: 'K', saldo: 693_380_200 },
    ]
    const k = koreksiSaldo(trx, { saldoAwal: 82_379_000, saldoAkhir: 693_380_200 })
    expect(k[1].nominal).toBe(10_000_600)
    expect(k[2].nominal).toBe(600_000_600)
    expect(periksaRekening(k, { saldoAwal: 82_379_000, saldoAkhir: 693_380_200 }).status).toBe('cocok')
  })

  it('terapkanSemuaSaran: perbaiki semua baris putus sekaligus dalam 1 klik', () => {
    const trx = [
      { tgl: '01/01/2025', ket: 'A', nominal: 10_000_000, arah: 'K', saldo: 110_000_000 },
      { tgl: '02/01/2025', ket: 'B', nominal: 15_000_000, arah: 'K', saldo: 80_000_000 }, // seharusnya debit 30jt
      { tgl: '03/01/2025', ket: 'C', nominal: 5_000_000, arah: 'D', saldo: 100_000_000 }, // seharusnya kredit 20jt
    ]
    const n = terapkanSemuaSaran(trx, { saldoAwal: 100_000_000, saldoAkhir: 100_000_000 })
    expect(n).toBe(2)
    expect(periksaRekening(trx, { saldoAwal: 100_000_000, saldoAkhir: 100_000_000 }).status).toBe('cocok')
  })

  it('hanyaHilangTakTertebak: true bila hanya sisa baris hilang/terpotong scan, false bila masih ada putus besar', () => {
    const hilang = periksaRekening([
      { tgl: '01/02/2025', ket: 'A', nominal: 77_100_000, arah: 'K', saldo: 77_412_000 },
    ], { saldoAwal: 312_000, saldoAkhir: 97_419_000, totalK: 97_100_000 })
    expect(hilang.status).toBe('periksa')
    expect(hanyaHilangTakTertebak(hilang)).toBe(true)

    const putusBesar = periksaRekening([
      { tgl: '01/02/2025', ket: 'A', nominal: 10_000_000, arah: 'K', saldo: 50_000_000 },
    ], { saldoAwal: 0 })
    expect(hanyaHilangTakTertebak(putusBesar)).toBe(false)
  })

  it('terapkanSaranOtomatis: betulkan baris putus yang saldonya terverifikasi baris berikutnya tanpa melawan DB/CR', () => {
    const trx = [
      { tgl: '01/03/2025', ket: 'TRF MASUK', nominal: 10_000_000, arah: 'K', saldo: 100_000_000 },
      { tgl: '07/03/2025', ket: 'BI-FAST CR ADE', nominal: 14_550_000, arah: 'K', saldo: 114_269_800 }, // seharusnya 14.269.800
      { tgl: '08/03/2025', ket: 'TRF KELUAR', nominal: 4_269_800, arah: 'D', saldo: 110_000_000 },
    ]
    const n = terapkanSaranOtomatis(trx, { saldoAwal: 90_000_000, saldoAkhir: 110_000_000 })
    expect(n).toBe(1)
    expect(trx[1].nominal).toBe(14_269_800)
    expect(periksaRekening(trx, { saldoAwal: 90_000_000, saldoAkhir: 110_000_000 }).status).toBe('cocok')
  })

  it('betulTanggalMustahil: perbaiki 30/02/2025 dan 31/04/2025 dari baris tetangga dan catat koreksi', () => {
    const trx = [
      { tgl: '20/02/2025', ket: 'A', nominal: 1_000_000, arah: 'K', saldo: 1_000_000 },
      { tgl: '30/02/2025', ket: 'B', nominal: 1_000_000, arah: 'K', saldo: 2_000_000 },
      { tgl: '25/02/2025', ket: 'C', nominal: 1_000_000, arah: 'K', saldo: 3_000_000 },
      { tgl: '31/04/2025', ket: 'D', nominal: 1_000_000, arah: 'K', saldo: 4_000_000 },
    ]
    const rapi = betulTanggalMustahil(trx)
    expect(rapi[1].tgl).toBe('25/02/2025')
    expect(rapi[1].koreksi).toContain('30/02/2025')
    expect(rapi[3].tgl).toBe('30/04/2025')
    expect(periksaRekening(rapi, { saldoAwal: 0 }).status).toBe('cocok')
  })

  it('lengkapiBankDariDaftar: isi bank/rekening kosong dari nomor rekening sama atau transaksi cocok', () => {
    const daftar = [
      { nama: 'full.pdf', bank: 'MANDIRI', rekening: '1630001073777', trx: [{ tgl: '15/05/2025', nominal: 10_000_000, saldo: 50_000_000 }] },
      { nama: 'tanpa-bank.pdf', bank: '', rekening: '163-00-0107377-7', trx: [] },
      { nama: 'tanpa-keduanya.pdf', bank: '', rekening: '', trx: [{ tgl: '15/05/2025', nominal: 10_000_000, saldo: 50_000_000 }] },
    ]
    expect(lengkapiBankDariDaftar(daftar)).toBeGreaterThanOrEqual(3)
    expect(daftar[1].bank).toBe('MANDIRI')
    expect(daftar[2]).toMatchObject({ bank: 'MANDIRI', rekening: '1630001073777' })
  })

  it('saranAman & terapkanSemuaSaran: tidak menawarkan/menimpa baris yang didahului lompatan nomor urut', () => {
    const trx = [
      { no: 1, tgl: '01/09/2025', ket: 'A', nominal: 10_000_000, arah: 'K', saldo: 35_925_403 },
      { no: 2, tgl: '02/09/2025', ket: 'B', nominal: 10_000_000, arah: 'K', saldo: 45_925_403 },
      { no: 5, tgl: '05/09/2025', ket: 'ke 6 RA', nominal: 42_000_000, arah: 'K', saldo: 53_935_403 }, // lompat 2 -> 5
      { no: 6, tgl: '06/09/2025', ket: 'C', nominal: 1_000_000, arah: 'K', saldo: 54_935_403 },
    ]
    const p = periksaRekening(trx, { saldoAwal: 25_925_403 })
    expect(p.lompat).toHaveLength(1)
    expect(saranAman(p, p.putus[0])).toBeNull()
    expect(terapkanSemuaSaran(trx, { saldoAwal: 25_925_403 })).toBe(0)
    expect(trx[2].nominal).toBe(42_000_000)
  })

  it('tabelDariItems: halaman bulan baru dengan kop Beginning Balance tidak mewarisi tanggal bulan sebelumnya', () => {
    const it_ = (str, x, y, page) => ({ str, x, y, w: str.length * 5, h: 8, page })
    const items = [
      // Halaman 1: Agustus 2025
      it_('Beginning Balance (20250801)', 20, 760, 1),
      it_('Date', 20, 700, 1), it_('Description', 150, 700, 1), it_('Debet', 320, 700, 1), it_('Credit', 400, 700, 1), it_('Balance', 490, 700, 1),
      it_('2025-08-31', 20, 680, 1), it_('Pajak', 150, 680, 1), it_('-539.80', 320, 680, 1), it_('0.00', 400, 680, 1), it_('965,403.02', 490, 680, 1),
      // Halaman 2: September 2025, tanggal baris pertama tidak terbaca OCR
      it_('Beginning Balance (20250901)', 20, 760, 2),
      it_('Date', 20, 700, 2), it_('Description', 150, 700, 2), it_('Debet', 320, 700, 2), it_('Credit', 400, 700, 2), it_('Balance', 490, 700, 2),
      it_('ke 6 RA', 150, 680, 2), it_('0.00', 320, 680, 2), it_('42,000,000.00', 400, 680, 2), it_('42,965,403.02', 490, 680, 2),
    ]
    const tab = tabelDariItems(items, { tahun: 2025 })
    const iTgl = tab.rows[0].indexOf('Tanggal')
    expect(tab.rows[1][iTgl]).toBe('2025-08-31')
    expect(tab.rows[2][iTgl]).toBe('01/09/2025')
  })

  it('xlsxDariLembar & lengkapiBankDariDaftar: nama sheet ganda/terlarang dijamin unik dan nomor pendek 8998 dilengkapi ke 5421498998', () => {
    const daftar = [
      { nama: '1.pdf', bank: 'BCA', rekening: '5421498998', trx: [] },
      { nama: '2.pdf', bank: 'BCA', rekening: '8998', trx: [] },
    ]
    lengkapiBankDariDaftar(daftar)
    expect(daftar[1].rekening).toBe('5421498998')

    const zip = unzipSync(xlsxDariLembar([
      { nama: 'Pendapatan BCA 8998', baris: [['A', NaN]], lebar: [10, 10] },
      { nama: 'Pendapatan BCA 8998', baris: [['B', 1000]], lebar: [10, 10] },
      { nama: 'HPP:BCA/8998?', baris: [['C', 2000]], lebar: [10, 10] },
    ]))
    const wb = strFromU8(zip['xl/workbook.xml'])
    expect(wb).toContain('name="Pendapatan BCA 8998"')
    expect(wb).toContain('name="Pendapatan BCA 8998 (2)"')
    expect(wb).toContain('name="HPP BCA 8998"')
    const s1 = strFromU8(zip['xl/worksheets/sheet1.xml'])
    expect(s1).not.toContain('NaN')
  })

  it('saringan & bacaRekening: tangkap salah baca OCR SETCRANTUNAI/SETORAN TUNA]/SALDGC AWAL, PEMBY ANGS/LNRp, ESB tanpa titik koma, ,0006,, dan :06:15 BRI', () => {
    const t = (ket, arah = 'K') => ({ tgl: '15/05/2025', ket, nominal: 50_000_000, arah })
    expect(alasanBuang(t('SETCRANTUNAI PEMBAYARAN UMRO 6057 H'))).toBe('setoran tunai')
    expect(alasanBuang(t('SETORAN TUNA] JUAL EMAS H, AA'))).toBe('setoran tunai')
    expect(alasanBuang(t(':14:32 ESB:INDS:0004Q00D:2e196ae2f08d 0080052'))).toBe('setoran tunai')
    expect(alasanBuang(t(':18:49 PEMBY ANGS AN HOLILAH UJANG 0080051', 'D'))).toBe('pinjaman')
    expect(alasanBuang(t('99888 LNRp MNSPLOVSAND', 'D'))).toBe('pinjaman')
    expect(remarkSingkat(':06:15 Transfer BI-Fast dari BANK MANDIRI')).toBe('Transfer BI-Fast dari BANK MANDIRI')

    const { trx } = bacaRekening([
      '01/08/2025 SALDGC AWAL ,.G 644,171,000.00',
      '21/07/2025 TRSF E-BANKING DB DP GRANIT 150,0006,000.00 DB 553,951,000.00',
      '27/08/2025 TRSF E-BANKING DB SETORAN UMRAH 20,0006,000.00 DB 174,093,500.00',
    ], { tahun: 2025 })
    expect(trx).toHaveLength(2)
    expect(trx.map(x => [x.arah, x.nominal, x.saldo])).toEqual([
      ['D', 150_000_000, 553_951_000],
      ['D', 20_000_000, 174_093_500],
    ])
  })
})
