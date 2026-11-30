<script setup>
// Arus dana di halaman Running Trade: big money vs ritel (nilai HAKA, HAKI, bersih), delta kumulatif (CVD) dibanding
// harga per menit, dan penyerapan antrean terbaik. Dihitung server (website/algotrade.py arus).
import { computed } from 'vue'
import { barisArus, jamMenit, kelasArus, ringkas } from '../lib/runningTrade.js'

const props = defineProps({ arus: { type: Object, default: null }, dipantau: { type: Boolean, default: false } })
const baris = computed(() => barisArus(props.arus?.bigMoney))
const rpS = v => (v < 0 ? '−' : '') + 'Rp' + ringkas(Math.abs(v || 0))

// Grafik kecil: garis harga (sumbu kanan) dan garis delta kumulatif (sumbu kiri, garis nol putus-putus).
const W = 300, H = 90, P = 6
const g = computed(() => {
  const s = props.arus?.cvd?.seri || []
  if (s.length < 2) return null
  const m0 = s[0].menit, m1 = s[s.length - 1].menit
  const x = m => P + (m - m0) / Math.max(1, m1 - m0) * (W - 2 * P)
  const adaHarga = s.every(o => o.harga != null)
  const hs = adaHarga ? s.map(o => o.harga) : [0], hl = Math.min(...hs), hh = Math.max(...hs)
  const cs = s.map(o => o.cvd), cl = Math.min(0, ...cs), ch = Math.max(0, ...cs)
  const yh = v => hh === hl ? H / 2 : P + (hh - v) / (hh - hl) * (H - 2 * P)
  const yc = v => ch === cl ? H / 2 : P + (ch - v) / (ch - cl) * (H - 2 * P)
  return { harga: adaHarga ? s.map(o => `${x(o.menit).toFixed(1)},${yh(o.harga).toFixed(1)}`).join(' ') : '',
    cvd: s.map(o => `${x(o.menit).toFixed(1)},${yc(o.cvd).toFixed(1)}`).join(' '),
    nol: yc(0), mulai: jamMenit(m0), akhir: jamMenit(m1), akhirCvd: cs[cs.length - 1] }
})
</script>

<template>
  <div v-if="arus" class="ar">
    <p class="kepala"><span class="lbl">Arus dana</span> <span class="tag" :class="kelasArus(arus.label)">{{ arus.label }}</span></p>
    <ul v-if="arus.tanda.length" class="tanda"><li v-for="(x, i) in arus.tanda" :key="i">{{ x }}</li></ul>

    <table v-if="baris.length" class="bm">
      <thead><tr><th></th><th>HAKA</th><th>HAKI</th><th>Bersih</th></tr></thead>
      <tbody>
        <tr v-for="r in baris" :key="r.nama">
          <td><b>{{ r.nama }}</b><small>{{ r.ket }}</small></td>
          <td class="up">{{ rpS(r.haka) }}</td><td class="dn">{{ rpS(r.haki) }}</td>
          <td :class="r.net >= 0 ? 'up' : 'dn'"><b>{{ rpS(r.net) }}</b></td>
        </tr>
      </tbody>
    </table>

    <template v-if="g">
      <svg :viewBox="`0 0 ${W} ${H + 14}`" class="gr" role="img" aria-label="Harga dan delta kumulatif per menit">
        <line :x1="P" :x2="W - P" :y1="g.nol" :y2="g.nol" class="nol" />
        <polyline :points="g.cvd" class="cvd" />
        <polyline v-if="g.harga" :points="g.harga" class="harga" />
        <text :x="P" :y="H + 11" class="ax kiri">{{ g.mulai }}</text><text :x="W - P" :y="H + 11" class="ax">{{ g.akhir }}</text>
      </svg>
      <p class="ket"><span class="dot harga"></span>Harga <span class="dot cvd"></span>Delta kumulatif (HAKA − HAKI, lot): {{ g.akhirCvd >= 0 ? '+' : '' }}{{ Math.round(g.akhirCvd).toLocaleString('id-ID') }}
        · {{ arus.cvd.sumber === 'seharian' ? 'seharian per menit (trade flow Stockbit)' : 'dari transaksi yang terkumpul' }}</p>
    </template>

    <p class="small">Penyerapan:
      <template v-if="dipantau"><b class="up">{{ arus.serapBid }}</b> bid diserap · <b class="dn">{{ arus.serapOffer }}</b> offer diisi ulang</template>
      <span v-else class="muted">perlu rekaman order book; tambahkan saham ke daftar pantau.</span></p>

    <div class="baca">
      <p class="lbl2">Cara membaca</p>
      <ul class="cara">
        <li><b>Big money vs ritel</b>: transaksi ≥ Rp100 juta dipisah dari yang kecil. Big money net beli saat ritel net jual = akumulasi; sebaliknya distribusi. Pada saham sepi dipakai 10% transaksi terbesar, sehingga kesimpulannya hanya "cenderung".</li>
        <li><b>Delta kumulatif</b>: total lot HAKA dikurangi HAKI sejak pembukaan. Delta seharian minimal 5% dari volume ikut menentukan label (positif = HAKA lebih banyak). Harga naik tetapi garis delta turun = kenaikan tanpa pembeli agresif; harga turun tetapi delta naik = penurunan ditampung.</li>
        <li><b>Penyerapan</b>: antrean terbaik dihajar tetapi terisi lagi dan harga tidak bergeser. Di bid = pembeli besar menampung; di offer = penjual besar membagi barang.</li>
      </ul>
    </div>
  </div>
</template>

<style scoped>
.ar{display:grid;gap:6px;border-top:1px dashed var(--rule);padding-top:8px;margin-top:6px}
.kepala{display:flex;gap:8px;align-items:center;margin:0}
.lbl{font-size:12px;font-weight:700;color:var(--ink-2)}
.tanda{margin:0;padding-left:16px;font-size:13px;line-height:1.5;display:grid;gap:2px}
.bm{border-collapse:collapse;width:100%;font-size:12.5px}
.bm th{font-size:11px;color:var(--ink-2);text-align:right;padding:2px 4px;border-bottom:1px solid var(--rule)}
.bm td{padding:3px 4px;border-bottom:1px solid var(--rule-2);text-align:right;font-family:var(--f-data);white-space:nowrap}
.bm td:first-child{text-align:left;font-family:var(--f-body)}
.bm small{display:block;font-size:10.5px;color:var(--ink-2)}
.up{color:var(--good)}.dn{color:var(--strong)}.muted{color:var(--ink-2)}
.gr{width:100%;height:auto;display:block}
.nol{stroke:var(--rule);stroke-dasharray:3 3}
.harga{fill:none;stroke:var(--viz-a);stroke-width:1.5}
.cvd{fill:none;stroke:var(--warn);stroke-width:1.5}
.ax{font:9.5px var(--f-data);fill:var(--ink-2);text-anchor:end}.ax.kiri{text-anchor:start}
.ket,.small{margin:0;font-size:12px}
.ket{color:var(--ink-2)}
.dot{display:inline-block;width:8px;height:8px;border-radius:2px;margin:0 3px 0 6px;vertical-align:middle}
.dot.harga{background:var(--viz-a)}.dot.cvd{background:var(--warn)}
.baca{border-top:1px dashed var(--rule-2);padding-top:6px}
.lbl2{margin:0 0 2px;font-size:11px;font-weight:700;color:var(--ink-2);letter-spacing:.04em;text-transform:uppercase}
.cara{margin:0;padding-left:16px;font-size:12px;line-height:1.5;display:grid;gap:3px;color:var(--ink-2)}
.cara b{color:var(--ink)}
</style>
