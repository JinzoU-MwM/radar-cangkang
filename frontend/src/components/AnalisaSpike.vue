<script setup>
// Analisa satu saham di Pemburu Spike (/api/spike-analisa, website/server.py spike_analisa): harga berjalan, siapa
// masuk di harga berapa (bandar, big money/asing, ritel) hari ini / 5 / 20 hari bursa, penilaian chart, dan rencana
// entry/stop/target. Data broker disimpan server 10 menit saat bursa buka; "Perbarui" meminta salinan terbaru.
import { onMounted, ref } from 'vue'
import { api } from '../api.js'
import { JENDELA, PELAKU, bacaAnalisa, rpRingkas, selPelaku } from '../lib/pemburuSpike.js'

const props = defineProps({ ticker: { type: String, required: true } })
const a = ref(null), loading = ref(false), err = ref('')

async function muat(fresh = false) {
  loading.value = true; err.value = ''
  try { a.value = await api.get('/api/spike-analisa', { ticker: props.ticker, ...(fresh ? { fresh: 1 } : {}) }) }
  catch (e) { err.value = e.status === 401 ? 'Token Stockbit ditolak.' : (e.message || 'Gagal memuat analisa.') }
  finally { loading.value = false }
}
onMounted(() => muat())

const n1 = v => v == null ? '–' : Number(v).toLocaleString('id-ID', { maximumFractionDigits: 1 })
const rp = v => v == null ? '–' : 'Rp' + Number(v).toLocaleString('id-ID', { maximumFractionDigits: v < 200 ? 1 : 0 })
const pct = v => v == null ? '' : `${v > 0 ? '+' : ''}${n1(v)}%`
const VONIS = { bagus: 'up', netral: 'muted', lemah: 'down' }
</script>

<template>
  <section class="ana" :aria-label="'Analisa ' + ticker">
    <div class="kepala">
      <h4>Analisa saham</h4>
      <template v-if="a && !a.error">
        <span class="hrg">{{ rp(a.harga) }}</span>
        <span v-if="a.live?.ubahPct != null" class="small" :class="a.live.ubahPct > 0 ? 'up' : a.live.ubahPct < 0 ? 'down' : 'muted'">{{ pct(a.live.ubahPct) }}</span>
        <span class="small muted">{{ a.live ? 'harga berjalan' : 'penutupan ' + a.tanggal }} · diambil {{ a.diambil }} WIB</span>
      </template>
      <button type="button" class="btn small" :disabled="loading" @click="muat(true)">{{ loading ? 'Memuat…' : 'Perbarui' }}</button>
    </div>
    <p v-if="err" class="err small" role="alert">{{ err }}</p>
    <p v-else-if="!a && loading" class="small muted">Mengambil transaksi broker dan chart…</p>
    <p v-else-if="a?.error" class="small muted">{{ a.error }}</p>
    <template v-else-if="a">
      <ul class="baca">
        <li v-for="(b, i) in bacaAnalisa(a)" :key="i" :class="'n-' + b.nada">{{ b.teks }}</li>
      </ul>

      <div class="grid">
        <div class="blok">
          <h5>Siapa masuk di harga berapa</h5>
          <table class="pel">
            <thead><tr><th></th><th v-for="[k, l] in JENDELA" :key="k">{{ l }}</th></tr></thead>
            <tbody>
              <tr v-for="[p, l] in PELAKU" :key="p">
                <th scope="row">{{ l }}</th>
                <td v-for="[k] in JENDELA" :key="k">
                  <template v-if="selPelaku(a.broker[k], p)">
                    <span :class="selPelaku(a.broker[k], p).arah === 'beli' ? 'up' : 'down'">{{ selPelaku(a.broker[k], p).arah }} {{ rpRingkas(Math.abs(selPelaku(a.broker[k], p).net)) }}</span>
                    <span class="avg">@ {{ rp(selPelaku(a.broker[k], p).avg) }}</span>
                    <span class="kd muted">{{ selPelaku(a.broker[k], p).kode.join(' ') }}</span>
                  </template>
                  <span v-else class="muted">–</span>
                </td>
              </tr>
            </tbody>
          </table>
          <p class="small muted">Bandar = 3 pembeli net terbesar bukan ritel. Big money = broker asing. Ritel = YP, XL, XC, PD, KK. @ = harga rata-rata beli (atau jual bila net jual).</p>
          <p v-if="a.galat?.length" class="small muted">Sebagian data broker belum tersedia: {{ a.galat.join('; ').slice(0, 200) }}</p>
        </div>

        <div v-if="a.chart" class="blok">
          <h5>Chart <span class="vonis" :class="VONIS[a.chart.vonis]">{{ a.chart.vonis }}</span> <span class="small muted">({{ a.chart.nilai }} poin)</span></h5>
          <ul class="alasan small">
            <li v-for="(x, i) in a.chart.alasan" :key="i"><b :class="x.poin > 0 ? 'up' : x.poin < 0 ? 'down' : 'muted'">{{ x.poin > 0 ? '+' : '' }}{{ x.poin }}</b> {{ x.teks }}</li>
          </ul>
          <p class="small">Support {{ a.chart.support.map(rp).join(' · ') || '–' }}<br>Resistance {{ a.chart.resistance.slice(0, 3).map(rp).join(' · ') || '–' }}<br>
            <span class="muted">Posisi di rentang 52 minggu: {{ a.chart.posisi52 ?? '–' }}% ({{ rp(a.chart.rendah52) }}–{{ rp(a.chart.tinggi52) }})</span></p>
        </div>

        <div v-if="a.rencana" class="blok rnc">
          <h5>Rencana <span class="tag" :class="a.rencana.status === 'boleh dicicil' ? 't-good' : 't-warn'">{{ a.rencana.status }}</span></h5>
          <dl>
            <dt>Entry</dt><dd>{{ rp(a.rencana.entryLo) }}–{{ rp(a.rencana.entryHi) }}<span v-if="a.rencana.dasarBandar" class="small muted"> (dekat modal bandar)</span></dd>
            <dt>Stop loss</dt><dd class="down">{{ rp(a.rencana.stop) }} <span class="small">{{ pct(a.rencana.stopPct) }}</span></dd>
            <dt>Target 1</dt><dd class="up">{{ rp(a.rencana.t1) }} <span class="small">{{ pct(a.rencana.t1Pct) }}</span></dd>
            <dt>Target 2</dt><dd class="up">{{ rp(a.rencana.t2) }} <span class="small">{{ pct(a.rencana.t2Pct) }}</span></dd>
            <dt>R:R</dt><dd :class="a.rencana.layak ? '' : 'down'">{{ a.rencana.rr ?? '–' }}</dd>
          </dl>
          <p v-if="a.rencana.perkiraan" class="small muted">Resistance di atas harga kurang dari dua: sebagian target perkiraan (+10% / +25%).</p>
          <p v-if="a.ujiRencana?.[a.chart?.vonis]" class="small muted">Uji balik aturan ini saat chart {{ a.chart.vonis }}: target 1 lebih dulu {{ n1(a.ujiRencana[a.chart.vonis].t1) }}%, stop lebih dulu {{ n1(a.ujiRencana[a.chart.vonis].stop) }}%, rata-rata hasil {{ pct(a.ujiRencana[a.chart.vonis].hasil) }} per transaksi (n={{ a.ujiRencana[a.chart.vonis].n.toLocaleString('id-ID') }}, 20 hari bursa).</p>
        </div>
      </div>
    </template>
  </section>
