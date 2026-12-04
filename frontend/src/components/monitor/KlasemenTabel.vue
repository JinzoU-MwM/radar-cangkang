<script setup>
// Tampilan Klasemen di Monitor (bawaan): emiten diurutkan seperti klasemen liga (lib/klasemen.js). Podium tiga
// teratas, strip tahap yang bisa diklik untuk menyaring, dan baris yang bisa dibuka untuk rincian skor serta
// linimasa CA. Panah posisi dibandingkan dengan hari kunjungan sebelumnya (disimpan di browser).
import { computed, nextTick, ref, watch } from 'vue'
import { store, pandanganOf } from '../../store.js'
import { susunKlasemen, perbaruiJejak, URUTAN } from '../../lib/klasemen.js'
import { STATUS_LABEL, STAGES, fmtDate } from '../../lib/domain.js'
import StageTrack from '../StageTrack.vue'
import LinimasaCa from '../LinimasaCa.vue'

const props = defineProps({ items: { type: Array, required: true } })
const LS = 'radar-cangkang.klasemen'
const LS_URUT = 'radar-cangkang.klasemenUrut'
const baca = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d } catch { return d } }
const urut = ref(URUTAN[baca(LS_URUT, 'potensi')] ? baca(LS_URUT, 'potensi') : 'potensi')
watch(urut, v => { try { localStorage.setItem(LS_URUT, JSON.stringify(v)) } catch {} })
const tahap = ref('')              // saring satu tahap dari strip
const tingkat = ref('')            // saring tingkat skor potensi: tinggi/sedang/rendah
const buka = ref('')               // kode yang rinciannya terbuka

// Jejak dibaca sekali per pemuatan halaman: posisi hari kunjungan sebelumnya sebagai pembanding.
const jejak = baca(LS, null)
const semua = computed(() => susunKlasemen(props.items, {
  ctx: { aset: store.aset, verified: store.verified }, updates: store.updates, urut: urut.value,
  sikapOf: t => pandanganOf(t)?.sikap, jejak: urut.value === 'potensi' ? perbaruiJejak(jejak, {}).prev : {},
}))
const rows = computed(() => semua.value.filter(r => (!tahap.value || r.stage === tahap.value) && (!tingkat.value || r.potensi.tingkat === tingkat.value)))
const podium = computed(() => tahap.value || tingkat.value ? [] : semua.value.slice(0, 3))
const TINGKAT = [['tinggi', 'Potensi tinggi'], ['sedang', 'Sedang'], ['rendah', 'Rendah']]
const nTingkat = k => semua.value.filter(r => r.potensi.tingkat === k).length
// Simpan posisi hari ini hanya dari urutan skor atas daftar yang hampir penuh (filter tidak merusak pembanding).
watch(semua, r => {
  if (urut.value !== 'potensi' || !r.length || r.length < store.items.length * 0.5) return
  try { localStorage.setItem(LS, JSON.stringify(perbaruiJejak(jejak, Object.fromEntries(r.map(x => [x.t, x.pos]))))) } catch {}
}, { immediate: true })

const strip = computed(() => STAGES.map(s => ({ ...s, n: semua.value.filter(r => r.stage === s.id).length })).filter(s => s.n))
const STATUS_CLS = { strong: 't-strong', warn: 't-warn', calm: 't-calm' }
const TAG_W = { tinggi: 't-strong', sedang: 't-warn', rendah: 't-calm' }
const hariTxt = h => h === 0 ? 'hari ini' : h === 1 ? 'besok' : `${h} hari lagi`
function toggle(t) { buka.value = buka.value === t ? '' : t }
// Kartu podium membuka rincian di tabel lalu menggulir ke barisnya.
function dariPodium(t) {
  buka.value = t
  nextTick(() => document.getElementById('kls-' + t)?.scrollIntoView({ behavior: 'smooth', block: 'center' }))
}
const MEDALI = ['1', '2', '3']
</script>

