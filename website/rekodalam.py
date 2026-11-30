"""Analisa mendalam untuk tiap saham rekomendasi: kondisi pasar (fase IHSG), katalis dari berita dan keterbukaan
terbaru, prospek bisnis dari laporan keuangan dan pandangan analis Radar, serta target harga fundamental (nilai wajar
analis, harga tender offer). Hanya merangkum data yang sudah ada beserta tanggal dan sumbernya; tidak menambah skor.
Logika murni tanpa akses jaringan; server.py mengumpulkan datanya lalu memanggil perkaya()."""
import re
from datetime import date, timedelta

FASE = {"turun": "Tren turun", "pulih": "Pantulan dalam tren turun", "datar": "Masa peralihan", "naik": "Tren naik"}
SARAN = {
    "turun": ["Pakai ukuran posisi lebih kecil dari biasa selama IHSG masih di bawah EMA50 dan EMA200.",
              "Ambil sebagian keuntungan di target 1; pantulan di tren turun sering berhenti di sana.",
              "Disiplin di stop dan jangan menambah posisi yang sedang rugi."],
    "pulih": ["IHSG memantul tetapi tren besar belum berbalik: masuk bertahap, jangan langsung penuh.",
              "Target 1 jadi patokan utama sampai IHSG kembali di atas EMA200."],
    "datar": ["IHSG belum punya arah: ukuran posisi sedang dan target 1 jadi patokan utama.",
              "Utamakan saham yang punya katalis sendiri, karena dorongan dari pasar lemah."],
    "naik": ["Tren IHSG mendukung: target 2 lebih realistis dicapai.",
             "Naikkan stop ke harga entry setelah target 1 tercapai supaya untung tidak habis saat koreksi."],
}
# Katalis dari judul + ringkasan berita/keterbukaan, diperiksa berurutan (jenis pertama yang cocok dipakai).
# arah: 1 positif, -1 risiko, 0 netral (perlu dicek dampaknya).
KATALIS = [
    ("risiko", "Risiko", -1, r"\bPKPU\b|pailit|gugat|suspensi|\bUMA\b|unusual market|gagal bayar|denda|sanksi|delisting|somasi|tersangka|volatilitas transaksi|ganti rugi|kasus"),
    ("insider", "Orang dalam / pemegang saham", 0, r"tambah kepemilikan|menambah kepemilikan|tambah porsi|menambah porsi|borong|kuasai|serok|"
     r"beli saham|membeli saham|jual saham|menjual saham|lepas saham|melepas saham|kurangi kepemilikan|mengurangi kepemilikan"),
    ("pengendali", "Pengendali / akuisisi", 1, r"pengendali|akuisisi|tender offer|penawaran tender|diambil ?alih|ambil ?alih|caplok|investor baru|pemegang saham baru"),
    ("proyek", "Proyek / kontrak", 1, r"kontrak|\bproyek\b|(?<!penawaran )tender(?! offer)|pesanan|order baru|kerja ?sama|kemitraan|\bMoU\b|perjanjian"),
    ("analis", "Rekomendasi analis", 1, r"rekomendasi analis|analis (jagokan|merekomendasikan|rekomendasikan)|jagokan|target harga|direkomendasikan"),
    ("aksi", "Aksi korporasi", 0, r"rights issue|right issue|\bHMETD\b|PMHMETD|PMTHMETD|private placement|stock split|reverse stock|"
     r"lepas bisnis|jual bisnis|divestasi bisnis|spin.?off|merger|penggabungan usaha"),
    ("kinerja", "Kinerja", 0, r"\blaba\b|pendapatan|penjualan|kinerja|\brugi\b|untung|\bLK\b|laporan keuangan"),
    ("dividen", "Dividen / buyback", 1, r"dividen|buyback|buy back|pembelian kembali"),
    ("ekspansi", "Ekspansi", 1, r"ekspansi|pabrik|kapasitas|smelter|ekspor|anak usaha|gerai baru|investasi baru"),
]
# Arah kinerja dibaca dari kata kerja di dekat "laba"/"rugi"/"pendapatan", bukan kata naik/turun di mana saja
# ("laba naik karena beban bunga turun" tetap positif). Diperiksa berurutan; yang pertama cocok dipakai.
_POS = "naik|melonjak|tumbuh|meningkat|bertambah|melesat|meroket|lonjak|berkurang|menyempit|mengecil"
_NEG = "turun|menurun|anjlok|merosot|tergerus|ambles|membengkak"


