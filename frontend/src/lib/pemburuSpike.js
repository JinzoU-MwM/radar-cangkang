// Pemburu Spike (tab Rekomendasi): kelompok dan bacaan per saham dari /api/spike (website/spike.py). Bacaan memakai
// angka uji balik apa adanya; sinyal broker yang belum bisa diuji balik dinilai maju lewat rapor (hasil 10 hari).

const n1 = v => Number(v).toLocaleString('id-ID', { maximumFractionDigits: 1 })
export const rpRingkas = v => v >= 1e12 ? `Rp${n1(v / 1e12)} T` : v >= 1e9 ? `Rp${n1(v / 1e9)} M` : v >= 1e6 ? `Rp${n1(v / 1e6)} jt` : `Rp${n1(v)}`
export const BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']

// Logika bandar lawan ritel (sama dengan spike.bandar_ritel): bandar = broker bukan ritel. Bandar net beli >= 15%
// nilai beli = akumulasi (ritel yang melepas); bandar net jual >= 15% = distribusi (barang dibagi ke ritel).
export function bandarRitel(rk) {
  if (!rk || rk.bandarNet == null) return null
  const rasio = rk.totBeli ? rk.bandarNet / rk.totBeli : 0
  return { bandar: rk.bandarNet, ritel: rk.ritelNet ?? 0, rasio: Math.round(rasio * 100),
    baca: rasio >= 0.15 ? 'akumulasi' : rasio <= -0.15 ? 'distribusi' : 'seimbang' }
}
export const netRp = v => v == null ? '' : `${v >= 0 ? '+' : '−'}${rpRingkas(Math.abs(v))}`

// Kelompok tampilan. uji = kunci UJI/rapor di server; cocok(x) = saham masuk kelompok.
export const KELOMPOK = [
  { k: 'masuk', l: 'Penggerak masuk', uji: 'penggerakMasuk', ket: 'Broker yang biasa memimpin beli saat saham ini naik sedang ada di 3 pembeli teratas 10 hari terakhir.',
    cocok: x => x.tanda?.status === 'masuk' && x.kategori !== 'lari' },
  { k: 'merah', l: 'Breakout saat IHSG merah', uji: 'breakoutMerah', ket: 'Tembus tertinggi 20 hari dengan volume ≥2× rata-rata saat IHSG turun ≥0,5%.',
    cocok: x => x.kategori === 'breakout' && x.ihsgMerah },
  { k: 'breakout', l: 'Breakout', uji: 'breakout', ket: 'Tembus tertinggi 20 hari dengan volume ≥2× rata-rata.',
    cocok: x => x.kategori === 'breakout' && !x.ihsgMerah },
  { k: 'calon', l: 'Calon breakout', uji: 'calon', ket: 'Dalam 5% di bawah tertinggi 20 hari, volume 5 hari di atas rata-rata 60 hari, harga belum lari.',
    cocok: x => x.kategori === 'calon' },
  { k: 'tidur', l: 'Tidur', uji: 'tidur', ket: 'Sering naik ≥10% (≥3 kali dalam 60 hari) tetapi sedang sepi: rentang sempit, volume rendah, dekat MA20.',
    cocok: x => x.kategori === 'tidur' },
  { k: 'lari', l: 'Sudah lari', uji: 'lari', ket: 'Sudah naik ≥30% dari dasar 10 hari, ARA, atau naik ≥15% hari ini. Jangan kejar.',
    cocok: x => x.kategori === 'lari' },
  { k: 'semua', l: 'Semua sering spike', uji: 'acak', ket: 'Semua saham Rp50–1.000 dengan ≥3 hari naik ≥10% dalam 120 hari bursa atau berkategori.',
    cocok: () => true },
]

export function kelompokkan(rows) {
  const out = Object.fromEntries(KELOMPOK.map(g => [g.k, []]))
  for (const x of rows || []) for (const g of KELOMPOK) if (g.cocok(x)) out[g.k].push(x)
  return out
}

