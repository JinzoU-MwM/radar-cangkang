<script setup>
// Akumulasi Insider (tab Rekomendasi): pemegang saham yang berulang kali membeli satu emiten dalam 30/60 hari
// terakhir (/api/akumulasi, website/server.py get_akumulasi), pola seperti RELF. Tiap baris diberi skor potensi
// cangkang (lib/skorCangkang.js); klik baris untuk alasan skor lengkap dan linimasa CA emitennya.
import { computed, ref, watch } from 'vue'
import { api } from '../api.js'
import { skorCangkang, rpMcap, statusPengendali, GANTI } from '../lib/skorCangkang.js'
import LinimasaCa from './LinimasaCa.vue'

const hari = ref(60)
const jenis = ref('lain')          // 'semua' | 'lain' (bukan pengendali/buyback) | 'baru' | 'perorangan'
const luarRadar = ref(false)
const ganti = ref(false)           // hanya potensi ganti pengendali / backdoor (lib/skorCangkang.js)
const q = ref('')
const data = ref(null), loading = ref(false), err = ref('')
const buka = ref('')               // kunci baris yang detailnya terbuka
const urut = ref({ k: 'skor', dir: -1 })

async function load() {
  loading.value = true; err.value = ''
  try { data.value = await api.get('/api/akumulasi', { days: hari.value }) }
  catch (e) { err.value = e.status === 401 ? 'Token Stockbit ditolak.' : (e.message || 'Gagal memuat akumulasi insider.'); data.value = null }
  finally { loading.value = false }
}
watch(hari, load, { immediate: true })

const JENIS = [['lain', 'Pihak lain'], ['perorangan', 'Bukan sekuritas'], ['baru', 'Pembeli baru'], ['semua', 'Semua']]
const kunci = r => r.ticker + '|' + r.name

const rows = computed(() => (data.value?.rows || []).map(r => ({ ...r, s: skorCangkang({ mcap: r.mcap, float: r.float, ctrlPct: r.ctrlPct, akum: r }), ganti: statusPengendali(r) })))
const tipGanti = `Pihak lain (bukan pengendali, buyback, atau kustodian) dengan porsi ≥${GANTI.lapor}% yang selisihnya paling jauh ${GANTI.dekat} poin dari pengendali tidak mayoritas (≤${GANTI.mayoritas}%), atau sudah menyamai/melewatinya; ditambah pihak baru yang masuk dari <5% ke ≥20% sekaligus`
const tampil = computed(() => {
  const s = q.value.trim().toUpperCase()
  const f = rows.value.filter(r =>
    (jenis.value === 'semua' || ((!r.pengendali || r.blok) && !r.buyback && (jenis.value === 'lain' || (jenis.value === 'perorangan' ? !r.kustodian : r.baru))))
    && (!luarRadar.value || !r.radar)
    && (!ganti.value || r.ganti)
    && (!s || r.ticker.includes(s) || r.name.toUpperCase().includes(s) || (r.nama || '').toUpperCase().includes(s)))
  const { k, dir } = urut.value
  const nilai = r => k === 'skor' ? r.s.skor : k === 'ticker' ? r.ticker : r[k] ?? -Infinity
  return [...f].sort((a, b) => (nilai(a) > nilai(b) ? 1 : nilai(a) < nilai(b) ? -1 : 0) * dir || b.chg - a.chg)
})
function sortBy(k) { urut.value = { k, dir: urut.value.k === k ? -urut.value.dir : k === 'ticker' ? 1 : -1 } }
const ariaSort = k => urut.value.k === k ? (urut.value.dir > 0 ? 'ascending' : 'descending') : 'none'

const n1 = v => v == null ? '–' : Number(v).toLocaleString('id-ID', { maximumFractionDigits: 2 })
const rp = v => v == null ? '' : Number(v).toLocaleString('id-ID', { maximumFractionDigits: v < 200 ? 1 : 0 })
const tgl = s => s ? new Date(s + 'T00:00:00').toLocaleDateString('id-ID', { day: 'numeric', month: 'short' }) : ''
const KOLOM = [
  { k: 'ticker', l: 'Kode' }, { l: 'Insider' }, { k: 'chg', l: 'Porsi', cls: 'num' }, { k: 'buys', l: 'Beli/jual', cls: 'num' },
  { l: 'Harga', cls: 'num' }, { l: 'Periode' }, { k: 'mcap', l: 'Mcap', cls: 'num' }, { k: 'ctrlPct', l: 'Pengendali' },
  { k: 'skor', l: 'Skor', tip: 'Skor potensi cangkang tanpa sinyal keterbukaan; buka baris untuk skor lengkap' },
]
</script>

