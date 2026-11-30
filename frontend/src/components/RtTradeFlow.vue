<script setup>
// Trade flow gaya Stockbit. Grafik: harga per menit (garis) dan nilai bersih HAKA - HAKI per menit (batang hijau/merah)
// dari transaksi yang terkumpul hari ini. Per harga: S.Freq | S.Lot | Price | B.Lot | B.Freq dari trade book Stockbit,
// dengan penunjuk Net Dist - Net Acc (porsi lot HAKA vs HAKI).
import { computed, ref } from 'vue'
import { alurPerMenit, bacaTradebook, jamMenit, lot, posisiAkum, ringkas, warnaHarga } from '../lib/runningTrade.js'

const props = defineProps({ tb: { type: Object, default: null }, transaksi: { type: Array, default: () => [] }, prev: { type: Number, default: null } })
const tab = ref('chart')
const alur = computed(() => alurPerMenit(props.transaksi))
const pos = computed(() => posisiAkum(props.tb))
const maksTb = computed(() => Math.max(1, ...(props.tb?.harga || []).map(x => Math.max(x.lotHaka, x.lotHaki))))
const jml = k => (props.tb?.harga || []).reduce((t, x) => t + (x[k] || 0), 0)

// Skala grafik: lebar 320, tinggi 150; batang di sekitar garis nol tengah, harga di sumbu kanan.
const W = 320, H = 150, PAD = 8
const g = computed(() => {
  const a = alur.value
  if (a.length < 2) return null
  const m0 = a[0].menit, m1 = a[a.length - 1].menit
  const x = m => PAD + (m - m0) / Math.max(1, m1 - m0) * (W - 2 * PAD - 30)
  const hs = a.map(o => o.harga), lo = Math.min(...hs), hi = Math.max(...hs)
  const y = h => hi === lo ? H / 2 : PAD + (hi - h) / (hi - lo) * (H - 2 * PAD)
  const maksNet = Math.max(1, ...a.map(o => Math.abs(o.net)))
  const lebar = Math.max(1.5, (W - 2 * PAD - 30) / Math.max(1, m1 - m0) * 0.7)
  return {
    garis: a.map(o => `${x(o.menit).toFixed(1)},${y(o.harga).toFixed(1)}`).join(' '),
    batang: a.filter(o => o.net).map(o => ({ x: x(o.menit) - lebar / 2, w: lebar, naik: o.net > 0,
      y: o.net > 0 ? H / 2 - Math.abs(o.net) / maksNet * (H / 2 - PAD) : H / 2, h: Math.abs(o.net) / maksNet * (H / 2 - PAD) })),
    lo, hi, mulai: jamMenit(m0), akhir: jamMenit(m1), maksNet,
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
        <line :x1="PAD" :x2="W - 30" :y1="H / 2" :y2="H / 2" class="nol" />
        <rect v-for="(r, i) in g.batang" :key="i" :x="r.x" :y="r.y" :width="r.w" :height="Math.max(0.8, r.h)" :class="r.naik ? 'nb' : 'ns'" />
        <polyline :points="g.garis" class="harga" />
        <text :x="W - 2" y="12" class="ax">{{ g.hi.toLocaleString('id-ID') }}</text>
        <text :x="W - 2" :y="H - 2" class="ax">{{ g.lo.toLocaleString('id-ID') }}</text>
        <text :x="PAD" :y="H + 14" class="ax kiri">{{ g.mulai }}</text>
        <text :x="W - 30" :y="H + 14" class="ax">{{ g.akhir }}</text>
      </svg>
      <p v-if="g" class="ket"><span class="dot harga"></span>Harga <span class="dot nb"></span>Net Buy <span class="dot ns"></span>Net Sell · batang tertinggi Rp{{ ringkas(g.maksNet) }}; dari transaksi yang terkumpul sejak {{ g.mulai }}</p>
      <p v-else class="ket">Grafik muncul setelah transaksi terkumpul lebih dari satu menit. Saham di daftar pantau terkumpul tiap 25 detik.</p>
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
.ax{font:9.5px var(--f-data);fill:var(--ink-2);text-anchor:end}.ax.kiri{text-anchor:start}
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
