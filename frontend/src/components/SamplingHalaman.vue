<script setup>
// Halaman Sampling dengan tiga tab berurutan: 1. Rekening Koran → 2. Pendapatan (rekap keberangkatan dicocokkan
// dengan mutasi per bank) → 3. Invoice (dari keberangkatan yang cocok, dicek ulang ke rekening koran; bisa juga isi
// manual). Hasil tiap tab langsung dipakai tab berikutnya, dan tiap tab punya tombol lanjut. Tab terakhir, "Unduh semua
// dokumen", mengemas hasil ketiga tahap jadi satu berkas ZIP. Dipakai di halaman /sampling dan tab Rekomendasi > Sampling.
// Semua tab tetap terpasang (v-show), jadi berkas dan isian tidak hilang saat pindah tab.
import { computed, defineAsyncComponent, ref } from 'vue'
// pdf.js dan pembaca Excel ikut dimuat hanya saat halaman dibuka.
const SamplingRekening = defineAsyncComponent(() => import('./SamplingRekening.vue'))
const SamplingInvoice = defineAsyncComponent(() => import('./SamplingInvoice.vue'))
const SamplingGabung = defineAsyncComponent(() => import('./SamplingGabung.vue'))
const SamplingBeban = defineAsyncComponent(() => import('./SamplingBeban.vue'))
const SamplingInvoiceBeban = defineAsyncComponent(() => import('./SamplingInvoiceBeban.vue'))

