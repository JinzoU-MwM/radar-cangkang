<script setup>
// Sampling (tab Rekomendasi): unggah rekening koran (PDF teks atau hasil scan, foto/gambar, CSV, atau Excel; banyak
// berkas, bisa seret-lepas; dibaca lib/bacaBerkas.js),
// saring transaksinya, hasilnya teks untuk Notepad: PENDAPATAN (tanggal, remark, credit) dan HPP (tanggal, remark,
// debit). Sampel diarahkan ke persentase masing-masing total pendapatan dan total HPP yang diinput (bawaan 50%). Dibaca seluruhnya di browser
// (lib/rekeningKoran.js); berkas tidak dikirim ke server.
import { computed, markRaw, ref, watch } from 'vue'
import { bacaBerkasRekening, pesanGagalPdf, JENIS_DITERIMA, AKSEN_TERIMA } from '../lib/bacaBerkas.js'
import { kelompokBerkas, lengkapiDariFolder, perluPeriksa, teksCatatan, teksRingkas, namaPtDariJalur, namaUnduhan } from '../lib/daftarBerkas.js'
import { teksHaji, SAMPLING, KATEGORI_HPP, KATEGORI_BEBAN, POLA_BULAT, akunDari, saldoTahun, cocokLapkeu,
  saringSampling, pilihPerPos, pilihPerNama, BATAS_SATU_NAMA, urutkan, notepadSampling, berkasXlsx, periksaRekening, barisTerlewat, deteksiBank, ringkasPeriksa, butirPeriksa, teksSelisih, saranSelisih, saranAman, terapkanSemuaSaran, hanyaHilangTakTertebak, lengkapiBankDariDaftar, saringPutusBesar, rincianBuang, buangGanda, bulanKosong, namaBulan, rupiah, parseAngka } from '../lib/rekeningKoran.js'
import { cekTransferSendiri } from '../lib/penggabungan.js'
import { VERSI_BACA, kunciPt, kunciBerkas, rencanaPembaruan, teksPembaruan, dataSimpan, isiFolder as isiFolderTersambung, dukungFolder, izinSudahAda, izinBaca, ambilPt, simpanPt, hapusPt, daftarPt } from '../lib/folderTersambung.js'

// Nominal minimal diketik (mis. 5.000.000); kosong atau tidak terbaca = 0, semua nominal yang bulat masuk.
// Pola bulat per bagian: pendapatan bawaan ribuan (3 angka terakhir 000), HPP bawaan tidak harus bulat.
// Centang "Bulat": dicentang = nominal harus bulat sesuai pola yang dipilih; tidak dicentang = tidak harus bulat.
const bulatK = ref(SAMPLING.bulatK || 1_000), bulatD = ref(SAMPLING.bulatD || 1_000)
const pakaiBulatK = ref(SAMPLING.bulatK > 0), pakaiBulatD = ref(SAMPLING.bulatD > 0)
const POLA_WAJIB = POLA_BULAT.filter(([v]) => v > 0)
// Minimal terpisah untuk pendapatan dan HPP; beban usaha tanpa minimal.
const batasKTeks = ref(SAMPLING.besar.toLocaleString('id-ID')), batasDTeks = ref(SAMPLING.besar.toLocaleString('id-ID'))
// Centang "Minimal": tidak dicentang = minimal tidak dipakai (semua nominal masuk, tetap dengan aturan bulat).
const pakaiK = ref(true), pakaiD = ref(true)
const batasK = computed(() => pakaiK.value ? Math.max(0, parseAngka(batasKTeks.value) || 0) : 0)
const batasD = computed(() => pakaiD.value ? Math.max(0, parseAngka(batasDTeks.value) || 0) : 0)
const teksMinimal = n => n > 0 ? `≥ ${rupiah(n)}` : 'tanpa minimal'
const dari = ref(SAMPLING.dari), sampai = ref(SAMPLING.sampai)
const persenPendapatan = ref(SAMPLING.persen), persenHpp = ref(SAMPLING.persen), persenBeban = ref(SAMPLING.persen)
// Centang "Sampel": bawaan tidak dicentang = semua transaksi yang lolos saringan diambil di tab Rekening Koran;
// pemilihan sampel 50%–65% dilakukan di tab Pendapatan & HPP (Total LK tetap diteruskan ke tab berikutnya).
const pakaiSampelK = ref(false), pakaiSampelD = ref(false)
// HPP: mutasi lain dari nama yang sudah terpilih ikut walau di bawah nominal minimal (min Rp5 juta). Bisa dimatikan
// bila HPP sudah jauh melewati target.
const hppSatuNama = ref(true), pendSatuNama = ref(true)
// Beban usaha opsional: tidak dicentang = bagian beban usaha tidak dihitung dan tidak ditampilkan.
const pakaiBeban = ref(false)
const totalPendapatan = ref(''), totalHpp = ref('')   // angka dari laporan keuangan, mis. mis. 10.000.000.000
// Beban usaha diisi per pos (angka tiap pos beban di laporan keuangan); sampel diambil per pos.
const totalPos = ref(Object.fromEntries(KATEGORI_BEBAN.map(([k]) => [k, ''])))
const angkaPos = computed(() => Object.fromEntries(Object.entries(totalPos.value).map(([k, v]) => [k, parseAngka(v) || 0])))
const totalBebanPos = computed(() => Object.values(angkaPos.value).reduce((a, n) => a + n, 0))
const hanyaKategori = ref(false)
// Urutan baris hasil: tanggal, nominal terbesar, atau keduanya (per bulan, dalam bulan sama terbesar dulu).
const urut = ref({ tanggal: true, nominal: false, nama: false })
// Sakelar urut: minimal satu tetap aktif.
// Nama (kelompok per pengirim/penerima) bebas dinyalakan bersama urutan tanggal/nominal.
function sakelar(k) {
  const baru = { ...urut.value, [k]: !urut.value[k] }
  if (baru.tanggal || baru.nominal) urut.value = baru
}
const berkas = ref([])          // [{ id, nama, bank (terdeteksi), jumlah, trx, galat, file }]
// Bank per berkas: terdeteksi otomatis dari kop (isi rekening koran), cadangannya nama berkas; bisa diubah di daftar berkas. Rekening koran dari beberapa
// bank boleh diunggah bersama; tiap transaksi membawa bank berkasnya.
const perBank = computed(() => {
  const n = {}
  for (const b of berkas.value) { const k = akunDari({ bank: b.bank?.trim(), rekening: b.rekening?.trim() }); n[k] = (n[k] || 0) + 1 }
  return Object.entries(n).filter(([k]) => k).sort((a, c) => c[1] - a[1])
})
const tanpaBank = computed(() => berkas.value.filter(b => !b.galat && b.jumlah && !b.bank?.trim()).length)
const sandi = ref('')           // kata sandi PDF e-statement, diketik pengguna dan hanya dipakai di browser
const memuat = ref(0)
// Kemajuan baca semua berkas (halaman) dan perkiraan sisa waktu; berkas yang belum dibuka dianggap serata yang sudah.
const mulaiBaca = ref(0)
const kemajuan = computed(() => {
  const aktif = berkas.value.filter(b => b.hal || (!b.periksa && !b.galat))
  const buka = aktif.filter(b => b.hal), selesai = buka.reduce((n, b) => n + b.hal.selesai, 0)
  const rata = buka.length ? buka.reduce((n, b) => n + b.hal.total, 0) / buka.length : 1
  const total = Math.round(buka.reduce((n, b) => n + b.hal.total, 0) + (aktif.length - buka.length) * rata)
  const detik = selesai ? ((Date.now() - mulaiBaca.value) / 1000 / selesai) * (total - selesai) : null
  return { selesai, total, sisa: detik == null ? '' : detik < 60 ? 'kurang dari 1 menit lagi' : `sekitar ${Math.ceil(detik / 60)} menit lagi` }
})
const seret = ref(false)
const tersalin = ref(false)
let nomor = 0

const DITERIMA = JENIS_DITERIMA

async function baca(b, { tanpaCache = false } = {}) {
  if (!memuat.value) { mulaiBaca.value = Date.now(); berkas.value.forEach(x => { x.hal = null }) }
  memuat.value++
  try {
    if (!b.file) b.file = await berkasDariFolder(b)
    const r = await bacaBerkasRekening(b.file, { sandi: sandi.value, tanpaCache, lapor: m => { b.proses = m }, kemajuan: (selesai, total) => { b.hal = { selesai, total } } })
    // Berkas teks tanpa tabel mutasi: catatan (mis. bulan yang tidak ada mutasinya), bukan PERIKSA.
    const catatan = !r.trx.length && /\.txt$/i.test(b.nama) ? teksCatatan(b.nama, await b.file.text()) : ''
    Object.assign(b, { bank: r.bank, rekening: r.rekening, jumlah: r.trx.length, trx: r.trx, info: r.info, ocr: r.ocr, koreksi: r.koreksi, terkunci: false,
      periksa: r.trx.length ? periksaRekening(r.trx, r.info) : null,
      catatan, galat: r.trx.length || catatan ? '' : 'Tidak ada transaksi terbaca: tabel mutasi (judul Tanggal, Debet/Kredit, Saldo) tidak ditemukan pada berkas ini.' })
  } catch (e) {
    const terkunci = e?.name === 'PasswordException'
    Object.assign(b, { jumlah: 0, trx: [], terkunci, periksa: null,
      galat: pesanGagalPdf(e, { sandi: sandi.value }) })
  } finally { b.proses = '' }
  // Unggah folder: bank dan rekening dari nama folder (mis. "BANK BSI 3305"), lalu lengkapi dari berkas lain bila kosong.
  if (b.jalur) lengkapiDariFolder(berkas.value.filter(x => x.jalur && !x.proses), deteksiBank)
  lengkapiBankDariDaftar(berkas.value)
  memuat.value--
}

