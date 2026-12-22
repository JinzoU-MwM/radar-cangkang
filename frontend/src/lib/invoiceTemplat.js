// Tema invoice dari contoh PDF yang diunggah: tampilan contoh dipakai apa adanya (dirender jadi gambar latar), lalu
// isian yang berubah per invoice (Kepada, nomor, tanggal, rencana keberangkatan, total, baris paket, diskon, jumlah
// terbayar) dihapus dari gambar dan ditulis ulang di posisi yang sama dengan ukuran huruf yang sama.
// Bagian ini murni (tanpa pdf.js/kanvas): masukannya potongan teks halaman { str, x, y (garis dasar, pt dari atas),
// w (lebar pt), size }; komponen yang merender dan menghapus area di kanvas.

import { hijriah } from './penggabungan.js'

// Satukan potongan teks per baris (garis dasar berdekatan), lalu per "run" (potongan yang berdempetan, mis. pdf.js
// memecah "31.500.000" jadi "31", ".", "5", "00.000").
export function susunRun(items) {
  const isi = (items || []).filter(i => String(i.str || '').trim())
    .map(i => ({ ...i, str: String(i.str), x1: i.x + (i.w || 0) }))
    .sort((a, b) => a.y - b.y || a.x - b.x)
  const baris = []
  for (const it of isi) {
    const b = baris.find(r => Math.abs(r.y - it.y) <= Math.max(1.5, it.size * 0.25))
    if (b) b.items.push(it); else baris.push({ y: it.y, items: [it] })
  }
  return baris.map(b => {
    const urut = b.items.sort((p, q) => p.x - q.x)
    const runs = []
    for (const it of urut) {
      const r = runs[runs.length - 1]
      const celah = r ? it.x - r.x1 : Infinity
      if (r && celah <= it.size * 0.45) { r.str += (celah > it.size * 0.12 ? ' ' : '') + it.str.trim(); r.x1 = Math.max(r.x1, it.x1) }
      else runs.push({ str: it.str.trim(), x0: it.x, x1: it.x1, y: it.y, size: it.size })
    }
    return { y: b.y, runs }
  }).sort((a, b) => a.y - b.y)
}

const ANGKA = /\d[\d.,]*/
const adaAngka = r => ANGKA.test(r.str)
const hanyaRp = r => /^\(?\s*rp\.?\s*\)?$/i.test(r.str)

