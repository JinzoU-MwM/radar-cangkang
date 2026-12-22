import { describe, it, expect } from 'vitest'
import bacaSemua from 'read-excel-file/node'
import { susunSisaUtuh, periksaAturan, gabungKecil, hijriah, namaGrup, namaGrupTanggal, pecahKeberangkatan, satukanHpp, tanggalUnik, urutanHarga, saringTrx, satukanBacaan, cekPendapatan, pesanPendapatan, teksDariTabel, teksDariPdf, bacaRekap, totalRekap, trxDariExcel, trxDariHasil, gabungKeberangkatan, pilihMendekati, lembarGabung, warnaKeberangkatan, tanggalNama, invoiceGabung, invoiceDariExcel, invoiceDariExcelWarna, cekInvoiceRekening, kelompokKurang, cobaPilih, kunciKanon, GABUNG } from '../penggabungan.js'
import { bacaXlsxBerwarna } from '../excelWarna.js'
import { xlsxDariLembar, GAYA_TANDA } from '../rekeningKoran.js'

// Data fiktif.
// Tiap transaksi uji punya pengirim berbeda (aturan satu nama satu keberangkatan diuji tersendiri).
let nNama = 0
const t = (tgl, nominal, bank = 'BRI 1111') => ({ tgl, nominal, ket: `Transfer Dari Budi ${nominal}`, bank, judulBank: bank, sheet: `Pendapatan ${bank}`, kategori: 'perorangan', nama: `Budi${++nNama}` })
const beriId = rows => rows.map((r, i) => ({ ...r, id: i }))

