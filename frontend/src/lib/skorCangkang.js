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

// Saringan "potensi ganti pengendali / backdoor" untuk baris Akumulasi Insider: pihak lain (bukan pengendali,
// buyback, atau rekening kustodian) yang porsinya sudah berarti, di emiten kecil dengan pengendali minoritas.
// Pola PEGE, RELF, DEFI. Butuh mcap dan porsi pengendali; baris tanpa keduanya tidak bisa dinilai.
export const GANTI = { ctrlMaks: 40, porsiMin: 3, mcapMaks: 1000 * M }
export function potensiGantiPengendali(r) {
  if (!r || r.pengendali || r.buyback || r.kustodian) return false
  if (!(r.mcap > 0) || r.ctrlPct == null) return false
  return r.ctrlPct < GANTI.ctrlMaks && r.to >= GANTI.porsiMin && r.mcap < GANTI.mcapMaks
}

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
