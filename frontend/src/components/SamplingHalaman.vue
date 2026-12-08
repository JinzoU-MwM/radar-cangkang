<script setup>
// Halaman Sampling dengan dua tab: Rekening Koran dan Invoice (dibuat dari hasil
// sampling tab Rekening Koran). Dipakai di halaman /sampling dan tab Rekomendasi > Sampling.
// Kedua tab tetap terpasang (v-show), jadi berkas, kop, dan isian tidak hilang saat pindah tab.
import { defineAsyncComponent, ref } from 'vue'
// pdf.js dan pembaca Excel ikut dimuat hanya saat halaman dibuka.
const SamplingRekening = defineAsyncComponent(() => import('./SamplingRekening.vue'))
const SamplingInvoice = defineAsyncComponent(() => import('./SamplingInvoice.vue'))

const TAB = [{ k: 'rk', nama: 'Rekening Koran' }, { k: 'invoice', nama: 'Invoice' }]
const tab = ref('rk')
// Hasil sampling tab Rekening Koran, dipakai tab Invoice (satu invoice per transaksi sampel).
const hasil = ref(null)
</script>

<template>
  <div class="sh">
    <div class="tabs" role="tablist" aria-label="Jenis sampling">
      <button v-for="x in TAB" :key="x.k" type="button" role="tab" :aria-selected="String(tab === x.k)" :class="{ on: tab === x.k }" @click="tab = x.k">{{ x.nama }}</button>
    </div>
    <SamplingRekening v-show="tab === 'rk'" @hasil="hasil = $event" />
    <SamplingInvoice v-show="tab === 'invoice'" :hasil="hasil" />
  </div>
</template>

<style scoped>
.sh{display:grid;gap:14px}
.tabs{display:flex;gap:4px}
.tabs button{border:1px solid var(--rule);background:var(--sheet);color:var(--ink-2);border-radius:16px;padding:5px 14px;cursor:pointer;font:600 13px var(--f-body)}
.tabs button.on{background:var(--accent);color:var(--accent-ink);border-color:var(--accent)}
</style>
