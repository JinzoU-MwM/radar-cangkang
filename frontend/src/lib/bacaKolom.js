// Pembaca tabel rekening koran per kolom, untuk PDF teks maupun hasil OCR (PDF scan, foto, gambar). Bentuk rekening
// koran berbeda-beda per bank dan versi, jadi kolom tidak ditebak dari urutan angka, melainkan dari baris judul tabel
// (Tanggal/Waktu, Keterangan/Deskripsi, Debet, Kredit, Mutasi, Saldo): tiap kata ditempatkan ke kolom sesuai posisinya.
// Transaksi dimulai dari baris yang kolom tanggalnya berisi tanggal; baris cetak di bawahnya (sel bertumpuk, mis. jam
// di bawah tanggal atau keterangan yang terlipat) digabung ke transaksi yang sama. Hasilnya tabel yang dibaca
// trxDariTabel (lib/rekeningKoran.js), sama seperti CSV/Excel.
import { bacaTanggal, trxDariTabel } from './rekeningKoran.js'


// Kata judul per kunci kolom. Hasil OCR sering salah satu huruf ("Debst", "Saldo Ril"), jadi kata panjang dicocokkan
// dengan selisih paling banyak satu huruf; kata pendek (DB, CR, TGL) harus persis.
const KATA_JUDUL = {
  tgl: ['TANGGAL', 'TGL', 'DATE', 'WAKTU', 'POSTING'],
  ket: ['KETERANGAN', 'NARASI', 'URAIAN', 'DESKRIPSI', 'DESCRIPTION', 'REMARK', 'REMARKS', 'DETAIL', 'DETAILS', 'BERITA'],
  db: ['DEBET', 'DEBIT', 'DB', 'DR', 'WITHDRAWAL', 'WITHDRAWALS', 'PENARIKAN'],
  cr: ['KREDIT', 'CREDIT', 'CR', 'KR', 'DEPOSIT', 'DEPOSITS', 'SETORAN'],
  mutasi: ['MUTASI', 'NOMINAL', 'JUMLAH', 'AMOUNT'],
  saldo: ['SALDO', 'BALANCE'],
}
function jarak(a, b) {
  if (Math.abs(a.length - b.length) > 1) return 2
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)])
  for (let j = 1; j <= b.length; j++) d[0][j] = j
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
  return d[a.length][b.length]
}
const kunciKata = w => {
  const t = String(w || '').toUpperCase().replace(/[^A-Z]/g, '')
  if (!t) return null
  for (const [k, daftar] of Object.entries(KATA_JUDUL)) if (daftar.some(x => x === t || (x.length >= 5 && t.length >= 4 && jarak(x, t) <= 1))) return k
  return null
}
// Kunci satu sel judul: DB/CR → tanda; kata debet/kredit di mana pun menang atas "Mutasi" ("Mutasi Debet" = debet);
// selain itu kata pertama yang dikenali.
function kunciJudul(teks) {
  if (/^\W*(DB ?\/ ?CR|D ?\/ ?K|CR ?\/ ?DB|D ?\/ ?C|C ?\/ ?D|JENIS(?:\s+TRANS(?:AKSI)?)?|(?:TRANSACTION|TRX)(?:\s+TYPE)?|TYPE|TIPE)\W*$/i.test(String(teks).trim())) return 'tanda'
  if (/^\W*(NO|NOMOR|NO\.? ?URUT)\W*$/i.test(String(teks).trim())) return 'no'
  const k = String(teks).split(/[\s_]+/).map(kunciKata).filter(Boolean)
  return k.find(x => x === 'db' || x === 'cr') || k[0] || null
}
const NAMA_KOLOM = { no: 'No', tgl: 'Tanggal', ket: 'Keterangan', db: 'Debet', cr: 'Kredit', mutasi: 'Mutasi', tanda: 'DB/CR', saldo: 'Saldo' }
const ANGKA = new Set(['db', 'cr', 'mutasi', 'saldo'])
const PENUTUP_RX = /^(TOTAL|JUMLAH|SALDO\s*(AKHIR|PENUTUP)|CLOSING|HALAMAN|PAGE\s*\d|BERSAMBUNG|CATATAN|NOTE)/i
// Kata berangka (nominal): digit dengan pemisah, boleh diakhiri tanda minus/DB/CR (hasil OCR kadang "~" atau ",-").
const kataAngka = s => {
  const t = String(s).trim()
  if (!/^[+-]?[\d.,]+(?:[-~]|DB|CR|DR|KR|D|K)?$/i.test(t)) return false
  // Nominal berpemisah ("5,372,000.00", "2.500,00") atau angka 5–8 digit; nomor pendek di keterangan ("451") dan nomor
  // referensi panjang tanpa pemisah ("9382402750") bukan nominal.
  if (/\d[.,]\d/.test(t)) return true
  const n = (t.match(/\d/g) || []).length
  return n >= 5 && n <= 8
}