<template>
  <section class="kls" aria-label="Klasemen emiten backdoor">
    <div class="atas">
      <div class="strip" role="group" aria-label="Saring tahap">
        <button type="button" :aria-pressed="String(!tahap)" @click="tahap = ''">Semua <b>{{ semua.length }}</b></button>
        <button v-for="s in strip" :key="s.id" type="button" :aria-pressed="String(tahap === s.id)" :title="s.hint"
          @click="tahap = tahap === s.id ? '' : s.id">{{ s.short || s.name }} <b>{{ s.n }}</b></button>
      </div>
      <div class="strip" role="group" aria-label="Saring tingkat potensi">
        <button v-for="[k, l] in TINGKAT" :key="k" type="button" :class="'tg-' + k" :aria-pressed="String(tingkat === k)"
          @click="tingkat = tingkat === k ? '' : k">{{ l }} <b>{{ nTingkat(k) }}</b></button>
      </div>
      <div class="seg" role="group" aria-label="Urutkan klasemen">
        <span class="lbl">Urutkan</span>
        <button v-for="(u, k) in URUTAN" :key="k" type="button" :aria-pressed="String(urut === k)" @click="urut = k">{{ u.label }}</button>
      </div>
    </div>

    <ol v-if="podium.length" class="podium" aria-label="Tiga teratas">
      <li v-for="(r, i) in podium" :key="r.t" :class="'p' + (i + 1)">
        <button type="button" class="kartu" :aria-expanded="String(buka === r.t)" @click="dariPodium(r.t)">
          <span class="medali">{{ MEDALI[i] }}</span>
          <span class="id"><b class="ticker">{{ r.t }}</b><span class="small muted nm">{{ r.nama }}</span></span>
          <span class="angka"><b>{{ r.potensi.skor }}</b><span class="small">potensi</span></span>
          <span class="thp"><StageTrack :item="r.item" /><span class="small muted">{{ r.est ? '±' : '' }}{{ r.pct }}% · {{ r.kini }}</span></span>
          <span class="nx small"><span class="lbl">Berikutnya</span>{{ r.berikut || 'Transaksi tuntas' }}</span>
          <span v-if="r.agenda" class="tag" :class="r.agenda.hari <= 7 ? 't-warn' : 't-calm'">{{ r.agenda.label }} · {{ hariTxt(r.agenda.hari) }}</span>
        </button>
      </li>
    </ol>

    <div class="sheet box">
      <table class="tbl">
        <thead><tr>
          <th class="num">#</th><th>Kode</th><th title="Skor potensi gabungan 0–100; buka baris untuk rinciannya">Potensi</th><th>Skor penyaringan</th><th>Tahap</th><th>Status saat ini</th><th>Aksi berikutnya</th>
          <th title="Keterbukaan resmi 14 hari terakhir yang biasanya menandai aksi korporasi">Sinyal CA</th><th class="num" title="Profil cangkang 0–100 dari kapitalisasi, porsi pengendali, dan free float">Profil cangkang</th><th><span class="sr-only">Rincian</span></th>
        </tr></thead>
        <tbody>
          <template v-for="r in rows" :key="r.t">
            <tr :id="'kls-' + r.t" class="baris" :class="{ juara: r.pos <= 3 && urut === 'potensi' && !tahap && !tingkat, on: buka === r.t }" tabindex="0" :aria-expanded="String(buka === r.t)"
              @click="toggle(r.t)" @keydown.enter="toggle(r.t)">
              <td class="num pos">
                <b>{{ r.pos }}</b>
                <span v-if="r.gerak > 0" class="gerak naik" :title="'Naik ' + r.gerak + ' posisi sejak kunjungan sebelumnya'">▲{{ r.gerak }}</span>
                <span v-else-if="r.gerak < 0" class="gerak turun" :title="'Turun ' + -r.gerak + ' posisi sejak kunjungan sebelumnya'">▼{{ -r.gerak }}</span>
                <span v-else-if="r.baru" class="gerak baru">baru</span>
              </td>
              <td><RouterLink class="ticker" :to="'/emiten/' + r.t" @click.stop>{{ r.t }}</RouterLink><span class="small muted nm">{{ r.nama }}</span></td>
              <td class="pt"><b :class="'tg-' + r.potensi.tingkat">{{ r.potensi.skor }}</b><span class="small muted">{{ r.potensi.tingkat }}</span></td>
              <td class="skor">
                <b>{{ r.skor }}</b><i class="bar"><i :class="r.status" :style="{ width: r.skor + '%' }"></i></i>
                <span class="tag" :class="STATUS_CLS[r.status]">{{ STATUS_LABEL[r.status] }}</span>
              </td>
              <td class="thp"><StageTrack :item="r.item" /><span class="small muted">{{ r.est ? '±' : '' }}{{ r.pct }}%<template v-if="r.deal === 'selesai'"> · selesai</template></span></td>
              <td class="small">{{ r.kini }}</td>
              <td class="small">
                <span v-if="r.agenda" class="tag agd" :class="r.agenda.hari <= 7 ? 't-warn' : 't-calm'" :title="fmtDate(r.agenda.date)">{{ r.agenda.label }} · {{ hariTxt(r.agenda.hari) }}</span>
                <span class="clamp">{{ r.berikut || (r.deal === 'selesai' ? 'Transaksi tuntas' : '–') }}</span>
              </td>
              <td class="small">
                <span v-for="w in r.peringatan.slice(0, 3)" :key="w.aturan.k" class="tag" :class="TAG_W[w.aturan.tingkat]" :title="w.date + ': ' + w.title">{{ w.aturan.label }}</span>
                <span v-if="!r.peringatan.length" class="muted">–</span>
              </td>
              <td class="num cg">{{ r.cangkang.skor }}</td>
              <td class="chev" aria-hidden="true">{{ buka === r.t ? '▴' : '▾' }}</td>
            </tr>
            <tr v-if="buka === r.t" class="detail">
              <td colspan="10">
                <div class="rinci">
                  <div class="kol">
                    <p class="lbl">Skor potensi ({{ r.potensi.skor }})</p>
                    <ul class="faktor small">
                      <li v-for="a in r.potensi.alasan" :key="a.teks" :class="{ neg: a.poin < 0 }"><span class="w">{{ a.poin > 0 ? '+' + a.poin : a.poin }}</span>{{ a.teks }}</li>
                    </ul>
                    <p class="lbl">Faktor skor penyaringan ({{ r.skor }})</p>
                    <ul class="faktor small">
                      <li v-for="f in r.faktor" :key="f.label"><span class="w">+{{ f.w }}</span>{{ f.label }}</li>
                      <li v-if="!r.faktor.length" class="muted">Belum ada faktor yang terpenuhi</li>
                    </ul>
                    <template v-if="r.peringatan.length">
                      <p class="lbl">Keterbukaan 14 hari</p>
                      <ul class="faktor small">
                        <li v-for="w in r.peringatan" :key="w.aturan.k"><span class="w">{{ w.date.slice(5).split('-').reverse().join('/') }}</span>
                          <a v-if="w.url" :href="w.url" target="_blank" rel="noopener">{{ w.title }}</a><span v-else>{{ w.title }}</span></li>
                      </ul>
                    </template>
                    <RouterLink class="btn sm" :to="'/emiten/' + r.t">Buka halaman {{ r.t }}</RouterLink>
                  </div>
                  <LinimasaCa class="kol lebar" :ticker="r.t" :skor="false" />
                </div>
              </td>
            </tr>
          </template>
          <tr v-if="!rows.length"><td colspan="10" class="muted empty">Tidak ada emiten yang cocok dengan filter ini.</td></tr>
        </tbody>
      </table>
    </div>
    <p class="small muted">Skor potensi = skor penyaringan × 0,5 + profil cangkang × 0,2 + tahap yang masih menyisakan aksi (maks 10) + katalis ≤14 hari (10) + keterbukaan baru (maks 10) + sikap analis (±10). Tinggi ≥45, sedang 30–44. Skor penyaringan dari Metodologi skor (total 100). Panah = perubahan posisi sejak hari kunjungan sebelumnya; garis oranye = tiga teratas. Klik baris atau kartu podium untuk rincian skor dan linimasa CA.</p>
  </section>
