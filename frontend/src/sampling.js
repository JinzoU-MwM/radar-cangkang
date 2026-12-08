// Halaman berdiri sendiri untuk dibagikan (sampling.html, alamat /sampling): hanya alat Sampling (tab Rekening Koran
// dan Invoice),
// tanpa menu, data radar, atau panggilan API. Komponen yang sama dipakai di tab Rekomendasi > Sampling.
import { createApp, h } from 'vue'
import SamplingHalaman from './components/SamplingHalaman.vue'
import './tokens.css'

createApp({
  render: () => h('main', { class: 'sampling-saja' }, [
    h('h1', 'Sampling'),
    h(SamplingHalaman),
  ]),
}).mount('#app')

const gaya = document.createElement('style')
gaya.textContent = '.sampling-saja{max-width:1180px;margin:0 auto;padding:24px 20px 48px;display:grid;gap:14px}.sampling-saja h1{font-size:30px}'
document.head.append(gaya)
