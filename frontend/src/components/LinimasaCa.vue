<script setup>
// Linimasa CA dan skor potensi cangkang satu emiten (lib/linimasaCa.js, lib/skorCangkang.js). Dipakai di detail
// tab Akumulasi Insider dan di tab Insider Activity halaman emiten. Data: keterbukaan, insider, harga 1 tahun;
// kepemilikan dan ringkasan insider 90 hari hanya dimuat bila skor dihitung di sini (prop akum/own tidak diberikan).
import { computed, ref, watch } from 'vue'
import { api } from '../api.js'
import { susunLinimasa } from '../lib/linimasaCa.js'
import { tandai } from '../lib/peringatan.js'
import { skorCangkang, akumDariHolders } from '../lib/skorCangkang.js'

const props = defineProps({
  ticker: { type: String, required: true },
  akum: { type: Object, default: null },     // baris /api/akumulasi (sudah berisi mcap, float, ctrlPct)
  skor: { type: Boolean, default: true },
})
const TAG = { tinggi: 't-strong', sedang: 't-warn', rendah: 't-calm' }
const JENIS = { keterbukaan: 'Keterbukaan', insider: 'Insider', harga: 'Harga' }

const loading = ref(false), err = ref('')
const reports = ref([]), insider = ref([]), bars = ref([]), own = ref(null), holders = ref([])
const semua = ref(false)

async function load() {
  loading.value = true; err.value = ''
  const t = props.ticker
  const butuhOwn = props.skor && !props.akum
  const [r, i, o, w, h] = await Promise.allSettled([
    api.get('/api/reports', { ticker: t }), api.get('/api/insider-rows', { ticker: t }), api.get('/api/ohlc', { ticker: t, tf: '1y' }),
    butuhOwn ? api.get('/api/ownership', { ticker: t }) : null, butuhOwn ? api.get('/api/insider', { ticker: t, days: 90 }) : null,
  ])
  if (t !== props.ticker) return
  reports.value = r.value?.items || []
  insider.value = i.value?.rows || []
  bars.value = o.value?.bars || []
  own.value = w.value || null
  holders.value = h.value?.holders || []
  if (r.status === 'rejected' && i.status === 'rejected') err.value = r.reason?.message || 'Gagal memuat data emiten.'
  loading.value = false
}
watch(() => props.ticker, load, { immediate: true })

const linimasa = computed(() => susunLinimasa({ reports: reports.value, insider: insider.value, bars: bars.value }))
const tampil = computed(() => semua.value ? linimasa.value : linimasa.value.slice(0, 12))

const hasil = computed(() => {
  if (!props.skor) return null
  const a = props.akum
  const sinyal = tandai(reports.value, { hari: 180 }).map(x => x.aturan)
  if (a) return skorCangkang({ mcap: a.mcap, float: a.float, ctrlPct: a.ctrlPct, akum: a, sinyal })
  const o = own.value
  if (!o && !reports.value.length) return null
  return skorCangkang({ mcap: o?.marketCap, float: o?.freeFloat, ctrlPct: o?.controllerPct,
    akum: akumDariHolders(holders.value, o?.controllerName), sinyal })
})
const tgl = s => new Date(s + 'T00:00:00').toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: '2-digit' })
</script>

