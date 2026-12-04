<script setup>
// Pemburu Spike (tab Rekomendasi): saham Rp50–1.000 yang sering naik ≥10%/ARA, dikelompokkan per tanda
// (/api/spike, website/spike.py). Klik baris untuk riwayat fase naik/turun beserta broker pembeli dan penjual tiap
// fase, broker penggerak, sifat 10 hari terakhir, siklus spike, dan bulan yang biasanya naik.
import { computed, onMounted, ref } from 'vue'
import { api } from '../api.js'
import AnalisaSpike from './AnalisaSpike.vue'
import { BULAN, KELOMPOK, bacaan, bandarRitel, kelompokkan, netRp, rpRingkas, statKelompok, titikFase } from '../lib/pemburuSpike.js'

const data = ref(null), loading = ref(false), err = ref('')
const kel = ref('masuk'), q = ref(''), buka = ref('')

onMounted(async () => {
  loading.value = true
  try {
    data.value = await api.get('/api/spike')
    // Kelompok bawaan: yang pertama berisi (urutan KELOMPOK = urutan prioritas).
    const g = kelompokkan(data.value.rows)
    kel.value = KELOMPOK.find(x => g[x.k].length)?.k || 'semua'
  } catch (e) { err.value = e.message || 'Gagal memuat Pemburu Spike.' }
  finally { loading.value = false }
})

const grup = computed(() => kelompokkan(data.value?.rows))
const gAktif = computed(() => KELOMPOK.find(x => x.k === kel.value))
const stat = computed(() => statKelompok(gAktif.value, data.value?.uji, data.value?.rapor))
const tampil = computed(() => {
  const s = q.value.trim().toUpperCase()
  const src = s ? data.value?.rows || [] : grup.value[kel.value] || []
  return src.filter(x => !s || x.t.includes(s) || (x.nama || '').toUpperCase().includes(s))
})
const opsi = computed(() => ({ uji: data.value?.uji || {}, jenisBroker: data.value?.jenisBroker || {} }))

const n1 = v => v == null ? '–' : Number(v).toLocaleString('id-ID', { maximumFractionDigits: 1 })
const rp = v => v == null ? '–' : Number(v).toLocaleString('id-ID', { maximumFractionDigits: v < 200 ? 1 : 0 })
const tgl = s => s ? new Date(s + 'T00:00:00').toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: '2-digit' }) : ''
const KAT = { lari: ['Sudah lari', 't-strong'], breakout: ['Breakout', 't-good'], calon: ['Calon breakout', 't-calm'], tidur: ['Tidur', 't-calm'] }
const TANDA = { masuk: ['masuk', 'up'], keluar: ['keluar', 'down'], pendamping: ['pendamping masuk', ''], diam: ['belum', 'muted'] }
const SIFAT = { akumulasi: 'up', distribusi: 'down', campur: 'muted', seimbang: 'muted' }
const BACA = { akumulasi: 'bandar beli', distribusi: 'bandar jual ke ritel', seimbang: 'seimbang' }
const fbOf = (x, f) => x.faseBroker?.find(z => z.dari === f.dari && z.ke === f.ke)
// Baris tabel fase (terbaru dulu): tiap fase, 10 hari sebelum fase naik (bila ada), lalu 10 hari terakhir.
function barisFase(x) {
  const out = []
  if (x.kini) out.push({ k: 'kini', rk: x.kini })
  for (const f of [...(x.fase || [])].reverse()) {
    const fb = fbOf(x, f)
    out.push({ k: 'fase', f, rk: fb?.broker || null })
    if (fb?.pra) out.push({ k: 'pra', f, rk: fb.pra, dari: fb.praDari, ke: fb.praKe })
  }
  return out
}
const kelasB = (x, z) => ({ pg: z.b === x.penggerak?.kode, rt: jenisB(z.b) === 'ritel' })
const jenisB = k => data.value?.jenisBroker?.[k]
const garis = fase => {
  const p = titikFase(fase)
  return p.map(z => `${(z.x * 300).toFixed(1)},${(56 - z.y * 48).toFixed(1)}`).join(' ')
}
const musimMaks = x => Math.max(1, ...(x.musim || []).map(m => Math.abs(m.median)))
</script>

