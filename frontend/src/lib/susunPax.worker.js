// Susun per pax (versi 2 tab Pendapatan & HPP) dijalankan di Web Worker supaya halaman tidak membeku saat datanya
// besar. Masukan { P, H, opsi } (salinan polos), keluaran { ok, hasil } atau { ok: false, pesan }.
import { susunPax, susunDariHpp, susunNamaSama, gabungNamaSama } from './penggabungan.js'

self.onmessage = e => {
  const { opsi } = e.data
  // namaSama: keberangkatan dari nama yang sama di pendapatan dan HPP disusun dulu, sisanya disusun seperti biasa.
  const ns = opsi.namaSama ? susunNamaSama(e.data.P, e.data.H, opsi) : []
  const pakaiP = new Set(ns.flatMap(k => k.pendapatan.map(r => r.id))), pakaiH = new Set(ns.flatMap(k => k.hpp.map(r => r.id)))
  const P = e.data.P.filter(r => !pakaiP.has(r.id)), H = e.data.H.filter(r => !pakaiH.has(r.id))
  const kirim = hasil => self.postMessage({ ok: true, hasil: gabungNamaSama(hasil, ns) })
  // Bila target belum tercapai (dan pax tidak dikunci), keberangkatan per bulan dinaikkan bertahap sampai 6.
  const kurang = h => h.capai.pendapatan === false || h.capai.hpp === false
  try {
    if (opsi.dariHpp) { kirim(susunDariHpp(P, H, opsi)); return }
    const dari = Math.max(1, Math.round(Number(opsi.perBulan)) || 1)
    let hasil = susunPax(P, H, opsi)
    for (let p = dari + 1; opsi.naikOtomatis && kurang(hasil) && p <= 6; p++) {
      const h = susunPax(P, H, { ...opsi, perBulan: p })
      if (!kurang(h) || h.total.hpp + h.total.pendapatan > hasil.total.hpp + hasil.total.pendapatan) hasil = { ...h, perBulanDari: dari, perBulanDipakai: p }
    }
    kirim(hasil)
  } catch (x) { self.postMessage({ ok: false, pesan: x.message || String(x) }) }
}
