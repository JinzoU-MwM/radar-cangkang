import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { execSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'

// Build ke website/dist (disajikan server.py). Saat dev, /api dan file data JSON
// diteruskan ke server.py di port 8765.
const BACKEND = 'http://127.0.0.1:8765'

// Commit yang sedang dibangun (7 karakter, sama dengan deploy.commit di /api/status): tab yang masih
// menjalankan versi lama bisa mendeteksi deploy baru dan menawarkan muat ulang.
let BUILD = ''
try { BUILD = execSync('git rev-parse --short=7 HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim() } catch {}

// OCR rekap keberangkatan (tesseract.js) memakai berkas dari server sendiri, bukan CDN: worker, inti wasm (varian
// LSTM; browser memilih relaxed-SIMD/SIMD/biasa), dan data bahasa Inggris (cukup untuk angka dan tanggal). Disalin
// ke dist/assets/ocr-<versi>/ dengan nama tetap karena tesseract.js menyusun nama berkasnya sendiri; versi di nama
// folder membuat berkas boleh disimpan permanen di browser. Hanya tersedia di hasil build (bukan `vite dev`).
const require = createRequire(import.meta.url)
const OCR = `assets/ocr-${require('tesseract.js/package.json').version}-${require('tesseract.js-core/package.json').version}`
const OCR_BERKAS = {
  'worker.min.js': 'tesseract.js/dist/worker.min.js',
  'tesseract-core-lstm.wasm.js': 'tesseract.js-core/tesseract-core-lstm.wasm.js',
  'tesseract-core-simd-lstm.wasm.js': 'tesseract.js-core/tesseract-core-simd-lstm.wasm.js',
  'tesseract-core-relaxedsimd-lstm.wasm.js': 'tesseract.js-core/tesseract-core-relaxedsimd-lstm.wasm.js',
  'eng.traineddata.gz': '@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz',
}
const salinOcr = {
  name: 'salin-ocr',
  apply: 'build',
  generateBundle() {
    for (const [nama, asal] of Object.entries(OCR_BERKAS)) this.emitFile({ type: 'asset', fileName: `${OCR}/${nama}`, source: readFileSync(require.resolve(asal)) })
  },
}

export default defineConfig({
  plugins: [vue(), salinOcr],
  define: { __BUILD__: JSON.stringify(BUILD), __OCR__: JSON.stringify(OCR) },
  base: './',
  // Dua halaman: aplikasi utama dan alat Sampling berdiri sendiri (sampling.html, untuk dibagikan).
  build: { outDir: '../website/dist', emptyOutDir: true,
    rollupOptions: { input: { main: 'index.html', sampling: 'sampling.html' } } },
  server: { proxy: { '/api': BACKEND, '^/[\\w-]+\\.json$': BACKEND } },
})
