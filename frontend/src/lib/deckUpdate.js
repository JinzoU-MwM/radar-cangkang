// Presentasi "update perkembangan" satu emiten untuk periode 1 minggu atau 1 bulan: hanya berita, keterbukaan
// (Stockbit Reports), dan pergerakan harga dalam periode itu, beserta kesimpulannya. Presentasi lengkap (analisa
// penuh) tetap di lib/deck.js; berkas ini memakai perangkat gambar yang sama (makeKit) supaya tampilannya seragam.
import { fmtDate } from './domain.js'
import { makeKit, short, rpS } from './deck.js'
import { newsTake } from './news.js'
import { newsConclusion } from './newsConclusion.js'
import { sectorOf } from './deckThemes.js'

const W = 10, M = 0.45, CW = W - 2 * M, TOP = 1.2
const DAY = 864e5
const id = (v, d = 0) => v == null || isNaN(v) ? '–' : (+v).toLocaleString('id-ID', { maximumFractionDigits: d })
const pctS = v => v == null || isNaN(v) ? '–' : `${v > 0 ? '+' : ''}${id(v * 100, 1)}%`
const day = u => String(u?.date || u?.d || '').slice(0, 10)
const isReport = u => /^sb-report-/.test(String(u?.id || ''))
// Tanggal kalender WIB (UTC+7, tanpa musim panas): unduhan pukul 00.00–07.00 WIB tidak terbaca sebagai hari kemarin.
export const tglWib = (ms = Date.now()) => new Date(ms + 7 * 3600e3).toISOString().slice(0, 10)
const iso = tglWib

export const PERIODE = { 7: '1 Minggu', 30: '1 Bulan' }

// Tanggal awal periode (inklusif) untuk "hari" hari terakhir dihitung dari now.
export const awalPeriode = (hari, now = Date.now()) => iso(now - hari * DAY)

// Berita + keterbukaan dalam periode, terbaru dulu, tanpa duplikat (id atau judul+tanggal sama).
export function dalamPeriode(rows, hari, now = Date.now()) {
  const dari = awalPeriode(hari, now), sampai = iso(now), seen = new Set()
  return [...(rows || [])].filter(u => u && u.title && day(u) >= dari && day(u) <= sampai)
    .sort((a, b) => day(b).localeCompare(day(a)))
    .filter(u => { const k = u.id || `${day(u)}|${String(u.title).toLowerCase()}`; if (seen.has(k)) return false; seen.add(k); return true })
}

// Ringkasan harga periode dari candle harian ({d,o,h,l,c,v}): harga acuan = penutupan terakhir sebelum periode.
export function hargaPeriode(bars, hari, now = Date.now()) {
  const B = (bars || []).filter(b => b && b.c > 0 && day(b)).sort((a, b) => day(a).localeCompare(day(b)))
  const dari = awalPeriode(hari, now)
  const isi = B.filter(b => day(b) >= dari && day(b) <= iso(now))
  if (!isi.length) return null
  const sebelum = B.filter(b => day(b) < dari)
  const acuan = sebelum.length ? sebelum.at(-1) : isi[0]
  const akhir = isi.at(-1)
  const hi = Math.max(...isi.map(b => b.h || b.c)), lo = Math.min(...isi.map(b => b.l || b.c))
  const vol = isi.reduce((a, b) => a + (b.v || 0), 0) / isi.length
  // Volume rata-rata periode dibanding rata-rata 20 hari bursa sebelum periode.
  const pv = sebelum.slice(-20), volSebelum = pv.length ? pv.reduce((a, b) => a + (b.v || 0), 0) / pv.length : null
  return { bars: isi, acuan: acuan.c, acuanTgl: day(acuan), akhir: akhir.c, akhirTgl: day(akhir), ubah: akhir.c / acuan.c - 1,
    hi, lo, vol, volRasio: volSebelum ? vol / volSebelum : null, hari: isi.length }
}