describe('penggabungan', () => {
  it('membaca rekap keberangkatan yang ditempel', () => {
    const teks = `No. Keberangkatan Akhir periode Durasi Jamaah
1 20/01/2025 31/01/2025 12 Hari 24
2\t10/02/2025\t18/02/2025\t9 Hari\t160
17 03/12/2025 13/01/2026 42 Hari* 36
TOTAL 963`
    expect(bacaRekap(teks)).toEqual([{ tgl: '20/01/2025', pax: 24 }, { tgl: '10/02/2025', pax: 160 }, { tgl: '03/12/2025', pax: 36 }])
    expect(tanggalNama('06/04/2025')).toBe('6 April 2025')
  })

  it('rekap hasil OCR: jamaah tak terbaca dikosongkan (bukan nomor urut), TOTAL dibaca', () => {
    const teks = `No. Keberangkatan Akhir periode Durasi Jamaah
14 03/10/2025 12/10/2025 10 Hari 43
15 06/10/2025 16/10/2025 11 Hari nn
17 03/12/2025 13/01/2026 42 Hari* 36
TOTAL 963`
    expect(bacaRekap(teks)).toEqual([{ tgl: '03/10/2025', pax: 43 }, { tgl: '06/10/2025', pax: '', ragu: true }, { tgl: '03/12/2025', pax: 36 }])
    expect(totalRekap(teks)).toBe(963)
    expect(totalRekap('1 20/01/2025 24')).toBe(null)
  })

  it('OCR: beberapa pembacaan disatukan, jamaah dipakai hanya bila sepakat', () => {
    const biasa = `No. Keberangkatan Akhir periode Durasi Jamaah
15 06/10/2025 16/10/2025 11 Hari 77
16 20/11/2025 28/11/2025 9 Hari Ee
17 03/12/2025 13/01/2026 42 Hari* 36
18 13/12/2025 24/12/2025 12 Hari 45
TOTAL 963`
    const abu = `15 06/10/2025 16/10/2025 11 Hari 77
16 20/11/2025 28/11/2025 9 Hari 44
17 03/12/2025 13/01/2026 42 Hari* 38
18 13/12/2025 24/12/2025 12 Hari 45
19 20/12/2025 28/12/2025 9 Hari 30`
    const angka = `15 06/10/2025 16/10/2025 11 1111 77
16 20/11/2025 28/11/2025 9 44
17 03/12/2025 13/01/2026 42
18 13/12/2025 24/12/2025 12 45
19 20/12/2025 28/12/2025 9 30`
    const teks = satukanBacaan([{ teks: biasa }, { teks: abu }, { teks: angka, angka: true }])
    // 20/11: biasa "Ee", abu dan angka sepakat 44. 03/12: 36 vs 38 berbeda → "?" (diisi manual). 20/12 hanya di dua
    // pembacaan lain → ditambahkan.
    expect(bacaRekap(teks)).toEqual([{ tgl: '06/10/2025', pax: 77 }, { tgl: '20/11/2025', pax: 44 }, { tgl: '03/12/2025', pax: '', ragu: true },
      { tgl: '13/12/2025', pax: 45 }, { tgl: '20/12/2025', pax: 30 }])
    expect(teks).toContain('16 20/11/2025 28/11/2025 9 Hari 44')
    expect(teks).toContain('42 Hari* ?')
    expect(totalRekap(teks)).toBe(963)
    // Hanya satu pembacaan yang membaca angka: tidak cukup, ditandai.
    expect(bacaRekap(satukanBacaan([{ teks: '1 20/01/2025 31/01/2025 12 Hari 24' }, { teks: '1 20/01/2025 31/01/2025 12 Hari xx' }]))[0].ragu).toBe(true)
  })

  it('membaca rekap dari Excel/CSV (sel tanggal) dan PDF (item berposisi)', () => {
    const rows = [['Rekap Keberangkatan Umrah PT Contoh'], ['No.', 'Keberangkatan', 'Akhir periode', 'Durasi', 'Jamaah'],
      [1, new Date(Date.UTC(2025, 0, 20)), new Date(Date.UTC(2025, 0, 31)), '12 Hari', 24], [2, 45698, 45706, 9, 160], ['', 'TOTAL', '', '', 184]]
    expect(bacaRekap(teksDariTabel(rows))).toEqual([{ tgl: '20/01/2025', pax: 24 }, { tgl: '10/02/2025', pax: 160 }])
    const it = (str, x, y) => ({ str, transform: [1, 0, 0, 1, x, y] })
    const items = [it('Jamaah', 400, 700), it('No.', 40, 700), it('1', 40, 680), it('20/01/2025', 80, 680), it('31/01/2025', 200, 680), it('12 Hari', 320, 681), it('24', 400, 680),
      it('2', 40, 660), it('10/02/2025', 80, 660), it('18/02/2025', 200, 660), it('9 Hari', 320, 660), it('160', 400, 659)]
    expect(bacaRekap(teksDariPdf(items))).toEqual([{ tgl: '20/01/2025', pax: 24 }, { tgl: '10/02/2025', pax: 160 }])
  })

  it('membaca Excel hasil sampling per bank (judul bank, kepala, berhenti di TOTAL)', () => {
    const sheets = [
      { sheet: 'Info', data: [['SAMPLING']] },
      { sheet: 'Pendapatan BRI 1111', data: [['Bank Rakyat Indonesia (BRI), rekening 1111'], ['Tanggal', 'Remark', 'Credit', 'Kategori', 'Nama'],
        [new Date(Date.UTC(2025, 0, 3)), 'Transfer Dari Budi', 41_800_000, 'perorangan', 'Budi'], [45661, 'Setor Sari', 19_800_000, 'perorangan', 'Sari'],
        ['TOTAL', '2 transaksi', 61_600_000]] },
      { sheet: 'HPP BRI 1111', data: [['Tanggal', 'Remark', 'Debit'], ['05/01/2025', 'x', 1]] },
    ]
    const trx = trxDariExcel(sheets)
    expect(trx.map(r => [r.tgl, r.nominal, r.bank, r.nama])).toEqual([['03/01/2025', 41_800_000, 'BRI 1111', 'Budi'], ['04/01/2025', 19_800_000, 'BRI 1111', 'Sari']])
    expect(trx[0].judulBank).toBe('Bank Rakyat Indonesia (BRI), rekening 1111')
    const dariTab = trxDariHasil({ pendapatan: { rows: [{ tgl: '05/01/2025', nominal: 5_000_000, ket: 'Transfer Dari Andi Pratama via BRImo 8888301', bank: 'BSI', rekening: '7001234567' }] } })
    expect(dariTab[0]).toMatchObject({ bank: 'BSI 4567', nama: 'Andi Pratama', nominal: 5_000_000 })
  })

  it('tab HPP: membaca sheet HPP kolom Debit (kebalikan pendapatan), Excel hasil dan pesan memakai HPP', () => {
    const sheets = [
      { sheet: 'Pendapatan BRI 5563', data: [['Tanggal', 'Remark', 'Credit'], ['05/01/2025', 'masuk', 9_000_000]] },
      { sheet: 'HPP BRI 5563', data: [['Bank BRI, rekening 5563'], ['Tanggal', 'Remark', 'Debit', 'Kategori', 'Nama'], ['06/01/2025', 'Bayar hotel', 25_000_000, 'hotel', 'Hotel Contoh'], ['TOTAL', '1 transaksi', 25_000_000]] },
      { sheet: 'HPP BSI 5432', data: [['Tanggal', 'Remark', 'Debit'], ['07/01/2025', 'Tiket', 30_000_000]] },
    ]
    const trx = trxDariExcel(sheets, 'hpp')
    expect(trx.map(r => [r.tgl, r.nominal, r.bank, r.sheet])).toEqual([['06/01/2025', 25_000_000, 'BRI 5563', 'HPP BRI 5563'], ['07/01/2025', 30_000_000, 'BSI 5432', 'HPP BSI 5432']])
    expect(trxDariExcel(sheets).map(r => r.nominal)).toEqual([9_000_000])
    const dariTab = trxDariHasil({ pendapatan: { rows: [] }, hpp: { rows: [{ tgl: '06/01/2025', nominal: 25_000_000, ket: 'Bayar hotel', bank: 'BRI', rekening: '0001005563' }] } }, 'hpp')
    expect(dariTab[0]).toMatchObject({ bank: 'BRI 5563', sheet: 'HPP BRI 5563', nominal: 25_000_000 })
    const hasil = gabungKeberangkatan(trx, [{ tgl: '20/01/2025', pax: 1 }], { hargaAwal: 30_000_000, langkah: 1_000_000, hargaMin: 20_000_000 })
    const lembar = lembarGabung(hasil, trx, { jenis: 'hpp', totalPendapatan: 9_800_930_196 })
    expect(lembar[0].nama).toBe('HPP BRI 5563')
    expect(lembar[0].baris.find(r => r[0]?.v === 'Tanggal')?.[2]).toEqual({ v: 'Debit', s: 1 })
    expect(pesanPendapatan(cekPendapatan(hasil, 9_800_930_196), 'hpp')).toMatch(/dari total HPP Rp/)
  })

  it('transaksi bernama sama masuk ke keberangkatan yang sama', async () => {
    const { kunciNama } = await import('../penggabungan.js')
    expect(kunciNama({ id: 1, nama: ' muhammad  nasir ' })).toBe(kunciNama({ id: 2, nama: 'MUHAMMAD NASIR' }))
    expect(kunciNama({ id: 1, nama: '' })).not.toBe(kunciNama({ id: 2, nama: '' }))
    // Nasir 26,5 + 26,5 + 31 jt. Per transaksi, keberangkatan pertama (1 pax) mengambil 31 jt milik Nasir dan sisanya ke
    // keberangkatan kedua; dengan penyatuan nama, ketiganya ikut satu keberangkatan (yang kedua, 2 x 42 jt).
    const trx = beriId([
      { tgl: '01/01/2025', nominal: 26_500_000, bank: 'BRI', nama: 'Muhammad Nasir' },
      { tgl: '02/01/2025', nominal: 26_500_000, bank: 'BRI', nama: 'Muhammad Nasir' },
      { tgl: '03/01/2025', nominal: 31_000_000, bank: 'BRI', nama: 'Muhammad Nasir' },
      { tgl: '04/01/2025', nominal: 50_000_000, bank: 'BSI', nama: 'Sari' },
      { tgl: '05/01/2025', nominal: 30_000_000, bank: 'BSI', nama: 'Budi' },
    ].map(r => ({ ...r, ket: '' })))
    const hasil = gabungKeberangkatan(trx, [{ tgl: '20/01/2025', pax: 1 }, { tgl: '25/01/2025', pax: 2 }], { hargaAwal: 42_000_000, langkah: 1_000_000, hargaMin: 25_000_000 })
    const milik = new Map()
    hasil.forEach((h, i) => h.rows.forEach(r => milik.set(r.id, i)))
    expect(new Set([0, 1, 2].map(id => milik.get(id))).size).toBe(1)
    expect(milik.has(0)).toBe(true)
  })

  it('pilihMendekati: jumlah mendekati target tanpa melebihi', () => {
    const pool = beriId([t('01/01/2025', 300), t('02/01/2025', 500), t('03/01/2025', 260), t('04/01/2025', 240)])
    const pilih = pilihMendekati(pool, 1000)
    expect(pilih.reduce((s, r) => s + r.nominal, 0)).toBe(1000)
  })

  it('cocok dengan diskon, tidak cukup tetap dicatat, hanya mundur, dan dilewati', () => {
    const jt = 1_000_000
    const trx = beriId([
      // Januari: cukup untuk 2 pax x 31,5 juta (63 juta) dengan sisa.
      t('02/01/2025', 40 * jt), t('05/01/2025', 22.85 * jt, 'BSI 2222'), t('06/01/2025', 10 * jt),
      // Februari: sedikit.
      t('01/02/2025', 5 * jt),
      // Maret: banyak, tapi tidak boleh dipakai keberangkatan Februari.
      t('01/03/2025', 100 * jt),
    ])
    const rekap = [{ tgl: '20/01/2025', pax: 2 }, { tgl: '10/02/2025', pax: 3 }, { tgl: '11/02/2025', pax: 3, pakai: false }, { tgl: '20/03/2025', pax: 3 }]
    const opsi = { hargaAwal: 32 * jt, langkah: 0.5 * jt, hargaMin: 31 * jt, hariSebelum: 7, diskonPax: 75_000 }
    const [a, b, c, d] = gabungKeberangkatan(trx, rekap, opsi)
    // 20 Jan: 32 jt x 2 = 64 jt tidak tercapai (62,85 jt, selisih 1,15 jt > 0,5%); 31,5 jt x 2 = 63 jt → 62,85 jt, diskon 150 rb.
    expect(a).toMatchObject({ status: 'cocok', harga: 31.5 * jt, target: 63 * jt, terkumpul: 62.85 * jt, diskon: 150_000 })
    expect(a.perBank).toEqual({ 'BRI 1111': 40 * jt, 'BSI 2222': 22.85 * jt })
    // 10 Feb: sisa Januari (10 jt) + Februari 5 jt = 15 jt untuk 3 pax → tidak cukup, tetap dicatat, transaksinya dipakai.
    expect(b).toMatchObject({ status: 'kurang', terkumpul: 15 * jt, rataPax: 5 * jt })
    expect(b.rows.map(r => r.tgl)).toEqual(['06/01/2025', '01/02/2025'])
    expect(c.status).toBe('dilewati')
    // 20 Mar: hanya transaksi Maret (Januari/Februari sudah terpakai) → 100 jt ≥ 3 x 32 jt = 96 jt? tidak melebihi target:
    // pilihan tanpa melebihi 96 jt tidak ada (satu transaksi 100 jt) → turun harga, tetap tidak ada → tidak cukup.
    expect(d.status).toBe('kurang')
  })

  it('total pendapatan: hanya info bila invoice melebihi, hasil tidak dibuang', () => {
    const hasil = [{ status: 'cocok', terkumpul: 700 }, { status: 'kurang', terkumpul: 200 }, { status: 'cocok', terkumpul: 500 }, { status: 'dilewati', terkumpul: 0 }]
    expect(cekPendapatan(hasil, '')).toBe(null)
    expect(cekPendapatan(hasil, 1000)).toMatchObject({ invoice: 1200, terpakai: 1400, lebih: true, selisih: 200 })
    expect(pesanPendapatan(cekPendapatan(hasil, 1000))).toContain('LEBIH')
    expect(cekPendapatan(hasil, 2000).lebih).toBe(false)
    expect(pesanPendapatan(cekPendapatan(hasil, 2000))).toContain('60%')
  })

  it('18 keberangkatan mendapat warna berbeda semua', async () => {
    const { WARNA_XL, gayaWarna } = await import('../rekeningKoran.js')
    expect(new Set(WARNA_XL).size).toBe(WARNA_XL.length)
    expect(WARNA_XL.length).toBeGreaterThanOrEqual(18)
    expect(new Set(Array.from({ length: 18 }, (_, i) => gayaWarna(i))).size).toBe(18)
  })

  it('target sampel: saringan minimal/bulat dan persen dari total pendapatan', () => {
    const trx = [{ nominal: 4_000_000 }, { nominal: 10_250_000 }, { nominal: 10_000_800 }, { nominal: 30_000_000 }]
    expect(saringTrx(trx, { minimal: 5_000_000, kelipatan: 1_000 }).map(r => r.nominal)).toEqual([10_250_000, 30_000_000])
    expect(saringTrx(trx, { kelipatan: 1_000_000 }).map(r => r.nominal)).toEqual([4_000_000, 30_000_000])
    expect(saringTrx(trx, {}).length).toBe(4)
    const hasil = [{ status: 'cocok', terkumpul: 400 }, { status: 'kurang', terkumpul: 100 }]
    expect(cekPendapatan(hasil, 1000, 50)).toMatchObject({ target: 500, capai: false })
    expect(pesanPendapatan(cekPendapatan(hasil, 1000, 50))).toContain('belum tercapai')
    expect(pesanPendapatan(cekPendapatan(hasil, 1000, 30))).toContain('tercapai')
  })

  it('harga acak: berbeda antar keberangkatan dan dalam sebulan, tetap bisa diulang', () => {
    const jt = 1_000_000
    const o = { ...{ hargaAwal: 35 * jt, langkah: 1 * jt, hargaMin: 29 * jt, hariSebelum: 7, rentangHari: 365, diskonPax: 0 } }
    expect(urutanHarga(o)).toEqual([35, 34, 33, 32, 31, 30, 29].map(x => x * jt))
    const u = urutanHarga({ ...o, acak: 1 }, { tgl: '05/08/2025', hindari: [33 * jt] })
    expect(u.slice(0, -1)).not.toContain(33 * jt)
    expect(urutanHarga({ ...o, acak: 1 }, { tgl: '05/08/2025', hindari: [33 * jt] })).toEqual(u)
    // Dana berlimpah: 12 keberangkatan, harga tidak semua sama dan tidak ada yang sama dengan sebelumnya / sebulan.
    const rekap = Array.from({ length: 12 }, (_, i) => ({ tgl: `${String(5 + (i % 3) * 8).padStart(2, '0')}/${String(4 + Math.floor(i / 3)).padStart(2, '0')}/2025`, pax: 1 }))
    const trx = beriId(Array.from({ length: 1200 }, (_, i) => t(`${String(1 + (i % 28)).padStart(2, '0')}/0${1 + Math.floor(i / 200)}/2025`, 0.5 * jt)))
    const h = gabungKeberangkatan(trx, rekap, { ...o, acak: 7 })
    const harga = h.map(x => x.harga)
    expect(h.every(x => x.status === 'cocok')).toBe(true)
    expect(new Set(harga).size).toBeGreaterThan(3)
    harga.forEach((x, i) => { if (i) expect(x).not.toBe(harga[i - 1]) })
    for (const bln of new Set(h.map(x => x.tgl.slice(3)))) { const d = h.filter(x => x.tgl.slice(3) === bln).map(x => x.harga); expect(new Set(d).size).toBe(d.length) }
    expect(gabungKeberangkatan(trx, rekap, { ...o, acak: 7 }).map(x => x.harga)).toEqual(harga)
  })

  it('nama grup dari bulan Hijriah, bernomor bila sebulan lebih dari satu', () => {
    expect(hijriah('20/01/2025')).toEqual({ hari: 20, bulan: 7, tahun: 1446, nama: 'Rajab' })
    expect(hijriah('20/01/2026')).toMatchObject({ hari: 1, nama: "Sya'ban", tahun: 1447 })
    expect(hijriah('x')).toBe(null)
    const h = ['20/01/2025', '22/02/2025', '23/02/2025', '04/08/2025', '05/08/2025', '24/08/2025'].map(tgl => ({ tgl, status: tgl === '22/02/2025' ? 'dilewati' : 'cocok' }))
    expect(Object.fromEntries(namaGrup(h))).toEqual({ '20/01/2025': 'Grup Rajab', '23/02/2025': "Grup Sya'ban", '04/08/2025': 'Grup Safar 1', '05/08/2025': 'Grup Safar 2', '24/08/2025': 'Grup Rabiul Awal' })
  })

  it('pecah 2: keberangkatan dibagi per nama, kedua bagian memenuhi aturan, tanggal sama', () => {
    const r = (id, tgl, nama, nominal) => ({ id, tgl, nama, nominal })
    const hpp = [r(1, '01/10/2024', 'AGEN ALFA', 150e6), r(2, '05/10/2024', 'AGEN BETA', 150e6), r(3, '10/10/2024', 'AGEN GAMA', 150e6), r(4, '15/10/2024', 'AGEN DELTA', 150e6)]
    const pendapatan = [r(5, '02/10/2024', 'WATI', 162.5e6), r(6, '06/10/2024', 'XENA', 162.5e6), r(7, '11/10/2024', 'YANTI', 162.5e6), r(8, '16/10/2024', 'ZAHRA', 162.5e6)]
    const k = { bulan: 24297, kunci: 'k0', tanggal: '29/11/2024', nama: '29 Nov 2024', pax: 20, harga: 32.5e6, diskon: 0, totalPendapatan: 650e6, totalHpp: 600e6, hppPax: 30e6, pendapatan, hpp }
    const h = pecahKeberangkatan({ keberangkatan: [k], target: {} }, ['29/11/2024'])
    expect(h.keberangkatan.map(x => [x.tanggal, x.pax, x.harga, x.totalHpp, x.totalPendapatan, x.pendapatan.map(p => p.id)])).toEqual([
      ['29/11/2024', 10, 32.5e6, 300e6, 325e6, [5, 6]], ['29/11/2024', 10, 32.5e6, 300e6, 325e6, [7, 8]]])
    expect(h.total).toEqual({ pendapatan: 650e6, hpp: 600e6 })
    // HPP satu transfer saja (transfer tidak dipotong): tidak bisa dipecah, tetap utuh dengan catatan.
    const satu = pecahKeberangkatan({ keberangkatan: [{ ...k, hpp: [r(1, '01/10/2024', 'AGEN ALFA', 600e6)] }], target: {} }, ['29/11/2024'])
    expect(satu.keberangkatan).toHaveLength(1)
    expect(satu.keberangkatan[0].catatan).toMatch(/Tidak bisa dipecah/)
  })

  it('dua keberangkatan sebulan tidak di tanggal yang sama', () => {
    const k = (kunci, tanggal, bayar) => ({ kunci, bulan: 24295, tanggal, pax: 10, hpp: [{ tgl: bayar, nominal: 1 }], pendapatan: [{ tgl: bayar, nominal: 1 }] })
    const h = tanggalUnik({ keberangkatan: [k('a', '30/08/2024', '30/07/2024'), k('b', '30/08/2024', '28/07/2024'), k('c', '30/09/2024', '01/09/2024')] })
    // Yang pembayaran terakhirnya lebih awal (b) ke awal bulan, 10 hari sesudah bayar 28/07: Rabu 07/08/2024.
    expect(h.keberangkatan.map(x => x.tanggal)).toEqual(['07/08/2024', '30/08/2024', '30/09/2024'])
    expect(h.keberangkatan[0].nama).toBe('07 Agustus 2024')
  })

  it('keberangkatan urut tanggal; Desember dimajukan ke akhir November bila bisa', () => {
    const k = (kunci, bulan, tanggal, bayar) => ({ kunci, bulan, tanggal, pax: 10, hpp: [{ tgl: bayar, nominal: 1 }], pendapatan: [{ tgl: bayar, nominal: 1 }] })
    // Pembayaran terakhir 29/11 dan 30/11: tidak bisa November, cukup diurutkan.
    expect(tanggalUnik({ keberangkatan: [k('a', 24299, '20/12/2024', '29/11/2024'), k('b', 24299, '06/12/2024', '30/11/2024')] }).keberangkatan.map(x => x.tanggal)).toEqual(['06/12/2024', '20/12/2024'])
    // Pembayaran terakhir 28/10: ke hari kerja terakhir November (Jumat 29/11/2024).
    expect(tanggalUnik({ keberangkatan: [k('c', 24299, '06/12/2024', '28/10/2024')] }).keberangkatan.map(x => [x.tanggal, x.bulan])).toEqual([['29/11/2024', 24298]])
  })

  it('keberangkatan tidak berdekatan, dan 10/7/5 hari sesudah pembayaran terakhir', () => {
    const k = (kunci, bulan, tanggal, bayar) => ({ kunci, bulan, tanggal, pax: 10, hpp: [{ tgl: bayar, nominal: 1 }], pendapatan: [{ tgl: bayar, nominal: 1 }] })
    // Dua keberangkatan 28/11/2025, bayar 10/11: tidak ada hari 14 hari dari 28/11 yang 5+ hari sesudah bayar, jadi
    // 10 hari sesudah bayar: Kamis 20/11.
    const a = tanggalUnik({ keberangkatan: [k('a', 24310, '28/11/2025', '25/11/2025'), k('b', 24310, '28/11/2025', '10/11/2025')] })
    expect(a.keberangkatan.map(x => x.tanggal)).toEqual(['20/11/2025', '28/11/2025'])
    // Bayar 01/11: 10 hari sesudahnya, Selasa 11/11.
    const b = tanggalUnik({ keberangkatan: [k('a', 24310, '28/11/2025', '25/11/2025'), k('b', 24310, '28/11/2025', '01/11/2025')] })
    expect(b.keberangkatan.map(x => x.tanggal)).toEqual(['11/11/2025', '28/11/2025'])
    // Bayar 23/11: tidak ada hari kerja 5+ hari sesudahnya yang kosong di November; tidak dipindah ke 24/11 (tanggal
    // kembar ditolak pemeriksaan akhir).
    const c = tanggalUnik({ keberangkatan: [k('a', 24310, '28/11/2025', '25/11/2025'), k('b', 24310, '28/11/2025', '23/11/2025')] })
    expect(c.keberangkatan.map(x => x.tanggal)).toEqual(['28/11/2025', '28/11/2025'])
    // 24/11 dan 05/12 berjarak 11 hari (beda bulan): tetap. Desember (bayar 20/11) tidak ke akhir November: periode
    // akhir November sudah dipakai 24/11.
    const d = tanggalUnik({ keberangkatan: [k('a', 24310, '24/11/2025', '10/11/2025'), k('b', 24311, '05/12/2025', '20/11/2025')] }, { perBulan: 2 })
    expect(d.keberangkatan.map(x => x.tanggal)).toEqual(['24/11/2025', '05/12/2025'])
    // Antarbulan kurang dari 7 hari (30/09 dan 01/10): yang pembayarannya lebih awal dipindah ke awal/tengah bulannya.
    const e = tanggalUnik({ keberangkatan: [k('a', 24308, '30/09/2025', '01/09/2025'), k('b', 24309, '01/10/2025', '20/09/2025')] })
    expect(e.keberangkatan.map(x => x.tanggal)).toEqual(['11/09/2025', '01/10/2025'])
  })

  it('keberangkatan di bawah 50 pax digabung; di bawah pax minimal yang tidak bisa digabung tidak dipakai', () => {
    const k = (kunci, tanggal, pax, P, H) => ({ kunci, bulan: 24300, tanggal, nama: tanggal, pax, harga: P / pax, diskon: 0, totalPendapatan: P, totalHpp: H,
      pendapatan: [{ tgl: '01/01/2025', nominal: P }], hpp: [{ tgl: '01/01/2025', nominal: H }] })
    const h = gabungKecil({ keberangkatan: [k('a', '10/03/2025', 20, 650e6, 600e6), k('b', '28/03/2025', 25, 812.5e6, 750e6), k('c', '30/09/2025', 6, 195e6, 180e6), k('d', '30/10/2025', 70, 2.275e9, 2.1e9)], total: {} }, { paxMin: 15 })
    expect(h.keberangkatan.map(x => [x.tanggal, x.pax, x.totalPendapatan])).toEqual([['28/03/2025', 45, 1.4625e9], ['30/10/2025', 70, 2.275e9]])
    expect(h.melanggar.map(x => x.alasan)).toEqual([['di bawah 15 pax dan tidak bisa digabung']])
    // paxGabung 0: tidak digabung, pax minimal tetap berlaku.
    expect(gabungKecil({ keberangkatan: [k('a', '10/03/2025', 20, 650e6, 600e6), k('b', '28/03/2025', 25, 812.5e6, 750e6)], total: {} }, { paxMin: 15, paxGabung: 0 }).keberangkatan).toHaveLength(2)
  })

  it('pemeriksaan akhir: keberangkatan yang melanggar aturan tidak dipakai', () => {
    const k = (tanggal, pax, harga, diskon, H) => ({ tanggal, nama: tanggal, pax, harga, diskon, totalPendapatan: pax * harga - diskon, totalHpp: H, pendapatan: [], hpp: [] })
    const o = { hargaMin: 28e6, hargaMaks: 35e6, hppMin: 26e6, hppMaks: 33e6, paxMin: 15, perBulan: 2 }
    const h = periksaAturan({ keberangkatan: [
      k('10/03/2025', 20, 32.5e6, 0, 600e6),        // sah
      k('12/03/2025', 6, 32.5e6, 0, 180e6),         // pax di bawah 15
      k('20/04/2025', 20, 36e6, 0, 660e6),          // harga di atas tertinggi
      k('21/05/2025', 20, 32.5e6, 0, 640e6),        // selisih 0,5 jt
      k('22/06/2025', 20, 32.5e6, 6e6, 600e6),      // diskon di atas 5 jt
      k('23/07/2025', 20, 32.5e6, 50_000, 600e6),   // total bukan kelipatan 100 rb
      k('01/08/2025', 20, 32.5e6, 0, 600e6), k('15/08/2025', 25, 32.5e6, 0, 750e6), k('29/08/2025', 16, 32e6, 0, 480e6),   // 3 sebulan
    ], total: {} }, o)
    // Bulan berisi 3: yang pendapatannya terkecil (29/08, Rp512 jt) dilepas.
    expect(h.keberangkatan.map(x => x.tanggal)).toEqual(['10/03/2025', '01/08/2025', '15/08/2025'])
    expect(h.melanggar.map(x => [x.tanggal, x.alasan.length])).toEqual([['12/03/2025', 1], ['20/04/2025', 1], ['21/05/2025', 1], ['22/06/2025', 1], ['23/07/2025', 1], ['29/08/2025', 1]])
    // Pembayaran terakhir kurang dari 5 hari sebelum berangkat, dan tanggal kembar.
    const j = periksaAturan({ keberangkatan: [{ ...k('28/11/2025', 20, 32.5e6, 0, 600e6), pendapatan: [{ tgl: '25/11/2025', nominal: 1 }] }, k('10/11/2025', 20, 32.5e6, 0, 600e6), k('10/11/2025', 20, 32.5e6, 0, 600e6)], total: {} }, o)
    expect(j.melanggar.map(x => x.alasan[0])).toEqual(['pembayaran terakhir 25/11/2025 kurang dari 5 hari sebelum berangkat', 'tanggal keberangkatan sama dengan keberangkatan lain'])
    expect(h.melanggar[0].alasan[0]).toBe('6 pax di bawah minimal 15')
  })

  it('pendapatan pas untuk HPP utuh: pembayaran terbaru dalam 3 bulan didahulukan', () => {
    const r = (id, tgl, nama, nominal) => ({ id, tgl, nama, nominal })
    const H = [r('h1', '20/09/2025', 'AGEN ALFA', 600e6)]
    const P = [r('p1', '10/04/2025', 'BUDI', 650e6), r('p2', '25/08/2025', 'CITRA', 650e6)]
    const h = susunSisaUtuh(P, H, {})
    const k = (h.keberangkatan || h)[0]
    expect(k.pendapatan.map(x => x.id)).toEqual(['p2'])
  })

  it('total pendapatan per keberangkatan harus kelipatan Rp100 ribu (bawaan)', () => {
    const r = (id, tgl, nama, nominal) => ({ id, tgl, nama, nominal })
    const hpp = [r(1, '01/10/2024', 'AGEN ALFA', 150e6), r(2, '05/10/2024', 'AGEN BETA', 150e6), r(3, '10/10/2024', 'AGEN GAMA', 150e6), r(4, '15/10/2024', 'AGEN DELTA', 150e6)]
    const bulat = [r(5, '02/10/2024', 'WATI', 162.5e6), r(6, '06/10/2024', 'XENA', 162.5e6), r(7, '11/10/2024', 'YANTI', 162.5e6), r(8, '16/10/2024', 'ZAHRA', 162.5e6)]
    const k = { bulan: 24297, kunci: 'k0', tanggal: '29/11/2024', nama: '29 Nov 2024', pax: 20, harga: 32.5e6, diskon: 0, totalPendapatan: 650e6, totalHpp: 600e6, hppPax: 30e6, hpp }
    // Bagian 324.937.000 tidak bulat: tidak dipecah. Dengan kelipatanTotal 0 boleh (diskon 63 ribu).
    const ganjil = [...bulat.slice(0, 3), r(8, '16/10/2024', 'ZAHRA', 162_437_000)]
    expect(pecahKeberangkatan({ keberangkatan: [{ ...k, pendapatan: ganjil, totalPendapatan: 649_937_000 }], target: {} }, ['29/11/2024']).keberangkatan).toHaveLength(1)
    expect(pecahKeberangkatan({ keberangkatan: [{ ...k, pendapatan: ganjil, totalPendapatan: 649_937_000 }], target: {} }, ['29/11/2024'], { kelipatanTotal: 0 }).keberangkatan).toHaveLength(2)
  })

  it('pecah otomatis: di atas 100 pax atau Rp2 M dibagi sampai tiap bagian paling banyak 100 pax dan Rp2 M', () => {
    const r = (id, tgl, nama, nominal) => ({ id, tgl, nama, nominal })
    const nm = ['ALFA', 'BETA', 'GAMA', 'DELTA', 'EKO', 'FOXI']
    const hpp = nm.map((n, i) => r(i, `0${i + 1}/10/2024`, 'AGEN ' + n, 600e6))
    const pendapatan = nm.map((n, i) => r(10 + i, `1${i}/10/2024`, 'JAMAAH ' + n, 650e6))
    const k = { bulan: 24297, kunci: 'k0', tanggal: '29/11/2024', nama: '29 Nov 2024', pax: 120, harga: 32.5e6, diskon: 0, totalPendapatan: 3.9e9, totalHpp: 3.6e9, hppPax: 30e6, pendapatan, hpp }
    const h = pecahKeberangkatan({ keberangkatan: [k], target: {} }, [])
    expect(h.keberangkatan.map(x => [x.pax, x.totalPendapatan, x.totalHpp])).toEqual([[60, 1.95e9, 1.8e9], [60, 1.95e9, 1.8e9]])
    expect(pecahKeberangkatan({ keberangkatan: [k], target: {} }, [], { pecahOtomatis: false }).keberangkatan).toHaveLength(1)
  })

  it('HPP satu transfer di atas Rp2 M berdiri sendiri, transfer lain nama itu tidak ditumpuk', () => {
    const r = (id, tgl, nominal) => ({ id, tgl, nominal, nama: 'KOPERASI JASA AMPHURI BANGKIT MELAYAN' })
    const u = satukanHpp([r(1, '09/02/2024', 110e6), r(2, '19/04/2024', 3_179_098_500), r(3, '31/05/2024', 17_502_800), r(4, '30/10/2024', 50.8e6)])
    expect(u.map(x => x.nominal).sort((a, b) => a - b)).toEqual([178_302_800, 3_179_098_500])
  })

  it('nama grup invoice dari tanggal keberangkatan yang tertulis; tanggal sama tetap dua grup', () => {
    // 29 Maret 2024 = Ramadan (bukan Sya'ban dari 1 Maret); dua keberangkatan 30 Agustus 2024 = Safar 1 dan 2.
    expect(namaGrupTanggal(['29/03/2024', '30/08/2024', '28/06/2024', '30/08/2024', 'x'])).toEqual(['Grup Ramadan', 'Grup Safar 1', 'Grup Dzulhijjah', 'Grup Safar 2', ''])
  })

  it('Excel: sheet bank berwarna per keberangkatan, kotak di kanan, tanda TIDAK CUKUP, rekap', () => {
    const jt = 1_000_000
    const trx = beriId([t('02/01/2025', 40 * jt), t('05/01/2025', 22.85 * jt, 'BSI 2222'), t('06/01/2025', 10 * jt), t('01/02/2025', 5 * jt), t('20/03/2025', 1 * jt)])
    const hasil = gabungKeberangkatan(trx, [{ tgl: '20/01/2025', pax: 2 }, { tgl: '10/02/2025', pax: 3 }], { hargaAwal: 32 * jt, langkah: 0.5 * jt, hargaMin: 31 * jt })
    expect(warnaKeberangkatan(hasil).size).toBe(2)
    const lembar = lembarGabung(hasil, trx, { hargaAwal: 32 * jt, langkah: 0.5 * jt, hargaMin: 31 * jt })
    expect(lembar.map(l => l.nama)).toEqual(['Pendapatan BRI 1111', 'Pendapatan BSI 2222', 'Rekap', 'Info', 'Data invoice'])
    const bri = lembar[0].baris
    // Baris 3 (transaksi 2 Jan) diwarnai keberangkatan pertama, transaksi 20 Mar tidak dipakai (tanpa warna).
    expect(bri[2][2]).toMatchObject({ v: 40 * jt })
    expect(bri[2][2].s).not.toBe(bri[3][2].s)
    expect(bri.find(r => r[0] === 'TOTAL' || r[0]?.v === 'TOTAL')).toBeTruthy()
    const teks = JSON.stringify(bri)
    expect(teks).toContain('20 Januari 2025')
    expect(teks).toContain('"diskon"')
    expect(teks).toContain(`"v":"TIDAK CUKUP","s":${GAYA_TANDA}`)
    expect(lembar[2].baris.length).toBe(4)
    expect(xlsxDariLembar(lembar).length).toBeGreaterThan(1000)
  })

  it('Excel hasil bisa dimuat lagi jadi invoice (sheet Data invoice), sama dengan invoice dari penggabungan', async () => {
    const jt = 1_000_000
    const trx = beriId([t('02/01/2025', 40 * jt), t('05/01/2025', 22.85 * jt, 'BSI 2222'), t('06/01/2025', 10 * jt), t('01/02/2025', 5 * jt), t('20/03/2025', 1 * jt)])
    const hasil = gabungKeberangkatan(trx, [{ tgl: '20/01/2025', pax: 2 }, { tgl: '10/02/2025', pax: 3 }], { hargaAwal: 32 * jt, langkah: 0.5 * jt, hargaMin: 31 * jt })
    const asli = invoiceGabung(hasil)
    expect(asli.length).toBeGreaterThan(0)
    expect(asli[0]).toMatchObject({ kepada: 'Grup Rajab', tanggal: '2025-01-20', uraian: 'Paket Umrah 20 Januari 2025' })
    const sheets = await bacaSemua(Buffer.from(xlsxDariLembar(lembarGabung(hasil, trx, { hargaAwal: 32 * jt, langkah: 0.5 * jt, hargaMin: 31 * jt }))))
    expect(invoiceDariExcel(sheets)).toEqual(asli)
    expect(invoiceDariExcel(sheets.filter(x => x.sheet !== 'Data invoice'))).toBe(null)
  })

  it('Excel hasil versi lama (tanpa Data invoice): invoice dibaca dari warna sel nominal', () => {
    const jt = 1_000_000
    const trx = beriId([t('02/01/2025', 40 * jt), t('05/01/2025', 22.85 * jt, 'BSI 2222'), t('06/01/2025', 10 * jt), t('01/02/2025', 50 * jt), t('03/02/2025', 45 * jt, 'BSI 2222'), t('20/03/2025', 1 * jt)])
    const hasil = gabungKeberangkatan(trx, [{ tgl: '20/01/2025', pax: 2 }, { tgl: '10/02/2025', pax: 3 }], { hargaAwal: 32 * jt, langkah: 0.5 * jt, hargaMin: 25 * jt })
    const lama = lembarGabung(hasil, trx, { hargaAwal: 32 * jt, langkah: 0.5 * jt, hargaMin: 25 * jt }).filter(l => l.nama !== 'Data invoice')
    const urut = list => list.map(i => ({ ...i, bayar: [...i.bayar].sort((a, b) => a.tanggal.localeCompare(b.tanggal) || a.ket.localeCompare(b.ket)) }))
    const baca = invoiceDariExcelWarna(bacaXlsxBerwarna(xlsxDariLembar(lama)))
    expect(baca.length).toBeGreaterThan(0)
    expect(urut(baca)).toEqual(urut(invoiceGabung(hasil)))
    expect(invoiceDariExcelWarna([{ sheet: 'Lain', data: [] }])).toBe(null)
  })

  it('kroscek invoice ke rekening koran: tanggal, bank (tanpa nomor rekening), nominal; satu transaksi sekali pakai', () => {
    const trx = [t('02/01/2025', 40_000_000), t('02/01/2025', 10_000_000, 'BSI 2222'), t('03/01/2025', 5_000_000)]
    const inv = [{ kepada: 'Grup A', bayar: [{ tanggal: '2025-01-02', ket: 'BRI', nominal: '40000000' }, { tanggal: '2025-01-02', ket: 'BSI', nominal: '10.000.000' }] },
      { kepada: 'Grup B', bayar: [{ tanggal: '2025-01-02', ket: 'BRI', nominal: '40000000' }, { tanggal: '2025-01-04', ket: 'BRI', nominal: '5000000' }, { tanggal: '', ket: '', nominal: '' }] }]
    const c = cekInvoiceRekening(inv, trx)
    expect(c).toMatchObject({ cocok: 2, total: 4 })
    expect(c.beda.map(b => `${b.kepada} ${b.tanggal}`)).toEqual(['Grup B 2025-01-02', 'Grup B 2025-01-04'])
  })

  it('diskon per pax: diskon = pax x diskon per pax ditambah sisa, paling banyak dua kalinya', () => {
    const jt = 1_000_000
    // 25 pax x 30 jt = 750 jt; diskon dasar 25 x 50 rb = 1,25 jt → sasaran 748,75 jt.
    const trx = beriId([...Array(24)].map((_, i) => t(`${String(i + 1).padStart(2, '0')}/01/2025`, 30 * jt)).concat([t('25/01/2025', 28.74 * jt)]))
    const o = { hargaAwal: 30 * jt, langkah: 0.5 * jt, hargaMin: 30 * jt, hariSebelum: 7, rentangHari: 365, diskonPax: 50_000 }
    const [h] = gabungKeberangkatan(trx, [{ tgl: '20/02/2025', pax: 25 }], o)
    expect(h).toMatchObject({ status: 'cocok', harga: 30 * jt, target: 750 * jt, terkumpul: 748.74 * jt, diskon: 1_260_000 })
    expect(h.target - h.diskon).toBe(h.terkumpul)
    // Sisa melebihi diskon dasar → tidak cukup di harga ini.
    const [k] = gabungKeberangkatan(beriId([t('01/01/2025', 740 * jt)]), [{ tgl: '20/02/2025', pax: 25 }], o)
    expect(k.status).toBe('kurang')
  })

  it('keberangkatan berurutan tidak cukup: dikelompokkan, dan memilih satu mengumpulkan dananya', () => {
    const jt = 1_000_000
    const h = (tgl, status) => ({ tgl, status })
    expect(kelompokKurang([h('10/02/2025', 'kurang'), h('22/02/2025', 'kurang'), h('23/02/2025', 'kurang'), h('06/04/2025', 'cocok'), h('01/05/2025', 'kurang'), h('20/07/2025', 'kurang')]))
      .toEqual([['10/02/2025', '22/02/2025', '23/02/2025']])
    expect(kelompokKurang([h('10/02/2025', 'kurang'), h('12/02/2025', 'dilewati'), h('22/02/2025', 'kurang')])).toEqual([['10/02/2025', '22/02/2025']])
    // Dana 60 jt: tiga keberangkatan @2 pax (harga min 30 jt) masing-masing kurang; dipilih yang terakhir → cocok.
    const trx = beriId([t('02/01/2025', 20 * jt), t('20/01/2025', 20 * jt), t('10/02/2025', 20 * jt)])
    const rekap = [{ tgl: '01/02/2025', pax: 2 }, { tgl: '10/02/2025', pax: 2 }, { tgl: '20/02/2025', pax: 2 }]
    const o = { hargaAwal: 30 * jt, langkah: 0.5 * jt, hargaMin: 30 * jt, hariSebelum: 7, rentangHari: 365, diskonPax: 0 }
    expect(gabungKeberangkatan(trx, rekap, o).map(x => x.status)).toEqual(['kurang', 'kurang', 'kurang'])
    const tg = rekap.map(k => k.tgl)
    expect(cobaPilih(trx, rekap, o, tg, '20/02/2025')).toMatchObject({ status: 'cocok', harga: 30 * jt, cocok: 1 })
    expect(cobaPilih(trx, rekap, o, tg, '01/02/2025')).toMatchObject({ status: 'kurang', cocok: 0 })
  })

  it('satu nama satu keberangkatan: sapaan/keterangan diabaikan, nama tidak terpecah, baris dikelompokkan per nama', () => {
    const k = kunciKanon(), n = (nama, id = 1) => k({ id, nama })
    expect(n('IBU RUSNA WATI PELUNASAN JAMAAH')).toBe(n('Rusna Wati'))
    expect(n('RUTE TERANG SAFARIND')).toBe(n('Rute Terang Safarindo PT DP Oman'))
    expect(n('PENYETOR AN HERMI')).toBe(n('BPK HERMI'))
    expect(n('(tanpa nama)', 1)).not.toBe(n('(tanpa nama)', 2))
    const jt = 1_000_000
    const r = (id, tgl, nominal, nama) => ({ id, tgl, nominal, nama, bank: 'BRI 1111' })
    // Ani juga transfer sesudah batas Januari; Januari butuh dana Ani, jadi seluruh Ani di Januari dan transfer Ani
    // berikutnya tidak dipakai Februari.
    const trx = [r(1, '02/01/2025', 15 * jt, 'Ani'), r(2, '03/01/2025', 10 * jt, 'Budi'), r(3, '04/01/2025', 5 * jt, 'IBU ANI'), r(4, '05/02/2025', 15 * jt, 'Ani'), r(5, '01/02/2025', 30 * jt, 'Cici')]
    const rekap = [{ tgl: '20/01/2025', pax: 1 }, { tgl: '20/02/2025', pax: 1 }]
    const o = { hargaAwal: 30 * jt, langkah: jt, hargaMin: 30 * jt, hariSebelum: 7, diskonPax: 0 }
    const [jan, feb] = gabungKeberangkatan(trx, rekap, o)
    expect(jan.status).toBe('cocok')
    expect(jan.rows.map(x => x.id)).toEqual([1, 3, 2])
    expect(feb.rows.map(x => x.id)).toEqual([5])
    // Bila dimatikan, transfer Ani sesudah batas boleh dipakai keberangkatan lain.
    const [, feb2] = gabungKeberangkatan(trx, [{ tgl: '20/01/2025', pax: 1 }, { tgl: '20/02/2025', pax: 1.5 }], { ...o, satuNama: 0 })
    expect(feb2.rows.map(x => x.id).sort()).toEqual([4, 5])
    // Total nama di atas batas (agen): boleh terpecah, transfer Ani berikutnya dipakai Februari.
    const [, feb3] = gabungKeberangkatan(trx, [{ tgl: '20/01/2025', pax: 1 }, { tgl: '20/02/2025', pax: 1.5 }], { ...o, batasNama: 30 * jt })
    expect(feb3.rows.map(x => x.id).sort()).toEqual([4, 5])
    expect(GABUNG.batasNama).toBe(105_000_000)
  })
})

