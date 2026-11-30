<script setup>
// Running Trade: transaksi berjalan satu saham (real time, disegarkan tiap 5 detik di jaringan pribadi saat jam bursa),
// order book dengan tembok antrean, dan analisa pola algo (/api/running-trade, website/algotrade.py). Di bawahnya
// screening algo saham rekomendasi dan radar (/api/algo-screen, diperbarui tiap 10 menit saat jam bursa).
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { api } from '../api.js'
import { bacaOrderbook, bacaTradebook, bukuOrder, jedaSegar, kelasPeristiwa, ketPeristiwa, labelSkor, lot, porsiHaka, rp } from '../lib/runningTrade.js'

const route = useRoute(), router = useRouter()
const kode = ref(String(route.query.t || '').toUpperCase())
const masukan = ref(kode.value)
const d = ref(null), err = ref(''), muat = ref(false)
const scr = ref(null), scrMuat = ref(false)
let timer = null
// Daftar pantau perekam berkala (/api/rt-pantau): pilihan tim + hasil screening teratas.
const pantau = ref(null), pantauBusy = ref(false)
let timerPantau = null
async function ambilPantau() {
  try { pantau.value = await api.get('/api/rt-pantau') } catch { /* biarkan */ }
}
async function ubahPantau(t, tambah) {
  pantauBusy.value = true
  try {
    await (tambah ? api.put('/api/rt-pantau/' + t, {}) : api.del('/api/rt-pantau/' + t))
    await ambilPantau()
    await ambil()
  } catch (e) { err.value = e.message || String(e) } finally { pantauBusy.value = false }
}

async function ambil() {
  if (!/^[A-Z]{4}$/.test(kode.value)) return
  muat.value = true
  try {
    const r = await api.get('/api/running-trade', { ticker: kode.value })
    if (r.error) throw new Error(r.error)
    if (r.ticker === kode.value) { d.value = r; err.value = '' }
  } catch (e) { err.value = e.message || String(e) } finally { muat.value = false; jadwal() }
}
function jadwal() {
  clearTimeout(timer)
  const j = jedaSegar(d.value)
  if (j) timer = setTimeout(() => { if (document.visibilityState === 'visible') ambil(); else jadwal() }, j)
}
function pilih(t) {
  const k = String(t || '').trim().toUpperCase()
  if (!/^[A-Z]{4}$/.test(k)) { err.value = 'Kode saham harus 4 huruf.'; return }
  masukan.value = k
  router.replace({ query: { ...route.query, t: k } })
}
watch(() => route.query.t, v => { kode.value = String(v || '').toUpperCase(); d.value = null; ambil() })

async function ambilScreen(segar = false) {
  scrMuat.value = true
  try { scr.value = await api.get('/api/algo-screen', segar ? { segar: 1 } : {}) } catch { /* biarkan kosong */ } finally { scrMuat.value = false }
}
onMounted(async () => {
  ambilPantau()
  timerPantau = setInterval(ambilPantau, 60_000)
  await ambilScreen()
  if (!kode.value && scr.value?.rows?.length) pilih(scr.value.rows[0].t)
  else ambil()
})
onUnmounted(() => { clearTimeout(timer); clearInterval(timerPantau) })

const a = computed(() => d.value?.analisa || {})
const skor = computed(() => labelSkor(a.value.skor, a.value.cukup))
const porsi = computed(() => porsiHaka(a.value))
const buku = computed(() => bukuOrder(d.value?.orderbook))
const maksLot = computed(() => Math.max(1, ...buku.value.map(x => x.lot || 0)))
// Trade book: HAKA vs HAKI per harga hari ini; harga dengan HAKI dominan ditandai.
const tb = computed(() => d.value?.tradebook || null)
const maksTb = computed(() => Math.max(1, ...(tb.value?.harga || []).map(x => x.lotHaka + x.lotHaki)))
</script>

