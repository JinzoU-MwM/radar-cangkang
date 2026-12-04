"""Pemburu Spike: penyaringan harian saham yang sering naik >= 10%/ARA, dibaca dari candle harian 1 tahun dan
ringkasan broker (marketdetectors). Fungsi murni tanpa HTTP agar bisa diuji; server mengumpulkan data.

Isi per saham:
- ringkasan: jumlah hari naik >= 10% dan ARA (120 bar), rentang 10 hari, volume 5/60 hari, posisi terhadap MA20;
- kategori: "lari" (sudah naik jauh, jangan kejar), "breakout" (tembus tertinggi 20 hari bervolume), "calon"
  (dalam 5% dari tertinggi 20 hari, volume mulai naik), "tidur" (sering spike tapi sedang sepi);
- fase naik/turun (zigzag harga penutupan) dan siklus episode spike (jarak antarepisode, sudah berapa hari sepi);
- broker per fase: pembeli/penjual teratas tiap fase naik dan turun, broker penggerak (paling sering memimpin beli
  saat naik), apakah penggerak itu sedang masuk lagi, dan sifat breakout (akumulasi atau distribusi).

Semua angka adalah pola historis, bukan ramalan. Hasil uji balik ada di UJI dan ditampilkan apa adanya di antarmuka;
sinyal broker (belum bisa diuji balik) dinilai maju lewat catat_sinyal() dan rapor().
"""
from __future__ import annotations

from statistics import median

UJI = {   # uji balik ringkas() pada 201 saham <= Rp1.000, ~12 bulan, 10 hari bursa ke depan (4 Des 2026)
    "acak": {"n": 21473, "naik": 20.2, "turun": 31.1},
    "breakoutMerah": {"n": 44, "naik": 40.9, "turun": 31.8},
    "breakout": {"n": 164, "naik": 17.7, "turun": 24.4},
    "calon": {"n": 286, "naik": 16.8, "turun": 27.6},
    "tidur": {"n": 459, "naik": 21.4, "turun": 15.7},
    "lari": {"n": 1887, "naik": 24.3, "turun": 51.8},
    "tempo": {"n": 1361, "naik": 23.6, "turun": 31.3},
}


def batas_ara(prev: float) -> float:
    """Batas ARA menurut harga sebelumnya (BEI): <= 200 35%, <= 5.000 25%, di atasnya 20%."""
    return 0.35 if prev <= 200 else 0.25 if prev <= 5000 else 0.20


def bersih(bars: list[dict]) -> list[dict]:
    return [b for b in bars or [] if (b.get("c") or 0) > 0]


def fase(bars: list[dict], ambang: float = 0.20) -> list[dict]:
    """Zigzag harga penutupan: arah berbalik bila harga bergerak >= ambang dari titik ekstrem terakhir.
    Hasil kronologis [{jenis: naik|turun, dari, ke, c0, c1, pct, hari, berjalan}]. Segmen terakhir (berjalan=True)
    adalah gerak sejak ekstrem terakhir yang belum mencapai ambang balik."""
    b = bersih(bars)
    if len(b) < 10:
        return []
    hi = lo = 0
    arah, mulai = 0, 0
    for i in range(1, len(b)):
        if b[i]["c"] > b[hi]["c"]:
            hi = i
        if b[i]["c"] < b[lo]["c"]:
            lo = i
        if b[hi]["c"] / b[lo]["c"] - 1 >= ambang:
            arah, mulai = (1 if hi > lo else -1), i
            break
    if not arah:
        return []
    piv = [lo if arah == 1 else hi]
    ext = hi if arah == 1 else lo
    for i in range(mulai + 1, len(b)):
        c = b[i]["c"]
        if arah == 1:
            if c > b[ext]["c"]:
                ext = i
            elif c <= b[ext]["c"] * (1 - ambang):
                piv.append(ext)
                arah, ext = -1, i
        else:
            if c < b[ext]["c"]:
                ext = i
            elif c >= b[ext]["c"] * (1 + ambang):
                piv.append(ext)
                arah, ext = 1, i
    piv.append(ext)
    if ext != len(b) - 1:
        piv.append(len(b) - 1)

    def seg(a, z, jalan):
        pct = (b[z]["c"] / b[a]["c"] - 1) * 100
        return {"jenis": "naik" if pct > 0 else "turun", "dari": b[a]["d"], "ke": b[z]["d"], "c0": b[a]["c"],
                "c1": b[z]["c"], "pct": round(pct, 1), "hari": z - a, "berjalan": jalan}
    return [seg(piv[k - 1], piv[k], k == len(piv) - 1) for k in range(1, len(piv)) if piv[k] > piv[k - 1]]


