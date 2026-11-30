<script setup>
// Trade flow gaya Stockbit. Chart seharian: harga per menit dari grafik intraday Stockbit, batang lebar = HAKA - HAKI
// per 30 menit (trade book per waktu Stockbit), batang tipis = per menit dari transaksi yang dikumpulkan server.
// Price: S.Freq | S.Lot | Price | B.Lot | B.Freq dari trade book, dengan penunjuk Net Dist - Net Acc.
import { computed, ref } from 'vue'
import { bacaTradebook, dataChart, jamMenit, lot, posisiAkum, warnaHarga } from '../lib/runningTrade.js'

const props = defineProps({ tb: { type: Object, default: null }, transaksi: { type: Array, default: () => [] }, prev: { type: Number, default: null },
  intraday: { type: Array, default: () => [] }, tbWaktu: { type: Array, default: () => [] } })
const tab = ref('chart')
const pos = computed(() => posisiAkum(props.tb))
const maksTb = computed(() => Math.max(1, ...(props.tb?.harga || []).map(x => Math.max(x.lotHaka, x.lotHaki))))
const jml = k => (props.tb?.harga || []).reduce((t, x) => t + (x[k] || 0), 0)

const W = 320, H = 150, PAD = 8, KANAN = 30
const g = computed(() => {
  const c = dataChart(props.intraday, props.tbWaktu, props.transaksi)
  if (!c) return null
  const lebarX = W - 2 * PAD - KANAN, span = Math.max(1, c.m1 - c.m0)
  const x = m => PAD + (m - c.m0) / span * lebarX
  const hs = c.harga.map(o => o.harga), lo = Math.min(...hs), hi = Math.max(...hs)
  const y = h => hi === lo ? H / 2 : PAD + (hi - h) / (hi - lo) * (H - 2 * PAD)
  const tinggi = (v, maks) => Math.abs(v) / maks * (H / 2 - PAD)
  const mL = Math.max(1, ...c.lebar.map(o => Math.abs(o.net))), mT = Math.max(1, ...c.tipis.map(o => Math.abs(o.net)))
  const batang = (o, maks, w) => ({ x: x(o.menit) - (w > 3 ? 0 : w / 2), w, naik: o.net > 0, h: tinggi(o.net, maks), y: o.net > 0 ? H / 2 - tinggi(o.net, maks) : H / 2 })
  const jamTengah = c.m0 + Math.round(span / 2)
  return {
    garis: c.harga.length > 1 ? c.harga.map(o => `${x(o.menit).toFixed(1)},${y(o.harga).toFixed(1)}`).join(' ') : '',
    lebar: c.lebar.map(o => batang(o, mL, Math.max(2, 30 / span * lebarX - 2))),
    tipis: c.tipis.map(o => batang(o, mT, Math.max(1.2, lebarX / span * 0.7))),
    lo, hi, mulai: jamMenit(c.m0), tengah: jamMenit(jamTengah), xTengah: x(jamTengah), akhir: jamMenit(c.m1), sumberHarga: c.sumberHarga,
    adaLebar: c.lebar.length > 0, adaTipis: c.tipis.length > 0,
  }
})
</script>