// Statistik kelompok: uji balik (UJI) dan rapor sinyal yang sudah dinilai (bila ada).
export function statKelompok(g, uji = {}, rapor = {}) {
  const u = uji[g.uji], r = rapor[g.uji]
  return { uji: u || null, rapor: r && r.n ? r : null }
}

const persen = s => s ? `${n1(s.naik ?? s.pNaik)}% naik ≥15%, ${n1(s.turun ?? s.pTurun)}% turun ≥10% dalam 10 hari bursa (n=${s.n.toLocaleString('id-ID')})` : ''

// Bacaan satu saham: daftar kalimat { teks, nada: 'baik'|'waspada'|'netral' } dari data server.
export function bacaan(x, { uji = {}, jenisBroker = {} } = {}) {
  const out = []
  const tambah = (teks, nada = 'netral') => out.push({ teks, nada })
  const ritel = k => jenisBroker[k] === 'ritel'

  if (x.kategori === 'lari') {
    tambah(`Sudah naik ${n1(x.dariDasar10)}% dari dasar 10 hari${x.araKini ? ' dan ARA hari ini' : ''}. Jangan kejar: ` +
      `setelah lonjakan seperti ini ${persen(uji.lari)}.`, 'waspada')
  } else if (x.kategori === 'breakout') {
    const u = x.ihsgMerah ? uji.breakoutMerah : uji.breakout
    tambah(`Tembus tertinggi 20 hari dengan volume ${n1(x.volRasio)}× rata-rata${x.ihsgMerah ? ` saat IHSG ${n1(x.ihsg)}%` : ''}. ` +
      `Uji balik: ${persen(u)}.`, x.ihsgMerah ? 'baik' : 'netral')
  } else if (x.kategori === 'calon') {
    tambah(`${n1(x.keTinggi20)}% di bawah tertinggi 20 hari, volume 5 hari ${n1(x.vol5_60)}× rata-rata 60 hari. ` +
      `Uji balik calon breakout saja: ${persen(uji.calon)}; tidak lebih baik dari acak tanpa tanda broker.`)
  } else if (x.kategori === 'tidur') {
    tambah(`Sedang sepi: rentang 10 hari ${n1(x.rng10)}%, volume 5 hari ${n1(x.vol5_60)}× rata-rata 60 hari. ` +
      `Uji balik: ${persen(uji.tidur)}. Risiko turunnya lebih kecil, peluang naiknya tidak lebih besar.`)
  }

  const pg = x.penggerak, td = x.tanda
  if (pg) {
    const dasar = `Broker penggerak ${pg.kode}${ritel(pg.kode) ? ' (ritel)' : ''}: ada di 3 pembeli teratas ${pg.hadir} dari ${pg.dari} fase naik terakhir`
    if (td?.status === 'masuk') {
      const sel = td.avg && x.harga ? ` Harga kini ${n1(Math.abs(x.harga / td.avg - 1) * 100)}% ${x.harga >= td.avg ? 'di atas' : 'di bawah'} rata-rata belinya (Rp${n1(td.avg)}).` : ''
      tambah(`${dasar}. 10 hari terakhir ${pg.kode} pembeli ke-${td.peringkat} (${rpRingkas(td.val)}): tanda sudah masuk lagi.${sel}`, 'baik')
    } else if (td?.status === 'keluar') {
      tambah(`${dasar}. 10 hari terakhir ${pg.kode} justru penjual ke-${td.peringkat} (${rpRingkas(td.val)}): penggerak sedang keluar.`, 'waspada')
    } else if (td?.status === 'pendamping') {
      tambah(`${dasar}. Belum masuk 10 hari terakhir, tetapi pendampingnya ${td.lain.join(', ')} sudah di 3 pembeli teratas.`)
    } else {
      tambah(`${dasar}. Belum terlihat di 3 pembeli atau penjual teratas 10 hari terakhir.`)
    }
    if (pg.pelepas && pg.pelepas !== pg.kode) tambah(`Broker yang biasanya menjual saat harga naik (ambil untung): ${pg.pelepas}.`)
  }

  // Bandar lawan ritel: 10 hari terakhir, kebiasaan di fase naik, dan kebiasaan 10 hari sebelum naik.
  const kini = bandarRitel(x.kini)
  if (kini?.baca === 'akumulasi') {
    tambah(`10 hari terakhir bandar menampung: net beli ${rpRingkas(kini.bandar)}, ritel net ${kini.ritel < 0 ? 'jual' : 'beli'} ${rpRingkas(Math.abs(kini.ritel))}` +
      `${x.sifatKini?.konsentrasi ? `; 3 pembeli teratas menguasai ${x.sifatKini.konsentrasi}% nilai beli` : ''}.`, 'baik')
  } else if (kini?.baca === 'distribusi') {
    tambah(`10 hari terakhir bandar membagi barang ke ritel: bandar net jual ${rpRingkas(-kini.bandar)}, ritel net beli ${rpRingkas(Math.max(0, kini.ritel))}. ` +
      'Kenaikan dalam kondisi ini rawan berbalik.', 'waspada')
  } else if (kini) {
    tambah(`10 hari terakhir bandar dan ritel seimbang (bandar ${netRp(kini.bandar)}, ritel ${netRp(kini.ritel)}).`)
  }
  const naikB = (x.faseBroker || []).filter(f => f.jenis === 'naik' && f.broker).map(f => bandarRitel(f.broker)).filter(Boolean)
  if (naikB.length) {
    const nb = naikB.filter(z => z.baca === 'akumulasi').length, nd = naikB.filter(z => z.baca === 'distribusi').length
    tambah(`Di ${naikB.length} fase naik terakhir: ${nb} digerakkan bandar (bandar net beli)` +
      `${nd ? `, ${nd} kali bandar justru jualan ke ritel saat harga naik` : ''}` +
      `${naikB.length - nb - nd ? `, ${naikB.length - nb - nd} seimbang` : ''}.`, nd > nb ? 'waspada' : 'netral')
  }
  const pp = x.polaPra
  if (pp?.n) {
    const pola = pp.bandarBeli * 2 >= pp.n
    const sama = pola && kini?.baca === 'akumulasi'
    tambah(`10 hari sebelum ${pp.n} kenaikan terakhir: bandar sudah net beli ${pp.bandarBeli} kali` +
      `${pg ? `, penggerak ${pg.kode} sudah di 3 pembeli teratas ${pp.penggerakMasuk} kali` : ''}.` +
      `${sama ? ' Pola yang sama terlihat 10 hari terakhir.' : pola ? ' Pola itu belum terlihat 10 hari terakhir.' : ''}`, sama ? 'baik' : 'netral')
  }

  const sk = x.siklus
  if (sk?.n >= 3 && sk.medianJarak) {
    tambah(`${sk.n} episode naik ≥10% dalam setahun, jarak tengah ${sk.medianJarak} hari bursa; terakhir ${sk.sejak} hari bursa lalu. ` +
      'Waktu siklus saja tidak terbukti menambah peluang (uji balik), jadi pakai sebagai jadwal pantau, bukan sinyal beli.')
  }
  const musim = (x.musim || []).filter(m => m.n >= 5 && m.prob >= 70).sort((a, b) => b.prob - a.prob || b.median - a.median).slice(0, 3)
  if (musim.length) tambah(`Bulan yang biasanya naik: ${musim.map(m => `${BULAN[m.bulan - 1]} (${m.prob}% dari ${m.n} tahun, median ${n1(m.median)}%)`).join(', ')}.`)
  const ramai = Object.entries(sk?.bulan || {}).sort((a, b) => b[1] - a[1])
  if (ramai.length && ramai[0][1] >= 2) tambah(`Setahun terakhir paling sering spike di ${ramai.filter(z => z[1] === ramai[0][1]).map(z => BULAN[z[0] - 1]).join(', ')} (${ramai[0][1]} episode).`)
  return out
}