def _pertama(subjek: str, kata: str, lawan: str) -> str:
    """Kata kerja `kata` yang menjadi kata kerja pertama sesudah `subjek` (tidak didahului kata `lawan`)."""
    return rf"{subjek}(?: bersih)?(?:(?!\b(?:{lawan}))[^.]){{0,60}}?\b(?:{kata})"


ARAH_KINERJA = [
    (1, r"berbalik dari rugi|membalikkan posisi dari rugi|berbalik (menjadi )?(untung|laba)|kembali (cetak|catat|membukukan|mencetak) laba"),
    (-1, r"berbalik dari laba|berbalik (menjadi )?rugi"),
    (1, _pertama("rugi", "berkurang|menyempit|turun|menurun|mengecil", "membengkak|naik|bertambah|melonjak|meningkat")),
    (-1, _pertama("rugi", "membengkak|naik|bertambah|melonjak|meningkat", "berkurang|menyempit|turun|menurun|mengecil")),
    (1, _pertama("laba", "naik|melonjak|tumbuh|meningkat|bertambah|melesat|meroket|lonjak", _NEG)),
    (-1, _pertama("laba", "turun|menurun|anjlok|merosot|tergerus|ambles", "naik|melonjak|tumbuh|meningkat|bertambah|melesat|meroket|lonjak")),
    (1, _pertama("(?:pendapatan|penjualan)", "naik|melonjak|tumbuh|meningkat|bertambah", "turun|menurun|anjlok|merosot")),
    (-1, _pertama("(?:pendapatan|penjualan)", "turun|menurun|anjlok|merosot", "naik|melonjak|tumbuh|meningkat|bertambah")),
    (1, r"(kantongi|raup|cetak|catat|bukukan|membukukan) laba"),
]
HARI_KATALIS, MAKS_PER_JENIS, MAKS_KATALIS = 60, 2, 6


def fase_pasar(tek: dict | None) -> str | None:
    """Fase IHSG dari posisi harga terhadap EMA50 dan EMA200 (sama dengan Wawasan > Sesuai pasar)."""
    try:
        h, e50, e200 = float(tek["harga"]), float(tek["ema50"]), float(tek["ema200"])
    except (TypeError, KeyError, ValueError):
        return None
    if h < e200:
        return "turun" if h < e50 else "pulih"
    return "naik" if e50 > e200 and h > e50 else "datar"


def _rp(v) -> str:
    return "–" if v is None else "Rp" + f"{round(v):,}".replace(",", ".")


def _angka(v, d=0) -> str:
    s = f"{v:,.{d}f}"
    return s.replace(",", "_").replace(".", ",").replace("_", ".")


def kondisi_pasar(tek: dict | None, flow: dict | None) -> dict | None:
    fase = fase_pasar(tek)
    if not fase:
        return None
    h = float(tek["harga"])
    fakta = [f"IHSG {_angka(h)} per {tek.get('tanggal') or 'data terakhir'}, "
             f"{'di bawah' if h < tek['ema200'] else 'di atas'} EMA200 ({_angka(tek['ema200'])}) dan "
             f"{'di bawah' if h < tek['ema50'] else 'di atas'} EMA50 ({_angka(tek['ema50'])})."]
    if tek.get("tinggi52"):
        dd = (h / tek["tinggi52"] - 1) * 100
        if dd <= -10:
            fakta.append(f"Masih {_angka(-dd)}% di bawah puncak 52 minggu ({_angka(tek['tinggi52'])}).")
    asing = (flow or {}).get("asing")
    if asing:
        fakta.append(f"Asing net {'jual' if asing < 0 else 'beli'} Rp{_angka(abs(asing) / 1e9, 1)} M di bulan {(flow or {}).get('bulanNama') or 'ini'}.")
    return {"fase": fase, "label": FASE[fase], "fakta": fakta, "saran": SARAN[fase], "teknikal": tek.get("rekomendasi") or ""}