def episode(bars: list[dict], naik: float = 0.10, jeda: int = 5) -> list[dict]:
    """Episode spike: hari naik >= 10% yang berjarak < jeda bar digabung jadi satu episode.
    [{mulai, akhir, hari: jumlah hari spike, ara: jumlah hari ARA, i: indeks bar mulai, pct: naik close-ke-close}]"""
    b = bersih(bars)
    out = []
    for i in range(1, len(b)):
        r = b[i]["c"] / b[i - 1]["c"] - 1
        if r < naik:
            continue
        ara = r >= batas_ara(b[i - 1]["c"]) - 0.005
        if out and i - out[-1]["_z"] < jeda:
            e = out[-1]
            e.update(akhir=b[i]["d"], _z=i, hari=e["hari"] + 1, ara=e["ara"] + ara,
                     pct=round((b[i]["c"] / b[e["i"] - 1]["c"] - 1) * 100, 1))
        else:
            out.append({"mulai": b[i]["d"], "akhir": b[i]["d"], "i": i, "_z": i, "hari": 1, "ara": int(ara),
                        "pct": round(r * 100, 1)})
    for e in out:
        e.pop("_z")
    return out


def siklus(bars: list[dict]) -> dict:
    """Jarak antarepisode spike (hari bursa) dan sudah berapa hari sejak episode terakhir.
    jatuhTempo: minimal 3 episode dan hari sepi sudah >= 80% median jarak (pola historis, bukan kepastian)."""
    b = bersih(bars)
    ep = episode(b)
    if not ep:
        return {"n": 0}
    jarak = [ep[k]["i"] - ep[k - 1]["i"] for k in range(1, len(ep))]
    sejak = len(b) - 1 - ep[-1]["i"]
    med = round(median(jarak)) if jarak else None
    bulan = {}
    for e in ep:
        m = int(e["mulai"][5:7])
        bulan[m] = bulan.get(m, 0) + 1
    return {"n": len(ep), "medianJarak": med, "sejak": sejak, "terakhir": ep[-1]["mulai"],
            "jatuhTempo": bool(med and len(ep) >= 3 and sejak >= 0.8 * med),
            "lewatTempo": bool(med and len(ep) >= 3 and sejak > 2 * med),
            "bulan": bulan, "episode": [{k: e[k] for k in ("mulai", "akhir", "hari", "ara", "pct")} for e in ep[-8:]]}


def ringkas(bars: list[dict], ihsg_ret: dict | None = None) -> dict | None:
    """Ringkasan teknikal dan kategori satu saham. ihsg_ret = {tanggal: return harian IHSG}."""
    b = bersih(bars)
    if len(b) < 70:
        return None
    c = [x["c"] for x in b]
    h = [x["h"] or x["c"] for x in b]
    lo = [x["l"] or x["c"] for x in b]
    v = [x.get("v") or 0 for x in b]
    r = [0.0] + [c[i] / c[i - 1] - 1 for i in range(1, len(c))]
    a = max(1, len(c) - 120)
    n10 = sum(1 for i in range(a, len(c)) if r[i] >= 0.10)
    n10_60 = sum(1 for i in range(len(c) - 60, len(c)) if r[i] >= 0.10)
    nara = sum(1 for i in range(a, len(c)) if r[i] >= batas_ara(c[i - 1]) - 0.005)
    melawan = sum(1 for i in range(a, len(c)) if r[i] >= 0.10 and (ihsg_ret or {}).get(b[i]["d"], 0) < 0)
    avg20 = sum(v[-21:-1]) / 20
    avg60 = sum(v[-60:]) / 60
    vr = v[-1] / avg20 if avg20 else 0
    ma20 = sum(c[-20:]) / 20
    rng10 = (max(h[-10:]) - min(lo[-10:])) / c[-1]
    vol5 = (sum(v[-5:]) / 5) / avg60 if avg60 else 0
    dari_dasar10 = c[-1] / min(lo[-10:]) - 1
    ihs = (ihsg_ret or {}).get(b[-1]["d"])
    breakout = c[-1] >= max(h[-21:-1]) and vr >= 2 and r[-1] > 0
    ara_kini = r[-1] >= batas_ara(c[-2]) - 0.005
    lari = dari_dasar10 >= 0.30 or ara_kini or (r[-1] >= 0.15)
    tidur = n10_60 >= 3 and vol5 <= 0.6 and rng10 <= 0.15 and abs(c[-1] / ma20 - 1) <= 0.08
    tinggi20 = max(h[-21:-1])
    calon = (not breakout and c[-1] >= tinggi20 * 0.95 and c[-1] < tinggi20 and n10 >= 2 and vol5 >= 1.0
             and abs(r[-1]) < 0.08)
    kat = "lari" if lari else "breakout" if breakout else "calon" if calon else "tidur" if tidur else None
    nilai = median(c[i] * v[i] for i in range(len(c) - 20, len(c)))
    return {"harga": c[-1], "tanggal": b[-1]["d"], "r1": round(r[-1] * 100, 1), "r5": round((c[-1] / c[-6] - 1) * 100, 1),
            "r20": round((c[-1] / c[-21] - 1) * 100, 1), "n10": n10, "n10_60": n10_60, "ara": nara, "melawan": melawan,
            "volRasio": round(vr, 2), "vol5_60": round(vol5, 2), "rng10": round(rng10 * 100, 1),
            "vsMa20": round((c[-1] / ma20 - 1) * 100, 1), "dariDasar10": round(dari_dasar10 * 100, 1),
            "ihsg": round(ihs * 100, 2) if ihs is not None else None, "breakout": breakout,
            "ihsgMerah": bool(breakout and ihs is not None and ihs <= -0.005), "araKini": ara_kini,
            "keTinggi20": round((tinggi20 / c[-1] - 1) * 100, 1),
            "kategori": kat, "nilai": round(nilai)}


