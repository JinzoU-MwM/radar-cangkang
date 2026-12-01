<script setup>
// Tab Wawasan di halaman Rekomendasi: untuk setiap menu Radar, apa yang sudah ada dan ilmu yang masih kurang beserta
// wawasan baru yang perlu didalami. Tiga tampilan: sesuai kondisi pasar (lib/wawasanPasar.js, data /api/ihsg-outlook),
// per menu, atau urutan belajar (prioritas). Data di lib/wawasan.js.
// Setiap topik bisa dibuka sebagai presentasi per slide (lib/wawasanSlide.js) dan diunduh sebagai PDF.
import { computed, onMounted, ref, watch } from 'vue'
import { api } from '../api.js'
import { BAGIAN, PRIORITAS, hitungPrioritas, urutanBelajar } from '../lib/wawasan.js'
import { MARKET_MAKER, deckTopik } from '../lib/wawasanSlide.js'
import WawasanPresentasi from './WawasanPresentasi.vue'
import WawasanInfografik from './WawasanInfografik.vue'
import { deckBergambar } from '../lib/wawasanGambarSlide.js'
import { kondisiPasar, urutanPasar } from '../lib/wawasanPasar.js'

const mode = ref('pasar')
const pilih = ref('semua')
const nP = hitungPrioritas()
const total = nP[1] + nP[2] + nP[3]
const bagian = computed(() => pilih.value === 'semua' ? BAGIAN : BAGIAN.filter(b => b.id === pilih.value))
const urutan = urutanBelajar()
const kelasP = { 1: 't-strong', 2: 't-warn', 3: 't-calm' }
const KHUSUS = { 'dunia-market-maker': MARKET_MAKER.length }

// Sesuai pasar: fase IHSG dari data teknikal, lalu topik pilihan untuk fase itu. Dimuat sekali saat tampilan dibuka.
const pasar = ref(null), errPasar = ref(''), muatPasar = ref(false)
const kondisi = computed(() => kondisiPasar(pasar.value))
const daftarPasar = computed(() => kondisi.value ? urutanPasar(kondisi.value.fase) : null)
async function ambilPasar() {
  if (pasar.value || muatPasar.value) return
  muatPasar.value = true; errPasar.value = ''
  try {
    const r = await api.get('/api/ihsg-outlook')
    if (r.error) throw new Error(r.error)
    pasar.value = r
  } catch (e) { errPasar.value = e.message || String(e) } finally { muatPasar.value = false }
}
onMounted(() => { if (mode.value === 'pasar') ambilPasar() })
watch(mode, m => { if (m === 'pasar') ambilPasar() })

// Presentasi dan unduhan PDF per topik (jsPDF dimuat saat tombol ditekan).
const buka = ref(null)
const deck = computed(() => !buka.value ? [] : buka.value.gambar ? deckBergambar(buka.value.k, buka.value.menu) : deckTopik(buka.value.k, buka.value.menu))
const busyPdf = ref('')
async function unduh(k, menu, bergambar = false) {
  if (busyPdf.value) return
  busyPdf.value = k.id + (bergambar ? ':g' : '')
  try {
    const [{ jsPDF }, P] = await Promise.all([import('jspdf'), import('../lib/wawasanPdf.js')])
    const doc = bergambar ? await P.wawasanPdfBergambar(k, menu, jsPDF, P.svgKePng) : P.wawasanPdf(k, menu, jsPDF)
    doc.save(P.wawasanPdfName(k, bergambar))
  } finally { busyPdf.value = '' }
}
</script>