<template>
  <section class="akm">
    <header>
      <p class="small ket">Pemegang saham yang membeli berulang kali di satu emiten tanpa banyak menjual, atau yang masuk sekaligus dari di bawah 5% ke 20% lebih, dari keterbukaan IDX dan KSEI. Pola yang dicari: nama baru masuk lalu menambah bertahap di pasar reguler, seperti RELF. Klik baris untuk alasan skor dan linimasa aksi korporasi.</p>
      <p v-if="data" class="small muted">Sejak {{ tgl(data.since) }} · {{ rows.length }} akumulasi ditemukan · dihitung {{ new Date(data.updated).toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) }}</p>
    </header>
    <div class="alat">
      <div class="seg" role="group" aria-label="Rentang">
        <button v-for="d in [30, 60]" :key="d" type="button" :aria-pressed="String(hari === d)" @click="hari = d">{{ d }} hari</button>
      </div>
      <div class="seg" role="group" aria-label="Jenis pembeli">
        <button v-for="[k, l] in JENIS" :key="k" type="button" :aria-pressed="String(jenis === k)" @click="jenis = k">{{ l }}</button>
      </div>
      <label class="small cek"><input v-model="ganti" type="checkbox" :title="tipGanti"> Potensi ganti pengendali</label>
      <label class="small cek"><input v-model="luarRadar" type="checkbox"> Hanya di luar radar</label>
      <label for="akq" class="sr-only">Cari kode atau nama</label>
      <input id="akq" v-model="q" type="search" class="field" placeholder="Cari kode atau nama">
      <span class="small muted" aria-live="polite">{{ tampil.length }} baris</span>
    </div>

    <p v-if="loading && !data" class="small muted">Mengumpulkan keterbukaan insider dan data kepemilikan… (pertama kali bisa sampai satu menit)</p>
    <p v-else-if="err" class="err" role="alert">{{ err }}</p>
    <div v-else-if="data" class="sheet box">
      <table class="tbl">
        <thead><tr>
          <th v-for="c in KOLOM" :key="c.l" :class="c.cls" :title="c.tip" :aria-sort="c.k ? ariaSort(c.k) : undefined">
            <button v-if="c.k" type="button" class="sortb" :class="urut.k === c.k ? (urut.dir > 0 ? 'asc' : 'desc') : ''" @click="sortBy(c.k)">{{ c.l }}</button>
            <template v-else>{{ c.l }}</template>
          </th>
        </tr></thead>
        <tbody>
          <template v-for="r in tampil" :key="kunci(r)">
            <tr class="baris" :class="{ on: buka === kunci(r) }" :aria-expanded="String(buka === kunci(r))" tabindex="0"
              @click="buka = buka === kunci(r) ? '' : kunci(r)" @keydown.enter="buka = buka === kunci(r) ? '' : kunci(r)">
              <td>
                <RouterLink class="ticker" :to="{ path: '/emiten/' + r.ticker, query: { tab: 'insider' } }" @click.stop>{{ r.ticker }}</RouterLink>
                <span v-if="r.radar" class="tag t-calm">radar</span>
                <span class="small muted nm">{{ r.nama }}</span>
              </td>
              <td class="ins">
                <span>{{ r.name }}</span>
                <span class="tags">
                  <span v-if="r.baru" class="tag t-good" title="Porsi awal di bawah 1%">baru</span>
                  <span v-if="r.blok" class="tag t-strong" title="Masuk dari di bawah 5% ke 20% atau lebih, bisa lewat satu transaksi">masuk besar</span>
                  <span v-if="r.kustodian" class="tag t-warn" title="Atas nama sekuritas/kustodian/dana: pembeli sebenarnya tidak terlihat">kustodian</span>
                  <span v-if="r.pengendali" class="tag t-calm">pengendali</span>
                  <span v-if="r.buyback" class="tag t-calm" title="Emiten membeli sahamnya sendiri">buyback</span>
                  <span v-if="r.role" class="tag t-calm">{{ r.role }}</span>
                  <span v-if="r.foreign" class="tag t-calm">asing</span>
                  <span v-if="r.ganti && r.ganti.k !== 'blok'" class="tag" :class="r.ganti.k === 'dekat' ? 't-warn' : 't-strong'" :title="r.ganti.tip">{{ r.ganti.label }}</span>
                </span>
              </td>
              <td class="num"><span class="porsi">{{ r.awalTakPasti ? '?' : n1(r.from) }} → <b>{{ n1(r.to) }}%</b></span>
                <span class="small up">+{{ n1(r.chg) }}</span></td>
              <td class="num">{{ r.buys }}/{{ r.sells }}</td>
              <td class="num small">{{ r.pMin ? (r.pMin === r.pMax ? rp(r.pMin) : rp(r.pMin) + '–' + rp(r.pMax)) : '–' }}</td>
              <td class="small">{{ tgl(r.firstDate) }}–{{ tgl(r.lastDate) }}</td>
              <td class="num small">{{ r.mcap ? rpMcap(r.mcap) : '–' }}</td>
              <td class="small"><b v-if="r.ctrlPct != null">{{ n1(r.ctrlPct) }}%</b><span v-else>–</span>
                <span class="muted nm" :title="r.ctrlGuess ? 'Pemegang terbesar (bukan berlabel pengendali)' : ''">{{ r.ctrlName }}</span></td>
              <td class="skor"><b :class="'s-' + r.s.tingkat">{{ r.s.skor }}</b><i class="bar"><i :class="'s-' + r.s.tingkat" :style="{ width: r.s.skor + '%' }"></i></i></td>
            </tr>
            <tr v-if="buka === kunci(r)" class="detail">
              <td :colspan="KOLOM.length"><LinimasaCa :ticker="r.ticker" :akum="r" /></td>
            </tr>
          </template>
          <tr v-if="!tampil.length"><td :colspan="KOLOM.length" class="muted empty">{{ ganti ? `Belum ada akumulator yang porsinya dalam ${GANTI.dekat} poin dari pengendali atau pihak baru ≥20%.` : 'Tidak ada akumulasi yang cocok dengan filter ini.' }}</td></tr>
        </tbody>
      </table>
    </div>
    <p v-if="ganti" class="small muted">Saringan potensi ganti pengendali: {{ tipGanti }}. Pengendali yang ternyata saham treasury atau rekening kustodian tidak dibandingkan. Dasar: pengendali adalah pihak dengan lebih dari 50% saham bersuara atau yang mampu menentukan pengelolaan (POJK 9/2018 Pasal 1 angka 4); kepemilikan ≥5% wajib dilaporkan (POJK 4/2024). Tanda ini baru indikasi: ganti pengendali sah butuh pengumuman pengambilalihan dan tender offer wajib.</p>
    <p class="small muted">Dihitung dari keterbukaan pemegang saham ≥5% dan orang dalam. Baris IDX diutamakan bila transaksi yang sama juga tercatat di KSEI. "?" = porsi awal tidak diketahui (rekap KSEI multi-rekening). Mcap dan pengendali hanya untuk 40 emiten teratas.</p>
  </section>