def prioritas(x: dict) -> float:
    """Urutan kandidat (juga untuk membatasi panggilan broker): breakout saat IHSG merah, tidur, breakout, calon, lari."""
    s = x.get("n10", 0) * 2 + x.get("ara", 0) * 3
    k = x.get("kategori")
    s += 40 if k == "breakout" and x.get("ihsgMerah") else 20 if k == "tidur" else 15 if k == "breakout" else 12 if k == "calon"         else 5 if k == "lari" else 0
    # Siklus (sudah sepi ~ median jarak antarepisode) tidak menambah skor: uji balik tidak menunjukkan keunggulan
    # (23,6% vs 22,5% saham sering spike). Tanda broker penggerak menambah skor, tetapi dinilai lewat rapor().
    st = (x.get("tanda") or {}).get("status")
    s += 15 if st == "masuk" else -10 if st == "keluar" else 0
    sf = (x.get("sifatKini") or {}).get("hasil")
    s += 8 if sf == "akumulasi" else -8 if sf == "distribusi" else 0
    return s


# ------------------------------------------------------------------ broker ----

def broker_ringkas(resp: dict, n: int = 5, ritel: set | frozenset = frozenset(), jenis: dict | None = None) -> dict | None:
    """Pembeli/penjual net teratas satu rentang (marketdetectors): [{b, val, avg}], total nilai beli/jual, dan net
    bandar (broker bukan ritel) serta net ritel dari seluruh daftar broker, bukan hanya yang teratas."""
    bs = ((resp or {}).get("data") or {}).get("broker_summary") or {}

    def angka(x, *k):
        for kk in k:
            try:
                return abs(float(x[kk]))
            except (KeyError, TypeError, ValueError):
                continue
        return 0.0
    beli = [{"b": x["netbs_broker_code"], "val": round(angka(x, "bval", "value")),
             "avg": round(angka(x, "netbs_buy_avg_price", "avg_price")) or None}
            for x in bs.get("brokers_buy") or [] if x.get("netbs_broker_code")]
    jual = [{"b": x["netbs_broker_code"], "val": round(angka(x, "sval", "value")),
             "avg": round(angka(x, "netbs_sell_avg_price", "avg_price")) or None}
            for x in bs.get("brokers_sell") or [] if x.get("netbs_broker_code")]
    if not beli and not jual:
        return None
    beli.sort(key=lambda z: -z["val"])
    jual.sort(key=lambda z: -z["val"])
    def net(rt):
        return round(sum(z["val"] for z in beli if (z["b"] in ritel) == rt) - sum(z["val"] for z in jual if (z["b"] in ritel) == rt))
    out = {"beli": beli[:n], "jual": jual[:n], "totBeli": round(sum(z["val"] for z in beli)),
           "totJual": round(sum(z["val"] for z in jual)), "bandarNet": net(False), "ritelNet": net(True)}
    if jenis is not None:
        out["grup"] = grup_broker(beli, jual, jenis)
    return out


