// Klasemen backdoor: emiten Monitor diurutkan seperti klasemen liga (bawaan: skor potensi gabungan), lengkap dengan status saat ini, aksi korporasi berikutnya, peringatan dini, dan perubahan
// posisi sejak hari kunjungan sebelumnya. Logika murni; tampilan di components/monitor/KlasemenTabel.vue (Monitor).
import { scoreOf, statusOf, stageOf, progressOf, posisiOf, dealOf, tlEvents, num, STAGES, SIGNALS } from './domain.js'
import { perKode } from './peringatan.js'
import { skorCangkang } from './skorCangkang.js'

const hariIni = now => {
  const t = new Date(now)
  return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`
}
const selisihHari = (a, b) => Math.round((new Date(b + 'T00:00:00') - new Date(a + 'T00:00:00')) / 864e5)

export const URUTAN = {
  potensi: { label: 'Skor potensi', f: r => [r.potensi.skor, r.skor, r.pct] },
  skor: { label: 'Skor penyaringan', f: r => [r.skor, r.pct, r.cangkang.skor] },
  progres: { label: 'Progres transaksi', f: r => [r.pct, r.skor, r.cangkang.skor] },
  cangkang: { label: 'Potensi cangkang', f: r => [r.cangkang.skor, r.skor, r.pct] },
}

// Tahap yang masih menyisakan aksi korporasi di depan (RUPSLB, injeksi aset) bernilai paling tinggi.
const POIN_TAHAP = { spa: 10, tender: 10, rupslb: 10, injeksi: 6, radar: 4, selesai: 0 }
const POIN_SIKAP = { 'Asimetri positif': 10, 'Hindari': -10 }

// Skor potensi 0–100: gabungan skor penyaringan (maks 50), skor cangkang (maks 20), tahap tersisa (maks 10),
// katalis dekat (maks 10), peringatan dini 14 hari (maks 10), dan sikap analis (+10/−10). Alasan per komponen.
export function skorPotensi({ skor, cangkang, stage, deal, agenda, peringatan = [], sikap = '' }) {
  const alasan = []
  const tambah = (poin, teks) => { if (poin) alasan.push({ poin, teks }) }
  tambah(Math.round(skor * 0.5), `Skor penyaringan ${skor} × 0,5`)
  tambah(Math.round((cangkang?.skor || 0) * 0.2), `Profil cangkang ${cangkang?.skor || 0} × 0,2`)
  tambah(deal === 'selesai' ? 0 : POIN_TAHAP[stage] ?? 0, deal === 'selesai' ? '' : 'Masih ada aksi korporasi di depan')
  if (agenda) tambah(agenda.hari <= 14 ? 10 : agenda.hari <= 30 ? 5 : 0, `Katalis dekat: ${agenda.label} ${agenda.hari} hari lagi`)
  const pw = peringatan.some(w => w.aturan.tingkat === 'tinggi') ? 10 : peringatan.some(w => w.aturan.tingkat === 'sedang') ? 5 : 0
  tambah(pw, `Keterbukaan baru: ${peringatan.map(w => w.aturan.label).join(', ')}`)
  tambah(POIN_SIKAP[sikap] || 0, `Sikap analis: ${sikap}`)
  const total = Math.max(0, Math.min(100, alasan.reduce((a, x) => a + x.poin, 0)))
  return { skor: total, tingkat: total >= 45 ? 'tinggi' : total >= 30 ? 'sedang' : 'rendah', alasan }
}

// items: store.items; ctx: { aset, verified }; updates: store.updates; jejak: posisi kunjungan sebelumnya ({ kode: pos });
// sikapOf: kode → sikap analis (pandangan-analis.json).
export function susunKlasemen(items, { ctx = {}, updates = [], jejak = {}, urut = 'potensi', sikapOf = () => '', now = Date.now() } = {}) {
  const today = hariIni(now)
  const waspada = perKode(updates, { hari: 14, now })
  const rows = (items || []).map(d => {
    const prog = progressOf(d, ctx)
    const pos = posisiOf(d, prog, ctx)
    const skor = scoreOf(d)
    const st = stageOf(d)
    // Agenda berikutnya: tanggal terdekat yang belum lewat (akhir PTW, pembayaran PTW, tonggak otomatis).
    const agenda = tlEvents(d).find(e => e.date >= today) || null
    const mcap = num(d.mcap)
    const r = {
      t: d.ticker, nama: d.name || '', item: d, skor, status: statusOf(skor), stage: st,
      // Faktor penyaringan yang terpenuhi (rincian skor saat baris dibuka).
      faktor: SIGNALS.filter(sig => sig.auto ? sig.auto(d) : (d.flags || {})[sig.id]).map(sig => ({ label: sig.short, w: sig.w })),
      tahap: STAGES.find(s => s.id === st)?.name || st, pct: prog.pct, est: !!prog.est, deal: dealOf(d, prog, ctx),
      kini: pos.now, berikut: pos.next,
      agenda: agenda && { ...agenda, hari: selisihHari(today, agenda.date) },
      peringatan: waspada.get(d.ticker) || [],
      // mcap item dalam miliar rupiah (lihat SIGNALS smallcap di domain.js).
      cangkang: skorCangkang({ mcap: mcap != null ? mcap * 1e9 : null, float: num(d.float), ctrlPct: num(d.ctrlPct) }),
      sikap: sikapOf(d.ticker) || '',
    }
    r.potensi = skorPotensi(r)
    return r
  })
  const f = (URUTAN[urut] || URUTAN.potensi).f
  rows.sort((a, b) => {
    const x = f(a), y = f(b)
    for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return y[i] - x[i]
    return a.t.localeCompare(b.t)
  })
  rows.forEach((r, i) => {
    r.pos = i + 1
    const lama = jejak[r.t]
    r.gerak = lama ? lama - r.pos : null    // positif = naik peringkat
    r.baru = !lama && Object.keys(jejak).length > 0
  })
  return rows
}

// Jejak posisi per hari: perbandingan selalu terhadap hari kunjungan sebelumnya, bukan muat ulang di hari yang sama.
// simpanan: { hari, pos, prev } dari localStorage; posisi: { kode: pos } hari ini.
export function perbaruiJejak(simpanan, posisi, now = Date.now()) {
  const hari = hariIni(now)
  if (!simpanan?.hari) return { hari, pos: posisi, prev: {} }
  if (simpanan.hari === hari) return { hari, pos: posisi, prev: simpanan.prev || {} }
  return { hari, pos: posisi, prev: simpanan.pos || {} }
}