// Tanggal di kolom tanggal. Jam ("17.08", "04:37") tidak dianggap tanggal: tanpa tahun, pemisahnya harus / atau -.
function tanggalSel(teks, tahun) {
  const t = String(teks || '').replace(/^[^A-Za-z0-9]+/, '').trim()
  if (/^\d{1,2}[.:]\d{1,2}(?![.:/-]?\d)/.test(t)) return null
  return bacaTanggal(t, tahun)
}
const median = a => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : 0 }

// Potongan teks { str, x, w, y, h, page } (y naik ke atas seperti koordinat PDF) → baris per halaman, urut atas-bawah.
function susun(items) {
  const per = new Map()
  for (const it of items || []) {
    if (!String(it.str || '').trim()) continue
    if (!per.has(it.page)) per.set(it.page, [])
    per.get(it.page).push(it)
  }
  const hal = []
  for (const page of [...per.keys()].sort((a, b) => a - b)) {
    const arr = per.get(page)
    const h = median(arr.map(i => i.h || 0)) || 8
    const urut = arr.sort((a, b) => b.y - a.y || a.x - b.x)
    const baris = []
    let cur = null
    for (const it of urut) {
      if (!cur || Math.abs(cur.y - it.y) > h * 0.45) { cur = { y: it.y, parts: [] }; baris.push(cur) }
      cur.parts.push(it)
    }
    for (const b of baris) b.parts.sort((a, c) => a.x - c.x)
    // Tabel yang terbelah (blok kiri tanggal/keterangan dan blok kanan nominal) sering bergeser sedikit tingginya:
    // baris berdekatan yang isinya tidak bertumpuk secara mendatar disatukan.
    const ujung = b => [b.parts[0].x, Math.max(...b.parts.map(p => p.x + (p.w || 0)))]
    for (let i = 0; i + 1 < baris.length; i++) {
      const a = baris[i], c = baris[i + 1], [a0, a1] = ujung(a), [c0, c1] = ujung(c)
      if (Math.abs(a.y - c.y) < h * 0.9 && (a1 < c0 || c1 < a0)) {
        a.parts = [...a.parts, ...c.parts].sort((x, y) => x.x - y.x)
        baris.splice(i + 1, 1)
        i--
      }
    }
    hal.push({ page, h, baris })
  }
  return hal
}

// Kata yang berdekatan dalam satu baris digabung jadi sel (judul "Waktu Transaksi", "Saldo Riil").
// Coretan OCR tanpa huruf/angka ("~~", "|") dilewati. Sel judul yang memuat dua judul (kata judul di tengah, mis.
// "Bank Penerima Deskripsi" karena celahnya sempit) dipecah di kata itu.
function sel(parts, h, judul = false) {
  const out = []
  for (const p of parts) {
    if (!/[A-Za-z0-9]/.test(p.str)) continue
    const x1 = p.x + (p.w || String(p.str).length * h * 0.5)
    const last = out.at(-1)
    const kp = judul ? kunciJudul(p.str) : null
    // Kata judul yang bertumpuk tepat di bawah kata lain ("Transaction / Date" Muamalat) satu kolom, tidak dipecah.
    const pecah = judul && last && kp && kunciJudul(last.teks) !== kp && p.x >= last.x1 - h * 0.3
    if (last && !pecah && p.x - last.x1 < h * 0.9) { last.teks += ' ' + String(p.str).trim(); last.x1 = Math.max(last.x1, x1) }
    else out.push({ teks: String(p.str).trim(), x0: p.x, x1 })
  }
  return out
}

