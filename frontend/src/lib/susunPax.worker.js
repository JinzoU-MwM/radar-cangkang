// Susun per pax (versi 2 tab Pendapatan & HPP) dijalankan di Web Worker supaya halaman tidak membeku saat datanya
// besar. Masukan { P, H, opsi } (salinan polos), keluaran { ok, hasil } atau { ok: false, pesan }.
import { susunPax, susunDariHpp } from './penggabungan.js'

self.onmessage = e => {
  const { P, H, opsi } = e.data
  // Bila target belum tercapai (dan pax tidak dikunci), keberangkatan per bulan dinaikkan bertahap sampai 6.
  const kurang = h => h.capai.pendapatan === false || h.capai.hpp === false
  try {
    if (opsi.dariHpp) { self.postMessage({ ok: true, hasil: susunDariHpp(P, H, opsi) }); return }
    const dari = Math.max(1, Math.round(Number(opsi.perBulan)) || 1)
    let hasil = susunPax(P, H, opsi)
    for (let p = dari + 1; opsi.naikOtomatis && kurang(hasil) && p <= 6; p++) {
      const h = susunPax(P, H, { ...opsi, perBulan: p })
      if (!kurang(h) || h.total.hpp + h.total.pendapatan > hasil.total.hpp + hasil.total.pendapatan) hasil = { ...h, perBulanDari: dari, perBulanDipakai: p }
    }
    self.postMessage({ ok: true, hasil })
  } catch (x) { self.postMessage({ ok: false, pesan: x.message || String(x) }) }
}