// Ringkas fase untuk garis waktu: titik harga (c0 fase pertama lalu c1 tiap fase) dan skala 0..1 untuk SVG.
export function titikFase(fase) {
  if (!fase?.length) return []
  const p = [{ d: fase[0].dari, c: fase[0].c0 }, ...fase.map(f => ({ d: f.ke, c: f.c1, jenis: f.jenis }))]
  const lo = Math.min(...p.map(z => z.c)), hi = Math.max(...p.map(z => z.c))
  return p.map((z, i) => ({ ...z, x: p.length > 1 ? i / (p.length - 1) : 0, y: hi > lo ? (z.c - lo) / (hi - lo) : 0.5 }))
}

// Analisa satu saham (/api/spike-analisa): siapa masuk di harga berapa per jendela (hari ini, 5, 20 hari bursa).
export const JENDELA = [['hari', 'Hari ini'], ['lima', '5 hari'], ['duapuluh', '20 hari']]
export const PELAKU = [['bandar', 'Bandar'], ['bigMoney', 'Big money (asing)'], ['ritel', 'Ritel']]

// Sel tabel pelaku: { net, avg, kode, arah: 'beli'|'jual'|null } per pelaku per jendela.
export function selPelaku(rk, pelaku) {
  const g = rk?.grup?.[pelaku]
  if (!g) return null
  if (pelaku === 'bandar') return g.beli ? { net: g.beli, avg: g.avgBeli, kode: g.kode, arah: 'beli' } : null
  if (!g.beli && !g.jual) return null
  const beli = g.net >= 0
  return { net: g.net, avg: beli ? g.avgBeli : g.avgJual, kode: beli ? g.kodeBeli : g.kodeJual, arah: beli ? 'beli' : 'jual' }
}

