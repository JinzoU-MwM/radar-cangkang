// PDF invoice: A4 tegak, tepat satu halaman per invoice dari susunInvoice, berapa pun banyaknya note pembayaran (note
// dibagi ke beberapa kolom dan dirapatkan supaya muat). Bagian atas halaman (isian.ruangAtas mm, bawaan 40) dibiarkan
// kosong untuk kertas berkop, atau diisi gambar kop surat yang diunggah (isian.kop).
// Tema mengatur warna, tata letak mengatur susunan kepala, tabel, note, total, dan hiasan; isinya sama: judul, tanggal, nomor, tagihan ke,
// rincian, note pembayaran, sub total, diskon, total pembayaran, lalu Hormat kami.
// Dibuat di browser dengan jsPDF; tidak ada data yang dikirim ke server.
import { isiTemplat, singkatBank } from './invoiceTemplat.js'
import { GAMBAR_CONTOH as G1 } from './invoiceContoh.js'
import { GAMBAR as G2 } from './invoiceContoh2.js'
import { GAMBAR as G3 } from './invoiceContoh3.js'
import { GAMBAR as G4 } from './invoiceContoh4.js'
import { GAMBAR as G5 } from './invoiceContoh5.js'
// Fungsi gambar per nomor template (1–58); nomor tanpa fungsi memakai tata letak umum.
const GAMBAR_CONTOH = Object.assign({}, ...G1.map((f, i) => ({ [i + 1]: f })), G2, G3, G4, G5)
const W = 210, H = 297
// Tepi kiri/kanan isi; kop halaman berbingkai mempersempitnya ke dalam bingkai (lihat invoicePdf). Posisi kolom tetap
// (PAX, HARGA SATUAN) ditulis untuk tepi bawaan 18–192 mm dan digeser sebanding lewat X().
let KIRI = 18, KANAN = W - 18, LEBAR = KANAN - KIRI
const X = v => KIRI + (v - 18) * LEBAR / 174
// Batas bawah tulisan terakhir (nama di bawah Hormat kami).
const BAWAH = H - 14
// Pencatat huruf note per invoice saat susunan percobaan (lihat invoicePdf).
let CATAT = null
// Jenis huruf halaman yang sedang ditulis (template boleh memakai 'times').
let HURUF = 'helvetica'
const TINTA = [15, 27, 45], ABU = [90, 104, 124], GARIS = [205, 214, 227], PUTIH = [255, 255, 255]
// Tema: warna aksen dan latar lembut. Pilihan 'acak' memakai tema bergiliran per invoice.
export const TEMA = [
  { k: 'teal', nama: 'Teal modern', aksen: [14, 116, 144], lembut: [232, 244, 247] },
  { k: 'navy', nama: 'Biru tua', aksen: [22, 63, 120], lembut: [236, 241, 249] },
  { k: 'hijau', nama: 'Hijau', aksen: [21, 112, 74], lembut: [233, 245, 238] },
  { k: 'marun', nama: 'Marun', aksen: [128, 32, 48], lembut: [248, 236, 238] },
  { k: 'mono', nama: 'Hitam putih', aksen: [30, 30, 30], lembut: [240, 240, 240] },
  { k: 'emas', nama: 'Emas', aksen: [146, 108, 24], lembut: [249, 244, 230] },
  { k: 'ungu', nama: 'Ungu', aksen: [88, 52, 138], lembut: [242, 237, 249] },
  { k: 'oranye', nama: 'Oranye', aksen: [196, 90, 20], lembut: [252, 240, 230] },
  { k: 'tosca', nama: 'Hijau tosca', aksen: [0, 128, 118], lembut: [228, 245, 243] },
  { k: 'abu', nama: 'Abu-abu modern', aksen: [70, 84, 102], lembut: [238, 241, 245] },
  { k: 'cokelat', nama: 'Cokelat', aksen: [110, 72, 44], lembut: [246, 240, 234] },
]
// Acak dengan benih (sama di pratinjau dan unduhan; "Acak ulang" mengganti benih): tiap putaran semua pilihan dikocok,
// tanpa pilihan yang sama berturut-turut. Tanpa benih, pilihan bergiliran sesuai urutan daftar.
function acakan(benih) { let s = (Number(benih) >>> 0) || 1; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296 } }
export function urutAcak(n, i, benih) {
  const r = acakan(benih)
  let akhir = -1, p = []
  for (let b = 0; b <= Math.floor(i / n); b++) {
    p = [...Array(n).keys()]
    for (let j = n - 1; j > 0; j--) { const k = Math.floor(r() * (j + 1)); [p[j], p[k]] = [p[k], p[j]] }
    if (n > 1 && p[0] === akhir) [p[0], p[1]] = [p[1], p[0]]
    akhir = p[n - 1]
  }
  return p[i % n]
}
export const temaUntuk = (pilih, i, benih) => (pilih && typeof pilih === 'object' ? pilih
  : pilih === 'acak' ? TEMA[benih == null ? i % TEMA.length : urutAcak(TEMA.length, i, benih)] : TEMA.find(t => t.k === pilih) || TEMA[0])