// Berkas baru ditambahkan ke daftar (berkas bernama sama diganti), lalu dibaca.
async function tambah(files) {
  const baru = []
  for (const f of files) {
    if (!DITERIMA.test(f.name)) continue
    // Berkas dari folder: jalur lengkap jadi kunci (nama "1. JANUARI.pdf" bisa ada di beberapa folder bank).
    const jalur = f.jalurFolder || f.webkitRelativePath || ''
    berkas.value = berkas.value.filter(b => kunciBerkas(b) !== (jalur || f.name))
    const b = { id: ++nomor, nama: f.name, jalur, kunci: '', folder: '', ukuran: f.size, ubah: f.lastModified, bank: '', rekening: '', jumlah: 0, trx: [], info: {}, ocr: 0, koreksi: 0, proses: '', galat: '', catatan: '', terkunci: false, periksa: null, hal: null, file: f }
    berkas.value.push(b)
    baru.push(berkas.value.at(-1))
  }
  await bacaSemua(baru)
}
async function bacaSemua(baru, opsi = {}) {
  // Beberapa berkas dibaca bersamaan sesuai jumlah thread prosesor (2–6); halaman scan antre di kolam pekerja OCR
  // yang sama (lib/ocr.js), jadi komputer tetap lancar.
  const sisa = [...baru], serentak = Math.max(2, Math.min(6, Math.floor((navigator.hardwareConcurrency || 4) / 3)))
  await Promise.all(Array.from({ length: Math.min(serentak, sisa.length) }, async () => { while (sisa.length) await baca(sisa.shift(), opsi) }))
}
function pilih(e) {
  tambah([...(e.target.files || [])])
  e.target.value = ''
}
// Folder yang diseret dibaca isinya (termasuk subfolder); jalurnya disimpan untuk bank dan rekening.
async function isiFolder(entri, jalur = '') {
  if (entri.isFile) return [await new Promise((ok, gagal) => entri.file(f => { f.jalurFolder = jalur + f.name; ok(f) }, gagal))]
  const pembaca = entri.createReader(), anak = []
  for (let bagian; (bagian = await new Promise((ok, gagal) => pembaca.readEntries(ok, gagal))).length;) anak.push(...bagian)
  return (await Promise.all(anak.map(a => isiFolder(a, `${jalur}${entri.name}/`)))).flat()
}
async function lepas(e) {
  seret.value = false
  const entri = [...(e.dataTransfer?.items || [])].map(i => i.webkitGetAsEntry?.()).filter(Boolean)
  if (entri.some(x => x.isDirectory)) return tambah((await Promise.all(entri.map(x => isiFolder(x)))).flat())
  tambah([...(e.dataTransfer?.files || [])])
}
// Transaksi dibetulkan di daftar berkas (nominal/arah baris yang saldonya putus): pemeriksaan dihitung ulang.
function ubahTrx(b, t, kunci, v) {
  t[kunci] = kunci === 'nominal' ? parseAngka(v) || 0 : v
  t.dibetulkan = true
  versi.value++
  b.periksa = periksaRekening(b.trx, b.info)
}
// 1-klik samakan nominal dan arah baris yang putus dengan selisih saldo tercetak terhadap saldo sebelumnya.
function pakaiSelisih(b, t) {
  const s = saranSelisih(t)
  if (!s) return
  t.asal.nominal = s.nominal
  t.asal.arah = s.arah
  t.asal.dibetulkan = true
  versi.value++
  b.periksa = periksaRekening(b.trx, b.info)
}
// 1-klik terapkan semua saran selisih saldo pada satu berkas sekaligus tanpa input manual satu per satu.
function pakaiSemuaSelisih(b) {
  if (!terapkanSemuaSaran(b.trx, b.info)) return
  versi.value++
  b.periksa = periksaRekening(b.trx, b.info)
}
// Berkas yang isinya sudah tercakup berkas lain, atau hanya kurang baris hilang/terpotong di scan, otomatis dilewati.
const tercakupOleh = b => { const i = berkas.value.indexOf(b); return i >= 0 ? (unik.value.tercakup?.[i] || '') : '' }
const dilewati = b => !!b.lewati || (!b.bukaPaksa && (!!tercakupOleh(b) || hanyaHilangTakTertebak(b.periksa)))
const bermasalah = b => perluPeriksa(b) && !dilewati(b)
function tukarLewati(b) {
  if (dilewati(b)) { b.lewati = false; b.bukaPaksa = true }
  else { b.lewati = true; b.bukaPaksa = false }
}
// Baris yang tidak ada di dokumen ditambahkan dari selisih saldo, hanya bila hasilnya sama dengan saldo akhir kop.
function tambahTerlewat(b, t) {
  const r = barisTerlewat(b.trx, b.info, t)
  if (!r) return
  // Ditambahkan pengguna sesudah dicocokkan dengan dokumen asli: tidak lagi membuat status PERIKSA.
  r.baris.manual = true
  b.trx = r.trx
  versi.value++
  b.periksa = periksaRekening(b.trx, b.info)
}
// Berkas dari folder tersambung yang dihapus diingat, supaya tidak masuk lagi saat periksa pembaruan.
const hapus = id => {
  for (const b of berkas.value) if (b.id === id && b.folder && !dibuang.value.includes(b.kunci)) dibuang.value.push(b.kunci)
  berkas.value = berkas.value.filter(b => b.id !== id)
}
const kosongkan = () => { berkas.value = []; dibuang.value = [] }

const adaTerkunci = computed(() => berkas.value.some(b => b.terkunci))
// Ringkasan daftar berkas: daftarnya terbuka sendiri bila ada berkas yang gagal dibaca atau saldonya putus.
const nCocok = computed(() => berkas.value.filter(b => b.periksa?.status === 'cocok').length)
// Berkas catatan (bulan tanpa mutasi) tidak diperiksa saldonya, jadi tidak menghalangi "semua COCOK" (sama dengan teksRingkas).
const semuaCocok = computed(() => nCocok.value > 0 && nCocok.value + berkas.value.filter(b => b.catatan).length === berkas.value.length)
const adaMasalah = computed(() => berkas.value.some(bermasalah))
const ringkasBerkas = computed(() => {
  const n = berkas.value.length, masalah = berkas.value.filter(bermasalah).length
  if (masalah) return `${masalah} berkas perlu diperiksa`
  if (semuaCocok.value) return 'semua COCOK (saldo nyambung)'
  const membaca = berkas.value.filter(b => !b.galat && !b.periksa && !b.catatan).length
  if (membaca) return `${nCocok.value} dari ${n} berkas COCOK, ${membaca} masih dibaca`
  const lewat = berkas.value.filter(dilewati).length
  return lewat ? `${nCocok.value} dari ${n} berkas COCOK, ${lewat} dilewati (baris hilang)` : `${nCocok.value} dari ${n} berkas COCOK, sisanya tidak bisa diperiksa`
})
// Daftar dikelompokkan per bank + rekening; saringan "hanya PERIKSA" hanya mengubah tampilan.
const hanyaPeriksa = ref(false)
// Baris saldo putus dengan nominal & selisih < Rp5 juta otomatis dilewati (tidak memengaruhi sampling); bisa
// ditampilkan lagi bila ingin mengecek detail biaya kecil.
const tampilPutusKecil = ref(false)
const putusTampil = b => {
  const { besar, kecil } = saringPutusBesar(b.periksa?.putus)
  return { tampil: tampilPutusKecil.value ? (b.periksa?.putus || []) : besar, lewat: kecil.length }
}
const kelompok = computed(() => kelompokBerkas(berkas.value)
  .map(k => ({ ...k, tampil: hanyaPeriksa.value ? k.isi.filter(x => bermasalah(x.b)) : k.isi }))
  .filter(k => k.tampil.length))
const nPerluPeriksa = computed(() => berkas.value.filter(bermasalah).length)
watch(nPerluPeriksa, n => { if (!n) hanyaPeriksa.value = false })
const ringkasKelompok = k => [`${k.berkas} berkas`, `${k.trx.toLocaleString('id-ID')} transaksi`, k.cocok ? `${k.cocok} COCOK` : '',
  k.periksa + k.gagal ? `${k.periksa + k.gagal} PERIKSA` : '', k.catatan ? `${k.catatan} catatan` : '', k.membaca ? `${k.membaca} dibaca` : ''].filter(Boolean).join(' · ')
async function bacaUlang() { for (const b of berkas.value.filter(x => x.terkunci)) await baca(b, { tanpaCache: true }) }

const opsi = computed(() => ({ besarK: batasK.value, besarD: batasD.value, bulatK: pakaiBulatK.value ? bulatK.value : 0, bulatD: pakaiBulatD.value ? bulatD.value : 0, bulatB: 0, dari: dari.value, sampai: sampai.value,
  hanyaKategori: hanyaKategori.value, namaPt: namaPt.value }))