<template>
  <div class="tf">
    <div class="tab" role="tablist" aria-label="Trade flow">
      <button type="button" role="tab" :aria-selected="String(tab === 'chart')" :class="{ on: tab === 'chart' }" @click="tab = 'chart'">Chart</button>
      <button type="button" role="tab" :aria-selected="String(tab === 'price')" :class="{ on: tab === 'price' }" @click="tab = 'price'">Price</button>
    </div>

    <template v-if="tab === 'chart'">
      <svg v-if="g" :viewBox="`0 0 ${W} ${H + 18}`" class="gr" role="img" aria-label="Harga dan nilai bersih per menit">
        <line :x1="PAD" :x2="W - KANAN" :y1="H / 2" :y2="H / 2" class="nol" />
        <rect v-for="(r, i) in g.lebar" :key="'l' + i" :x="r.x" :y="r.y" :width="r.w" :height="Math.max(0.8, r.h)" :class="['lebar', r.naik ? 'nb' : 'ns']" />
        <rect v-for="(r, i) in g.tipis" :key="'t' + i" :x="r.x" :y="r.y" :width="r.w" :height="Math.max(0.8, r.h)" :class="r.naik ? 'nb' : 'ns'" />
        <polyline v-if="g.garis" :points="g.garis" class="harga" />
        <text :x="W - 2" y="12" class="ax">{{ g.hi.toLocaleString('id-ID') }}</text>
        <text :x="W - 2" :y="H - 2" class="ax">{{ g.lo.toLocaleString('id-ID') }}</text>
        <text :x="PAD" :y="H + 14" class="ax kiri">{{ g.mulai }}</text>
        <text :x="g.xTengah" :y="H + 14" class="ax tengah">{{ g.tengah }}</text>
        <text :x="W - KANAN" :y="H + 14" class="ax">{{ g.akhir }}</text>
      </svg>
      <p v-if="g" class="ket"><span class="dot harga"></span>Harga{{ g.sumberHarga === 'stockbit' ? ' per menit (Stockbit)' : ' (transaksi terkumpul)' }}
        <span class="dot nb"></span>Net Buy <span class="dot ns"></span>Net Sell (lot)<template v-if="g.adaLebar">; batang lebar = per 30 menit seharian</template><template v-if="g.adaTipis">, batang tipis = per menit dari transaksi yang terkumpul</template>.</p>
      <p v-else class="ket">Data grafik belum tersedia.</p>
    </template>

    <template v-else>
      <table v-if="tb?.harga?.length" class="tp">
        <thead><tr><th>S.Freq</th><th>S.Lot</th><th>Price</th><th>B.Lot</th><th>B.Freq</th></tr></thead>
        <tbody>
          <tr v-for="x in tb.harga" :key="x.harga" :class="{ dihajar: tb.dominanHaki.includes(x.harga) }">
            <td class="f">{{ x.frekHaki ? lot(x.frekHaki) : '-' }}</td>
            <td class="l s"><i :style="{ width: x.lotHaki / maksTb * 100 + '%' }"></i><span>{{ x.lotHaki ? lot(x.lotHaki) : '-' }}</span></td>
            <td class="h" :class="warnaHarga(x.harga, prev)">{{ x.harga.toLocaleString('id-ID') }}</td>
            <td class="l b"><i :style="{ width: x.lotHaka / maksTb * 100 + '%' }"></i><span>{{ x.lotHaka ? lot(x.lotHaka) : '-' }}</span></td>
            <td class="f">{{ x.frekHaka ? lot(x.frekHaka) : '-' }}</td>
          </tr>
        </tbody>
        <tfoot><tr><td class="f">{{ lot(jml('frekHaki')) }}</td><td class="l">{{ lot(tb.lotHaki) }}</td><td class="h">Total</td><td class="l">{{ lot(tb.lotHaka) }}</td><td class="f">{{ lot(jml('frekHaka')) }}</td></tr></tfoot>
      </table>
      <p v-else class="ket">Trade book belum tersedia.</p>
    </template>

    <div v-if="tb?.harga?.length" class="gauge" :title="'Posisi ' + pos">
      <span class="skala"><i :style="{ left: pos + '%' }"></i></span>
      <span class="ujung"><span>Net Dist</span><span>Net Acc</span></span>
    </div>
    <div class="baca">
      <p class="lbl">Cara membaca</p>
      <ul class="cara">
        <li><b>B (HAKA)</b>: lot yang dibeli dengan menyambar offer, pembeli tidak sabar. <b>S (HAKI)</b>: lot yang dijual dengan menghajar bid, penjual tidak sabar.</li>
        <li>Ini transaksi yang sudah terjadi hari ini, bukan antrean, jadi tidak bisa ditarik. Penunjuk Net Dist–Net Acc bergeser ke kanan bila HAKA lebih besar.</li>
        <li>HAKA dominan saat harga naik = kenaikan didorong pembeli. HAKI dominan di harga bawah = penjual rela melepas murah. Bila HAKA besar tetapi harga tidak naik, ada penjual besar yang menampung di offer.</li>
      </ul>
      <template v-if="tb?.harga?.length">
        <p class="lbl">Saat ini</p>
        <ul class="kini"><li v-for="(x, i) in bacaTradebook(tb)" :key="i">{{ x }}</li></ul>
      </template>
    </div>
  </div>
