// Hasil OCR (baris tesseract.js beserta kotak kata dan garis dasarnya) → potongan teks { str, x, w, y, h, page }
// berkoordinat seperti PDF (y naik ke atas, satuan = piksel × skala), siap dibaca lib/bacaKolom.js dan susunBaris.
// Hasil scan sering miring sedikit: kemiringan halaman diambil dari median kemiringan garis dasar baris yang panjang,
// lalu tiap kata diluruskan, supaya kata dalam satu baris tabel tetap satu baris.

// Rapikan salah baca tanda baca di angka: "586.,77" → "586.77", "2,500.00~" → "2,500.00-".
// Angka berformat ribuan yang huruf/simbolnya salah baca OCR ("§0,000,000.00", "S,000.00", "1O,000") dibetulkan.
const ANGKA_SALAH = { '§': '5', S: '5', s: '5', O: '0', o: '0', D: '0', l: '1', I: '1', '|': '1', B: '8' }
const betulAngka = s => (/^[-+]?[\d§SsOoDlI|B]{1,3}(?:[.,][\d§SsOoDlI|B]{3})+(?:[.,]\d{2})?-?$/.test(s) && /\d/.test(s)
  ? s.replace(/[§SsOoDlI|B]/g, c => ANGKA_SALAH[c]) : s)
const rapikan = s => betulAngka(String(s || '').replace(/(\d)[.,]{2,}(\d)/g, (m, a, b) => `${a}${m.slice(-2, -1)}${b}`).replace(/(\d)~$/, '$1-'))

export function kemiringan(lines, lebar = 0) {
  const miring = []
  for (const l of lines || []) {
    const b = l.baseline
    if (!b || b.x1 - b.x0 < Math.max(lebar * 0.25, 1)) continue
    miring.push((b.y1 - b.y0) / (b.x1 - b.x0))
  }
  if (!miring.length) return 0
  miring.sort((a, b) => a - b)
  const m = miring[Math.floor(miring.length / 2)]
  return Math.abs(m) < 0.1 ? m : 0
}

export function kataDariBaris(lines, { page = 1, skala = 1, tinggi = null } = {}) {
  // Tiap kata memakai garis dasar barisnya (bukan bawah kotaknya, yang turun karena huruf berekor seperti p, g, y).
  const dasar = (l, x) => { const b = l.baseline; return b && b.x1 > b.x0 ? b.y0 + (b.y1 - b.y0) * (x - b.x0) / (b.x1 - b.x0) : null }
  const semua = (lines || []).flatMap(l => (l.words || []).map(w => ({ ...w, garis: l })))
  const lebar = Math.max(0, ...semua.map(w => w.bbox.x1))
  const tinggiPx = Math.max(0, ...semua.map(w => w.bbox.y1))
  const m = kemiringan(lines, lebar)
  const H = tinggi ?? tinggiPx * skala
  return semua.filter(w => String(w.text || '').trim()).map(w => {
    const { x0, x1, y0, y1 } = w.bbox
    const tengah = (x0 + x1) / 2
    const lurus = (dasar(w.garis, tengah) ?? y1) - m * tengah
    // Kemiringan juga menggeser posisi mendatar: makin ke bawah, makin bergeser (kolom angka jadi tidak lurus).
    return { str: rapikan(w.text), x: (x0 + m * y1) * skala, w: (x1 - x0) * skala, y: H - lurus * skala, h: (y1 - y0) * skala, page }
  })
}
