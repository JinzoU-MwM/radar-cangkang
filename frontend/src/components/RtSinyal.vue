<script setup>
// Sinyal Beli / Jual / Tunggu satu saham dari aturan data hari ini (website/algotrade.py sinyal): harga bertahap,
// stop, target, alasan. Selalu bertahap, tidak pernah sekaligus. Bukan saran investasi personal.
import { kelasSinyal, rp } from '../lib/runningTrade.js'

defineProps({ sinyal: { type: Object, default: null } })
const pct = v => (v >= 0 ? '+' : '') + Number(v).toLocaleString('id-ID', { maximumFractionDigits: 1 }) + '%'
</script>

<template>
  <div v-if="sinyal?.aksi" class="sg" :class="'s-' + sinyal.aksi.toLowerCase()">
    <p class="kepala"><span class="lbl">Sinyal</span> <span class="tag besar" :class="kelasSinyal(sinyal.aksi)">{{ sinyal.aksi }}</span></p>
    <ul class="alasan"><li v-for="(x, i) in sinyal.alasan" :key="i">{{ x }}</li></ul>

    <template v-if="sinyal.tahap?.length">
      <table class="tahap">
        <thead><tr><th>Tahap</th><th>{{ sinyal.aksi === 'BELI' ? 'Antre beli di' : 'Jual di' }}</th><th>Porsi</th></tr></thead>
        <tbody><tr v-for="(t, i) in sinyal.tahap" :key="i"><td>{{ i + 1 }}</td><td class="n">{{ rp(t.harga) }}</td><td class="n">{{ t.porsi }}%</td></tr></tbody>
      </table>
      <p v-if="sinyal.aksi === 'BELI'" class="small">
        Rata-rata bila semua terisi <b>{{ rp(sinyal.rataRata) }}</b> · stop <b class="dn">{{ rp(sinyal.stop) }}</b> ({{ pct(-sinyal.risikoPct) }})
        · target <b class="up">{{ rp(sinyal.target[0]) }}</b> ({{ pct(sinyal.naikPct) }}) lalu {{ rp(sinyal.target[1]) }}</p>
      <p v-else-if="sinyal.stop" class="small">Batas: sisa posisi dijual bila ditutup di bawah <b class="dn">{{ rp(sinyal.stop) }}</b>.</p>
      <p class="small bertahap"><b>Bertahap, bukan all in.</b> {{ sinyal.aksi === 'BELI'
        ? 'Antrean dipasang di tiga harga supaya penurunan buatan mengisi antrean dengan harga lebih baik; bila hanya tahap 1 terisi, itu sudah cukup. Jangan menaikkan antrean mengejar harga.'
        : 'Jual sebagian dulu; bila harga memantul, jual sisanya di harga kedua.' }}</p>
    </template>
    <ul v-if="sinyal.catatan?.length" class="catatan"><li v-for="(x, i) in sinyal.catatan" :key="i">{{ x }}</li></ul>
    <p class="small muted">Sinyal dari aturan data hari ini (arus dana, delta seharian, potensi, antrean), bukan saran investasi personal. Sesuaikan ukuran posisi dengan modal dan batas rugi Anda.</p>
  </div>
</template>

<style scoped>
.sg{display:grid;gap:6px;border:1px solid var(--rule);border-left:4px solid var(--calm);border-radius:8px;padding:10px 12px;margin-bottom:10px;background:var(--sheet)}
.sg.s-beli{border-left-color:var(--good)}.sg.s-jual{border-left-color:var(--strong)}
.kepala{display:flex;gap:8px;align-items:center;margin:0}
.lbl{font-size:12px;font-weight:700;color:var(--ink-2)}
.tag.besar{font-size:14px;font-weight:800;padding:2px 12px;letter-spacing:.04em}
.alasan,.catatan{margin:0;padding-left:16px;font-size:13px;line-height:1.5;display:grid;gap:2px}
.catatan{color:var(--warn)}
.tahap{border-collapse:collapse;width:100%;font-size:13px}
.tahap th{font-size:11px;color:var(--ink-2);text-align:left;padding:2px 6px;border-bottom:1px solid var(--rule)}
.tahap td{padding:3px 6px;border-bottom:1px solid var(--rule-2)}
.tahap .n{font-family:var(--f-data)}
.small{margin:0;font-size:12px;line-height:1.5}.muted{color:var(--ink-2)}
.up{color:var(--good)}.dn{color:var(--strong)}
.bertahap{background:var(--sheet-2);border-radius:6px;padding:6px 8px}
</style>