describe('versi 1: nama berulang didahulukan (data fiktif)', () => {
  it('nama dengan transaksi berulang dipakai utuh lebih dulu daripada nama satu transaksi', async () => {
    const { gabungKeberangkatan, GABUNG } = await import('../penggabungan.js')
    const t = (id, tgl, nominal, nama) => ({ id, tgl, nominal, nama, ket: nama, bank: 'BCA' })
    const trx = [t(0, '05/01/2025', 30_000_000, 'Fiktif A'), t(1, '06/01/2025', 30_000_000, 'Fiktif A'), t(2, '07/01/2025', 30_000_000, 'Fiktif A'),
      t(3, '02/01/2025', 30_000_000, 'Fiktif B'), t(4, '03/01/2025', 30_000_000, 'Fiktif C'), t(5, '04/01/2025', 30_000_000, 'Fiktif D')]
    const [h] = gabungKeberangkatan(trx, [{ tgl: '20/02/2025', pax: 3 }], { ...GABUNG, hargaAwal: 30_000_000, hargaMin: 30_000_000, diskonPax: 0, batasNama: 0 })
    expect(h.status).toBe('cocok')
    expect(h.rows.map(r => r.nama)).toEqual(['Fiktif A', 'Fiktif A', 'Fiktif A'])
  })
})