<template>
  <div class="lca">
    <section v-if="hasil" class="skor" aria-label="Skor potensi cangkang">
      <div class="angka" :class="'s-' + hasil.tingkat">
        <b>{{ hasil.skor }}</b><span class="small">potensi {{ hasil.tingkat }}</span>
      </div>
      <ul class="alasan small">
        <li v-for="(x, i) in hasil.alasan" :key="i" :class="{ neg: x.poin < 0, nol: !x.poin }">
          <span class="poin">{{ x.poin > 0 ? '+' + x.poin : x.poin }}</span>{{ x.teks }}</li>
        <li v-if="!hasil.alasan.length" class="nol"><span class="poin">0</span>Belum ada faktor yang terpenuhi</li>
      </ul>
    </section>
    <p v-if="hasil" class="small muted cat">Skor penyaring awal 0–100 dari ukuran, pengendali, free float, akumulasi insider, dan keterbukaan 6 bulan. Skor tinggi berarti layak dicek, bukan bukti ada aksi korporasi.</p>

    <h3 class="jdl">Linimasa CA <span class="small muted">12 bulan · keterbukaan bertanda, insider ≥1 poin atau melintasi 5%, harga ±25% dalam 5 hari</span></h3>
    <p v-if="loading" class="small muted">Memuat keterbukaan, insider, dan harga…</p>
    <p v-else-if="err" class="small err" role="alert">{{ err }}</p>
    <p v-else-if="!linimasa.length" class="small muted">Belum ada kejadian penting dalam 12 bulan terakhir.</p>
    <ol v-else class="garis">
      <li v-for="(x, i) in tampil" :key="i" :class="['j-' + x.jenis, { naik: x.naik === true, turun: x.naik === false }]">
        <span class="tgl">{{ tgl(x.date) }}</span>
        <span class="isi">
          <span class="tag" :class="TAG[x.tingkat]">{{ x.jenis === 'keterbukaan' ? x.label : JENIS[x.jenis] }}</span>
          <a v-if="x.url" :href="x.url" target="_blank" rel="noopener">{{ x.judul }}</a><span v-else>{{ x.judul }}</span>
          <span v-if="x.ket" class="small muted ket">{{ x.ket }}</span>
        </span>
      </li>
    </ol>
    <button v-if="linimasa.length > 12" type="button" class="linkbtn small" @click="semua = !semua">
      {{ semua ? 'Ringkas' : `Tampilkan semua (${linimasa.length})` }}</button>
  </div>
</template>

<style scoped>
.lca{display:grid;gap:10px}
.small{font-size:12px}.muted{color:var(--ink-2)}.err{color:var(--strong)}
.skor{display:grid;grid-template-columns:110px minmax(0,1fr);gap:14px;align-items:start}
.angka{display:flex;flex-direction:column;align-items:center;justify-content:center;border-radius:10px;padding:10px 6px;background:var(--rule-2)}
.angka b{font:700 30px var(--f-data);line-height:1}
.angka.s-tinggi{background:var(--accent-soft);color:var(--accent)}
.angka.s-sedang{color:var(--warn)}
.alasan{list-style:none;margin:0;padding:0;display:grid;gap:3px}
.alasan li{display:grid;grid-template-columns:34px minmax(0,1fr);gap:6px;line-height:1.45}
.poin{font:700 12px var(--f-data);color:var(--accent);text-align:right}
.alasan li.neg .poin{color:var(--strong)}
.alasan li.nol{color:var(--ink-2)}.alasan li.nol .poin{color:var(--ink-2)}
.cat{margin:0}
.jdl{margin:6px 0 0;font-size:15px}
.garis{list-style:none;margin:0;padding:0 0 0 4px;display:grid;gap:0;border-left:2px solid var(--rule)}
.garis li{display:grid;grid-template-columns:78px minmax(0,1fr);gap:8px;padding:5px 0 5px 12px;position:relative;font-size:13px}
.garis li::before{content:'';position:absolute;left:-6px;top:10px;width:10px;height:10px;border-radius:50%;background:var(--sheet);border:2px solid var(--ink-2)}
.garis li.j-keterbukaan::before{border-color:var(--accent)}
.garis li.j-harga.naik::before{border-color:var(--good)}
.garis li.j-harga.turun::before{border-color:var(--strong)}
.tgl{font:12px var(--f-data);color:var(--ink-2);padding-top:1px}
.isi{display:flex;flex-wrap:wrap;gap:4px 8px;align-items:baseline;min-width:0}
.ket{flex-basis:100%}
.linkbtn{justify-self:start;border:0;background:none;color:var(--accent);cursor:pointer;padding:0}
@media (max-width:640px){.skor{grid-template-columns:1fr}}
</style>