<template>
  <div class="rt">
    <header class="kepala">
      <h1>Running Trade</h1>
      <p class="small muted ket">Transaksi berjalan satu saham, order book, dan tanda transaksi algoritma: lot yang sama berulang, jeda teratur, dan HAKA yang langsung disusul HAKI. Hanya tanda dari data transaksi, bukan bukti siapa pelakunya. Cara masuk di saham seperti ini ada di Rekomendasi › Wawasan › "Cara masuk saham yang digerakkan algo".</p>
      <form class="cari" @submit.prevent="pilih(masukan)">
        <input v-model="masukan" maxlength="4" placeholder="Kode saham" aria-label="Kode saham" autocapitalize="characters" />
        <button type="submit" class="btn main">Tampilkan</button>
      </form>
    </header>

    <section v-if="pantau" class="pantau" aria-label="Daftar pantau">
      <span class="lbl">Daftar pantau perekam</span>
      <button v-for="t in pantau.aktif" :key="t" type="button" class="chip" :class="{ on: t === kode, tim: pantau.manual.includes(t) }" :title="pantau.manual.includes(t) ? 'pilihan tim' : 'dari screening'" @click="pilih(t)">
        {{ t }}<small v-if="pantau.potret?.[t]"> {{ pantau.potret[t] }}</small></button>
      <span v-if="!pantau.aktif.length" class="small muted">kosong</span>
      <span class="small muted">· order book dan running trade direkam tiap {{ pantau.jeda }} detik saat jam bursa, paling banyak {{ pantau.maks }} saham<template v-if="pantau.putaran"> · putaran terakhir {{ pantau.putaran }} ({{ pantau.durasi }} detik)</template>. Angka kecil = jumlah potret hari ini; tebal = pilihan tim.</span>
    </section>

    <p v-if="err" class="err" role="alert">{{ err }}</p>
    <p v-else-if="!d && kode" class="small muted">Mengambil running trade {{ kode }}…</p>
    <p v-else-if="!kode" class="small muted">Masukkan kode saham, atau pilih dari hasil screening di bawah.</p>

    <section v-if="d" class="panel">
      <div class="judul">
        <RouterLink class="ticker big" :to="'/emiten/' + d.ticker">{{ d.ticker }}</RouterLink>
        <span class="small muted">{{ d.nama }}</span>
        <b v-if="d.orderbook?.harga" class="harga">{{ rp(d.orderbook.harga) }}</b>
        <span v-if="d.orderbook?.ubahPct != null" class="small" :class="d.orderbook.ubahPct >= 0 ? 'up' : 'dn'">{{ d.orderbook.ubahPct >= 0 ? '+' : '' }}{{ d.orderbook.ubahPct.toLocaleString('id-ID', { maximumFractionDigits: 2 }) }}%</span>
        <template v-if="!d.publik">
          <button v-if="!d.pantauTim" type="button" class="btn kecil" :disabled="pantauBusy" @click="ubahPantau(d.ticker, true)">+ Pantau saham ini</button>
          <button v-else type="button" class="btn kecil" :disabled="pantauBusy" @click="ubahPantau(d.ticker, false)">Hapus dari pantauan</button>
        </template>
        <span class="small muted status">{{ d.jamBursa ? (d.publik ? 'versi publik: data cache, disegarkan tiap menit' : 'langsung, disegarkan tiap 5 detik') : 'bursa tutup' }} · {{ d.waktu }}<template v-if="muat"> · memperbarui…</template></span>
      </div>
      <p v-if="d.galat" class="small muted">{{ d.galat }}</p>

      <div class="tiga">
        <div class="kol">
          <p class="lbl">Analisa pola</p>
          <p class="skor"><span class="tag" :class="skor.kelas">{{ skor.teks }}</span>
            <b v-if="a.skor != null && a.cukup">{{ a.skor }}<small>/100</small></b></p>
          <p class="kes">{{ d.kesimpulan }}</p>
          <ul v-if="a.tanda?.length" class="tanda"><li v-for="(x, i) in a.tanda" :key="i">{{ x }}</li></ul>
          <div v-if="porsi" class="hk">
            <div class="bar"><i class="haka" :style="{ width: porsi.pctHaka + '%' }"></i><i class="haki" :style="{ width: (100 - porsi.pctHaka) + '%' }"></i></div>
            <p class="small"><span class="up">HAKA {{ lot(porsi.haka) }} lot ({{ porsi.pctHaka }}%)</span> · <span class="dn">HAKI {{ lot(porsi.haki) }} lot</span> · {{ a.n }} transaksi</p>
          </div>
          <p v-if="a.lotDominan" class="small muted">Lot terbanyak {{ lot(a.lotDominan) }} ({{ a.porsiLotDominan }}% transaksi), beruntun paling panjang {{ a.rangkaianLotSama }} kali<template v-if="a.pctDihajar != null">; {{ a.pctDihajar }}% HAKA disusul HAKI turun 2 fraksi</template>.</p>
        </div>

        <div class="kol">
          <p class="lbl">Order book</p>
          <table v-if="buku.length" class="ob">
            <tr v-for="(x, i) in buku" :key="i" :class="[x.sisi, { tembok: x.tembok }]">
              <td class="n">{{ rp(x.harga) }}</td>
              <td class="n">{{ lot(x.lot) }}</td>
              <td class="batang"><i :style="{ width: Math.max(2, x.lot / maksLot * 100) + '%' }"></i></td>
              <td class="small">{{ x.tembok ? 'tembok' : '' }}</td>
            </tr>
          </table>
          <p v-else class="small muted">Order book belum tersedia{{ d.galatOrderbook ? ': ' + d.galatOrderbook : '' }}.</p>
          <div v-if="buku.length" class="baca">
            <p class="lbl">Cara membaca</p>
            <ul>
              <li>Merah di atas garis = <b>offer</b>, antrean jual. Hijau di bawah = <b>bid</b>, antrean beli. Angka = lot yang mengantre, batang = tebal antreannya.</li>
              <li>Harga terdekat dengan garis adalah harga terbaik. Selisih satu fraksi berarti pasar ramai; selisih lebar berarti sepi dan mudah digeser.</li>
              <li>Antrean hanya niat dan bisa ditarik kapan saja. Yang lebih bisa dipercaya adalah transaksi yang benar-benar terjadi (trade book dan running trade).</li>
            </ul>
            <p class="lbl">Saat ini</p>
            <ul class="kini"><li v-for="(x, i) in bacaOrderbook(d.orderbook)" :key="i">{{ x }}</li></ul>
          </div>
        </div>

        <div class="kol">
          <p class="lbl">Trade book hari ini <span class="muted">· HAKA vs HAKI per harga</span></p>
          <template v-if="tb?.harga?.length">
            <p class="small">Total <span class="up">HAKA {{ lot(tb.lotHaka) }}</span> · <span class="dn">HAKI {{ lot(tb.lotHaki) }}</span><template v-if="tb.pctHaka != null"> · HAKA {{ tb.pctHaka }}%</template></p>
            <div class="gulir pendek">
              <table class="tbk">
                <tr v-for="x in tb.harga" :key="x.harga" :class="{ dihajar: tb.dominanHaki.includes(x.harga) }">
                  <td class="n">{{ rp(x.harga) }}</td>
                  <td class="n up">{{ lot(x.lotHaka) }}</td>
                  <td class="batang2"><i class="haka" :style="{ width: x.lotHaka / maksTb * 100 + '%' }"></i><i class="haki" :style="{ width: x.lotHaki / maksTb * 100 + '%' }"></i></td>
                  <td class="n dn">{{ lot(x.lotHaki) }}</td>
                </tr>
              </table>
            </div>
            <p v-if="tb.dominanHaki.length" class="small muted">Harga yang ditebalkan: HAKI minimal 2 kali HAKA, tempat bid paling sering dihajar hari ini.</p>
            <div class="baca">
              <p class="lbl">Cara membaca</p>
              <ul>
                <li>Hijau = <b>HAKA</b>: lot yang dibeli dengan menyambar offer (pembeli tidak sabar). Merah = <b>HAKI</b>: lot yang dijual dengan menghajar bid (penjual tidak sabar).</li>
                <li>Ini transaksi yang sudah terjadi hari ini, bukan antrean, jadi tidak bisa ditarik.</li>
                <li>HAKA dominan saat harga naik = kenaikan didorong pembeli. HAKI dominan di harga bawah = penjual rela melepas murah. Bila HAKA besar tetapi harga tidak naik, ada penjual besar yang menampung di offer.</li>
              </ul>
              <p class="lbl">Saat ini</p>
              <ul class="kini"><li v-for="(x, i) in bacaTradebook(tb)" :key="i">{{ x }}</li></ul>
            </div>
          </template>
          <p v-else class="small muted">Trade book belum tersedia{{ d.galatTradebook ? ': ' + d.galatTradebook : '' }}.</p>
        </div>

        <div class="kol">
          <p class="lbl">Transaksi terakhir <span v-if="d.sumber" class="muted">· {{ d.transaksi.length }}<template v-if="d.dikumpulkan > d.transaksi.length"> dari {{ d.dikumpulkan }} yang terkumpul hari ini</template></span></p>
          <div class="gulir">
            <table v-if="d.transaksi.length" class="tr">
              <thead><tr><th>Waktu</th><th class="n">Harga</th><th class="n">Lot</th><th>Aksi</th><th>Broker</th></tr></thead>
              <tbody>
                <tr v-for="(x, i) in d.transaksi" :key="i" :class="x.aksi">
                  <td class="w">{{ x.waktu.slice(-8) }}</td>
                  <td class="n">{{ rp(x.harga) }}</td>
                  <td class="n">{{ lot(x.lot) }}</td>
                  <td><span v-if="x.aksi" class="aksi">{{ x.aksi === 'haka' ? 'HAKA' : 'HAKI' }}</span></td>
                  <td class="small muted">{{ [x.pembeli, x.penjual].filter(Boolean).join(' → ') }}</td>
                </tr>
              </tbody>
            </table>
            <p v-else class="small muted">Belum ada transaksi.</p>
          </div>
        </div>
      </div>

      <div class="rekam">
        <p class="lbl">Peristiwa order book hari ini
          <span v-if="d.rekam" class="muted"> · {{ d.rekam.potret }} potret, {{ d.rekam.mulai }}–{{ d.rekam.terakhir }}</span></p>
        <template v-if="d.rekam">
          <p class="small">
            <b class="dn">{{ d.rekam.offerSetelahHaka }}</b> tembok offer setelah HAKA ({{ d.rekam.diikutiTurun }} diikuti turun) ·
            <b class="dn">{{ d.rekam.ditarik }}</b> tembok ditarik · <b class="up">{{ d.rekam.dimakan }}</b> tembok dimakan ·
            {{ d.rekam.tembokMuncul }} tembok baru lainnya</p>
          <ul v-if="d.rekam.peristiwa.length" class="ev">
            <li v-for="(e, i) in d.rekam.peristiwa" :key="i" :class="kelasPeristiwa(e)"><span class="w">{{ e.waktu }}</span> {{ ketPeristiwa(e) }}</li>
          </ul>
          <p v-else class="small muted">Belum ada tembok yang muncul, ditarik, atau dimakan sejak perekaman dimulai.</p>
        </template>
        <p v-else-if="d.dipantau" class="small muted">Saham ini di daftar pantau; peristiwa muncul setelah minimal dua potret order book (sekitar satu menit saat jam bursa).</p>
        <p v-else class="small muted">Pola "HAKA lalu tembok offer muncul lalu HAKI" dan tembok yang ditarik hanya terlihat dari order book yang direkam berkala. Tambahkan saham ini ke daftar pantau{{ d.publik ? ' (dari jaringan pribadi)' : '' }}.</p>
      </div>
    </section>

    <section class="screen" aria-labelledby="scrJudul">
      <div class="sh">
        <h2 id="scrJudul">Screening algo</h2>
        <span class="small muted">{{ scr?.updated ? 'diperbarui ' + scr.updated : 'belum ada hasil' }} · {{ scr?.dinilai || 0 }} saham dari rekomendasi dan radar, tiap 10 menit saat jam bursa</span>
        <button v-if="!d?.publik" type="button" class="btn" :disabled="scrMuat" @click="ambilScreen(true)">{{ scrMuat ? 'Memindai…' : 'Pindai sekarang' }}</button>
      </div>
      <div v-if="scr?.rows?.length" class="tabel">
        <table class="ledger">
          <thead><tr><th>Saham</th><th class="n">Harga</th><th>Skor algo</th><th class="n">HAKA</th><th class="n">Lot terbanyak</th><th class="n">HAKA dihajar</th><th class="n">Rekaman</th><th>Tanda dan tembok</th></tr></thead>
          <tbody>
            <tr v-for="r in scr.rows" :key="r.t" class="klik" @click="pilih(r.t)">
              <td><b class="ticker">{{ r.t }}</b><span class="small muted nm">{{ r.nama }}</span></td>
              <td class="n">{{ rp(r.harga) }}</td>
              <td><span class="tag" :class="labelSkor(r.skor, r.cukup).kelas">{{ labelSkor(r.skor, r.cukup).teks }}</span> <b v-if="r.cukup && r.skor != null">{{ r.skor }}</b></td>
              <td class="n">{{ r.pctHaka != null ? r.pctHaka + '%' : r.pctHakaTb != null ? r.pctHakaTb + '%' : '–' }}</td>
              <td class="n">{{ r.lotDominan != null ? lot(r.lotDominan) + ' (' + r.porsiLotDominan + '%)' : '–' }}</td>
              <td class="n">{{ r.pctDihajar != null ? r.pctDihajar + '%' : '–' }}</td>
              <td class="n small">{{ r.rekam ? `${r.rekam.offerSetelahHaka} / ${r.rekam.ditarik}` : '–' }}</td>
              <td class="small">{{ r.tanda[0] || '' }}<template v-if="r.tembokOffer"> Tembok offer {{ lot(r.tembokOffer.lot) }} lot di {{ rp(r.tembokOffer.harga) }}.</template></td>
            </tr>
          </tbody>
        </table>
      </div>
      <p v-if="scr?.rows?.length" class="small muted">Rekaman = tembok offer setelah HAKA / tembok ditarik, hanya untuk saham di daftar pantau.</p>
      <p v-else class="small muted">Screening berjalan otomatis saat jam bursa. Hasil pertama muncul setelah putaran pertama selesai.</p>
    </section>
    <p class="small muted">Bahan belajar, bukan saran beli atau jual. Antrean bisa ditarik kapan saja; yang lebih bisa dipercaya adalah transaksi yang benar-benar terjadi.</p>
  </div>
