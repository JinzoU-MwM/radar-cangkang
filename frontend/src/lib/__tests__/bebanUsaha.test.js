import { describe, expect, it } from 'vitest'
import { unzipSync } from 'fflate'
import {
  FORMAT_BEBAN,
  parseBukuBesarAccurate,
  parseLabaRugiAccurate,
  parseExcelDaftarBeban,
  susunRekonsiliasi,
  deteksiJenisPos,
  deteksiMetodeBayar,
  deteksiMetodeDetail,
  rapikanNamaBank,
  gabungPerTanggal,
  saringBeban,
  xlsxDaftarBeban,
  pemakaianAwal,
  catatPemakaianFormat,
  cekBentrokKap,
  pilihFormatBelumDipakai,
  validasiBeban,
} from '../bebanUsaha.js'
import { buatPdfPos, buatPdfSisa, kemasZipBeban } from '../bebanUsahaPdf.js'
import { buatDocxPos, buatDocxSisa } from '../bebanUsahaDocx.js'

const CONTOH_GL = `
PT CONTOH WISATA
Buku Besar - Rinci
Dari 01 Jan 2025 ke 31 Dec 2025
Tanggal Sumber No. Sumber Keterangan Debit Kredit Balance
1000.01 Kas Kas/Bank 5.000.000,00 Dr
06 Jan 2025 Bukti Jurnal 1002 Bukti Jurnal 6.371.000,00 0,00 (Dr) 11.371.000,00
6203.01 Beban Gaji dan Tunjangan Beban 0,00 Dr ,00
08 Jan 2025 Bukti Jurnal 1004 Bukti Jurnal 30.000.000,00 0,00 (Dr) 30.000.000,00
28 Jan 2025 Bukti Jurnal 1019 Bukti Jurnal 10.000.000,00 0,00 (Dr) 40.000.000,00
28 Jan 2025 Bukti Jurnal 1019 Bukti Jurnal 5.000.000,00 0,00 (Dr) 45.000.000,00
15 Feb 2025 Bukti Jurnal 1030 Bukti Jurnal 55.000.000,00 0,00 (Dr) 100.000.000,00
6203.02 Beban Sewa Beban 0,00 Dr
20 Agu 2025 Bukti Jurnal 1282 Bukti Jurnal 25.000.000,00 0,00 (Dr) 25.000.000,00
6203.03 Beban Oprasional Beban 0,00 Dr
06 Jan 2025 Bukti Jurnal 1002 ongkir 2.000.000,00 0,00 (Dr) 2.000.000,00
08 Jan 2025 Bukti Jurnal 1004 Bukti Jurnal 12.000.000,00 0,00 (Dr) 14.000.000,00
31 Jan 2025 Bukti Jurnal 1021 Bukti Jurnal 6.000.000,00 0,00 (Dr) 20.000.000,00
6203.04 Beban Penyusutan Beban 0,00 Dr
31 Des 2025 Bukti Jurnal 1274 Bukti Jurnal 35.250.000,00 0,00 (Dr) 35.250.000,00
`

const CONTOH_LR = `
PT CONTOH WISATA
Laba/Rugi (Standar)
Dari 01 Jan 2025 ke 31 Dec 2025
Beban Operasi
Beban Usaha 180.250.000,00
Beban Administrasi dan Umum 180.250.000,00
Beban Gaji dan Tunjangan 100.000.000,00
Beban Sewa 25.000.000,00
Beban Operasional 20.000.000,00
Beban Penyusutan 35.250.000,00
Jumlah Beban Operasi 180.250.000,00
`