// Transaksi yang sama di dua berkas (periode tumpang tindih) dihitung sekali.
const unik = computed(() => buangGanda(berkas.value))
const trxUnik = computed(() => unik.value.perBerkas.flatMap((a, i) => a.map(t => ({ ...t, bank: berkas.value[i]?.bank?.trim() || '', rekening: berkas.value[i]?.rekening?.trim() || '' }))))
const kunciTrx = t => [t.tgl, t.arah, t.nominal, t.saldo ?? '', t.ket, t.bank, t.rekening].join('|')
const semua = computed(() => saringSampling(trxUnik.value, opsi.value))
// Mutasi di bawah nominal minimal atau tidak bulat (mis. Rp222.900.000) tapi >= Rp5 juta (BATAS_SATU_NAMA): ikut
// sampel bila namanya terpilih. Di bawah Rp5 juta tidak pernah masuk.
const kecil = computed(() => {
  const ada = new Set(semua.value.map(kunciTrx)), o = opsi.value
  return saringSampling(trxUnik.value, { ...o, kelipatan: 0, besarK: Math.min(o.besarK ?? Infinity, BATAS_SATU_NAMA), besarD: Math.min(o.besarD ?? Infinity, BATAS_SATU_NAMA) })
    .filter(t => !ada.has(kunciTrx(t)))
})
// Kelengkapan: bulan tanpa transaksi dalam periode, transaksi ganda, dan yang dibuang beserta alasannya.
// Bulan kosong dihitung per bank: bulan yang ada di satu bank tidak menutupi bulan yang hilang di bank lain.
const kosongBank = computed(() => {
  const banks = [...new Set(trxUnik.value.map(akunDari))]
  return banks.map(bank => ({ bank, bulan: bulanKosong(trxUnik.value.filter(t => akunDari(t) === bank), dari.value, sampai.value) }))
    .filter(x => x.bulan.length)
})
// Cek saldo per rekening terhadap laporan keuangan (opsional): saldo awal dan akhir tahun periode yang diisi.
const lapkeu = ref({})
const tahunLapkeu = computed(() => Number(String(sampai.value || '').slice(0, 4)) || new Date().getFullYear())
watch(perBank, list => { for (const [akun] of list) if (!lapkeu.value[akun]) lapkeu.value[akun] = { awal: '', akhir: '' } }, { immediate: true })
const cekLapkeu = computed(() => perBank.value.map(([akun]) => {
  const isi = lapkeu.value[akun] || { awal: '', akhir: '' }
  const baca = saldoTahun(trxUnik.value.filter(t => akunDari(t) === akun), tahunLapkeu.value)
  const banding = k => { const l = parseAngka(isi[k]); return l == null || isi[k] === '' ? null : { lapkeu: l, cocok: cocokLapkeu(baca[k], l), selisih: baca[k] == null ? null : baca[k] - l } }
  return { akun, isi, baca, awal: banding('awal'), akhir: banding('akhir') }
}))
const kosong = computed(() => [...new Set(kosongBank.value.flatMap(x => x.bulan))].sort())
const buang = computed(() => rincianBuang(trxUnik.value, opsi.value))
const nBuang = computed(() => Object.values(buang.value.hitung).reduce((a, n) => a + n, 0))
const kelengkapan = computed(() => ({ bulanKosong: kosong.value, bulanKosongBank: perBank.value.length > 1 ? kosongBank.value : null, ganda: unik.value.ganda.length, dibuang: buang.value.hitung,
  total: trxUnik.value.length, lolos: semua.value.length }))
const bagian = computed(() => {
  const susun = (bag, totalTeks, persenTeks, pakai) => {
    const total = parseAngka(totalTeks) || 0
    const persen = pakai ? Number(persenTeks) || 0 : null
    const target = pakai ? total * persen / 100 : 0
    const layak = semua.value.filter(r => r.bagian === bag)
    // Mutasi kecil satu nama: pendapatan selalu; HPP bila dicentang (permintaan tim 14 Des 2026, sebelumnya 10 Des
    // HPP hanya mengikuti nominal minimal).
    const tambah = (bag === 'pendapatan' && pendSatuNama.value) || (bag === 'hpp' && hppSatuNama.value) ? kecil.value.filter(r => r.bagian === bag) : []
    return { total, persen, target, semua: !pakai, layak: layak.reduce((s, r) => s + r.nominal, 0), nLayak: layak.length, rows: urutkan(pilihPerNama(layak, tambah, target), urut.value) }
  }
  const lb = semua.value.filter(r => r.bagian === 'beban')
  const b = pilihPerPos(lb, angkaPos.value, Number(persenBeban.value) || 0)
  return { haji: teksHaji(buang.value.jumlah.haji), hajiNominal: { pendapatan: buang.value.jumlah.haji?.K.nominal || 0, hpp: buang.value.jumlah.haji?.D.nominal || 0 }, pendapatan: susun('pendapatan', totalPendapatan.value, persenPendapatan.value, pakaiSampelK.value),
    hpp: susun('hpp', totalHpp.value, persenHpp.value, pakaiSampelD.value), beban: pakaiBeban.value ? { ...b, rows: urutkan(b.rows, urut.value) } : null }
})
// Total wajib diisi bila sampel dipakai: tanpa total, target tidak bisa dihitung dan hasil tidak ditampilkan.
const adaTotalK = computed(() => !pakaiSampelK.value || (parseAngka(totalPendapatan.value) || 0) > 0)
const adaTotalD = computed(() => !pakaiSampelD.value || (parseAngka(totalHpp.value) || 0) > 0)
const adaTotalB = computed(() => !pakaiBeban.value || totalBebanPos.value > 0)
const siap = computed(() => adaTotalK.value && adaTotalD.value && adaTotalB.value)
// Hasil sampling dikirim ke tab Invoice (halaman Sampling): null selama belum ada berkas atau target belum diisi.
const props = defineProps({ namaPt: { type: String, default: '' } })
const emit = defineEmits(['hasil', 'lanjut', 'ringkas', 'otomatis', 'nama-pt'])
// Nama PT untuk nama berkas unduhan (Rekening Koran, Pendapatan & HPP, Invoice). Diisi otomatis dari nama folder
// bila ada bagian jalur yang diawali PT/CV; bisa diketik sendiri dan sinkron dengan tab Unduh semua dokumen.
const namaPt = ref(props.namaPt || '')
watch(() => props.namaPt, v => { if (v !== namaPt.value) namaPt.value = v || '' })
watch(() => berkas.value.map(b => b.jalur).join('|'), () => { if (!namaPt.value) namaPt.value = namaPtDariJalur(berkas.value.map(b => b.jalur)) })
watch(namaPt, v => emit('nama-pt', v.trim()), { immediate: true })
// Folder tersambung dan simpanan hasil baca per PT (lib/folderTersambung.js): setelah halaman dimuat ulang daftar berkas
// PT yang sama langsung tampil lagi; "Periksa pembaruan" hanya membaca berkas baru atau berubah.
const bisaFolder = dukungFolder()
const folder = ref([])            // [{ id, nama, handle }]
const dibuang = ref([])           // kunci berkas folder yang dihapus pengguna
const versi = ref(0)              // naik saat baris dibetulkan (bukan bagian tanda tangan daftar)
const pesanFolder = ref('')
const memeriksa = ref(false)
const ptTersimpan = ref([])
let ptDimuat = '', adaSimpanan = false, memulihkan = false
// Halaman selalu dibuka kosong; PT yang punya simpanan ditampilkan sebagai daftar (dengan foldernya) untuk dipilih
// (permintaan tim 18 Des 2026). Kunci PT_TERAKHIR hanya dibersihkan, tidak lagi dipakai untuk mengisi otomatis.
const PT_TERAKHIR = 'radar-rekening-pt-terakhir'
daftarPt().then(a => { ptTersimpan.value = a })
async function berkasDariFolder(b) {
  const f = folder.value.find(x => x.id === b.folder)
  if (!f) return null
  if (!(await izinBaca(f.handle))) throw new Error('Izin baca folder ditolak: klik Periksa pembaruan lalu izinkan.')
  let h = f.handle
  const bagian = b.jalur.split('/').slice(1)
  for (const nama of bagian.slice(0, -1)) h = await h.getDirectoryHandle(nama)
  return (await h.getFileHandle(bagian.at(-1))).getFile()
}
async function muatPt(kunci) {
  if (kunci === ptDimuat) return
  const rec = await ambilPt(kunci)
  if (kunci !== kunciPt(namaPt.value)) return
  memulihkan = true
  if (rec) {
    folder.value = (rec.folder || []).map(f => ({ ...f, handle: markRaw(f.handle) }))
    dibuang.value = rec.dibuang || []
    berkas.value = (rec.berkas || []).map(x => ({ ...x, id: ++nomor, file: null, proses: '', hal: null, periksa: x.trx?.length ? periksaRekening(x.trx, x.info) : null }))
    lengkapiBankDariDaftar(berkas.value)
    try { localStorage.setItem(PT_TERAKHIR, rec.nama) } catch {}
    pesanFolder.value = `${rec.berkas?.length || 0} berkas tersimpan untuk ${rec.nama} dimuat.${folder.value.length ? ' Klik Periksa pembaruan bila ada berkas baru di folder.' : ''}`
    if ((rec.versiBaca || 0) < VERSI_BACA && berkas.value.some(b => b.folder && bermasalah(b))) {
      Promise.all(folder.value.map(f => izinSudahAda(f.handle))).then(ok => {
        if (ok.length && ok.every(Boolean)) bacaUlangBermasalah()
      }).catch(() => {})
    }
  } else if (adaSimpanan) {
    // Pindah dari PT yang tersimpan ke PT lain: daftar PT sebelumnya tidak ikut.
    folder.value = []; dibuang.value = []; berkas.value = []; pesanFolder.value = ''
  }
  adaSimpanan = !!rec
  ptDimuat = kunci
  setTimeout(() => { memulihkan = false }, 0)
}
let tundaMuat = null
watch(() => kunciPt(namaPt.value), k => { clearTimeout(tundaMuat); tundaMuat = setTimeout(() => muatPt(k), 500) }, { immediate: true })
// Simpan setelah daftar berubah (berkas selesai dibaca, bank/rekening diubah, baris dibetulkan, berkas dihapus).
const tandaDaftar = computed(() => [versi.value, folder.value.length, dibuang.value.length,
  ...berkas.value.map(b => [kunciBerkas(b), b.bank, b.rekening, b.jumlah, b.proses, b.galat, b.periksa?.status, b.trx?.length].join('|'))].join('\n'))