// Baris judul tabel: memuat kolom tanggal, kolom nominal (debet/kredit/mutasi), dan minimal tiga kunci kolom.
// Judul bisa bertumpuk dua-tiga baris cetak ("Waktu / Transaksi", "Bank / Pengirim", atau judul nominal yang lebih
// tinggi dari judul teks), jadi baris yang rapat digabung dulu sebelum dicek. Hasil: i = baris judul terakhir.
function cariJudul(baris, h) {
  for (let i = 0; i < baris.length; i++) {
    for (let n = 1; n <= 3 && i + n <= baris.length; n++) {
      const grup = baris.slice(i, i + n)
      if (n > 1 && grup.at(-2).y - grup.at(-1).y > h * 2.4) break
      const j = cekJudul(grup.flatMap(b => b.parts).sort((a, c) => a.x - c.x), h, n === 1)
      if (j) return { i: i + n - 1, kolom: j }
    }
  }
  return null
}
function cekJudul(parts, h, satuBaris = true) {
  {
    const cells = sel(parts, h, true)
    const kunci = cells.map(c => kunciJudul(c.teks))
    const ada = new Set(kunci.filter(Boolean))
    // Judul tabel tersebar mendatar; kata "Debet / Kredit / Saldo" yang bertumpuk di kop (ringkasan) bukan judul.
    const xKunci = cells.filter((c, j) => kunci[j]).map(c => c.x0)
    if (xKunci.length && Math.max(...xKunci) - Math.min(...xKunci) < h * 20) return null
    // Judul tanggal kadang tidak terbaca OCR: cukup judul nominal + saldo, kolom tanggal dicari dari isinya.
    if ((ada.has('db') || ada.has('cr') || ada.has('mutasi')) && (ada.has('tgl') ? ada.size >= 3 : satuBaris && ada.has('saldo') && ada.size >= 3 && Math.max(...cells.map(c => c.x0)) - Math.min(...cells.map(c => c.x0)) > h * 30)) {
      const pakai = new Set()
      const kolom = cells.map((c, j) => {
        const k = kunci[j] && !pakai.has(kunci[j]) ? kunci[j] : null
        if (k) pakai.add(k)
        return { kunci: k, judul: c.teks, x0: c.x0, x1: c.x1 }
      })
      return batas(kolom)
    }
  }
  return null
}

// OCR kadang memisah nominal di pemisah ribuan ("343 565,040.77"): kelompok angka pendek yang rapat di depan nominal
// disatukan dengannya.
function gabungPecahan(parts, h) {
  const out = []
  for (const p of parts) {
    const prev = out.at(-1)
    if (prev && /^\d{1,3}[.,]?$/.test(String(prev.str).trim()) && kataAngka(p.str) && p.x - (prev.x + (prev.w || 0)) < h * 1.2)
      out[out.length - 1] = { ...p, str: String(prev.str).trim().replace(/[.,]$/, '') + ',' + String(p.str).trim(), x: prev.x, w: p.x + (p.w || 0) - prev.x }
    else out.push(p)
  }
  return out
}

// Posisi mendatar (median) tanggal lengkap di baris-baris data.
function xTanggal(baris, tahun) {
  const x = []
  for (const b of baris) for (const p of b.parts) if (/\d{4}/.test(p.str) && tanggalSel(p.str, tahun)) x.push(p.x)
  return x.length >= 2 ? median(x) : null
}
// Batas antarkolom di tengah celah judul.
function batas(kolom) {
  for (let j = 0; j < kolom.length; j++) {
    kolom[j].kiri = j ? (kolom[j - 1].x1 + kolom[j].x0) / 2 : -Infinity
    kolom[j].kanan = j < kolom.length - 1 ? (kolom[j].x1 + kolom[j + 1].x0) / 2 : Infinity
  }
  return kolom
}
// Kolom tanggal tanpa judul terbaca: dari posisi tanggal lengkap (bertahun) di baris data.
function tambahKolomTgl(kolom, baris, h, tahun) {
  const x = []
  for (const b of baris) for (const p of b.parts) if (/\d{4}/.test(p.str) && tanggalSel(p.str, tahun)) x.push([p.x, p.x + (p.w || h * 5)])
  if (x.length < 2) return kolom
  const x0 = median(x.map(a => a[0])), x1 = median(x.map(a => a[1]))
  const lain = kolom.filter(k => k.x1 < x0 - h || k.x0 > x1 + h)
  return batas([...lain, { kunci: 'tgl', judul: 'Tanggal', x0, x1 }].sort((a, b) => a.x0 - b.x0))
}