<template>
  <section class="ww" aria-label="Wawasan">
    <p class="small ket">Isi Radar sudah banyak: berita, radar backdoor, kandidat cangkang, analisa IHSG, Harmonic Pattern, dan rekomendasi harian.
      Tab ini mencatat ilmu yang masih kurang di setiap menu, ditambah ilmu dasar dunia saham, lengkap dengan alasan, wawasan baru, penjelasan, contoh, dan kesalahan umum.
      Ada {{ total }} topik: <b>{{ nP[1] }}</b> dalami dulu, <b>{{ nP[2] }}</b> penting, dan <b>{{ nP[3] }}</b> pelengkap.</p>

    <div class="bar">
      <div class="seg" role="group" aria-label="Tampilan">
        <button type="button" :class="{ on: mode === 'pasar' }" :aria-pressed="String(mode === 'pasar')" @click="mode = 'pasar'">Sesuai pasar</button>
        <button type="button" :class="{ on: mode === 'menu' }" :aria-pressed="String(mode === 'menu')" @click="mode = 'menu'">Per menu</button>
        <button type="button" :class="{ on: mode === 'urut' }" :aria-pressed="String(mode === 'urut')" @click="mode = 'urut'">Urutan belajar</button>
      </div>
      <div v-if="mode === 'menu'" class="chips" role="group" aria-label="Pilih menu">
        <button type="button" :class="{ on: pilih === 'semua' }" :aria-pressed="String(pilih === 'semua')" @click="pilih = 'semua'">Semua</button>
        <button v-for="b in BAGIAN" :key="b.id" type="button" :class="{ on: pilih === b.id }" :aria-pressed="String(pilih === b.id)" @click="pilih = b.id">
          {{ b.menu }} <b>{{ b.kurang.length }}</b></button>
      </div>
    </div>

    <div v-if="mode === 'menu'" class="menus">
      <article v-for="b in bagian" :key="b.id" class="menu">
        <header>
          <h2>{{ b.menu }}</h2>
          <RouterLink v-if="b.rute" class="small buka" :to="b.rute">Buka menu {{ b.menu }}</RouterLink>
        </header>
        <p class="inti">{{ b.inti }}</p>
        <p class="lbl">Sudah ada</p>
        <ul class="sudah"><li v-for="(x, i) in b.sudah" :key="i">{{ x }}</li></ul>
        <p class="lbl">Yang kurang dan perlu didalami</p>
        <div class="topik">
          <section v-for="k in b.kurang" :key="k.id" class="kartu">
            <div class="kepala">
              <span class="tag" :class="kelasP[k.prioritas]">{{ PRIORITAS[k.prioritas] }}</span>
              <h3>{{ k.judul }}</h3>
            </div>
            <p class="kenapa">{{ k.kenapa }}</p>
            <p class="baru"><b>Wawasan baru.</b> {{ k.wawasan }}</p>
            <details v-if="k.detail" class="dalam">
              <summary>Pelajari lebih dalam</summary>
              <p v-for="(x, i) in k.detail" :key="i">{{ x }}</p>
              <p v-if="k.contoh" class="contoh">{{ k.contoh }}</p>
              <template v-if="k.keliru?.length">
                <p class="lbl">Kesalahan umum</p>
                <ul class="pel keliru"><li v-for="(x, i) in k.keliru" :key="i">{{ x }}</li></ul>
              </template>
            </details>
            <p class="lbl">Yang dipelajari</p>
            <ul class="pel"><li v-for="(x, i) in k.pelajari" :key="i">{{ x }}</li></ul>
            <p class="small muted sumber">Sumber: {{ k.sumber.join(' · ') }}</p>
            <div class="aksi">
              <span class="lbl-aksi">Presentasi</span>
              <button type="button" class="btn main" @click="buka = { k, menu: b.menu }">▶ Biasa<template v-if="KHUSUS[k.id]"> ({{ KHUSUS[k.id] }} slide)</template></button>
              <button type="button" class="btn main gambar" @click="buka = { k, menu: b.menu, gambar: true }">▶ Bergambar</button>
            </div>
            <div class="aksi">
              <span class="lbl-aksi">Unduh</span>
              <button type="button" class="btn" :disabled="!!busyPdf" @click="unduh(k, b.menu)">{{ busyPdf === k.id ? 'Menyiapkan…' : 'PDF' }}</button>
              <button type="button" class="btn" :disabled="!!busyPdf" @click="unduh(k, b.menu, true)">{{ busyPdf === k.id + ':g' ? 'Menyiapkan…' : 'PDF bergambar' }}</button>
            </div>
          </section>
        </div>
      </article>
    </div>

    <template v-else-if="mode === 'pasar'">
      <p v-if="muatPasar" class="small muted">Membaca kondisi IHSG…</p>
      <p v-else-if="errPasar || (pasar && !kondisi)" class="small muted">Kondisi IHSG belum bisa dibaca ({{ errPasar || 'data teknikal belum lengkap' }}). Pakai tampilan Urutan belajar dulu.</p>
      <template v-if="kondisi && daftarPasar">
        <div class="kondisi" :class="'f-' + kondisi.fase">
          <p class="fase"><span class="lbl-f">Kondisi pasar sekarang</span> <b>{{ kondisi.label }}</b></p>
          <ul><li v-for="(x, i) in kondisi.fakta" :key="i">{{ x }}</li></ul>
          <p class="small muted">Urutan di bawah dipilih untuk fase ini dan ikut berubah saat fase IHSG berganti. <RouterLink to="/rekomendasi?hal=ihsg" class="buka">Lihat analisa IHSG</RouterLink></p>
        </div>
        <p class="lbl judul-sek">Paling penting dipelajari sekarang</p>
        <ol class="urut">
          <li v-for="(k, i) in daftarPasar.utama" :key="k.id">
            <span class="no">{{ i + 1 }}</span>
            <div>
              <p class="baris"><b>{{ k.judul }}</b>
                <RouterLink v-if="k.rute" class="small buka" :to="k.rute">{{ k.menu }}</RouterLink><span v-else class="small muted">{{ k.menu }}</span></p>
              <p class="alasan"><b>Kenapa sekarang.</b> {{ k.alasanPasar }}</p>
              <p class="small muted">{{ k.wawasan }}</p>
              <div class="aksi">
                <button type="button" class="btn main" @click="buka = { k, menu: k.menu }">▶ Biasa</button>
                <button type="button" class="btn main gambar" @click="buka = { k, menu: k.menu, gambar: true }">▶ Bergambar</button>
                <button type="button" class="btn" :disabled="!!busyPdf" @click="unduh(k, k.menu)">{{ busyPdf === k.id ? 'Menyiapkan…' : 'PDF' }}</button>
                <button type="button" class="btn" :disabled="!!busyPdf" @click="unduh(k, k.menu, true)">{{ busyPdf === k.id + ':g' ? 'Menyiapkan…' : 'PDF bergambar' }}</button>
              </div>
            </div>
          </li>
        </ol>
        <details class="sisa">
          <summary>Topik lain ({{ daftarPasar.lain.length }}), urutan belajar biasa</summary>
          <ol class="urut">
            <li v-for="(k, i) in daftarPasar.lain" :key="k.id">
              <span class="no lain">{{ daftarPasar.utama.length + i + 1 }}</span>
              <div>
                <p class="baris"><b>{{ k.judul }}</b> <span class="tag" :class="kelasP[k.prioritas]">{{ PRIORITAS[k.prioritas] }}</span>
                  <span class="small muted">{{ k.menu }}</span></p>
                <div class="aksi">
                  <button type="button" class="btn main" @click="buka = { k, menu: k.menu }">▶ Biasa</button>
                  <button type="button" class="btn main gambar" @click="buka = { k, menu: k.menu, gambar: true }">▶ Bergambar</button>
                  <button type="button" class="btn" :disabled="!!busyPdf" @click="unduh(k, k.menu)">{{ busyPdf === k.id ? 'Menyiapkan…' : 'PDF' }}</button>
                </div>
              </div>
            </li>
          </ol>
        </details>
      </template>
    </template>

    <ol v-else class="urut">
      <li v-for="(k, i) in urutan" :key="k.id">
        <span class="no">{{ i + 1 }}</span>
        <div>
          <p class="baris"><b>{{ k.judul }}</b> <span class="tag" :class="kelasP[k.prioritas]">{{ PRIORITAS[k.prioritas] }}</span>
            <RouterLink v-if="k.rute" class="small buka" :to="k.rute">{{ k.menu }}</RouterLink><span v-else class="small muted">{{ k.menu }}</span></p>
          <p class="small">{{ k.wawasan }}</p>
          <div class="aksi">
            <button type="button" class="btn main" @click="buka = { k, menu: k.menu }">▶ Biasa</button>
            <button type="button" class="btn main gambar" @click="buka = { k, menu: k.menu, gambar: true }">▶ Bergambar</button>
            <button type="button" class="btn" :disabled="!!busyPdf" @click="unduh(k, k.menu)">{{ busyPdf === k.id ? 'Menyiapkan…' : 'PDF' }}</button>
            <button type="button" class="btn" :disabled="!!busyPdf" @click="unduh(k, k.menu, true)">{{ busyPdf === k.id + ':g' ? 'Menyiapkan…' : 'PDF bergambar' }}</button>
          </div>
        </div>
      </li>
    </ol>

    <WawasanInfografik v-if="buka?.gambar" :deck="deck" :judul="buka.k.judul" :busy-pdf="busyPdf === buka.k.id + ':g'" @tutup="buka = null" @unduh="unduh(buka.k, buka.menu, true)" />
    <WawasanPresentasi v-else-if="buka" :deck="deck" :judul="buka.k.judul" :busy-pdf="busyPdf === buka.k.id" @tutup="buka = null" @unduh="unduh(buka.k, buka.menu)" />

    <p class="small muted">Bahan belajar, bukan saran investasi. Topik yang bersumber dari buku lanjutan Carney belum dirangkum di website; nomor pasal dan isi peraturan cek langsung ke dokumen resminya di ojk.go.id dan idx.co.id.</p>
  </section>
