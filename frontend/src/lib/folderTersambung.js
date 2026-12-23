// Folder rekening koran tersambung per PT (tab Rekening Koran). Pengguna memilih satu atau beberapa folder bank (bukan
// harus folder induk, mis. tanpa folder rekening USD); izinnya diingat Chrome/Edge (File System Access API). Hasil baca
// tiap berkas disimpan di IndexedDB browser ini (tidak dikirim ke server), jadi setelah halaman dimuat ulang daftar
// berkas langsung tampil lagi, dan "Periksa pembaruan" hanya membaca berkas yang baru atau berubah.

// Kunci simpanan per PT: huruf besar, tanpa tanda baca dan awalan PT ("PT Adam Internasional" = "ADAM INTERNASIONAL").
export function kunciPt(nama) {
  return String(nama || '').toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim().replace(/^PT\s+/, '').replace(/\s+TBK$/, '')
}

// Kunci satu berkas: folder tersambung + jalur di dalamnya (nama "1. JANUARI.pdf" bisa ada di beberapa folder, dan dua
// folder bisa sama namanya, mis. 2024/BANK BSI dan 2025/BANK BSI); unggahan biasa memakai jalur atau namanya.
export const kunciBerkas = b => b.kunci || b.jalur || b.nama

// Daftar isi folder sekarang dibanding berkas yang sudah ada di daftar (folder yang sama):
// baru = belum pernah dibaca dan tidak dihapus pengguna; berubah = ukuran atau waktu ubah berbeda; hilang = sudah
// tidak ada di folder.
export function rencanaPembaruan(isi, ada, dibuang = []) {
  const lama = new Map(ada.map(b => [b.kunci, b])), buang = new Set(dibuang), kini = new Set(isi.map(f => f.kunci))
  const baru = [], berubah = []
  for (const f of isi) {
    const b = lama.get(f.kunci)
    if (!b) { if (!buang.has(f.kunci)) baru.push(f) }
    else if (b.ukuran !== f.ukuran || b.ubah !== f.ubah) berubah.push(f)
  }
  return { baru, berubah, hilang: ada.filter(b => !kini.has(b.kunci)) }
}

export const teksPembaruan = r => {
  const bagian = [r.baru.length && `${r.baru.length} berkas baru`, r.berubah.length && `${r.berubah.length} berubah`, r.hilang.length && `${r.hilang.length} terhapus dari folder`].filter(Boolean)
  return bagian.length ? bagian.join(', ') : 'tidak ada berkas baru atau berubah'
}

// Versi pembaca rekening koran: naikkan saat ada perbaikan besar OCR/parser supaya berkas PERIKSA tersimpan otomatis
// dibaca ulang ketika PT dibuka lagi.
export const VERSI_BACA = 2

// Data berkas yang disimpan: hasil baca dan koreksi pengguna (bank, rekening, baris yang dibetulkan), tanpa File.
const SIMPAN = ['nama', 'jalur', 'kunci', 'folder', 'ukuran', 'ubah', 'bank', 'rekening', 'jumlah', 'trx', 'info', 'ocr', 'koreksi', 'catatan', 'galat', 'terkunci']
export const dataSimpan = b => JSON.parse(JSON.stringify(Object.fromEntries(SIMPAN.map(k => [k, b[k] ?? null]))))

// Isi folder (termasuk subfolder) → [{ kunci, jalur, nama, ukuran, ubah, ambil }]; jalur diawali nama folder seperti
// unggah folder biasa ("BANK MUAMALAT 9798/1. JAN.pdf"), jadi bank dan rekening tetap terbaca dari nama folder.
// Berkas tersembunyi (".", mis. "._x.pdf" metadata Mac) dilewati.
export async function isiFolder(folder, terima) {
  const out = []
  async function jelajah(h, jalur) {
    for await (const anak of h.values()) {
      if (anak.name.startsWith('.')) continue
      if (anak.kind === 'directory') { await jelajah(anak, `${jalur}${anak.name}/`); continue }
      if (!terima.test(anak.name)) continue
      const f = await anak.getFile()
      out.push({ kunci: `${folder.id}:${jalur}${anak.name}`, jalur: jalur + anak.name, nama: anak.name, ukuran: f.size, ubah: f.lastModified, file: f, ambil: () => anak.getFile() })
    }
  }
  await jelajah(folder.handle, `${folder.handle.name}/`)
  return out
}

export const dukungFolder = () => typeof window !== 'undefined' && 'showDirectoryPicker' in window

// Izin baca folder: Chrome meminta ulang sekali setelah browser dibuka lagi (harus dari klik pengguna).
export async function izinSudahAda(handle) {
  return (await handle?.queryPermission?.({ mode: 'read' })) === 'granted'
}
export async function izinBaca(handle) {
  const o = { mode: 'read' }
  if ((await handle.queryPermission?.(o)) === 'granted') return true
  return (await handle.requestPermission?.(o)) === 'granted'
}

// IndexedDB: satu catatan per PT { kunci, nama, folder: [{ id, nama, handle }], berkas: [...], dibuang: [kunci] }.
const DB = 'radar-rekening', TOKO = 'pt'
function buka() {
  return new Promise((ok, gagal) => {
    const r = indexedDB.open(DB, 1)
    r.onupgradeneeded = () => r.result.createObjectStore(TOKO, { keyPath: 'kunci' })
    r.onsuccess = () => ok(r.result)
    r.onerror = () => gagal(r.error)
  })
}
async function jalankan(mode, f) {
  const db = await buka()
  try {
    return await new Promise((ok, gagal) => {
      const tx = db.transaction(TOKO, mode), hasil = f(tx.objectStore(TOKO))
      tx.oncomplete = () => ok(hasil.result)
      tx.onerror = () => gagal(tx.error)
    })
  } finally { db.close() }
}
export const ambilPt = kunci => (kunci ? jalankan('readonly', s => s.get(kunci)).catch(() => null) : Promise.resolve(null))
export const simpanPt = data => jalankan('readwrite', s => s.put(data))
export const hapusPt = kunci => (kunci ? jalankan('readwrite', s => s.delete(kunci)) : Promise.resolve())
export const daftarPt = () => jalankan('readonly', s => s.getAll()).then(a => a.map(x => ({ kunci: x.kunci, nama: x.nama, folder: x.folder?.length || 0, namaFolder: (x.folder || []).map(f => f.nama), berkas: x.berkas?.length || 0 }))).catch(() => [])
