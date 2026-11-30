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
  serap_bid: 'Bid diserap',
  serap_offer: 'Offer diisi ulang',
}
export function ketPeristiwa(e) {
  const sisi = e.sisi === 'offer' ? 'offer' : 'bid'
  const dasar = `${JENIS[e.jenis] || e.jenis} (${sisi}) ${lot(e.lot)} lot di ${rp(e.harga)}`
  if (e.jenis === 'offer_haka') return dasar + (e.turun ? ', lalu harga turun 2 fraksi atau lebih' : ', harga belum turun')
  if (e.jenis === 'ditarik') return dasar + `, hanya ${lot(e.transaksi)} lot yang ditransaksikan`
  if (e.jenis === 'dimakan') return dasar + `, ${lot(e.transaksi)} lot ditransaksikan`
  if (e.jenis === 'serap_bid') return `Bid diserap di ${rp(e.harga)}: ${lot(e.transaksi)} lot dihajar, antrean tetap ${lot(e.sisa)} lot dan harga tidak turun`
  if (e.jenis === 'serap_offer') return `Offer diisi ulang di ${rp(e.harga)}: ${lot(e.transaksi)} lot disambar, antrean tetap ${lot(e.sisa)} lot dan harga tidak naik`
  return dasar + (e.kali ? `, ${e.kali.toLocaleString('id-ID')} kali antrean lain` : '')
}
// Kelas warna: peristiwa yang menekan harga (offer setelah HAKA yang diikuti turun, tembok ditarik) = bahaya.
export const kelasPeristiwa = e => (e.jenis === 'offer_haka' && e.turun) || e.jenis === 'ditarik' || e.jenis === 'serap_offer' ? 'neg'
  : e.jenis === 'dimakan' || e.jenis === 'serap_bid' ? 'pos' : 'net'

const pct = (a, b) => Math.round(a / (a + b) * 100)

// Bacaan otomatis order book: harga terbaik, perbandingan antrean, dan tembok. Hanya menjelaskan angka yang tampil;
// antrean bisa ditarik kapan saja.
export function bacaOrderbook(ob) {
  if (!ob?.bid?.length || !ob?.offer?.length) return []
  const b0 = ob.bid[0], o0 = ob.offer[0]
  const totB = ob.bid.reduce((n, x) => n + (x.lot || 0), 0), totO = ob.offer.reduce((n, x) => n + (x.lot || 0), 0)
  const out = [`Bid terbaik ${rp(b0.harga)} (${lot(b0.lot)} lot) dan offer terbaik ${rp(o0.harga)} (${lot(o0.lot)} lot). ` +
    'Beli langsung (HAKA) berarti membayar di offer terbaik; antre di bid berarti menunggu penjual datang.']
  if (totB + totO) {
    const pb = pct(totB, totO)
    out.push(`Total antrean 10 harga: bid ${lot(totB)} lot (${pb}%) dan offer ${lot(totO)} lot (${100 - pb}%). ` +
      (pb >= 60 ? 'Antrean beli lebih tebal, tetapi belum tentu menahan harga karena bisa ditarik.'
        : pb <= 40 ? 'Antrean jual lebih tebal: kenaikan perlu menghabiskan offer di atas.'
          : 'Antrean beli dan jual relatif seimbang.'))
  }
  if (ob.tembokOffer) out.push(`Tembok offer ${lot(ob.tembokOffer.lot)} lot di ${rp(ob.tembokOffer.harga)} (${ob.tembokOffer.kali.toLocaleString('id-ID')} kali antrean lain). Anggap sebagai penghalang hanya bila tetap ada saat harga mendekat; bila habis dimakan transaksi, itu tanda pembeli kuat.`)
  if (ob.tembokBid) out.push(`Tembok bid ${lot(ob.tembokBid.lot)} lot di ${rp(ob.tembokBid.harga)}. Jangan menganggapnya lantai pasti; bila tiba-tiba hilang tanpa transaksi, itu antrean untuk memancing.`)
  return out
}