// Isi presentasi update dari data mentah (murni, dipakai juga oleh uji).
export function susunUpdate({ t, name = '', rows = [], bars = [], hari = 7, now = Date.now(), items = [], pandangan = {}, sector = null, radar = true }) {
  const list = dalamPeriode(rows, hari, now)
  const harga = hargaPeriode(bars, hari, now)
  const nRep = list.filter(isReport).length
  const baris = list.map(u => ({ u, rep: isReport(u), take: newsTake(u, { items, pandangan }) }))
  // Kabar bersinyal: tingkat sinyal sedang/kuat (newsTake) atau jenis aksi korporasi (bukan "lainnya").
  const material = baris.filter(x => x.take.level >= 2 || (x.u.type && x.u.type !== 'lainnya'))
  const sum = newsConclusion(list, { ticker: t, now })
  const pantau = [...new Set(baris.map(x => x.take.detail?.watch).filter(Boolean))].slice(0, 3)
  const arah = baris.reduce((a, x) => (a[x.take.arah.cls] = (a[x.take.arah.cls] || 0) + 1, a), {})
  return { t, name, hari, label: PERIODE[hari] || `${hari} Hari`, dari: awalPeriode(hari, now), sampai: iso(now), date: iso(now),
    radar, list, baris, material, nRep, nNews: list.length - nRep, harga, sum, pantau, arah, sector: sector || sectorOf({ nama: name }) }
}

// Ringkasan satu kalimat untuk pita kesimpulan.
export function kalimatUpdate(U) {
  const h = U.harga
  const hargaTxt = h ? `harga ${h.ubah >= 0 ? 'naik' : 'turun'} ${pctS(Math.abs(h.ubah)).replace('+', '')} ke ${rpS(h.akhir)}` : 'data harga periode belum tersedia'
  if (!U.list.length) return `Dalam ${U.label.toLowerCase()} terakhir tidak ada berita maupun keterbukaan baru tentang ${U.t}; ${hargaTxt}.`
  return `${U.list.length} kabar baru (${U.nRep} keterbukaan, ${U.nNews} berita), ${U.material.length} di antaranya bersinyal sedang/kuat; ${hargaTxt}.`
}

// Ambil data (berita & keterbukaan di store, laporan Stockbit per emiten, candle harian) lalu susun isinya.
export async function collectUpdate(t, hari, { store, api, storyOf, onStep = () => {}, now = Date.now() }) {
  // Tanpa paket profil (mis. pengunjung publik untuk kode di luar radar) nama & sektor diambil dari berita.
  const safe = p => p.catch(() => null)
  onStep('Mengambil berita, keterbukaan, dan harga')
  const item = (store.items || []).find(x => x.ticker === t) || null
  const dariStore = (store.updates || []).filter(u => u.ticker === t && u.title)
  // Emiten radar: feed radar + laporan Stockbit. Di luar radar: berita & keterbukaan yang diambil saat dicari
  // (/api/berita-saham, sama dengan tab Berita; boleh dipicu pengunjung publik untuk semua kode BEI).
  const radar = !!item || dariStore.length > 0
  const [profile, rep, luar, ohlc] = await Promise.all([
    safe(api.get('/api/profile', { ticker: t })),
    radar ? safe(api.get('/api/reports', { ticker: t })) : null,
    radar ? null : safe(api.get('/api/berita-saham', { ticker: t })),
    safe(api.get('/api/ohlc', { ticker: t, tf: '1y' })),
  ])
  // Laporan dari /api/reports belum ber-id: diberi id laporan Stockbit agar dihitung sebagai keterbukaan.
  const dariApi = (rep?.items || []).map(r => ({ ...r, ticker: t, id: r.id || `sb-report-${r.url || day(r) + r.title}` }))
  const aset = store.aset?.[t]?.aset
  const sector = sectorOf({ baru: (item && storyOf ? storyOf(t)?.baru : '') || store.verified?.[t]?.baru, aset: [aset?.sektor, aset?.nama].filter(Boolean).join(' '),
    sektor: profile?.sector, industri: profile?.industry, nama: item?.name || profile?.name || luar?.nama })
  onStep('Merangkum perkembangan')
  const dariLuar = (luar?.items || []).map(u => ({ ...u, ticker: t }))
  return susunUpdate({ t, name: item?.name || profile?.name || String(luar?.nama || '').trim(), rows: [...dariStore, ...dariApi, ...dariLuar], bars: ohlc?.bars || [], hari, now,
    items: store.items || [], pandangan: store.pandangan || {}, sector, radar })
}