// Tata letak kepala invoice. kepala: gaya kepala tabel ('garis' atau 'blok'); total: kotak total diisi warna ('isi')
// atau bergaris ('garis'). Pilihan 'acak' bergiliran per invoice.
// Selain kepala, tiap tata letak berbeda di: rincian ('garis', 'blok', 'kisi' = tabel bergaris kotak), note
// ('polos', 'zebra' = baris berselang warna, 'kotak' = berjudul pita warna dan berbingkai, 'kisi', 'renggang' = tanpa
// garis), ringkasan total ('isi', 'garis', 'kotak' = berbingkai, 'lebar' = pita total selebar halaman), tanda tangan
// ('biasa', 'garis' = garis di atas nama), dan hiasan halaman ('sisi', 'bawah', 'sudut', 'bingkai'; tidak dipakai
// bila ada kop surat).
const TATA_LAMA = [
  { k: 'klasik', nama: 'Klasik', kepala: 'garis', total: 'isi', note: 'polos', ttd: 'biasa', hiasan: '' },
  { k: 'tengah', nama: 'Judul tengah', kepala: 'blok', total: 'kotak', note: 'zebra', ttd: 'garis', hiasan: 'bingkai' },
  { k: 'pita', nama: 'Pita warna', kepala: 'blok', total: 'isi', note: 'polos', ttd: 'biasa', hiasan: 'sisi' },
  { k: 'kolom', nama: 'Dua kolom', kepala: 'garis', total: 'garis', note: 'kotak', ttd: 'garis', hiasan: '' },
  { k: 'travel', nama: 'Invoice travel (kotak tagihan dan detail)', kepala: 'blok', total: 'lebar', note: 'kotak', ttd: 'biasa', hiasan: 'bawah' },
  { k: 'faktur', nama: 'Faktur (kotak bergaris)', kepala: 'kisi', total: 'kotak', note: 'kisi', ttd: 'garis', hiasan: '' },
  { k: 'kepala', nama: 'Kepala berwarna penuh', kepala: 'blok', total: 'lebar', note: 'zebra', ttd: 'biasa', hiasan: 'sudut' },
  { k: 'minimal', nama: 'Minimalis garis tipis', kepala: 'garis', total: 'garis', note: 'renggang', ttd: 'garis', hiasan: '' },
]
// Template 1–58 diturunkan dari 58 contoh invoice pendapatan tim (16 Des 2026): warna aksen dan latar, jenis huruf,
// posisi judul, gaya tabel, note, total, tanda tangan, dan hiasan meniru tiap contoh; urutannya mengikuti contoh.
// Kolom: susunan kepala, kepala tabel, note, total, tanda tangan, posisi Hormat kami, hiasan, huruf (h/t), aksen, lembut.
const CONTOH = [
  ['klasik', 'garis', 'polos', 'garis', 'garis', 'tengah', '', 'h', [76, 82, 87], [237, 238, 238]],
  ['travel', 'kisi', 'kisi', 'kotak', 'biasa', 'tengah', '', 'h', [238, 0, 0], [229, 223, 236]],
  ['kepala', 'kisi', 'polos', 'garis', 'garis', 'kanan', 'bawah', 't', [128, 128, 128], [242, 242, 242]],
  ['minimal', 'blok', 'renggang', 'lebar', 'garis', 'tengah', 'sisi', 't', [40, 40, 40], [234, 234, 234]],
  ['kolom', 'kisi', 'kotak', 'kotak', 'biasa', 'tengah', 'sudut', 't', [192, 0, 0], [249, 230, 230]],
  ['pita', 'blok', 'zebra', 'isi', 'biasa', 'tengah', '', 'h', [22, 22, 22], [249, 249, 249]],
  ['kepala', 'kisi', 'polos', 'garis', 'garis', 'tengah', 'bingkai', 'h', [255, 0, 0], [217, 217, 217]],
  ['kolom', 'blok', 'kotak', 'lebar', 'biasa', 'tengah', '', 'h', [51, 51, 51], [242, 242, 242]],
  ['klasik', 'garis', 'polos', 'garis', 'biasa', 'tengah', 'bawah', 'h', [192, 0, 0], [249, 230, 230]],
  ['kolom', 'kisi', 'kisi', 'kotak', 'garis', 'tengah', 'bawah', 't', [0, 128, 128], [230, 242, 242]],
  ['faktur', 'garis', 'polos', 'isi', 'biasa', 'tengah', 'sisi', 't', [14, 35, 61], [231, 233, 236]],
  ['kolom', 'blok', 'renggang', 'lebar', 'garis', 'kanan', 'sudut', 'h', [0, 128, 0], [217, 217, 217]],
  ['klasik', 'kisi', 'kotak', 'kotak', 'garis', 'tengah', '', 't', [40, 40, 40], [234, 234, 234]],
  ['pita', 'blok', 'zebra', 'isi', 'biasa', 'tengah', 'bingkai', 'h', [40, 40, 40], [234, 234, 234]],
  ['kepala', 'kisi', 'kotak', 'garis', 'biasa', 'tengah', '', 'h', [47, 47, 47], [247, 247, 247]],
  ['minimal', 'kisi', 'kisi', 'garis', 'garis', 'tengah', '', 'h', [40, 40, 40], [234, 234, 234]],
  ['klasik', 'blok', 'zebra', 'isi', 'biasa', 'tengah', 'bawah', 't', [109, 109, 109], [242, 242, 242]],
  ['faktur', 'blok', 'renggang', 'isi', 'biasa', 'tengah', 'sisi', 't', [112, 86, 64], [250, 191, 143]],
  ['faktur', 'kisi', 'polos', 'garis', 'garis', 'tengah', 'sudut', 'h', [98, 98, 98], [217, 217, 217]],
  ['tengah', 'blok', 'kotak', 'lebar', 'biasa', 'tengah', '', 'h', [44, 129, 199], [234, 242, 249]],
  ['faktur', 'garis', 'polos', 'garis', 'biasa', 'tengah', 'bingkai', 't', [18, 28, 52], [231, 232, 235]],
  ['pita', 'blok', 'zebra', 'isi', 'garis', 'tengah', 'bawah', 'h', [18, 72, 74], [242, 242, 242]],
  ['kolom', 'kisi', 'kotak', 'garis', 'garis', 'kanan', '', 'h', [51, 62, 79], [221, 217, 195]],
  ['minimal', 'kisi', 'kisi', 'garis', 'biasa', 'tengah', 'bawah', 't', [48, 133, 155], [217, 217, 217]],
  ['klasik', 'kisi', 'polos', 'kotak', 'garis', 'kanan', 'sisi', 't', [68, 113, 196], [236, 241, 249]],
  ['pita', 'kisi', 'kotak', 'kotak', 'biasa', 'tengah', 'sudut', 'h', [98, 98, 98], [217, 217, 217]],
  ['faktur', 'blok', 'zebra', 'lebar', 'biasa', 'tengah', '', 'h', [13, 13, 13], [241, 241, 241]],
  ['kolom', 'kisi', 'kotak', 'garis', 'garis', 'tengah', 'bingkai', 't', [40, 40, 40], [234, 234, 234]],
  ['klasik', 'kisi', 'polos', 'kotak', 'biasa', 'tengah', '', 'h', [192, 0, 0], [249, 230, 230]],
  ['pita', 'blok', 'kotak', 'isi', 'biasa', 'tengah', '', 't', [31, 55, 100], [243, 243, 243]],
  ['faktur', 'blok', 'zebra', 'lebar', 'garis', 'tengah', 'bawah', 'h', [0, 92, 42], [241, 241, 241]],
  ['faktur', 'blok', 'zebra', 'lebar', 'biasa', 'tengah', 'sisi', 'h', [238, 0, 0], [223, 223, 223]],
  ['tengah', 'garis', 'polos', 'garis', 'biasa', 'tengah', 'sudut', 't', [112, 86, 64], [250, 191, 143]],
  ['pita', 'blok', 'kotak', 'isi', 'garis', 'tengah', 'bingkai', 'h', [107, 106, 101], [238, 236, 225]],
  ['kolom', 'blok', 'zebra', 'lebar', 'garis', 'kanan', 'bingkai', 'h', [180, 94, 5], [238, 238, 238]],
  ['faktur', 'blok', 'zebra', 'lebar', 'biasa', 'tengah', 'sudut', 'h', [238, 0, 0], [223, 223, 223]],
  ['klasik', 'kisi', 'polos', 'kotak', 'garis', 'tengah', 'bawah', 'h', [54, 95, 145], [235, 239, 244]],
  ['pita', 'blok', 'renggang', 'isi', 'biasa', 'tengah', 'bawah', 't', [192, 0, 0], [249, 230, 230]],
  ['kepala', 'kisi', 'polos', 'garis', 'biasa', 'tengah', 'sisi', 'h', [29, 61, 95], [222, 222, 222]],
  ['minimal', 'blok', 'renggang', 'lebar', 'garis', 'tengah', 'sudut', 't', [40, 40, 40], [234, 234, 234]],
  ['klasik', 'kisi', 'polos', 'kotak', 'biasa', 'tengah', 'bingkai', 't', [34, 34, 34], [233, 233, 233]],
  ['pita', 'kisi', 'kisi', 'kotak', 'biasa', 'tengah', 'bingkai', 't', [112, 91, 77], [248, 202, 172]],
  ['kepala', 'kisi', 'polos', 'garis', 'garis', 'tengah', '', 'h', [23, 54, 93], [232, 235, 239]],
  ['faktur', 'blok', 'zebra', 'lebar', 'biasa', 'tengah', 'bingkai', 'h', [68, 68, 68], [236, 236, 236]],
  ['klasik', 'kisi', 'polos', 'kotak', 'biasa', 'tengah', 'sudut', 'h', [32, 40, 68], [233, 234, 236]],
  ['faktur', 'blok', 'kotak', 'isi', 'garis', 'tengah', 'sisi', 'h', [99, 98, 88], [221, 217, 195]],
  ['tengah', 'kisi', 'polos', 'garis', 'garis', 'kanan', 'sudut', 'h', [255, 0, 0], [182, 221, 232]],
  ['minimal', 'kisi', 'kisi', 'garis', 'biasa', 'tengah', 'bingkai', 'h', [51, 51, 51], [242, 242, 242]],
  ['klasik', 'kisi', 'polos', 'garis', 'garis', 'tengah', 'bingkai', 't', [70, 84, 119], [236, 238, 241]],
  ['pita', 'blok', 'zebra', 'isi', 'biasa', 'tengah', 'sisi', 't', [255, 0, 0], [255, 230, 230]],
  ['tengah', 'garis', 'polos', 'isi', 'biasa', 'tengah', '', 't', [40, 40, 40], [234, 234, 234]],
  ['minimal', 'blok', 'kotak', 'lebar', 'garis', 'tengah', 'bawah', 'h', [40, 40, 40], [234, 234, 234]],
  ['klasik', 'blok', 'zebra', 'isi', 'biasa', 'tengah', 'sisi', 't', [127, 127, 127], [242, 242, 242]],
  ['travel', 'kisi', 'kotak', 'kotak', 'biasa', 'tengah', 'sudut', 'h', [255, 0, 0], [242, 242, 242]],
  ['faktur', 'kisi', 'kotak', 'garis', 'garis', 'tengah', '', 't', [36, 64, 97], [233, 236, 239]],
  ['minimal', 'kisi', 'kisi', 'garis', 'garis', 'kanan', 'sisi', 't', [29, 27, 17], [251, 212, 180]],
  ['klasik', 'garis', 'polos', 'garis', 'biasa', 'tengah', 'sisi', 'h', [40, 40, 40], [234, 234, 234]],
  ['pita', 'kisi', 'kisi', 'kotak', 'garis', 'kanan', '', 'h', [54, 95, 145], [197, 217, 240]],
]
// Isian tambahan yang hanya dipakai sebagian template (yang contohnya memuat isian itu). Diisi di tab Invoice; kosong =
// tidak ditulis. kode: huruf di daftar TAMBAHAN.
export const ISIAN_TAMBAHAN = [
  { k: 'termasuk', kode: 't', label: 'Harga termasuk', baris: true, contoh: 'satu per baris, mis. Tiket pesawat PP' },
  { k: 'tidakTermasuk', kode: 'n', label: 'Harga tidak termasuk', baris: true, contoh: 'satu per baris, mis. Kebutuhan pribadi' },
  { k: 'jabatan', kode: 'j', label: 'Jabatan penanda tangan', contoh: 'mis. Finance' },
  { k: 'jatuhTempo', kode: 'h', label: 'Jatuh tempo (hari)', angka: true, contoh: 'mis. 14' },
  { k: 'alamat', kode: 'a', label: 'Alamat klien', contoh: 'mis. Kota Padang' },
  { k: 'kota', kode: 'k', label: 'Kota (di samping tanggal)', contoh: 'mis. Jakarta' },
]
// Isian tambahan per nomor template, sesuai isian yang ada di contohnya (t termasuk, n tidak termasuk, j jabatan,
// h jatuh tempo, a alamat klien, k kota). Template yang tidak tercantum tidak punya isian tambahan.
const TAMBAHAN = {
  3: 'j', 4: 'tnj', 6: 't', 7: 'tnj', 8: 'tn', 9: 'tnj', 10: 'tn', 11: 'tnjh', 12: 'a', 13: 'j', 14: 't', 15: 't',
  16: 'tnak', 17: 't', 18: 'jk', 19: 'tnj', 21: 'tn', 22: 'tn', 23: 'j', 24: 'tnj', 25: 'th', 26: 'j', 27: 'j', 28: 'j',
  30: 'tk', 31: 'tna', 32: 'tn', 33: 'tj', 34: 'tj', 35: 'j', 36: 'tn', 37: 'th', 38: 'tj', 39: 'tjh', 40: 't', 41: 'j',
  42: 'tnh', 43: 'h', 44: 'j', 45: 'a', 46: 't', 48: 'jh', 49: 'tjha', 50: 'tnj', 51: 'jk', 52: 'tn', 53: 'tnja', 54: 'j',
  55: 'j', 56: 'tn', 57: 'h', 58: 'tjk',
}
const tambahanUntuk = n => ISIAN_TAMBAHAN.filter(f => (TAMBAHAN[n] || '').includes(f.kode)).map(f => f.k)
// Semua pilihan template: 1–58 dari contoh (warna sendiri), lalu 59–66 tata letak sebelumnya (warna mengikuti Tema).
// Template yang sudah dibuat ulang persis seperti contohnya (invoiceContoh.js) memakai fungsi gambar sendiri.
export const TATA = [
  ...CONTOH.map(([susun, kepala, note, total, ttd, posTtd, hiasan, h, aksen, lembut], i) => ({ k: 't' + (i + 1), susun, kepala, note, total, ttd, posTtd, hiasan, huruf: h === 't' ? 'times' : 'helvetica', warna: { aksen, lembut }, ...(GAMBAR_CONTOH[i + 1] ? { gambar: GAMBAR_CONTOH[i + 1] } : {}), tambahan: tambahanUntuk(i + 1) })),
  ...TATA_LAMA.map(t => ({ ...t, tambahan: [] })),
].map((t, i) => ({ ...t, nama: 'Template ' + (i + 1) }))
// Isian tambahan yang ditulis untuk template L: hanya yang dimiliki template itu dan tidak kosong.
export function isianTambahan(L, nilai) {
  const hasil = {}
  for (const k of L?.tambahan || []) { const v = String(nilai?.[k] ?? '').trim(); if (v) hasil[k] = v }
  return hasil
}
// Template acak dengan benih: tiap putaran semua template dipakai sekali dalam urutan acak.
export function tataUntuk(pilih, i, benih) {
  if (pilih && typeof pilih === 'object') return pilih
  if (pilih !== 'acak') return TATA.find(t => t.k === pilih) || TATA[0]
  return TATA[benih == null ? i % TATA.length : urutAcak(TATA.length, i, benih)]
}
export const rp = v => 'Rp ' + Math.round(Number(v) || 0).toLocaleString('id-ID')
// Diskon sebagai pengurang, gaya akuntansi: (Rp 1.150.000); kosong = Rp -.
export const rpDiskon = v => (Math.round(Number(v) || 0) ? `(${rp(v)})` : 'Rp -')

