// Garis tabel pada gambar hasil scan (abu-abu 0–255, satu bita per piksel). Tabel berbingkai membuat OCR kacau:
// garis menempel ke huruf dan angka ("|5:000/000.00-"). Garis dicari, dihapus (diputihkan), lalu kolom-kolom di antara
// garis tegak dibaca satu per satu sebagai blok sempit.

// Run gelap terpanjang per baris (arah mendatar) atau per kolom (arah tegak).
function runGelap(g, w, h, tegak, gelap) {
  const n = tegak ? w : h, m = tegak ? h : w
  const out = new Int32Array(n)
  for (let i = 0; i < n; i++) {
    let run = 0, maks = 0
    for (let j = 0; j < m; j++) {
      const v = tegak ? g[j * w + i] : g[i * w + j]
      if (v < gelap) { run++; if (run > maks) maks = run } else run = 0
    }
    out[i] = maks
  }
  return out
}

// Kelompok indeks berurutan yang lolos → posisi tengah garis.
function kelompok(lolos) {
  const garis = []
  let awal = -1
  for (let i = 0; i <= lolos.length; i++) {
    if (i < lolos.length && lolos[i]) { if (awal < 0) awal = i } else if (awal >= 0) { garis.push(Math.round((awal + i - 1) / 2)); awal = -1 }
  }
  return garis
}

// Garis tabel utama: mendatar (panjang ≥ 40% lebar; kotak kop yang kecil tidak ikut) dan tegak yang menyambung
// sepanjang tabel itu (≥ 60% tinggi tabel gelap). null bila bukan tabel berbingkai (kurang dari 3 garis mendatar atau 4 tegak).
export function cariGaris(g, w, h, { gelap = 200 } = {}) {
  const hz = runGelap(g, w, h, false, gelap)
  const datar = kelompok(Array.from(hz, r => r >= w * 0.4))
  if (datar.length < 3) return null
  const atas = datar[0], bawah = datar.at(-1), tinggi = bawah - atas
  const lolos = new Array(w).fill(false)
  for (let x = 0; x < w; x++) {
    // Garis hasil scan bisa putus-putus: dihitung banyaknya piksel gelap, bukan run terpanjang.
    // Sisa kemiringan membuat garis melebar beberapa piksel: tetangga kiri-kanan ikut dihitung.
    let n = 0
    for (let y = atas; y <= bawah; y++) { const i = y * w + x; if (g[i] < gelap || (x && g[i - 1] < gelap) || (x < w - 1 && g[i + 1] < gelap)) n++ }
    lolos[x] = n >= tinggi * 0.6
  }
  const tegak = kelompok(lolos)
  if (tegak.length < 4) return null
  // Garis mendatar di luar tabel (garis pemisah kepala halaman di atas kop) dibuang: tabel dimulai di garis mendatar
  // pertama yang di bawahnya garis-garis tegak sudah ada, dan berakhir di garis terakhir yang di atasnya masih ada.
  const adaTegak = (y0, y1) => {
    let n = 0
    for (const x of tegak) {
      let d = 0
      for (let y = Math.max(0, y0); y < Math.min(h, y1); y++) for (let dx = -2; dx <= 2; dx++) if (g[y * w + Math.min(w - 1, Math.max(0, x + dx))] < gelap) { d++; break }
      if (d >= (y1 - y0) * 0.6) n++
    }
    return n >= tegak.length * 0.7
  }
  const dalam = datar.filter((y, i) => adaTegak(y + 4, y + 16) || adaTegak(y - 16, y - 4))
  const i0 = datar.findIndex(y => adaTegak(y + 4, y + 16)), i1 = datar.findLastIndex(y => adaTegak(y - 16, y - 4))
  if (i0 < 0 || i1 <= i0 || dalam.length < 3) return null
  return { datar: datar.slice(i0, i1 + 1), tegak }
}