</template>

<style scoped>
.rt{display:flex;flex-direction:column;gap:14px}
.kepala h1{margin:0;font:700 30px var(--f-display)}
.ket{margin:4px 0 8px;max-width:900px;line-height:1.55}
.small{font-size:12px}.muted{color:var(--ink-2)}.err{color:var(--strong)}
.up{color:var(--good)}.dn{color:var(--strong)}
.cari{display:flex;gap:6px}
.cari input{width:120px;padding:6px 10px;border:1px solid var(--rule);border-radius:6px;background:var(--sheet);color:inherit;font:600 14px var(--f-data);text-transform:uppercase}
.btn.main{background:var(--accent);color:var(--accent-ink);border-color:var(--accent)}
.panel,.screen{background:var(--sheet);border:1px solid var(--rule);border-radius:10px;padding:12px 16px;box-shadow:var(--shadow)}
.judul{display:flex;flex-wrap:wrap;gap:6px 12px;align-items:baseline}
.ticker.big{font:700 22px var(--f-data)}
.harga{font:700 18px var(--f-data)}
.status{margin-left:auto}
.tiga{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,320px),1fr));gap:14px 22px;margin-top:10px}
.lbl{margin:0 0 6px;font-size:12px;font-weight:700;color:var(--ink-2)}
.skor{display:flex;gap:10px;align-items:baseline;margin:0}
.skor b{font:700 26px var(--f-data)}.skor small{font-size:12px;color:var(--ink-2)}
.kes{margin:8px 0;font-size:14px;line-height:1.5}
.tanda{margin:0 0 8px;padding-left:18px;font-size:13px;line-height:1.5;display:grid;gap:3px}
.hk .bar{display:flex;height:8px;border-radius:4px;overflow:hidden;background:var(--rule-2)}
.hk .haka{background:var(--good)}.hk .haki{background:var(--strong)}
.hk p{margin:4px 0}
.ob{border-collapse:collapse;width:100%;font-size:13px}
.ob td{padding:2px 6px}
.ob .n{font-family:var(--f-data);text-align:right;white-space:nowrap}
.ob tr.offer td:first-child{color:var(--strong)}.ob tr.bid td:first-child{color:var(--good)}
.ob tr.bid:first-of-type td,.ob tr.offer + tr.bid td{border-top:2px solid var(--rule)}
.batang{width:40%}
.batang i{display:block;height:8px;border-radius:2px;background:var(--rule)}
.ob tr.offer .batang i{background:var(--strong-bg)}.ob tr.bid .batang i{background:var(--good-bg)}
.ob tr.tembok td{font-weight:700}
.ob tr.tembok.offer .batang i{background:var(--strong)}.ob tr.tembok.bid .batang i{background:var(--good)}
.gulir{max-height:420px;overflow:auto}
.gulir.pendek{max-height:360px}
.tbk{border-collapse:collapse;width:100%;font-size:12.5px}
.tbk td{padding:2px 6px;border-bottom:1px solid var(--rule-2)}
.tbk .n{font-family:var(--f-data);text-align:right;white-space:nowrap}
.tbk tr.dihajar td{font-weight:700;background:var(--strong-bg)}
.batang2{width:42%}
.batang2 i{display:inline-block;height:8px;vertical-align:middle}
.batang2 .haka{background:var(--good)}.batang2 .haki{background:var(--strong)}
.tr{border-collapse:collapse;width:100%;font-size:12.5px}
.tr th{position:sticky;top:0;background:var(--sheet);text-align:left;font-size:11px;color:var(--ink-2);padding:3px 6px;border-bottom:1px solid var(--rule)}
.tr td{padding:2px 6px;border-bottom:1px solid var(--rule-2);white-space:nowrap}
.tr .n{font-family:var(--f-data);text-align:right}.tr th.n{text-align:right}
.tr .w{font-family:var(--f-data);color:var(--ink-2)}
.aksi{font:700 11px var(--f-data);padding:1px 6px;border-radius:4px}
.tr tr.haka .aksi{background:var(--good-bg);color:var(--good)}
.tr tr.haki .aksi{background:var(--strong-bg);color:var(--strong)}
.sh{display:flex;flex-wrap:wrap;gap:6px 12px;align-items:baseline;margin-bottom:8px}
.sh h2{margin:0;font-size:18px}
.sh .btn{margin-left:auto}
.tabel{overflow-x:auto}
.tabel table{min-width:860px;font-size:13px}
.tabel .n{text-align:right;font-family:var(--f-data);white-space:nowrap}
.tabel th.n{text-align:right}
.klik{cursor:pointer}
.pantau{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.pantau .lbl{margin:0 4px 0 0}
.chip{border:1px solid var(--rule);background:var(--sheet);color:var(--ink-2);border-radius:14px;padding:3px 10px;cursor:pointer;font:600 12px var(--f-data)}
.chip.tim{color:var(--ink);border-color:var(--ink-2);font-weight:700}
.chip.on{background:var(--accent);border-color:var(--accent);color:var(--accent-ink)}
.chip small{font-weight:400;opacity:.75}
.btn.kecil{font-size:12px;padding:3px 10px}
.rekam{border-top:1px dashed var(--rule);margin-top:12px;padding-top:10px}
.rekam p{margin:0 0 6px}
.ev{list-style:none;margin:0;padding:0;display:grid;gap:3px;font-size:13px;max-height:260px;overflow:auto;columns:2 460px}
.ev li{border-left:3px solid var(--rule);padding-left:8px;break-inside:avoid;margin-bottom:3px}
.ev li.neg{border-left-color:var(--strong)}.ev li.pos{border-left-color:var(--good)}.ev li.net{border-left-color:var(--warn)}
.baca{margin-top:10px;border-top:1px dashed var(--rule-2);padding-top:8px}
.baca .lbl{margin:6px 0 2px}
.baca ul{margin:0;padding-left:18px;font-size:12.5px;line-height:1.5;display:grid;gap:3px;color:var(--ink-2)}
.baca ul.kini{color:var(--ink)}
.baca b{color:var(--ink)}
.ev .w{font-family:var(--f-data);color:var(--ink-2);margin-right:4px}
.nm{display:block;max-width:180px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
</style>
