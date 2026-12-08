<script setup>
// Sampling (tab Rekomendasi): unggah rekening koran (PDF teks, CSV, atau Excel), saring transaksinya, hasilnya teks
// untuk Notepad: kredit = pendapatan PT, debit = HPP PT. Dibaca seluruhnya di browser (lib/rekeningKoran.js);
// berkas tidak dikirim ke server.
import { computed, ref } from 'vue'
import { SAMPLING, susunBaris, trxDariBaris, trxDariTabel, bacaCsv, deteksiBank, tebakTahun, saringSampling,
  notepadSampling, bankDiKet, rupiah } from '../lib/rekeningKoran.js'

const kelipatan = ref(SAMPLING.kelipatan)
const batas = ref(SAMPLING.besar)
const dari = ref(SAMPLING.dari), sampai = ref(SAMPLING.sampai)
const berkas = ref([])          // [{ nama, bank, jumlah, trx, galat }]
const sandi = ref('')           // kata sandi PDF e-statement, diketik pengguna dan hanya dipakai di browser
const perluSandi = ref(false)
const memuat = ref(false)
const tersalin = ref(false)
let fileTerakhir = []

const KELIPATAN = [[100_000, 'Rp100 rb'], [500_000, 'Rp500 rb'], [1_000_000, 'Rp1 jt']]
const BATAS = [[5_000_000, 'Rp5 jt'], [10_000_000, 'Rp10 jt']]

async function bacaPdf(file) {
  const pdfjs = await import('pdfjs-dist')
  pdfjs.GlobalWorkerOptions.workerSrc = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()), password: sandi.value || undefined }).promise
  const items = []
  for (let p = 1; p <= doc.numPages; p++) {
    const c = await (await doc.getPage(p)).getTextContent()
    for (const it of c.items) items.push({ str: it.str, x: it.transform[4], y: it.transform[5], page: p })
  }
  const baris = susunBaris(items)
  const semua = baris.map(b => b.text).join('\n')
  return { bank: deteksiBank(semua), trx: trxDariBaris(baris, { tahun: tebakTahun(semua) }) }
}

async function bacaTabel(file) {
  let rows
  if (/\.xlsx$/i.test(file.name)) {
    const { default: readXlsx } = await import('read-excel-file/browser')
    rows = (await readXlsx(file)).map(r => r.map(v => v ?? ''))
  } else rows = bacaCsv(await file.text())
  const teks = rows.slice(0, 15).map(r => r.join(' ')).join('\n')
  return { bank: deteksiBank(teks + ' ' + file.name.toUpperCase()), trx: trxDariTabel(rows, { tahun: tebakTahun(teks) }) }
}

async function proses(files) {
  memuat.value = true
  perluSandi.value = false
  const out = []
  for (const f of files) {
    try {
      const r = /\.pdf$/i.test(f.name) ? await bacaPdf(f) : await bacaTabel(f)
      out.push({ nama: f.name, bank: r.bank, jumlah: r.trx.length, trx: r.trx,
        galat: r.trx.length ? '' : 'Tidak ada transaksi terbaca. PDF hasil scan (gambar) belum didukung; coba unduh mutasi CSV/Excel.' })
    } catch (e) {
      const dikunci = e?.name === 'PasswordException'
      if (dikunci) perluSandi.value = true
      out.push({ nama: f.name, bank: '', jumlah: 0, trx: [],
        galat: dikunci ? 'PDF dikunci kata sandi: isi kata sandi lalu klik Baca ulang.' : `Gagal dibaca: ${e?.message || e}` })
    }
  }
  berkas.value = out
  memuat.value = false
}
function pilih(e) {
  fileTerakhir = [...(e.target.files || [])]
  if (fileTerakhir.length) proses(fileTerakhir)
  e.target.value = ''
}
const bacaUlang = () => fileTerakhir.length && proses(fileTerakhir)

const opsi = computed(() => ({ besar: batas.value, kecil: batas.value, kelipatan: kelipatan.value, dari: dari.value, sampai: sampai.value }))
const hasil = computed(() => berkas.value.flatMap(b => saringSampling(b.trx, opsi.value)
  .map(r => ({ ...r, bank: b.bank, bankLawan: bankDiKet(r.ket, b.bank) }))))
const teks = computed(() => berkas.value.length ? notepadSampling(hasil.value, { berkas: berkas.value, opsi: opsi.value }) : '')
const nTrx = computed(() => berkas.value.reduce((s, b) => s + b.jumlah, 0))
const ringkas = computed(() => ['K', 'D'].map(k => {
  const g = hasil.value.filter(r => r.arah === k)
  return { k, n: g.length, total: g.reduce((s, r) => s + r.nominal, 0) }
}))