// Susunan note pembayaran supaya n baris muat di tinggi ruang (mm): selalu satu kolom (permintaan tim 14 Des 2026);
// jarak baris dan huruf mengisi ruang yang ada (huruf paling besar 9,5 pt, paling kecil 5,8 pt), lebih banyak dari itu
// baru dibagi 2 kolom. maksHuruf: batas huruf bersama supaya semua halaman satu dokumen berukuran sama
// (permintaan tim 16 Des 2026).
export function aturNote(n, ruang, maksHuruf = 9.5) {
  const pas = (baris, batas) => { const huruf = Math.min(maksHuruf, batas, baris * 2); return { baris: Math.min(6, baris, huruf / 1.58), huruf } }
  const r1 = (ruang - 7) / (n + 1)
  if (r1 >= 2.9) return { kolom: 1, ...pas(r1, 9.5) }
  const r2 = (ruang - 7) / (Math.ceil(n / 2) + 1)
  if (r2 >= 2.9) return { kolom: 2, ...pas(Math.min(5, r2), 8.5) }
  // Sangat banyak baris: 2 kolom dengan baris dirapatkan sesuai ruang.
  const baris2 = Math.max(0.3, (ruang - 7) / (Math.ceil(n / 2) + 1))
  return { kolom: 2, baris: baris2, huruf: Math.max(2.5, Math.min(4, baris2 * 2)) }
}

// Note pembayaran di PDF: transfer bertanggal sama digabung jadi satu baris berisi totalnya, urutan tetap sesuai
// kemunculan pertama. Bank yang berbeda pada tanggal yang sama ditulis berurutan ("BRI, BSI").
export function gabungNote(bayar) {
  const per = new Map()
  for (const b of bayar) {
    const g = per.get(b.tanggal)
    if (!g) { per.set(b.tanggal, { tanggal: b.tanggal, bank: b.bank || '', nominal: b.nominal }); continue }
    g.nominal += b.nominal
    if (b.bank && !g.bank.split(', ').includes(b.bank)) g.bank = g.bank ? `${g.bank}, ${b.bank}` : b.bank
  }
  return [...per.values()]
}

// isian: { judul, hormat, ruangAtas, tema, tata, kop: { data (data URL PNG/JPEG), w, h (piksel), mode ('pita' atau
// 'halaman'), bawah (mm, kop halaman) } | null }.
export function invoicePdf(daftar, { isian = {} } = {}, jsPDF) {
  // Tema unggahan: contoh invoice jadi latar satu halaman A4, isian per invoice ditulis di tempat isian contoh. Tema
  // bertanda halaman: 'contoh' (tema bawaan PT Adam, 612 x 866 pt) memakai ukuran kertas contohnya, bukan A4.
  const t = isian.templat
  const kertas = t?.halaman === 'contoh' && t.w > 0 && t.h > 0 ? [t.w * 25.4 / 72, t.h * 25.4 / 72] : 'a4'
  const doc = new jsPDF({ unit: 'mm', format: kertas, orientation: 'portrait' })
  if (t) {
    const [pw, ph] = kertas === 'a4' ? [W, H] : kertas
    // Huruf contoh (mis. Bahnschrift di contoh PT Adam) disematkan bila berkasnya tersedia (isian.huruf: { nama, data
    // base64 TTF }, diambil dari komputer pengguna); tanpa itu Helvetica.
    let huruf = 'helvetica'
    if (t.huruf && isian.huruf?.nama === t.huruf && isian.huruf.data) {
      try { doc.addFileToVFS('templat.ttf', isian.huruf.data); doc.addFont('templat.ttf', 'templat', 'normal'); huruf = 'templat' } catch { huruf = 'helvetica' }
    }
    daftar.forEach((inv, i) => { if (i) doc.addPage(); halamanTemplat(doc, inv, t, isian.maksHuruf, isian.tambahan, pw, ph, huruf, { rinci: !!isian.bayarRinci, rekap: !!t.rekap }) })
    return doc
  }
  // Ukuran huruf note pembayaran disamakan di semua halaman: susun sekali tanpa disimpan untuk mencatat huruf
  // tiap invoice, lalu semua memakai yang terkecil.
  if (isian.maksHuruf == null && daftar.length > 1) {
    CATAT = []
    try { invoicePdf(daftar, { isian: { ...isian, maksHuruf: 9.5 } }, jsPDF) } finally { const c = CATAT; CATAT = null; if (c.length) isian = { ...isian, maksHuruf: Math.min(8.5, Math.max(7, Math.min(...c))) } }
  }
  const atas = Math.min(150, Math.max(10, Number(isian.ruangAtas) || 40))
  // Kop halaman berbingkai: isi di dalam bingkai (kiri/kanan mm dari bacaKop).
  const bingkai = isian.kop?.mode === 'halaman' && isian.kop.kiri > 0 && isian.kop.kanan > isian.kop.kiri + 120
  KIRI = bingkai ? isian.kop.kiri : 18; KANAN = bingkai ? isian.kop.kanan : W - 18; LEBAR = KANAN - KIRI
  daftar.forEach((inv, i) => {
    if (i) doc.addPage()
    kopSurat(doc, isian.kop, atas)
    const bawah = isian.kop?.mode === 'halaman' && isian.kop.bawah ? Math.min(BAWAH, isian.kop.bawah) : BAWAH
    const L = tataUntuk(isian.tata, i, isian.benih)
    if (L.gambar) L.gambar(doc, inv, { ...isian, tambahan: isianTambahan(L, isian.tambahan) }, atas, bawah, { kiri: KIRI, kanan: KANAN, maksHuruf: isian.maksHuruf, catat: h => CATAT?.push(h) })
    else halaman(doc, inv, isian, atas, temaUntuk(isian.tema, i, isian.benih), L, bawah)
  })
  return doc
}

