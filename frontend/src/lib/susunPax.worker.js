// Susun per pax (versi 2 tab Pendapatan & HPP) dijalankan di Web Worker supaya halaman tidak membeku saat datanya
// besar. Masukan { P, H, opsi } (salinan polos), keluaran { ok, hasil } atau { ok: false, pesan }.
import { susunPax } from './penggabungan.js'

self.onmessage = e => {
  const { P, H, opsi } = e.data
  try { self.postMessage({ ok: true, hasil: susunPax(P, H, opsi) }) } catch (x) { self.postMessage({ ok: false, pesan: x.message || String(x) }) }
}
