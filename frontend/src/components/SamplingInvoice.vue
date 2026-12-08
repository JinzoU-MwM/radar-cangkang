<script setup>
// Tab Invoice halaman Sampling: satu invoice per transaksi hasil sampling tab Rekening Koran, dengan kop surat yang
// diunggah (gambar, atau halaman pertama PDF). Nomor, kepada, dan uraian bisa diisi sesuai permintaan; tanggal dan
// jumlah mengikuti transaksi. Cetak lewat dialog cetak browser (bisa disimpan sebagai PDF). Kop dan data tetap di browser.
import { computed, onBeforeUnmount, reactive, ref } from 'vue'
import { rupiah, namaPihak, remarkSingkat } from '../lib/rekeningKoran.js'
import { susunInvoice, kunciTrx, tanggalPanjang } from '../lib/invoice.js'
import InvoiceHalaman from './InvoiceHalaman.vue'

const props = defineProps({ hasil: { type: Object, default: null } })
const BAGIAN = [{ k: 'pendapatan', nama: 'Pendapatan' }, { k: 'hpp', nama: 'HPP' }, { k: 'beban', nama: 'Beban usaha' }]
const jumlahBagian = k => props.hasil?.[k]?.rows?.length || 0
const pilih = ref('pendapatan')
const rows = computed(() => props.hasil?.[pilih.value]?.rows || [])

// Kop surat: gambar dipakai langsung; PDF dirender halaman pertamanya menjadi gambar.
const kop = ref(''), kopNama = ref(''), kopErr = ref('')
async function unggahKop(e) {
  const file = e.target.files?.[0]
  e.target.value = ''
  if (!file) return
  kopErr.value = ''
  try {
    if (/pdf$/i.test(file.type) || /\.pdf$/i.test(file.name)) {
      const pdfjs = await import('pdfjs-dist')
      pdfjs.GlobalWorkerOptions.workerSrc = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default
      const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise
      const hal = await doc.getPage(1)
      const vp = hal.getViewport({ scale: 2 })
      const c = document.createElement('canvas')
      c.width = vp.width
      c.height = vp.height
      await hal.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise
      kop.value = c.toDataURL('image/png')
    } else if (/^image\//.test(file.type)) {
      kop.value = await new Promise((ok, gagal) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = gagal; r.readAsDataURL(file) })
    } else throw new Error('Kop surat harus gambar (PNG/JPG) atau PDF.')
    kopNama.value = file.name
  } catch (err) { kopErr.value = err.message || String(err) }
}
const hapusKop = () => { kop.value = ''; kopNama.value = '' }

// Isian umum invoice, dan isian per transaksi (kepada, uraian, dipakai atau tidak).
const isian = reactive({ judul: 'INVOICE', pola: 'INV/{n}/{bln}/{thn}', mulai: 1, uraian: '', catatan: '', kota: '', jabatan: '', penanda: '' })
const ubah = reactive({})
const ubahBaris = (r, f, v) => { const k = kunciTrx(r); ubah[k] = { ...(ubah[k] || {}), [f]: v } }
const dipakai = r => ubah[kunciTrx(r)]?.pakai !== false
const nilai = (r, f) => ubah[kunciTrx(r)]?.[f] ?? (f === 'kepada' ? (r.kelompok || namaPihak(r.ket)) : (isian.uraian || remarkSingkat(r.ket)))
const daftar = computed(() => susunInvoice(rows.value, isian, ubah))
const nomorDari = computed(() => Object.fromEntries(daftar.value.map(x => [x.kunci, x.nomor])))
const total = computed(() => daftar.value.reduce((s, x) => s + x.jumlah, 0))

// Cetak: hanya salinan invoice di <body> yang tampil saat mencetak, satu invoice per halaman.
const lepas = () => document.body.classList.remove('cetak-invoice')
function cetak() {
  document.body.classList.add('cetak-invoice')
  window.addEventListener('afterprint', lepas, { once: true })
  window.print()
}
onBeforeUnmount(lepas)
</script>