// templat: { data (gambar contoh yang isiannya sudah dihapus), w, h (ukuran halaman contoh, pt), bidang (petaTemplat,
// boleh berisi tebal dan warna [r,g,b] hasil membaca gambar), mutasi (areaMutasi, pt) }. Halaman contoh yang bukan A4
// direntangkan ke halaman pw x ph mm (bawaan A4). Note pembayaran ditulis sebagai "Rekap Pembayaran" di ruang mutasi.
function halamanTemplat(doc, inv, t, maksHuruf, tambahan, pw = W, ph = H, huruf = 'helvetica', opsi = {}) {
  HURUF = huruf
  doc.addImage(t.data, /^data:image\/png/.test(t.data) ? 'PNG' : 'JPEG', 0, 0, pw, ph)
  const sx = pw / t.w, sy = ph / t.h
  for (const f of t.bidang || []) {
    const teks = isiTemplat(f, inv, tambahan, opsi)
    if (!teks) continue
    // Huruf contoh yang disematkan hanya punya satu ketebalan.
    doc.setFont(HURUF, HURUF === 'templat' ? 'normal' : f.tebal ? 'bold' : 'normal')
    doc.setTextColor(...(f.warna || [0, 0, 0]))
    let pt = f.size * sy * 72 / 25.4
    doc.setFontSize(pt)
    let isi = teks, w = doc.getTextWidth(isi)
    // Batas sel diketahui (f.kanan untuk rata kiri, lihat tepiKanan; f.kiri untuk rata kanan, tema bawaan PT Adam): ukuran
    // huruf tetap seperti contoh, dan baru dikecilkan bila teks melewati garis sel (paling kecil setengahnya, sisanya
    // dipotong dengan "…"); isian satu-dua huruf (tanda "-", nomor baris) tidak pernah dikecilkan. Tema lain (tanpa t.sel): ukuran mengikuti lebar teks contoh seperti sebelumnya.
    const sel = f.rata === 'kanan' ? (f.kiri != null ? (f.x1 - f.kiri) * sx - 1.2 : null) : f.kanan ? (f.kanan - f.x0) * sx - 1.2 : null
    if (sel == null || !t.sel) {
      // Huruf contoh (mis. Calibri) lebih ramping dari Helvetica: ukuran disesuaikan supaya teks contoh selebar aslinya.
      const lebar = (f.x1 - f.x0) * sx, asli = doc.getTextWidth(f.str)
      // Isian satu-dua huruf (mis. nomor baris "1") tidak dikecilkan: lebar contohnya terlalu sempit untuk dibandingkan.
      if (asli > lebar && asli > 0 && f.str.length > 2) { pt *= lebar / asli; doc.setFontSize(pt); w = doc.getTextWidth(isi) }
      // Teks yang jauh lebih panjang dari isian contoh dikecilkan supaya tidak menabrak kolom sebelahnya.
      const maks = Math.min(sel ?? Infinity, f.kunci === 'kepada' ? lebar * 3 : f.kunci === 'uraian' ? lebar * 1.3 : f.kunci === 'bayarKet' && sel != null ? sel : lebar * 1.2)
      if (w > maks && w > 0) { pt = Math.max(pt * (sel != null ? 0.5 : 0.6), pt * maks * 0.99 / w); doc.setFontSize(pt); w = doc.getTextWidth(isi) }
    } else if (w > sel && w > 0 && isi.length > 2) { pt = Math.max(pt * 0.5, pt * sel * 0.99 / w); doc.setFontSize(pt); w = doc.getTextWidth(isi) }
    if (sel != null && isi.length > 2) while (w > sel + 0.05 && isi.length > 1) { isi = isi.slice(0, -2) + '…'; w = doc.getTextWidth(isi) }
    const y = f.y * sy
    if (f.rata === 'kanan') doc.text(isi, f.x1 * sx, y, { align: 'right' })
    else if (f.rata === 'tengah') doc.text(isi, (f.x0 + f.x1) / 2 * sx, y, { align: 'center' })
    else doc.text(isi, f.x0 * sx, y)
  }
  if (t.rekap && opsi.rinci) rekapTemplat(doc, inv, t.rekap, sx, sy)
  HURUF = 'helvetica'
  if (t.mutasi) mutasiTemplat(doc, inv, { x0: t.mutasi.x0 * sx, x1: t.mutasi.x1 * sx, y0: t.mutasi.y0 * sy, y1: t.mutasi.y1 * sy }, maksHuruf)
  doc.setTextColor(0, 0, 0)
}

// Rekap pembayaran per mutasi rekening di dalam tabel contoh (tema PT Adam: kolom Deskripsi di bawah baris paket),
// dipisah garis dari baris paket: judul, lalu tanggal / bank / Rp / nominal (tanggal sama digabung), lalu Total. Huruf
// dan ukuran seperti isian contoh; bila tidak muat dibagi dua kolom, lalu dirapatkan dan dikecilkan.
// r (pt): { x0, x1, y0 (garis pemisah), y1 (batas bawah), garis: [xa, xb], size, warnaGaris }.
function rekapTemplat(doc, inv, r, sx, sy) {
  const note = gabungNote(inv.bayar || []).filter(b => Number(b.nominal) > 0)
  if (!note.length) return
  const mm = 25.4 / 72, besar = r.size || 6.6
  doc.setDrawColor(...(r.warnaGaris || [128, 128, 128]))
  doc.setLineWidth(0.6 * mm)
  doc.line(r.garis[0] * sx, r.y0 * sy, r.garis[1] * sx, r.y0 * sy)
  doc.setTextColor(0, 0, 0)
  doc.setFont(HURUF, 'normal')
  const tgl = t => String(t || '').toUpperCase()
  const total = note.reduce((s, b) => s + Number(b.nominal), 0)
  const rp = n => Math.round(n).toLocaleString('id-ID')
  // Susunan: 1 kolom jarak 8 pt; bila tidak muat 2 kolom; bila masih tidak muat jarak dirapatkan (paling rapat 5,5 pt) dan
  // huruf ikut dikecilkan.
  const atas = r.y0 + besar * 1.75, ruang = r.y1 - atas
  let kolom = 1, jarak = 8
  if ((note.length + 1) * jarak > ruang) kolom = 2
  const perKol = Math.ceil(note.length / kolom)
  if ((perKol + 1) * jarak > ruang) jarak = Math.max(5.5, ruang / (perKol + 1))
  let ukuran = Math.min(besar, jarak * 0.82)
  doc.setFontSize(ukuran)
  const celah = 8, lebarKol = (r.x1 - r.x0 - (kolom - 1) * celah) / kolom
  const lebar = (s => doc.getTextWidth(s) / sx)
  const ukur = () => ({ wTgl: Math.max(...note.map(b => lebar(tgl(b.tanggal)))), wBank: Math.max(...note.map(b => lebar(singkatBank(b.bank)))), wRp: lebar('Rp '), wTot: lebar(rp(total)) })
  // Tanggal, bank, "Rp", dan nominal terlebar (Total) harus muat selebar kolom: bila tidak, huruf dikecilkan secukupnya.
  let w = ukur()
  const perlu = () => w.wTgl + 4 + w.wBank + 4 + w.wRp + w.wTot
  if (perlu() > lebarKol) { ukuran *= lebarKol / perlu(); doc.setFontSize(ukuran); w = ukur() }
  const { wTgl, wBank, wRp, wTot } = w
  // Kolom bank dan "Rp" di posisi tetap; nominal rata kanan di tepi kolom.
  const xBank = wTgl + Math.min(6, (lebarKol - perlu()) / 2 + 4), xRp = Math.max(xBank + wBank + 4, lebarKol - wTot - wRp)
  doc.text('REKAP PEMBAYARAN', r.x0 * sx, (r.y0 + besar * 1.5) * sy)
  const tulis = (x, y, a, b, c) => {
    if (a) doc.text(a, x * sx, y * sy)
    if (b) doc.text(b, (x + xBank) * sx, y * sy)
    doc.text('Rp', (x + xRp) * sx, y * sy)
    doc.text(c, (x + lebarKol) * sx, y * sy, { align: 'right' })
  }
  note.forEach((b, i) => {
    const x = r.x0 + Math.floor(i / perKol) * (lebarKol + celah), y = atas + ((i % perKol) + 1) * jarak - jarak * 0.25
    tulis(x, y, tgl(b.tanggal), singkatBank(b.bank), rp(b.nominal))
  })
  // Total di bawah kolom terakhir, dipisah garis tipis.
  const xT = r.x0 + (kolom - 1) * (lebarKol + celah), yT = atas + (perKol + 1) * jarak - jarak * 0.25
  doc.setLineWidth(0.4 * mm)
  doc.line(xT * sx, (yT - jarak * 0.72) * sy, (xT + lebarKol) * sx, (yT - jarak * 0.72) * sy)
  tulis(xT, yT, 'TOTAL', '', rp(total))
}