// Kata → indeks kolom menurut titik tengahnya. Kata bukan angka yang jatuh di kolom nominal (keterangan panjang yang
// melewati batas) dipindah ke kolom teks terdekat di kirinya.
function kolomKata(p, kolom, h) {
  const lebar = p.w || String(p.str).length * h * 0.5
  // Nominal biasanya rata kanan dan bisa menjorok melewati awal judulnya: kolomnya ditentukan dari tepi kanan
  // angka, yaitu kolom yang judulnya mulai di kiri tepi itu dan sebelum judul berikutnya.
  if (kataAngka(p.str)) {
    const kanan = p.x + lebar
    let k = -1
    for (let i = 0; i < kolom.length; i++) if (kolom[i].x0 + h * 0.5 <= kanan) k = i
    if (k >= 0 && ANGKA.has(kolom[k].kunci)) return k
  }
  const tengah = p.x + lebar / 2
  let j = kolom.findIndex(k => tengah >= k.kiri && tengah < k.kanan)
  if (j < 0) j = tengah < kolom[0].x0 ? 0 : kolom.length - 1
  if (ANGKA.has(kolom[j].kunci) && /^[-+]?(RP|IDR)\.?$|^[-–—]$/i.test(String(p.str).trim())) return -1   // "Rp", "-Rp", "-"
  if (ANGKA.has(kolom[j].kunci) && !kataAngka(p.str)) {
    let a = j
    while (a > 0 && ANGKA.has(kolom[a].kunci)) a--
    j = a
  }
  return j
}

// Potongan teks → { rows, kolom } (rows[0] judul baku) atau null bila tidak ada judul tabel yang dikenali.
// Saldo yang tercetak menempel dengan awal deskripsi dalam satu potongan teks ("801,758,789.46 6019233330010545
// MADINA", ACCOUNT STATEMENT Muamalat CMS) dipisah: nominalnya ke kolom angka, sisanya ke keterangan.
const NOMINAL_DEPAN_RX = /^([-+]?\d{1,3}(?:,\d{3})+\.\d{2}|[-+]?\d{1,3}(?:\.\d{3})+,\d{2})\s+(\S.*)$/
export function pisahNominalDepan(items) {
  return items.flatMap(p => {
    const m = NOMINAL_DEPAN_RX.exec(String(p.str).trim())
    if (!m || !p.w) return [p]
    const n = String(p.str).trim().length, a = m[1].length, lebar = p.w / n
    return [{ ...p, str: m[1], w: lebar * a }, { ...p, str: m[2], x: p.x + lebar * (n - m[2].length), w: lebar * m[2].length }]
  })
}

// Tanggal awal periode dari kop halaman (mis. BSI "Beginning Balance (20250901)", "Ending Balance (20250930)",
// atau "PERIODE : 01/09/2025 s/d 30/09/2025" / "PERIODE : SEPTEMBER 2025") agar baris yang tanggalnya gagal OCR
// di halaman bulan baru tidak mewarisi tanggal halaman bulan sebelumnya.
const BULAN_NAMA = { JAN: '01', FEB: '02', MAR: '03', APR: '04', MEI: '05', MAY: '05', JUN: '06', JUL: '07', AGU: '08', AGS: '08', AGT: '08', AUG: '08', SEP: '09', OKT: '10', OCT: '10', NOV: '11', DES: '12', DEC: '12' }
function periodeHalaman(baris, batasBaris) {
  const atas = baris.slice(0, batasBaris).map(b => b.parts.map(p => p.str).join(' ')).join('\n')
  const mIso = /(?:BEGINN?ING|OPENING|ENDING|CLOSING)\s+BALANCE[^\d]{0,10}(20\d{2})(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])/i.exec(atas)
  if (mIso) return `01/${mIso[2]}/${mIso[1]}`
  const mPer = /PERIODE[^\d]{0,20}(\d{1,2})[/-](\d{1,2})[/-](20\d{2})/i.exec(atas)
  if (mPer) return `${mPer[1].padStart(2, '0')}/${mPer[2].padStart(2, '0')}/${mPer[3]}`
  const mBln = /PERIOD(?:E)?\s*:?\s*(JAN|FEB|MAR|APR|MEI|MAY|JUN|JUL|AGU|AGS|AGT|AUG|SEP|OKT|OCT|NOV|DES|DEC)[A-Z]*\s+(20\d{2})\b/i.exec(atas)
  if (mBln) return `01/${BULAN_NAMA[mBln[1].slice(0, 3).toUpperCase()]}/${mBln[2]}`
  return ''
}

