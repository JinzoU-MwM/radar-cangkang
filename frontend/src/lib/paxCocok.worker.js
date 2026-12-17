// Saran jamaah (paxCocok per baris rekap) dijalankan di Web Worker supaya halaman tidak tersendat saat mengetik.
// Masukan { trx, rekap, opsi, saran } (salinan polos); tiap baris selesai dikirim { i, hasil }, lalu { selesai: true }.
import { paxCocok, rekapBulanan } from './penggabungan.js'

self.onmessage = e => {
  const { trx, rekap, opsi, saran, bulanan } = e.data
  try {
    // Mode susun 2 keberangkatan per bulan: { bulanan: true, trx, opsi } → { n, total } tiap bulan, lalu { selesai, rekap }.
    if (bulanan) { self.postMessage({ selesai: true, rekap: rekapBulanan(trx, opsi, (n, total) => self.postMessage({ n, total })) }); return }
    for (let i = 0; i < rekap.length; i++) {
      const uji = rekap.map((k, j) => ({ k, j })).filter(({ k, j }) => j === i || (k.tgl && Number(k.pax) > 0))
      self.postMessage({ i, hasil: paxCocok(trx, uji.map(x => x.k), opsi, uji.findIndex(x => x.j === i), saran[i]) })
    }
    self.postMessage({ selesai: true })
  } catch (x) { self.postMessage({ selesai: true, pesan: x.message || String(x) }) }
}
