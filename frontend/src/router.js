import { createRouter, createWebHashHistory } from 'vue-router'
import { judulHalaman } from './lib/judulHalaman.js'

export const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    { path: '/', name: 'monitor', component: () => import('./views/MonitorView.vue') },
    // Menu Kandidat dihapus (1 Des 2026); proses kandidat di server tetap mengisi Monitor dan Rekomendasi.
    { path: '/kandidat', redirect: '/' },
    { path: '/berita', name: 'berita', component: () => import('./views/BeritaView.vue') },
    // Intel Pasar dihapus (sumber tradersaham tidak tersedia); tautan lama diarahkan ke Monitor.
    { path: '/intel', redirect: '/' },
    // POV kini tab di halaman IHSG; tautan lama diarahkan ke sana.
    { path: '/pov', redirect: { path: '/rekomendasi', query: { hal: 'ihsg', tab: 'pov' } } },
    // Harmonic Pattern kini tab di halaman Rekomendasi; tautan lama diarahkan ke sana (kode, timeframe, tab ikut).
    { path: '/harmonic', redirect: to => ({ path: '/rekomendasi', query: { ...to.query, hal: 'harmonic' } }) },
    { path: '/rekomendasi', name: 'rekomendasi', component: () => import('./views/RekomendasiView.vue') },
    // Running Trade kini tab di halaman Rekomendasi; tautan lama diarahkan ke sana (kode saham dan tab ikut).
    { path: '/running-trade', redirect: to => ({ path: '/rekomendasi', query: { ...to.query, hal: 'rt' } }) },
    // IHSG kini tab di halaman Rekomendasi; tautan lama diarahkan ke sana (sub-tab ikut).
    { path: '/seasonality', redirect: to => ({ path: '/rekomendasi', query: { ...to.query, hal: 'ihsg' } }) },
    { path: '/bandingkan', name: 'bandingkan', component: () => import('./views/CompareView.vue') },
    { path: '/emiten/:ticker', name: 'emiten', component: () => import('./views/EmitenView.vue'), props: true },
    // Tautan lama versi vanilla (#update, #progress, #potensi, #story); #analisa dan lainnya jatuh ke catch-all.
    { path: '/update', redirect: '/berita' },
    ...['progress', 'potensi', 'story'].map(set => ({ path: '/' + set, redirect: { path: '/', query: { set } } })),
    { path: '/:rest(.*)', redirect: '/' },
  ],
  scrollBehavior: () => ({ top: 0 }),
})

// Judul tab mengikuti halaman (lib/judulHalaman.js).
router.afterEach(to => { document.title = judulHalaman(to) })

// Setelah build baru, tab lama masih memegang nama chunk lama: muat ulang sekali.
router.onError((err, to) => {
  if (/dynamically imported module|Importing a module script failed/.test(String(err?.message))) {
    location.hash = to.fullPath
    location.reload()
  }
})