describe('versi 1: transaksi keberangkatan berikutnya sesudah yang sebelumnya (data fiktif)', () => {
  it('keberangkatan kedua tidak memakai transaksi yang lebih awal dari transaksi terakhir keberangkatan pertama', async () => {
    const { gabungKeberangkatan, GABUNG } = await import('../penggabungan.js')
    const t = (id, tgl, nominal, nama) => ({ id, tgl, nominal, nama, ket: nama, bank: 'BCA' })
    const trx = [t(0, '02/01/2025', 30_000_000, 'Fiktif A'), t(1, '20/01/2025', 30_000_000, 'Fiktif B'),
      t(2, '10/01/2025', 30_000_000, 'Fiktif C'), t(3, '01/03/2025', 30_000_000, 'Fiktif D'), t(4, '02/03/2025', 30_000_000, 'Fiktif E')]
    const opsi = { ...GABUNG, hargaAwal: 30_000_000, hargaMin: 30_000_000, diskonPax: 0, batasNama: 0 }
    const [a, b] = gabungKeberangkatan(trx, [{ tgl: '01/02/2025', pax: 2 }, { tgl: '01/04/2025', pax: 2 }], opsi)
    const akhirA = Math.max(...a.rows.map(r => Number(r.tgl.split('/').reverse().join(''))))
    expect(b.status).toBe('cocok')
    expect(b.rows.every(r => Number(r.tgl.split('/').reverse().join('')) > akhirA)).toBe(true)
  })
})

