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

// Peristiwa order book dari perekam berkala (website/algotrade.py peristiwa()).
const JENIS = {
  offer_haka: 'Tembok offer muncul setelah HAKA',
  tembok_muncul: 'Tembok baru',
  ditarik: 'Tembok ditarik',
  dimakan: 'Tembok dimakan',
}
export function ketPeristiwa(e) {
  const sisi = e.sisi === 'offer' ? 'offer' : 'bid'
  const dasar = `${JENIS[e.jenis] || e.jenis} (${sisi}) ${lot(e.lot)} lot di ${rp(e.harga)}`
  if (e.jenis === 'offer_haka') return dasar + (e.turun ? ', lalu harga turun 2 fraksi atau lebih' : ', harga belum turun')
  if (e.jenis === 'ditarik') return dasar + `, hanya ${lot(e.transaksi)} lot yang ditransaksikan`
  if (e.jenis === 'dimakan') return dasar + `, ${lot(e.transaksi)} lot ditransaksikan`
  return dasar + (e.kali ? `, ${e.kali.toLocaleString('id-ID')} kali antrean lain` : '')
}
// Kelas warna: peristiwa yang menekan harga (offer setelah HAKA yang diikuti turun, tembok ditarik) = bahaya.
export const kelasPeristiwa = e => (e.jenis === 'offer_haka' && e.turun) || e.jenis === 'ditarik' ? 'neg' : e.jenis === 'dimakan' ? 'pos' : 'net'

const pct = (a, b) => Math.round(a / (a + b) * 100)
const arah = (p, kuat, lemah, imbang) => p >= 60 ? kuat : p <= 40 ? lemah : imbang

// Bacaan singkat order book: harga terbaik, perbandingan antrean, tembok. Antrean bisa ditarik kapan saja.
export function bacaOrderbook(ob) {
  if (!ob?.bid?.length || !ob?.offer?.length) return []
  const b0 = ob.bid[0], o0 = ob.offer[0]
  const totB = ob.bid.reduce((n, x) => n + (x.lot || 0), 0), totO = ob.offer.reduce((n, x) => n + (x.lot || 0), 0)
  const out = [`Bid ${rp(b0.harga)} · offer ${rp(o0.harga)}`]
  if (totB + totO) {
    const pb = pct(totB, totO)
    out.push(`Antrean bid ${pb}% vs offer ${100 - pb}%: ${arah(pb, 'beli lebih tebal', 'jual lebih tebal', 'seimbang')}`)
  }
  if (ob.tembokOffer) out.push(`Tembok offer ${lot(ob.tembokOffer.lot)} lot di ${rp(ob.tembokOffer.harga)}`)
  if (ob.tembokBid) out.push(`Tembok bid ${lot(ob.tembokBid.lot)} lot di ${rp(ob.tembokBid.harga)} (bisa ditarik)`)
  return out
}

// Bacaan singkat trade book: siapa yang lebih agresif hari ini dan di harga teramai.
export function bacaTradebook(tb) {
  const rows = (tb?.harga || []).filter(x => x.lotHaka + x.lotHaki > 0)
  if (!rows.length) return []
  const out = []
  if (tb.pctHaka != null) out.push(`HAKA ${tb.pctHaka}% vs HAKI ${100 - tb.pctHaka}%: ${arah(tb.pctHaka, 'pembeli lebih agresif', 'penjual lebih agresif', 'seimbang')}`)
  const ramai = rows.reduce((m, x) => x.lotHaka + x.lotHaki > m.lotHaka + m.lotHaki ? x : m)
  out.push(`Teramai di ${rp(ramai.harga)}: ` + (ramai.lotHaki > ramai.lotHaka * 1.3 ? 'HAKI lebih besar, penjual menekan'
    : ramai.lotHaka > ramai.lotHaki * 1.3 ? 'HAKA lebih besar, pembeli mengejar' : 'HAKA dan HAKI seimbang'))
  return out
}
