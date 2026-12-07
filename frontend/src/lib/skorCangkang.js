// Skor potensi cangkang (0–100): seberapa mirip emiten dengan calon backdoor listing, dari ukuran, porsi pengendali,
// free float, akumulasi insider, dan keterbukaan yang ditandai (lib/peringatan.js). Hanya penyaring awal:
// skor tinggi berarti layak dicek, bukan bukti ada aksi korporasi.

// Nama atas sekuritas/kustodian/dana: pembeli sebenarnya tidak terlihat (sama dengan AKUM_KUSTODIAN_RX di server).
export const KUSTODIAN_RX = /SEKURITAS|SECURITIES|CUSTODY|CUSTODIAN|NOMINEE|\bBANK\b|\bFUNDS?\b|ASSET MANAGEMENT|INVESTMENT MANAGEMENT|PERSHING|\bLLC\b|\bBNP\b|\bDBS\b|\bUOB\b|CITIBANK|HSBC|JPMORGAN|MORGAN STANLEY|GOLDMAN|MELLON|NORTHERN TRUST/i

const M = 1e9
const n1 = v => Number(v).toLocaleString('id-ID', { maximumFractionDigits: 2 })
export const rpMcap = v => v >= 1e12 ? `Rp${n1(v / 1e12)} T` : `Rp${Math.round(v / M).toLocaleString('id-ID')} M`

// Input:
//   mcap (Rp), float (%), ctrlPct (%)
//   akum: { name, from, to, chg, buys, sells, kustodian, pengendali, buyback, baru, awalTakPasti } atau null
//   sinyal: aturan keterbukaan (lib/peringatan.js ATURAN) yang muncul dalam ~6 bulan
// Hasil: { skor, tingkat: 'tinggi'|'sedang'|'rendah', alasan: [{ teks, poin }] }
export function skorCangkang({ mcap, float, ctrlPct, akum = null, sinyal = [] } = {}) {
  const alasan = []
  const tambah = (poin, teks) => { if (poin) alasan.push({ poin, teks }) }

  if (mcap > 0) {
    const p = mcap < 100 * M ? 25 : mcap < 300 * M ? 20 : mcap < 500 * M ? 12 : mcap < 1000 * M ? 6 : 0
    tambah(p, `Kapitalisasi kecil ${rpMcap(mcap)}`)
    if (!p) alasan.push({ poin: 0, teks: `Kapitalisasi ${rpMcap(mcap)}, tidak tergolong kecil` })
  }
  if (ctrlPct != null) {
    const p = ctrlPct < 20 ? 20 : ctrlPct < 30 ? 15 : ctrlPct < 40 ? 8 : ctrlPct >= 60 ? -10 : 0
    if (p > 0) tambah(p, `Pengendali hanya ${n1(ctrlPct)}%, mudah dilampaui`)
    else if (p < 0) tambah(p, `Pengendali kuat ${n1(ctrlPct)}%`)
  }
  if (float != null) tambah(float >= 60 ? 10 : float >= 40 ? 6 : 0, `Free float ${n1(float)}%`)

  if (akum && !akum.buyback) {
    const asal = akum.awalTakPasti ? '?' : n1(akum.from)
    const ket = `${akum.name} ${asal} → ${n1(akum.to)}%, ${akum.buys}× beli${akum.sells ? `, ${akum.sells}× jual` : ''}`
    if (akum.pengendali) tambah(5, `Pengendali menambah porsi: ${ket}`)
    else if (akum.kustodian) tambah(6, `Akumulasi atas nama sekuritas/kustodian (pembeli asli tidak terlihat): ${ket}`)
    else tambah(akum.chg >= 2 || akum.to >= 5 ? 20 : akum.buys >= 10 ? 12 : 8, `Akumulasi insider: ${ket}`)
    if (!akum.pengendali && ctrlPct > 0 && ctrlPct < 50 && akum.to >= ctrlPct * 0.5)
      tambah(5, `Porsi akumulator sudah separuh lebih porsi pengendali`)
  }

  // Sinyal keterbukaan: tiap jenis dihitung sekali, total paling banyak 35 poin.
  let ps = 0
  for (const a of [...new Map(sinyal.filter(Boolean).map(a => [a.k, a])).values()]) {
    const p = Math.min(a.poin, 35 - ps)
    if (p <= 0) break
    ps += p
    tambah(p, `Keterbukaan: ${a.label}`)
  }

  const skor = Math.max(0, Math.min(100, alasan.reduce((s, x) => s + x.poin, 0)))
  return { skor, tingkat: skor >= 60 ? 'tinggi' : skor >= 40 ? 'sedang' : 'rendah', alasan }
}