describe('versi 1: HPP per keberangkatan (data fiktif)', () => {
  it('HPP dicari sesuai aturan per pax, nama yang sama dengan pendapatan didahulukan', async () => {
    const { gabungKeberangkatan, cocokkanHpp, lembarGabung, GABUNG, PAX } = await import('../penggabungan.js')
    const t = (id, tgl, nominal, nama) => ({ id, tgl, nominal, nama, ket: nama, bank: 'BCA' })
    const P = [t(0, '05/01/2025', 150_000_000, 'Fiktif Jamaah'), t(1, '06/01/2025', 150_000_000, 'Fiktif Jamaah')]
    const H = [t(0, '03/01/2025', 280_000_000, 'Fiktif Lain'), t(1, '08/01/2025', 140_000_000, 'Fiktif Jamaah'), t(2, '09/01/2025', 140_000_000, 'Fiktif Jamaah')]
    const o = { ...GABUNG, hargaAwal: 30_000_000, hargaMin: 30_000_000, diskonPax: 0, batasNama: 0 }
    const [h] = cocokkanHpp(gabungKeberangkatan(P, [{ tgl: '20/02/2025', pax: 10 }], o), H, { ...PAX, rentangHari: 365, hariSebelum: 7 })
    expect(h.status).toBe('cocok')
    expect(h.hpp.status).toBe('cocok')
    expect(h.hpp.rows.map(r => r.nama)).toEqual(['Fiktif Jamaah', 'Fiktif Jamaah'])
    expect(h.hpp.perPax).toBe(28_000_000)
    const L = lembarGabung([h], P, { ...o, hpp: H })
    expect(L.map(x => x.nama)).toContain('HPP BCA')
    expect(L.find(x => x.nama === 'Rekap').baris[0].map(c => c.v)).toContain('HPP/pax')
  })
  it('pendapatan per pax terlalu rendah: HPP yang memungkinkan tetap dipakai dengan keterangan', async () => {
    const { cocokkanHpp, keteranganHpp, PAX } = await import('../penggabungan.js')
    const t = (tgl, nominal) => ({ tgl, nominal, nama: 'Fiktif', ket: 'Fiktif', bank: 'BCA' })
    const h = { tgl: '20/02/2025', pax: 10, status: 'cocok', terkumpul: 288_000_000, rows: [] }
    cocokkanHpp([h], [t('01/01/2025', 260_000_000)], { ...PAX, rentangHari: 365, hariSebelum: 7 })
    expect(h.hpp.status).toBe('longgar')
    expect(h.hpp.total).toBe(260_000_000)
    expect(keteranganHpp(h)).toMatch(/HPP\/pax di bawah/)
    const k = { tgl: '20/02/2025', pax: 10, status: 'cocok', terkumpul: 288_000_000, rows: [] }
    cocokkanHpp([k], [t('01/01/2025', 400_000_000)], { ...PAX, rentangHari: 365, hariSebelum: 7 })
    expect(k.hpp.status).toBe('kurang')
  })
})

