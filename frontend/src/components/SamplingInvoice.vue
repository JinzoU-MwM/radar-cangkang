<script setup>
// Tab Invoice halaman Sampling: invoice dari transaksi hasil sampling tab Rekening Koran, satu invoice per nama
// "Tagihan ke" (transfer beberapa kali dari nama yang sama masuk note pembayaran satu invoice). Hasil: PDF A4 tegak,
// satu invoice per halaman, tanpa kop surat (bagian atas kosong untuk kertas berkop); pratinjau memakai PDF yang sama.
// Data tetap di browser.
import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { rupiah, remarkSingkat } from '../lib/rekeningKoran.js'
import { susunInvoice, kunciTrx, namaBawaan, tanggalPendek, keIso } from '../lib/invoice.js'
import { TEMA, temaUntuk } from '../lib/invoicePdf.js'

const props = defineProps({ hasil: { type: Object, default: null } })
const BAGIAN = [{ k: 'pendapatan', nama: 'Pendapatan' }, { k: 'hpp', nama: 'HPP' }, { k: 'beban', nama: 'Beban usaha' }]
const jumlahBagian = k => props.hasil?.[k]?.rows?.length || 0
const pilih = ref('pendapatan')
const rows = computed(() => props.hasil?.[pilih.value]?.rows || [])

// Isian umum, isian per transaksi (pakai, tagihan ke), dan isian per invoice (nomor, tanggal, keterangan, pax, diskon).
const isian = reactive({ judul: 'INVOICE', pola: '{n}/RK/{bln}/{thn}', mulai: 1, uraian: '', hormat: '', ruangAtas: 40, tema: 'teal' })
const ubahTrx = reactive({}), ubahInv = reactive({})
const awal = computed(() => namaBawaan(rows.value))
const ubahT = (r, f, v) => { const k = kunciTrx(r); ubahTrx[k] = { ...(ubahTrx[k] || {}), [f]: v } }
const ubahI = (inv, f, v) => { ubahInv[inv.kunci] = { ...(ubahInv[inv.kunci] || {}), [f]: v } }
const dipakai = r => ubahTrx[kunciTrx(r)]?.pakai !== false
const kepadaDari = r => ubahTrx[kunciTrx(r)]?.kepada ?? awal.value[kunciTrx(r)] ?? ''
const daftar = computed(() => susunInvoice(rows.value, isian, ubahTrx, ubahInv))
const namaInvoice = computed(() => daftar.value.map(x => x.kepada))
const total = computed(() => daftar.value.reduce((s, x) => s + x.total, 0))