describe('bebanUsaha', () => {
  it('membaca Buku Besar Rinci & Laba Rugi Accurate dan cocok 100% di rekonsiliasi', () => {
    const gl = parseBukuBesarAccurate(CONTOH_GL)
    expect(gl.namaPt).toBe('PT CONTOH WISATA')
    expect(gl.tahun).toBe('2025')
    expect(gl.akun.map(a => a.kode)).toEqual(['6203.01', '6203.02', '6203.03', '6203.04'])
    const lr = parseLabaRugiAccurate(CONTOH_LR)
    expect(lr.pos).toHaveLength(4)
    const rek = susunRekonsiliasi(gl.akun, lr.pos)
    expect(rek.totalSelisih).toBe(0)
    expect(rek.totalBukuBesar).toBe(180_250_000)
    expect(rek.rows.every(r => r.status === 'SESUAI')).toBe(true)
  })

  it('Sewa & Penyusutan bawaannya dikosongkan (lewati), Gaji jadi slip-gaji', () => {
    expect(deteksiJenisPos('Beban Sewa')).toBe('lewati')
    expect(deteksiJenisPos('Beban Penyusutan')).toBe('lewati')
    expect(deteksiJenisPos('Beban Gaji dan Tunjangan')).toBe('slip-gaji')
    expect(deteksiJenisPos('Beban Air, listrik & Internet')).toBe('pengajuan-reimburse')
    expect(deteksiJenisPos('Beban Oprasional')).toBe('reimbursement')
  })

  it('menggabung baris bertanggal sama dan menyaring >55% berurutan dari awal tahun serta mode 100%', () => {
    const gl = parseBukuBesarAccurate(CONTOH_GL)
    const gaji = gabungPerTanggal(gl.akun[0].rows, { gabung: true, namaPos: 'Beban Gaji dan Tunjangan' })
    expect(gaji).toHaveLength(3) // 08/01 (30jt), 28/01 (15jt gabungan), 15/02 (55jt)
    expect(gaji[1].nominal).toBe(15_000_000)

    // 08/01 (30jt = 30%) + 28/01 (15jt = 45%) + 15/02 (55jt = 100%)
    const s55 = saringBeban(gaji, { mode: '55', targetPersen: 55 })
    expect(s55.terpilih.map(x => x.tgl)).toEqual(['08/01/2025', '28/01/2025', '15/02/2025'])

    // 06/01 (2jt = 10%) + 08/01 (12jt = 70% >= 55%) → berhenti, 31/01 (6jt) tidak dimasukkan
    const op = gabungPerTanggal(gl.akun[2].rows, { gabung: true, namaPos: 'Beban Oprasional' })
    const op55 = saringBeban(op, { mode: '55', targetPersen: 55 })
    expect(op55.terpilih.map(x => x.nominal)).toEqual([2_000_000, 12_000_000])
    expect(op55.sisa.map(x => x.nominal)).toEqual([6_000_000])

    const op100 = saringBeban(op, { mode: '100' })
    expect(op100.terpilih).toHaveLength(3)
    expect(op100.persenTerpilih).toBe(100)
  })

  it('membangun Excel 3 sheet dan dapat dibaca kembali oleh parseExcelDaftarBeban', () => {
    const gl = parseBukuBesarAccurate(CONTOH_GL)
    const posList = gl.akun.map(a => {
      const items = gabungPerTanggal(a.rows, { gabung: true, namaPos: a.nama })
      return { ...a, jenis: deteksiJenisPos(a.nama), ...saringBeban(items, { mode: '55' }) }
    })
    const bytes = xlsxDaftarBeban({ namaPt: 'PT CONTOH WISATA', tahun: '2025', posList })
    const files = unzipSync(bytes)
    expect(files['xl/worksheets/sheet1.xml']).toBeDefined()
    expect(files['xl/worksheets/sheet2.xml']).toBeDefined()
    expect(files['xl/worksheets/sheet3.xml']).toBeDefined()

    const parsed = parseExcelDaftarBeban([{
      nama: 'Daftar Beban',
      rows: [
        ['Tanggal', 'No. Jurnal', 'Kode Akun', 'Nama Akun', 'Keterangan', 'Jumlah (Rp)'],
        ['08/01/2025', '1004', '6203.01', 'Beban Gaji dan Tunjangan', 'Bukti Jurnal', 30_000_000],
      ],
    }])
    expect(parsed.akun).toHaveLength(1)
    expect(parsed.akun[0].rows[0].nominal).toBe(30_000_000)
  })

  it('mencatat pemakaian format per KAP, mendeteksi bentrok, dan memilih format belum terpakai', () => {
    let pem = pemakaianAwal()
    expect(FORMAT_BEBAN.length).toBeGreaterThanOrEqual(10)
    expect(cekBentrokKap(pem, 'bina-insani', 'KAP Iskandar & Roni', 'PT Baru').length).toBeGreaterThan(0)
    const aman = pilihFormatBelumDipakai(pem, 'KAP Iskandar & Roni', 'PT Baru')
    expect(cekBentrokKap(pem, aman, 'KAP Iskandar & Roni', 'PT Baru')).toHaveLength(0)
    pem = catatPemakaianFormat(pem, aman, 'PT Baru', 'KAP Iskandar & Roni')
    expect(cekBentrokKap(pem, aman, 'KAP Iskandar & Roni', 'PT Lain')).toHaveLength(1)
  })

  it('menghasilkan PDF valid untuk semua 11 format, PDF sisa, dan ZIP tanpa galat', () => {
    const pos = {
      nama: 'Beban Operasional',
      jenis: 'reimbursement',
      terpilih: [
        { id: '1', tgl: '08/01/2025', noJurnal: '1004', ket: 'Operasional', nominal: 12_000_000 },
        { id: '2', tgl: '31/01/2025', noJurnal: '1021', ket: 'ATK & Konsumsi', nominal: 6_000_000 },
      ],
    }
    const identitas = { namaPt: 'PT Contoh Wisata', kota: 'Jakarta', pemohon: 'Amalia', direktur: 'Budi' }
    for (const f of FORMAT_BEBAN) {
      const pdf = buatPdfPos(pos, { formatId: f.id, identitas })
      expect(pdf.length).toBeGreaterThan(500)
      expect(String.fromCharCode(...pdf.slice(0, 4))).toBe('%PDF')
    }
    const sisaPdf = buatPdfSisa(pos, { items: pos.terpilih.slice(1), formatId: 'bina-insani', identitas })
    expect(String.fromCharCode(...sisaPdf.slice(0, 4))).toBe('%PDF')
    const zip = kemasZipBeban({ namaPt: 'PT Contoh', berkasPdf: [{ path: '1. Operasional/Rekap.pdf', data: sisaPdf }] })
    expect(unzipSync(zip)['1. Operasional/Rekap.pdf']).toBeDefined()
  })

  it('menghasilkan berkas Word (.docx) OOXML valid untuk semua 11 format dan rekap sisa', () => {
    const pos = {
      nama: 'Beban Gaji dan Tunjangan',
      jenis: 'slip-gaji',
      terpilih: [
        { id: '1', tgl: '08/01/2025', noJurnal: '1004', ket: 'Gaji Pokok', nominal: 36_851_000 },
        { id: '2', tgl: '28/01/2025', noJurnal: '1019', ket: 'Gaji Pokok', nominal: 31_224_000 },
      ],
    }
    const identitas = { namaPt: 'PT Contoh Wisata', kota: 'Jakarta', pemohon: 'Amalia', direktur: 'Budi' }
    for (const f of FORMAT_BEBAN) {
      const docx = buatDocxPos(pos, { formatId: f.id, identitas })
      const entries = unzipSync(docx)
      expect(entries['[Content_Types].xml']).toBeDefined()
      expect(entries['word/document.xml']).toBeDefined()
      const xml = new TextDecoder().decode(entries['word/document.xml'])
      expect(xml).toContain('36.851.000')
    }
    const sisa = buatDocxSisa(pos, { items: pos.terpilih.slice(1), formatId: 'bina-insani', identitas })
    expect(unzipSync(sisa)['word/document.xml']).toBeDefined()
  })

  it('metode pembayaran mengecek rekening koran & Kas/Bank Buku Besar dan tidak asal coret', () => {
    const it1 = { id: '1', tgl: '08/01/2025', noJurnal: '1004', ket: 'Operasional', nominal: 12_000_000, rincianBaris: [{ tgl: '08/01/2025', noJurnal: '1004', nominal: 12_000_000 }] }
    const it2 = { id: '2', tgl: '10/03/2025', noJurnal: '1281', ket: 'Operasional', nominal: 446_500, rincianBaris: [{ tgl: '10/03/2025', noJurnal: '1281', nominal: 446_500 }] }
    // Tanpa rekening koran & tanpa metaKasBank → kosong (tidak asal coret)
    expect(deteksiMetodeBayar(it1)).toBe('')
    const docxPolos = new TextDecoder().decode(unzipSync(buatDocxPos({ nama: 'Operasional', jenis: 'reimbursement', terpilih: [{ ...it1, metode: '' }] }))['word/document.xml'])
    expect(docxPolos).not.toContain('<w:strike/>')

    // Cocok di rekening koran → transfer beserta nama bank
    expect(deteksiMetodeBayar(it1, { hasilRk: { beban: { rows: [{ tgl: '08/01/2025', nominal: 12_000_000 }] } } })).toBe('transfer')
    expect(deteksiMetodeDetail(it1, { hasilRk: { trx: [{ tgl: '08/01/2025', nominal: 12_000_000, arah: 'D', bank: 'Bank Mandiri' }] } }))
      .toEqual({ metode: 'transfer', bank: 'Mandiri' })
    expect(rapikanNamaBank('RK_BCA_Jan2025.pdf')).toBe('BCA')
    // Tidak ada di rekening koran yang terisi → tunai
    expect(deteksiMetodeBayar(it2, { hasilRk: { beban: { rows: [{ tgl: '08/01/2025', nominal: 12_000_000 }] } } })).toBe('tunai')
    // Dari Buku Besar Kas/Bank beserta nama bank
    const meta = { kas: ['10/03/2025|1281'], bank: ['08/01/2025|1004'], bankNama: { '08/01/2025|1004': 'BSI' } }
    expect(deteksiMetodeDetail(it1, { metaKasBank: meta })).toEqual({ metode: 'transfer', bank: 'BSI' })
    expect(deteksiMetodeBayar(it2, { metaKasBank: meta })).toBe('tunai')
  })

  it('validasiBeban tidak memberi peringatan untuk pos Sewa & Penyusutan yang dilewati', () => {
    const w = validasiBeban({
      posList: [
        { nama: 'Beban Sewa', jenis: 'lewati', terpilih: [] },
        { nama: 'Beban Penyusutan', jenis: 'lewati', terpilih: [] },
        { nama: 'Beban Gaji', jenis: 'slip-gaji', terpilih: [{ tgl: '08/01/2025', nominal: 10_000_000 }] },
      ],
      rekonsiliasi: { totalSelisih: 0 },
      identitas: { pemohon: 'Amalia', direktur: 'Budi' },
    })
    expect(w).toEqual([])
  })
})