// Mutasi rekening (note pembayaran, tanggal sama digabung) di kotak mm { x0, x1, y0, y1 }: judul, baris tanggal / bank
// / nominal (dibagi 2 kolom dan dirapatkan bila banyak), lalu total.
function mutasiTemplat(doc, inv, a, maksHuruf = 9.5) {
  const note = gabungNote(inv.bayar || [])
  if (!note.length) return
  const lebar = a.x1 - a.x0
  let y = a.y0 + 3.5
  teks(doc, 'Rekap Pembayaran', a.x0, y, { size: 9, bold: true })
  y += 1.5
  const s = aturNote(note.length, a.y1 - y, maksHuruf)
  if (CATAT) CATAT.push(s.huruf)
  const kolom = lebar < 110 ? 1 : s.kolom
  const atur = kolom === s.kolom ? s : { kolom: 1, baris: Math.max(0.3, (a.y1 - y - 7) / (note.length + 1)), huruf: 0 }
  if (!atur.huruf) atur.huruf = Math.max(2.5, Math.min(8.5, atur.baris * 2))
  const jarak = 3, lebarKol = (lebar - (kolom - 1) * jarak) / kolom, perKol = Math.ceil(note.length / kolom)
  doc.setDrawColor(...GARIS)
  doc.setLineWidth(0.2)
  const total = note.reduce((t, b) => t + b.nominal, 0)
  const k = kolomNote(doc, note, lebarKol, atur.huruf, total, 0.5, 2)
  doc.setDrawColor(...GARIS)
  doc.line(a.x0, y, a.x0 + (kolom - 1) * (lebarKol + jarak) + k.lebar, y)
  note.forEach((b, i) => {
    const x = a.x0 + Math.floor(i / perKol) * (lebarKol + jarak)
    const yb = y + ((i % perKol) + 1) * atur.baris
    barisNote(doc, b, x, yb, k, atur.huruf)
    const g = garisNote(atur.baris, atur.huruf)
    doc.line(x, yb + g, x + k.lebar, yb + g)
  })
  y += (perKol + 1) * atur.baris + 0.5
  // Total sejajar kolom pertama (dekat label "Total"): "Rp" dan angka di posisi yang sama dengan baris di atasnya.
  const xt = a.x0 + (kolom - 1) * (lebarKol + jarak)
  const yTotal = y - (perKol - (note.length - (kolom - 1) * perKol)) * atur.baris
  teks(doc, 'Total', xt + 0.5, yTotal, { size: atur.huruf, bold: true })
  teks(doc, 'Rp', xt + k.xRp, yTotal, { size: atur.huruf, bold: true })
  teks(doc, angkaRp(total), xt + k.xAngka, yTotal, { size: atur.huruf, bold: true, align: 'right' })
}

// Kertas berkop berbingkai (garis kotak di bawah kop sampai di atas footer, sering dengan watermark): tanda tinta
// biasa ada di semua baris, jadi dibaca dari piksel gelap (jumlah per baris/kolom). Garis datar = baris gelap >= 40%
// lebar; bingkai atas = garis terbawah di 45% atas, bingkai bawah = garis teratas di 30% bawah. Garis tegak = kolom
// gelap >= 50% tinggi bingkai. Teks footer di dalam bingkai (blok tinta gelap tepat di atas garis bawah) ikut
// dihindari. Hasil piksel { atas, bawah, kiri, kanan } atau null bila tidak berbingkai.
export function bacaBingkai(gb, gk, w, h) {
  const garis = []
  for (let y = 0; y < h; y++) if (gb[y] >= 0.4 * w) { const g = garis[garis.length - 1]; if (g && y - g[1] <= 2) g[1] = y; else garis.push([y, y]) }
  const atas = garis.filter(g => g[1] < h * 0.45).pop(), bawah = garis.find(g => g[0] > h * 0.7)
  if (!atas || !bawah) return null
  const tinggi = bawah[0] - atas[1]
  const tegak = []
  for (let x = 0; x < w; x++) if (gk[x] >= 0.5 * tinggi) tegak.push(x)
  const kiri = tegak.filter(x => x < w * 0.25), kanan = tegak.filter(x => x > w * 0.75)
  if (!kiri.length || !kanan.length) return null
  // Footer di dalam bingkai: baris dengan tinta gelap selain garis tegak, mulai dari atas garis bawah.
  const batas = kiri.length + kanan.length + Math.max(4, Math.round(w * 0.003)), celah = Math.round(h * 0.02)
  let y = bawah[0] - 1, ujung = bawah[0]
  while (y > atas[1] && gb[y] >= 0.4 * w) y--
  let kosong = 0, ada = false
  for (; y > Math.max(atas[1], bawah[0] - h * 0.15); y--) {
    if (gb[y] > batas) { ada = true; ujung = y; kosong = 0 } else if (ada && ++kosong > celah) break
  }
  return { atas: atas[1], bawah: ada ? ujung : bawah[0], kiri: kiri[kiri.length - 1], kanan: kanan[0] }
}

// Membaca gambar kop surat dari tanda tinta per baris dan per kolom piksel (true = ada tulisan/gambar).
// - Kop satu halaman (rasio tinggi:lebar 1,25 sampai 1,6, mis. kertas berkop A4 atau Letter): dipasang penuh satu halaman
//   A4. atas = bawah blok kop atas + 5 mm, bawah = atas footer - 5 mm (footer: blok tinta di 25% terbawah), dalam mm A4.
// - Kop pita (spanduk di atas): tepi kosong dipotong (potong: kotak piksel) supaya gambarnya pas selebar area isi.
export function bacaKop(baris, kolom, gelap = null) {
  const h = baris.length, w = kolom.length
  const pertama = a => a.indexOf(true), terakhir = a => a.lastIndexOf(true)
  if (pertama(baris) < 0) return null
  const rasio = h / w
  if (rasio >= 1.25 && rasio <= 1.6) {
    const mm = px => (px / h) * H
    const bingkai = gelap && bacaBingkai(gelap.baris, gelap.kolom, w, h)
    if (bingkai) return { mode: 'halaman', atas: Math.min(150, Math.max(15, Math.ceil(mm(bingkai.atas) + 5))),
      bawah: Math.max(150, Math.floor(mm(bingkai.bawah) - 5)), kiri: Math.ceil(bingkai.kiri / w * W + 4), kanan: Math.floor(bingkai.kanan / w * W - 4) }
    const celah = Math.max(2, Math.round(h * 0.05))
    // Ujung blok tinta yang dimulai di y (berhenti di celah putih setinggi `celah`, 5% tinggi halaman; jarak lebih kecil dianggap satu kop).
    const ujung = (y, arah) => { let kosong = 0, akhir = y
      for (let i = y; i >= 0 && i < h; i += arah) { if (baris[i]) { akhir = i; kosong = 0 } else if (++kosong >= celah) break }
      return akhir }
    const y0 = pertama(baris)
    const atasPx = y0 < h * 0.4 ? ujung(y0, 1) : -1
    const yb = terakhir(baris)
    const bawahPx = yb > h * 0.75 ? ujung(yb, -1) : -1
    const atas = atasPx < 0 ? 40 : Math.min(150, Math.max(15, Math.ceil(mm(atasPx) + 5)))
    const bawah = bawahPx < 0 ? BAWAH : Math.max(150, Math.floor(mm(bawahPx) - 5))
    // Ruang isi terlalu sempit (mis. watermark membuat kop terbaca sampai tengah halaman): pakai tepi bawaan supaya
    // invoice tetap terbaca.
    return bawah - atas < 120 ? { mode: 'halaman', atas: 40, bawah: BAWAH } : { mode: 'halaman', atas, bawah }
  }
  const pad = Math.round(Math.max(w, h) * 0.01)
  const x0 = Math.max(0, pertama(kolom) - pad), x1 = Math.min(w, terakhir(kolom) + 1 + pad)
  const y0 = Math.max(0, pertama(baris) - pad), y1 = Math.min(h, terakhir(baris) + 1 + pad)
  return { mode: 'pita', potong: { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } }
}

// Tinggi kop surat (mm) bila dipasang selebar area isi; dipakai untuk mengisi "Ruang kosong atas" otomatis.
export const KOP_ATAS = 7
export const tinggiKop = kop => (kop?.w > 0 && kop?.h > 0 ? (LEBAR * kop.h) / kop.w : 0)
export const ruangUntukKop = kop => Math.min(150, Math.max(10, Math.ceil(KOP_ATAS + Math.min(tinggiKop(kop), 70) + 5)))

// Gambar kop surat di ruang atas: selebar area isi (atau lebih kecil bila ruangnya kurang), rata tengah, 7 mm dari tepi
// atas.
function kopSurat(doc, kop, atas) {
  if (!kop?.data || !(kop.w > 0) || !(kop.h > 0)) return
  const format = /^data:image\/jpe?g/i.test(kop.data) ? 'JPEG' : 'PNG'
  // Kop satu halaman: direntangkan penuh A4 (kertas berkop yang bukan persis A4 ikut menyesuaikan).
  if (kop.mode === 'halaman') return doc.addImage(kop.data, format, 0, 0, W, H, 'kop', 'FAST')
  const tinggi = atas - KOP_ATAS - 4
  if (tinggi <= 0) return
  const k = Math.min(LEBAR / kop.w, tinggi / kop.h)
  const w = kop.w * k, h = kop.h * k
  doc.addImage(kop.data, format, KIRI + (LEBAR - w) / 2, KOP_ATAS, w, h, 'kop', 'FAST')
}