// Label yang dikenali dan isian yang ditulis ulang. kanan: isian di baris yang sama di kanan label; bawah: isian di
// baris berikutnya (mis. "Kepada :" lalu nama di bawahnya).
const LABEL = [
  // Nomor dan tanggal: isian di kanan label, atau di baris bawahnya bila kanan kosong (contoh PT Adam).
  { kunci: 'nomor', re: /^no(mor)?\.?\s*(invoice|faktur|tagihan)\b/i, letak: 'kanan' },
  { kunci: 'tanggal', re: /^tanggal\s*(invoice|faktur|tagihan)?\s*:?$/i, letak: 'kanan' },
  { kunci: 'berangkat', re: /^((rencana|tanggal|tgl\.?)\s*)?keberangkatan\b/i, letak: 'kanan' },
  { kunci: 'total', re: /^total$/i, letak: 'kanan', angka: true },
  { kunci: 'sisa', re: /^sisa\s*(outstanding|tagihan|pembayaran)?$/i, letak: 'kanan', angka: true },
  // Nama pemesan ("Nama : ..."); nama perusahaan sendiri (": PT ...") di sebelahnya tidak diambil.
  { kunci: 'kepada', re: /^nama(\s*(pemesan|pelanggan))?$/i, letak: 'kanan', bukan: /\b(PT|CV)\b/i, pemesan: true },
  // Daftar nama jamaah di bawah kepala "NAMA CUSTOMER": baris pertama diganti nama, sisanya dikosongkan.
  { kunci: 'kepada', re: /^nama\s*(customer|jamaah|jemaah|peserta)$/i, letak: 'daftar' },
  // Isian contoh yang tidak ada datanya di rekening koran: dikosongkan, lalu diisi dari isian tambahan tab Invoice
  // (kolom input bernama label contoh, mis. "Airlines").
  { kunci: 'isian', re: /^(p\.?\s*o\.?\s*number|airlines?|maskapai|type|tipe(\s*kamar)?|email|no\.?\s*kontak)$/i, letak: 'kanan' },
  { kunci: 'total', re: /^total\s*(pembayaran|tagihan|bayar)\b/i, letak: 'kanan', angka: true },
  { kunci: 'diskon', re: /^(diskon|discount|potongan)\b/i, letak: 'kanan', angka: true },
  { kunci: 'total', re: /^(jumlah\s*(terbayar|dibayar|tagihan|pembayaran)|grand\s*total|total\s*akhir)\b/i, letak: 'kanan', angka: true },
  { kunci: 'kepada', re: /^(kepada|tagihan\s*ke|ditagihkan\s*kepada|bill\s*to)\b/i, letak: 'bawah' },
]
// Kolom tabel rincian menurut teks kepala kolom.
const KOLOM = [
  { kunci: 'no', re: /^(no\.?|pembayaran|#)$/i },
  { kunci: 'jenis', re: /^jenis/i },
  { kunci: 'uraian', re: /^(deskripsi|keterangan|uraian|item|paket)/i },
  { kunci: 'pax', re: /^(pax|jamaah|jumlah\s*jamaah|qty|jml)/i },
  { kunci: 'harga', re: /^harga/i, angka: true },
  { kunci: 'subtotal', re: /^(total(\s*harga)?|jumlah|sub\s*total)(\s*\(?(idr|rp)\)?)?$/i, angka: true },
]

// Nama pemesan di kotak DATA PEMESAN ("Nama : ..."): nama grup keberangkatan, bukan nama pembayar (permintaan tim
// 17 Des 2026). Invoice dari penggabungan sudah bernama grup ("Grup Safar 2"); selain itu nama grup dibuat dari bulan
// Hijriah tanggal keberangkatan, dan bila tanggalnya tidak terbaca dipakai "Tagihan ke".
export function namaPemesan(inv) {
  const kepada = String(inv?.kepada || '').trim()
  if (/^grup\b/i.test(kepada)) return kepada
  const j = hijriah(tanggalDariTeks(inv?.uraian) || inv?.tgl)
  return j ? `Grup ${j.nama}` : kepada
}

// Peta isian contoh invoice: daftar { kunci, str (teks asli), x0, x1, y, size, rata ('kiri', 'tengah', 'kanan') }.
export function petaTemplat(items) {
  const baris = susunRun(items)
  const isian = []
  const ambil = (kunci, r, angka) => {
    if (!r || isian.some(f => f.x0 === r.x0 && f.y === r.y)) return
    isian.push({ kunci, str: r.str, x0: r.x0, x1: r.x1, y: r.y, size: r.size, rata: angka || /^\(?\s*rp/i.test(r.str) || /^[\d.,\-()\s]+$/.test(r.str) ? 'kanan' : 'kiri' })
  }
  baris.forEach((b, bi) => {
    b.runs.forEach((run, ri) => {
      const label = LABEL.find(l => l.re.test(run.str.replace(/\s*:$/, '')))
      if (!label) return
      if (label.letak === 'daftar') {
        // Baris-baris di bawahnya yang mulai di x yang sama, sampai kepala berikutnya (DETAIL/DATA ...) atau baris berlabel.
        let sebelum = b.y
        for (const n of baris.slice(bi + 1)) {
          const r = n.runs[0]
          if (n.y - sebelum > run.size * 2 || Math.abs(r.x0 - run.x0) > run.size * 2 || /^(detail|data)\b/i.test(r.str) || n.runs.some(x => x.str === ':' || /:$/.test(x.str))) break
          ambil(isian.some(f => f.daftar) ? 'kosong' : label.kunci, r)
          isian[isian.length - 1].daftar = true
          sebelum = n.y
        }
        return
      }
      if (label.letak === 'kanan') {
        let kanan = b.runs.slice(ri + 1).filter(r => r.str !== ':' && !hanyaRp(r))
        // Label berbentuk "Nama : isian": isian harus menempel di kanan titik dua; yang jauh di kanan (mis. "NPWP" di
        // kolom sebelah) milik label lain.
        const titik = b.runs.slice(ri + 1, ri + 3).find(r => r.str === ':')
        if (titik) kanan = kanan.filter(r => r.x0 > titik.x0).slice(0, 1).filter(r => r.x0 - titik.x1 <= run.size * 4)
        const angkaAtauStrip = r => adaAngka(r) || (label.kunci === 'sisa' && /^[-–]$/.test(r.str))
        let nilai = label.angka ? kanan.filter(angkaAtauStrip).pop() : kanan[0]
        if (label.bukan && nilai && label.bukan.test(nilai.str)) return
        if (titik && nilai) {
          ambil(label.kunci, nilai, label.angka)
          if (label.pemesan) isian[isian.length - 1].pemesan = true
          isian[isian.length - 1].titik = nilai.x0 - titik.x1
          if (label.kunci === 'isian') isian[isian.length - 1].label = run.str.replace(/\s*:$/, '').trim()
          return
        }
        // Isian kosong di contoh (mis. "Email :"): tempat menulis di kanan titik dua, sejajar isian lain berlabel sama.
        if (label.kunci === 'isian') {
          if (titik) {
            const geser = isian.find(f => f.titik)?.titik ?? run.size
            isian.push({ kunci: 'isian', str: '', x0: titik.x1 + geser, x1: titik.x1 + geser + run.size * 14, y: b.y, size: run.size, rata: 'kiri', label: run.str.replace(/\s*:$/, '').trim() })
          }
          return
        }
        if (!nilai && !label.angka) {
          const bawah = baris[bi + 1]
          nilai = bawah && bawah.y - b.y <= run.size * 2 ? bawah.runs.find(r => Math.abs(r.x0 - run.x0) <= run.size) : null
          if (nilai) { ambil(label.kunci, nilai); return }
        }
        ambil(label.kunci, nilai, label.angka)
        // Teks (nomor, tanggal) di kanan label biasanya di tengah sel: ditulis ulang rata tengah di posisi yang sama.
        const f = isian[isian.length - 1]
        if (f && f.x0 === nilai?.x0 && f.rata === 'kiri') f.rata = 'tengah'
      } else {
        // Isian di baris-baris berikutnya yang berdekatan dan dimulai di dekat x label.
        const bawah = baris.slice(bi + 1).find(n => n.y - b.y <= run.size * 3)
        const nilai = bawah?.runs.find(r => Math.abs(r.x0 - run.x0) <= run.size * 2)
        ambil(label.kunci, nilai)
      }
    })
  })
  // Tabel rincian: baris kepala berisi kolom harga dan total/pax; baris isinya tepat di bawahnya.
  const iKepala = baris.findIndex(b => b.runs.some(r => /^harga/i.test(r.str)) && b.runs.some(r => /^(pax|total|jumlah)/i.test(r.str)))
  if (iKepala >= 0) {
    const kolom = baris[iKepala].runs.map(r => ({ r, k: KOLOM.find(k => k.re.test(r.str)) })).filter(x => x.k)
    const isi = baris.slice(iKepala + 1).find(b => b.y - baris[iKepala].y <= baris[iKepala].runs[0].size * 4 && b.runs.some(adaAngka))
    for (const run of isi?.runs || []) {
      if (hanyaRp(run)) continue
      const tengah = (run.x0 + run.x1) / 2
      const k = kolom.reduce((a, c) => (Math.abs((c.r.x0 + c.r.x1) / 2 - tengah) < Math.abs((a.r.x0 + a.r.x1) / 2 - tengah) ? c : a), kolom[0])
      if (k) ambil(k.k.kunci, run, k.k.angka || k.k.kunci === 'no' || k.k.kunci === 'pax')
    }
  }
  // Tabel riwayat pembayaran (mis. contoh PT Delta Cipta: Pembayaran | Metode Pembayaran | Tgl | Rupiah | Saldo Pembayaran).
  const KOLOM_BAYAR = [
    { kunci: 'bayarNo', re: /^(no\.?|pembayaran|#)$/i },
    { kunci: 'bayarMetode', re: /^metode(\s*pembayaran)?$/i },
    { kunci: 'bayarTgl', re: /^(tgl\.?|tanggal)$/i },
    { kunci: 'bayar', re: /^(rupiah|nominal|jumlah|rp)$/i, angka: true },
    { kunci: 'bayarSaldo', re: /^saldo(\s*pembayaran)?$/i, angka: true },
  ]
  let ke = 0
  const iBayar = baris.findIndex(b => b.runs.some(r => /^metode(\s*pembayaran)?$/i.test(r.str)) && b.runs.some(r => /^(rupiah|nominal|saldo)/i.test(r.str)))
  if (iBayar >= 0) {
    const kolB = baris[iBayar].runs.map(r => ({ r, k: KOLOM_BAYAR.find(k => k.re.test(r.str)) })).filter(x => x.k)
    let yLalu = baris[iBayar].y
    for (const b of baris.slice(iBayar + 1)) {
      if (b.y - yLalu > baris[iBayar].runs[0].size * 3.5) break
      if (b.runs.some(r => /^(jumlah\s*terbayar|jumlah\s*dibayar|total|catatan|rek\b)/i.test(r.str))) break
      if (!b.runs.some(adaAngka)) continue
      for (const run of b.runs) {
        if (hanyaRp(run)) { ambil('bayarRp', run); isian[isian.length - 1].ke = ke; continue }
        const tengah = (run.x0 + run.x1) / 2
        const k = kolB.reduce((a, c) => (Math.abs((c.r.x0 + c.r.x1) / 2 - tengah) < Math.abs((a.r.x0 + a.r.x1) / 2 - tengah) ? c : a), kolB[0])
        if (k) {
          ambil(k.k.kunci, run, k.k.angka || k.k.kunci === 'bayarNo')
          const f = isian[isian.length - 1]
          f.ke = ke
          if (k.k.kunci === 'bayarNo' || k.k.kunci === 'bayarTgl') f.rata = 'tengah'
        }
      }
      ke++
      yLalu = b.y
    }
  }
  // Baris pembayaran di ringkasan ("DP-1/BM-IDR 09AUG/10.000.000   -   10.000.000"): keterangan, tanda minus, dan
  // nominal ditulis ulang dari mutasi rekening (urut), baris yang tidak terpakai dikosongkan.
  if (!ke) for (const b of baris) {
    const r0 = b.runs[0]
    if (!/^(dp|pelunasan|cicilan|angsuran|pembayaran)[\s\-]*\d*\b/i.test(r0.str) || !b.runs.slice(1).some(adaAngka)) continue
    const nilai = b.runs.slice(1).filter(adaAngka).pop()
    ambil('bayarKet', r0); isian[isian.length - 1].ke = ke
    for (const r of b.runs.slice(1)) if (r !== nilai && /^[-–]$/.test(r.str)) { ambil('bayarTanda', r); isian[isian.length - 1].ke = ke }
    ambil('bayar', nilai, true); isian[isian.length - 1].ke = ke
    ke++
  }
  for (const f of isian) if (f.ke != null) f.slot = ke
  return isian
}

// Blok tinta terakhir di halaman (footer: nomor rekening, alamat kantor, dsb.) dari tanda tinta per baris piksel.
// Blok dipisah celah putih setinggi 5% halaman; jarak lebih kecil dianggap satu blok. null bila halaman kosong.
export function blokBawah(baris) {
  const h = baris.length, celah = Math.max(2, Math.round(h * 0.05))
  const y1 = baris.lastIndexOf(true)
  if (y1 < 0) return null
  let y0 = y1, kosong = 0
  for (let y = y1; y >= 0; y--) { if (baris[y]) { y0 = y; kosong = 0 } else if (++kosong >= celah) break }
  return { y0, y1 }
}

// Ruang mutasi rekening (pt): di bawah garis bawah kotak Jumlah Terbayar (berjarak), dari kiri tabel sampai garis kiri
// kotak itu (kiriKotak, pt; tanpa itu selebar paling banyak 230 pt dan tidak melewati kanan tabel), dan di atas footer
// (atasFooter, pt).
// Tepi kanan sel tiap isian rata kiri (mis. Deskripsi di tabel): piksel bertinta pertama di baris tengah teks, mulai
// sedikit di kanan ujung teks contoh (yang sudah ditutup warna latar), paling jauh sampai awal isian lain di baris yang
// sama. Isian baru tidak boleh melewati garis sel itu. garis(yPx) → data RGBA satu baris selebar lebarPx; k = px per
// satuan templat. Mengisi f.kanan (satuan templat) bila ketemu.
export function tepiKanan(bidang, lebarPx, k, garis) {
  for (const f of bidang || []) {
    if (f.rata !== 'kiri') continue
    const sebelah = bidang.filter(g => g !== f && g.x0 > f.x1 && Math.abs(g.y - f.y) < f.size * 0.6).map(g => g.x0 * k)
    const batas = Math.min(lebarPx - 1, ...sebelah)
    const row = garis(Math.round((f.y - f.size * 0.35) * k))
    let kanan = sebelah.length ? batas / k : null
    for (let x = Math.ceil(f.x1 * k) + 3; x < batas; x++) {
      if (Math.min(row[x * 4], row[x * 4 + 1], row[x * 4 + 2]) < 225) { kanan = x / k; break }
    }
    if (kanan) f.kanan = kanan
  }
  return bidang
}

// Warna penutup per baris piksel untuk kotak isian { x0, y0, x1, y1 } (px): warna terbanyak di baris itu di dalam kotak
// (huruf hanya sebagian kecil piksel tiap baris), bukan satu warna untuk seluruh kotak. Kotak yang sebagian mengenai
// pita judul abu-abu (contoh PT Adam: isian P.O.NUMBER dan Nama tepat di bawah pita, daftar NAMA CUSTOMER di bawah
// pitanya) tetap putih di baris tanpa pita, dan bagian pita yang terkena kotak tetap abu-abu.
export function latarBaris(data, lebar, tinggi, { x0, y0, x1, y1 }, cadangan = [255, 255, 255]) {
  const hasil = []
  for (let y = y0; y <= y1; y++) {
    const hit = new Map()
    if (y >= 0 && y < tinggi) {
      for (let x = Math.max(0, x0); x <= Math.min(lebar - 1, x1); x++) {
        const p = (y * lebar + x) * 4, k = [data[p], data[p + 1], data[p + 2]].map(v => Math.min(255, Math.round(v / 8) * 8)).join(',')
        hit.set(k, (hit.get(k) || 0) + 1)
      }
    }
    const k = [...hit].sort((a, b) => b[1] - a[1])[0]?.[0]
    hasil.push(k ? k.split(',').map(Number) : cadangan)
  }
  return hasil
}

// Warna teks dari rata-rata piksel tinta: tepi huruf yang setengah tinta membuat teks hitam terbaca abu-abu tua
// (mis. 70,70,70). Abu-abu netral yang gelap dianggap hitam; teks berwarna dibiarkan.
export const warnaTeks = w => (Math.max(...w) - Math.min(...w) <= 24 && Math.max(...w) < 140 ? [0, 0, 0] : w)

export function areaMutasi(bidang, { atasFooter, kiriKotak } = {}) {
  const rinci = bidang.filter(f => ['no', 'uraian', 'pax', 'harga', 'subtotal'].includes(f.kunci))
  // Contoh yang sudah punya baris pembayaran sendiri (DP-1, DP-2, ...) tidak diberi rekap mutasi tambahan.
  if (!rinci.length || bidang.some(f => f.kunci === 'bayar')) return null
  const ukuran = Math.max(...rinci.map(f => f.size))
  const x0 = Math.min(...bidang.filter(f => f.kunci === 'kepada' || f.kunci === 'no').map(f => f.x0))
  // Mulai di bawah baris terakhir tabel, termasuk Diskon dan Jumlah Terbayar.
  const y0 = Math.max(...rinci.map(f => f.y), ...bidang.filter(f => ['diskon', 'total', 'sisa', 'bayar'].includes(f.kunci)).map(f => f.y)) + ukuran * 1.6 + 12
  const x1 = kiriKotak > x0 ? kiriKotak : Math.min(Math.max(...bidang.map(f => f.x1)), x0 + 230)
  const y1 = (atasFooter || y0 + 300) - 8
  return x1 - x0 >= 60 && y1 - y0 >= 30 ? { x0, x1, y0, y1 } : null
}

const BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']
const BULAN_PANJANG = { januari: 1, februari: 2, maret: 3, april: 4, mei: 5, juni: 6, juli: 7, agustus: 8, september: 9, oktober: 10, november: 11, desember: 12 }
// Tanggal dd/mm/yyyy ditulis mengikuti gaya contoh: "02-Jan-25", "02/01/2025", atau "2 Jan 2025".
export function tanggalSeperti(contoh, tgl) {
  const m = String(tgl || '').match(/^(\d{2})\/(\d{2})\/(\d{4})$/)
  if (!m) return String(tgl || '')
  const [, d, b, y] = m
  if (/^\d{1,2}-[A-Za-z]{3}-\d{2}$/.test(contoh)) return `${d}-${BULAN[+b - 1]}-${y.slice(2)}`
  if (/^\d{1,2}-[A-Za-z]{3}-\d{4}$/.test(contoh)) return `${d}-${BULAN[+b - 1]}-${y}`
  if (/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(contoh)) return `${d}/${b}/${y}`
  // "21 OKTOBER 2024" / "21 Oktober 2024": nama bulan lengkap, huruf besar bila contohnya huruf besar.
  const panjang = String(contoh || '').match(/^\d{1,2}\s+([A-Za-z]+)\s+\d{4}$/)
  if (panjang && BULAN_PANJANG[panjang[1].toLowerCase()]) {
    const nama = Object.keys(BULAN_PANJANG)[+b - 1]
    // Hari dua digit bila contohnya dua digit ("04 NOVEMBER 2024").
    const t = `${/^\d{2}\s/.test(contoh) ? d : +d} ${nama[0].toUpperCase()}${nama.slice(1)} ${y}`
    return panjang[1] === panjang[1].toUpperCase() ? t.toUpperCase() : t
  }
  return `${+d} ${BULAN[+b - 1]} ${y}`
}
// Tanggal keberangkatan dari keterangan ("Paket Umrah 20 Januari 2025") bila ada.
export function tanggalDariTeks(t) {
  const m = String(t || '').match(/(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})/)
  const b = m && BULAN_PANJANG[m[2].toLowerCase()]
  if (b) return `${m[1].padStart(2, '0')}/${String(b).padStart(2, '0')}/${m[3]}`
  return String(t || '').match(/\d{2}\/\d{2}\/\d{4}/)?.[0] || ''
}
// Tanggal mutasi rekening paling awal (note pembayaran "17 Feb 2025") sebagai dd/mm/yyyy; '' bila tidak ada.
export function tglAwalBayar(bayar) {
  const tgl = (bayar || []).map(b => String(b.tanggal || '').match(/^(\d{1,2})\s+([A-Za-z]{3})\s+(\d{4})$/))
    .filter(m => m && BULAN.indexOf(m[2]) >= 0)
    .map(m => `${m[1].padStart(2, '0')}/${String(BULAN.indexOf(m[2]) + 1).padStart(2, '0')}/${m[3]}`)
  const kunci = t => t.split('/').reverse().join('')
  return tgl.sort((a, b) => kunci(a).localeCompare(kunci(b)))[0] || ''
}
// Angka baru ditulis menggantikan angka di teks contoh, awalan/akhiran dipertahankan ("1.150.000)" → "2.160.000)").
const angkaSeperti = (contoh, v) => {
  const n = Math.round(Number(v) || 0), angka = n ? n.toLocaleString('id-ID') : '-'
  // Contoh yang angkanya sudah dikosongkan (tema bawaan PT Adam): angka ditulis apa adanya.
  return ANGKA.test(String(contoh)) ? String(contoh).replace(ANGKA, angka) : angka
}

// Pembayaran dibagi ke n baris contoh: satu baris per pembayaran; bila lebih banyak, baris terakhir menjumlahkan sisanya.
export function slotBayar(bayar, n) {
  const b = (bayar || []).filter(x => Number(x.nominal) > 0)
  if (!(n > 0) || b.length <= n) return b.map((x, i) => ({ ...x, ke: [i + 1] }))
  const sisa = b.slice(n - 1)
  return [...b.slice(0, n - 1).map((x, i) => ({ ...x, ke: [i + 1] })),
    { tanggal: sisa[0].tanggal, sampai: sisa[sisa.length - 1].tanggal, bank: [...new Set(sisa.map(x => x.bank).filter(Boolean))].join(', '), nominal: sisa.reduce((s, x) => s + Number(x.nominal), 0), ke: [n, b.length] }]
}
// Total pembayaran per rekening bank (urut pembayaran pertama tiap bank), dibagi ke n baris contoh; bank yang lebih
// banyak dari baris contoh dijumlahkan di baris terakhir. Dipakai pilihan "totalnya saja" (permintaan tim 17 Des 2026).
// Nilai urut tanggal pembayaran: dd/mm/yyyy, yyyy-mm-dd, atau "8 Jan 2025" / "8 Januari 2025" (Indonesia/Inggris).
const BLN = { jan: 1, feb: 2, mar: 3, apr: 4, mei: 5, may: 5, jun: 6, jul: 7, agu: 8, agt: 8, aug: 8, sep: 9, okt: 10, oct: 10, nov: 11, des: 12, dec: 12 }
export function urutTanggal(t) {
  const s = String(t || '').trim()
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/)
  if (m) return +m[1] * 1e4 + +m[2] * 100 + +m[3]
  m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/)
  if (m) return +m[3] * 1e4 + +m[2] * 100 + +m[1]
  m = s.match(/^(\d{1,2})\s+([A-Za-z]{3})[A-Za-z]*\.?\s+(\d{4})/)
  if (m && BLN[m[2].toLowerCase()]) return +m[3] * 1e4 + BLN[m[2].toLowerCase()] * 100 + +m[1]
  return Infinity
}

export function slotPerBank(bayar, n) {
  const per = new Map()
  // Urut tanggal dulu supaya rentang tanggal per bank (awal-akhir) benar walau mutasi tidak berurutan.
  const urutBayar = (bayar || []).filter(x => Number(x.nominal) > 0).map((x, i) => ({ x, i }))
    .sort((a, b) => urutTanggal(a.x.tanggal) - urutTanggal(b.x.tanggal) || a.i - b.i).map(o => o.x)
  for (const x of urutBayar) {
    const k = String(x.bank || '').trim().toUpperCase().replace(/\s*\d{3,}$/, '')
    const g = per.get(k)
    if (g) { g.sampai = x.tanggal; g.nominal += Number(x.nominal) } else per.set(k, { tanggal: x.tanggal, sampai: x.tanggal, bank: x.bank || '', nominal: Number(x.nominal) })
  }
  const g = [...per.values()].map(x => ({ ...x, sampai: x.sampai !== x.tanggal ? x.sampai : undefined, lunas: true }))
  if (!(n > 0) || g.length <= n) return g
  const sisa = g.slice(n - 1)
  const tgl = sisa.flatMap(x => [x.tanggal, x.sampai].filter(Boolean)).sort((a, b) => urutTanggal(a) - urutTanggal(b))
  return [...g.slice(0, n - 1), { tanggal: tgl[0], sampai: tgl[tgl.length - 1], bank: sisa.map(x => x.bank).filter(Boolean).join(', '), nominal: sisa.reduce((s, x) => s + x.nominal, 0), lunas: true }]
}
const ENG = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC']
// Bulan singkat ditulis seperti contoh: Inggris ("09AUG") atau Indonesia ("24OKT", contoh PT Adam).
const tglPendek = (t, indo) => { const m = String(t || '').match(/^(\d{1,2})\s+([A-Za-z]{3})\s+\d{4}$/); return m && BULAN.indexOf(m[2]) >= 0 ? `${m[1].padStart(2, '0')}${(indo ? BULAN[BULAN.indexOf(m[2])].toUpperCase() : ENG[BULAN.indexOf(m[2])])}` : String(t || '') }
// Nama bank huruf besar tanpa nomor rekening; Mandiri ditulis BM seperti contoh PT Adam, Muamalat BMI.
export const singkatBank = b => String(b || '').toUpperCase().split(/\s*,\s*/).map(x => x.replace(/\s*\d{3,}$/, '').replace(/^(BANK\s+)?MANDIRI$/, 'BM').replace(/^(BANK\s+)?MUAMALAT$/, 'BMI')).join(', ')
// Keterangan baris pembayaran mengikuti contoh "DP-1/BM-IDR 09AUG/10.000.000": nomor DP, bank, tanggal, nominal.
export function ketBayar(contoh, s) {
  const awal = (String(contoh).match(/^[A-Za-z]+/) || ['DP'])[0].toUpperCase()
  const ke = s.ke || [1], no = ke.length > 1 ? `${ke[0]}-${ke[1]}` : String(ke[0])
  // Satu baris berisi total semua pembayaran: tanpa awalan DP/PELUNASAN, langsung bank, tanggal, dan nominal
  // ("BM, BSI-IDR 22JAN-26JUL/2.040.000.000"; permintaan tim 17 Des 2026).
  const depan = s.lunas ? '' : `${awal}-${no}/`
  // Bank Mandiri ditulis "BM" seperti contoh PT Adam ("DP-1/BM-IDR 24OKT/10.000.000"), Muamalat "BMI", supaya
  // keterangan muat di selnya tanpa dikecilkan.
  const bank = singkatBank(s.bank)
  const indo = /\d{2}(MEI|AGU|OKT|DES)\b/i.test(contoh)
  const tgl = s.sampai && s.sampai !== s.tanggal ? `${tglPendek(s.tanggal, indo)}-${tglPendek(s.sampai, indo)}` : tglPendek(s.tanggal, indo)
  return `${depan}${bank ? bank + '-' : ''}IDR ${tgl}/${Math.round(Number(s.nominal) || 0).toLocaleString('id-ID')}`
}

// Teks pengganti satu isian untuk invoice (hasil susunInvoice / invoiceManual). Isian bertanda besar (contoh PT Adam
// menulis nama dan deskripsi dengan huruf besar) ditulis huruf besar.
// opsi.rinci: baris pembayaran per mutasi rekening (DP-1, DP-2, ...; mutasi yang lebih banyak dari baris contoh
// dijumlahkan di baris terakhir); tanpa itu satu baris berisi total pembayaran.
export function isiTemplat(f, inv, tambahan, opsi = {}) {
  const teks = isiDasar(f, inv, tambahan, opsi)
  return f.besar ? teks.toUpperCase() : teks
}
function isiDasar(f, inv, tambahan, opsi) {
  switch (f.kunci) {
    case 'kepada': return f.pemesan ? namaPemesan(inv) : String(inv.kepada || '')
    case 'nomor': return String(inv.nomor || '')
    // Tanggal invoice mengikuti tanggal mutasi rekening paling awal; tanpa mutasi, tanggal invoice.
    case 'tanggal': return tanggalSeperti(f.str, tglAwalBayar(inv.bayar) || inv.tgl)
    case 'berangkat': return tanggalSeperti(f.str, tanggalDariTeks(inv.uraian) || inv.tgl)
    case 'total': return angkaSeperti(f.str, inv.total)
    case 'diskon': return angkaSeperti(f.str, inv.diskon)
    case 'no': return '1'
    case 'uraian': return String(inv.uraian || '')
    case 'pax': return String(inv.pax ?? '')
    case 'harga': return angkaSeperti(f.str, inv.harga)
    case 'subtotal': return angkaSeperti(f.str, inv.subtotal)
    case 'kosong': return ''
    case 'isian': return String(tambahan?.['u:' + f.label] ?? '').trim()
    case 'sisa': return angkaSeperti(f.str, Math.max(0, (inv.total || 0) - (inv.bayar || []).reduce((s, b) => s + (Number(b.nominal) || 0), 0)))
    case 'bayarKet': case 'bayarTanda': case 'bayar': {
      // Bawaan: total pembayaran per rekening bank, satu baris per bank (permintaan tim 17 Des 2026). opsi.rinci tanpa
      // rekap di tabel (tema lain): per mutasi rekening (DP-1, DP-2, ...). Tema berekap (PT Adam): baris tetap per bank,
      // rinciannya ditulis sebagai rekap pembayaran di tabel.
      const slot = (opsi.rinci && !opsi.rekap ? slotBayar(inv.bayar, f.slot || 1) : slotPerBank(inv.bayar, f.slot || 1))[f.ke]
      if (!slot) return ''
      return f.kunci === 'bayarTanda' ? f.str || '-' : f.kunci === 'bayar' ? angkaSeperti(f.str, slot.nominal) : ketBayar(f.str, slot)
    }
    case 'bayarNo': case 'bayarMetode': case 'bayarTgl': case 'bayarSaldo': case 'bayarRp': {
      const slot = (opsi.rinci && !opsi.rekap ? slotBayar(inv.bayar, f.slot || 1) : slotPerBank(inv.bayar, f.slot || 1))[f.ke]
      if (!slot) return ''
      if (f.kunci === 'bayarNo') return String(f.ke + 1)
      if (f.kunci === 'bayarRp') return f.str || 'Rp'
      if (f.kunci === 'bayarSaldo') return angkaSeperti(f.str, slot.nominal)
      if (f.kunci === 'bayarMetode') {
        const bank = singkatBank(slot.bank)
        return /^transfer\b/i.test(f.str) ? (bank ? `Transfer ${bank}` : 'Transfer') : (bank || f.str)
      }
      const keTgl = t => {
        const m = String(t || '').match(/^(\d{1,2})\s+([A-Za-z]{3})[A-Za-z]*\.?\s+(\d{4})$/)
        const bl = m && BLN[m[2].toLowerCase()]
        return bl ? `${m[1].padStart(2, '0')}/${String(bl).padStart(2, '0')}/${m[3]}` : t
      }
      return tanggalSeperti(f.str, keTgl(slot.tanggal))
    }
    default: return f.str
  }
}