describe('saranJamaah', () => {
  it('dana periode sesudah batas keberangkatan sebelumnya, minimal di harga tertinggi, maksimal di harga terendah', async () => {
    const { saranJamaah } = await import('../penggabungan.js')
    const trx = [{ tgl: '01/01/2025', nominal: 300e6 }, { tgl: '20/01/2025', nominal: 40e6 }, { tgl: '10/02/2025', nominal: 170e6 }, { tgl: '27/02/2025', nominal: 99e6 }]
    const rekap = [{ tgl: '01/03/2025', pax: 5, pakai: true }, { tgl: '01/02/2025', pax: 10, pakai: true }, { tgl: '', pax: 3, pakai: true }]
    const s = saranJamaah(trx, rekap, { hargaAwal: 35e6, hargaMin: 29e6, hariSebelum: 7, rentangHari: 365 })
    // 1 Feb: dana s.d. 25 Jan = 340 jt; 1 Mar: sesudah 25 Jan s.d. 22 Feb = 170 jt (27 Feb terlalu dekat).
    expect(s[1]).toMatchObject({ dana: 340e6, min: 9, maks: 11, sampai: '25/01/2025' })
    expect(s[0]).toMatchObject({ dana: 170e6, min: 4, maks: 5, dari: '26/01/2025', sampai: '22/02/2025' })
    expect(s[2]).toBe(null)
  })
})

describe('paxCocok dan transfer rekening sendiri', () => {
  it('hanya jumlah jamaah yang benar-benar cocok, ditulis sebagai rentang', async () => {
    const { paxCocok, saranJamaah, teksRentang } = await import('../penggabungan.js')
    const trx = [{ id: 1, tgl: '05/01/2025', nominal: 70e6, nama: 'Budi Santoso' }, { id: 2, tgl: '06/01/2025', nominal: 35e6, nama: 'Siti Aminah' }]
    const rekap = [{ tgl: '01/02/2025', pax: 9, pakai: true }]
    const o = { hargaAwal: 35e6, hargaMin: 35e6, hariSebelum: 7, diskonPax: 0, satuNama: 1, batasNama: 0 }
    expect(paxCocok(trx, rekap, o, 0, saranJamaah(trx, rekap, o)[0])).toEqual([1, 2, 3])
    expect(teksRentang([1, 2, 3, 6, 8, 9])).toBe('1–3, 6, 8–9')
  })
  it('transfer ke Koperasi Jasa Amphuri dibuang sebagai haji', async () => {
    const { alasanBuang } = await import('../rekeningKoran.js')
    const t = { tgl: '19/04/2024', ket: 'MCM InhouseTrf KE KOPERASI JASA AMPHURI BANGKIT MELAYAN Transfer Fee', nominal: 3_179_098_500, arah: 'D' }
    expect(alasanBuang(t, {})).toBe('haji')
    expect(trxDariExcel([{ sheet: 'HPP BSI', data: [['Tanggal', 'Remark', 'Debit', 'Nama'], ['19/04/2024', t.ket, t.nominal, 'KOPERASI JASA AMPHURI BANGKIT MELAYAN']] }], 'hpp')).toEqual([])
  })
  it('transfer dari dan ke rekening PT sendiri dibuang seperti pindah buku', async () => {
    const { alasanBuang, cocokNamaPt, saringSampling } = await import('../rekeningKoran.js')
    const o = { namaPt: 'PT Adam Internasional Tur Dan Travel', dari: '2024-01-01', sampai: '2024-12-31' }
    const t = { tgl: '19/04/2024', ket: 'MCM InhouseTrf DARI ADAM INTERNASIONAL TUR DAN TRAVEL Transfer Fee', nominal: 2_683_725_000, arah: 'K' }
    expect(cocokNamaPt(o.namaPt)('ADAM INTERNASIONAL TUR DAN TRA')).toBe(true)
    expect(alasanBuang(t, o)).toBe('transfer rekening sendiri')
    expect(saringSampling([t], o)).toEqual([])
    expect(alasanBuang({ ...t, arah: 'D', ket: 'MCM InhouseTrf KE ADAM INTERNASIONAL TUR DAN TRAVEL' }, o)).toBe('transfer rekening sendiri')
    expect(saringSampling([{ ...t, ket: 'MCM InhouseTrf DARI SITI MAEMUNAH' }], o)[0].sendiri).toBe(undefined)
  })
  it('transfer rekening sendiri hanya cadangan keberangkatan, dengan catatan', async () => {
    const { gabungKeberangkatan, keteranganStatus } = await import('../penggabungan.js')
    const o = { hargaAwal: 35e6, hargaMin: 35e6, hariSebelum: 7, diskonPax: 0, satuNama: 1, batasNama: 0 }
    const trx = [{ id: 1, tgl: '05/01/2025', nominal: 35e6, nama: 'Budi Santoso' }, { id: 2, tgl: '06/01/2025', nominal: 35e6, nama: 'PT CONTOH', sendiri: true }]
    const [satu] = gabungKeberangkatan(trx, [{ tgl: '01/02/2025', pax: 1 }], o)
    expect(satu).toMatchObject({ status: 'cocok', catatan: '' })
    expect(satu.rows.map(r => r.id)).toEqual([1])
    const [dua] = gabungKeberangkatan(trx, [{ tgl: '01/02/2025', pax: 2 }], o)
    expect(dua.status).toBe('cocok')
    expect(keteranganStatus(dua)).toMatch(/Catatan: memakai 1 transfer dari rekening PT sendiri/)
  })
})

