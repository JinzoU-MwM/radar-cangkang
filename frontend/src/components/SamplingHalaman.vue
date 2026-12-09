<script setup>
// Halaman Sampling dengan empat tab: Rekening Koran, Invoice (isi manual atau dari hasil sampling), Pendapatan, dan HPP.
// Pendapatan dan HPP saat ini berisi alat yang sama (rekap keberangkatan dicocokkan dengan mutasi per bank, dulu tab
// Penggabungan), masing-masing dengan berkas dan isian sendiri. Dipakai di halaman /sampling dan tab Rekomendasi > Sampling.
// Semua tab tetap terpasang (v-show), jadi berkas dan isian tidak hilang saat pindah tab.
import { defineAsyncComponent, ref } from 'vue'
// pdf.js dan pembaca Excel ikut dimuat hanya saat halaman dibuka.
const SamplingRekening = defineAsyncComponent(() => import('./SamplingRekening.vue'))
const SamplingInvoice = defineAsyncComponent(() => import('./SamplingInvoice.vue'))
const SamplingGabung = defineAsyncComponent(() => import('./SamplingGabung.vue'))

const TAB = [{ k: 'rk', nama: 'Rekening Koran' }, { k: 'invoice', nama: 'Invoice' }, { k: 'gabung', nama: 'Pendapatan' }, { k: 'hpp', nama: 'HPP' }]
const tab = ref('rk')
// Hasil sampling tab Rekening Koran, dipakai tab Invoice, Pendapatan, dan HPP.
const hasil = ref(null)
// Invoice kiriman tab Pendapatan atau HPP (tombol Kirim), dimuat ke sumber "Dari pendapatan" tab Invoice.
const kiriman = ref(null)
// Invoice keberangkatan cocok terkini dari tab Pendapatan, untuk sumber "Dari pendapatan" di tab Invoice.
const invoiceGabung = ref([])
function keInvoice(daftar) { kiriman.value = { daftar, waktu: Date.now() }; tab.value = 'invoice' }
</script>

<template>
  <div class="sh">
    <div class="tabs" role="tablist" aria-label="Jenis sampling">
      <button v-for="x in TAB" :key="x.k" type="button" role="tab" :aria-selected="String(tab === x.k)" :class="{ on: tab === x.k }" @click="tab = x.k">{{ x.nama }}</button>
    </div>
    <SamplingRekening v-show="tab === 'rk'" @hasil="hasil = $event" />
    <SamplingInvoice v-show="tab === 'invoice'" :hasil="hasil" :kiriman="kiriman" :dari-gabung="invoiceGabung" />
    <SamplingGabung v-show="tab === 'gabung'" nama="Pendapatan" :hasil="hasil" @ke-invoice="keInvoice" @invoice="invoiceGabung = $event" />
    <SamplingGabung v-show="tab === 'hpp'" nama="HPP" :hasil="hasil" @ke-invoice="keInvoice" />
  </div>
</template>

<style scoped>
.sh{display:grid;gap:14px}
.tabs{display:flex;gap:4px}
.tabs button{border:1px solid var(--rule);background:var(--sheet);color:var(--ink-2);border-radius:16px;padding:5px 14px;cursor:pointer;font:600 13px var(--f-body)}
.tabs button.on{background:var(--accent);color:var(--accent-ink);border-color:var(--accent)}
</style>