// Bacaan otomatis trade book: siapa yang lebih agresif hari ini dan di harga mana.
export function bacaTradebook(tb) {
  const rows = (tb?.harga || []).filter(x => x.lotHaka + x.lotHaki > 0)
  if (!rows.length) return []
  const out = []
  if (tb.pctHaka != null) {
    out.push(`Hari ini ${tb.pctHaka}% lot terjadi lewat HAKA (pembeli menyambar offer) dan ${100 - tb.pctHaka}% lewat HAKI (penjual menghajar bid). ` +
      (tb.pctHaka >= 60 ? 'Pembeli lebih agresif.' : tb.pctHaka <= 40 ? 'Penjual lebih agresif.' : 'Pembeli dan penjual relatif seimbang.'))
  }
  const ramai = rows.reduce((m, x) => x.lotHaka + x.lotHaki > m.lotHaka + m.lotHaki ? x : m)
  out.push(`Transaksi terbanyak di ${rp(ramai.harga)}: HAKA ${lot(ramai.lotHaka)} vs HAKI ${lot(ramai.lotHaki)} lot. ` +
    (ramai.lotHaki > ramai.lotHaka * 1.3 ? 'Di harga ini penjual lebih banyak menghajar bid.'
      : ramai.lotHaka > ramai.lotHaki * 1.3 ? 'Di harga ini pembeli lebih banyak menyambar offer.' : 'Di harga ini keduanya seimbang.'))
  if (rows.length >= 3) {
    out.push(`Rentang transaksi ${rp(rows[rows.length - 1].harga)}–${rp(rows[0].harga)}. HAKA yang dominan di harga atas menandakan pembeli berani mengejar; HAKI yang dominan di harga bawah menandakan penjual rela melepas murah.`)
  }
  return out
}

// ---- Tampilan gaya Stockbit: kotak ringkas, order book berdampingan, trade flow ---------------------------------
const num = v => { const n = Number(String(v ?? '').replace(/,/g, '')); return Number.isFinite(n) && String(v ?? '') !== '' ? n : null }
const pilihInfo = (info, kunci) => { for (const k of kunci) { const v = num(info?.[k]); if (v != null) return v } return null }
export const ringkas = v => v == null ? '–' : Number(v).toLocaleString('id-ID', { notation: 'compact', maximumFractionDigits: 2 })

// Warna harga terhadap penutupan kemarin: naik hijau, turun merah, sama kuning.
export const warnaHarga = (h, prev) => !prev || h == null ? '' : h > prev ? 'naik' : h < prev ? 'turun' : 'sama'

// Kotak ringkas dari info order book Stockbit. Nama kolom dicari dari beberapa kemungkinan; yang tidak ada dilewati.
// Kolom volume Stockbit dalam lembar, jadi Lot = volume / 100.
export function infoQuote(ob) {
  const i = ob?.info || {}
  const prev = ob?.prev ?? pilihInfo(i, ['previous', 'prev'])
  const vol = pilihInfo(i, ['volume', 'total_volume'])
  const isi = [
    ['Open', pilihInfo(i, ['open', 'open_price']), true], ['Prev', prev, false],
    ['High', pilihInfo(i, ['high', 'high_price']), true], ['ARA', pilihInfo(i, ['ara', 'auto_reject_up', 'upper_limit', 'up_limit', 'ara_price']), true],
    ['Low', pilihInfo(i, ['low', 'low_price']), true], ['ARB', pilihInfo(i, ['arb', 'auto_reject_down', 'lower_limit', 'down_limit', 'arb_price']), true],
    ['Lot', vol != null ? vol / 100 : null, false], ['Val', pilihInfo(i, ['value', 'total_value']), false],
    ['Avg', pilihInfo(i, ['average', 'avg', 'average_price']), true],
  ]
  const out = isi.filter(([, v]) => v != null).map(([label, v, harga]) => ({
    label, teks: harga ? Number(v).toLocaleString('id-ID') : ringkas(v), kelas: harga ? warnaHarga(v, prev) : '',
  }))
  if (i.notasi) out.push({ label: 'Notasi', teks: String(i.notasi), kelas: 'turun' })
  return out
}

// Order book berdampingan: baris ke-i berisi bid ke-i dan offer ke-i, plus total dan porsi bid.
export function barisOrderbook(ob) {
  const bid = (ob?.bid || []).slice(0, 10), off = (ob?.offer || []).slice(0, 10)
  const n = Math.max(bid.length, off.length)
  const maks = Math.max(1, ...bid.map(x => x.lot || 0), ...off.map(x => x.lot || 0))
  const tb = ob?.tembokBid?.harga, to = ob?.tembokOffer?.harga
  const baris = Array.from({ length: n }, (_, i) => ({
    bid: bid[i] ? { ...bid[i], lebar: (bid[i].lot || 0) / maks * 100, tembok: bid[i].harga === tb } : null,
    offer: off[i] ? { ...off[i], lebar: (off[i].lot || 0) / maks * 100, tembok: off[i].harga === to } : null,
  }))
  const jml = (a, k) => a.reduce((t, x) => t + (x[k] || 0), 0)
  const lb = jml(bid, 'lot'), lo = jml(off, 'lot')
  return { baris, total: { lotBid: lb, lotOffer: lo, frekBid: jml(bid, 'antrean'), frekOffer: jml(off, 'antrean'), pctBid: lb + lo ? Math.round(lb / (lb + lo) * 100) : 50 } }
}

