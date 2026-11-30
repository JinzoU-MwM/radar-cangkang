// Tampilan Running Trade: format angka, label skor algo, dan ringkasan HAKA/HAKI dari /api/running-trade.
// Analisa polanya dihitung server (website/algotrade.py). Logika murni.

export const lot = v => v == null ? '–' : Number(v).toLocaleString('id-ID', { maximumFractionDigits: 0 })
export const rp = v => v == null ? '–' : 'Rp' + Number(v).toLocaleString('id-ID', { maximumFractionDigits: v < 200 ? 1 : 0 })

// Skor algo 0-100 -> label dan kelas warna (tag di tokens.css).
export function labelSkor(skor, cukup = true) {
  if (!cukup || skor == null) return { teks: 'Data belum cukup', kelas: 't-calm' }
  if (skor >= 60) return { teks: 'Algo kuat', kelas: 't-strong' }
  if (skor >= 35) return { teks: 'Ada tanda algo', kelas: 't-warn' }
  return { teks: 'Tanda lemah', kelas: 't-good' }
}

// Porsi lot HAKA vs HAKI untuk batang perbandingan.
export function porsiHaka(a) {
  const haka = Number(a?.lotHaka) || 0, haki = Number(a?.lotHaki) || 0
  if (!haka && !haki) return null
  return { haka, haki, pctHaka: Math.round(haka / (haka + haki) * 100) }
}

// Jeda penyegaran otomatis: tiap 5 detik di jaringan pribadi saat jam bursa, 60 detik untuk versi publik (cache),
// dan tidak menyegarkan di luar jam bursa.
export function jedaSegar(d) {
  if (!d?.jamBursa) return 0
  return d.publik ? 60_000 : 5_000
}

// Baris order book: offer dari harga tertinggi ke terendah di atas, bid dari tertinggi ke terendah di bawah.
// Tembok (antrean jauh lebih tebal) ditandai supaya mudah terlihat.
export function bukuOrder(ob) {
  if (!ob) return []
  const tanda = (x, tb) => ({ ...x, tembok: !!tb && tb.harga === x.harga })
  return [...(ob.offer || []).slice(0, 10).map(x => ({ ...tanda(x, ob.tembokOffer), sisi: 'offer' })).reverse(),
    ...(ob.bid || []).slice(0, 10).map(x => ({ ...tanda(x, ob.tembokBid), sisi: 'bid' }))]
}