<template>
  <section class="spk">
    <header>
      <p class="small ket">Saham Rp50–1.000 yang sering naik ≥10% atau ARA, disaring setiap malam dari candle harian setahun. Untuk 40 kandidat teratas dihitung broker pembeli dan penjual di tiap fase naik dan turun, broker penggerak (yang biasa memimpin beli saat naik), dan apakah penggerak itu sudah masuk lagi 10 hari terakhir. Angka peluang berasal dari uji balik, bukan janji.</p>
      <p v-if="data?.updated" class="small muted">Candle {{ tgl(data.tanggal) }} · dihitung {{ data.updated }} · {{ data.rows.length }} saham sering spike</p>
      <p v-if="data?.diag?.kosong" class="small warn-note" role="status">Data broker belum lengkap: {{ data.diag.isi }} rentang terisi, {{ data.diag.kosong }} kosong dari Stockbit{{ data.diag.dihentikan ? ', sisanya ditunda' : '' }}. Kemungkinan kuota harian broker summary habis; rentang yang kosong dicoba lagi malam berikutnya.</p>
    </header>

    <p v-if="loading" class="small muted">Memuat…</p>
    <p v-else-if="err" class="err" role="alert">{{ err }}</p>
    <p v-else-if="data?.kosong" class="small muted">Data Pemburu Spike belum dibuat. Penyaringan berjalan setiap malam setelah data Recovery.</p>
    <template v-else-if="data">
      <div class="seg" role="group" aria-label="Kelompok">
        <button v-for="g in KELOMPOK" :key="g.k" type="button" :aria-pressed="String(kel === g.k && !q)" :class="{ warn: g.k === 'lari' }"
          @click="kel = g.k; q = ''">{{ g.l }} <span class="cnt">{{ grup[g.k].length }}</span></button>
      </div>

      <div v-if="!q" class="info box">
        <p class="small">{{ gAktif.ket }}</p>
        <div class="angka">
          <div v-if="stat.uji" class="kartu">
            <span class="lbl">Uji balik 10 hari bursa</span>
            <span><b class="up">{{ n1(stat.uji.naik) }}%</b> naik ≥15% · <b class="down">{{ n1(stat.uji.turun) }}%</b> turun ≥10%</span>
            <span class="small muted">n={{ stat.uji.n.toLocaleString('id-ID') }} · acak: {{ n1(data.uji.acak.naik) }}% / {{ n1(data.uji.acak.turun) }}%</span>
          </div>
          <div class="kartu">
            <span class="lbl">Rapor sinyal di situs ini</span>
            <template v-if="stat.rapor">
              <span><b class="up">{{ n1(stat.rapor.pNaik) }}%</b> naik ≥15% · <b class="down">{{ n1(stat.rapor.pTurun) }}%</b> turun ≥10%</span>
              <span class="small muted">{{ stat.rapor.n }} sinyal yang sudah genap 10 hari bursa</span>
            </template>
            <span v-else class="small muted">Belum ada sinyal yang genap 10 hari bursa. Tiap malam sinyal dicatat lalu dinilai hasilnya.</span>
          </div>
        </div>
      </div>

      <div class="alat">
        <label for="spq" class="sr-only">Cari kode atau nama</label>
        <input id="spq" v-model="q" type="search" class="field" placeholder="Cari kode di semua kelompok">
        <span class="small muted" aria-live="polite">{{ tampil.length }} saham</span>
      </div>

      <div class="sheet box tblw">
        <table class="tbl">
          <thead><tr>
            <th>Kode</th><th class="num">Harga</th><th>Tanda</th>
            <th class="num" title="Hari naik ≥10% / ARA / naik saat IHSG turun, 120 hari bursa">Spike 120h</th>
            <th title="Jarak tengah antarepisode spike dan hari sejak episode terakhir (hari bursa)">Siklus</th>
            <th title="Broker yang biasa memimpin beli saat fase naik, dan posisinya 10 hari terakhir">Penggerak</th>
            <th title="Bandar (broker bukan ritel) lawan ritel, net 10 hari terakhir">Bandar vs ritel</th>
            <th class="num">Skor</th>
          </tr></thead>
          <tbody>
            <template v-for="x in tampil" :key="x.t">
              <tr class="baris" :class="{ on: buka === x.t }" :aria-expanded="String(buka === x.t)" tabindex="0"
                @click="buka = buka === x.t ? '' : x.t" @keydown.enter="buka = buka === x.t ? '' : x.t">
                <td>
                  <RouterLink class="ticker" :to="'/emiten/' + x.t" @click.stop>{{ x.t }}</RouterLink>
                  <span v-if="x.radar" class="tag t-calm">radar</span>
                  <span class="small muted nm">{{ x.nama }}</span>
                </td>
                <td class="num">{{ rp(x.harga) }}<span class="small" :class="x.r1 > 0 ? 'up' : x.r1 < 0 ? 'down' : 'muted'"> {{ x.r1 > 0 ? '+' : '' }}{{ n1(x.r1) }}%</span></td>
                <td>
                  <span v-if="KAT[x.kategori]" class="tag" :class="KAT[x.kategori][1]">{{ KAT[x.kategori][0] }}</span>
                  <span v-if="x.ihsgMerah" class="tag t-good" title="Breakout saat IHSG turun">IHSG merah</span>
                </td>
                <td class="num small">{{ x.n10 }} / {{ x.ara }} / {{ x.melawan }}</td>
                <td class="small">{{ x.siklus?.medianJarak ? `${x.siklus.medianJarak}h · ${x.siklus.sejak}h lalu` : '–' }}</td>
                <td class="small">
                  <template v-if="x.penggerak"><b>{{ x.penggerak.kode }}</b>
                    <span v-if="x.tanda" :class="TANDA[x.tanda.status][1]"> {{ TANDA[x.tanda.status][0] }}</span></template>
                  <span v-else class="muted">{{ x.faseBroker ? 'belum ada fase naik' : '–' }}</span>
                </td>
                <td class="small"><template v-if="bandarRitel(x.kini)"><span :class="SIFAT[bandarRitel(x.kini).baca]">{{ BACA[bandarRitel(x.kini).baca] }}</span>
                  <span class="muted br">B {{ netRp(x.kini.bandarNet) }} · R {{ netRp(x.kini.ritelNet) }}</span></template><span v-else class="muted">–</span></td>
                <td class="num"><b>{{ x.skor }}</b></td>
              </tr>
              <tr v-if="buka === x.t" class="detail">
                <td colspan="8">
                  <div class="det">
                    <ul class="baca">
                      <li v-for="(b, i) in bacaan(x, opsi)" :key="i" :class="'n-' + b.nada">{{ b.teks }}</li>
                      <li v-if="!bacaan(x, opsi).length" class="muted">Belum ada tanda khusus; saham masuk daftar karena sering naik ≥10%.</li>
                    </ul>

                    <AnalisaSpike :ticker="x.t" />

                    <div v-if="x.fase?.length" class="blok">
                      <h4>Fase naik dan turun setahun (gerak ≥20%)</h4>
                      <svg class="garis" viewBox="0 0 300 60" preserveAspectRatio="none" role="img" :aria-label="'Garis fase harga ' + x.t">
                        <polyline :points="garis(x.fase)" fill="none" />
                      </svg>
                      <table class="fase">
                        <thead><tr><th>Fase</th><th>Tanggal</th><th class="num">Ubah</th><th>Bandar / ritel</th><th>Pembeli teratas</th><th>Penjual teratas</th></tr></thead>
                        <tbody>
                          <tr v-for="(r, i) in barisFase(x)" :key="i" :class="r.k">
                            <template v-if="r.k === 'kini'"><td><b>10 hari</b></td><td class="small muted">terakhir</td><td></td></template>
                            <template v-else-if="r.k === 'pra'"><td class="small muted">↳ 10 hari sebelum naik</td><td class="small muted">{{ tgl(r.dari) }} – {{ tgl(r.ke) }}</td><td></td></template>
                            <template v-else>
                              <td><span :class="r.f.jenis === 'naik' ? 'up' : 'down'">{{ r.f.jenis === 'naik' ? '▲ naik' : '▼ turun' }}</span><span v-if="r.f.berjalan" class="small muted"> berjalan</span></td>
                              <td class="small">{{ tgl(r.f.dari) }} – {{ tgl(r.f.ke) }} <span class="muted">({{ r.f.hari }}h)</span></td>
                              <td class="num" :class="r.f.pct > 0 ? 'up' : 'down'">{{ r.f.pct > 0 ? '+' : '' }}{{ n1(r.f.pct) }}%<span class="small muted"> {{ rp(r.f.c0) }}→{{ rp(r.f.c1) }}</span></td>
                            </template>
                            <template v-if="r.rk">
                              <td class="small"><template v-if="bandarRitel(r.rk)"><span :class="SIFAT[bandarRitel(r.rk).baca]">{{ BACA[bandarRitel(r.rk).baca] }}</span>
                                <span class="muted br">B {{ netRp(r.rk.bandarNet) }} · R {{ netRp(r.rk.ritelNet) }}</span></template></td>
                              <td class="small"><span v-for="z in r.rk.beli.slice(0, 3)" :key="z.b" class="bk" :class="kelasB(x, z)" :title="z.avg ? 'rata-rata Rp' + rp(z.avg) : ''">{{ z.b }} {{ rpRingkas(z.val) }}</span></td>
                              <td class="small"><span v-for="z in r.rk.jual.slice(0, 3)" :key="z.b" class="bk" :class="kelasB(x, z)" :title="z.avg ? 'rata-rata Rp' + rp(z.avg) : ''">{{ z.b }} {{ rpRingkas(z.val) }}</span></td>
                            </template>
                            <td v-else colspan="3" class="small muted">{{ r.f.berjalan && x.kini ? 'lihat baris 10 hari terakhir' : x.faseBroker ? 'tidak diambil (hanya 3 fase naik dan 2 fase turun terakhir)' : 'broker hanya untuk 40 kandidat teratas' }}</td>
                          </tr>
                        </tbody>
                      </table>
                      <p class="small muted">B = net bandar (semua broker bukan ritel), R = net broker ritel (YP, XL, XC, PD, KK). "Bandar beli" = bandar net beli ≥15% nilai beli, ritel yang melepas; "bandar jual ke ritel" = kebalikannya. Tebal = broker penggerak, miring = broker ritel. Nilai = net beli/jual pasar reguler.</p>
                    </div>

                    <div class="dua">
                      <div v-if="x.siklus?.episode?.length" class="blok">
                        <h4>Episode naik ≥10% terakhir</h4>
                        <ul class="ep small">
                          <li v-for="e in [...x.siklus.episode].reverse()" :key="e.mulai">{{ tgl(e.mulai) }}<template v-if="e.akhir !== e.mulai"> – {{ tgl(e.akhir) }}</template>:
                            <b class="up">+{{ n1(e.pct) }}%</b> <span class="muted">{{ e.hari }} hari spike{{ e.ara ? `, ${e.ara} ARA` : '' }}</span></li>
                        </ul>
                      </div>
                      <div v-if="x.musim?.length" class="blok">
                        <h4>Musim: median return per bulan</h4>
                        <div class="musim" role="img" :aria-label="'Median return bulanan ' + x.t">
                          <div v-for="m in x.musim" :key="m.bulan" class="mb" :title="`${BULAN[m.bulan - 1]}: naik ${m.prob}% dari ${m.n} tahun, median ${n1(m.median)}%`">
                            <i :class="m.median >= 0 ? 'pos' : 'neg'" :style="{ height: Math.abs(m.median) / musimMaks(x) * 100 + '%' }"></i>
                            <span>{{ BULAN[m.bulan - 1][0] }}</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </td>
              </tr>
            </template>
            <tr v-if="!tampil.length"><td colspan="8" class="muted empty">Tidak ada saham di kelompok ini hari ini.</td></tr>
          </tbody>
        </table>
      </div>
      <p class="small muted">Fase dihitung dengan zigzag harga penutupan: arah berbalik setelah bergerak ≥20% dari puncak atau dasar. Skor hanya untuk urutan (kategori, frekuensi spike, tanda penggerak, sifat 10 hari). Uji balik memakai 201 saham ≤Rp1.000 selama setahun; sinyal broker belum bisa diuji balik, karena itu dinilai maju di rapor.</p>
    </template>
  </section>