describe('rekapBulanan', () => {
  it('dua per bulan berselang; awal tidak cukup jadi satu di akhir; bulan tanpa dana dilewati', async () => {
    const { rekapBulanan } = await import('../penggabungan.js')
    const o = { hargaAwal: 35e6, hargaMin: 35e6, hariSebelum: 5, diskonPax: 0, satuNama: 1, batasNama: 0 }
    const trx = [
      { id: 1, tgl: '01/01/2025', nominal: 35e6, nama: 'A' }, { id: 2, tgl: '20/01/2025', nominal: 70e6, nama: 'B' },
      { id: 3, tgl: '05/03/2025', nominal: 35e6, nama: 'C' }, { id: 4, tgl: '20/03/2025', nominal: 35e6, nama: 'D' },
    ]
    // Jan: awal 06/01 (dana A) + akhir 31/01 (B). Feb: tanpa dana, dilewati. Mar: pola pertengahan 17/03 (C) + akhir 31/03 (D).
    expect(rekapBulanan(trx, o)).toEqual([
      { tgl: '06/01/2025', pax: 1, pakai: true }, { tgl: '31/01/2025', pax: 2, pakai: true },
      { tgl: '17/03/2025', pax: 1, pakai: true }, { tgl: '31/03/2025', pax: 1, pakai: true },
    ])
  })
})

describe('saranPaxSusun', () => {
  it('pax yang punya pendapatan dan HPP pas dari transaksi sebelum bulannya, pax hasil susun selalu termasuk', async () => {
    const { saranPaxSusun, PAX } = await import('../penggabungan.js')
    const o = { ...PAX, paxMin: 1, paxMaks: 5, hargaMin: 30e6, hargaMaks: 30e6, hppMin: 28e6, hppMaks: 28e6, selisih: 2e6, selisihMaks: 2e6 }
    const P = [{ id: 1, tgl: '05/01/2025', nominal: 30e6, nama: 'A' }, { id: 2, tgl: '06/01/2025', nominal: 60e6, nama: 'B' }, { id: 3, tgl: '10/02/2025', nominal: 30e6, nama: 'C' }]
    const H = [{ id: 1, tgl: '07/01/2025', nominal: 28e6, nama: 'V' }, { id: 2, tgl: '08/01/2025', nominal: 56e6, nama: 'W' }]
    const k = { bulan: 2025 * 12 + 1, pax: 3, pendapatan: [P[0], P[1]], hpp: H }
    const [s] = saranPaxSusun(P, H, [k], o)
    // Februari: pendapatan Januari 30+60 (C dibayar Februari, tidak boleh), HPP 28+56: 1, 2, 3 pax.
    expect(s.bisa).toEqual([1, 2, 3])
    expect(s.danaP).toBe(90e6)
  })
})

describe('susunNamaSama', () => {
  const o = { paxMin: 1, paxMaks: 45, hargaMin: 30e6, hargaMaks: 30e6, kelipatanHarga: 500_000, hppMin: 28e6, hppMaks: 28e6, kelipatanHpp: 50_000, selisih: 2e6, selisihMaks: 2e6 }
  it('satu mutasi HPP nama itu, pendapatan nama itu sesudahnya (HPP dulu)', async () => {
    const { susunNamaSama } = await import('../penggabungan.js')
    const H = [{ id: 1, tgl: '10/01/2025', nominal: 56e6, nama: 'BUDI SANTOSO' }]
    const P = [{ id: 1, tgl: '05/01/2025', nominal: 60e6, nama: 'BUDI SANTOSO' }, { id: 2, tgl: '12/01/2025', nominal: 30e6, nama: 'BUDI SANTOSO' }, { id: 3, tgl: '20/01/2025', nominal: 30e6, nama: 'BUDI SANTOSO' }]
    const [k] = susunNamaSama(P, H, o)
    expect(k).toMatchObject({ pax: 2, harga: 30e6, hppPax: 28e6, nama: 'Februari 2025', catatan: '' })
    expect(k.pendapatan.map(r => r.id)).toEqual([2, 3])
  })
  it('banyak mutasi HPP: per periode bulan, HPP dikurangi dan periode diperpanjang bila pendapatan belum cukup', async () => {
    const { susunNamaSama } = await import('../penggabungan.js')
    const o10 = { ...o, paxMin: 2 }
    // HPP Januari 10 x 28 jt; pendapatan Januari hanya 30 jt (1 pax < paxMin 2), Februari 60 jt nama lain + PT sendiri.
    const H = Array.from({ length: 10 }, (_, i) => ({ id: i, tgl: `${String(i + 1).padStart(2, '0')}/01/2025`, nominal: 28e6, nama: 'FANDI AHMAD Z.Z' }))
    const P = [{ id: 1, tgl: '05/01/2025', nominal: 30e6, nama: 'FANDI AHMAD Z Z' }, { id: 2, tgl: '03/02/2025', nominal: 60e6, nama: 'PT CONTOH', sendiri: true }]
    const [k] = susunNamaSama(P, H, o10)
    // Januari saja tidak cukup (1 pax); periode Januari-Februari: pendapatan 90 jt = 3 pax, HPP dikurangi jadi 3 mutasi.
    expect(k).toMatchObject({ pax: 3, harga: 30e6, hppPax: 28e6, totalHpp: 84e6, nama: 'Maret 2025' })
    expect(k.agen).toMatch(/periode Januari 2025–Februari 2025/)
    expect(k.hpp).toHaveLength(3)
    expect(k.catatan).toMatch(/1 transfer dari rekening PT sendiri.*nama lain di periode yang sama.*HPP 3 dari 10 mutasi/)
  })
})

describe('HPP satu nama dipakai utuh (17 Des 2026)', () => {
  const o = { hargaMin: 29e6, hargaMaks: 35e6, kelipatanHarga: 500_000, hppMin: 27e6, hppMaks: 33e6, selisih: 2e6, selisihMaks: 3e6, paxMin: 1 }
  it('satukanHpp: 2–9 mutasi satu unit, tanpa nama per bulan, kode bank tidak disatukan, bukaSatuan mengembalikan barisnya', async () => {
    const { satukanHpp, bukaSatuan } = await import('../penggabungan.js')
    const H = [
      { id: 1, tgl: '02/01/2025', nominal: 10e6, nama: 'BUDI SANTOSO' }, { id: 2, tgl: '20/01/2025', nominal: 18e6, nama: 'BUDI SANTOSO' },
      { id: 3, tgl: '05/01/2025', nominal: 9e6, nama: '(tanpa nama)' }, { id: 4, tgl: '06/01/2025', nominal: 9e6, nama: '(tanpa nama)' },
      { id: 5, tgl: '07/01/2025', nominal: 9e6, nama: 'D BMRIIDJA' }, { id: 6, tgl: '08/01/2025', nominal: 9e6, nama: 'BMRIIDJA' },
    ]
    const u = satukanHpp(H)
    const budi = u.find(r => r.isi && r.isi[0].id === 1)
    expect(budi).toMatchObject({ nominal: 28e6, tgl: '20/01/2025' })
    expect(budi.isi.map(r => r.id)).toEqual([1, 2])
    // Tanpa nama di bulan yang sama satu unit; kode bank tidak digabung.
    expect(u.find(r => r.isi && r.isi[0].id === 3).isi.map(r => r.id)).toEqual([3, 4])
    expect(u.filter(r => !r.isi).map(r => r.id).sort()).toEqual([5, 6])
    expect(bukaSatuan({ keberangkatan: [{ hpp: [budi] }] }).keberangkatan[0].hpp.map(r => r.id)).toEqual([1, 2])
  })
  it('susunBlokNama: nama dengan banyak mutasi jadi blok berurutan yang masing-masing dapat pendapatan pas', async () => {
    const { susunBlokNama } = await import('../penggabungan.js')
    // 12 mutasi Jan–Des @28 jt; pendapatan 4 x 30 jt tiap akhir kuartal.
    const H = Array.from({ length: 12 }, (_, i) => ({ id: i, tgl: `10/${String(i + 1).padStart(2, '0')}/2024`, nominal: 28e6, nama: 'AGEN CONTOH' }))
    const P = [1, 2, 3].flatMap(q => Array.from({ length: 4 }, (_, j) => ({ id: q * 10 + j, tgl: `20/${String(q * 4).padStart(2, '0')}/2024`, nominal: 30e6, nama: `JAMAAH ${q}${j}` })))
    // Batas 120 jt per keberangkatan: diisi berurutan 4 bulan (112 jt) per blok.
    const b = susunBlokNama(P, H, { ...o, maksKeberangkatan: 120e6 })
    expect(b.blokNama).toHaveLength(1)
    expect(b).toHaveLength(3)
    // Berurutan dan tidak tumpang tindih: blok berikutnya mulai sesudah blok sebelumnya.
    const ids = b.map(k => k.hpp.map(r => r.id))
    expect(ids.flat()).toEqual(H.map(r => r.id))
    for (const k of b) expect(k.totalPendapatan).toBe(k.pendapatan.reduce((t, r) => t + r.nominal, 0))
    expect(b.map(k => k.pax)).toEqual([4, 4, 4])
  })
  it('susunSisaUtuh: HPP sisa dicarikan pendapatan sisa sampai bulannya, utuh', async () => {
    const { susunSisaUtuh } = await import('../penggabungan.js')
    const H = [{ id: 1, tgl: '15/03/2024', nominal: 56e6, nama: 'ANTON' }, { id: 2, tgl: '15/03/2024', nominal: 500e6, nama: 'BESAR' }]
    const P = [{ id: 1, tgl: '01/02/2024', nominal: 30e6, nama: 'X' }, { id: 2, tgl: '02/03/2024', nominal: 30e6, nama: 'Y' }, { id: 3, tgl: '02/05/2024', nominal: 30e6, nama: 'Z' }]
    const s = susunSisaUtuh(P, H, o)
    expect(s).toHaveLength(1)
    expect(s[0]).toMatchObject({ pax: 2, harga: 30e6, totalHpp: 56e6, nama: 'April 2024' })
    expect(s[0].pendapatan.map(r => r.id)).toEqual([1, 2])
  })
})

