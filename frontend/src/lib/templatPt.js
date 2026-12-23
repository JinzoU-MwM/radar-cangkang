// Daftar pemakaian template invoice per PT (permintaan tim 16 Des 2026): tiap PT memakai template sendiri, dan template
// yang sudah dipakai satu PT tidak dipilihkan untuk PT lain. Daftar: [{ t: kunci template, pt: nama PT, tgl }].

// Nama PT dibandingkan tanpa beda huruf besar, tanda baca, spasi, dan awalan "PT".
export const kunciPt = pt => String(pt || '').toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim().replace(/^(PT\s+)+/, '')

// Template untuk PT: yang terakhir dipakai PT itu; bila belum pernah, template pertama (sesuai urutan) yang belum
// dipakai PT mana pun. Semua sudah terpakai: null.
export function pilihTemplat(daftar, pt, urutan) {
  const k = kunciPt(pt)
  if (!k) return null
  const milik = [...daftar].reverse().find(d => kunciPt(d.pt) === k && urutan.includes(d.t))
  if (milik) return milik.t
  const terpakai = new Set(daftar.map(d => d.t))
  return urutan.find(t => !terpakai.has(t)) ?? null
}

// Nama PT lain yang sudah memakai template t.
export const dipakaiLain = (daftar, t, pt) => [...new Set(daftar.filter(d => d.t === t && kunciPt(d.pt) !== kunciPt(pt)).map(d => d.pt))]

// Catat pemakaian (sekali per pasangan template dan PT); mengembalikan daftar baru.
export function catatPemakaian(daftar, t, pt, tgl) {
  if (!t || !kunciPt(pt) || daftar.some(d => d.t === t && kunciPt(d.pt) === kunciPt(pt))) return daftar
  return [...daftar, { t, pt: String(pt).trim(), tgl }]
}

// Rapikan daftar tema unggahan: buang tema bawaan dan duplikat nama (simpan yang terakhir).
export function rapikanTemplat(daftar) {
  const peta = new Map()
  for (const t of Array.isArray(daftar) ? daftar : []) {
    if (!t || t.bawaan || !t.id) continue
    const k = String(t.nama || t.id).trim().toLowerCase()
    if (peta.has(k)) peta.delete(k)
    peta.set(k, t)
  }
  return [...peta.values()]
}

// Gabungkan tema dari server dengan tema lokal-saja (yang belum tersimpan ke server, mis. di domain publik).
// Tema yang sudah dihapus di server tidak dimasukkan lagi dari cache lokal.
export function gabungTemplat(server, lokal) {
  const dariServer = rapikanTemplat(server)
  const hanyaLokal = rapikanTemplat(lokal).filter(t => t.lokal)
  return rapikanTemplat([...dariServer, ...hanyaLokal])
}

// Saring tema bawaan dengan membuang id yang dihapus pengguna di browser ini.
export function saringTemplatBawaan(bawaan, dibuang) {
  const mati = new Set(Array.isArray(dibuang) ? dibuang : [])
  return (Array.isArray(bawaan) ? bawaan : []).filter(t => t && !mati.has(t.id))
}