// PDF: pratinjau (invoice terpilih) diperbarui sebentar setelah isian berhenti diubah; unduh berisi semua invoice.
const lihat = ref(0), pratinjau = ref(''), sibuk = ref(false), pdfErr = ref('')
let jeda = null
async function buatPdf(isi, tema = isian.tema) {
  const [{ jsPDF }, { invoicePdf, invoicePdfName }] = await Promise.all([import('jspdf'), import('../lib/invoicePdf.js')])
  return { doc: invoicePdf(isi, { isian: { ...isian, tema } }, jsPDF), nama: invoicePdfName(isi) }
}
watch([daftar, () => ({ ...isian }), lihat], () => {
  clearTimeout(jeda)
  jeda = setTimeout(async () => {
    const inv = daftar.value[Math.min(lihat.value, daftar.value.length - 1)]
    if (pratinjau.value) URL.revokeObjectURL(pratinjau.value)
    pratinjau.value = ''
    if (!inv) return
    const i = daftar.value.indexOf(inv)
    try { pratinjau.value = String((await buatPdf([inv], temaUntuk(isian.tema, i).k)).doc.output('bloburl')) + '#toolbar=0&view=FitH' } catch (e) { pdfErr.value = 'Pratinjau gagal: ' + (e.message || e) }
  }, 400)
}, { deep: true, immediate: true })
async function unduh() {
  sibuk.value = true
  pdfErr.value = ''
  try { const { doc, nama } = await buatPdf(daftar.value); doc.save(nama) } catch (e) { pdfErr.value = 'PDF gagal dibuat: ' + (e.message || e) } finally { sibuk.value = false }
}
onBeforeUnmount(() => { clearTimeout(jeda); if (pratinjau.value) URL.revokeObjectURL(pratinjau.value) })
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
        </div>
        <div class="grid">
          <label>Judul <input v-model="isian.judul"></label>
          <label>Pola nomor <input v-model="isian.pola"></label>
          <label>Mulai nomor <input v-model.number="isian.mulai" type="number" min="1"></label>
          <label>Keterangan bawaan <input v-model="isian.uraian" placeholder="mis. Paket Umrah Reguler"></label>
          <label>Hormat kami (nama) <input v-model="isian.hormat" placeholder="nama perusahaan"></label>
          <label>Ruang kosong atas (mm) <input v-model.number="isian.ruangAtas" type="number" min="10" max="150"></label>
          <label>Tema
            <select v-model="isian.tema">
              <option v-for="t in TEMA" :key="t.k" :value="t.k">{{ t.nama }}</option>
              <option value="acak">berbeda tiap invoice</option>
            </select>
          </label>
        </div>
        <p class="small muted">Pola nomor: {n} nomor urut, {bln} bulan Romawi, {bulan} bulan 2 digit, {thn} tahun tanggal invoice. Transaksi dengan nama Tagihan ke yang sama digabung jadi satu invoice.</p>
      </div>

      <div class="kartu">
        <div class="baris">
          <b>{{ daftar.length }} invoice, total {{ rupiah(total) }}</b>
          <button type="button" class="utama" :disabled="!daftar.length || sibuk" @click="unduh">{{ sibuk ? 'Membuat PDF…' : 'Unduh PDF (A4)' }}</button>
        </div>
        <p v-if="pdfErr" class="err small">{{ pdfErr }}</p>
        <div class="tbl">
          <table>
            <thead><tr><th>Nomor</th><th>Tanggal</th><th>Tagihan ke</th><th>Keterangan</th><th>Pax</th><th class="rp">Harga satuan</th><th>Diskon</th><th class="rp">Total</th><th></th></tr></thead>
            <tbody>
              <tr v-for="(x, i) in daftar" :key="x.kunci" :class="{ pilih: i === lihat }">
                <td><input :value="x.nomor" class="sedang" aria-label="Nomor invoice" @input="ubahI(x, 'nomor', $event.target.value)"></td>
                <td><input type="date" :value="keIso(x.tgl)" aria-label="Tanggal invoice" @input="ubahI(x, 'tanggal', $event.target.value)"></td>
                <td class="nw">{{ x.kepada }} <span class="muted small">({{ x.bayar.length }}×)</span></td>
                <td><input :value="x.uraian" class="lebar" aria-label="Keterangan" @input="ubahI(x, 'uraian', $event.target.value)"></td>
                <td><input :value="x.pax" type="number" min="1" class="pendek" aria-label="Pax" @input="ubahI(x, 'pax', $event.target.value)"></td>
                <td class="rp">{{ rupiah(x.harga) }}</td>
                <td><input :value="x.diskon || ''" type="number" min="0" class="sedang" placeholder="0" aria-label="Diskon" @input="ubahI(x, 'diskon', $event.target.value)"></td>
                <td class="rp">{{ rupiah(x.total) }}</td>
                <td><button type="button" class="link" @click="lihat = i">lihat</button></td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <div v-if="pratinjau" class="kartu">
        <span class="small muted">Pratinjau: {{ daftar[Math.min(lihat, daftar.length - 1)]?.kepada }} · tema {{ temaUntuk(isian.tema, Math.min(lihat, daftar.length - 1)).nama }}</span>
        <iframe :src="pratinjau" title="Pratinjau invoice" class="pdf"></iframe>
      </div>

      <details class="kartu">
        <summary>Transaksi ({{ rows.length }}): pilih yang dipakai dan ganti nama Tagihan ke untuk memindah ke invoice lain</summary>
        <datalist id="nama-invoice"><option v-for="n in namaInvoice" :key="n" :value="n" /></datalist>
        <div class="tbl">
          <table>
            <thead><tr><th>Pakai</th><th>Tanggal</th><th class="rp">Nominal</th><th>Tagihan ke</th><th>Remark</th></tr></thead>
            <tbody>
              <tr v-for="r in rows" :key="kunciTrx(r)" :class="{ mati: !dipakai(r) }">
                <td><input type="checkbox" :checked="dipakai(r)" aria-label="Pakai transaksi ini" @change="ubahT(r, 'pakai', $event.target.checked)"></td>
                <td class="nw">{{ tanggalPendek(r.tgl) }}</td>
                <td class="rp">{{ rupiah(r.nominal) }}</td>
                <td><input :value="kepadaDari(r)" list="nama-invoice" aria-label="Tagihan ke" @change="ubahT(r, 'kepada', $event.target.value)"></td>
                <td class="small muted">{{ remarkSingkat(r.ket) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </details>
    </template>
  </section>
</template>

<style scoped>
.si{display:grid;gap:14px}
.kartu{background:var(--sheet);border:1px solid var(--rule);border-radius:10px;padding:14px 16px;display:grid;gap:10px;margin:0}
summary{cursor:pointer;font:600 13px var(--f-body)}
.baris{display:flex;flex-wrap:wrap;gap:12px 20px;align-items:flex-end}
.baris .utama{margin-left:auto}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:10px}
label{display:grid;gap:3px;font:600 12px var(--f-body);color:var(--ink-2)}
input,select{font:14px var(--f-body);color:var(--ink);background:var(--sheet-2);border:1px solid var(--rule);border-radius:6px;padding:5px 8px}
input[type=checkbox]{padding:0}
.link{border:0;background:none;color:var(--accent);cursor:pointer;padding:0;font:inherit;text-decoration:underline}
.utama{border:1px solid var(--accent);background:var(--accent);color:var(--accent-ink);border-radius:6px;padding:7px 14px;cursor:pointer;font:600 13px var(--f-body)}
.utama:disabled{opacity:.5;cursor:default}
.tbl{overflow:auto;max-height:420px}
table{width:100%;border-collapse:collapse;font-size:13px}
th,td{border-bottom:1px solid var(--rule-2);padding:4px 6px;text-align:left}
th{position:sticky;top:0;background:var(--sheet);color:var(--ink-2);font-weight:700}
td input{box-sizing:border-box;width:100%;min-width:150px}
td input.pendek,input.pendek{min-width:0;width:70px}
td input.sedang{min-width:0;width:130px}
td input.lebar{min-width:220px}
td input[type=checkbox],td input[type=date]{width:auto;min-width:0}
.rp{text-align:right;font-family:var(--f-data);white-space:nowrap}
.nw{white-space:nowrap}
tr.mati{opacity:.45}
tr.pilih td{background:var(--accent-soft)}
.pdf{width:100%;max-width:820px;height:1080px;border:1px solid var(--rule);border-radius:6px;background:var(--sheet-2)}
.small{font-size:12px}
.muted{color:var(--ink-2)}
.err{color:var(--strong)}
</style>
