// Saran jamaah (paxCocok per baris rekap) dijalankan di Web Worker supaya halaman tidak tersendat saat mengetik.
// Masukan { trx, rekap, opsi, saran } (salinan polos); tiap baris selesai dikirim { i, hasil }, lalu { selesai: true }.
import { paxCocok } from './penggabungan.js'

self.onmessage = e => {
  const { trx, rekap, opsi, saran } = e.data
  try {
    for (let i = 0; i < rekap.length; i++) {
      const uji = rekap.map((k, j) => ({ k, j })).filter(({ k, j }) => j === i || (k.tgl && Number(k.pax) > 0))
      self.postMessage({ i, hasil: paxCocok(trx, uji.map(x => x.k), opsi, uji.findIndex(x => x.j === i), saran[i]) })
    }
    self.postMessage({ selesai: true })
  } catch (x) { self.postMessage({ selesai: true, pesan: x.message || String(x) }) }
}