function teks(doc, t, x, y, { size = 10, bold = false, color = TINTA, align = 'left' } = {}) {
  doc.setFont(HURUF, bold ? 'bold' : 'normal')
  doc.setFontSize(size)
  doc.setTextColor(...color)
  doc.text(String(t ?? ''), x, y, { align })
}

// Teks yang harus muat dalam lebar maks (mm): huruf dikecilkan seperlunya (paling kecil 50%), bila masih kepanjangan
// dipotong dengan "…". Dipakai kolom bank di note supaya tidak menempel ke nominal.
function teksMuat(doc, t, x, y, maks, opsi = {}) {
  let size = opsi.size || 10
  doc.setFont(HURUF, opsi.bold ? 'bold' : 'normal')
  doc.setFontSize(size)
  let isi = String(t ?? ''), w = doc.getTextWidth(isi)
  if (w > maks && maks > 0) { size = Math.max(size * 0.5, size * maks / w); doc.setFontSize(size); w = doc.getTextWidth(isi) }
  while (w > maks && isi.length > 1) { isi = isi.slice(0, -2) + '…'; w = doc.getTextWidth(isi) }
  if (maks > 0) teks(doc, isi, x, y, { ...opsi, size })
}

// Kolom note pembayaran yang presisi (jarak mm dari tepi kiri kolom): tanggal rata kiri; bank di kolom tetap 3 mm
// setelah tanggal terpanjang; "Rp" di satu posisi dengan angka rata kanan di tepi kanan. Bank dikecilkan bila tidak
// muat. Total ikut diukur supaya angka total sejajar.
const angkaRp = v => Math.round(Number(v) || 0).toLocaleString('id-ID')
function kolomNote(doc, note, lebarKol, huruf, total, kiri = 0.5, kanan = 0.5) {
  doc.setFont(HURUF, 'normal')
  doc.setFontSize(huruf)
  const w = t => doc.getTextWidth(t)
  const spasi = w(' ')
  const akhirTgl = kiri + Math.max(...note.map(b => w(String(b.tanggal))))
  doc.setFont(HURUF, 'bold')
  const wTotal = w(angkaRp(total))
  doc.setFont(HURUF, 'normal')
  const wAngka = Math.max(wTotal, ...note.map(b => w(angkaRp(b.nominal))))
  doc.setFontSize(huruf * 0.9)
  const wBank = Math.max(0, ...note.map(b => w(String(b.bank || ''))))
  doc.setFontSize(huruf)
  const wRp = w('Rp') + spasi * 1.5
  // Jarak antarkolom sama: sisa ruang dibagi rata di antara tanggal, bank, dan Rp + angka (3 sampai 10 mm), jadi angka
  // berakhir tepat di tepi kanan ruang. Bila tidak muat, angka menempel di tepi kanan dan bank dikecilkan.
  const celah = wBank ? 2 : 1
  const JARAK = Math.max(3, Math.min(10, (lebarKol - kiri - kanan - (akhirTgl - kiri) - wBank - wRp - wAngka) / celah))
  const xBank = akhirTgl + JARAK
  let xRp = xBank + (wBank ? wBank + JARAK : 0), xAngka = xRp + wRp + wAngka
  if (xAngka > lebarKol - kanan) { xAngka = lebarKol - kanan; xRp = xAngka - wAngka - wRp }
  return { xTgl: kiri, xRp, xAngka, xBank, ruangBank: xRp - 2.5 - xBank, lebar: Math.min(lebarKol, xAngka + kanan) }
}
// Jarak garis di bawah baris note dari garis dasar teks, supaya teks tepat di tengah antara dua garis: tinggi
// huruf kapital Helvetica ~0,72 em (1 pt = 0,3528 mm).
export const garisNote = (baris, huruf) => Math.max(0.2, baris / 2 - (huruf * 0.3528 * 0.72) / 2)
function barisNote(doc, b, x, y, k, huruf) {
  teks(doc, b.tanggal, x + k.xTgl, y, { size: huruf })
  if (b.bank) teksMuat(doc, b.bank, x + k.xBank, y, k.ruangBank, { size: huruf * 0.9, color: ABU })
  teks(doc, 'Rp', x + k.xRp, y, { size: huruf })
  teks(doc, angkaRp(b.nominal), x + k.xAngka, y, { size: huruf, align: 'right' })
}

// Tanggal dan nomor invoice rata kanan di x kanan (label 62 mm di kirinya).
function meta(doc, inv, y, warnaLabel = ABU, warnaIsi = TINTA, kanan = KANAN) {
  teks(doc, 'TANGGAL', kanan - 62, y, { size: 8, color: warnaLabel })
  teks(doc, inv.tanggal.toUpperCase(), kanan, y, { size: 10, bold: true, color: warnaIsi, align: 'right' })
  teks(doc, 'NO. INVOICE', kanan - 62, y + 6, { size: 8, color: warnaLabel })
  teks(doc, inv.nomor, kanan, y + 6, { size: 10, bold: true, color: warnaIsi, align: 'right' })
}

// Kotak "Tagihan ke" berlatar lembut.
function kotakTagihan(doc, inv, y, lembut) {
  doc.setFillColor(...lembut)
  doc.rect(KIRI, y, LEBAR, 15, 'F')
  teks(doc, 'TAGIHAN KE', KIRI + 4, y + 5.5, { size: 8, color: ABU })
  // Nama panjang dikecilkan supaya tetap di dalam kotak (dulu dipotong per baris dengan ukuran huruf yang salah).
  teksMuat(doc, String(inv.kepada || '').toUpperCase(), KIRI + 4, y + 11.5, LEBAR - 8, { size: 11, bold: true })
}