const TAB = [{ k: 'rk', nama: 'Rekening Koran' }, { k: 'gabung', nama: 'Pendapatan & HPP' }, { k: 'invoice', nama: 'Invoice' }]
const tab = ref('rk'), subGabung = ref('pendapatan'), subBeban = ref('dokumen')
// Hasil sampling tab Rekening Koran, dipakai tab Invoice dan Pendapatan.
const hasil = ref(null)
// Invoice kiriman tab Pendapatan (tombol Kirim), dimuat ke sumber "Dari pendapatan" tab Invoice.
const kiriman = ref(null)
// Invoice keberangkatan cocok terkini dari sub-tab Pendapatan atau Pendapatan & HPP, untuk tab Invoice.
const invPendapatan = ref([]), invGabungHpp = ref([])
const invoiceGabung = computed(() => subGabung.value === 'gabung' ? invGabungHpp.value : invPendapatan.value.length ? invPendapatan.value : invGabungHpp.value)
// Mutasi pendapatan yang dipakai untuk kroscek pembayaran invoice ke rekening koran.
const mutasiPend = ref([]), mutasiGabung = ref([])
const mutasi = computed(() => subGabung.value === 'gabung' ? mutasiGabung.value : mutasiPend.value.length ? mutasiPend.value : mutasiGabung.value)
// Rekap keberangkatan dari sub-tab Pendapatan, bisa disalin satu klik di sub-tab HPP maupun Pendapatan & HPP.
const rekapPendapatan = ref([]), hppCocok = ref(0)
// Jumlah invoice yang siap diunduh di tab Invoice (sumber apa pun selain isian manual kosong).
const nInvoice = ref(0)
const rRk = ref(null), rGabung = ref(null), rHpp = ref(null), rGabungHpp = ref(null), rInvoice = ref(null), rBeban = ref(null), rInvBeban = ref(null)
const ringkasBeban = ref(''), ringkasInvBeban = ref(''), dataBeban = ref(null)
// Tombol "Buat otomatis" di tab Rekening Koran: pindah ke sub-tab Pendapatan & HPP lalu jalankan versi 2 dari HPP.
// Komponen tab itu dimuat async, jadi ditunggu sebentar sampai siap.
async function buatOtomatis() {
  tab.value = 'gabung'; subGabung.value = 'gabung'
  for (let i = 0; i < 50 && !rGabungHpp.value?.otomatis; i++) await new Promise(r => setTimeout(r, 100))
  rGabungHpp.value?.otomatis()
}
// Unduh semua dokumen: satu ZIP berisi Excel Rekening Koran, Excel Pendapatan/HPP (terpisah dan/atau gabungan), dan PDF Invoice.
const namaPt = ref(''), sibukZip = ref(false), errZip = ref(''), isiZip = ref([])
const namaBerkas = j => `${namaPt.value.trim().replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'Sampling'} - ${j}`
async function kumpulkan() {
  const g = rGabung.value?.dokumen?.() || {}, h = rHpp.value?.dokumen?.() || {}, gh = rGabungHpp.value?.dokumen?.() || {}, inv = (await rInvoice.value?.dokumen?.()) || {}, bb = rBeban.value?.dokumen?.() || {}, ib = rInvBeban.value?.dokumen?.() || {}
  const rk = rRk.value?.dokumen?.() || (g.unggahan ? new Uint8Array(await g.unggahan.arrayBuffer()) : h.unggahan ? new Uint8Array(await h.unggahan.arrayBuffer()) : gh.unggahan ? new Uint8Array(await gh.unggahan.arrayBuffer()) : null)
  const pend = g.hasil || (inv.unggahan ? new Uint8Array(await inv.unggahan.arrayBuffer()) : null)
  const daftar = [['Rekening Koran.xlsx', rk], ['Pendapatan.xlsx', pend], ['HPP.xlsx', h.hasil || null]]
  if (gh.hasil) daftar.push(['Pendapatan & HPP.xlsx', gh.hasil])
  daftar.push(['Invoice.pdf', inv.pdf])
  if (bb.zip) daftar.push(['Beban Usaha.zip', bb.zip])
  if (ib.zip) daftar.push(['Invoice Beban Usaha.zip', ib.zip])
  return daftar.map(([j, d]) => ({ nama: namaBerkas(j), data: d ? new Uint8Array(d) : null }))
}
async function periksaZip() { try { isiZip.value = await kumpulkan() } catch { isiZip.value = [] } }
async function unduhSemua() {
  sibukZip.value = true; errZip.value = ''
  try {
    const isi = (await kumpulkan()).filter(x => x.data)
    if (!isi.length) throw new Error('Belum ada dokumen: isi minimal satu tahap dulu.')
    const { zipSync } = await import('fflate')
    const blob = new Blob([zipSync(Object.fromEntries(isi.map(x => [x.nama, x.data])))], { type: 'application/zip' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob); a.download = namaBerkas('Semua dokumen.zip'); a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  } catch (e) { errZip.value = e.message || String(e) } finally { sibukZip.value = false }
}
function bukaUnduh() { tab.value = 'unduh'; periksaZip() }
// Rekening koran asli yang diunggah di tab Pendapatan: dibaca di tab Rekening Koran (OCR, saringan, pemeriksaan
// saldo), lalu dikirim lagi ke Pendapatan lewat tombol Kirim.
async function keRekening(file) { tab.value = 'rk'; await rRk.value?.tambah?.([file]) }
function keInvoice(daftar) { kiriman.value = { daftar, waktu: Date.now() }; tab.value = 'invoice' }
// Ringkasan daftar berkas tab Rekening Koran, mis. "12 berkas · 2 PERIKSA".
const ringkasRk = ref('')
const nHasil = computed(() => hasil.value?.pendapatan?.rows?.length || 0)
// Keterangan singkat di bawah nama tab: apa yang sudah siap dipakai langkah berikutnya.
const status = computed(() => ({
  rk: ringkasRk.value || 'belum ada berkas',
  gabung: invoiceGabung.value.length ? `${invoiceGabung.value.length} keberangkatan cocok` : mutasi.value.length ? `${mutasi.value.length} mutasi, siap diproses` : 'tunggu langkah 1',
  invoice: nInvoice.value ? `${nInvoice.value} invoice siap diunduh` : 'tunggu langkah 2',
}))
const selesai = k => (k === 'rk' ? nHasil.value > 0 : k === 'gabung' ? invoiceGabung.value.length > 0 : nInvoice.value > 0)
</script>

<template>
  <div class="sh">
    <div class="tabs" role="tablist" aria-label="Jenis sampling">
      <template v-for="(x, i) in TAB" :key="x.k">
        <span v-if="i" class="panah" aria-hidden="true">→</span>
        <button type="button" role="tab" :aria-selected="String(tab === x.k)" :class="{ on: tab === x.k, selesai: selesai(x.k) }" @click="tab = x.k">
          <span class="no">{{ selesai(x.k) ? '✓' : i + 1 }}</span>{{ x.nama }}<small>{{ status[x.k] }}</small>
        </button>
      </template>
      <span class="panah" aria-hidden="true">·</span>
      <button type="button" role="tab" :aria-selected="String(tab === 'beban')" :class="{ on: tab === 'beban', selesai: (ringkasBeban && ringkasBeban !== 'belum ada berkas') || (ringkasInvBeban && ringkasInvBeban.includes('invoice ·')) }" @click="tab = 'beban'">
        <span class="no">{{ (ringkasBeban && ringkasBeban !== 'belum ada berkas') || (ringkasInvBeban && ringkasInvBeban.includes('invoice ·')) ? '✓' : 'B' }}</span>Beban Usaha<small>{{ ringkasBeban && ringkasBeban !== 'belum ada berkas' ? ringkasBeban : (ringkasInvBeban && ringkasInvBeban.includes('invoice ·') ? ringkasInvBeban : 'belum ada berkas') }}</small>
      </button>
      <span class="panah" aria-hidden="true">·</span>
      <button type="button" role="tab" class="unduh" :aria-selected="String(tab === 'unduh')" :class="{ on: tab === 'unduh' }" @click="bukaUnduh">
        <span class="no">↓</span>Unduh semua dokumen<small>satu berkas ZIP</small>
      </button>
    </div>
    <SamplingRekening ref="rRk" v-show="tab === 'rk'" :nama-pt="namaPt" @hasil="hasil = $event" @ringkas="ringkasRk = $event" @lanjut="tab = 'gabung'" @otomatis="buatOtomatis" @nama-pt="namaPt = $event" />
    <div v-show="tab === 'gabung'" class="gabung-wrap">
      <div class="subtabs" role="tablist" aria-label="Mode Pendapatan dan HPP">
        <button type="button" role="tab" :aria-selected="String(subGabung === 'pendapatan')" :class="{ on: subGabung === 'pendapatan' }" @click="subGabung = 'pendapatan'">Pendapatan<span v-if="invPendapatan.length" class="badge">{{ invPendapatan.length }} cocok</span></button>
        <button type="button" role="tab" :aria-selected="String(subGabung === 'hpp')" :class="{ on: subGabung === 'hpp' }" @click="subGabung = 'hpp'">HPP<span v-if="hppCocok" class="badge">{{ hppCocok }} cocok</span></button>
        <button type="button" role="tab" :aria-selected="String(subGabung === 'gabung')" :class="{ on: subGabung === 'gabung' }" @click="subGabung = 'gabung'">Pendapatan &amp; HPP<span v-if="invGabungHpp.length" class="badge">{{ invGabungHpp.length }} cocok</span></button>
      </div>
      <SamplingGabung ref="rGabung" v-show="subGabung === 'pendapatan'" nama="Pendapatan" :nama-pt="namaPt" :hasil="hasil" @ke-invoice="keInvoice" @invoice="invPendapatan = $event" @mutasi="mutasiPend = $event" @rekening-asli="keRekening" @rekap="rekapPendapatan = $event" />
      <SamplingGabung ref="rHpp" v-show="subGabung === 'hpp'" nama="HPP" :nama-pt="namaPt" :hasil="hasil" :rekap-sumber="rekapPendapatan" @rekening-asli="keRekening" @cocok="hppCocok = $event" />
      <SamplingGabung ref="rGabungHpp" v-show="subGabung === 'gabung'" nama="Pendapatan & HPP" :nama-pt="namaPt" :hasil="hasil" :rekap-sumber="rekapPendapatan" @ke-invoice="keInvoice" @invoice="invGabungHpp = $event" @mutasi="mutasiGabung = $event" @rekening-asli="keRekening" />
    </div>
    <SamplingInvoice ref="rInvoice" v-show="tab === 'invoice'" :nama-pt="namaPt" :hasil="hasil" :kiriman="kiriman" :dari-gabung="invoiceGabung" :mutasi="mutasi" @jumlah="nInvoice = $event" @lanjut="bukaUnduh" />
    <div v-show="tab === 'beban'" class="gabung-wrap">
      <div class="subtabs" role="tablist" aria-label="Mode Beban Usaha">
        <button type="button" role="tab" :aria-selected="String(subBeban === 'dokumen')" :class="{ on: subBeban === 'dokumen' }" @click="subBeban = 'dokumen'">
          Dokumen Beban Usaha<span v-if="ringkasBeban && ringkasBeban !== 'belum ada berkas'" class="badge">{{ ringkasBeban }}</span>
        </button>
        <button type="button" role="tab" :aria-selected="String(subBeban === 'invoice')" :class="{ on: subBeban === 'invoice' }" @click="subBeban = 'invoice'">
          Invoice Beban Usaha<span v-if="ringkasInvBeban && ringkasInvBeban !== 'belum ada invoice'" class="badge">{{ ringkasInvBeban }}</span>
        </button>
      </div>
      <SamplingBeban ref="rBeban" v-show="subBeban === 'dokumen'" :nama-pt="namaPt" :hasil="hasil" @nama-pt="namaPt = $event" @ringkas="ringkasBeban = $event" @data-beban="dataBeban = $event" @ke-invoice-beban="subBeban = 'invoice'" />
      <SamplingInvoiceBeban ref="rInvBeban" v-show="subBeban === 'invoice'" :nama-pt="namaPt" :data-beban="dataBeban" @nama-pt="namaPt = $event" @ringkas="ringkasInvBeban = $event" @ke-beban="subBeban = 'dokumen'" />
    </div>
    <section v-show="tab === 'unduh'" class="kartu-unduh">
      <b>Unduh semua dokumen</b>
      <p class="small">Satu berkas ZIP berisi hasil tiap tahap. Dibuat di browser ini, tidak dikirim ke server.</p>
      <label class="nama">Nama perusahaan (untuk nama berkas) <input v-model="namaPt" placeholder="mis. PT Contoh Abadi" @change="periksaZip"></label>
      <ul>
        <li v-for="(x, i) in isiZip" :key="i" :class="x.data ? 'ada' : 'belum'">{{ x.data ? '✓' : '–' }} {{ x.nama }}<span v-if="!x.data" class="small"> · belum ada</span></li>
      </ul>
      <div class="aksi">
        <button type="button" class="utama" :disabled="sibukZip || !isiZip.some(x => x.data)" @click="unduhSemua">{{ sibukZip ? 'Menyiapkan…' : 'Unduh semua (ZIP)' }}</button>
        <button type="button" class="kedua" :disabled="sibukZip" @click="periksaZip">Periksa ulang</button>
      </div>
      <p v-if="errZip" class="small err">{{ errZip }}</p>
    </section>
  </div>
</template>

<style scoped>
.sh{display:grid;gap:14px}
.tabs{display:flex;gap:6px;align-items:center;flex-wrap:wrap}
.tabs button{display:grid;grid-template-columns:auto 1fr;column-gap:7px;align-items:center;text-align:left;border:1px solid var(--rule);background:var(--sheet);color:var(--ink-2);border-radius:10px;padding:5px 12px;cursor:pointer;font:600 13px var(--f-body)}
.tabs button small{grid-column:2;font:500 11px var(--f-body);color:var(--ink-2)}
.tabs .no{grid-row:span 2;display:inline-grid;place-items:center;width:20px;height:20px;border-radius:50%;border:1px solid currentColor;font-size:11px}
.tabs button.selesai .no{background:var(--good-bg);color:var(--good);border-color:var(--good)}
.tabs button.on{background:var(--accent);color:var(--accent-ink);border-color:var(--accent)}
.tabs button.on small{color:var(--accent-ink);opacity:.85}
.tabs .panah{color:var(--ink-2)}
.tabs button.unduh{border-style:dashed;border-color:var(--accent);color:var(--accent)}
.tabs button.unduh.on{color:var(--accent-ink);border-style:solid}
.gabung-wrap{display:grid;gap:12px}
.subtabs{display:flex;gap:6px;align-items:center;border-bottom:1px solid var(--rule);padding-bottom:10px}
.subtabs button{display:inline-flex;gap:6px;align-items:center;border:1px solid var(--rule);background:var(--sheet);color:var(--ink-2);border-radius:8px;padding:6px 14px;cursor:pointer;font:600 13px var(--f-body)}
.subtabs button.on{background:var(--accent);color:var(--accent-ink);border-color:var(--accent)}
.subtabs .badge{font:500 11px var(--f-body);opacity:.85}
.kartu-unduh{display:grid;gap:10px;background:var(--sheet);border:1px solid var(--rule);border-radius:10px;padding:16px}
.kartu-unduh p{margin:0}
.kartu-unduh .nama{display:grid;gap:4px;max-width:420px;font-size:13px;font-weight:600}
.kartu-unduh input{border:1px solid var(--rule);border-radius:6px;padding:6px 8px;font:inherit;font-weight:400;background:var(--sheet);color:var(--ink)}
.kartu-unduh ul{margin:0;padding:0;list-style:none;display:grid;gap:4px;font-size:13px}
.kartu-unduh li.ada{color:var(--good);font-weight:600}
.kartu-unduh li.belum{color:var(--ink-2)}
.kartu-unduh .aksi{display:flex;gap:8px}
.kartu-unduh .utama,.kartu-unduh .kedua{border:1px solid var(--accent);border-radius:6px;padding:7px 14px;cursor:pointer;font:600 13px var(--f-body)}
.kartu-unduh .utama{background:var(--accent);color:var(--accent-ink)}
.kartu-unduh .kedua{background:var(--sheet);color:var(--accent)}
.kartu-unduh button:disabled{opacity:.5;cursor:default}
.kartu-unduh .err{color:var(--strong)}
.kartu-unduh .small{font-size:12px}
</style>
