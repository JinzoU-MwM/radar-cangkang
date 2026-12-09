<script setup>
// Halaman Sampling dengan tiga tab berurutan: 1. Rekening Koran → 2. Pendapatan (rekap keberangkatan dicocokkan
// dengan mutasi per bank) → 3. Invoice (dari keberangkatan yang cocok, dicek ulang ke rekening koran; bisa juga isi
// manual). Hasil tiap tab langsung dipakai tab berikutnya, dan tiap tab punya tombol lanjut. Dipakai di halaman /sampling dan tab Rekomendasi > Sampling.
// Semua tab tetap terpasang (v-show), jadi berkas dan isian tidak hilang saat pindah tab.
import { computed, defineAsyncComponent, ref } from 'vue'
// pdf.js dan pembaca Excel ikut dimuat hanya saat halaman dibuka.
const SamplingRekening = defineAsyncComponent(() => import('./SamplingRekening.vue'))
const SamplingInvoice = defineAsyncComponent(() => import('./SamplingInvoice.vue'))
const SamplingGabung = defineAsyncComponent(() => import('./SamplingGabung.vue'))

const TAB = [{ k: 'rk', nama: 'Rekening Koran' }, { k: 'gabung', nama: 'Pendapatan' }, { k: 'invoice', nama: 'Invoice' }]
const tab = ref('rk')
// Hasil sampling tab Rekening Koran, dipakai tab Invoice dan Pendapatan.
const hasil = ref(null)
// Invoice kiriman tab Pendapatan (tombol Kirim), dimuat ke sumber "Dari pendapatan" tab Invoice.
const kiriman = ref(null)
// Invoice keberangkatan cocok terkini dari tab Pendapatan, untuk sumber "Dari pendapatan" di tab Invoice.
const invoiceGabung = ref([])
// Mutasi pendapatan yang dipakai tab Pendapatan, untuk kroscek pembayaran invoice ke rekening koran.
const mutasi = ref([])
// Jumlah invoice yang siap diunduh di tab Invoice (sumber apa pun selain isian manual kosong).
const nInvoice = ref(0)
function keInvoice(daftar) { kiriman.value = { daftar, waktu: Date.now() }; tab.value = 'invoice' }
const nHasil = computed(() => hasil.value?.pendapatan?.rows?.length || 0)
// Keterangan singkat di bawah nama tab: apa yang sudah siap dipakai langkah berikutnya.
const status = computed(() => ({
  rk: nHasil.value ? `${nHasil.value} transaksi pendapatan` : 'belum ada hasil',
  gabung: invoiceGabung.value.length ? `${invoiceGabung.value.length} keberangkatan cocok` : mutasi.value.length ? `${mutasi.value.length} mutasi, isi rekap` : 'tunggu langkah 1',
  invoice: nInvoice.value ? `${nInvoice.value} invoice siap diunduh` : 'tunggu langkah 2',
}))
const selesai = k => (k === 'rk' ? nHasil.value > 0 : k === 'gabung' ? invoiceGabung.value.length > 0 : nInvoice.value > 0)
</script>

<template>
  <div class="sh">
    <div class="tabs" role="tablist" aria-label="Jenis sampling">
      <template v-for="(x, i) in TAB" :key="x.k">
        <span v-if="i" class="panah" aria-hidden="true">→</span>
        <button type="button" role="tab" :aria-selected="String(tab === x.k)" :class="{ on: tab === x.k, selesai: selesai(x.k) }" @click="tab = x.k">
          <span class="no">{{ selesai(x.k) ? '✓' : i + 1 }}</span>{{ x.nama }}<small>{{ status[x.k] }}</small>
        </button>
      </template>
    </div>
    <SamplingRekening v-show="tab === 'rk'" @hasil="hasil = $event" @lanjut="tab = 'gabung'" />
    <SamplingGabung v-show="tab === 'gabung'" nama="Pendapatan" :hasil="hasil" @ke-invoice="keInvoice" @invoice="invoiceGabung = $event" @mutasi="mutasi = $event" />
    <SamplingInvoice v-show="tab === 'invoice'" :hasil="hasil" :kiriman="kiriman" :dari-gabung="invoiceGabung" :mutasi="mutasi" @jumlah="nInvoice = $event" />
  </div>
</template>

<style scoped>
.sh{display:grid;gap:14px}
.tabs{display:flex;gap:6px;align-items:center;flex-wrap:wrap}
.tabs button{display:grid;grid-template-columns:auto 1fr;column-gap:7px;align-items:center;text-align:left;border:1px solid var(--rule);background:var(--sheet);color:var(--ink-2);border-radius:10px;padding:5px 12px;cursor:pointer;font:600 13px var(--f-body)}
.tabs button small{grid-column:2;font:500 11px var(--f-body);color:var(--ink-2)}
.tabs .no{grid-row:span 2;display:inline-grid;place-items:center;width:20px;height:20px;border-radius:50%;border:1px solid currentColor;font-size:11px}
.tabs button.selesai .no{background:var(--good-bg);color:var(--good);border-color:var(--good)}
.tabs button.on{background:var(--accent);color:var(--accent-ink);border-color:var(--accent)}
.tabs button.on small{color:var(--accent-ink);opacity:.85}
.tabs .panah{color:var(--ink-2)}
</style>
