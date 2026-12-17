// Susun per pax (versi 2 tab Pendapatan & HPP) dijalankan di Web Worker supaya halaman tidak membeku saat datanya
// besar. Masukan { P, H, opsi } (salinan polos), keluaran { ok, hasil } atau { ok: false, pesan }.
import { susunPax, susunDariHpp, susunNamaSama, gabungNamaSama, satukanHpp, bukaSatuan, susunBlokNama, susunSisaUtuh, satukanPendapatan, pecahKeberangkatan, tanggalUnik, gabungKecil, periksaAturan } from './penggabungan.js'

self.onmessage = e => {
  const { opsi } = e.data
  // Nama dengan banyak mutasi HPP jadi 2–3 keberangkatan berurutan (susunBlokNama); HPP nama lain dipakai utuh per
  // nama (satukanHpp), unit dibuka lagi jadi baris aslinya sebelum dikirim. Lihat permintaan tim 17 Des 2026.
  // Pendapatan juga utuh per nama (satukanPendapatan).
  const Pu = satukanPendapatan(e.data.P)
  const blok = susunBlokNama(Pu, e.data.H, opsi)
  const pakaiB = new Set(blok.flatMap(k => k.pendapatan.map(r => r.id))), namaB = new Set(blok.blokNama)
  const P0 = Pu.filter(r => !pakaiB.has(r.id)), Hs = satukanHpp(e.data.H.filter(r => !namaB.has(blok.kunciHpp(r))))
  // namaSama: keberangkatan dari nama yang sama di pendapatan dan HPP disusun dulu, sisanya disusun seperti biasa.
  const ns0 = opsi.namaSama ? susunNamaSama(P0, Hs, opsi) : []
  const pakaiP = new Set(ns0.flatMap(k => k.pendapatan.map(r => r.id))), pakaiH = new Set(ns0.flatMap(k => k.hpp.map(r => r.id)))
  const P = P0.filter(r => !pakaiP.has(r.id)), H = Hs.filter(r => !pakaiH.has(r.id))
  const ns = [...bukaSatuan(blok), ...bukaSatuan(ns0)]
  // Sisa HPP (utuh per nama) yang masih bisa dicarikan pendapatan dari sisa pendapatan jadi keberangkatan tambahan.
  const kirim = hasil => {
    const pakaiP2 = new Set(hasil.keberangkatan.flatMap(k => k.pendapatan.map(r => r.id))), pakaiH2 = new Set(hasil.keberangkatan.flatMap(k => k.hpp.map(r => r.id)))
    const sisa = susunSisaUtuh(P.filter(r => !pakaiP2.has(r.id)), H.filter(r => !pakaiH2.has(r.id)), opsi)
    // Keberangkatan yang diminta dipecah 2 (tombol Pecah 2) dibagi sesudah susunan selesai.
    self.postMessage({ ok: true, hasil: periksaAturan(tanggalUnik(pecahKeberangkatan(gabungKecil(gabungNamaSama(bukaSatuan(hasil), [...ns, ...bukaSatuan(sisa)]), opsi), opsi.pecah, opsi), opsi), opsi) })
  }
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