// Kepala invoice sesuai tata letak; mengembalikan garis dasar kepala tabel rincian.
function kepalaInvoice(doc, inv, judul, y, t, L) {
  const A = t.aksen, S = L.susun || L.k
  if (S === 'tengah') {
    teks(doc, judul, W / 2, y + 8, { size: 24, bold: true, color: A, align: 'center' })
    meta(doc, inv, y + 16)
    kotakTagihan(doc, inv, y + 30, t.lembut)
    return y + 54
  }
  if (S === 'pita') {
    // Pita aksen selebar isi: judul putih di kiri, tanggal dan nomor putih di kanan; tagihan bergaris di bawahnya.
    doc.setFillColor(...A)
    doc.rect(KIRI, y, LEBAR, 17, 'F')
    teks(doc, judul, KIRI + 5, y + 11.5, { size: 20, bold: true, color: PUTIH })
    meta(doc, inv, y + 7, PUTIH, PUTIH, KANAN - 5)
    teks(doc, 'TAGIHAN KE', KIRI, y + 25, { size: 8, color: ABU })
    teksMuat(doc, String(inv.kepada || '').toUpperCase(), KIRI, y + 31.5, LEBAR, { size: 11, bold: true })
    doc.setDrawColor(...A)
    doc.setLineWidth(0.4)
    doc.line(KIRI, y + 34.5, KANAN, y + 34.5)
    return y + 44
  }
  if (S === 'kolom') {
    // Tagihan ke di kiri, judul beserta tanggal dan nomor di kanan, dipisah garis tipis.
    teks(doc, 'TAGIHAN KE', KIRI, y + 3, { size: 8, color: ABU })
    // Dipecah dengan huruf yang dipakai menulis (12 tebal) dan tidak masuk ke ruang tanggal/nomor di kanan.
    doc.setFont(HURUF, 'bold'); doc.setFontSize(12)
    const nama = doc.splitTextToSize(String(inv.kepada || '').toUpperCase(), Math.min(100, LEBAR - 66))
    if (nama.length > 2) nama[1] = nama[1].replace(/\s+\S*$/, '') + ' …'
    teks(doc, nama.slice(0, 2).join('\n'), KIRI, y + 9.5, { size: 12, bold: true })
    teks(doc, judul, KANAN, y + 8, { size: 22, bold: true, color: A, align: 'right' })
    meta(doc, inv, y + 15)
    doc.setDrawColor(...GARIS)
    doc.setLineWidth(0.3)
    doc.line(KIRI, y + 27, KANAN, y + 27)
    return y + 37
  }
  if (S === 'travel') {
    // Gaya invoice biro perjalanan: judul di tengah bergaris, lalu kotak TAGIHAN KE dan DETAIL INVOICE berdampingan.
    teks(doc, judul, W / 2, y + 8, { size: 22, bold: true, color: A, align: 'center' })
    doc.setDrawColor(...A); doc.setLineWidth(0.8)
    doc.line(W / 2 - 20, y + 11.5, W / 2 + 20, y + 11.5)
    const yb = y + 17, h = 21, wKiri = LEBAR * 0.55 - 2, xKanan = KIRI + LEBAR * 0.55 + 2
    for (const [x, w, label] of [[KIRI, wKiri, 'TAGIHAN KE'], [xKanan, KANAN - xKanan, 'DETAIL INVOICE']]) {
      doc.setFillColor(...t.lembut); doc.rect(x, yb, w, 6, 'F')
      doc.setDrawColor(...GARIS); doc.setLineWidth(0.3); doc.rect(x, yb, w, h, 'S')
      teks(doc, label, x + 3, yb + 4.3, { size: 8, bold: true, color: A })
    }
    teksMuat(doc, String(inv.kepada || '').toUpperCase(), KIRI + 3, yb + 14.5, wKiri - 6, { size: 11, bold: true })
    meta(doc, inv, yb + 11, ABU, TINTA, KANAN - 3)
    return y + 48
  }
  if (S === 'faktur') {
    // Faktur: judul di kiri, kotak bergaris tanggal dan nomor di kanan, kotak bergaris TAGIHAN KE di bawahnya.
    teks(doc, judul, KIRI, y + 10, { size: 24, bold: true, color: A })
    doc.setDrawColor(...GARIS); doc.setLineWidth(0.3)
    doc.rect(KANAN - 70, y, 70, 16, 'S')
    meta(doc, inv, y + 6, ABU, TINTA, KANAN - 3)
    doc.setDrawColor(...A); doc.setLineWidth(0.5)
    doc.rect(KIRI, y + 21, LEBAR, 15, 'S')
    teks(doc, 'TAGIHAN KE', KIRI + 4, y + 26.5, { size: 8, color: ABU })
    teksMuat(doc, String(inv.kepada || '').toUpperCase(), KIRI + 4, y + 32.5, LEBAR - 8, { size: 11, bold: true })
    return y + 46
  }
  if (S === 'kepala') {
    // Kepala berwarna penuh: judul, tanggal, dan nomor putih di atas blok aksen, kotak tagihan lembut di bawahnya.
    doc.setFillColor(...A)
    doc.rect(KIRI, y, LEBAR, 22, 'F')
    teks(doc, judul, KIRI + 5, y + 14, { size: 22, bold: true, color: PUTIH })
    meta(doc, inv, y + 8.5, PUTIH, PUTIH, KANAN - 5)
    kotakTagihan(doc, inv, y + 26, t.lembut)
    return y + 50
  }
  if (S === 'minimal') {
    // Minimalis: garis aksen tipis di atas, judul kecil tinta, garis abu pemisah, tagihan tanpa kotak.
    doc.setDrawColor(...A); doc.setLineWidth(0.8)
    doc.line(KIRI, y, KANAN, y)
    teks(doc, judul, KIRI, y + 10, { size: 18, bold: true })
    meta(doc, inv, y + 6)
    doc.setDrawColor(...GARIS); doc.setLineWidth(0.3)
    doc.line(KIRI, y + 15, KANAN, y + 15)
    teks(doc, 'TAGIHAN KE', KIRI, y + 21, { size: 8, color: ABU })
    teksMuat(doc, String(inv.kepada || '').toUpperCase(), KIRI, y + 27, LEBAR, { size: 11, bold: true })
    return y + 38
  }
  // Klasik: judul di kiri dengan garis aksen, tanggal dan nomor di kanan, kotak tagihan di bawahnya.
  teks(doc, judul, KIRI, y + 8, { size: 24, bold: true })
  doc.setFillColor(...A)
  doc.rect(KIRI, y + 11, 22, 1.4, 'F')
  meta(doc, inv, y + 3)
  kotakTagihan(doc, inv, y + 20, t.lembut)
  return y + 44
}