</template>

<style scoped>
.kls{display:grid;gap:12px}
.small{font-size:12px}.muted{color:var(--ink-2)}
.lbl{display:block;margin:0 0 4px;font-size:11px;font-weight:700;letter-spacing:.05em;text-transform:uppercase;color:var(--ink-2)}
.atas{display:flex;flex-wrap:wrap;gap:10px;justify-content:space-between;align-items:center}
.strip,.seg{display:flex;flex-wrap:wrap;gap:4px;align-items:center}
.seg .lbl{display:inline;margin:0 4px 0 0}
.strip button,.seg button{border:1px solid var(--rule);background:var(--sheet);color:var(--ink-2);border-radius:16px;padding:4px 12px;cursor:pointer;font:600 12.5px var(--f-body)}
.strip button b{font-family:var(--f-data);margin-left:3px}
.strip button[aria-pressed="true"],.seg button[aria-pressed="true"]{background:var(--accent);color:var(--accent-ink);border-color:var(--accent)}
.podium{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}
.kartu{width:100%;height:100%;text-align:left;display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:8px 12px;align-items:center;
  background:var(--sheet);border:1px solid var(--rule);border-top:3px solid var(--rule);border-radius:10px;padding:12px 14px;cursor:pointer;
  box-shadow:var(--shadow);font:inherit;color:inherit;transition:transform .15s ease,box-shadow .15s ease}