let tundaSimpan = null
watch(tandaDaftar, () => {
  if (memulihkan) return
  clearTimeout(tundaSimpan)
  tundaSimpan = setTimeout(async () => {
    const kunci = kunciPt(namaPt.value)
    if (!kunci || kunci !== ptDimuat || memulihkan) return
    if (!berkas.value.length && !folder.value.length) {
      if (!adaSimpanan) return
      try {
        await hapusPt(kunci)
        adaSimpanan = false
        ptTersimpan.value = await daftarPt()
      } catch {}
      return
    }
    const isi = berkas.value.filter(b => !b.proses && !b.terkunci && (b.periksa || b.galat || b.catatan))
    try {
      await simpanPt({ kunci, nama: namaPt.value.trim(), versiBaca: VERSI_BACA, folder: folder.value.map(f => ({ id: f.id, nama: f.nama, handle: f.handle })), dibuang: [...dibuang.value], berkas: isi.map(dataSimpan) })
      adaSimpanan = true
      try { localStorage.setItem(PT_TERAKHIR, namaPt.value.trim()) } catch {}
      ptTersimpan.value = await daftarPt()
    } catch (e) { pesanFolder.value = `Hasil baca tidak bisa disimpan di browser: ${e?.message || e}` }
  }, 1000)
})
async function tambahFolder() {
  if (!kunciPt(namaPt.value)) { pesanFolder.value = 'Isi Nama PT dulu: folder dan hasil baca disimpan per PT.'; return }
  let h
  try { h = await window.showDirectoryPicker({ id: 'rekening-koran', mode: 'read' }) } catch { return }
  ptDimuat = kunciPt(namaPt.value)
  for (const f of folder.value) if (await f.handle.isSameEntry?.(h)) return periksaPembaruan([f])
  const f = { id: Date.now().toString(36), nama: h.name, handle: markRaw(h) }
  folder.value.push(f)
  await periksaPembaruan([f])
}
// Ganti PT dan folder (permintaan tim 18 Des 2026): pilih PT tersimpan dari daftar, mulai PT baru (daftar kosong,
// simpanan PT lain tetap), hapus simpanan PT, atau lepas semua folder lalu pilih folder lain.
const ptAktifTersimpan = computed(() => ptTersimpan.value.find(p => p.kunci === kunciPt(namaPt.value)) || null)
function pilihPt(nama) { if (nama) namaPt.value = nama }
function ptBaru() { namaPt.value = ''; try { localStorage.removeItem(PT_TERAKHIR) } catch {} }
async function hapusPtTersimpan(p) {
  if (!p?.kunci) return
  if (!confirm(`Hapus simpanan ${p.nama} dari daftar PT tersimpan di browser ini? (${p.berkas} berkas tersimpan; berkas asli di komputer tidak terhapus.)`)) return
  try {
    await hapusPt(p.kunci)
    if (kunciPt(namaPt.value) === p.kunci) {
      memulihkan = true
      folder.value = []; dibuang.value = []; berkas.value = []
      adaSimpanan = false; ptDimuat = ''; namaPt.value = ''
      try { localStorage.removeItem(PT_TERAKHIR) } catch {}
      setTimeout(() => { memulihkan = false }, 0)
    }
    ptTersimpan.value = await daftarPt()
    pesanFolder.value = `Simpanan ${p.nama} dihapus.`
  } catch (e) { pesanFolder.value = `Simpanan tidak bisa dihapus: ${e?.message || e}` }
}
// Melepas folder ikut menghapusnya dari simpanan PT (berkas di disk tidak tersentuh), jadi ditanya dulu.
const tanyaLepas = () => confirm(`Lepas semua folder ${namaPt.value || ''}? Folder dan berkasnya ikut dihapus dari simpanan PT ini di browser (berkas asli tidak terhapus). Untuk memakainya lagi, tambahkan lewat "Tambah folder tersambung".`)
function lepasSemuaFolder(tanya = true) { if (tanya && !tanyaLepas()) return false; for (const f of [...folder.value]) lepasFolder(f); pesanFolder.value = 'Semua folder dilepas. Tambahkan lagi lewat "Tambah folder tersambung".'; return true }
async function gantiFolder() { if (lepasSemuaFolder()) await tambahFolder() }
function lepasFolder(f) {
  folder.value = folder.value.filter(x => x.id !== f.id)
  berkas.value = berkas.value.filter(b => b.folder !== f.id)
  dibuang.value = dibuang.value.filter(k => !k.startsWith(`${f.id}:`))
  pesanFolder.value = `Folder ${f.nama} dilepas.`
}
async function periksaPembaruan(daftar = folder.value) {
  if (memeriksa.value) return
  memeriksa.value = true
  const total = { baru: [], berubah: [], hilang: [] }, ditolak = []
  const antre = []
  try {
    for (const f of daftar) {
      if (!(await izinBaca(f.handle))) { ditolak.push(f.nama); continue }
      pesanFolder.value = `Memeriksa ${f.nama}…`
      const isi = await isiFolderTersambung(f, DITERIMA)
      const r = rencanaPembaruan(isi, berkas.value.filter(b => b.folder === f.id), dibuang.value)
      const hilang = new Set(r.hilang)
      berkas.value = berkas.value.filter(b => !hilang.has(b))
      for (const x of r.berubah) {
        const b = berkas.value.find(y => y.kunci === x.kunci)
        Object.assign(b, { file: x.file, ukuran: x.ukuran, ubah: x.ubah, trx: [], jumlah: 0, periksa: null, galat: '', catatan: '' })
        antre.push(b)
      }
      for (const x of r.baru) {
        berkas.value.push({ id: ++nomor, nama: x.nama, jalur: x.jalur, kunci: x.kunci, folder: f.id, ukuran: x.ukuran, ubah: x.ubah, bank: '', rekening: '', jumlah: 0, trx: [], info: {}, ocr: 0, koreksi: 0, proses: '', galat: '', catatan: '', terkunci: false, periksa: null, hal: null, file: x.file })
        antre.push(berkas.value.at(-1))
      }
      for (const k of ['baru', 'berubah', 'hilang']) total[k].push(...r[k])
    }
    pesanFolder.value = [teksPembaruan(total), ditolak.length && `izin folder ditolak: ${ditolak.join(', ')}`].filter(Boolean).join('; ') + '.'
  } catch (e) {
    pesanFolder.value = `Folder tidak bisa dibaca: ${e?.message || e}`
  } finally { memeriksa.value = false }
  await bacaSemua(antre)
}
const perluBacaUlang = computed(() => berkas.value.filter(b => b.folder && (b.galat || b.periksa?.status === 'periksa')))
async function bacaUlangBermasalah() {
  if (memeriksa.value || memuat.value || !perluBacaUlang.value.length) return
  const antre = perluBacaUlang.value
  for (const b of antre) Object.assign(b, { file: null, trx: [], jumlah: 0, periksa: null, galat: '', catatan: '', hal: null })
  pesanFolder.value = `Membaca ulang ${antre.length} berkas yang gagal/PERIKSA…`
  await bacaSemua(antre, { tanpaCache: true })
  pesanFolder.value = `Selesai membaca ulang ${antre.length} berkas.`
}
// Ringkasan untuk tab langkah di halaman induk, mis. "12 berkas · 2 PERIKSA".
watch(() => teksRingkas(berkas.value), v => emit('ringkas', v), { immediate: true })
watch(() => (berkas.value.length && siap.value ? bagian.value : null), v => emit('hasil', v), { immediate: true })
const belumDiisi = computed(() => [['Total pendapatan', adaTotalK.value], ['Total HPP', adaTotalD.value], ['total minimal satu pos beban usaha', adaTotalB.value]]
  .filter(x => !x[1]).map(x => x[0]))
const teks = computed(() => berkas.value.length && siap.value ? notepadSampling(bagian.value, { berkas: berkas.value, opsi: opsi.value, kelengkapan: kelengkapan.value }) : '')
const nTrx = computed(() => berkas.value.reduce((s, b) => s + b.jumlah, 0))
const transferSendiri = computed(() => cekTransferSendiri(bagian.value.pendapatan?.rows || [], namaPt.value))
const overbookCek = computed(() => semua.value.filter(r => r.perluCek === 'overbooking'))
const jumlahDari = rows => rows.reduce((s, r) => s + r.nominal, 0)
const pct = (a, b) => b > 0 ? `${(a / b * 100).toLocaleString('id-ID', { maximumFractionDigits: 1 })}%` : ''

function simpan(blob, nama) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = nama
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
const unduh = () => simpan(new Blob([teks.value], { type: 'text/plain;charset=utf-8' }), namaUnduhan(namaPt.value, 'Rekening Koran', 'txt'))
// Excel: sheet Info, Pendapatan, HPP (tanggal dan nominal sebagai angka Excel, baris TOTAL).
const isiExcel = () => berkasXlsx(bagian.value, { berkas: berkas.value, opsi: opsi.value, kelengkapan: kelengkapan.value })
const unduhExcel = () => simpan(new Blob([isiExcel()], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), namaUnduhan(namaPt.value, 'Rekening Koran', 'xlsx'))
// Untuk tab "Unduh semua dokumen": Excel hasil (null bila belum ada hasil).
// tambah: berkas rekening koran yang diunggah di tab lain (Pendapatan/Invoice) diteruskan ke sini.
defineExpose({ dokumen: () => (berkas.value.length && siap.value ? isiExcel() : null), tambah })
async function salin() {
  try { await navigator.clipboard.writeText(teks.value); tersalin.value = true; setTimeout(() => { tersalin.value = false }, 1500) } catch {}
}
</script>