def _avg(zs: list[dict]) -> int | None:
    """Harga rata-rata tertimbang nilai dari beberapa broker (nilai / lembar)."""
    zs = [z for z in zs if z.get("avg") and z["val"]]
    lembar = sum(z["val"] / z["avg"] for z in zs)
    return round(sum(z["val"] for z in zs) / lembar) if lembar else None


def grup_broker(beli: list[dict], jual: list[dict], jenis: dict) -> dict:
    """Ringkas per kelompok pelaku dari seluruh daftar net beli/jual:
    - bandar: 3 pembeli net terbesar yang bukan broker ritel (yang menguasai barang), dengan harga rata-rata belinya;
    - bigMoney: broker asing/institusi asing (jenis "asing");
    - ritel: broker ritel daring (jenis "ritel").
    Tiap kelompok: net (Rp), beli/jual (Rp), avgBeli/avgJual (harga rata-rata), kode broker."""
    out = {}
    b3 = [z for z in beli if jenis.get(z["b"]) != "ritel"][:3]
    out["bandar"] = {"kode": [z["b"] for z in b3], "beli": round(sum(z["val"] for z in b3)), "avgBeli": _avg(b3)}
    for nama, j in (("bigMoney", "asing"), ("ritel", "ritel")):
        gb = [z for z in beli if jenis.get(z["b"]) == j]
        gj = [z for z in jual if jenis.get(z["b"]) == j]
        vb, vj = sum(z["val"] for z in gb), sum(z["val"] for z in gj)
        out[nama] = {"net": round(vb - vj), "beli": round(vb), "jual": round(vj), "avgBeli": _avg(gb), "avgJual": _avg(gj),
                     "kodeBeli": [z["b"] for z in gb[:3]], "kodeJual": [z["b"] for z in gj[:3]]}
    return out


def bandar_ritel(rk: dict | None, ritel: set | frozenset = frozenset()) -> dict | None:
    """Siapa yang menampung barang: net bandar (broker bukan ritel) lawan net ritel, relatif terhadap nilai beli.
    - "akumulasi": bandar net beli >= 15% nilai beli (ritel yang melepas);
    - "distribusi": bandar net jual >= 15% (barang dibagi ke ritel);
    - "seimbang": selain itu."""
    if not rk:
        return None
    if "bandarNet" in rk:
        bn, rn = rk["bandarNet"], rk.get("ritelNet", 0)
    else:
        bn = sum(z["val"] for z in rk["beli"] if z["b"] not in ritel) - sum(z["val"] for z in rk["jual"] if z["b"] not in ritel)
        rn = sum(z["val"] for z in rk["beli"] if z["b"] in ritel) - sum(z["val"] for z in rk["jual"] if z["b"] in ritel)
    rasio = bn / rk["totBeli"] if rk.get("totBeli") else 0
    baca = "akumulasi" if rasio >= 0.15 else "distribusi" if rasio <= -0.15 else "seimbang"
    return {"bandar": round(bn), "ritel": round(rn), "rasio": round(rasio * 100), "baca": baca}


def sifat(rk: dict | None, ritel: set | frozenset = frozenset()) -> dict | None:
    """Akumulasi atau distribusi dari satu ringkasan broker: logika bandar lawan ritel (bandar_ritel) ditambah
    konsentrasi 3 pembeli teratas.
    - akumulasi: bandar net beli (ritel melepas) dan 3 pembeli teratas menguasai >= 40% nilai beli;
    - distribusi: bandar net jual ke ritel, atau nilai 3 penjual teratas > 1,2x 3 pembeli teratas;
    - campur: selain itu."""
    if not rk:
        return None
    b3, j3 = rk["beli"][:3], rk["jual"][:3]
    vb, vj = sum(z["val"] for z in b3), sum(z["val"] for z in j3)
    kons = round(vb / rk["totBeli"] * 100) if rk["totBeli"] else 0
    br = bandar_ritel(rk, ritel)
    alasan = []
    if br["baca"] == "akumulasi":
        alasan.append(f"bandar net beli setara {br['rasio']}% nilai beli, ritel net {'jual' if br['ritel'] < 0 else 'beli'}")
    elif br["baca"] == "distribusi":
        alasan.append(f"bandar net jual setara {-br['rasio']}% nilai beli, ritel yang menampung")
    if br["baca"] == "akumulasi" and kons >= 40:
        hasil = "akumulasi"
        alasan.append(f"3 pembeli teratas menguasai {kons}% nilai beli")
    elif br["baca"] == "distribusi" or vj > vb * 1.2:
        hasil = "distribusi"
        if vj > vb * 1.2:
            alasan.append("nilai 3 penjual teratas lebih besar dari 3 pembeli teratas")
    else:
        hasil = "campur"
    return {"hasil": hasil, "konsentrasi": kons, "netTop3": round(vb - vj), "bandar": br["bandar"], "ritel": br["ritel"],
            "baca": br["baca"], "alasan": alasan}


