<script setup>
// Satu halaman invoice (pratinjau dan cetak). Kertas selalu putih (color-scheme light) supaya hasil cetak sama di tema gelap.
import { rupiah } from '../lib/rekeningKoran.js'
defineProps({ inv: { type: Object, required: true }, kop: { type: String, default: '' }, isian: { type: Object, required: true } })
</script>

<template>
  <article class="inv-hal">
    <img v-if="kop" :src="kop" alt="Kop surat" class="kop">
    <div class="atas">
      <h3>{{ isian.judul || 'INVOICE' }}</h3>
      <dl>
        <dt>Nomor</dt><dd>{{ inv.nomor }}</dd>
        <dt>Tanggal</dt><dd>{{ inv.tanggal }}</dd>
      </dl>
    </div>
    <p class="kepada">Kepada Yth.<br><b>{{ inv.kepada }}</b></p>
    <table>
      <thead><tr><th class="no">No</th><th>Uraian</th><th class="rp">Jumlah</th></tr></thead>
      <tbody><tr><td class="no">1</td><td>{{ inv.uraian }}</td><td class="rp">{{ rupiah(inv.jumlah) }}</td></tr></tbody>
      <tfoot><tr><td class="kosong"></td><td class="kosong tot">Total</td><td class="rp tot">{{ rupiah(inv.jumlah) }}</td></tr></tfoot>
    </table>
    <p class="terbilang">Terbilang: <i>{{ inv.terbilang }}</i></p>
    <p v-if="isian.catatan" class="catatan">{{ isian.catatan }}</p>
    <div class="ttd">
      <p>{{ [isian.kota, inv.tanggal].filter(Boolean).join(', ') }}</p>
      <p v-if="isian.jabatan">{{ isian.jabatan }}</p>
      <div class="ruang"></div>
      <p><b>{{ isian.penanda }}</b></p>
    </div>
  </article>
</template>

<style scoped>
.inv-hal{color-scheme:light;background:Canvas;color:CanvasText;width:100%;max-width:780px;padding:28px 34px;box-sizing:border-box;font:14px/1.45 var(--f-body);display:grid;gap:14px;align-content:start;border:1px solid var(--rule)}
.kop{width:100%;max-height:180px;object-fit:contain;object-position:left top}
.atas{display:flex;justify-content:space-between;align-items:flex-end;gap:16px;border-bottom:2px solid currentColor;padding-bottom:6px}
h3{margin:0;font:700 26px var(--f-display);letter-spacing:.04em}
dl{display:grid;grid-template-columns:auto auto;gap:2px 10px;margin:0}
dt{opacity:.7}
dd{margin:0;font-weight:600}
.kepada{margin:0}
table{width:100%;border-collapse:collapse}
th,td{border:1px solid color-mix(in oklab,currentColor 35%,transparent);padding:6px 8px;text-align:left;vertical-align:top}
th{font-weight:700}
.no{width:36px;text-align:center}
.rp{text-align:right;white-space:nowrap;width:170px}
td.kosong{border:0}
.tot{font-weight:700;text-align:right}
.terbilang,.catatan{margin:0;white-space:pre-line}
.ttd{justify-self:end;min-width:220px;text-align:center}
.ttd p{margin:0}
.ruang{height:70px}
</style>