// Putihkan piksel garis: run gelap mendatar ≥ 4% lebar atau tegak ≥ 2% tinggi, ditebalkan satu piksel. Huruf dan angka
// jauh lebih pendek dari itu sehingga tidak ikut terhapus.
export function hapusGaris(g, w, h, { gelap = 200 } = {}) {
  const tanda = new Uint8Array(w * h)
  const minH = Math.max(20, Math.round(w * 0.04)), minV = Math.max(20, Math.round(h * 0.02))
  for (let y = 0; y < h; y++) {
    let s = -1
    for (let x = 0; x <= w; x++) {
      const d = x < w && g[y * w + x] < gelap
      if (d) { if (s < 0) s = x } else if (s >= 0) { if (x - s >= minH) for (let k = s; k < x; k++) tanda[y * w + k] = 1; s = -1 }
    }
  }
  for (let x = 0; x < w; x++) {
    let s = -1
    for (let y = 0; y <= h; y++) {
      const d = y < h && g[y * w + x] < gelap
      if (d) { if (s < 0) s = y } else if (s >= 0) { if (y - s >= minV) for (let k = s; k < y; k++) tanda[k * w + x] = 1; s = -1 }
    }
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x
    if (tanda[i] || (x && tanda[i - 1]) || (x < w - 1 && tanda[i + 1]) || (y && tanda[i - w]) || (y < h - 1 && tanda[i + w])) g[i] = 255
  }
  return g
}

// Kotak tiap kolom tabel (di antara garis tegak berurutan, setinggi tabel) untuk dibaca terpisah.
export function kotakKolom({ datar, tegak }, { pinggir = 3 } = {}) {
  const atas = datar[0], bawah = datar.at(-1)
  const out = []
  for (let i = 0; i + 1 < tegak.length; i++) {
    const left = tegak[i] + pinggir, width = tegak[i + 1] - tegak[i] - 2 * pinggir
    if (width > 12) out.push({ left, top: atas + pinggir, width, height: bawah - atas - 2 * pinggir })
  }
  return out
}

// Kemiringan halaman (radian) dari gambar: sudut yang membuat piksel gelap paling terkumpul per baris (garis tabel
// dan baris teks jadi lurus). Kasar dulu pada gambar diperkecil 4×, lalu dihaluskan pada gambar diperkecil 2×.
function titikGelap(g, w, h, f, gelap) {
  const W = Math.floor(w / f), H = Math.floor(h / f), titik = []
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let d = false
    for (let j = 0; j < f && !d; j++) for (let i = 0; i < f; i++) if (g[(y * f + j) * w + x * f + i] < gelap) { d = true; break }
    if (d) titik.push(x, y)
  }
  return { titik, W, H }
}
function sudutTerbaik({ titik, W, H }, dari, sampai, langkah) {
  let terbaik = 0, nilai = -1
  const hist = new Float64Array(H * 2 + W * 2)
  for (let a = dari; a <= sampai + 1e-9; a += langkah) {
    const t = Math.tan((a * Math.PI) / 180)
    hist.fill(0)
    for (let k = 0; k < titik.length; k += 2) hist[Math.round(titik[k + 1] - titik[k] * t) + W]++
    let v = 0
    for (let k = 0; k < hist.length; k++) v += hist[k] * hist[k]
    if (v > nilai) { nilai = v; terbaik = a }
  }
  return terbaik
}
export function kemiringanGambar(g, w, h, { gelap = 200, maks = 2 } = {}) {
  const kasar = sudutTerbaik(titikGelap(g, w, h, 4, gelap), -maks, maks, 0.1)
  const halus = sudutTerbaik(titikGelap(g, w, h, 2, gelap), kasar - 0.15, kasar + 0.15, 0.02)
  return (halus * Math.PI) / 180
}