</template>

<style scoped>
.spk{display:grid;gap:12px}
.small{font-size:12px}.muted{color:var(--ink-2)}.err{color:var(--strong)}
.up{color:var(--good)}.down{color:var(--strong)}
.ket{margin:4px 0 2px;max-width:860px}
.warn-note{color:var(--warn);margin:2px 0 0}
header p{margin:0}
.seg{display:flex;flex-wrap:wrap;gap:4px}
.seg button{border:1px solid var(--rule);background:var(--sheet);color:var(--ink-2);border-radius:16px;padding:4px 12px;cursor:pointer;font:600 12.5px var(--f-body)}
.seg button[aria-pressed="true"]{background:var(--accent);color:var(--accent-ink);border-color:var(--accent)}
.seg button.warn[aria-pressed="true"]{background:var(--strong);border-color:var(--strong)}
.cnt{font-family:var(--f-data);opacity:.75;margin-left:2px}
.info{padding:10px 12px;display:grid;gap:8px}
.info p{margin:0}
.angka{display:flex;flex-wrap:wrap;gap:10px}
.kartu{display:grid;gap:2px;border:1px solid var(--rule-2);border-radius:8px;padding:8px 10px;min-width:240px;font-size:13px}
.lbl{font-size:11px;color:var(--ink-2);text-transform:uppercase;letter-spacing:.04em}
.alat{display:flex;flex-wrap:wrap;gap:10px;align-items:center}
.field{min-width:220px}
.tblw{overflow-x:auto}
.tbl{width:100%;border-collapse:collapse;font-size:13px}
.tbl th{text-align:left;font-size:12px;color:var(--ink-2);padding:8px;border-bottom:1px solid var(--rule);white-space:nowrap}
.tbl td{padding:7px 8px;border-bottom:1px solid var(--rule-2);vertical-align:top}
.num{text-align:right;font-family:var(--f-data)}
th.num{text-align:right}
.baris{cursor:pointer}
.baris:hover,.baris.on{background:var(--accent-soft)}
.baris:focus-visible{outline:2px solid var(--accent);outline-offset:-2px}
.nm{display:block;max-width:190px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.detail td{background:var(--sheet);padding:12px 14px 16px}
.det{display:grid;gap:14px}
.baca{margin:0;padding-left:18px;display:grid;gap:4px;max-width:900px}
.n-baik::marker{color:var(--good)}.n-waspada::marker{color:var(--strong)}
.n-waspada{color:var(--strong)}
h4{margin:0 0 6px;font-size:12.5px}
.garis{width:100%;max-width:520px;height:60px;display:block;margin-bottom:6px}
.garis polyline{stroke:var(--accent);stroke-width:2;vector-effect:non-scaling-stroke}
.fase{border-collapse:collapse;font-size:12.5px;width:100%;max-width:900px}
.fase th{text-align:left;font-size:11.5px;color:var(--ink-2);padding:4px 6px;border-bottom:1px solid var(--rule)}
.fase td{padding:4px 6px;border-bottom:1px solid var(--rule-2);vertical-align:top}
.fase .kini td{background:var(--accent-soft)}
.fase .pra td{border-bottom-style:dashed}
.br{display:block;font-family:var(--f-data);font-size:11px;white-space:nowrap}
.bk{display:inline-block;margin:0 8px 2px 0;white-space:nowrap;font-family:var(--f-data)}
.bk.pg{font-weight:700;color:var(--accent)}
.bk.rt{font-style:italic}
.dua{display:flex;flex-wrap:wrap;gap:24px}
.ep{margin:0;padding-left:16px;display:grid;gap:2px}
.musim{display:flex;gap:4px;align-items:flex-end;height:70px}
.mb{display:flex;flex-direction:column;justify-content:flex-end;align-items:center;width:16px;height:100%;font-size:10px;color:var(--ink-2)}
.mb i{display:block;width:10px;min-height:2px;border-radius:2px}
.mb i.pos{background:var(--good)}.mb i.neg{background:var(--strong)}
.empty{text-align:center;padding:18px}
</style>