<template>
  <section class="smp">
    <header>
      <p class="small ket">Unggah mutasi rekening koran untuk disaring menjadi Pendapatan (credit), HPP (debit), dan (opsional) Beban Usaha. Hasilnya bisa diunduh sebagai Excel/teks atau langsung diproses ke tab Pendapatan &amp; HPP. Berkas dibaca di browser ini saja dan tidak dikirim ke server.</p>
    </header>

    <div class="zona" :class="{ seret }" @dragover.prevent="seret = true" @dragleave.prevent="seret = false" @drop.prevent="lepas">
      <label class="unggah">
        <input type="file" :accept="AKSEN_TERIMA" multiple class="sr-only" @change="pilih">
        <span>{{ memuat ? `Membaca ${memuat} berkas…` : 'Unggah rekening koran' }}</span>
      </label>
      <label class="unggah">
        <input type="file" webkitdirectory multiple class="sr-only" @change="pilih">
        <span>Unggah folder</span>
      </label>
      <button v-if="bisaFolder" type="button" class="btn" @click="tambahFolder">Tambah folder tersambung</button>
      <label class="cek small">Nama PT <input v-model="namaPt" class="field" list="smp-pt-tersimpan" placeholder="PT ... (untuk nama berkas unduhan)" aria-label="Nama PT untuk nama berkas unduhan"></label>
      <label v-if="ptTersimpan.length" class="cek small">Ganti PT
        <select class="field" :value="''" aria-label="Pilih PT tersimpan" @change="pilihPt($event.target.value); $event.target.value = ''">
          <option value="">pilih PT tersimpan…</option>
          <option v-for="p in ptTersimpan" :key="p.kunci" :value="p.nama">{{ p.nama }} ({{ p.berkas }} berkas)</option>
        </select></label>
      <button v-if="ptAktifTersimpan" type="button" class="btn" title="Hapus simpanan PT ini dari daftar PT tersimpan di browser (berkas asli tidak terhapus)" @click="hapusPtTersimpan(ptAktifTersimpan)">Hapus PT</button>
      <button type="button" class="btn" title="Kosongkan Nama PT dan daftar berkas untuk PT lain; simpanan PT ini tetap" @click="ptBaru">PT baru</button>
      <datalist id="smp-pt-tersimpan"><option v-for="p in ptTersimpan" :key="p.kunci" :value="p.nama">{{ p.berkas }} berkas tersimpan</option></datalist>
      <div v-if="memuat && kemajuan.total" class="small kemajuan">
        <progress :value="kemajuan.selesai" :max="kemajuan.total" />
        {{ kemajuan.selesai }}/{{ kemajuan.total }} halaman{{ kemajuan.sisa ? ` · ${kemajuan.sisa}` : '' }}
      </div>
      <span class="small muted">Pilih banyak berkas sekaligus, unggah folder, atau seret berkas/folder ke kotak ini. Dari folder, bank dan nomor rekening diambil dari nama folder (mis. BANK BSI 3305). Berkas baru ditambahkan ke daftar. PDF e-statement, PDF hasil scan, foto/gambar (JPG, PNG), CSV, atau Excel (.xlsx). Scan dan foto dibaca dengan OCR, beberapa halaman sekaligus sesuai kemampuan komputer; angka yang salah baca dikoreksi dari saldo, sisanya ditandai untuk dicek.</span>
    </div>
    <div v-if="folder.length || pesanFolder" class="alat folder small">
      <template v-if="folder.length">
        <b>Folder tersambung:</b>
        <span v-for="f in folder" :key="f.id" class="chip">{{ f.nama }} <button type="button" class="btn kecil" :aria-label="`Lepas folder ${f.nama}`" @click="lepasFolder(f)">Lepas</button></span>
        <button type="button" class="btn" :disabled="memeriksa" @click="periksaPembaruan()">{{ memeriksa ? 'Memeriksa…' : 'Periksa pembaruan' }}</button>
        <button v-if="perluBacaUlang.length" type="button" class="btn" :disabled="memeriksa || memuat > 0" title="Baca ulang berkas folder tersambung yang gagal atau berstatus PERIKSA (mis. setelah pembaruan pembaca)" @click="bacaUlangBermasalah">Baca ulang PERIKSA ({{ perluBacaUlang.length }})</button>
        <button v-if="bisaFolder" type="button" class="btn" title="Lepas semua folder lalu pilih folder lain (mis. tahun lain)" @click="gantiFolder">Ganti folder</button>
        <button type="button" class="btn" @click="lepasSemuaFolder()">Lepas semua</button>
      </template>
      <span v-if="pesanFolder" class="muted">{{ pesanFolder }}</span>
      <span v-if="folder.length" class="muted">Hasil baca disimpan di browser ini untuk {{ namaPt }}; pilih lagi dari daftar PT tersimpan setelah halaman dimuat ulang.</span>
    </div>
    <div v-if="!namaPt.trim() && ptTersimpan.length" class="alat folder small">
      <b>PT tersimpan:</b>
      <span v-for="p in ptTersimpan" :key="p.kunci" class="chip">
        {{ p.nama }}<span class="muted"> · {{ p.namaFolder?.length ? p.namaFolder.join(', ') : 'tanpa folder' }} · {{ p.berkas }} berkas</span>
        <button type="button" class="btn kecil" :aria-label="`Buka ${p.nama}`" @click="pilihPt(p.nama)">Buka</button>
        <button type="button" class="btn kecil" :aria-label="`Hapus simpanan ${p.nama}`" @click="hapusPtTersimpan(p)">Hapus</button>
      </span>
    </div>
    <div v-if="adaTerkunci" class="alat">
      <label for="smpsandi" class="small">Kata sandi PDF</label>
      <input id="smpsandi" v-model="sandi" type="password" class="field" autocomplete="off">
      <button type="button" class="btn" @click="bacaUlang">Baca ulang</button>
    </div>
    <p v-if="berkas.length" class="small muted">Bank dan rekening terdeteksi otomatis per berkas; ubah di daftar berkas bila keliru.
      <span v-if="tanpaBank" class="err">{{ tanpaBank }} berkas belum ada banknya: isi di daftar berkas.</span></p>
    <details v-if="perBank.length" class="daftar small">
      <summary><b>Cek saldo laporan keuangan</b> <span class="muted">(opsional: saldo awal dan akhir {{ tahunLapkeu }} per rekening, dari catatan kas dan setara kas)</span></summary>
      <table class="berkas">
        <tbody>
          <tr v-for="c in cekLapkeu" :key="c.akun">
            <td>{{ c.akun }}</td>
            <td v-for="k in ['awal', 'akhir']" :key="k">
              <label class="cek small">Saldo {{ k }} <input v-model="c.isi[k]" class="field angka" inputmode="numeric" placeholder="lapkeu" :aria-label="`Saldo ${k} laporan keuangan ${c.akun}`"></label>
              <div class="small">terbaca {{ c.baca[k] == null ? '-' : rupiah(c.baca[k]) }}
                <span v-if="c[k]" :class="c[k].cocok ? 'ok' : 'err'">{{ c[k].cocok ? 'COCOK' : c[k].selisih == null ? 'tidak terbaca' : `selisih ${rupiah(c[k].selisih)}` }}</span></div>
            </td>
          </tr>
        </tbody>
      </table>
      <span class="muted">Saldo awal = saldo sebelum transaksi pertama {{ tahunLapkeu }}, saldo akhir = saldo transaksi terakhir {{ tahunLapkeu }} dari berkas yang diunggah. Bila tidak cocok, ada bulan yang belum diunggah, baris terlewat, atau angka salah baca.</span>
    </details>
    <details v-if="berkas.length" class="daftar small" open>
      <summary>
        <b>{{ berkas.length }} berkas</b> · {{ nTrx.toLocaleString('id-ID') }} transaksi terbaca ·
        <span :class="adaMasalah ? 'err' : semuaCocok ? 'ok' : 'muted'">{{ ringkasBerkas }}</span>
        <span class="muted">&nbsp;(klik untuk menutup atau membuka daftar)</span>
      </summary>
      <label v-if="nPerluPeriksa" class="small cek saring"><input v-model="hanyaPeriksa" type="checkbox"> Tampilkan hanya yang PERIKSA ({{ nPerluPeriksa }})</label>
      <table class="berkas">
        <tbody v-for="k in kelompok" :key="k.kunci">
          <tr class="kepala">
            <th colspan="6" scope="rowgroup"><b>{{ k.nama }}</b>
              <span class="muted"> · {{ ringkasKelompok(k) }}</span></th>
          </tr>
          <template v-for="{ b, no } in k.tampil" :key="b.id">
            <tr>
              <td class="muted num">{{ no }}.</td>
              <td>{{ b.nama }}</td>
              <td class="akun"><input v-model.lazy="b.bank" class="field bank" :class="{ wajib: !b.bank?.trim() && b.jumlah }" placeholder="bank" :aria-label="`Bank ${b.nama}`">
                <input v-model.lazy="b.rekening" class="field rek" placeholder="no. rekening" :aria-label="`Nomor rekening ${b.nama}`"></td>
              <td class="num muted">{{ b.jumlah }} transaksi</td>
              <td :class="bermasalah(b) ? 'err' : b.periksa?.status === 'cocok' ? 'ok' : 'muted'">
                {{ b.catatan ? 'CATATAN' : b.galat ? 'gagal dibaca' : tercakupOleh(b) ? 'TERCAKUP' : b.periksa?.status === 'cocok' ? `COCOK ${b.periksa.cocok}/${b.periksa.diuji}` : dilewati(b) ? 'DILEWATI (baris hilang)' : b.periksa?.status === 'periksa' ? 'PERIKSA' : b.periksa ? 'tak bisa diperiksa' : (b.proses || 'membaca…') }}
                <span v-if="b.ocr" class="muted"> · OCR{{ b.koreksi ? `, ${b.koreksi} dikoreksi` : '' }}</span>
              </td>
              <td>
                <button v-if="b.periksa?.status === 'periksa' && !tercakupOleh(b)" type="button" class="btn kecil" @click="tukarLewati(b)">{{ dilewati(b) ? 'Buka' : 'Lewati' }}</button>
                <button type="button" class="btn kecil" :aria-label="`Hapus ${b.nama}`" @click="hapus(b.id)">Hapus</button>
              </td>
            </tr>
            <tr v-if="tercakupOleh(b)">
              <td></td>
              <td colspan="5" class="rinci small muted">Berkas ini isinya sama dengan {{ tercakupOleh(b) }} — tidak masuk perhitungan dan tidak perlu revisi.</td>
            </tr>
            <tr v-if="b.catatan">
              <td></td>
              <td colspan="5" class="rinci small">Catatan: {{ b.catatan }}</td>
            </tr>
            <tr v-if="!dilewati(b) && (b.galat || b.periksa?.status === 'periksa' || b.koreksi || b.trx.some(x => x.ditambah))">
              <td></td>
              <td colspan="5" class="rinci">
                <span v-if="b.galat" class="err">{{ b.galat }}</span>
                <template v-else>
                  <ul v-if="butirPeriksa(b.periksa).length" class="butir"><li v-for="(x, i) in butirPeriksa(b.periksa)" :key="i" :class="x.ok ? 'ok' : 'err'">{{ x.teks }}</li></ul>
                  <span v-else class="muted">{{ ringkasPeriksa(b.periksa) }}</span>
                  <template v-if="b.periksa?.putus.length">
                    <p class="small">Baris dengan selisih saldo (bisa diterapkan otomatis dengan tombol di samping):
                      <button v-if="putusTampil(b).tampil.some(t => saranAman(b.periksa, t))" type="button" class="btn kecil" @click="pakaiSemuaSelisih(b)">Terapkan semua saran selisih</button>
                      <button v-if="putusTampil(b).lewat" type="button" class="btn kecil" @click="tampilPutusKecil = !tampilPutusKecil">{{ tampilPutusKecil ? 'Lewati' : 'Tampilkan' }} {{ putusTampil(b).lewat }} baris kecil (&lt; Rp5 jt)</button>
                    </p>
                    <p v-if="!putusTampil(b).tampil.length" class="small muted">Semua {{ putusTampil(b).lewat }} baris putus di bawah Rp5 juta (dilewati otomatis; tidak memengaruhi sampling).</p>
                    <ul v-else class="betul">
                      <li v-for="(t, i) in putusTampil(b).tampil.slice(0, 15)" :key="i">
                        {{ t.tgl }} · {{ (t.ket || '').slice(0, 50) }} ·
                        <input :value="t.asal.nominal.toLocaleString('id-ID')" class="field angka" inputmode="numeric" :aria-label="`Nominal ${t.tgl}`" @change="ubahTrx(b, t.asal, 'nominal', $event.target.value)">
                        <select :value="t.asal.arah" class="field pilih" :aria-label="`Arah ${t.tgl}`" @change="ubahTrx(b, t.asal, 'arah', $event.target.value)"><option value="K">kredit</option><option value="D">debit</option></select>
                        <span class="muted">saldo tercetak {{ rupiah(t.saldo) }}, seharusnya {{ rupiah(t.harap) }} (tercetak {{ teksSelisih(t.selisih) }})</span>
                        <button v-if="saranAman(b.periksa, t)" type="button" class="btn kecil" title="Isi nominal dan arah otomatis dari selisih saldo tercetak terhadap saldo sebelumnya" @click="pakaiSelisih(b, t)">Pakai {{ saranAman(b.periksa, t).arah === 'K' ? 'kredit' : 'debit' }} {{ rupiah(saranAman(b.periksa, t).nominal) }}</button>
                        <button v-if="barisTerlewat(b.trx, b.info, t)" type="button" class="btn kecil" @click="tambahTerlewat(b, t)">Tambah baris terlewat{{ (r => (r.baris.no ? ` No ${r.baris.no}` : '') + ` (${r.baris.tgl === r.baris.tglSampai ? r.baris.tgl : `${r.baris.tgl.slice(0, 5)}–${r.baris.tglSampai}`})`)(barisTerlewat(b.trx, b.info, t)) }}: {{ t.selisih > 0 ? 'kredit' : 'debit' }} {{ rupiah(Math.abs(t.selisih)) }}</button>
                      </li>
                      <li v-if="putusTampil(b).tampil.length > 15">dan {{ putusTampil(b).tampil.length - 15 }} baris lain</li>
                    </ul>
                    <span class="muted">Selisih saldo dapat terjadi karena baris terpotong pada hasil scan atau salah baca angka.</span>
                  </template>
                  <div v-if="b.trx.some(x => x.manual)" class="small">
                    Baris yang Anda tambahkan (isi tanggal dan keterangan sesuai dokumen asli):
                    <ul><li v-for="(t, i) in b.trx.filter(x => x.manual)" :key="i">
                      <span v-if="t.no">No {{ t.no }} · </span>
                      <input :value="t.tgl" class="field tgl" placeholder="dd/mm/yyyy" :aria-label="`Tanggal baris tambahan ${i + 1}`" @change="ubahTrx(b, t, 'tgl', $event.target.value)">
                      <input :value="t.ket" class="field ket" placeholder="keterangan" :aria-label="`Keterangan baris tambahan ${i + 1}`" @change="ubahTrx(b, t, 'ket', $event.target.value)">
                      · {{ t.arah === 'K' ? 'kredit' : 'debit' }} {{ rupiah(t.nominal) }}
                    </li></ul>
                  </div>
                  <div v-if="b.trx.some(x => x.ditambah && !x.manual)" class="small err">
                    Baris tidak ada di dokumen (terpotong/terlewat saat scan), ditambahkan otomatis karena sesuai saldo akhir dan total di kop. Cek dokumen asli:
                    <ul><li v-for="(t, i) in b.trx.filter(x => x.ditambah && !x.manual)" :key="i">{{ t.tgl }} · {{ t.arah === 'K' ? 'kredit' : 'debit' }} {{ rupiah(t.nominal) }} · saldo {{ rupiah(t.saldo) }}</li></ul>
                  </div>
                  <details v-if="b.koreksi" class="small">
                    <summary>{{ b.koreksi }} angka hasil OCR dikoreksi otomatis dari rantai saldo</summary>
                    <ul><li v-for="(t, i) in b.trx.filter(x => x.koreksi)" :key="i">{{ t.tgl }} · {{ (t.ket || '').slice(0, 50) }} · {{ t.koreksi }}</li></ul>
                  </details>
                </template>
              </td>
            </tr>
          </template>
        </tbody>
      </table>
      <button type="button" class="btn kecil" @click="kosongkan">Kosongkan semua</button>
    </details>

    <fieldset class="isian">
      <legend class="small">Target sampel</legend>
      <div class="baris-target">
        <label class="cek small">Total pendapatan <input v-model="totalPendapatan" class="field angka" :class="{ wajib: !adaTotalK }" inputmode="numeric" placeholder="mis. 10.000.000.000" required aria-required="true"></label>
        <label class="cek small"><input v-model="pakaiSampelK" type="checkbox" aria-label="Pakai sampel persen pendapatan"> Sampel</label>
        <span class="cek small"><input v-model.number="persenPendapatan" type="number" min="1" max="100" class="field pct" :disabled="!pakaiSampelK" aria-label="Persen sampel pendapatan"> %</span>
        <label class="cek small"><input v-model="pakaiK" type="checkbox" aria-label="Pakai nominal minimal pendapatan"> Minimal Rp</label>
        <input v-model="batasKTeks" class="field angka" :disabled="!pakaiK" inputmode="numeric" placeholder="5.000.000" aria-label="Nominal minimal pendapatan">
        <label class="cek small"><input v-model="pakaiBulatK" type="checkbox" aria-label="Wajib bulat pendapatan"> Bulat</label>
        <select v-model.number="bulatK" class="field pilih" :disabled="!pakaiBulatK" aria-label="Pola bulat pendapatan"><option v-for="[v, l] in POLA_WAJIB" :key="v" :value="v">{{ l }}</option></select>
        <label class="cek small" title="Mutasi lain dari nama yang sudah terpilih ikut walau di bawah nominal minimal, paling kecil Rp5 juta"><input v-model="pendSatuNama" type="checkbox" aria-label="Pendapatan nama sama ikut walau di bawah minimal"> Nama sama ikut</label>
      </div>
      <div class="baris-target">
        <label class="cek small">Total HPP <input v-model="totalHpp" class="field angka" :class="{ wajib: !adaTotalD }" inputmode="numeric" placeholder="mis. 9.000.000.000" required aria-required="true"></label>
        <label class="cek small"><input v-model="pakaiSampelD" type="checkbox" aria-label="Pakai sampel persen HPP"> Sampel</label>
        <span class="cek small"><input v-model.number="persenHpp" type="number" min="1" max="100" class="field pct" :disabled="!pakaiSampelD" aria-label="Persen sampel HPP"> %</span>
        <label class="cek small"><input v-model="pakaiD" type="checkbox" aria-label="Pakai nominal minimal HPP"> Minimal Rp</label>
        <input v-model="batasDTeks" class="field angka" :disabled="!pakaiD" inputmode="numeric" placeholder="5.000.000" aria-label="Nominal minimal HPP">
        <label class="cek small"><input v-model="pakaiBulatD" type="checkbox" aria-label="Wajib bulat HPP"> Bulat</label>
        <select v-model.number="bulatD" class="field pilih" :disabled="!pakaiBulatD" aria-label="Pola bulat HPP"><option v-for="[v, l] in POLA_WAJIB" :key="v" :value="v">{{ l }}</option></select>
        <label class="cek small" title="Mutasi lain dari nama yang sudah terpilih ikut walau di bawah nominal minimal, paling kecil Rp5 juta"><input v-model="hppSatuNama" type="checkbox" aria-label="HPP nama sama ikut walau di bawah minimal"> Nama sama ikut</label>
      </div>
      <div class="baris-target">
        <label class="cek small"><input v-model="pakaiBeban" type="checkbox" aria-label="Pakai beban usaha"> Beban usaha per pos <span class="muted">{{ pakaiBeban ? `(total ${rupiah(totalBebanPos)})` : '(tidak dipakai)' }}</span></label>
        <label v-if="pakaiBeban" class="cek small">Sampel <input v-model.number="persenBeban" type="number" min="1" max="100" class="field pct" aria-label="Persen sampel beban usaha"> % tiap pos</label>
      </div>
      <div v-if="pakaiBeban" class="grid-pos">
        <label v-for="[k] in KATEGORI_BEBAN" :key="k" class="cek small">{{ k.replace(/^Beban /, '') }}
          <input v-model="totalPos[k]" class="field angka" :class="{ wajib: !adaTotalB }" inputmode="numeric" placeholder="0" :aria-label="`Total ${k}`"></label>
      </div>
      <span class="small muted">Bawaan tab Rekening Koran mengambil semua transaksi yang lolos kriteria (tanpa potong %); pemilihan sampel 50%–65% dilakukan di tab Pendapatan &amp; HPP. Tetap isi Total pendapatan dan Total HPP laporan keuangan supaya target otomatis terisi di tab berikutnya (centang Sampel di sini hanya bila ingin membatasi % sejak awal). Beban usaha opsional: isi pos yang ada di laporan.</span>
    </fieldset>
    <div class="alat">
      <label class="small cek">Periode <input v-model="dari" type="date" class="field tgl" aria-label="Periode dari"> s.d. <input v-model="sampai" type="date" class="field tgl" aria-label="Periode sampai"> <span class="muted">(transaksi Desember setelah tanggal 15 tidak dimasukkan)</span></label>
      <div class="seg" role="group" aria-label="Urutkan hasil">
        <span class="small muted">Urutkan</span>
        <button v-for="[k, l] in [['tanggal', 'Tanggal'], ['nominal', 'Nominal terbesar'], ['nama', 'Nama']]" :key="k" type="button" :aria-pressed="String(urut[k])" @click="sakelar(k)">{{ l }}</button>
        <span v-if="urut.nama || (urut.tanggal && urut.nominal)" class="small muted">{{ [urut.nama ? 'dikelompokkan per nama (total terbesar dulu, dengan subtotal)' : '', urut.tanggal && urut.nominal ? 'per bulan, terbesar dulu' : ''].filter(Boolean).join('; ') }}</span>
      </div>
      <label class="small cek"><input v-model="hanyaKategori" type="checkbox"> HPP hanya yang berkategori</label>
    </div>
    <details class="small muted kriteria">
      <summary>Masuk: pendapatan {{ teksMinimal(batasK) }}, HPP {{ teksMinimal(batasD) }}; dibuang setoran tunai, refund, pindah buku, haji. <span class="lihat">Lihat aturan saringan</span></summary>
      <p>Masuk: pendapatan {{ teksMinimal(batasK) }}, HPP {{ teksMinimal(batasD) }}; beban usaha (bila dicentang) diambil berapa pun nominalnya. Bulat ribuan = tiga angka terakhir 000 (pola 000.000 dan 000.000.000 ikut masuk; 10.250.000 masuk, 10.000.800 tidak); jutaan = enam angka terakhir 000.000; miliaran = sembilan angka terakhir 000.000.000. Dibuang: setoran tunai, refund/pengembalian dana, pinjaman (angsuran/pencairan/akad), pindah buku/pemindahan dana, transaksi haji (yang dicari hanya umroh; remark yang menyebut haji dan umroh tetap masuk). HPP yang remark-nya menyebut {{ KATEGORI_HPP.map(k => k[0]).join(', ') }} diberi tanda kategori dan didahulukan. Debit untuk {{ KATEGORI_BEBAN.map(k => k[0].replace(/^Beban /, '').toLowerCase()).join('; ') }} masuk beban usaha; debit lain masuk HPP (tanpa kata kunci: vendor bila penerimanya badan usaha, perorangan bila orang).</p>
    </details>

    <template v-if="nTrx">
      <div class="lengkap small">
        <p>{{ trxUnik.length }} transaksi terbaca{{ unik.ganda.length ? ' (setelah ganda dibuang)' : '' }} = {{ semua.length }} lolos saringan + {{ nBuang }} dibuang.</p>
        <p :class="kosong.length ? 'err' : 'ok'">{{ kosong.length
          ? `Tidak ada transaksi di ${perBank.length > 1 ? kosongBank.map(x => `${x.bank || 'tanpa bank'}: ${x.bulan.map(namaBulan).join(', ')}`).join('; ') : kosong.map(namaBulan).join(', ')}: rekening koran bulan itu belum diunggah atau gagal dibaca.`
          : 'Semua bulan dalam periode ada transaksinya.' }}</p>
        <p v-if="teksHaji(buang.jumlah.haji)">{{ teksHaji(buang.jumlah.haji) }}</p>
        <details v-if="unik.ganda.length">
          <summary class="err">{{ unik.ganda.length }} transaksi sama muncul di dua berkas (periode tumpang tindih), dihitung sekali</summary>
          <ul><li v-for="(t, i) in unik.ganda" :key="i">{{ t.tgl }} · {{ (t.ket || '').slice(0, 60) }} · {{ rupiah(t.nominal) }}: di {{ t.berkas }}, sama dengan {{ t.sama }}</li></ul>
        </details>
        <details>
          <summary>Dibuang: {{ Object.entries(buang.hitung).map(([a, n]) => `${a} ${n}`).join(', ') || 'tidak ada' }}</summary>
          <table class="ring" aria-label="Total dibuang per alasan">
            <thead><tr><th>Alasan</th><th class="num">Kredit (pendapatan)</th><th class="num">Debit (HPP)</th></tr></thead>
            <tbody>
              <tr v-for="(j, a) in buang.jumlah" :key="a">
                <th scope="row">{{ a }}</th>
                <td v-for="arah in ['K', 'D']" :key="arah" class="num" :class="{ muted: !j[arah].n }">{{ j[arah].n ? `${j[arah].n} · ${rupiah(j[arah].nominal)}` : '–' }}</td>
              </tr>
              <tr class="tebal">
                <th scope="row">Total dibuang</th>
                <td v-for="arah in ['K', 'D']" :key="arah" class="num">{{ buang.total[arah].n }} · {{ rupiah(buang.total[arah].nominal) }}</td>
              </tr>
            </tbody>
          </table>
          <p class="muted">Daftar di bawah hanya yang nominalnya di atas minimal (pendapatan {{ teksMinimal(batasK) }}, HPP {{ teksMinimal(batasD) }}), supaya bisa dicek tidak ada yang salah buang.</p>
          <table v-if="buang.baris.length" class="ring">
            <thead><tr><th>Tanggal</th><th>Remark</th><th>Arah</th><th class="num">Nominal</th><th>Alasan</th></tr></thead>
            <tbody>
              <tr v-for="(t, i) in buang.baris" :key="i">
                <td>{{ t.tgl }}</td><td>{{ (t.ket || '').slice(0, 70) }}</td><td>{{ t.arah === 'K' ? 'kredit' : t.arah === 'D' ? 'debit' : '?' }}</td>
                <td class="num">{{ rupiah(t.nominal) }}</td><td>{{ t.alasanBuang }}</td>
              </tr>
            </tbody>
          </table>
        </details>
      </div>
      <p v-if="!siap" class="err">Isi {{ belumDiisi.join(', ') }} di kotak Target sampel dulu. Hasil sampling muncul setelah semuanya diisi.</p>
      <template v-else>
      <table class="ring small">
        <thead><tr><th></th><th class="num">Lolos saringan</th><th class="num">Sampel</th><th class="num">Target</th><th class="num">% dari total</th></tr></thead>
        <tbody>
          <tr v-for="[k, nama] in [['pendapatan', 'Pendapatan (credit)'], ['hpp', 'HPP (debit)'], ['beban', 'Beban usaha (debit)']].filter(([k]) => bagian[k])" :key="k">
            <th scope="row">{{ nama }}</th>
            <td class="num">{{ bagian[k].nLayak }} · {{ rupiah(bagian[k].layak) }}</td>
            <td class="num">{{ bagian[k].rows.length }} · {{ rupiah(jumlahDari(bagian[k].rows)) }}</td>
            <td class="num" :class="{ muted: !bagian[k].target }">{{ bagian[k].semua ? 'tanpa sampel (semua)' : bagian[k].target ? `${bagian[k].persen}% · ${rupiah(bagian[k].target)}` : `isi total ${k === 'hpp' ? 'HPP' : k === 'beban' ? 'beban usaha' : k} di atas` }}</td>
            <td class="num" :class="{ muted: !bagian[k].total }">{{ pct(jumlahDari(bagian[k].rows), bagian[k].total) || '–' }}</td>
          </tr>
          <tr v-for="p in bagian.beban?.pos || []" :key="p.kategori" class="pos">
            <th scope="row">{{ p.kategori.replace(/^Beban /, '') }}</th>
            <td class="num">{{ p.nLayak }} · {{ rupiah(p.layak) }}</td>
            <td class="num">{{ p.rows.length }} · {{ rupiah(jumlahDari(p.rows)) }}</td>
            <td class="num">{{ bagian.beban.persen }}% · {{ rupiah(p.target) }}</td>
            <td class="num" :class="{ err: jumlahDari(p.rows) < p.target }">{{ pct(jumlahDari(p.rows), p.total) || '–' }}</td>
          </tr>
        </tbody>
      </table>
      <p v-for="p in (bagian.beban?.pos || []).filter(x => x.layak < x.target)" :key="p.kategori" class="small err">
        {{ p.kategori }}: yang terbaca di rekening koran {{ rupiah(p.layak) }}, kurang dari target {{ rupiah(p.target) }}. Cek remark pos ini atau tambahkan rekening koran lain.</p>
      <p v-for="k in ['pendapatan', 'hpp']" v-show="bagian[k].total && bagian[k].layak < bagian[k].target" :key="k" class="small err">
        Transaksi {{ k === 'beban' ? 'beban usaha' : k }} yang lolos saringan ({{ rupiah(bagian[k].layak) }}) kurang dari target {{ rupiah(bagian[k].target) }}: tambahkan rekening koran lain atau longgarkan kriteria.</p>
      <details v-if="transferSendiri.length" class="small err">
        <summary>Perhatian audit KAP: {{ transferSendiri.length }} transaksi masuk ({{ rupiah(jumlahDari(transferSendiri)) }}) memakai nama pengirim mirip {{ namaPt }} — pastikan bukan pindah buku antar rekening sendiri</summary>
        <ul><li v-for="(t, i) in transferSendiri.slice(0, 15)" :key="i">{{ t.tgl }} · {{ rupiah(t.nominal) }} · {{ (t.ket || '').slice(0, 70) }}</li></ul>
      </details>
      <details v-if="overbookCek.length" class="small err">
        <summary>Perlu dicek: {{ overbookCek.length }} transaksi overbooking ({{ rupiah(jumlahDari(overbookCek)) }}) berisi keterangan pembelian/pelunasan — pastikan bukan pindah buku internal</summary>
        <ul><li v-for="(t, i) in overbookCek.slice(0, 15)" :key="i">{{ t.tgl }} · {{ t.arah === 'K' ? 'Kredit' : 'Debit' }} · {{ rupiah(t.nominal) }} · {{ (t.ket || '').slice(0, 70) }}</li></ul>
      </details>
      <div class="alat">
        <button type="button" class="btn" @click="unduhExcel">Unduh Excel</button>
        <button type="button" class="btn" @click="unduh">Unduh .txt</button>
        <button type="button" class="btn" @click="salin">{{ tersalin ? 'Tersalin' : 'Salin teks' }}</button>
        <span class="small muted">{{ nTrx }} transaksi terbaca dari {{ berkas.length }} berkas</span>
        <button type="button" class="btn" title="Susun keberangkatan dari HPP urut tanggal, pendapatan mengikuti, lalu unduh Excel Pendapatan &amp; HPP" @click="emit('otomatis')">Buat otomatis Pendapatan &amp; HPP</button>
        <button type="button" class="btn lanjut" @click="emit('lanjut')">Kirim ke Pendapatan &amp; HPP →</button>
      </div>
      <label for="smpteks" class="sr-only">Hasil teks</label>
      <textarea id="smpteks" class="hasil" :value="teks" readonly spellcheck="false" wrap="off"></textarea>
      <p class="small muted">Hasil pembacaan otomatis disusun langsung dari berkas yang diunggah.</p>
      </template>
    </template>
  </section>