export function tabelDariItems(items, { tahun = null } = {}) {
  items = pisahNominalDepan(items)
  const hal = susun(items)
  let kolom = null, acuan = null
  const rows = []
  for (const { h, baris } of hal) {
    const j = cariJudul(baris, h)
    const tglPerHal = periodeHalaman(baris, j ? j.i : Math.min(baris.length, 10))
    if (j) {
      kolom = j.kolom.some(k => k.kunci === 'tgl') ? j.kolom : tambahKolomTgl(j.kolom, baris.slice(j.i + 1), h, tahun)
      acuan = { kolom, x: xTanggal(baris.slice(j.i + 1), tahun) }
    } else if (acuan) {
      // Halaman lanjutan tanpa judul: kolom halaman acuan digeser sejauh pergeseran kolom tanggalnya (hasil scan
      // tiap halaman bisa bergeser).
      const x = xTanggal(baris, tahun), dx = x != null && acuan.x != null ? x - acuan.x : 0
      kolom = batas(acuan.kolom.map(k => ({ ...k, x0: k.x0 + dx, x1: k.x1 + dx })))
    }
    if (!kolom) continue
    const awal = rows.length
    const iTgl = kolom.findIndex(k => k.kunci === 'tgl'), iSaldo = kolom.findIndex(k => k.kunci === 'saldo')
    const iNom = kolom.map((k, idx) => (k.kunci === 'db' || k.kunci === 'cr' || k.kunci === 'mutasi' ? idx : -1)).filter(idx => idx >= 0)
    // Baris data halaman ini (judul terulang dan baris penutup dilewati).
    const data = []
    for (let i = j ? j.i + 1 : 0; i < baris.length; i++) {
      const b = baris[i]
      if (cekJudul(b.parts, h)) continue
      if (PENUTUP_RX.test(b.parts.map(p => p.str).join(' ').trim())) { data.push(null); continue }
      const isi = kolom.map(() => [])
      // Garis tabel yang terbaca OCR sebagai "|", "!", "~" dibuang supaya tidak menempel di depan tanggal.
      for (const p of gabungPecahan(b.parts, h)) { if (!/[A-Za-z0-9]/.test(p.str)) continue; const k = kolomKata(p, kolom, h); if (k >= 0) isi[k].push(String(p.str).trim()) }
      const teks = isi.map(a => a.join(' '))
      data.push({ y: b.y, teks, tgl: !!tanggalSel(teks[iTgl], tahun), saldo: iSaldo >= 0 && /\d/.test(teks[iSaldo]), nom: iNom.some(idx => /[1-9]/.test(teks[idx])) })
    }
    const gabung = (cells, teks) => teks.forEach((t, k) => { if (t) cells[k] = cells[k] ? `${cells[k]} ${t}` : t })
    const bertgl = data.filter(d => d?.tgl)
    // Tata letak rata atas (tanggal dan saldo sebaris): transaksi = baris bertanggal + baris rapat di bawahnya.
    // Tata letak rata tengah (sel isi di tengah, tanggal di atas, saldo di baris tengah): tiap baris ikut saldo
    // terdekat.
    // Rata tengah hanya bila saldo memang berdiri di baris sendiri: sel saldo yang tertimpa cap/coretan (tak terbaca)
    // pada tabel rata atas tidak boleh membuat baris-baris bertanggal ditempelkan ke saldo terdekat.
    const rataTengah = iSaldo >= 0 && bertgl.length >= 2 && bertgl.filter(d => d.saldo).length < bertgl.length * 0.6 &&
      data.filter(d => d?.saldo && !d.tgl).length >= bertgl.length * 0.5
    if (rataTengah) {
      const jangkar = data.filter(d => d?.saldo).map(d => ({ y: d.y, cells: kolom.map(() => '') }))
      for (const d of data) {
        if (!d || !jangkar.length) continue
        const a = jangkar.reduce((x, c) => (Math.abs(c.y - d.y) < Math.abs(x.y - d.y) ? c : x))
        if (Math.abs(a.y - d.y) < h * 4) gabung(a.cells, d.teks)
      }
      rows.push(...jangkar.map(a => a.cells).filter(c => tanggalSel(c[iTgl], tahun)))
    } else {
      let cur = null, yAkhir = null, awalHal = true
      for (const d of data) {
        if (!d) { if (cur) rows.push(cur); cur = null; awalHal = false; continue }
        if (d.tgl) { if (cur) rows.push(cur); cur = [...d.teks]; yAkhir = d.y; awalHal = false; continue }
        // Baris pertama halaman yang bersaldo tapi tanggalnya salah baca ("30-85-2024"): tetap transaksi; hari dan tahun
        // dari teksnya, bulan dari periode halaman ini (bila halaman memulai bulan baru) atau dari transaksi sebelumnya.
        const lalu = rows.at(-1), tglLaluMentah = Array.isArray(lalu) ? lalu[iTgl] : lalu?.tgl
        const bedaBulan = tglPerHal && tglLaluMentah && tglPerHal.slice(3) !== String(tglLaluMentah).trim().slice(3)
        const tglLalu = bedaBulan ? tglPerHal : (tglLaluMentah || tglPerHal)
        if (!cur && awalHal && d.saldo && tglLalu) {
          cur = [...d.teks]; yAkhir = d.y; awalHal = false
          const t = /^(\d{1,2})[-/.]\d{1,2}[-/.](\d{4})/.exec(String(d.teks[iTgl]).trim()), b = /^\d{1,2}([-/.]\d{1,2}[-/.])\d{4}/.exec(String(tglLalu).trim())
          cur[iTgl] = t && b && +t[1] >= 1 && +t[1] <= 31 ? `${t[1]}${b[1]}${t[2]}` : tglLalu
          continue
        }
        awalHal = false
        // Lanjutan sel bertumpuk: hanya baris yang rapat di bawah baris sebelumnya.
        // Baris bersaldo sendiri padahal transaksi ini sudah bersaldo (atau cur kosong setelah baris sebelumnya selesai):
        // transaksi baru yang tanggalnya tak terbaca (OCR), tanggalnya ikut baris sebelumnya (atau periode halaman ini).
        if (d.saldo && ((cur && /\d/.test(cur[iSaldo]) && (yAkhir - d.y < h * 6 || d.nom)) || (!cur && d.nom && tglLalu))) {
          if (cur) rows.push(cur)
          const tglBaru = cur ? (Array.isArray(rows.at(-1)) ? rows.at(-1)[iTgl] : rows.at(-1)?.tgl) : null
          cur = [...d.teks]; cur[iTgl] = tglBaru || tglLalu; yAkhir = d.y
        } else if (cur && yAkhir - d.y < h * 3.2) { gabung(cur, d.teks); yAkhir = d.y } else if (cur) { rows.push(cur); cur = null }
      }
      if (cur) rows.push(cur)
    }
    // Sel halaman ini → per kunci kolom (tiap halaman bisa punya susunan kolom berbeda); kolom teks lain (nama
    // pengirim/penerima, bank, referensi) dikumpulkan untuk Keterangan bila tidak ada kolom keterangan.
    for (let r = awal; r < rows.length; r++) {
      const sel = rows[r], o = { _lain: [] }
      kolom.forEach((c, i) => { if (c.kunci) o[c.kunci] = sel[i]; else if (sel[i]) o._lain.push(sel[i]) })
      rows[r] = o
    }
  }
  if (!kolom || !rows.length) return null
  // Tabel baku: kolom dikenali + kolom teks lain (nama pengirim/penerima, bank, referensi) digabung ke Keterangan bila
  // tidak ada kolom keterangan.
  const kunci = ['no', 'tgl', 'ket', 'db', 'cr', 'mutasi', 'tanda', 'saldo'].filter(k => k === 'ket' || rows.some(r => k in r))
  // Hanya satukan pecahan ribuan ("343 565,040.77"), jangan satukan dua nominal utuh yang sudah berdesimal
  // ("11,000,000.00 0.00" → kalau disatukan jadi kuadriliun).
  const angkaSel = (s, k) => {
    const t = String(s || '').trim().replace(/(?<![.,]\d{2})\b(\d{1,3})\s+(?=\d{3}(?:[.,]\d{3})*(?:[.,]\d{2})?\b)/g, '$1')
    const daftar = t.split(/\s+/).filter(x => /\d/.test(x))
    if (daftar.length <= 1) return t
    return k === 'saldo' ? daftar.at(-1) : (daftar.find(x => /[1-9]/.test(x)) || daftar[0])
  }
  const baku = rows.map(r => kunci.map(k => {
    if (k === 'ket') return 'ket' in r ? r.ket : r._lain.join(' ')
    return ANGKA.has(k) ? angkaSel(r[k] ?? '', k) : r[k] ?? ''
  }))
  return { rows: [kunci.map(k => NAMA_KOLOM[k]), ...baku], kolom }
}

// Potongan teks → transaksi (null bila tidak ada judul tabel yang dikenali).
export function trxDariKolom(items, opsi = {}) {
  const t = tabelDariItems(items, opsi)
  return t ? trxDariTabel(t.rows, opsi) : null
}