def catatan_pasar(fase: str | None, plan: dict | None) -> str:
    """Satu kalimat: apa arti fase IHSG untuk rencana saham ini (sumber entry dan target)."""
    if not fase or not plan:
        return ""
    s, t1, t2 = plan.get("sumber") or "", _rp(plan.get("tp1")), _rp(plan.get("tp2"))
    if fase == "naik":
        return f"Searah tren IHSG yang naik: target 2 ({t2}) cukup realistis; naikkan stop ke entry setelah target 1 ({t1}) tercapai."
    if fase == "turun":
        if "Momentum" in s:
            return f"Breakout saat IHSG turun lebih sering gagal: tunggu harga bertahan di atas level breakout, lalu ambil sebagian di target 1 ({t1})."
        if "Seasonality" in s:
            return f"Pola musiman bisa kalah oleh tren IHSG yang turun: posisi kecil dan ambil sebagian di target 1 ({t1})."
        return f"Rencana ini melawan tren IHSG yang turun: posisi kecil, ambil sebagian di target 1 ({t1}), target 2 ({t2}) hanya bila IHSG ikut pulih."
    return f"IHSG belum punya tren naik yang kuat: target 1 ({t1}) jadi patokan utama, target 2 ({t2}) bila pasar ikut menguat."


def jenis_katalis(teks: str) -> tuple | None:
    for k, label, arah, pola in KATALIS:
        if re.search(pola, teks, re.I):
            if k == "insider":
                arah = -1 if re.search(r"jual|lepas|kurangi|divestasi", teks, re.I) else 1
            elif k == "kinerja":
                arah = next((a for a, p in ARAH_KINERJA if re.search(p, teks, re.I)), 0)
            return k, label, arah
    return None


def katalis(berita: list[dict], hari_ini: date) -> list[dict]:
    """Berita/keterbukaan HARI_KATALIS hari terakhir yang memuat katalis, terbaru dulu; per jenis paling banyak
    MAKS_PER_JENIS dan seluruhnya paling banyak MAKS_KATALIS. Judul sama hanya dihitung sekali."""
    batas = (hari_ini - timedelta(days=HARI_KATALIS)).isoformat()
    out, per, judul = [], {}, set()
    for u in sorted(berita, key=lambda u: str(u.get("date") or ""), reverse=True):
        tg, jd = str(u.get("date") or "")[:10], (u.get("title") or "").strip()
        if not jd or tg < batas or jd.lower() in judul:
            continue
        j = jenis_katalis(f"{jd}. {u.get('summary') or ''}")
        if not j or per.get(j[0], 0) >= MAKS_PER_JENIS or (j[0] == "kinerja" and j[2] == 0):
            continue      # judul kinerja tanpa arah ("Penyampaian Laporan Keuangan") sudah tercakup di Prospek
        judul.add(jd.lower())
        per[j[0]] = per.get(j[0], 0) + 1
        out.append({"jenis": j[0], "label": j[1], "arah": j[2], "tanggal": tg, "judul": jd,
                    "ringkas": re.sub(r"\s+", " ", str(u.get("summary") or ""))[:220],
                    "sumber": u.get("source") or ("Stockbit Reports" if str(u.get("id", "")).startswith("rep") else "Stockbit"),
                    "url": u.get("url") or ""})
        if len(out) >= MAKS_KATALIS:
            break
    return out


