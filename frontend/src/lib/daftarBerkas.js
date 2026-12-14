// Daftar berkas rekening koran (tab Sampling, langkah Rekening Koran): status tiap berkas, pengelompokan per bank +
// nomor rekening dengan ringkasan, dan teks ringkas untuk tab. Berkas: { bank, rekening, jumlah, galat, periksa }.

// Status satu berkas: 'catatan' (berkas teks tanpa tabel mutasi, mis. "Agustus tidak ada karena saldo 0"), 'gagal' (tidak terbaca), 'periksa' (saldo putus), 'cocok', 'tak-teruji', atau 'membaca'.
export function statusBerkas(b) {
  if (b?.catatan) return 'catatan'
  if (b?.galat) return 'gagal'
  return b?.periksa?.status || 'membaca'
}
// Berkas yang perlu dicek pengguna: gagal dibaca atau saldonya tidak nyambung.
export const perluPeriksa = b => ['gagal', 'periksa'].includes(statusBerkas(b))

// Hitungan berkas: jumlah berkas, transaksi, dan per status.
export function hitungBerkas(daftar = []) {
  const r = { berkas: daftar.length, trx: 0, cocok: 0, periksa: 0, gagal: 0, takTeruji: 0, membaca: 0, catatan: 0 }
  for (const b of daftar) {
    r.trx += b.jumlah || 0
    const s = statusBerkas(b)
    if (s === 'tak-teruji') r.takTeruji++
    else r[s]++
  }
  return r
}

// Kelompok per bank + nomor rekening (huruf besar/kecil dan spasi diabaikan). Berkas tanpa bank dan rekening masuk
// kelompok "Lainnya" di akhir; kelompok lain urut nama bank lalu rekening. Tiap berkas membawa nomor urut aslinya.
export function kelompokBerkas(daftar = []) {
  const peta = new Map()
  daftar.forEach((b, i) => {
    const bank = (b.bank || '').trim(), rekening = (b.rekening || '').trim()
    const lain = !bank && !rekening
    const kunci = lain ? '' : `${bank.toUpperCase()}|${rekening.replace(/\D/g, '') || rekening.toUpperCase()}`
    if (!peta.has(kunci)) peta.set(kunci, { kunci, bank, rekening, lain, nama: lain ? 'Lainnya' : [bank || 'tanpa bank', rekening].filter(Boolean).join(' '), isi: [] })
    peta.get(kunci).isi.push({ b, no: i + 1 })
  })
  return [...peta.values()]
    .map(k => ({ ...k, ...hitungBerkas(k.isi.map(x => x.b)) }))
    .sort((a, c) => a.lain - c.lain || a.bank.localeCompare(c.bank, 'id') || a.rekening.localeCompare(c.rekening, 'id'))
}

// Teks ringkas di bawah nama tab, mis. "12 berkas · 2 PERIKSA". Gagal dibaca dihitung sebagai PERIKSA.
export function teksRingkas(daftar = []) {
  const h = hitungBerkas(daftar)
  if (!h.berkas) return ''
  const bagian = [`${h.berkas} berkas`]
  if (h.membaca) bagian.push(`${h.membaca} dibaca`)
  const masalah = h.periksa + h.gagal
  if (masalah) bagian.push(`${masalah} PERIKSA`)
  else if (!h.membaca && h.cocok && h.cocok + h.catatan === h.berkas) bagian.push('semua COCOK')
  return bagian.join(' · ')
}

// Berkas teks (.txt) tanpa tabel mutasi adalah catatan: isinya, atau nama berkasnya bila kosong.
export function teksCatatan(nama, isi) {
  const t = String(isi || '').trim()
  return t ? t.slice(0, 1000) : String(nama || '').replace(/\.txt$/i, '').trim()
}

// Unggah folder: nama folder tempat berkas (mis. "2024/BANK BSI 3305/1. JANUARI.pdf" → "BANK BSI 3305").
export function folderBerkas(jalur) {
  const bagian = String(jalur || '').split(/[\/]/).filter(Boolean)
  return bagian.length > 1 ? bagian.at(-2) : ''
}

// Bank dan nomor rekening dari nama folder, mis. "BANK BSI 3305" → { bank: 'BSI', rekening: '3305' }. Bank dari nama
// folder didahulukan (folder disusun pengguna; isi berkas bisa menyebut bank lain dari keterangan transfer). Nomor dari
// isi berkas dipakai bila berakhiran nomor folder (folder sering hanya memuat 4 digit akhir).
export function dariFolder(folder, deteksiBank) {
  const f = String(folder || '').toUpperCase()
  const bank = deteksiBank(f)
  const angka = f.match(/\d{3,}/g)
  return { bank, rekening: bank && angka ? angka.at(-1) : '' }
}
export function lengkapiDariFolder(daftar, deteksiBank) {
  const perFolder = new Map(), diSubfolder = new Set()
  for (const b of daftar) {
    // Folder terdekat yang menyebut bank (berkas bisa ada di subfolder, mis. "BANK MANDIRI 0111/EDUYYY/1. JANUARI.pdf").
    const bagian = String(b.jalur || '').split(/[\/]/).filter(Boolean).slice(0, -1).reverse()
    const folder = bagian.find(f => dariFolder(f, deteksiBank).bank)
    if (folder) perFolder.set(folder, [...(perFolder.get(folder) || []), b])
    if (folder && folder !== bagian[0]) diSubfolder.add(b)
  }
  for (const [folder, isi] of perFolder) {
    const f = dariFolder(folder, deteksiBank)
    if (!f.bank) continue
    const cocok = r => String(r || '').replace(/\D/g, '').endsWith(f.rekening)
    const lengkap = f.rekening && isi.map(b => b.rekening).find(r => r && cocok(r) && String(r).replace(/\D/g, '').length > f.rekening.length)
    for (const b of isi) {
      b.bank = f.bank
      if (!f.rekening) continue
      // Di subfolder (rekening lain milik pihak terkait): nomor dari dokumen sendiri dipertahankan.
      if (diSubfolder.has(b) && b.rekening) continue
      if (!b.rekening || !cocok(b.rekening)) b.rekening = lengkap || f.rekening
    }
  }
  return daftar
}

// Nama PT dari jalur folder unggahan ("PT KASAB JAYA INDONESIA/MUTASI REKENING/..."): bagian jalur pertama yang
// diawali PT/CV. Kosong bila tidak ada.
export function namaPtDariJalur(jalur) {
  for (const j of jalur || []) for (const bagian of String(j || '').split(/[\\/]/)) if (/^(PT|CV)\.?\s+\S/i.test(bagian.trim())) return bagian.trim()
  return ''
}

// Nama berkas unduhan: "Nama PT - Jenis.ext"; tanpa nama PT dipakai "Sampling". Karakter terlarang di Windows dibuang.
export function namaUnduhan(pt, jenis, ext) {
  const awal = String(pt || '').replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim() || 'Sampling'
  return `${awal} - ${jenis}.${ext}`
}