// Bacaan singkat analisa: posisi harga terhadap modal bandar, arah big money dan ritel 5 hari, status rencana.
export function bacaAnalisa(a) {
  const out = []
  const tambah = (teks, nada = 'netral') => out.push({ teks, nada })
  const b20 = selPelaku(a?.broker?.duapuluh, 'bandar')
  if (b20?.avg && a.harga) {
    const sel = (a.harga / b20.avg - 1) * 100
    tambah(`Bandar (${b20.kode.join(', ')}) mengumpulkan 20 hari terakhir di rata-rata Rp${n1(b20.avg)}; harga kini ` +
      `${n1(Math.abs(sel))}% ${sel >= 0 ? 'di atas' : 'di bawah'} modal itu.` +
      (sel < 0 ? ' Bandar masih rugi di posisi ini, biasanya harga dijaga.' : sel > 25 ? ' Bandar sudah untung besar, rawan ambil untung.' : ''),
    sel < 0 ? 'baik' : sel > 25 ? 'waspada' : 'netral')
  }
  const bm = selPelaku(a?.broker?.lima, 'bigMoney'), rt = selPelaku(a?.broker?.lima, 'ritel')
  if (bm) tambah(`Big money (asing) 5 hari net ${bm.arah} ${rpRingkas(Math.abs(bm.net))}${bm.avg ? ` di rata-rata Rp${n1(bm.avg)}` : ''}.`, bm.arah === 'beli' ? 'baik' : 'waspada')
  if (rt) tambah(`Ritel 5 hari net ${rt.arah} ${rpRingkas(Math.abs(rt.net))}${rt.avg ? ` di rata-rata Rp${n1(rt.avg)}` : ''}` +
    `${rt.arah === 'beli' && bm?.arah !== 'beli' ? ': ritel yang menampung, waspada distribusi.' : '.'}`, rt.arah === 'beli' ? 'waspada' : 'netral')
  const rc = a?.rencana
  if (rc) {
    if (rc.status === 'tunggu koreksi') tambah(`Harga sudah jauh dari area beli: tunggu koreksi ke Rp${n1(rc.entryLo)}–${n1(rc.entryHi)}.`, 'waspada')
    else if (rc.status === 'tunggu konfirmasi') tambah('Chart lemah: tunggu konfirmasi (harga kembali di atas MA20 dengan volume) sebelum masuk.', 'waspada')
    if (!rc.layak) tambah(`R:R ${rc.rr ?? '–'} (di bawah 1): jarak ke target 1 lebih pendek dari jarak ke stop, kurang layak.`, 'waspada')
  }
  return out
}