def prospek(lk: dict | None, pandangan: dict | None) -> dict | None:
    """Prospek bisnis dari laporan keuangan terbaru dan pandangan analis Radar; arah: positif / negatif / campuran."""
    poin, skor = [], 0
    if lk:
        teks = lk.get("ringkas") or lk.get("judul") or ""
        if teks:
            poin.append(f"Laporan {lk.get('periode') or 'terbaru'} ({lk.get('tgl') or '–'}): {teks}")
        if lk.get("pendorong"):
            poin.append(f"Pendorong: {lk['pendorong']}.".replace("..", "."))
        k = lk.get("kategori")
        skor += {"berbalik": 2, "bagus": 2, "naik": 1, "turun": -1, "rugi": -2}.get(k, 0)
        pd = (lk.get("pendapatan") or {}).get("pct")
        if pd is not None:
            skor += 1 if pd > 5 else -1 if pd < -5 else 0
    if pandangan and pandangan.get("sikap"):
        rk = re.split(r"(?<=[.;])\s", pandangan.get("ringkas") or "")[0]
        poin.append(f"Pandangan analis Radar ({pandangan.get('tanggal') or pandangan.get('asOf') or 'tanpa tanggal'}): {pandangan['sikap']}." + (f" {rk}" if rk else ""))
        s = str(pandangan["sikap"]).lower()
        skor += -2 if "hindari" in s else 1 if re.search(r"menarik|akumulasi|positif", s) else 0
    if not poin:
        return None
    return {"arah": "positif" if skor >= 2 else "negatif" if skor <= -1 else "campuran", "poin": poin}


def target_fundamental(harga: float | None, pandangan: dict | None, item: dict | None) -> list[dict]:
    """Patokan harga di luar chart: nilai wajar analis Radar dan harga tender offer (bila ada)."""
    out = []
    nw = (pandangan or {}).get("nilaiWajar") or {}
    if nw.get("bawah") and nw.get("atas"):
        ket = f"Nilai wajar analis Radar {_rp(nw['bawah'])}–{_rp(nw['atas'])}"
        if harga:
            ket += (f"; harga kini {_angka((harga / nw['atas'] - 1) * 100)}% di atas batas atas" if harga > nw["atas"]
                    else f"; harga kini {_angka((1 - harga / nw['bawah']) * 100)}% di bawah batas bawah" if harga < nw["bawah"]
                    else "; harga kini di dalam rentang")
        out.append({"jenis": "nilaiWajar", "bawah": nw["bawah"], "atas": nw["atas"], "teks": ket + ".", "metode": nw.get("metode") or ""})
    td = (item or {}).get("tender") or {}
    if td.get("price"):
        per = f" periode {td['start']}–{td['end']}" if td.get("start") and td.get("end") else ""
        selisih = f", {_angka((td['price'] / harga - 1) * 100, 1)}% dari harga kini" if harga else ""
        out.append({"jenis": "tender", "harga": td["price"], "teks": f"Harga tender offer {_rp(td['price'])}{per}{selisih}."})
    return out


def perkaya(res: dict, tek: dict | None = None, flow: dict | None = None, berita: dict | None = None,
            lk: dict | None = None, pandangan: dict | None = None, items: dict | None = None,
            hari_ini: date | None = None) -> dict:
    """Tambahkan res["pasar"] dan r["dalam"] untuk setiap saham di rows dan hsc."""
    hari_ini = hari_ini or date.today()
    ps = kondisi_pasar(tek, flow)
    res["pasar"] = ps
    for r in (res.get("rows") or []) + (res.get("hsc") or []):
        t = r["t"]
        kt = katalis((berita or {}).get(t) or [], hari_ini)
        r["dalam"] = {
            "katalis": kt,
            "prospek": prospek((lk or {}).get(t), (pandangan or {}).get(t)),
            "target": target_fundamental(r.get("harga"), (pandangan or {}).get(t), (items or {}).get(t)),
            "pasar": catatan_pasar(ps and ps["fase"], r.get("plan")),
            "ringkas": {"positif": sum(k["arah"] > 0 for k in kt), "risiko": sum(k["arah"] < 0 for k in kt)},
        }
    return res
