// Halaman berdiri sendiri untuk dibagikan (sampling.html, alamat /sampling): hanya alat Sampling (tab Rekening Koran,
// Pendapatan, Invoice), tanpa menu atau data radar. Komponen yang sama dipakai di tab Rekomendasi > Sampling.
// Satu-satunya panggilan API: /api/status (tiap 5 menit dan saat tab kembali dibuka) untuk memberi tahu bila versi
// baru sudah live, supaya pengguna memuat ulang halaman.
import { createApp, h, ref } from 'vue'
import SamplingHalaman from './components/SamplingHalaman.vue'
import { adaVersiBaru } from './lib/versi.js'
import './tokens.css'

const versiBaru = ref(false)
const BUILD = typeof __BUILD__ === 'string' ? __BUILD__ : ''
async function cekVersi() {
  if (!BUILD || versiBaru.value) return
  try { const r = await fetch('/api/status', { cache: 'no-store' }); if (r.ok) versiBaru.value = adaVersiBaru(await r.json(), BUILD) } catch {}
}
cekVersi()
setInterval(cekVersi, 5 * 60e3)
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') cekVersi() })

createApp({
  render: () => h('main', { class: 'sampling-saja' }, [
    versiBaru.value ? h('p', { class: 'newver', role: 'status' }, [
      'Versi baru halaman Sampling tersedia; tab ini masih memakai versi lama. Unduh dulu hasil yang belum disimpan, lalu muat ulang.',
      h('button', { type: 'button', class: 'btn', onClick: () => location.reload() }, 'Muat ulang'),
    ]) : null,
    h('h1', 'Sampling'),
    h(SamplingHalaman),
  ]),
}).mount('#app')

const gaya = document.createElement('style')
gaya.textContent = '.sampling-saja{max-width:1180px;margin:0 auto;padding:24px 20px 48px;display:grid;gap:14px}.sampling-saja h1{font-size:30px}' +
  '.newver{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin:0;padding:8px 12px;background:var(--now-bg, var(--sheet-2));border:1px solid var(--rule);font-weight:600;font-size:13px;border-radius:3px}'
document.head.append(gaya)
