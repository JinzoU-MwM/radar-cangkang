<script setup>
// Tab Potensi Delisting di Rekomendasi Harian: delisting lewat go private dan buyback (tender offer), bukan delisting paksa
// karena pailit. Saham free float di bawah 15% yang pengendalinya tampak memilih membeli kembali saham publik daripada
// memenuhi aturan free float BEI (pengendali hampir 100%, pemegang saham menurun, laba positif, berita go private/tender).
// Dihitung server bersama rekomendasi harian (website/delisting.py); halaman ini hanya menampilkan.
// mode 'acuan' = tab Delisting (sudah/sedang go private, jadi acuan); 'calon' = tab Potensi Delisting (mirip acuan,
// masih diperdagangkan, tanpa aksi korporasi).
const props = defineProps({ d: { type: Object, default: null }, mode: { type: String, default: 'calon' } })
const n = (v, k = 1) => v == null ? '–' : Number(v).toLocaleString('id-ID', { maximumFractionDigits: k })
const rp = v => v == null ? '–' : 'Rp' + n(v, v < 200 ? 1 : 0)
const big = v => v == null ? '–' : v >= 1e12 ? `Rp${n(v / 1e12, 2)} T` : `Rp${n(v / 1e9, 0)} M`
const tgl = s => s ? new Date(String(s).slice(0, 10) + 'T00:00:00').toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }) : ''
const KUAT = { Kuat: 't-strong', Sedang: 't-warn', Lemah: 't-calm' }
const JENIS = [['peringatan', 'Peringatan free float'], ['goPrivate', 'Go private'], ['tender', 'Tender / buyback'], ['paksa', 'Pailit / delisting paksa'], ['tambah', 'Tambah saham publik'], ['sanksi', 'Suspensi']]
// Lembar saham ringkas: "4,9 jt", "<0,1 jt", "1,2 M".
const lembar = v => v == null ? '–' : v >= 1e9 ? `${n(v / 1e9, 2)} M` : v < 1e5 ? '<0,1 jt' : `${n(v / 1e6, 1)} jt`
const premi = v => v == null ? '' : `${v >= 0 ? '+' : ''}${n(v * 100, 1)}% dari harga terakhir`
const beritaDari = r => JENIS.flatMap(([k, l]) => (r.berita?.[k] || []).map(b => ({ ...b, jenis: l }))).slice(0, 3)
</script>