</template>

<style scoped>
.smp{display:grid;gap:12px}
.small{font-size:12px}.muted{color:var(--ink-2)}.err{color:var(--strong)}
.ket{margin:4px 0 2px;max-width:820px}
header p{margin:0}
.kriteria{margin:0;max-width:880px}.kriteria summary{cursor:pointer}.kriteria .lihat{color:var(--accent);text-decoration:underline}.kriteria p{margin:4px 0 0}
.saring{margin-bottom:4px}
.berkas .kepala th{text-align:left;font-weight:normal;padding:8px 0 2px;border-bottom:1px solid var(--rule-2)}
.berkas tbody:first-of-type .kepala th{padding-top:0}
.alat{display:flex;flex-wrap:wrap;gap:10px;align-items:center}
.folder .chip{display:inline-flex;gap:6px;align-items:center;border:1px solid var(--rule);border-radius:6px;padding:2px 4px 2px 8px}
.zona{display:flex;flex-wrap:wrap;gap:12px;align-items:center;border:1.5px dashed var(--rule);border-radius:8px;padding:14px}
.zona.seret{border-color:var(--accent);background:var(--accent-soft)}
.isian{display:flex;flex-wrap:wrap;gap:10px 16px;align-items:center;border:1px solid var(--rule);border-radius:8px;padding:10px 12px;margin:0}
.isian legend{padding:0 4px;color:var(--ink-2)}
.seg{display:flex;gap:4px;align-items:center}
.seg button{border:1px solid var(--rule);background:var(--sheet);color:var(--ink-2);border-radius:16px;padding:4px 12px;cursor:pointer;font:600 12.5px var(--f-body)}
.seg button[aria-pressed="true"]{background:var(--accent);color:var(--accent-ink);border-color:var(--accent)}
.cek{display:flex;gap:5px;align-items:center}
.unggah{display:inline-block;cursor:pointer;background:var(--accent);color:var(--accent-ink);border-radius:6px;padding:8px 16px;font:700 13px var(--f-body)}
.unggah:focus-within{outline:2px solid var(--accent);outline-offset:2px}
.btn{border:1px solid var(--rule);background:var(--sheet);color:var(--ink);border-radius:6px;padding:5px 12px;cursor:pointer;font:600 12.5px var(--f-body)}
.btn.kecil{padding:2px 8px;font-size:12px}
.btn.lanjut{margin-left:auto;background:var(--accent);color:var(--accent-ink);border-color:var(--accent)}
.field{min-width:180px}
.field.kecil{min-width:0;width:110px}
.field.bank{min-width:0;width:72px;padding:1px 6px}
.field.rek{min-width:0;width:150px;padding:1px 6px}
.field.tgl{min-width:0;width:100px;padding:1px 6px}
.field.ket{min-width:0;width:260px;max-width:100%;padding:1px 6px}
.akun{white-space:nowrap}
.field.tgl{min-width:0;width:150px}
.field.angka{min-width:0;width:160px;font-family:var(--f-data);text-align:right}
.field.angka:disabled,.field.pilih:disabled,.field.pct:disabled{opacity:.45;cursor:not-allowed}
.field.pct{min-width:0;width:64px}
.field.wajib{border-color:var(--strong);background:var(--strong-bg)}
.field.pilih{min-width:0;width:auto}
.baris-target{display:flex;flex-wrap:wrap;gap:6px 10px;align-items:center}
.baris-target > label{white-space:nowrap}
.grid-pos{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:6px 12px}
.grid-pos label{justify-content:space-between}
.ring .pos th{font-weight:normal;padding-left:18px}
.ring .tebal th,.ring .tebal td{font-weight:600}
.ok{color:var(--good)}
.daftar{border:1px solid var(--rule);border-radius:8px;padding:8px 12px}
.daftar summary{cursor:pointer}
.daftar[open] summary{margin-bottom:6px}
.berkas{border-collapse:collapse;margin-bottom:6px}
.berkas td{padding:2px 10px 2px 0;vertical-align:middle}
.berkas .rinci{display:grid;gap:3px;padding:2px 0 6px 10px;border-left:3px solid var(--strong)}
.berkas .rinci ul{margin:0;padding-left:16px;color:var(--ink)}
.ring{border-collapse:collapse;max-width:760px}
.lengkap{display:grid;gap:4px}.lengkap p{margin:0}.lengkap .ok{color:var(--good)}
.lengkap summary{cursor:pointer}.lengkap ul{margin:4px 0;padding-left:18px}.lengkap .ring{margin-top:4px}
.ring th,.ring td{padding:5px 10px;border-bottom:1px solid var(--rule-2);text-align:left}
.ring thead th{color:var(--ink-2);font-weight:600}
.num{text-align:right;font-family:var(--f-data)}
.ring th.num{text-align:right}
.hasil{width:100%;min-height:420px;font:12.5px/1.45 var(--f-mono);background:var(--sheet);color:var(--ink);border:1px solid var(--rule);border-radius:6px;padding:10px;white-space:pre;overflow:auto}
.kemajuan{display:flex;align-items:center;gap:8px}.kemajuan progress{width:220px;accent-color:var(--accent)}
.butir{margin:4px 0;padding-left:18px}
.betul{margin:6px 0 0;padding-left:18px;display:grid;gap:4px}.betul input{width:120px;margin:0 4px}.betul select{margin:0 4px}
</style>