def penggerak(fase_broker: list[dict], ritel: set | frozenset = frozenset()) -> dict | None:
    """Broker penggerak: paling sering ada di 3 pembeli teratas fase naik (bobot peringkat 3/2/1), bukan ritel bila
    ada pilihan lain. Pelepas: paling sering di 3 penjual teratas fase naik atau 3 pembeli fase turun tidak dihitung."""
    naik = [f for f in fase_broker if f.get("jenis") == "naik" and f.get("broker")]
    if not naik:
        return None
    skor, hadir, lepas = {}, {}, {}
    for f in naik:
        for k, z in enumerate(f["broker"]["beli"][:3]):
            skor[z["b"]] = skor.get(z["b"], 0) + 3 - k
            hadir[z["b"]] = hadir.get(z["b"], 0) + 1
        for k, z in enumerate(f["broker"]["jual"][:3]):
            lepas[z["b"]] = lepas.get(z["b"], 0) + 3 - k
    urut = sorted(skor, key=lambda c: (c in ritel, -skor[c]))
    utama = urut[0]
    return {"kode": utama, "hadir": hadir[utama], "dari": len(naik), "ritel": utama in ritel,
            "lain": [c for c in urut[1:3]], "pelepas": max(lepas, key=lepas.get) if lepas else None}


def tanda(pg: dict | None, kini: dict | None) -> dict | None:
    """Apakah broker penggerak sedang masuk (di 3 pembeli teratas jendela terkini) atau keluar (di 3 penjual)."""
    if not pg or not kini:
        return None
    b = [z["b"] for z in kini["beli"][:3]]
    j = [z["b"] for z in kini["jual"][:3]]
    kode = pg["kode"]
    if kode in b:
        z = kini["beli"][b.index(kode)]
        return {"status": "masuk", "kode": kode, "peringkat": b.index(kode) + 1, "val": z["val"], "avg": z["avg"]}
    if kode in j:
        z = kini["jual"][j.index(kode)]
        return {"status": "keluar", "kode": kode, "peringkat": j.index(kode) + 1, "val": z["val"], "avg": z["avg"]}
    lain = [c for c in pg.get("lain") or [] if c in b]
    return {"status": "pendamping" if lain else "diam", "kode": kode, "lain": lain}


def jendela_fase(fs: list[dict], n_naik: int = 3, n_turun: int = 2) -> list[dict]:
    """Fase selesai terbaru yang diambil ringkasan brokernya: n fase naik dan n fase turun (fase berjalan dilewati,
    karena jendela terkini dihitung terpisah)."""
    selesai = [f for f in fs if not f.get("berjalan")]
    naik = [f for f in selesai if f["jenis"] == "naik"][-n_naik:]
    turun = [f for f in selesai if f["jenis"] == "turun"][-n_turun:]
    return sorted(naik + turun, key=lambda f: f["dari"])


def jendela_pra(bars: list[dict], f: dict, n: int = 10) -> tuple[str, str] | None:
    """Rentang n hari bursa tepat sebelum fase dimulai (untuk melihat siapa yang masuk sebelum harga naik)."""
    b = bersih(bars)
    i = next((k for k, x in enumerate(b) if x["d"] == f["dari"]), None)
    if i is None or i < n:
        return None
    return b[i - n]["d"], b[i - 1]["d"]


