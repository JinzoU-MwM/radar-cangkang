<script setup>
// Order book gaya Stockbit: kotak ringkas (Open, High, Low, Prev, ARA, ARB, Lot, Val, Avg), lalu bid dan offer
// berdampingan (Freq | Lot | Bid | Offer | Lot | Freq) dengan baris total dan batang porsi bid. Data dari rt_orderbook.
import { computed } from 'vue'
import { bacaOrderbook, barisOrderbook, infoQuote, lot, warnaHarga } from '../lib/runningTrade.js'

const props = defineProps({ ob: { type: Object, default: null } })
const q = computed(() => infoQuote(props.ob))
const b = computed(() => barisOrderbook(props.ob))
const prev = computed(() => props.ob?.prev)
const harga = v => Number(v).toLocaleString('id-ID')
</script>

<template>
  <div class="obs">
    <dl v-if="q.length" class="q">
      <div v-for="x in q" :key="x.label"><dt>{{ x.label }}</dt><dd :class="x.kelas">{{ x.teks }}</dd></div>
    </dl>
    <table v-if="b.baris.length" class="buku">
      <thead><tr><th>Freq</th><th>Lot</th><th>Bid</th><th>Offer</th><th>Lot</th><th>Freq</th></tr></thead>
      <tbody>
        <tr v-for="(r, i) in b.baris" :key="i">
          <td class="f">{{ r.bid ? lot(r.bid.antrean) : '-' }}</td>
          <td class="l" :class="{ tembok: r.bid?.tembok }">{{ r.bid ? lot(r.bid.lot) : '-' }}<i v-if="r.bid" class="bb" :style="{ width: r.bid.lebar + '%' }"></i></td>
          <td class="h" :class="r.bid ? warnaHarga(r.bid.harga, prev) : ''">{{ r.bid ? harga(r.bid.harga) : '-' }}</td>
          <td class="h" :class="r.offer ? warnaHarga(r.offer.harga, prev) : ''">{{ r.offer ? harga(r.offer.harga) : '-' }}</td>
          <td class="l" :class="{ tembok: r.offer?.tembok }">{{ r.offer ? lot(r.offer.lot) : '-' }}<i v-if="r.offer" class="bo" :style="{ width: r.offer.lebar + '%' }"></i></td>
          <td class="f">{{ r.offer ? lot(r.offer.antrean) : '-' }}</td>
        </tr>
      </tbody>
      <tfoot><tr>
        <td class="f">{{ lot(b.total.frekBid) }}</td><td class="l">{{ lot(b.total.lotBid) }}</td>
        <td colspan="2"><span class="porsi" :title="'Bid ' + b.total.pctBid + '%'"><i :style="{ width: b.total.pctBid + '%' }"></i></span></td>
        <td class="l">{{ lot(b.total.lotOffer) }}</td><td class="f">{{ lot(b.total.frekOffer) }}</td>
      </tr></tfoot>
    </table>
    <div v-if="b.baris.length" class="baca">
      <p class="lbl">Cara membaca</p>
      <ul class="cara">
        <li>Kiri = <b>bid</b>, antrean beli (harga hijau/merah dibanding kemarin). Kanan = <b>offer</b>, antrean jual. Lot = jumlah lot yang mengantre, Freq = jumlah order, garis di bawah lot = tebal antreannya.</li>
        <li>Baris paling atas adalah harga terbaik. Selisih satu fraksi antara bid dan offer berarti pasar ramai; selisih lebar berarti sepi dan mudah digeser.</li>
        <li>Antrean hanya niat dan bisa ditarik kapan saja. Yang lebih bisa dipercaya adalah transaksi yang benar-benar terjadi (trade flow dan running trade).</li>
      </ul>
      <p class="lbl">Saat ini</p>
      <ul class="kini"><li v-for="(x, i) in bacaOrderbook(ob)" :key="i">{{ x }}</li></ul>
    </div>
  </div>
</template>

<style scoped>
.obs{display:grid;gap:8px}
.q{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:2px 16px;margin:0;font-size:12.5px}
.q div{display:flex;justify-content:space-between;gap:8px;border-bottom:1px solid var(--rule-2);padding:2px 0}
.q dt{color:var(--ink-2)}.q dd{margin:0;font-family:var(--f-data);font-weight:600}
.naik{color:var(--good)}.turun{color:var(--strong)}.sama{color:var(--warn)}
.buku{border-collapse:collapse;width:100%;font:12.5px var(--f-data)}
.buku th{font:700 11px var(--f-body);color:var(--ink-2);padding:3px 4px;border-bottom:1px solid var(--rule);text-align:center}
.buku td{padding:3px 4px;border-bottom:1px solid var(--rule-2);text-align:right;position:relative}
.buku td.h{text-align:center;font-weight:700}
.buku td.f{color:var(--viz-a);text-align:center}
.buku td.l{padding-bottom:5px}
.buku td.l i{position:absolute;bottom:1px;height:2px;border-radius:1px}
.buku td.l .bb{right:4px;background:var(--strong)}
.buku td.l .bo{left:4px;background:var(--good)}
.buku td.l.tembok{font-weight:700}
.buku td.l.tembok i{height:4px}
.buku td.h:nth-child(3){border-right:1px solid var(--rule)}
.buku tfoot td{font-weight:700;border-top:1px solid var(--rule);border-bottom:0}
.porsi{display:block;height:8px;border-radius:4px;background:var(--viz-a);overflow:hidden}
.porsi i{display:block;height:100%;background:var(--accent)}
.baca{border-top:1px dashed var(--rule-2);padding-top:6px}
.baca .lbl{margin:6px 0 2px;font-size:11px;font-weight:700;color:var(--ink-2);letter-spacing:.04em;text-transform:uppercase}
.baca ul{margin:0;padding-left:16px;font-size:12.5px;line-height:1.5;display:grid;gap:3px}
.baca .cara{color:var(--ink-2)}.baca .cara b{color:var(--ink)}
</style>