</template>

<style scoped>
.akm{display:grid;gap:12px}
.small{font-size:12px}.muted{color:var(--ink-2)}.err{color:var(--strong)}
.ket{margin:4px 0 2px;max-width:820px}
header p{margin:0}
.alat{display:flex;flex-wrap:wrap;gap:10px;align-items:center}
.seg{display:flex;gap:4px}
.seg button{border:1px solid var(--rule);background:var(--sheet);color:var(--ink-2);border-radius:16px;padding:4px 12px;cursor:pointer;font:600 12.5px var(--f-body)}
.seg button[aria-pressed="true"]{background:var(--accent);color:var(--accent-ink);border-color:var(--accent)}
.cek{display:flex;gap:5px;align-items:center}
.field{min-width:200px}
.box{overflow-x:auto}
.tbl{width:100%;border-collapse:collapse;font-size:13px}
.tbl th{text-align:left;font-size:12px;color:var(--ink-2);padding:8px;border-bottom:1px solid var(--rule);white-space:nowrap}
.tbl td{padding:7px 8px;border-bottom:1px solid var(--rule-2);vertical-align:top}
.num{text-align:right;font-family:var(--f-data)}
th.num{text-align:right}
.sortb{border:0;background:none;padding:0;font:inherit;color:inherit;cursor:pointer}
.sortb.asc::after{content:' ▲'}.sortb.desc::after{content:' ▼'}
.baris{cursor:pointer}
.baris:hover,.baris.on{background:var(--accent-soft)}
.baris:focus-visible{outline:2px solid var(--accent);outline-offset:-2px}
.nm{display:block;max-width:190px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ins{min-width:200px}
.tags{display:flex;flex-wrap:wrap;gap:3px;margin-top:2px}
.porsi{display:block;white-space:nowrap}
.up{color:var(--good)}
.skor{min-width:70px}
.skor b{font:700 15px var(--f-data)}
.bar{display:block;height:4px;background:var(--rule-2);border-radius:2px;overflow:hidden;margin-top:3px}
.bar i{display:block;height:100%;background:var(--ink-2)}
.s-tinggi{color:var(--accent)} .bar i.s-tinggi{background:var(--accent)}
.s-sedang{color:var(--warn)} .bar i.s-sedang{background:var(--warn)}
.detail td{background:var(--sheet);padding:12px 14px 16px}
.empty{text-align:center;padding:18px}
</style>
