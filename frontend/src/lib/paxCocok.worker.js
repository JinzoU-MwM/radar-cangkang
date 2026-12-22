// Saran jamaah dan nominal/pax (paxCocok & hargaCocok per baris rekap) dijalankan di Web Worker supaya halaman tidak tersendat saat mengetik.
// Masukan { trx, rekap, opsi, saran } (salinan polos); tiap baris selesai dikirim { i, hasil, harga }, lalu { selesai: true }.
import { hargaCocok, paxCocok, rekapBulanan } from './penggabungan.js'

self.onmessage = e => {
  const { trx, rekap, opsi, saran, bulanan } = e.data
  try {
    // Mode susun 2 keberangkatan per bulan: { bulanan: true, trx, opsi } → { n, total } tiap bulan, lalu { selesai, rekap }.
    if (bulanan) { self.postMessage({ selesai: true, rekap: rekapBulanan(trx, opsi, (n, total) => self.postMessage({ n, total })) }); return }
    for (let i = 0; i < rekap.length; i++) {
      const uji = rekap.map((k, j) => ({ k, j })).filter(({ k, j }) => j === i || (k.tgl && Number(k.pax) > 0))
      const idx = uji.findIndex(x => x.j === i), daftar = uji.map(x => x.k)
      self.postMessage({ i, hasil: paxCocok(trx, daftar, opsi, idx, saran[i]), harga: hargaCocok(trx, daftar, opsi, idx) })
    }
    self.postMessage({ selesai: true })
  } catch (x) { self.postMessage({ selesai: true, pesan: x.message || String(x) }) }
}