describe('pendapatan satu nama dipakai utuh (17 Des 2026)', () => {
  it('satukanPendapatan: nama sama satu unit, tanpa nama, ATMB CREDT, dan transfer PT sendiri per bulan', async () => {
    const { satukanPendapatan, bukaSatuan } = await import('../penggabungan.js')
    const P = [
      { id: 1, tgl: '23/01/2024', nominal: 250e6, nama: 'HERU SISWANTO' }, { id: 2, tgl: '29/01/2024', nominal: 481e6, nama: 'HERU SISWANTO' },
      { id: 3, tgl: '02/01/2024', nominal: 10e6, nama: '(tanpa nama)' }, { id: 4, tgl: '03/01/2024', nominal: 10e6, nama: 'ATMB CREDT' },
      { id: 5, tgl: '06/02/2024', nominal: 10e6, nama: '(tanpa nama)' }, { id: 6, tgl: '07/02/2024', nominal: 9e6, nama: 'ADAM INTERNASIONAL', sendiri: true },
      { id: 7, tgl: '08/02/2024', nominal: 9e6, nama: 'ADAM INTERNASIONAL', sendiri: true },
    ]
    const u = satukanPendapatan(P)
    const isi = u.filter(r => r.isi).map(r => r.isi.map(x => x.id).sort())
    expect(isi).toEqual(expect.arrayContaining([[1, 2], [3, 4], [6, 7]]))
    expect(isi).toHaveLength(3)
    expect(u.filter(r => !r.isi).map(r => r.id).sort()).toEqual([5])
    const heru = u.find(r => r.isi && r.isi[0].id === 1)
    expect(bukaSatuan([{ pendapatan: [heru], hpp: [] }])[0].pendapatan.map(r => r.id)).toEqual([1, 2])
  })
})

describe('nama mirip pendapatan (17 Des 2026)', () => {
  it('spasi berbeda satu nama, "BSI 10 K" seperti tanpa nama per bulan', async () => {
    const { satukanPendapatan } = await import('../penggabungan.js')
    const P = [
      { id: 1, tgl: '01/03/2024', nominal: 15e6, nama: 'DONY KHALED IR MTM' }, { id: 2, tgl: '25/08/2024', nominal: 102.5e6, nama: 'DONYKHALEDIR MTM' },
      { id: 3, tgl: '06/02/2024', nominal: 50e6, nama: 'BSI 5 K' }, { id: 4, tgl: '07/02/2024', nominal: 13.2e6, nama: 'BSI 10 K' },
    ]
    const isi = satukanPendapatan(P).filter(r => r.isi).map(r => r.isi.map(x => x.id))
    expect(isi).toEqual(expect.arrayContaining([[1, 2], [3, 4]]))
  })
})

describe('nama semu HPP seperti tanpa nama (17 Des 2026)', () => {
  it('IDR, PRMA TRANSF, kode transfer, HOUSE CHEQUE di HPP digabung per bulan; nama orang tidak', async () => {
    const { satukanHpp } = await import('../penggabungan.js')
    const H = ['IDR', 'PELUNASAN K', 'PRMA TRANSF', 'MFDT\\BNK INTERNASIONAL', '873551 Transfer Fee 202407281007664600991', 'HOUSE CHEQUE DEPOSIT D']
      .map((nama, i) => ({ id: i, tgl: `0${i + 1}/03/2024`, nominal: 1e6, nama }))
    const u = satukanHpp([...H, { id: 9, tgl: '09/03/2024', nominal: 1e6, nama: 'HIJRAH K' }])
    expect(u.find(r => r.isi).isi.map(r => r.id)).toEqual([0, 1, 2, 3, 4, 5])
    expect(u.filter(r => !r.isi).map(r => r.id)).toEqual([9])
  })
})

describe('nama tanpa spasi awalan (17 Des 2026)', () => {
  it('"FANDI AHMAD Z.Z" dan "FANDI AHMAD ZZ IDR" satu nama', async () => {
    const { satukanHpp } = await import('../penggabungan.js')
    const u = satukanHpp([{ id: 1, tgl: '01/06/2024', nominal: 5e6, nama: 'FANDI AHMAD Z.Z' }, { id: 2, tgl: '26/06/2024', nominal: 22e6, nama: 'FANDI AHMAD ZZ IDR' }])
    expect(u).toHaveLength(1)
  })
})

describe('nomor urut di depan nama (18 Des 2026)', () => {
  it('"45 SAGITA" = "SAGITA", ekor Transfer Fee dibuang', async () => {
    const { samaNama } = await import('../penggabungan.js')
    expect(samaNama({ nama: '45 SAGITA' }, { nama: 'SAGITA' })).toBe(true)
    expect(samaNama({ nama: '51 AHMAD Z.Z Transfer Fee top up nusuk' }, { nama: 'AHMAD Z.Z' })).toBe(true)
    expect(samaNama({ nama: '7 ELEVEN' }, { nama: 'ELEVEN' })).toBe(true)
  })
})

describe('nominal per pax per baris rekap', () => {
  it('baris dengan harga tetap memakai nominal itu saja; saranJamaah dan paxCocok ikut menyesuaikan', async () => {
    const { saranJamaah, paxCocok } = await import('../penggabungan.js')
    const jt = 1_000_000
    const trx = [
      { id: 1, tgl: '05/01/2025', bank: 'BRI', ket: 'A', nominal: 30 * jt },
      { id: 2, tgl: '06/01/2025', bank: 'BRI', ket: 'B', nominal: 30 * jt },
      { id: 3, tgl: '07/01/2025', bank: 'BRI', ket: 'C', nominal: 30 * jt },
      { id: 4, tgl: '01/02/2025', bank: 'BRI', ket: 'D', nominal: 35 * jt },
      { id: 5, tgl: '02/02/2025', bank: 'BRI', ket: 'E', nominal: 35 * jt },
    ]
    const o = { hargaAwal: 35 * jt, langkah: 0.5 * jt, hargaMin: 29 * jt, hariSebelum: 7, rentangHari: 365, diskonPax: 0 }
    // Baris pertama dikunci ke 30.000.000/pax (string berformat titik), baris kedua kosong (otomatis 35 jt).
    const rekap = [{ tgl: '20/01/2025', pax: 3, harga: '30.000.000', pakai: true }, { tgl: '20/02/2025', pax: 2, harga: '', pakai: true }]
    const h = gabungKeberangkatan(trx, rekap, o)
    expect(h[0]).toMatchObject({ status: 'cocok', harga: 30 * jt, terkumpul: 90 * jt })
    expect(h[1]).toMatchObject({ status: 'cocok', harga: 35 * jt, terkumpul: 70 * jt })
    // Bila dikunci ke 32 jt padahal transaksi kelipatan 30 jt (tanpa diskon), harus TIDAK CUKUP (tidak turun ke 30 jt).
    const gagal = gabungKeberangkatan(trx, [{ tgl: '20/01/2025', pax: 3, harga: 32 * jt, pakai: true }], o)
    expect(gagal[0].status).toBe('kurang')
    // saranJamaah dan paxCocok memakai nominal tetap baris itu.
    const s = saranJamaah(trx, rekap, o)
    expect(s[0]).toMatchObject({ min: 3, maks: 3 })
    expect(paxCocok(trx, rekap, o, 0, s[0])).toEqual([1, 2, 3])
  })

  it('hargaCocok menghitung rentang minimal–maksimal nominal/pax yang cocok, termasuk fallback di bawah hargaMin', async () => {
    const { hargaCocok } = await import('../penggabungan.js')
    const jt = 1_000_000
    const trx = [
      { id: 1, tgl: '05/01/2025', bank: 'BRI', ket: 'A', nominal: 30 * jt },
      { id: 2, tgl: '06/01/2025', bank: 'BRI', ket: 'B', nominal: 30 * jt },
      { id: 3, tgl: '07/01/2025', bank: 'BRI', ket: 'C', nominal: 24 * jt },
      { id: 4, tgl: '08/01/2025', bank: 'BRI', ket: 'D', nominal: 2 * jt },
    ]
    const o = { hargaAwal: 35 * jt, langkah: 1 * jt, hargaMin: 29 * jt, hariSebelum: 7, rentangHari: 365, diskonPax: 0 }
    // Untuk 2 pax: 60 jt (30+30) dan 62 jt (30+30+2) cocok di rentang 29–35 jt → [30 jt, 31 jt].
    expect(hargaCocok(trx, [{ tgl: '20/01/2025', pax: 2, pakai: true }], o, 0)).toEqual([30 * jt, 31 * jt])
    // Untuk 3 pax dengan dana 86 jt: tidak ada di 29–35 jt (min 87 jt), fallback ke bawah menemukan 20 jt (60 jt) dan 28 jt (84 jt).
    expect(hargaCocok(trx, [{ tgl: '20/01/2025', pax: 3, pakai: true }], o, 0)).toEqual([20 * jt, 28 * jt])
    // Baris nonaktif atau tanpa pax → null.
    expect(hargaCocok(trx, [{ tgl: '20/01/2025', pax: 2, pakai: false }], o, 0)).toBe(null)
    expect(hargaCocok(trx, [{ tgl: '20/01/2025', pax: 0, pakai: true }], o, 0)).toBe(null)
  })
})