function unduh() {
  const url = URL.createObjectURL(new Blob([teks.value], { type: 'text/plain;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = 'sampling-rekening-koran.txt'
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
async function salin() {
  try { await navigator.clipboard.writeText(teks.value); tersalin.value = true; setTimeout(() => { tersalin.value = false }, 1500) } catch {}
}
</script>

<template>
  <section class="smp">
    <header>
      <p class="small ket">Unggah rekening koran, hasil saringan tampil sebagai teks untuk Notepad: kredit sebagai pendapatan PT, debit sebagai HPP PT. Berkas dibaca di browser ini saja dan tidak dikirim ke server.</p>
    </header>
    <div class="alat">
      <label class="unggah">
        <input type="file" accept=".pdf,.csv,.txt,.xlsx" multiple class="sr-only" @change="pilih">
        <span>{{ memuat ? 'Membaca…' : 'Upload rekening koran' }}</span>
      </label>
      <span class="small muted">PDF e-statement (bukan scan), CSV, atau Excel (.xlsx). Bisa beberapa berkas sekaligus.</span>
    </div>
    <div class="alat">
      <label class="small cek">Periode <input v-model="dari" type="date" class="field tgl" aria-label="Periode dari"> s.d. <input v-model="sampai" type="date" class="field tgl" aria-label="Periode sampai"></label>
      <div class="seg" role="group" aria-label="Nominal minimal">
        <span class="small muted">Minimal</span>
        <button v-for="[v, l] in BATAS" :key="v" type="button" :aria-pressed="String(batas === v)" @click="batas = v">{{ l }}</button>
      </div>
      <div class="seg" role="group" aria-label="Nominal bulat">
        <span class="small muted">Bulat kelipatan</span>
        <button v-for="[v, l] in KELIPATAN" :key="v" type="button" :aria-pressed="String(kelipatan === v)" @click="kelipatan = v">{{ l }}</button>
      </div>
    </div>
    <p class="small muted kriteria">Masuk: nominal ≥ {{ rupiah(batas) }} yang bulat (kelipatan {{ rupiah(kelipatan) }}, jadi 10.000.800 tidak masuk), atau di bawah {{ rupiah(batas) }} bila keterangannya menyebut umroh. Dibuang: setoran tunai, refund/pengembalian dana, pindah buku/pemindahan dana.</p>
    <div v-if="perluSandi" class="alat">
      <label for="smpsandi" class="small">Kata sandi PDF</label>
      <input id="smpsandi" v-model="sandi" type="password" class="field" autocomplete="off">
      <button type="button" class="btn" @click="bacaUlang">Baca ulang</button>
    </div>

    <ul v-if="berkas.length" class="daftar small">
      <li v-for="b in berkas" :key="b.nama">
        <b>{{ b.nama }}</b>
        <label class="cek">Bank <input v-model="b.bank" class="field kecil" :aria-label="`Bank untuk ${b.nama}`"></label>
        <span class="muted">{{ b.jumlah }} transaksi terbaca</span>
        <span v-if="b.galat" class="err">{{ b.galat }}</span>
      </li>
    </ul>

    <template v-if="nTrx">
      <div class="alat">
        <span class="small" aria-live="polite"><b>{{ hasil.length }}</b> dari {{ nTrx }} transaksi masuk ·
          Pendapatan {{ ringkas[0].n }} ({{ rupiah(ringkas[0].total) }}) · HPP {{ ringkas[1].n }} ({{ rupiah(ringkas[1].total) }})</span>
        <button type="button" class="btn" @click="unduh">Unduh .txt</button>
        <button type="button" class="btn" @click="salin">{{ tersalin ? 'Tersalin' : 'Salin teks' }}</button>
      </div>
      <label for="smpteks" class="sr-only">Hasil teks</label>
      <textarea id="smpteks" class="hasil" :value="teks" readonly spellcheck="false" wrap="off"></textarea>
      <p class="small muted">Pembacaan otomatis bisa salah pada format bank yang belum dikenal (arah kredit/debit, nama). Cocokkan beberapa baris dengan rekening koran aslinya sebelum dipakai; transaksi yang arahnya tidak terbaca dikumpulkan terpisah.</p>
    </template>
  </section>
</template>

<style scoped>
.smp{display:grid;gap:12px}
.small{font-size:12px}.muted{color:var(--ink-2)}.err{color:var(--strong)}
.ket{margin:4px 0 2px;max-width:820px}
header p{margin:0}
.kriteria{margin:0;max-width:820px}
.alat{display:flex;flex-wrap:wrap;gap:10px;align-items:center}
.seg{display:flex;gap:4px;align-items:center}
.seg button{border:1px solid var(--rule);background:var(--sheet);color:var(--ink-2);border-radius:16px;padding:4px 12px;cursor:pointer;font:600 12.5px var(--f-body)}
.seg button[aria-pressed="true"]{background:var(--accent);color:var(--accent-ink);border-color:var(--accent)}
.cek{display:flex;gap:5px;align-items:center}
.unggah{display:inline-block;cursor:pointer;background:var(--accent);color:var(--accent-ink);border-radius:6px;padding:8px 16px;font:700 13px var(--f-body)}
.unggah:focus-within{outline:2px solid var(--accent);outline-offset:2px}
.btn{border:1px solid var(--rule);background:var(--sheet);color:var(--ink);border-radius:6px;padding:5px 12px;cursor:pointer;font:600 12.5px var(--f-body)}
.field{min-width:180px}
.field.kecil{min-width:0;width:110px}
.field.tgl{min-width:0;width:150px}
.daftar{list-style:none;margin:0;padding:0;display:grid;gap:6px}
.daftar li{display:flex;flex-wrap:wrap;gap:10px;align-items:center}
.hasil{width:100%;min-height:420px;font:12.5px/1.45 var(--f-mono);background:var(--sheet);color:var(--ink);border:1px solid var(--rule);border-radius:6px;padding:10px;white-space:pre;overflow:auto}
</style>