def pola_pra(fase_broker: list[dict], kode: str | None, ritel: set | frozenset = frozenset()) -> dict | None:
    """Kebiasaan sebelum naik: dari fase naik yang punya ringkasan 10 hari sebelumnya, berapa kali bandar sudah net
    beli dan berapa kali broker penggerak sudah di 3 pembeli teratas."""
    pra = [f["pra"] for f in fase_broker if f.get("jenis") == "naik" and f.get("pra")]
    if not pra:
        return None
    bandar = sum(1 for p in pra if (bandar_ritel(p, ritel) or {}).get("baca") == "akumulasi")
    ikut = sum(1 for p in pra if kode and kode in [z["b"] for z in p["beli"][:3]])
    return {"n": len(pra), "bandarBeli": bandar, "penggerakMasuk": ikut}


def musim(series: dict | None, tahun_ini: int, tahun: int = 10) -> list[dict]:
    """Bulan yang biasanya naik dari data Seasonality multi-tahun ({tahun: {bulan: return %}}):
    [{bulan, n, prob, median}] untuk 12 bulan (bulan tanpa data dilewati)."""
    out = []
    for m in range(1, 13):
        vals = [series[str(y)][str(m)] for y in range(tahun_ini - tahun, tahun_ini + 1)
                if str(y) in (series or {}) and str(m) in series[str(y)]]
        if len(vals) >= 3:
            up = sum(1 for x in vals if x > 0)
            out.append({"bulan": m, "n": len(vals), "prob": round(up / len(vals) * 100), "median": round(median(vals), 1)})
    return out


# ------------------------------------------------------------------ rapor ----

def catat_sinyal(riwayat: dict, tanggal: str, rows: list[dict], simpan_hari: int = 120) -> dict:
    """Simpan sinyal hari ini ({tanggal: {kode: {k: kategori, g: status penggerak, s: sifat, h: harga}}}) untuk dinilai
    rapor() setelah 10 hari bursa. Hanya saham berkategori atau bertanda penggerak."""
    hari = {}
    for x in rows:
        g = (x.get("tanda") or {}).get("status")
        if x.get("kategori") or g in ("masuk", "keluar"):
            hari[x["t"]] = {"k": x.get("kategori"), "m": bool(x.get("ihsgMerah")), "g": g,
                            "s": (x.get("sifatKini") or {}).get("hasil"), "h": x["harga"]}
    out = {d: v for d, v in (riwayat or {}).items() if d != tanggal}
    out[tanggal] = hari
    for d in sorted(out)[:-simpan_hari]:
        out.pop(d)
    return out


def rapor(riwayat: dict, bars_of: dict, maju: int = 10) -> dict:
    """Hasil nyata sinyal tercatat: per kelompok, berapa yang naik >= 15% dan turun >= 10% dalam `maju` hari bursa.
    bars_of = {kode: candle harian}. Sinyal yang belum genap `maju` hari belum dinilai."""
    grup = {}

    def tambah(k, mx, mn):
        g = grup.setdefault(k, {"n": 0, "naik": 0, "turun": 0})
        g["n"] += 1
        g["naik"] += mx >= 0.15
        g["turun"] += mn <= -0.10
    for d, hari in (riwayat or {}).items():
        for t, s in hari.items():
            b = bersih(bars_of.get(t) or [])
            idx = next((i for i, x in enumerate(b) if x["d"] >= d), None)
            if idx is None or b[idx]["d"] != d or idx + maju >= len(b):
                continue
            fwd = [x["c"] for x in b[idx + 1:idx + 1 + maju]]
            mx, mn = max(fwd) / b[idx]["c"] - 1, min(fwd) / b[idx]["c"] - 1
            if s.get("k"):
                tambah("breakoutMerah" if s["k"] == "breakout" and s.get("m") else s["k"], mx, mn)
            if s.get("g") in ("masuk", "keluar"):
                tambah("penggerak" + s["g"].capitalize(), mx, mn)
            if s.get("s") in ("akumulasi", "distribusi"):
                tambah(s["s"], mx, mn)
    return {k: {**g, "pNaik": round(g["naik"] / g["n"] * 100, 1), "pTurun": round(g["turun"] / g["n"] * 100, 1)}
            for k, g in grup.items()}


# ------------------------------------------------------------ analisa saham ----

# Uji balik rencana() (201 saham <= Rp1.000, ~12 bulan, tiap 3 hari, beli di penutupan bila di area entry dan R:R >= 1,
# 20 hari bursa): siapa yang tercapai lebih dulu, T1 atau stop, dan rata-rata hasil per transaksi (4 Des 2026).
UJI_RENCANA = {
    "bagus": {"n": 548, "t1": 55.7, "stop": 31.2, "hasil": 2.06},
    "netral": {"n": 652, "t1": 54.0, "stop": 40.0, "hasil": 1.57},
    "lemah": {"n": 1876, "t1": 36.3, "stop": 57.6, "hasil": 0.74},
}