<template>
  <section class="si">
    <p v-if="!hasil" class="kartu small muted">Unggah rekening koran dan isi target di tab Rekening Koran dulu. Invoice dibuat dari transaksi hasil sampling di sana.</p>
    <template v-else>
      <div class="kartu">
        <div class="baris">
          <label>Bagian
            <select v-model="pilih">
              <option v-for="b in BAGIAN" :key="b.k" :value="b.k" :disabled="!jumlahBagian(b.k)">{{ b.nama }} ({{ jumlahBagian(b.k) }} transaksi)</option>
            </select>
          </label>
          <label class="kopin">Kop surat (gambar atau PDF)
            <input type="file" accept="image/png,image/jpeg,application/pdf,.pdf" @change="unggahKop">
          </label>
          <span v-if="kopNama" class="small muted">{{ kopNama }} <button type="button" class="link" @click="hapusKop">hapus</button></span>
        </div>
        <p v-if="kopErr" class="err small">{{ kopErr }}</p>
        <div class="grid">
          <label>Judul <input v-model="isian.judul"></label>
          <label>Pola nomor <input v-model="isian.pola"></label>
          <label>Mulai nomor <input v-model.number="isian.mulai" type="number" min="1"></label>
          <label>Uraian bawaan <input v-model="isian.uraian" placeholder="kosong: remark transaksi"></label>
          <label>Kota <input v-model="isian.kota"></label>
          <label>Jabatan <input v-model="isian.jabatan"></label>
          <label>Nama penanda tangan <input v-model="isian.penanda"></label>
        </div>
        <label>Catatan di bawah invoice <textarea v-model="isian.catatan" rows="2" placeholder="mis. pembayaran ke rekening …"></textarea></label>
        <p class="small muted">Pola nomor: {n} nomor urut, {bln} bulan Romawi, {bulan} bulan 2 digit, {thn} tahun transaksi.</p>
      </div>

      <div class="kartu">
        <div class="baris">
          <b>{{ daftar.length }} invoice, total {{ rupiah(total) }}</b>
          <button type="button" class="utama" :disabled="!daftar.length" @click="cetak">Cetak / simpan PDF</button>
        </div>
        <div class="tbl">
          <table>
            <thead><tr><th>Pakai</th><th>Nomor</th><th>Tanggal</th><th class="rp">Jumlah</th><th>Kepada</th><th>Uraian</th></tr></thead>
            <tbody>
              <tr v-for="r in rows" :key="kunciTrx(r)" :class="{ mati: !dipakai(r) }">
                <td><input type="checkbox" :checked="dipakai(r)" aria-label="Buat invoice untuk transaksi ini" @change="ubahBaris(r, 'pakai', $event.target.checked)"></td>
                <td class="nw">{{ nomorDari[kunciTrx(r)] || '–' }}</td>
                <td class="nw">{{ tanggalPanjang(r.tgl) }}</td>
                <td class="rp">{{ rupiah(r.nominal) }}</td>
                <td><input :value="nilai(r, 'kepada')" aria-label="Kepada" @input="ubahBaris(r, 'kepada', $event.target.value)"></td>
                <td><input :value="nilai(r, 'uraian')" class="lebar" aria-label="Uraian" @input="ubahBaris(r, 'uraian', $event.target.value)"></td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <div v-if="daftar.length" class="pratinjau">
        <p class="small muted">Pratinjau invoice pertama{{ daftar.length > 1 ? `; semua ${daftar.length} invoice ikut dicetak, satu per halaman` : '' }}.</p>
        <InvoiceHalaman :inv="daftar[0]" :kop="kop" :isian="isian" />
      </div>
      <Teleport to="body">
        <div class="inv-cetak">
          <InvoiceHalaman v-for="x in daftar" :key="x.kunci" :inv="x" :kop="kop" :isian="isian" />
        </div>
      </Teleport>
    </template>
  </section>
</template>

<style scoped>
.si{display:grid;gap:14px}
.kartu{background:var(--sheet);border:1px solid var(--rule);border-radius:10px;padding:14px 16px;display:grid;gap:10px;margin:0}
.baris{display:flex;flex-wrap:wrap;gap:12px 20px;align-items:flex-end}
.baris .utama{margin-left:auto}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:10px}
label{display:grid;gap:3px;font:600 12px var(--f-body);color:var(--ink-2)}
input,select,textarea{font:14px var(--f-body);color:var(--ink);background:var(--sheet-2);border:1px solid var(--rule);border-radius:6px;padding:5px 8px}
input[type=checkbox]{padding:0}
.kopin input{border:0;background:none;padding:0}
.link{border:0;background:none;color:var(--accent);cursor:pointer;padding:0;font:inherit;text-decoration:underline}
.utama{border:1px solid var(--accent);background:var(--accent);color:var(--accent-ink);border-radius:6px;padding:7px 14px;cursor:pointer;font:600 13px var(--f-body)}
.utama:disabled{opacity:.5;cursor:default}
.tbl{overflow:auto;max-height:420px}
table{width:100%;border-collapse:collapse;font-size:13px}
th,td{border-bottom:1px solid var(--rule-2);padding:4px 6px;text-align:left}
th{position:sticky;top:0;background:var(--sheet);color:var(--ink-2);font-weight:700}
td input{width:100%;box-sizing:border-box;min-width:140px}
td input[type=checkbox]{width:auto;min-width:0}
td input.lebar{min-width:240px}
.rp{text-align:right;font-family:var(--f-data);white-space:nowrap}
.nw{white-space:nowrap}
tr.mati{opacity:.45}
.pratinjau{display:grid;gap:8px;justify-items:start}
.small{font-size:12px}
.muted{color:var(--ink-2)}
.err{color:var(--strong)}
</style>

<style>
/* Salinan cetak di <body>: tersembunyi di layar; saat mencetak hanya ini yang tampil, satu invoice per halaman. */
.inv-cetak{display:none}
@media print{
  body.cetak-invoice > *:not(.inv-cetak){display:none !important}
  body.cetak-invoice > .inv-cetak{display:block}
  .inv-cetak .inv-hal{max-width:none;border:0;padding:0;break-after:page}
  .inv-cetak .inv-hal:last-child{break-after:auto}
}
</style>