</template>

<style scoped>
.ww{display:flex;flex-direction:column;gap:14px}
.small{font-size:12px}.muted{color:var(--ink-2)}
.ket{margin:0;max-width:820px;line-height:1.55}
.ket b{font-family:var(--f-data)}
.bar{display:flex;flex-wrap:wrap;gap:10px;align-items:center}
.seg{display:flex;border:1px solid var(--rule);border-radius:8px;overflow:hidden}
.seg button{border:0;background:var(--sheet);color:var(--ink-2);padding:5px 12px;cursor:pointer;font:600 13px var(--f-body)}
.seg button.on{background:var(--accent-soft);color:var(--accent)}
.chips{display:flex;flex-wrap:wrap;gap:6px}
.chips button{border:1px solid var(--rule);background:var(--sheet);color:var(--ink-2);border-radius:14px;padding:3px 11px;cursor:pointer;font:600 12px var(--f-body)}
.chips button.on{border-color:var(--accent);color:var(--accent);background:var(--accent-soft)}
.chips b{font-family:var(--f-data);margin-left:2px}
/* Layar lebar: menu disusun dua kolom yang mengalir (seperti koran) supaya menu pendek tidak menyisakan ruang kosong. */
.menus{columns:2 700px;column-gap:14px}
.menus .menu{break-inside:avoid;margin-bottom:14px}
.menu{background:var(--sheet);border:1px solid var(--rule);border-radius:10px;padding:14px 16px;box-shadow:var(--shadow);display:flex;flex-direction:column;gap:6px}
.menu header{display:flex;align-items:baseline;gap:12px;flex-wrap:wrap}
.menu h2{margin:0;font-size:19px}
.buka{color:var(--accent)}
.inti{margin:0;max-width:820px;line-height:1.55}
.lbl{margin:8px 0 2px;font-size:12px;font-weight:700;color:var(--ink-2)}
.sudah{margin:0;padding:0;list-style:none;display:flex;flex-wrap:wrap;gap:6px}
.sudah li{font-size:12px;padding:2px 9px;border-radius:12px;background:var(--calm-bg);color:var(--calm)}
.topik{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:10px}
.kartu{border:1px solid var(--rule-2);border-radius:8px;padding:12px 14px;display:flex;flex-direction:column;gap:4px}
.kepala{display:flex;flex-direction:column;gap:4px;align-items:flex-start}
.kepala h3{margin:0;font-size:15px;line-height:1.35}
.kenapa,.baru{margin:0;font-size:13.5px;line-height:1.5}
.kenapa{color:var(--ink-2)}
.baru{background:var(--accent-soft);border-radius:6px;padding:7px 10px;margin-top:4px}
.baru b{color:var(--accent)}
.pel{margin:0;padding-left:18px;font-size:13px;line-height:1.5;display:grid;gap:2px}
.sumber{margin:6px 0 0}
.dalam{font-size:13.5px;line-height:1.55;border-top:1px dashed var(--rule-2);padding-top:6px;margin-top:4px}
.dalam summary{cursor:pointer;font-weight:700;color:var(--accent);font-size:13px}
.dalam p{margin:6px 0 0}
.contoh{background:var(--sheet-2);border-left:3px solid var(--accent);padding:6px 10px;border-radius:0 6px 6px 0}
.keliru li::marker{color:var(--strong)}
.aksi{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}
.aksi .btn{font-size:12.5px}
.aksi .btn.main{background:var(--accent);color:var(--accent-ink);border-color:var(--accent)}
.aksi .btn:disabled{opacity:.5;cursor:default}
.aksi .btn.main.gambar{background:var(--viz-a);border-color:var(--viz-a);color:var(--sheet)}
.aksi + .aksi{margin-top:4px}
.lbl-aksi{font-size:11px;font-weight:700;color:var(--ink-2);min-width:68px;align-self:center}
.urut{list-style:none;margin:0;padding:0;display:grid;gap:8px}
@media (min-width: 1200px){.urut{grid-template-columns:repeat(2,minmax(0,1fr))}}
.urut li{display:grid;grid-template-columns:auto minmax(0,1fr);gap:12px;background:var(--sheet);border:1px solid var(--rule);border-radius:8px;padding:10px 14px}
.urut p{margin:0}
.baris{display:flex;flex-wrap:wrap;gap:6px 10px;align-items:baseline}
.no{width:28px;height:28px;border-radius:50%;background:var(--accent);color:var(--accent-ink);display:grid;place-items:center;font:700 13px var(--f-data)}
.kondisi{background:var(--sheet);border:1px solid var(--rule);border-left:4px solid var(--accent);border-radius:8px;padding:10px 14px;box-shadow:var(--shadow)}
.kondisi.f-turun{border-left-color:var(--strong)}
.kondisi.f-pulih,.kondisi.f-datar{border-left-color:var(--warn)}
.kondisi p{margin:0}
.kondisi ul{margin:6px 0;padding-left:18px;font-size:13.5px;line-height:1.5}
.fase{display:flex;flex-wrap:wrap;gap:8px;align-items:baseline}
.fase b{font-size:17px}
.lbl-f{font-size:12px;font-weight:700;color:var(--ink-2)}
.judul-sek{margin:4px 0 0;font-size:13px}
.alasan{font-size:13.5px;line-height:1.5}
.alasan b{color:var(--accent)}
.sisa summary{cursor:pointer;font-weight:700;color:var(--accent);font-size:13px;margin-bottom:8px}
.no.lain{background:var(--sheet-2);color:var(--ink-2)}
@media (max-width: 760px){.topik{grid-template-columns:1fr}}
</style>