</template>

<style scoped>
.tf{display:grid;gap:8px}
.tab{display:flex;gap:6px}
.tab button{border:1px solid var(--rule);background:var(--sheet);color:var(--ink-2);border-radius:14px;padding:3px 14px;cursor:pointer;font:600 12px var(--f-body)}
.tab button.on{border-color:var(--accent);color:var(--accent);background:var(--accent-soft)}
.gr{width:100%;height:auto;display:block}
.nol{stroke:var(--rule);stroke-width:1}
.harga{fill:none;stroke:var(--viz-a);stroke-width:1.6}
.nb{fill:var(--good)}.ns{fill:var(--strong)}
.ax{font:9.5px var(--f-data);fill:var(--ink-2);text-anchor:end}.ax.kiri{text-anchor:start}.ax.tengah{text-anchor:middle}
.lebar{opacity:.35}
.ket,.cara{margin:0;font-size:11.5px;color:var(--ink-2)}
.dot{display:inline-block;width:8px;height:8px;border-radius:2px;margin:0 3px 0 6px;vertical-align:middle}
.dot.harga{background:var(--viz-a)}.dot.nb{background:var(--good)}.dot.ns{background:var(--strong)}
.tp{border-collapse:collapse;width:100%;font:12.5px var(--f-data)}
.tp th{font:700 11px var(--f-body);color:var(--ink-2);padding:3px 4px;border-bottom:1px solid var(--rule);text-align:center}
.tp td{padding:3px 4px;border-bottom:1px solid var(--rule-2);text-align:right;position:relative}
.tp td.h{text-align:center;font-weight:700}
.tp td.f{text-align:center;color:var(--viz-a)}
.tp td.l i{position:absolute;top:2px;bottom:2px;opacity:.25}
.tp td.l span{position:relative}
.tp td.s i{right:0;background:var(--strong)}.tp td.s span{color:var(--strong)}
.tp td.b{text-align:left}.tp td.b i{left:0;background:var(--good)}.tp td.b span{color:var(--good)}
.tp tr.dihajar td.h{text-decoration:underline}
.tp tfoot td{font-weight:700;border-top:1px solid var(--rule);border-bottom:0}
.naik{color:var(--good)}.turun{color:var(--strong)}.sama{color:var(--warn)}
.gauge{display:grid;gap:2px}
.skala{position:relative;display:block;height:8px;border-radius:4px;background:linear-gradient(90deg,var(--strong),var(--warn),var(--good))}
.skala i{position:absolute;top:-3px;width:4px;height:14px;margin-left:-2px;border-radius:2px;background:var(--viz-a)}
.ujung{display:flex;justify-content:space-between;font-size:11px;color:var(--ink-2)}
.baca{border-top:1px dashed var(--rule-2);padding-top:6px}
.baca .lbl{margin:6px 0 2px;font-size:11px;font-weight:700;color:var(--ink-2);letter-spacing:.04em;text-transform:uppercase}
.baca ul{margin:0;padding-left:16px;font-size:12.5px;line-height:1.5;display:grid;gap:3px}
.baca .cara{color:var(--ink-2)}.baca .cara b{color:var(--ink)}
</style>