// opt.info = true: versi infografis (angka besar, garis waktu bertitik, grafik; tanpa paragraf panjang).
export function buildUpdateDeck(PptxGenJS, U, th, opt = {}) {
  const info = !!opt.info
  const K = makeKit(PptxGenJS, { t: U.t, date: U.date }, th, `${U.t}: Update Perkembangan ${U.label}${info ? ' (Infografis)' : ''}`)
  const { pres, S, T, card, pill, dot, line, slide, kpi, icon, pointCard, chartBase } = K
  const h = U.harga
  const periode = `${fmtDate(U.dari)} – ${fmtDate(U.sampai)}`
  const tone = v => v == null ? th.muted : v >= 0 ? th.good : th.bad
  const lvlCol = lv => lv >= 3 ? th.good : lv === 2 ? th.warn : th.muted
  const take1 = kalimatUpdate(U)

  // ===== Sampul =====
  {
    const s = pres.addSlide(); K.bump()
    s.background = { color: th.dark }
    dot(s, 8.2, 1.4, 1.9, th.accent, { tr: 80 }); dot(s, 9.3, 4.6, 1.2, th.accent2, { tr: 85 })
    T(s, `UPDATE PERKEMBANGAN · ${U.label.toUpperCase()}`, { x: 0.7, y: 1.0, w: 6, h: 0.3, fontSize: 10, bold: true, color: th.accent2, charSpacing: 5 })
    T(s, U.t, { x: 0.7, y: 1.35, w: 5.2, h: 1.2, fontFace: th.head, fontSize: 66, bold: true, color: 'FFFFFF', valign: 'middle' })
    T(s, info ? 'Infografis Perkembangan Terbaru' : 'Berita, Keterbukaan, dan Harga Terbaru', { x: 0.7, y: 2.55, w: 6.5, h: 0.5, fontFace: th.head, fontSize: 22, color: 'FFFFFF' })
    T(s, U.name || '', { x: 0.7, y: 3.1, w: 6, h: 0.35, fontSize: 15, color: th.accent2 })
    T(s, `Periode ${periode}`, { x: 0.7, y: 3.55, w: 6, h: 0.3, fontSize: 11, color: 'EAF2FA' })
    if (h) pill(s, 0.7, 4.0, `Harga ${rpS(h.akhir)}  ${pctS(h.ubah)}`, h.ubah >= 0 ? th.good : th.bad, { size: 10, h: 0.3 })
    T(s, `Disusun ${fmtDate(U.date)} dari berita, Stockbit Reports, dan harga harian. Bukan ajakan membeli atau menjual.`, { x: 0.7, y: 4.95, w: 7, h: 0.25, fontSize: 9.5, color: 'DCE7F3' })
  }

  // ===== Ringkasan angka =====
  {
    const s = slide('Ringkasan', `Ringkasan ${U.label} Terakhir`, take1)
    const tiles = [
      [h ? pctS(h.ubah) : '–', h ? `Perubahan harga (${rpS(h.acuan)} → ${rpS(h.akhir)})` : 'Perubahan harga', tone(h?.ubah)],
      [String(U.nRep), 'Keterbukaan Stockbit Reports', th.ink],
      [String(U.nNews), 'Berita media', th.ink],
      [String(U.material.length), 'Kabar bersinyal sedang/kuat', U.material.length ? th.accent : th.muted],
    ]
    const w4 = (CW - 0.45) / 4
    tiles.forEach(([v, l, c], i) => kpi(s, M + i * (w4 + 0.15), TOP, w4, info ? 1.4 : 1.0, v, l, c))
    const y = TOP + (info ? 1.6 : 1.15), hh = 4.6 - y
    if (info) {
      // Arah kabar: batang positif / berimbang / negatif.
      const tot = U.baris.length || 1, seg = [['Cenderung positif', U.arah.good || 0, th.good], ['Berimbang', U.arah.warn || 0, th.warn], ['Cenderung negatif', U.arah.bad || 0, th.bad]]
      card(s, M, y, CW, hh)
      T(s, 'ARAH KABAR DALAM PERIODE', { x: M + 0.2, y: y + 0.12, w: 5, h: 0.22, fontSize: 8.5, bold: true, color: th.accent, charSpacing: 2 })
      let x = M + 0.2
      seg.forEach(([l, n, c]) => {
        const w = (CW - 0.4) * n / tot
        if (n) { s.addShape(S.RECTANGLE, { x, y: y + 0.5, w, h: 0.4, fill: { color: c }, line: { color: c, width: 0.5 } }); x += w }
      })
      if (!U.baris.length) T(s, 'Tidak ada kabar baru dalam periode ini.', { x: M + 0.2, y: y + 0.5, w: CW - 0.4, h: 0.4, fontSize: 11, color: th.muted, valign: 'middle' })
      seg.forEach(([l, n, c], i) => { dot(s, M + 0.3 + i * 2.9, y + 1.15, 0.07, c); T(s, `${l}: ${n}`, { x: M + 0.45 + i * 2.9, y: y + 1.04, w: 2.6, h: 0.24, fontSize: 10, bold: true }) })
    } else {
      const hw = CW / 2 - 0.1
      card(s, M, y, hw, hh)
      T(s, 'KESIMPULAN KABAR', { x: M + 0.15, y: y + 0.1, w: hw - 0.3, h: 0.22, fontSize: 8, bold: true, color: th.accent, charSpacing: 2 })
      T(s, U.sum ? [...U.sum.paras.slice(1, 3), U.sum.verdict].map(x => short(x, 170)).join('\n\n') : 'Tidak ada berita maupun keterbukaan baru dalam periode ini.',
        { x: M + 0.15, y: y + 0.36, w: hw - 0.3, h: hh - 0.45, fontSize: 9, color: U.sum ? th.ink : th.muted, fit: 'shrink' })
      pointCard(s, M + hw + 0.2, y, hw, hh, '!', th.accent, 'Yang perlu dipantau', U.pantau.length ? U.pantau : (U.sum?.points || []),
        { max: 3, n: 140, size: 9.5, empty: 'Belum ada hal baru yang perlu dipantau; tunggu keterbukaan berikutnya.' })
    }
  }

  // ===== Linimasa berita & keterbukaan =====
  if (U.baris.length) {
    if (info) {
      // Garis waktu bertitik: maks. 8 kabar terpenting (material dulu), urut tanggal lama → baru.
      const pick = [...U.baris].sort((a, b) => b.take.level - a.take.level).slice(0, 8).sort((a, b) => day(a.u).localeCompare(day(b.u)))
      const s = slide('Garis waktu', 'Kabar Penting dalam Periode', take1)
      const y0 = TOP + 1.65, n = pick.length, gap = CW / n
      line(s, M, y0, CW, 0, th.line, { w: 3 })
      pick.forEach(({ u, rep, take }, i) => {
        const cx = M + gap * (i + 0.5), up = i % 2 === 0
        icon(s, cx, y0, 0.17, rep ? 'K' : 'B', lvlCol(take.level))
        // Tanggal menempel di titik; judul di luar tanggal (atas untuk ganjil, bawah untuk genap).
        T(s, fmtDate(day(u)), { x: cx - gap / 2, y: up ? y0 - 0.45 : y0 + 0.24, w: gap, h: 0.22, fontSize: 8.5, bold: true, color: th.accent, align: 'center' })
        T(s, short(u.title, 80), { x: cx - gap / 2 + 0.04, y: up ? y0 - 1.45 : y0 + 0.47, w: gap - 0.08, h: 0.98, fontSize: Math.min(10, 8 + 16 / n), align: 'center', valign: up ? 'bottom' : 'top', fit: 'shrink' })
      })
      T(s, 'K = keterbukaan Stockbit Reports · B = berita media · warna titik = tingkat sinyal (hijau kuat, kuning sedang, abu rutin)', { x: M, y: 4.3, w: CW, h: 0.22, fontSize: 8, color: th.muted, align: 'center' })
    } else {
      const per = 6, max = 3, halaman = Math.min(max, Math.ceil(U.baris.length / per))
      for (let p = 0; p < halaman; p++) {
        const rows = U.baris.slice(p * per, (p + 1) * per)
        const s = slide('Linimasa kabar', `Berita dan Keterbukaan${halaman > 1 ? ` (${p + 1}/${halaman})` : ''}`, p === halaman - 1 && U.baris.length > per * max ? `Ditampilkan ${per * max} dari ${U.baris.length} kabar terbaru; selebihnya ada di tab Berita.` : take1)
        const rh = 3.4 / per
        rows.forEach(({ u, rep, take }, i) => {
          const y = TOP + i * rh
          card(s, M, y, CW, rh - 0.06, { flat: true })
          T(s, fmtDate(day(u)), { x: M + 0.12, y: y + 0.05, w: 1.0, h: 0.2, fontSize: 8, bold: true, color: th.accent })
          const w1 = pill(s, M + 1.12, y + 0.04, rep ? 'Keterbukaan' : (u.source ? short(u.source, 18) : 'Berita'), rep ? th.accent : th.muted, { size: 7, h: 0.19 })
          pill(s, M + 1.18 + w1, y + 0.04, take.label, lvlCol(take.level), { size: 7, h: 0.19 })
          T(s, short(u.title, 130), { x: M + 3.6, y: y + 0.03, w: CW - 3.72, h: 0.24, fontSize: 9, bold: true, valign: 'middle' })
          const inti = (String(u.summary || '').match(/Inti:\s*(.+?)\s*(\(Ringkasan AI Stockbit\))?$/) || [])[1]
          T(s, short(inti || take.points[0] || '', 190), { x: M + 0.12, y: y + 0.28, w: CW - 0.24, h: rh - 0.38, fontSize: 8, color: th.muted, fit: 'shrink' })
        })
      }
    }
  }

  // ===== Harga dalam periode =====
  if (h) {
    const s = slide('Harga', `Pergerakan Harga ${U.label}`, `${U.t} ${h.ubah >= 0 ? 'naik' : 'turun'} ${pctS(Math.abs(h.ubah)).replace('+', '')} dari ${rpS(h.acuan)} (${fmtDate(h.acuanTgl)}) ke ${rpS(h.akhir)} (${fmtDate(h.akhirTgl)})${h.volRasio ? `; volume rata-rata ${id(h.volRasio, 1)}× rata-rata 20 hari sebelumnya` : ''}.`)
    const pts = [{ d: h.acuanTgl, c: h.acuan }, ...h.bars.filter(b => day(b) !== h.acuanTgl)]
    const labels = pts.map(b => fmtDate(day(b)).replace(/ 20\d\d$/, '')), vals = pts.map(b => b.c)
    if (pts.length >= 2) {
      s.addChart(pres.charts.LINE, [{ name: 'Harga penutupan', labels, values: vals }], { ...chartBase(), x: M, y: TOP, w: 6.3, h: 3.35, lineSize: 2.5,
        lineDataSymbol: pts.length <= 12 ? 'circle' : 'none', lineDataSymbolSize: 6, chartColors: [h.ubah >= 0 ? th.good : th.bad], showLegend: false,
        catAxisLabelFrequency: Math.max(1, Math.round(pts.length / 7)), valAxisLabelFormatCode: '#,##0',
        showTitle: true, title: `Harga harian ${U.label.toLowerCase()} (Rp)`, titleFontSize: 11, titleColor: th.ink, titleFontFace: th.body })
    }
    const rx = M + 6.5, rw = CW - 6.5
    kpi(s, rx, TOP, rw, 1.0, pctS(h.ubah), `Perubahan · ${h.hari} hari bursa`, tone(h.ubah))
    kpi(s, rx, TOP + 1.12, rw, 1.0, `${rpS(h.lo)}–${rpS(h.hi)}`, 'Terendah–tertinggi periode')
    kpi(s, rx, TOP + 2.24, rw, 1.0, h.volRasio ? `${id(h.volRasio, 1)}×` : '–', 'Volume vs rata-rata 20 hari sebelum periode', h.volRasio > 1.5 ? th.accent : th.ink)
  }

  // ===== Penutup =====
  {
    const s = pres.addSlide(); K.bump()
    s.background = { color: th.dark }
    T(s, 'KESIMPULAN', { x: 0.7, y: 1.0, w: 6, h: 0.3, fontSize: 10, bold: true, color: th.accent2, charSpacing: 5 })
    T(s, take1, { x: 0.7, y: 1.4, w: 8.6, h: 1.1, fontFace: th.head, fontSize: 20, bold: true, color: 'FFFFFF', fit: 'shrink' })
    T(s, U.sum?.verdict || 'Tanpa kabar baru, arah harga mengikuti pasar dan kondisi teknikal; pantau keterbukaan berikutnya.', { x: 0.7, y: 2.7, w: 8.6, h: 0.9, fontSize: 13, color: 'EAF2FA', fit: 'shrink' })
    T(s, U.radar ? 'Analisa lengkap (pengendali, valuasi, teknikal, skenario) ada di presentasi lengkap pada tab Download.'
      : `${U.t} di luar radar backdoor; presentasi ini hanya merangkum kabar dan harga terbaru dari Stockbit.`, { x: 0.7, y: 4.6, w: 8.6, h: 0.3, fontSize: 10, color: 'DCE7F3' })
    T(s, `${U.t} | Update Perkembangan Radar Backdoor | Periode ${periode}`, { x: 0.7, y: 5.0, w: 8.6, h: 0.25, fontSize: 9, color: 'DCE7F3' })
  }
  return pres
}

export const updateFileName = (t, hari, date, theme, info = false) =>
  `${t}_Update-${(PERIODE[hari] || hari + ' Hari').replace(/\s+/g, '-')}${info ? '_Infografis' : ''}_${date}_${String(theme?.name || '').replace(/[^A-Za-z0-9]+/g, '-')}.pptx`
