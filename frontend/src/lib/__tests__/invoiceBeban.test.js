import { describe, it, expect } from 'vitest'
import {
  FORMAT_INVOICE_BEBAN,
  daftarOpsiGayaPos,
  deteksiKategoriVendor,
  buatNoInvoiceVendor,
  buatSampelInvoiceKategori,
  pecahNominalKeItem,
  pecahNominalKeBanyakInvoice,
  hitungRingkasanInvoice,
  bangunInvoiceDariBeban,
  pemakaianInvAwal,
  catatPemakaianInvBeban,
  hapusPemakaianInvBeban,
  cekBentrokInvKap,
  pilihFormatInvBelumDipakai,
  acakKombinasiUnikKap,
  catatSidikJariKap,
  cekSidikJariKap,
  ekstrakKotaDariAlamat,
} from '../invoiceBeban.js'
import { buatPdfInvoiceBeban, kemasZipInvoiceBeban } from '../invoiceBebanPdf.js'

describe('invoiceBeban', () => {
  it('memiliki 24 gaya invoice vendor lintas KAP dengan id unik', () => {
    expect(FORMAT_INVOICE_BEBAN).toHaveLength(24)
    const ids = new Set(FORMAT_INVOICE_BEBAN.map(f => f.id))
    expect(ids.size).toBe(24)
  })

  it('menyediakan 20 gaya Gaji dan 16 gaya spesifik per pos lainnya', () => {
    const gajiOpsi = daftarOpsiGayaPos('gaji')
    expect(gajiOpsi).toHaveLength(20)
    expect(new Set(gajiOpsi.map(o => o.val)).size).toBe(20)
    expect(gajiOpsi.every(o => o.tipe === 'int')).toBe(true)

    const posLain = ['atk', 'cetak', 'konsumsi', 'pantry', 'maintenance', 'utilitas', 'sewa', 'dinas', 'operasional']
    for (const id of posLain) {
      const opsi = daftarOpsiGayaPos(id)
      expect(opsi).toHaveLength(16)
      expect(new Set(opsi.map(o => o.val)).size).toBe(16)
    }
  })

  it('mendeteksi kategori vendor dari nama pos beban usaha', () => {
    expect(deteksiKategoriVendor('Beban Alat Tulis Kantor')).toBe('atk')
    expect(deteksiKategoriVendor('Beban Iklan dan Promosi')).toBe('cetak')
    expect(deteksiKategoriVendor('Beban Konsumsi Rapat')).toBe('konsumsi')
    expect(deteksiKategoriVendor('Beban Rumah Tangga Kantor')).toBe('pantry')
    expect(deteksiKategoriVendor('Beban Perawatan Perlengkapan Kantor')).toBe('maintenance')
    expect(deteksiKategoriVendor('Beban Wifi dan Telepon')).toBe('utilitas')
    expect(deteksiKategoriVendor('Beban Sewa Kantor')).toBe('sewa')
    expect(deteksiKategoriVendor('Beban Perjalanan Dinas')).toBe('dinas')
    expect(deteksiKategoriVendor('Beban Lainnya')).toBe('operasional')
  })

  it('membuat nomor invoice dengan format bulan Romawi', () => {
    expect(buatNoInvoiceVendor('ERMICH', '13/01/2025', 27)).toBe('0027/ERMICH/I/2025')
    expect(buatNoInvoiceVendor('JDP', '24/07/2025', 3)).toBe('0003/JDP/VII/2025')
  })

  it('memecah target nominal ke item realistis dengan total persis sama (selisih 0)', () => {
    const kasus = [
      [1_300_000, 'atk'],
      [3_060_000, 'konsumsi'],
      [2_375_000, 'cetak'],
      [550_000, 'utilitas'],
      [45_000, 'pantry'],
      [4_850_000, 'maintenance'],
    ]
    for (const [target, kat] of kasus) {
      const items = pecahNominalKeItem(target, kat, 0)
      expect(items.length).toBeGreaterThan(0)
      const total = items.reduce((s, it) => s + it.qty * it.harga, 0)
      expect(total).toBe(target)
    }
  })

  it('menghitung ringkasan Non-PKP, PPN Exclude, PPN Include, dan Diskon', () => {
    const items = [{ qty: 2, harga: 500_000 }]
    expect(hitungRingkasanInvoice(items, { diskon: 0, modePpn: 'tanpa' })).toEqual({
      subtotal: 1_000_000, diskon: 0, dpp: 1_000_000, ppn: 0, total: 1_000_000,
    })
    expect(hitungRingkasanInvoice(items, { diskon: 100_000, modePpn: 'exclude', tarifPpn: 11 })).toEqual({
      subtotal: 1_000_000, diskon: 100_000, dpp: 900_000, ppn: 99_000, total: 999_000,
    })
    const inc = hitungRingkasanInvoice([{ qty: 1, harga: 1_110_000 }], { modePpn: 'include', tarifPpn: 11 })
    expect(inc.dpp).toBe(1_000_000)
    expect(inc.ppn).toBe(110_000)
    expect(inc.total).toBe(1_110_000)
  })

  it('membangun invoice dari posList tab Beban Usaha (lewati pos sewa/penyusutan & gaji bawaan)', () => {
    const posList = [
      { idx: 1, nama: 'Beban Gaji', jenis: 'slip-gaji', terpilih: [{ id: 'g1', tgl: '30/01/2025', nominal: 5_000_000 }], semua: [{ id: 'g1', tgl: '30/01/2025', nominal: 5_000_000 }] },
      { idx: 2, nama: 'Beban Penyusutan', jenis: 'lewati', terpilih: [{ id: 'p1', tgl: '31/12/2025', nominal: 2_000_000 }], semua: [{ id: 'p1', tgl: '31/12/2025', nominal: 2_000_000 }] },
      { idx: 3, nama: 'Beban ATK', jenis: 'reimbursement', terpilih: [{ id: 'a1', tgl: '13/01/2025', noJurnal: '1004', ket: 'Beli ATK', nominal: 1_300_000 }], semua: [{ id: 'a1', tgl: '13/01/2025', noJurnal: '1004', ket: 'Beli ATK', nominal: 1_300_000 }] },
    ]
    const hasil = bangunInvoiceDariBeban(posList)
    expect(hasil).toHaveLength(1)
    expect(hasil[0].kategori).toBe('atk')
    expect(hitungRingkasanInvoice(hasil[0].items, hasil[0]).total).toBe(1_300_000)

    const denganGaji = bangunInvoiceDariBeban(posList, { sertakanGaji: true })
    expect(denganGaji).toHaveLength(2)
  })

  it('melacak pemakaian gaya invoice per KAP dan mencegah bentrok di KAP yang sama', () => {
    let pem = pemakaianInvAwal()
    expect(cekBentrokInvKap(pem, 'faktur-klasik', 'KAP Iskandar & Roni', 'PT Baru')).toHaveLength(1)
    expect(cekBentrokInvKap(pem, 'faktur-klasik', 'KAP Iskandar & Roni', 'PT Sinar Cahaya Madinah')).toHaveLength(0)

    const rekomendasi = pilihFormatInvBelumDipakai(pem, 'KAP Iskandar & Roni', 'PT Baru')
    expect(cekBentrokInvKap(pem, rekomendasi, 'KAP Iskandar & Roni', 'PT Baru')).toHaveLength(0)

    pem = catatPemakaianInvBeban(pem, rekomendasi, 'PT Baru', 'KAP Iskandar & Roni')
    expect(cekBentrokInvKap(pem, rekomendasi, 'KAP Iskandar & Roni', 'PT Lain')).toHaveLength(1)

    pem = hapusPemakaianInvBeban(pem, rekomendasi, 'PT Baru', 'KAP Iskandar & Roni')
    expect(cekBentrokInvKap(pem, rekomendasi, 'KAP Iskandar & Roni', 'PT Lain')).toHaveLength(0)
  })

  it('menghasilkan PDF valid untuk semua 24 gaya invoice dan mengemas ZIP', () => {
    const inv = {
      posIdx: 1,
      posNama: 'Beban ATK',
      kategori: 'atk',
      tgl: '13/01/2025',
      noInvoice: '0027/ERMICH/I/2025',
      uraian: 'Pembelian ATK',
      vendor: { nama: 'PT Ermich Karya Abadi', alamat: 'Jakarta Timur', telp: '021-22084418', bank: 'BCA 123456' },
      diskon: 0,
      modePpn: 'exclude',
      tarifPpn: 11,
      lunas: true,
      items: pecahNominalKeItem(1_300_000, 'atk', 0),
    }
    const klien = { namaPt: 'PT Sinar Cahaya Madinah', alamatPt: 'Jakarta Timur', kota: 'Jakarta' }
    for (const f of FORMAT_INVOICE_BEBAN) {
      const pdf = buatPdfInvoiceBeban([inv], { formatId: f.id, klien })
      expect(pdf).toBeInstanceOf(Uint8Array)
      expect(pdf.length).toBeGreaterThan(500)
      expect(String.fromCharCode(...pdf.slice(0, 5))).toBe('%PDF-')
    }
    const zip = kemasZipInvoiceBeban({
      namaPt: klien.namaPt,
      berkasPdf: [{ path: '1. ATK/Invoice ATK.pdf', data: buatPdfInvoiceBeban([inv], { formatId: 'faktur-klasik', klien }) }],
    })
    expect(zip).toBeInstanceOf(Uint8Array)
    expect(zip[0]).toBe(0x50) // 'P'
    expect(zip[1]).toBe(0x4b) // 'K'
  })

  it('menghasilkan kombinasi unik dengan sidik jari berbeda per KAP dan anti-duplikat', () => {
    let riwayat = {}
    const k1 = acakKombinasiUnikKap({ kap: 'KAP Iskandar & Roni', tahun: '2025', riwayatSidikJari: riwayat, seed: 101 })
    expect(k1.sidikJari).toMatch(/^FP-[0-9A-F]{6}$/)
    riwayat = catatSidikJariKap(riwayat, { kap: 'KAP Iskandar & Roni', tahun: '2025', sidikJari: k1.sidikJari, pt: 'PT A', ringkas: k1.ringkas })
    expect(cekSidikJariKap(riwayat, 'KAP Iskandar & Roni', k1.sidikJari, '2025')).toHaveLength(1)

    // Seed sama pun tidak boleh menghasilkan sidik jari yang sudah tercatat
    const k2 = acakKombinasiUnikKap({ kap: 'KAP Iskandar & Roni', tahun: '2025', riwayatSidikJari: riwayat, seed: 101 })
    expect(k2.sidikJari).not.toBe(k1.sidikJari)
    expect(cekSidikJariKap(riwayat, 'KAP Iskandar & Roni', k2.sidikJari, '2025')).toHaveLength(0)
  })

  it('mengekstrak nama kota secara otomatis dari Alamat PT', () => {
    expect(ekstrakKotaDariAlamat('Jl. Raya No. 12, Kota Bekasi, Jawa Barat 17111')).toBe('Bekasi')
    expect(ekstrakKotaDariAlamat('Jl. Cibubur I No. 6, Jakarta Timur')).toBe('Jakarta Timur')
    expect(ekstrakKotaDariAlamat('Jl. Raya Rangkasbitung No. 10, Rangkasbitung, Banten')).toBe('Rangkasbitung')
    expect(ekstrakKotaDariAlamat('JL. R.T. HARDIWINANGUN RUKO BARU RABINZA BLOK C NO 289 RANGKASBITUNG LEBAK - BANTEN')).toBe('Rangkasbitung')
    expect(ekstrakKotaDariAlamat('Jl. Raya No. 5, Rangkasbitung, Kab. Lebak, Banten')).toBe('Rangkasbitung')
    expect(ekstrakKotaDariAlamat('Jl. Raya No. 5, Kab. Lebak, Banten')).toBe('Rangkasbitung')
    expect(ekstrakKotaDariAlamat('Jl. Pemda No. 1, Kab. Bogor, Jawa Barat')).toBe('Cibinong')
    expect(ekstrakKotaDariAlamat('Jl. Pajajaran No. 10, Kota Bogor, Jawa Barat')).toBe('Bogor')
    expect(ekstrakKotaDariAlamat('Jl. Raya Kuta, Kab. Badung, Bali')).toBe('Mangupura')
    expect(ekstrakKotaDariAlamat('Jl. Ahmad Yani, Kab. Karawang, Jawa Barat')).toBe('Karawang')
    expect(ekstrakKotaDariAlamat('Rangkasbitung')).toBe('Rangkasbitung')
  })

  it('seluruh 24 gaya invoice vendor punya layout berbeda dan bebas terbilang ganda', () => {
    const dec = new TextDecoder('latin1')
    const klien = { namaPt: 'PT Uji Audit', alamatPt: 'Jl. Merdeka 1, Jakarta', kota: 'Jakarta' }
    const inv = buatSampelInvoiceKategori('atk', { tahun: 2025, urut: 1 })
    const hashes = new Set()
    for (const f of FORMAT_INVOICE_BEBAN) {
      const pdf = buatPdfInvoiceBeban([{ ...inv, formatId: f.id }], {
        formatId: f.id,
        variasi: { warna: '#1e3a8a', font: 'helvetica' },
        klien,
      })
      const txt = dec.decode(pdf)
      expect(txt).not.toMatch(/rupiah rupiah|\bNaN\b|\bundefined\b/i)
      const clean = txt.replace(/\/CreationDate\s*\([^)]*\)/g, '').replace(/\/ID\s*\[[^\]]*\]/g, '')
      hashes.add(clean)
    }
    expect(hashes.size).toBe(FORMAT_INVOICE_BEBAN.length)
  })

  it('memecah transaksi ATK nominal besar menjadi beberapa invoice bertanggal sama dengan total pas', () => {
    expect(pecahNominalKeBanyakInvoice(1_500_000, 2_500_000, 1_800_000)).toEqual([1_500_000])
    const besar = pecahNominalKeBanyakInvoice(8_750_000, 2_500_000, 1_800_000)
    expect(besar.length).toBeGreaterThanOrEqual(4)
    expect(besar.every(x => x > 0 && x <= 2_500_000)).toBe(true)
    expect(besar.reduce((s, x) => s + x, 0)).toBe(8_750_000)
  })
})