def fraksi(harga: float) -> int:
    """Fraksi harga BEI (tick) untuk saham reguler."""
    return 1 if harga < 200 else 2 if harga < 500 else 5 if harga < 2000 else 10 if harga < 5000 else 25


def bulat(harga: float, ke_bawah: bool = True) -> int:
    t = fraksi(harga)
    k = int(harga // t) if ke_bawah else -int(-harga // t)
    return k * t


def _rsi(c: list[float], n: int = 14) -> float | None:
    if len(c) <= n:
        return None
    naik = turun = 0.0
    for i in range(1, n + 1):
        d = c[i] - c[i - 1]
        naik += max(d, 0)
        turun += max(-d, 0)
    naik, turun = naik / n, turun / n
    for i in range(n + 1, len(c)):   # Wilder
        d = c[i] - c[i - 1]
        naik = (naik * (n - 1) + max(d, 0)) / n
        turun = (turun * (n - 1) + max(-d, 0)) / n
    return round(100 - 100 / (1 + naik / turun), 1) if turun else 100.0


def ayunan(bars: list[dict], lebar: int = 3) -> tuple[list[tuple], list[tuple]]:
    """Swing low dan swing high (lebih rendah/tinggi dari `lebar` bar kiri-kanan): ([(harga, tanggal)], [...])."""
    b = bersih(bars)
    lo, hi = [], []
    for i in range(lebar, len(b) - lebar):
        sek = b[i - lebar:i + lebar + 1]
        if b[i]["l"] <= min(x["l"] for x in sek) and b[i]["l"] < max(x["l"] for x in sek):
            lo.append((b[i]["l"], b[i]["d"]))
        if b[i]["h"] >= max(x["h"] for x in sek) and b[i]["h"] > min(x["h"] for x in sek):
            hi.append((b[i]["h"], b[i]["d"]))
    return lo, hi


def chart(bars: list[dict], harga: float | None = None) -> dict | None:
    """Penilaian chart harian: tren MA20/MA50, kemiringan MA20, RSI14, volume, struktur higher low, posisi di
    rentang 52 minggu; support/resistance dari swing low/high. nilai = jumlah poin (-2..6): >= 4 bagus, 2-3 netral,
    <= 1 lemah."""
    b = bersih(bars)
    if len(b) < 60:
        return None
    c = [x["c"] for x in b]
    v = [x.get("v") or 0 for x in b]
    h = harga or c[-1]
    ma20, ma50 = sum(c[-20:]) / 20, sum(c[-50:]) / 50
    ma20_lalu = sum(c[-25:-5]) / 20
    rsi = _rsi(c[-120:])
    v5, v20 = sum(v[-5:]) / 5, sum(v[-25:-5]) / 20
    r5 = c[-1] / c[-6] - 1
    lo, hi = ayunan(b[-120:])
    lo_baru = [x for x in lo if x[1] >= b[-60]["d"]]
    tinggi52, rendah52 = max(x["h"] for x in b[-250:]), min(x["l"] for x in b[-250:])
    poin, alasan = 0, []

    def catat(p, teks):
        nonlocal poin
        poin += p
        alasan.append({"poin": p, "teks": teks})
    catat(1 if h > ma20 else -1, f"Harga {'di atas' if h > ma20 else 'di bawah'} MA20 (Rp{round(ma20)})")
    catat(1 if ma20 > ma50 else 0, f"MA20 {'di atas' if ma20 > ma50 else 'di bawah'} MA50 (Rp{round(ma50)})")
    catat(1 if ma20 > ma20_lalu else 0, f"MA20 {'menanjak' if ma20 > ma20_lalu else 'mendatar/menurun'} 5 hari terakhir")
    if rsi is not None:
        if rsi > 75:
            catat(-1, f"RSI {rsi}: jenuh beli, rawan koreksi")
        elif rsi >= 45:
            catat(1, f"RSI {rsi}: momentum sehat")
        elif rsi < 30:
            catat(0, f"RSI {rsi}: jenuh jual")
        else:
            catat(0, f"RSI {rsi}: momentum lemah")
    if v20 and v5 >= 1.2 * v20 and r5 > 0:
        catat(1, f"Volume 5 hari {v5 / v20:.1f}x rata-rata dengan harga naik")
    elif v20 and v5 >= 1.2 * v20 and r5 < 0:
        catat(-1, f"Volume 5 hari {v5 / v20:.1f}x rata-rata tetapi harga turun (tekanan jual)")
    if len(lo_baru) >= 2:
        naik = lo_baru[-1][0] > lo_baru[-2][0]
        catat(1 if naik else 0, "Dasar terakhir lebih tinggi dari sebelumnya (higher low)" if naik else "Dasar terakhir tidak lebih tinggi")
    nilai = poin
    support = sorted({bulat(x[0]) for x in lo if x[0] < h * 0.995}, reverse=True)[:3]
    resist = sorted({bulat(x[0], False) for x in hi if x[0] > h * 1.005})[:6]
    return {"harga": h, "ma20": round(ma20), "ma50": round(ma50), "rsi": rsi, "nilai": nilai,
            "vonis": "bagus" if nilai >= 4 else "netral" if nilai >= 2 else "lemah", "alasan": alasan,
            "support": support, "resistance": resist, "tinggi52": tinggi52, "rendah52": rendah52,
            "posisi52": round((h - rendah52) / (tinggi52 - rendah52) * 100) if tinggi52 > rendah52 else None,
            "low10": min(x["l"] for x in b[-10:])}


def rencana(ch: dict | None, bandar_avg: float | None = None, lari: bool = False) -> dict | None:
    """Rencana entry/stop/target berbasis chart (hasil uji di UJI_RENCANA; chart lemah = "tunggu konfirmasi"):
    - area entry: dari support terdekat (atau harga rata-rata bandar bila lebih dekat di bawah harga) sampai harga
      kini; saham yang sudah lari atau RSI > 75 diberi status "tunggu koreksi" dengan entry di support;
    - stop: sedikit di bawah support terdekat / terendah 10 hari, paling jauh 15% dari batas atas entry;
    - target: resistance terdekat di atas harga (T1) dan berikutnya (T2); bila tidak ada, +10% dan +25% (perkiraan)."""
    if not ch:
        return None
    h = ch["harga"]
    # Support terdekat di bawah harga: swing low, MA20, atau terendah 10 hari (yang terdekat). Support swing yang
    # jauh (saham sudah lari) dengan begitu diganti MA20/terendah 10 hari agar entry tetap realistis.
    calon = [s for s in ch["support"] + [bulat(ch["ma20"]), bulat(ch["low10"])] if s < h]
    s1 = max(calon) if calon else bulat(ch["low10"])
    dasar = s1
    if bandar_avg and s1 < bandar_avg < h:
        dasar = bulat(bandar_avg)   # bandar sudah masuk di atas support: area beli di sekitar modal bandar
    tunggu = lari or (ch.get("rsi") or 0) > 75 or h > dasar * 1.12
    hi = bulat(dasar * 1.03, False) if tunggu else bulat(h)
    lo = bulat(dasar)
    if lo > hi:
        lo, hi = hi, lo
    stop = bulat(min(s1, ch["low10"]) * 0.97)
    stop = max(stop, bulat(hi * 0.85, False))
    if stop >= lo:
        stop = bulat(lo * 0.95)
    res = []
    for r in ch["resistance"]:   # resistance yang berdekatan (< 5%) dianggap satu level
        if r > hi * 1.03 and (not res or r >= res[-1] * 1.05):
            res.append(r)
    perkiraan = len(res) < 2
    t1 = res[0] if res else bulat(hi * 1.10, False)
    t2 = res[1] if len(res) > 1 else bulat(max(t1 * 1.12, hi * 1.25), False)
    tengah = (lo + hi) / 2
    rr = round((t1 - tengah) / (tengah - stop), 2) if tengah > stop else None
    status = "tunggu koreksi" if tunggu else "tunggu konfirmasi" if ch.get("vonis") == "lemah" else "boleh dicicil"
    return {"status": status, "entryLo": lo, "entryHi": hi, "stop": stop,
            "layak": bool(rr and rr >= 1),
            "t1": t1, "t2": t2, "rr": rr, "perkiraan": perkiraan,
            "stopPct": round((stop / tengah - 1) * 100, 1), "t1Pct": round((t1 / tengah - 1) * 100, 1),
            "t2Pct": round((t2 / tengah - 1) * 100, 1), "dasarBandar": dasar != s1}