// Penunjuk Net Dist - Net Acc: 0 = semua HAKI, 100 = semua HAKA.
export function posisiAkum(tb) {
  const a = Number(tb?.lotHaka) || 0, b = Number(tb?.lotHaki) || 0
  return a + b ? Math.round(50 + 50 * (a - b) / (a + b)) : 50
}

// Trade flow per menit dari transaksi yang terkumpul: harga terakhir dan nilai bersih (HAKA - HAKI, rupiah).
export function alurPerMenit(trades) {
  const m = new Map()
  for (const t of [...(trades || [])].filter(t => t.detik != null).sort((a, b) => a.detik - b.detik)) {
    const k = Math.floor(t.detik / 60)
    const o = m.get(k) || { menit: k, harga: t.harga, net: 0 }
    o.harga = t.harga
    const arah = t.aksi === 'haka' ? 1 : t.aksi === 'haki' ? -1 : 0
    o.net += arah * t.lot * 100 * t.harga
    o.netLot = (o.netLot || 0) + arah * t.lot
    m.set(k, o)
  }
  return [...m.values()]
}
export const jamMenit = k => `${String(Math.floor(k / 60)).padStart(2, '0')}:${String(k % 60).padStart(2, '0')}`

// Arus dana (website/algotrade.py arus): kelas warna label dan baris tabel big money vs ritel.
export const kelasArus = label => /^Akumulasi/.test(label || '') ? 't-good' : /^Cenderung akumulasi/.test(label || '') ? 't-good'
  : /istribusi/.test(label || '') ? 't-strong' : 't-calm'
export function barisArus(bm) {
  if (!bm?.big || !bm?.ritel) return []
  const asli = bm.dasar === 'nilai'
  return [
    { nama: asli ? 'Big money' : '10% terbesar', ket: asli ? `transaksi ≥ Rp${ringkas(bm.ambang)}` : `≥ Rp${ringkas(bm.ambang)} per transaksi`, ...bm.big },
    { nama: asli ? 'Ritel' : 'Lainnya', ket: `${bm.ritel.n} transaksi`, ...bm.ritel },
  ]
}

// Data grafik trade flow seharian: garis harga dari grafik intraday Stockbit, batang = nilai bersih HAKA - HAKI per menit
// dari grafik trade flow Stockbit. Bila data Stockbit belum ada, cadangannya transaksi yang dikumpulkan server.
export function dataChart(intraday, tfMenit, trades) {
  const alur = alurPerMenit(trades)
  const harga = (intraday?.length ? intraday : alur).map(o => ({ menit: o.menit, harga: o.harga }))
  const stockbit = (tfMenit || []).length > 0
  const batang = stockbit ? tfMenit.filter(o => o.netNilai).map(o => ({ menit: o.menit, net: o.netNilai }))
    : alur.filter(o => o.net).map(o => ({ menit: o.menit, net: o.net }))
  const semua = [...harga, ...batang].map(o => o.menit)
  if (!semua.length) return null
  return { harga, batang, m0: Math.min(...semua), m1: Math.max(...semua), sumberHarga: intraday?.length ? 'stockbit' : 'terkumpul',
    sumberBatang: stockbit ? 'stockbit' : 'terkumpul' }
}

// Sinyal Beli / Jual / Tunggu (website/algotrade.py sinyal): kelas warna dan ringkasan harga bertahap.
export const kelasSinyal = a => a === 'BELI' ? 't-good' : a === 'JUAL' ? 't-strong' : 't-calm'
export function ringkasSinyal(s) {
  if (!s?.aksi || !s.tahap?.length) return ''
  const h = s.tahap.map(t => Number(t.harga).toLocaleString('id-ID')).join(' / ')
  return s.aksi === 'BELI' ? `Antre ${h} · stop ${rp(s.stop)}` : `Jual ${h}`
}