.kartu:hover,.kartu[aria-expanded="true"]{transform:translateY(-2px);border-color:var(--accent)}
.p1 .kartu{border-top-color:var(--accent)}
.medali{width:34px;height:34px;border-radius:50%;display:grid;place-items:center;font:700 16px var(--f-data);background:var(--rule-2);color:var(--ink)}
.p1 .medali{background:var(--accent);color:var(--accent-ink)}
.id{display:flex;flex-direction:column;min-width:0}
.id .ticker{font:700 20px var(--f-data)}
.angka{display:flex;flex-direction:column;align-items:flex-end}
.angka b{font:700 26px var(--f-data);line-height:1;color:var(--accent)}
.kartu .thp,.kartu .nx{grid-column:1/-1;display:flex;flex-direction:column;gap:2px}
.kartu .tag{grid-column:1/-1;justify-self:start}
.box{overflow-x:auto}
.tbl{width:100%;border-collapse:collapse;font-size:13px}
.tbl th{text-align:left;font-size:11px;letter-spacing:.05em;text-transform:uppercase;color:var(--ink-2);padding:10px 8px;border-bottom:1px solid var(--rule);white-space:nowrap}
.tbl td{padding:9px 8px;border-bottom:1px solid var(--rule-2);vertical-align:top}
.num{text-align:right;font-family:var(--f-data)}
th.num{text-align:right}
.baris{cursor:pointer;transition:background .12s ease}
.baris:hover,.baris.on{background:var(--accent-soft)}
.baris:focus-visible{outline:2px solid var(--accent);outline-offset:-2px}
.pos{white-space:nowrap;width:56px}
.pos b{font:700 16px var(--f-data)}
.gerak{display:block;font:700 11px var(--f-data)}
.gerak.naik{color:var(--good)}.gerak.turun{color:var(--strong)}.gerak.baru{color:var(--accent);font-family:var(--f-body)}
tr.juara td:first-child{box-shadow:inset 3px 0 0 var(--accent)}
tr.juara .pos b{color:var(--accent)}
.ticker{font:700 15px var(--f-data)}
.nm{display:block;max-width:180px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.skor{min-width:120px}
.skor b{font:700 16px var(--f-data)}
.bar{display:block;height:4px;background:var(--rule-2);border-radius:2px;overflow:hidden;margin:3px 0 4px}
.bar i{display:block;height:100%;background:var(--calm)}
.bar i.strong{background:var(--strong)}.bar i.warn{background:var(--warn)}
.thp{min-width:150px}
.agd{margin-bottom:3px}
.clamp{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;line-clamp:2;overflow:hidden}
td span.tag{margin:0 3px 3px 0}
.cg{font-weight:700}
.pt b{display:block;font:700 18px var(--f-data)}
.tg-tinggi{color:var(--accent)}.tg-sedang{color:var(--warn)}.tg-rendah{color:var(--ink-2)}
.strip button.tg-tinggi[aria-pressed="true"],.strip button.tg-sedang[aria-pressed="true"],.strip button.tg-rendah[aria-pressed="true"]{color:var(--accent-ink)}
.faktor li.neg .w{color:var(--strong)}
.chev{color:var(--ink-2);width:16px}
.detail td{background:var(--sheet);padding:14px 16px 18px}
.rinci{display:grid;grid-template-columns:minmax(220px,300px) minmax(0,1fr);gap:24px}
.kol{display:grid;gap:8px;align-content:start}
.faktor{list-style:none;margin:0 0 4px;padding:0;display:grid;gap:3px}
.faktor li{display:grid;grid-template-columns:42px minmax(0,1fr);gap:6px}
.faktor .w{font:700 12px var(--f-data);color:var(--accent);text-align:right}
.btn.sm{justify-self:start}
.empty{text-align:center;padding:18px}
@media (max-width:980px){.podium{grid-template-columns:1fr}.rinci{grid-template-columns:1fr}}
</style>