function halaman(doc, inv, isian, y0, t, L, bawah = BAWAH) {
  if (L.warna) t = { ...t, ...L.warna }
  HURUF = L.huruf || 'helvetica'
  const AKSEN = t.aksen, LEMBUT = t.lembut
  // Hiasan halaman (di belakang isi), tidak dipakai bila ada kop surat.
  if (!isian.kop) {
    doc.setFillColor(...AKSEN); doc.setDrawColor(...AKSEN)
    if (L.hiasan === 'sisi') doc.rect(0, 0, 6, H, 'F')
    if (L.hiasan === 'bawah') { doc.rect(0, H - 7, W, 7, 'F'); doc.setFillColor(...LEMBUT); doc.rect(0, H - 9, W, 2, 'F') }
    if (L.hiasan === 'sudut') { doc.triangle(W - 34, 0, W, 0, W, 34, 'F'); doc.setFillColor(...LEMBUT); doc.triangle(0, H - 26, 0, H, 26, H, 'F') }
    if (L.hiasan === 'bingkai') { doc.setLineWidth(0.8); doc.rect(7, 7, W - 14, H - 14); doc.setLineWidth(0.2); doc.rect(9, 9, W - 18, H - 18) }
  }
  let y = kepalaInvoice(doc, inv, (isian.judul || 'INVOICE').toUpperCase(), y0, t, L)

  // Rincian: NO, KETERANGAN, PAX, HARGA SATUAN, TOTAL.
  // Kolom PAX tidak boleh masuk ke kolom harga satuan (tepi sempit kop berbingkai).
  const xHarga = Math.min(X(158), KANAN - 34)
  doc.setFont(HURUF, 'bold'); doc.setFontSize(8.5)
  let lebarHarga = doc.getTextWidth('HARGA SATUAN')
  doc.setFont(HURUF, 'normal'); doc.setFontSize(10)
  lebarHarga = Math.max(lebarHarga, doc.getTextWidth(rp(inv.harga)))
  const xPax = Math.min(X(120), xHarga - lebarHarga - 6)
  const kol = [{ t: 'NO', x: KIRI + 2, a: 'left' }, { t: 'KETERANGAN', x: KIRI + 12, a: 'left' }, { t: 'PAX', x: xPax, a: 'center' },
    { t: 'HARGA SATUAN', x: xHarga, a: 'right' }, { t: 'TOTAL', x: KANAN - 2, a: 'right' }]
  const yTabel = y - 5
  if (L.kepala === 'blok') {
    doc.setFillColor(...AKSEN)
    doc.rect(KIRI, y - 5, LEBAR, 8, 'F')
    kol.forEach(k => teks(doc, k.t, k.x, y, { size: 8.5, bold: true, color: PUTIH, align: k.a }))
  } else if (L.kepala === 'kisi') {
    doc.setFillColor(...LEMBUT)
    doc.rect(KIRI, y - 5, LEBAR, 8, 'F')
    kol.forEach(k => teks(doc, k.t, k.x, y, { size: 8.5, bold: true, color: AKSEN, align: k.a }))
  } else {
    kol.forEach(k => teks(doc, k.t, k.x, y, { size: 8.5, bold: true, color: AKSEN, align: k.a }))
    doc.setDrawColor(...AKSEN)
    doc.setLineWidth(0.6)
    doc.line(KIRI, y + 2.5, KANAN, y + 2.5)
  }
  const ket = doc.setFontSize(10).splitTextToSize(String(inv.uraian || ''), xPax - 12 - KIRI - 14).slice(0, 3)
  const tinggi = Math.max(1, ket.length) * 5 + 4
  y += 8.5
  teks(doc, '1', KIRI + 2, y)
  doc.setFont(HURUF, 'normal')
  doc.text(ket, KIRI + 12, y)
  teks(doc, String(inv.pax), xPax, y, { align: 'center' })
  teks(doc, rp(inv.harga), xHarga, y, { align: 'right' })
  teks(doc, rp(inv.subtotal), KANAN - 2, y, { align: 'right' })
  y += tinggi - 3
  doc.setDrawColor(...GARIS)
  doc.setLineWidth(0.3)
  doc.line(KIRI, y, KANAN, y)
  if (L.kepala === 'kisi') {
    // Tabel bergaris kotak: bingkai dan garis antarkolom.
    doc.setFont(HURUF, 'normal'); doc.setFontSize(10)
    const wTotal = Math.max(doc.getTextWidth(rp(inv.subtotal)), 22)
    doc.setDrawColor(...AKSEN); doc.setLineWidth(0.4)
    doc.rect(KIRI, yTabel, LEBAR, y - yTabel)
    doc.line(KIRI, yTabel + 8, KANAN, yTabel + 8)
    for (const x of [KIRI + 9, xPax - 9, xHarga - lebarHarga - 4, KANAN - wTotal - 5]) doc.line(x, yTabel, x, y)
  }

  // Urutan ke bawah: note pembayaran, lalu sub total, diskon, total pembayaran, lalu "Hormat kami," dengan ruang tanda
  // tangan/stempel dan nama. Semua dalam satu halaman: note dibagi kolom dan dirapatkan sesuai sisa ruang.
  // Ruang ringkasan (sub total, diskon, total) dan, bila nama diisi, Hormat kami beserta ruang tanda tangan.
  const BLOK = String(isian.hormat || '').trim() || String(isian.rekening || '').trim() ? 61 : 31
  y += 8
  const note = gabungNote(inv.bayar)
  if (note.length) {
    const tambah = L.note === 'kotak' ? 5 : 0
    const a = aturNote(note.length, bawah - BLOK - 4 - tambah - y, isian.maksHuruf ?? 9.5)
    if (CATAT) CATAT.push(a.huruf)
    const jarak = 4
    const lebarKol = a.kolom === 1 ? 88 : (LEBAR - (a.kolom - 1) * jarak) / a.kolom
    const perKol = Math.ceil(note.length / a.kolom)
    const total = note.reduce((s, b) => s + b.nominal, 0)
    const k = kolomNote(doc, note, lebarKol, a.huruf, total, 1, 1)
    const lebarNote = (a.kolom - 1) * (lebarKol + jarak) + k.lebar
    const g = garisNote(a.baris, a.huruf)
    if (L.note === 'kotak') {
      // Judul di pita warna selebar note, baris di dalam bingkai.
      doc.setFillColor(...AKSEN)
      doc.rect(KIRI, y - 4.5, lebarNote, 6.5, 'F')
      teks(doc, 'NOTE PEMBAYARAN', KIRI + 2, y, { size: 8.5, bold: true, color: PUTIH })
      const yBawahPita = y + 2
      y += 1
      doc.setDrawColor(...AKSEN); doc.setLineWidth(0.3)
      doc.rect(KIRI, yBawahPita, lebarNote, (perKol + 1) * a.baris + 1.5)
    } else {
      teks(doc, 'NOTE PEMBAYARAN', KIRI, y, { size: 8.5, bold: true, color: L.note === 'polos' || L.note === 'renggang' ? ABU : AKSEN })
      y += 2
    }
    doc.setDrawColor(...GARIS)
    doc.setLineWidth(0.2)
    if (L.note === 'kisi') {
      doc.setDrawColor(...AKSEN); doc.setLineWidth(0.3)
      for (let c = 0; c < a.kolom; c++) doc.rect(KIRI + c * (lebarKol + jarak), y + g, k.lebar, Math.min(perKol, note.length - c * perKol) * a.baris)
      doc.setDrawColor(...GARIS); doc.setLineWidth(0.2)
    }
    note.forEach((b, i) => {
      const x = KIRI + Math.floor(i / perKol) * (lebarKol + jarak)
      const yb = y + ((i % perKol) + 1) * a.baris
      if (L.note === 'zebra' && i % 2 === 0) { doc.setFillColor(...LEMBUT); doc.rect(x, yb + g - a.baris, k.lebar, a.baris, 'F') }
      barisNote(doc, b, x, yb, k, a.huruf)
      if (L.note !== 'zebra' && L.note !== 'renggang') doc.line(x, yb + g, x + k.lebar, yb + g)
    })
    // Total di bawah kolom terakhir, tepat sesudah baris terakhirnya; huruf sama dengan baris supaya tidak menimpa.
    const xt = KIRI + (a.kolom - 1) * (lebarKol + jarak), hurufTotal = a.huruf
    const yTotal = y + (note.length - (a.kolom - 1) * perKol + 1) * a.baris + 0.5
    y += (perKol + 1) * a.baris + 0.5
    teks(doc, 'Total', xt + 1, yTotal, { size: hurufTotal, bold: true })
    teks(doc, 'Rp', xt + k.xRp, yTotal, { size: hurufTotal, bold: true })
    teks(doc, angkaRp(total), xt + k.xAngka, yTotal, { size: hurufTotal, bold: true, align: 'right' })
    y += 4
  }
  // Ringkasan dan tanda tangan (BLOK mm) diletakkan tepat di bawah note.
  const xL = X(118)
  y += 4
  // Sub total dan diskon gaya akuntansi (seperti contoh tim): "Rp" / "(Rp" mulai di kolom yang sama, angka rata
  // kanan di tepi yang sama; diskon diakhiri ")" di tepi itu, kosong ditulis "-".
  teks(doc, 'SUB TOTAL', xL, y, { size: 9.5, color: ABU })
  // Kolom "Rp" sesudah label terpanjang (TOTAL PEMBAYARAN tebal) supaya tidak menimpa; bila tepi sempit (kop
  // berbingkai) dan angkanya panjang, kolom "Rp" digeser ke kiri dan label TOTAL PEMBAYARAN dikecilkan seperlunya.
  const nDiskon = Math.round(Number(inv.diskon) || 0), xKanan = KANAN - 2
  const angkaTotal = rp(inv.total).replace(/^Rp\s*/, '')
  doc.setFont(HURUF, 'bold'); doc.setFontSize(9.5)
  const wLabel = doc.getTextWidth('TOTAL PEMBAYARAN')
  doc.setFontSize(10.5)
  const batasRp = xKanan - doc.getTextWidth(angkaTotal) - doc.getTextWidth('Rp') - 1.5
  const xRpRingkas = Math.min(xL + wLabel + 2, batasRp)
  teks(doc, 'Rp', xRpRingkas, y, { size: 9.5 })
  teks(doc, angkaRp(inv.subtotal), xKanan, y, { size: 9.5, align: 'right' })
  y += 6.5
  teks(doc, 'DISKON', xL, y, { size: 9.5, color: ABU })
  teks(doc, '(Rp', xRpRingkas, y, { size: 9.5 })
  teks(doc, (nDiskon ? angkaRp(nDiskon) : '-') + ')', xKanan, y, { size: 9.5, align: 'right' })
  y += 4
  const warnaTotal = L.total === 'garis' || L.total === 'kotak' ? AKSEN : PUTIH
  if (L.total === 'kotak') {
    // Ringkasan berbingkai, baris total berlatar lembut.
    doc.setFillColor(...LEMBUT)
    doc.rect(xL - 3, y, KANAN - xL + 3, 10, 'F')
    doc.setDrawColor(...AKSEN); doc.setLineWidth(0.5)
    doc.rect(xL - 3, y - 17, KANAN - xL + 3, 27)
    doc.line(xL - 3, y, KANAN, y)
  } else if (L.total === 'lebar') {
    doc.setFillColor(...AKSEN)
    doc.rect(KIRI, y, LEBAR, 10, 'F')
  } else if (L.total === 'garis') {
    doc.setDrawColor(...AKSEN)
    doc.setLineWidth(0.6)
    doc.line(xL - 3, y, KANAN, y)
    doc.line(xL - 3, y + 10, KANAN, y + 10)
  } else {
    doc.setFillColor(...AKSEN)
    doc.rect(xL - 3, y, KANAN - xL + 3, 10, 'F')
  }
  teksMuat(doc, 'TOTAL PEMBAYARAN', xL, y + 6.5, xRpRingkas - xL - 1.5, { size: 9.5, bold: true, color: warnaTotal })
  // "Rp" TOTAL PEMBAYARAN sejajar dengan "Rp" SUB TOTAL dan DISKON di atasnya; angkanya rata kanan di tepi yang sama.
  teks(doc, 'Rp', xRpRingkas, y + 6.5, { size: 10.5, bold: true, color: warnaTotal })
  teks(doc, angkaTotal, xKanan, y + 6.5, { size: 10.5, bold: true, color: warnaTotal, align: 'right' })
  y += 20
  // Detail rekening (bila diisi) di kiri, sejajar dengan "Hormat kami,"; paling banyak 5 baris.
  const rek = String(isian.rekening || '').trim()
  if (rek) {
    teks(doc, 'Pembayaran ke rekening:', KIRI, y, { size: 9, bold: true, color: AKSEN })
    doc.setFontSize(9.5)
    const baris = rek.split(/\r?\n/).flatMap(b => doc.splitTextToSize(b.trim(), LEBAR * 0.55)).filter(Boolean).slice(0, 5)
    baris.forEach((b, i) => teks(doc, b, KIRI, y + 5.5 + i * 4.6, { size: 9.5 }))
  }
  // "Hormat kami," hanya tampil bila nama perusahaan diisi.
  if (String(isian.hormat || '').trim()) {
    // Posisi 'tengah': rata tengah di bawah kotak ringkasan; bawaan rata kanan.
    doc.setFont(HURUF, 'bold'); doc.setFontSize(10)
    const lebarNama = Math.max(doc.getTextWidth('Hormat kami,'), doc.getTextWidth(String(isian.hormat)))
    const tengah = L.posTtd === 'tengah', rata = tengah ? 'center' : 'right'
    const xT = tengah ? Math.min((xL - 3 + KANAN) / 2, KANAN - lebarNama / 2) : KANAN - 2
    teks(doc, 'Hormat kami,', xT, y, { size: 10, bold: true, align: rata })
    if (L.ttd === 'garis') {
      doc.setFont(HURUF, 'bold'); doc.setFontSize(10)
      const w = Math.max(45, doc.getTextWidth(String(isian.hormat)) + 4)
      doc.setDrawColor(...TINTA); doc.setLineWidth(0.3)
      if (tengah) doc.line(xT - w / 2, y + 17.5, xT + w / 2, y + 17.5)
      else doc.line(KANAN - w, y + 17.5, KANAN, y + 17.5)
    }
    teks(doc, isian.hormat, xT, y + 22, { size: 10, bold: true, align: rata })
  }
}

export const invoicePdfName = daftar => (daftar.length === 1
  ? `Sampling - Invoice ${daftar[0].nomor.replace(/[\\/:*?"<>|]+/g, '-')}.pdf`
  : `Sampling - Invoice (${daftar.length} tagihan).pdf`)