</template>

<style scoped>
.ana{display:grid;gap:10px;border:1px solid var(--rule-2);border-radius:8px;padding:10px 12px;background:var(--paper)}
.small{font-size:12px}.muted{color:var(--ink-2)}.err{color:var(--strong)}
.up{color:var(--good)}.down{color:var(--strong)}
.kepala{display:flex;flex-wrap:wrap;gap:8px;align-items:baseline}
.kepala h4{margin:0;font-size:13px}
.kepala button{margin-left:auto}
.hrg{font:700 15px var(--f-data)}
.baca{margin:0;padding-left:18px;display:grid;gap:3px;font-size:12.5px;max-width:900px}
.n-baik::marker{color:var(--good)}.n-waspada::marker{color:var(--strong)}
.grid{display:flex;flex-wrap:wrap;gap:18px}
.blok{min-width:260px;flex:1}
h5{margin:0 0 6px;font-size:12.5px;display:flex;gap:6px;align-items:center}
.pel{border-collapse:collapse;font-size:12px}
.pel th,.pel td{padding:4px 8px 4px 0;border-bottom:1px solid var(--rule-2);text-align:left;vertical-align:top}
.pel thead th{color:var(--ink-2);font-weight:600}
.pel td span{display:block;white-space:nowrap}
.avg{font-family:var(--f-data)}
.kd{font-size:11px}
.vonis{text-transform:uppercase;font-size:11px;letter-spacing:.04em}
.alasan{margin:0 0 6px;padding-left:0;list-style:none;display:grid;gap:2px}
.alasan b{display:inline-block;width:22px;font-family:var(--f-data)}
.rnc dl{display:grid;grid-template-columns:auto 1fr;gap:3px 12px;margin:0 0 6px;font-size:13px}
.rnc dt{color:var(--ink-2)}
.rnc dd{margin:0;font-family:var(--f-data)}
</style>