// Saringan "potensi ganti pengendali" untuk baris Akumulasi Insider, mengikuti ambang resmi:
// - POJK 9/2018 Pasal 1 angka 4: pengendali = >50% saham bersuara, atau mampu menentukan pengelolaan. Bila
//   pengendali sekarang tidak mayoritas (≤50%), kendali bisa berpindah tanpa ada pihak yang melewati 50%.
// - POJK 9/2018 Pasal 1 angka 7: pemegang saham utama ≥20% hak suara.
// - POJK 4/2024: kepemilikan ≥5% wajib dilaporkan; di bawah itu porsi akumulator belum berarti.
// Pihak lain saja (bukan pengendali, buyback, atau rekening kustodian). Butuh porsi pengendali (server mengisinya
// hanya untuk 40 emiten teratas); baris tanpa itu tidak bisa dinilai. Hanya tanda awal: ganti pengendali sah butuh
// pengumuman pengambilalihan dan tender offer wajib.
export const GANTI = { mayoritas: 50, utama: 20, lapor: 5 }
export function statusPengendali(r) {
  if (!r || r.pengendali || r.buyback || r.kustodian || r.ctrlPct == null || !(r.to > 0)) return null
  const { mayoritas, utama, lapor } = GANTI
  // Sudah di atas pengendali/50% sejak awal periode: pemegang lama (biasanya bagian kelompok pengendali yang namanya
  // tidak tercatat sebagai pengendali), bukan pihak yang sedang menyalip.
  const awal = r.awalTakPasti ? 0 : (r.from ?? 0)
  if (awal >= r.ctrlPct || awal > mayoritas) return null
  if (r.to > mayoritas) return { k: 'mayoritas', label: 'lewat 50%', tip: `Porsi ${n1(r.to)}% melewati 50%: memenuhi definisi pengendali (POJK 9/2018 Pasal 1 angka 4)` }
  if (r.ctrlPct > mayoritas || r.to < lapor) return null
  const jarak = r.ctrlPct - r.to
  if (jarak <= 0) return { k: 'lewat', label: 'lewati pengendali', tip: `Porsi ${n1(r.to)}% sudah menyamai atau melewati pengendali ${n1(r.ctrlPct)}%` }
  if (r.to >= utama) return { k: 'utama', label: 'pemegang utama', tip: `Porsi ${n1(r.to)}% ≥20% (pemegang saham utama), ${n1(jarak)} poin di bawah pengendali ${n1(r.ctrlPct)}%` }
  return { k: 'awal', label: `${n1(jarak)} poin di bawah pengendali`, tip: `Porsi ${n1(r.to)}% (≥5%, wajib lapor), pengendali ${n1(r.ctrlPct)}% tidak mayoritas` }
}
export const potensiGantiPengendali = r => !!statusPengendali(r)

// Akumulator utama dari ringkasan insider per pemegang (/api/insider?days=…, holders: from/to/change/buys/sells):
// net beli berulang, bukan pengendali. Dipakai skor di halaman emiten.
export function akumDariHolders(holders, ctrlName = '') {
  const norm = s => String(s || '').toUpperCase().replace(/\b(PT|TBK|LTD|PTE|LIMITED|INC)\b/g, '').replace(/[^A-Z0-9]/g, '')
  const nc = norm(ctrlName)
  const h = (holders || [])
    .filter(x => x.change > 0 && x.buys >= 2 && x.buys >= 2 * x.sells)
    .map(x => ({ ...x, pengendali: !!nc && (norm(x.name).includes(nc) || nc.includes(norm(x.name))) }))
    .sort((a, b) => (a.pengendali - b.pengendali) || b.change - a.change)[0]
  if (!h) return null
  return { name: h.name, from: h.from, to: h.to, chg: h.change, buys: h.buys, sells: h.sells,
    kustodian: KUSTODIAN_RX.test(h.name), pengendali: h.pengendali, baru: h.from < 1 }
}