<template>
  <section v-if="mode === 'acuan'" class="dl" aria-label="Delisting">
    <p class="small ket">Saham yang <b>sudah atau sedang go private</b>: ada keterbukaan atau berita rencana go private/delisting sukarela, atau tender offer sukarela berharga. Daftar ini menjadi <b>acuan</b> tab Potensi Delisting: profil kepemilikannya (free float, porsi pengendali, jumlah pemegang, saham publik, pengendali asing, laba) dipakai untuk mencari saham yang mirip dan berpotensi mengikuti jejaknya.</p>
    <p v-if="!d" class="small muted">Belum dihitung; muncul pada perhitungan rekomendasi berikutnya (00.01 WIB).</p>
    <p v-else-if="!d.acuan?.length" class="small muted">Belum ada saham yang terdeteksi sedang go private.</p>
    <div v-else class="tabel">
      <table>
        <thead><tr><th>Saham</th><th class="n">Free float</th><th class="n">Saham publik</th><th>Pengendali</th><th class="n">Pemegang saham</th><th class="n">Harga terakhir</th><th class="n">Harga tender</th><th>Status</th><th>Berita</th></tr></thead>
        <tbody>
          <tr v-for="r in d.acuan" :key="r.t">
            <td><RouterLink class="ticker" :to="'/emiten/' + r.t">{{ r.t }}</RouterLink><span class="small muted nm">{{ r.nama }}</span></td>
            <td class="n">{{ n(r.ff, 2) }}%</td>
            <td class="n">{{ lembar(r.sahamPublik) }}</td>
            <td class="small">{{ r.pengendali ? `${r.pengendali[0]} ${n(r.pengendali[1], 2)}%` : '–' }}</td>
            <td class="n">{{ r.jumlahPemegang ? n(r.jumlahPemegang.n, 0) : '–' }}</td>
            <td class="n">{{ rp(r.harga) }}</td>
            <td class="n">
              <template v-if="r.hargaTender"><b>{{ rp(r.hargaTender.harga) }}</b><span v-if="r.hargaTender.premi != null" class="small nm" :class="r.hargaTender.premi >= 0 ? 'pos' : 'neg'">{{ premi(r.hargaTender.premi) }}</span>
                <span class="small muted nm">disebut {{ tgl(r.hargaTender.date) }}</span></template>
              <span v-else class="small muted">belum disebut</span>
            </td>
            <td class="small"><span class="tag" :class="r.suspen ? 't-warn' : 't-calm'">{{ r.suspen ? 'Disuspensi' : 'Diperdagangkan' }}</span><span v-if="r.suspen" class="muted nm">{{ r.suspen }}</span></td>
            <td class="small"><ul class="al"><li v-for="(b, i) in r.berita" :key="i"><span class="muted">{{ tgl(b.date) }}:</span>
              <a v-if="b.url" :href="b.url" target="_blank" rel="noopener">{{ b.title }}</a><template v-else>{{ b.title }}</template></li></ul></td>
          </tr>
        </tbody>
      </table>
    </div>
    <p class="small muted">Status suspensi dari keterbukaan terakhir (penghentian sementara yang belum dicabut; pencabutan hanya di pasar negosiasi dihitung masih disuspensi) atau dari harga dan volume yang diam 3 bulan. Harga tender diambil dari berita; pastikan di keterbukaan resmi.</p>
  </section>
  <section v-else class="dl" aria-label="Potensi delisting">
    <p class="small ket">Saham yang berpotensi <b>mengikuti jejak</b> saham di tab Delisting, masih diperdagangkan (tidak disuspensi). Calon delisting lewat <b>go private dan buyback</b> (pengendali membeli kembali saham publik lewat tender offer), bukan delisting paksa karena pailit. Kriteria: free float di bawah {{ d?.ffCalon ?? 10 }}% <b>sejak lama tanpa aksi korporasi</b> (pengendali tidak bergerak menambah saham publik dan tidak mau repot memenuhi minimum 15%), pemegang saham sedikit dan terus berkurang, saham beredar dan saham publik sedikit (buyback murah), tidak ada transaksi berarti (tidak ada yang menjual), pengendali hanya menambah dan tidak pernah menjual, pengendali hampir 100% (lebih kuat bila pengendali asing), perusahaan masih laba, sudah diperingatkan BEI soal free float tetapi belum bergerak, serta berita go private atau tender offer sukarela. Kolom "Mirip dengan" menunjukkan saham acuan yang profil kepemilikannya paling dekat. Rugi, bantahan delisting, dan berita pailit/PKPU mengurangi skor. Free float kecil karena aksi korporasi 2 tahun terakhir yang mendilusi publik atau mengganti pengendali (rights issue, private placement, refloat, inbreng, konversi utang jadi saham, penerbitan saham baru, merger, pengambilalihan, pengendali baru menurut data insider (mis. ANJT: First Resources 0% → 95,92% sejak Mei 2025), tender wajib pengendali baru, atau pernah ada lonjakan jumlah pemegang, seperti FORU) tidak dimasukkan. Skor minimal 5; skor 10 ke atas ditandai kuat.</p>
    <p v-if="d" class="small muted">{{ d.aturan }} Dinilai {{ d.dinilai }} saham; {{ d.ffKecil }} punya free float di bawah {{ d.ffCalon ?? 15 }}%<template v-if="d.acuan?.length">; {{ d.acuan.length }} sudah/sedang go private (tab Delisting)</template><template v-if="d.nDikecualikan">; {{ d.nDikecualikan }} dikecualikan karena aksi korporasi atau suspensi</template>.</p>
    <p v-if="!d" class="small muted">Daftar potensi delisting belum dihitung; muncul pada perhitungan rekomendasi berikutnya (00.01 WIB).</p>
    <p v-else-if="!d.rows?.length" class="small muted">Belum ada saham yang memenuhi syarat hari ini.</p>
    <div v-else class="tabel">
      <table>
        <thead><tr><th>Saham</th><th class="n">Skor</th><th>Mirip dengan</th><th class="n">Harga</th><th class="n">Free float</th><th class="n">Saham publik</th><th class="n">Harga tender</th><th>Pengendali</th><th class="n">Pemegang saham</th><th>Alasan</th><th>Tenggat aturan</th></tr></thead>
        <tbody>
          <tr v-for="r in d.rows" :key="r.t">
            <td><RouterLink class="ticker" :to="'/emiten/' + r.t">{{ r.t }}</RouterLink><span class="small muted nm">{{ r.nama }}</span>
              <span v-if="r.mcap" class="small muted nm">Kap. {{ big(r.mcap) }}</span></td>
            <td class="n"><b>{{ r.skor }}</b><span class="tag" :class="KUAT[r.kuat]">{{ r.kuat }}</span></td>
            <td class="small"><template v-if="r.mirip"><b>{{ r.mirip.t }}</b><span class="muted nm">{{ r.mirip.persen }}% mirip</span></template><span v-else class="muted">–</span></td>
            <td class="n">{{ rp(r.harga) }}<span v-if="r.ubah1m != null" class="small muted nm">{{ r.ubah1m > 0 ? '+' : '' }}{{ n(r.ubah1m) }}% 1B</span></td>
            <td class="n">{{ n(r.ff, 2) }}%<span class="small muted nm">{{ r.ffSumber }}</span></td>
            <td class="n">{{ lembar(r.sahamPublik) }}<span v-if="r.saham" class="small muted nm">dari {{ lembar(r.saham) }}</span></td>
            <td class="n">
              <template v-if="r.hargaTender"><b>{{ rp(r.hargaTender.harga) }}</b><span class="small nm" :class="r.hargaTender.premi >= 0 ? 'pos' : 'neg'">{{ premi(r.hargaTender.premi) }}</span>
                <span class="small muted nm">disebut {{ tgl(r.hargaTender.date) }}</span></template>
              <span v-else class="small muted">belum ada</span>
            </td>
            <td class="small">{{ r.pengendali ? `${r.pengendali[0]} ${n(r.pengendali[1], 2)}%` : '–' }}</td>
            <td class="n">{{ r.jumlahPemegang ? n(r.jumlahPemegang.n, 0) : '–' }}
              <span v-if="r.jumlahPemegang?.ubah != null" class="small nm" :class="r.jumlahPemegang.ubah < 0 ? 'neg' : 'muted'">{{ r.jumlahPemegang.ubah > 0 ? '+' : '' }}{{ n(r.jumlahPemegang.ubah * 100, 0) }}% sejak {{ tgl(r.jumlahPemegang.awalTgl) }}</span></td>
            <td class="small">
              <ul class="al"><li v-for="(x, i) in r.alasan" :key="i">{{ x }}</li></ul>
              <ul v-if="beritaDari(r).length" class="al brt">
                <li v-for="(b, i) in beritaDari(r)" :key="i"><span class="muted">{{ b.jenis }} · {{ tgl(b.date) }}:</span>
                  <a v-if="b.url" :href="b.url" target="_blank" rel="noopener">{{ b.title }}</a><template v-else>{{ b.title }}</template></li>
              </ul>
            </td>
            <td class="small">{{ r.tenggat }}</td>
          </tr>
        </tbody>
      </table>
    </div>
    <details v-if="d?.dikecualikan?.length" class="kec">
      <summary class="small">Dikecualikan: aksi korporasi atau sedang disuspensi ({{ d.nDikecualikan }})</summary>
      <ul class="small muted">
        <li v-for="x in d.dikecualikan" :key="x.t"><RouterLink :to="'/emiten/' + x.t"><b>{{ x.t }}</b></RouterLink> free float {{ n(x.ff, 2) }}%: {{ x.alasan }}</li>
      </ul>
    </details>
    <p class="small muted">Free float "perkiraan" = 100% dikurangi pemegang saham 5% ke atas (bila Stockbit tidak mencantumkan free float). Jumlah pemegang saham dari data bulanan KSEI di profil Stockbit. Emiten yang baru tercatat kurang dari setahun belum wajib memenuhi aturan ini. Harga tender diambil dari judul atau ringkasan berita; pastikan di keterbukaan resmi. Ini indikasi, bukan kepastian; keputusan go private ada di pengendali, RUPS, dan BEI. Saham calon go private bisa disuspensi selama proses, dan harga tender tidak selalu di atas harga beli Anda.</p>
  </section>
</template>

<style scoped>
.dl{display:flex;flex-direction:column;gap:8px}
.ket{margin:0;max-width:900px}
.muted{color:var(--ink-2)}.small{font-size:12px}
.tabel{overflow-x:auto;border:1px solid var(--rule);background:var(--sheet)}
table{width:100%;border-collapse:collapse}
th,td{padding:8px 10px;border-bottom:1px solid var(--rule);text-align:left;vertical-align:top}
th{font-size:11px;text-transform:uppercase;letter-spacing:.04em;color:var(--ink-2)}
.n{text-align:right;white-space:nowrap}
.nm{display:block}
.ticker{font-weight:700}
.tag{display:block;margin-top:3px;font-size:11px}
.al{margin:0;padding-left:16px}
.al li{margin:1px 0}
.brt{margin-top:6px}
.neg{color:var(--strong)}
.kec ul{margin:6px 0 0;padding-left:18px}
.pos{color:var(--good)}
</style>