// Putar gambar sebesar -sudut di sekitar titik tengah (meluruskan halaman miring); tetangga terdekat, tepi putih.
export function putar(g, w, h, sudut) {
  if (Math.abs(sudut) < 1e-4) return g
  const out = new Uint8Array(w * h).fill(255)
  const c = Math.cos(sudut), s = Math.sin(sudut), cx = w / 2, cy = h / 2
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = x - cx, dy = y - cy
    const sx = Math.round(cx + dx * c - dy * s), sy = Math.round(cy + dx * s + dy * c)
    if (sx >= 0 && sx < w && sy >= 0 && sy < h) out[y * w + x] = g[sy * w + sx]
  }
  return out
}

// Kata satu kolom (hasil OCR kotak kolom, satuan halaman: y naik ke atas) → baris pertama tiap sel diratakan ke baris
// pertama sel lain di baris tabel yang sama (sel tengah/atas sejajar), supaya angka tidak tergeser ke baris tabel lain.
// `batas`: posisi garis mendatar dalam satuan halaman (menurun dari atas ke bawah).
export function ratakanSel(kata, batas, atasBaris) {
  const out = []
  for (let i = 0; i + 1 < batas.length; i++) {
    const sel = kata.filter(k => k.y <= batas[i] && k.y > batas[i + 1])
    if (!sel.length) continue
    const geser = atasBaris[i] - Math.max(...sel.map(k => k.y))
    for (const k of sel) out.push({ ...k, y: k.y + geser })
  }
  return out
}
// Baris pertama tiap baris tabel: posisi teks tertinggi dari semua kolom di antara dua garis mendatar.
export function atasTiapBaris(kata, batas) {
  const out = []
  for (let i = 0; i + 1 < batas.length; i++) {
    const y = kata.filter(k => k.y <= batas[i] && k.y > batas[i + 1]).map(k => k.y)
    out.push(y.length ? Math.max(...y) : (batas[i] + batas[i + 1]) / 2)
  }
  return out
}

// Garis antar-baris yang tidak terdeteksi (pudar, tertimpa cap/coretan) membuat dua baris tabel jadi satu pita. Pita
// yang memuat dua tanggal atau lebih dipecah tepat di atas tiap tanggal berikutnya. `batas` menurun (satuan halaman).
const TGL_RX = /^\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4}$/
export function pecahBaris(batas, kata) {
  const out = [batas[0]]
  for (let i = 0; i + 1 < batas.length; i++) {
    const tgl = kata.filter(k => TGL_RX.test(String(k.str).trim()) && k.y <= batas[i] && k.y > batas[i + 1]).sort((a, b) => b.y - a.y)
    // Tanggal-tanggal berjarak lebih dari satu baris teks; batas baru sedikit di atas tanggal itu.
    for (let j = 1; j < tgl.length; j++) {
      const h = tgl[j].h || 6
      if (tgl[j - 1].y - tgl[j].y > h * 1.5) out.push(tgl[j].y + h * 0.9)
    }
    out.push(batas[i + 1])
  }
  return out
}

// Perjelas kontras halaman scan pudar/dot-matrix: regangkan rentang keabuan dari persentil gelap–terang dan
// gelapkan goresan tipis di bawah latar lokal agar huruf/angka tipis lebih terbaca OCR.
export function perjelasGambar(g) {
  const hist = new Uint32Array(256)
  for (let i = 0; i < g.length; i++) hist[g[i]]++
  const total = g.length || 1
  let lo = 0, hi = 255, acc = 0
  for (let i = 0; i < 256; i++) { acc += hist[i]; if (acc >= total * 0.01) { lo = i; break } }
  acc = 0
  for (let i = 255; i >= 0; i--) { acc += hist[i]; if (acc >= total * 0.05) { hi = i; break } }
  const span = Math.max(20, hi - lo)
  const out = new Uint8Array(g.length)
  for (let i = 0; i < g.length; i++) {
    const norm = Math.max(0, Math.min(1, (g[i] - lo) / span))
    // Gamma > 1 menggelapkan tinta abu-abu pudar tanpa menghitamkan latar putih bersih.
    out[i] = norm >= 0.88 ? 255 : Math.round(Math.pow(norm / 0.88, 1.8) * 240)
  }
  return out
}
