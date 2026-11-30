"""Running trade dan deteksi pola transaksi algoritma: normalisasi transaksi Stockbit (format kolomnya belum pasti, jadi
nama kolom dicari dari beberapa kemungkinan), ringkasan HAKA/HAKI, dan tanda-tanda algo:
- lot yang sama berulang (porsi lot dominan dan rangkaian lot sama beruntun);
- jeda waktu teratur antar transaksi lot dominan (koefisien variasi kecil);
- HAKA yang langsung disusul HAKI sampai harga turun minimal dua fraksi dalam 60 detik;
- tembok offer/bid di order book (antrean jauh lebih tebal dari harga lain di dekatnya).
Hanya tanda dari data publik, bukan bukti siapa pelakunya. Logika murni tanpa akses jaringan."""
import re
import statistics
from collections import Counter

MIN_TRANSAKSI = 20     # di bawah ini belum cukup untuk menilai pola
JENDELA_DIHAJAR = 60   # detik setelah HAKA untuk melihat apakah bid dihajar
TEMBOK_KALI = 5        # antrean dianggap tembok bila >= 5 kali median antrean lain di 10 harga terdekat


def fraksi(harga: float) -> int:
    """Fraksi harga BEI."""
    return 1 if harga < 200 else 2 if harga < 500 else 5 if harga < 2000 else 10 if harga < 5000 else 25


def _angka(v) -> float | None:
    if v is None or isinstance(v, bool):
        return None
    if isinstance(v, (int, float)):
        return float(v)
    s = str(v).strip().replace(",", "")
    try:
        return float(s) if s not in ("", "-") else None
    except ValueError:
        return None


def _detik(v) -> int | None:
    """Detik sejak tengah malam dari "15:49:59", "2026-11-30 15:49:59", ISO, atau epoch (detik/milidetik, WIB)."""
    if v is None:
        return None
    if isinstance(v, (int, float)) or re.fullmatch(r"\d{9,13}", str(v)):
        e = float(v)
        e = e / 1000 if e > 1e11 else e
        return int((e + 7 * 3600) % 86400)
    m = re.search(r"(\d{1,2}):(\d{2})(?::(\d{2}))?", str(v))
    return int(m[1]) * 3600 + int(m[2]) * 60 + int(m[3] or 0) if m else None


KOLOM = {
    "waktu": ("time", "trade_time", "tradetime", "datetime", "date_time", "created_at", "timestamp", "waktu", "t"),
    "harga": ("price", "harga", "trade_price", "p", "last"),
    "lot": ("lot", "lots", "volume_lot", "vol_lot", "volume", "vol", "qty", "quantity", "v"),
    "aksi": ("action", "side", "type", "trade_type", "buy_sell", "bs", "status", "market_side"),
    "pembeli": ("buyer", "buyer_code", "broker_buyer", "buyer_broker", "bcode", "buy_broker"),
    "penjual": ("seller", "seller_code", "broker_seller", "seller_broker", "scode", "sell_broker"),
    "kode": ("code", "symbol", "stock", "stock_code", "ticker"),
    "id": ("trade_number", "trade_no", "tradenumber", "trade_id"),
}


def _ambil(x: dict, kunci: tuple):
    low = {str(k).lower(): v for k, v in x.items()}
    for k in kunci:
        if k in low and low[k] not in (None, ""):
            v = low[k]
            return v.get("raw", v.get("value", v.get("code"))) if isinstance(v, dict) else v
    return None


def _aksi(v) -> str | None:
    s = str(v or "").strip().lower()
    if re.search(r"buy|haka|^b$", s):
        return "haka"
    if re.search(r"sell|haki|^s$", s):
        return "haki"
    return None


def normal(x: dict) -> dict | None:
    """Satu transaksi Stockbit -> {waktu, detik, harga, lot, aksi (haka/haki/None), pembeli, penjual}."""
    if not isinstance(x, dict):
        return None
    h, lot = _angka(_ambil(x, KOLOM["harga"])), _angka(_ambil(x, KOLOM["lot"]))
    if not h or not lot:
        return None
    w = _ambil(x, KOLOM["waktu"])
    return {"waktu": str(w or ""), "detik": _detik(w), "harga": h, "lot": lot, "aksi": _aksi(_ambil(x, KOLOM["aksi"])),
            "pembeli": str(_ambil(x, KOLOM["pembeli"]) or ""), "penjual": str(_ambil(x, KOLOM["penjual"]) or ""),
            "kode": str(_ambil(x, KOLOM["kode"]) or "").upper(), "id": str(_ambil(x, KOLOM["id"]) or "")}


def cari_daftar(j) -> list[dict]:
    """Daftar transaksi terpanjang di dalam JSON (di mana pun letaknya) yang bisa dinormalkan."""
    terbaik: list = []

    def jalan(v, dalam=0):
        nonlocal terbaik
        if dalam > 6:
            return
        if isinstance(v, list) and v and isinstance(v[0], dict):
            n = [y for y in (normal(x) for x in v[:500]) if y]
            if len(n) > len(terbaik) and len(n) >= len(v[:500]) * 0.6:
                terbaik = n
        if isinstance(v, dict):
            for w in v.values():
                jalan(w, dalam + 1)
        elif isinstance(v, list):
            for w in v[:5]:
                jalan(w, dalam + 1)
    jalan(j)
    return terbaik


def aksi_dari_harga(trades: list[dict], bid: float | None = None, offer: float | None = None) -> list[dict]:
    """Bila sumber tidak menandai HAKA/HAKI: transaksi di harga offer = HAKA, di harga bid = HAKI; selain itu tick rule
    (naik dari transaksi sebelumnya = HAKA, turun = HAKI, sama = ikut sebelumnya)."""
    out, prev, arah = [], None, None
    for t in sorted(trades, key=lambda t: (t["detik"] is None, t["detik"] or 0)):
        a = t["aksi"]
        if not a:
            if offer and t["harga"] >= offer:
                a = "haka"
            elif bid and t["harga"] <= bid:
                a = "haki"
            elif prev is not None:
                a = "haka" if t["harga"] > prev else "haki" if t["harga"] < prev else arah
        out.append({**t, "aksi": a})
        prev, arah = t["harga"], a or arah
    return out


def analisa(trades: list[dict]) -> dict:
    """Ringkasan HAKA/HAKI dan skor algo 0-100 beserta tandanya. trades: hasil normal()."""
    ts = sorted([t for t in trades if t], key=lambda t: (t["detik"] is None, t["detik"] or 0))
    n = len(ts)
    haka = sum(t["lot"] for t in ts if t["aksi"] == "haka")
    haki = sum(t["lot"] for t in ts if t["aksi"] == "haki")
    out = {"n": n, "lotHaka": haka, "lotHaki": haki, "pctHaka": round(haka / (haka + haki) * 100) if haka + haki else None,
           "skor": None, "tanda": [], "cukup": n >= MIN_TRANSAKSI}
    if not n:
        return out
    # Lot 1 adalah kebiasaan ritel biasa, jadi lot dominan (tanda algo) dicari dari lot 2 ke atas.
    hitung = Counter(t["lot"] for t in ts if t["lot"] >= 2) or Counter(t["lot"] for t in ts)
    lot_dom, n_dom = hitung.most_common(1)[0]
    porsi = n_dom / n
    run = best = 1
    for a, b in zip(ts, ts[1:]):
        run = run + 1 if a["lot"] == b["lot"] and a["lot"] >= 2 else 1
        best = max(best, run)
    dom = [t["detik"] for t in ts if t["lot"] == lot_dom and t["detik"] is not None]
    jeda = [b - a for a, b in zip(dom, dom[1:]) if b >= a]
    cv = statistics.pstdev(jeda) / statistics.mean(jeda) if len(jeda) >= 6 and statistics.mean(jeda) > 0 else None
    # HAKA yang disusul HAKI sampai harga turun >= 2 fraksi dalam JENDELA_DIHAJAR detik.
    n_haka, dihajar = 0, 0
    for i, t in enumerate(ts):
        if t["aksi"] != "haka" or t["detik"] is None:
            continue
        n_haka += 1
        batas = t["harga"] - 2 * fraksi(t["harga"])
        for u in ts[i + 1:]:
            if u["detik"] is None or u["detik"] - t["detik"] > JENDELA_DIHAJAR:
                break
            if u["aksi"] == "haki" and u["harga"] <= batas:
                dihajar += 1
                break
    rasio = dihajar / n_haka if n_haka >= 5 else None
    out.update({"lotDominan": lot_dom, "porsiLotDominan": round(porsi * 100), "rangkaianLotSama": best,
                "cvJeda": round(cv, 2) if cv is not None else None, "jedaRata": round(statistics.mean(jeda), 1) if jeda else None,
                "hakaDihajar": dihajar, "hakaDinilai": n_haka, "pctDihajar": round(rasio * 100) if rasio is not None else None})
    if not out["cukup"]:
        return out
    skor, tanda = 0.0, []
    if porsi >= 0.2 and 2 <= lot_dom <= 50:
        skor += 30 * min(1, porsi / 0.5)
        tanda.append(f"Lot {lot_dom:g} muncul di {round(porsi * 100)}% transaksi ({n_dom} dari {n}).")
    if best >= 5:
        skor += 20 * min(1, best / 10)
        tanda.append(f"Lot yang sama {best} kali beruntun.")
    if cv is not None and cv < 0.4:
        skor += 25 * (1 - cv / 0.4)
        tanda.append(f"Jeda antar transaksi lot {lot_dom:g} teratur: rata-rata {_koma(statistics.mean(jeda))} detik, variasi {_koma(cv, 2)}.")
    if rasio is not None and rasio >= 0.25:
        skor += 25 * min(1, rasio / 0.6)
        tanda.append(f"{round(rasio * 100)}% HAKA ({dihajar} dari {n_haka}) disusul HAKI sampai harga turun 2 fraksi atau lebih dalam {JENDELA_DIHAJAR} detik.")
    out["skor"] = round(skor)
    out["tanda"] = tanda
    return out


def _koma(v: float, d: int = 1) -> str:
    return f"{v:.{d}f}".replace(".", ",")


def _ribu(v: float) -> str:
    return f"{v:,.0f}".replace(",", ".")


def tembok(levels: list[dict], harga_ref: float | None = None) -> dict | None:
    """Antrean paling tebal di 10 harga terdekat bila >= TEMBOK_KALI kali median antrean lain. levels: [{harga, lot}]."""
    lv = [x for x in levels[:10] if x.get("lot")]
    if len(lv) < 4:
        return None
    top = max(lv, key=lambda x: x["lot"])
    lain = [x["lot"] for x in lv if x is not top]
    med = statistics.median(lain) if lain else 0
    if not med or top["lot"] < TEMBOK_KALI * med:
        return None
    return {"harga": top["harga"], "lot": top["lot"], "kali": round(top["lot"] / med, 1),
            "fraksiDariHarga": round(abs(top["harga"] - harga_ref) / fraksi(harga_ref)) if harga_ref else None}


def levels(rows) -> list[dict]:
    """Antrean order book Stockbit ([{price, volume, que_num}]) -> [{harga, lot, antrean}]. Kolom "volume" Stockbit dalam
    lembar (BBYB 30 Nov: 949.400 dari 33 order = 288 lot per order), jadi dibagi 100 supaya sama dengan lot running trade."""
    out = []
    for x in rows or []:
        if not isinstance(x, dict):
            continue
        h = _angka(_ambil(x, ("price", "harga", "p")))
        v = _angka(_ambil(x, ("lot", "harga_lot")))
        if v is None:
            v = _angka(_ambil(x, ("volume", "vol", "qty")))
            v = v / 100 if v is not None else None
        if h:
            out.append({"harga": h, "lot": v or 0, "antrean": _angka(_ambil(x, ("que_num", "queue", "freq", "frequency")))})
    return out


def kesimpulan(a: dict, tb_offer: dict | None = None, tb_bid: dict | None = None) -> str:
    """Satu kalimat untuk pengguna: seberapa kuat tanda algo dan cara masuk yang disarankan (lihat Wawasan)."""
    if not a.get("cukup"):
        return f"Baru {a.get('n', 0)} transaksi; belum cukup untuk menilai pola (minimal {MIN_TRANSAKSI})."
    s = a.get("skor") or 0
    if s >= 60:
        teks = "Tanda transaksi algo kuat. Jangan HAKA; antre bertahap di bid di area yang sudah direncanakan."
    elif s >= 35:
        teks = "Ada sebagian tanda transaksi algo. Utamakan antre di bid, HAKA hanya bila tembok offer benar-benar dimakan."
    else:
        teks = "Tanda transaksi algo lemah pada data ini."
    if tb_offer:
        teks += f" Tembok offer {_ribu(tb_offer['lot'])} lot di Rp{_ribu(tb_offer['harga'])} ({_koma(tb_offer['kali'])} kali antrean lain)."
    if tb_bid:
        teks += f" Tembok bid {_ribu(tb_bid['lot'])} lot di Rp{_ribu(tb_bid['harga'])}; antrean tebal bisa ditarik sebelum tersentuh."
    return teks


def tradebook(j) -> dict:
    """Trade book Stockbit per harga -> {harga: [{harga, lotHaka, lotHaki, frekHaka, frekHaki}], lotHaka, lotHaki,
    pctHaka, dominanHaki}. Kolom "buy" = lot yang dibeli dengan HAKA, "sell" = lot yang dijual dengan HAKI."""
    rows = []
    for x in ((j or {}).get("data") or {}).get("book") or []:
        h = _angka(x.get("price"))
        if not h:
            continue
        b, s_ = x.get("buy") or {}, x.get("sell") or {}
        rows.append({"harga": h, "lotHaka": _angka(b.get("lot")) or 0, "lotHaki": _angka(s_.get("lot")) or 0,
                     "frekHaka": _angka(b.get("frequency")) or 0, "frekHaki": _angka(s_.get("frequency")) or 0})
    rows.sort(key=lambda r: -r["harga"])
    haka, haki = sum(r["lotHaka"] for r in rows), sum(r["lotHaki"] for r in rows)
    # Harga dengan HAKI jauh lebih besar dari HAKA (>= 2 kali, minimal 10% volume): tempat bid paling sering dihajar.
    tot = haka + haki
    dom = [r["harga"] for r in rows if tot and r["lotHaki"] >= 2 * max(r["lotHaka"], 1) and r["lotHaki"] + r["lotHaka"] >= 0.1 * tot]
    return {"harga": rows, "lotHaka": haka, "lotHaki": haki, "pctHaka": round(haka / tot * 100) if tot else None, "dominanHaki": dom}


# ---- Rekaman order book berkala: tembok muncul setelah HAKA, ditarik, atau dimakan --------------------------------
JARAK_FRAKSI = 5        # hanya antrean dalam 5 fraksi dari harga terakhir yang diperhatikan
JENDELA_HAKA = 30       # HAKA dalam 30 detik sebelum potret dianggap pemicu tembok offer yang baru muncul
JENDELA_TURUN = 90      # harga dianggap ditekan bila turun >= 2 fraksi dalam 90 detik setelah tembok muncul


def _peta(lv: list[dict]) -> dict:
    return {x["harga"]: x.get("lot") or 0 for x in lv or []}


def _median_lain(lot: list[float]) -> float:
    lot = sorted(lot)
    return statistics.median(lot[:-1]) if len(lot) >= 4 else 0


def peristiwa(potret: list[dict], trades: list[dict]) -> list[dict]:
    """Peristiwa dari potret order book berurutan ({detik, harga, bid, offer}) dan transaksi (normal()):
    - offer_haka: tembok offer baru muncul tepat setelah ada HAKA (turun=True bila harga lalu turun >= 2 fraksi);
    - tembok_muncul: tembok baru tanpa HAKA sebelumnya;
    - ditarik: tembok hilang/menyusut >= 80% padahal transaksi di harga itu < 20% dari susutnya (antrean ditarik);
    - dimakan: tembok habis karena benar-benar ditransaksikan."""
    ps = sorted([p for p in potret if p.get("detik") is not None and p.get("harga")], key=lambda p: p["detik"])
    ts = [t for t in trades if t.get("detik") is not None]
    out = []
    for i in range(1, len(ps)):
        p, q = ps[i - 1], ps[i]
        fr = fraksi(q["harga"])
        dalam = [t for t in ts if p["detik"] < t["detik"] <= q["detik"]]
        volume = Counter()
        for t in dalam:
            volume[t["harga"]] += t["lot"]
        haka = any(t["aksi"] == "haka" and q["detik"] - t["detik"] <= JENDELA_HAKA for t in ts if t["detik"] <= q["detik"])
        for sisi in ("offer", "bid"):
            mp, mq = _peta(p.get(sisi)), _peta(q.get(sisi))
            med_p, med_q = _median_lain(list(mp.values())), _median_lain(list(mq.values()))
            # Tembok baru: antrean >= TEMBOK_KALI kali median lain dan minimal 3 kali dari potret sebelumnya.
            for h, lq in mq.items():
                if not med_q or abs(h - q["harga"]) > JARAK_FRAKSI * fr:
                    continue
                if lq >= TEMBOK_KALI * med_q and lq >= 3 * max(mp.get(h, 0), 1):
                    jenis = "offer_haka" if sisi == "offer" and haka else "tembok_muncul"
                    e = {"detik": q["detik"], "jenis": jenis, "sisi": sisi, "harga": h, "lot": lq, "kali": round(lq / med_q, 1)}
                    if jenis == "offer_haka":
                        lanjut = [x for x in ps[i + 1:] if x["detik"] - q["detik"] <= JENDELA_TURUN]
                        e["turun"] = any(x["harga"] <= q["harga"] - 2 * fr for x in lanjut)
                    out.append(e)
            # Tembok lama yang hilang: ditarik atau dimakan. Harga yang keluar dari jangkauan 10 antrean tidak dinilai.
            if not mq:
                continue
            lo, hi = min(mq), max(mq)
            for h, lp in mp.items():
                if not med_p or lp < TEMBOK_KALI * med_p or not (lo <= h <= hi):
                    continue
                lq = mq.get(h, 0)
                susut = lp - lq
                if susut < 0.8 * lp:
                    continue
                jual = volume.get(h, 0)
                if jual < 0.2 * susut:
                    out.append({"detik": q["detik"], "jenis": "ditarik", "sisi": sisi, "harga": h, "lot": lp, "transaksi": jual})
                elif jual >= 0.5 * susut:
                    out.append({"detik": q["detik"], "jenis": "dimakan", "sisi": sisi, "harga": h, "lot": lp, "transaksi": jual})
    return out


def skor_rekam(ev: list[dict]) -> dict:
    """Ringkasan peristiwa dan tambahan skor algo: tembok offer setelah HAKA yang diikuti penurunan, dan tembok ditarik."""
    oh = [e for e in ev if e["jenis"] == "offer_haka"]
    turun = sum(1 for e in oh if e.get("turun"))
    tarik = [e for e in ev if e["jenis"] == "ditarik"]
    skor, tanda = 0, []
    if turun >= 2:
        skor += 30 + min(20, 5 * (turun - 2))
        tanda.append(f"{turun} kali tembok offer muncul tepat setelah HAKA lalu harga turun 2 fraksi atau lebih.")
    elif oh:
        tanda.append(f"{len(oh)} kali tembok offer muncul setelah HAKA" + (f", {turun} di antaranya diikuti penurunan." if turun else "."))
    if len(tarik) >= 2:
        skor += 20 + min(10, 3 * (len(tarik) - 2))
        tanda.append(f"{len(tarik)} kali tembok antrean ditarik sebelum ditransaksikan (antrean untuk menakut-nakuti).")
    return {"skor": min(skor, 60), "tanda": tanda, "offerSetelahHaka": len(oh), "diikutiTurun": turun, "ditarik": len(tarik),
            "dimakan": sum(1 for e in ev if e["jenis"] == "dimakan"), "tembokMuncul": sum(1 for e in ev if e["jenis"] == "tembok_muncul")}


# ---- Arus dana: big money vs ritel, delta kumulatif (CVD), dan penyerapan --------------------------------------------
AMBANG_BIG = 100_000_000   # transaksi >= Rp100 juta dianggap big money
AMBANG_DELTA = 0.05        # delta seharian >= 5% dari total volume (HAKA >= 52,5%) dihitung sebagai arah
MIN_VOLUME_DELTA = 1000    # di bawah ini (lot seharian) delta tidak dinilai
MIN_BIG = 3                # bila transaksi >= ambang kurang dari ini, big money = 10% transaksi bernilai terbesar


def nilai(t: dict) -> float:
    return t["lot"] * 100 * t["harga"]


def big_money(trades: list[dict]) -> dict:
    """Nilai HAKA, HAKI, dan bersih (rupiah) untuk big money dan ritel, plus arah: akumulasi bila big money net beli
    sementara ritel net jual (dan sebaliknya distribusi)."""
    ts = [t for t in trades if t.get("aksi")]
    out = {"ambang": AMBANG_BIG, "dasar": "nilai", "big": None, "ritel": None, "arah": None}
    if not ts:
        return out
    ambang = AMBANG_BIG
    if sum(1 for t in ts if nilai(t) >= ambang) < MIN_BIG and len(ts) >= MIN_TRANSAKSI:
        ambang = sorted(nilai(t) for t in ts)[int(len(ts) * 0.9)]
        out["dasar"] = "persentil"
    out["ambang"] = round(ambang)

    def kelompok(xs):
        haka = sum(nilai(t) for t in xs if t["aksi"] == "haka")
        haki = sum(nilai(t) for t in xs if t["aksi"] == "haki")
        return {"n": len(xs), "haka": round(haka), "haki": round(haki), "net": round(haka - haki)}
    big = kelompok([t for t in ts if nilai(t) >= ambang])
    ritel = kelompok([t for t in ts if nilai(t) < ambang])
    out.update(big=big, ritel=ritel)
    tot_big = big["haka"] + big["haki"]
    if len(ts) >= MIN_TRANSAKSI and big["n"] >= MIN_BIG and tot_big and abs(big["net"]) >= 0.2 * tot_big:
        if big["net"] > 0 and ritel["net"] <= 0:
            out["arah"] = "akumulasi"
        elif big["net"] < 0 and ritel["net"] >= 0:
            out["arah"] = "distribusi"
    return out


def _divergensi(seri: list[dict]) -> str | None:
    if len(seri) < 5:
        return None
    h0, h1 = seri[0]["harga"], seri[-1]["harga"]
    d = seri[-1]["cvd"] - seri[0]["cvd"]
    fr = fraksi(h0)
    if h1 - h0 >= 2 * fr and d < 0:
        return "naik_tanpa_pembeli"
    if h0 - h1 >= 2 * fr and d > 0:
        return "turun_ditampung"
    return None


def cvd_seharian(tb_waktu: list[dict], harga: list[dict]) -> dict | None:
    """Delta kumulatif seharian dari trade book per 30 menit (lot HAKA - HAKI), dengan harga intraday di akhir tiap
    potongan. Dipakai bila tersedia karena kumpulan transaksi server bisa baru dimulai (mis. setelah restart)."""
    if len(tb_waktu or []) < 2 or not harga:
        return None
    hs = sorted(harga, key=lambda o: o["menit"])
    seri, c = [], 0.0
    for o in sorted(tb_waktu, key=lambda o: o["menit"]):
        c += o["lotHaka"] - o["lotHaki"]
        akhir = o["menit"] + 30
        h = next((x["harga"] for x in reversed(hs) if x["menit"] <= akhir), hs[0]["harga"])
        seri.append({"menit": min(akhir, hs[-1]["menit"]), "harga": h, "cvd": c})
    return {"seri": seri, "divergensi": _divergensi(seri), "akhir": c, "sumber": "seharian"}


def cvd(trades: list[dict]) -> dict:
    """Delta kumulatif per menit (lot HAKA - HAKI sejak transaksi pertama yang terkumpul) dan harga terakhir per menit.
    divergensi: harga naik >= 2 fraksi tetapi delta turun (kenaikan tanpa pembeli agresif), atau sebaliknya."""
    ts = sorted([t for t in trades if t.get("detik") is not None and t.get("aksi")], key=lambda t: t["detik"])
    seri, c, m = [], 0.0, None
    for t in ts:
        c += t["lot"] if t["aksi"] == "haka" else -t["lot"]
        k = t["detik"] // 60
        if seri and seri[-1]["menit"] == k:
            seri[-1].update(harga=t["harga"], cvd=c)
        else:
            seri.append({"menit": k, "harga": t["harga"], "cvd": c})
    return {"seri": seri[-400:], "divergensi": _divergensi(seri), "akhir": c, "sumber": "terkumpul"}


def penyerapan(potret: list[dict], trades: list[dict]) -> list[dict]:
    """Antrean terbaik yang dihajar transaksi tetapi terisi lagi tanpa harga bergeser, dari dua potret berurutan:
    - serap_bid: HAKI di bid terbaik >= separuh antreannya, bid itu tetap terbaik dan antreannya masih >= separuh
      semula (pembeli besar menampung penjual);
    - serap_offer: HAKA di offer terbaik >= separuh antreannya, offer tetap dan terisi lagi (penjual besar membagi)."""
    ps = sorted([p for p in potret if p.get("detik") is not None], key=lambda p: p["detik"])
    ts = [t for t in trades if t.get("detik") is not None]
    out = []
    for i in range(1, len(ps)):
        p, q = ps[i - 1], ps[i]
        dalam = [t for t in ts if p["detik"] < t["detik"] <= q["detik"]]
        for sisi, aksi in (("bid", "haki"), ("offer", "haka")):
            lp, lq = p.get(sisi) or [], q.get(sisi) or []
            if not lp or not lq or lp[0]["harga"] != lq[0]["harga"] or not lp[0].get("lot"):
                continue
            h, awal, kini = lp[0]["harga"], lp[0]["lot"], lq[0].get("lot") or 0
            kena = sum(t["lot"] for t in dalam if t["aksi"] == aksi and t["harga"] == h)
            if kena >= 0.5 * awal and kini >= 0.5 * awal:
                out.append({"detik": q["detik"], "jenis": "serap_" + sisi, "sisi": sisi, "harga": h, "lot": awal,
                            "transaksi": kena, "sisa": kini})
    return out


def arus(trades: list[dict], potret: list[dict] | None = None, cvd_hari: dict | None = None) -> dict:
    """Ringkasan arus dana untuk halaman dan screening: big money vs ritel, CVD (seharian bila tersedia), penyerapan,
    kesimpulan arah."""
    bm, cv = big_money(trades), (cvd_hari or cvd(trades))
    sp = penyerapan(potret or [], trades)
    nb, no = sum(1 for e in sp if e["jenis"] == "serap_bid"), sum(1 for e in sp if e["jenis"] == "serap_offer")
    poin, tanda = 0, []
    # Big money sungguhan (>= Rp100 juta) berbobot 2; bila hanya "10% transaksi terbesar" (saham sepi) berbobot 1.
    asli = bm["dasar"] == "nilai"
    besar = "Big money" if asli else "10% transaksi terbesar"
    kecil = "ritel" if asli else "transaksi lain"
    if bm["arah"] == "akumulasi":
        poin += 2 if asli else 1
        tanda.append(f"{besar} net beli Rp{_ribu(bm['big']['net'])} sementara {kecil} net jual Rp{_ribu(-bm['ritel']['net'])}.")
    elif bm["arah"] == "distribusi":
        poin -= 2 if asli else 1
        tanda.append(f"{besar} net jual Rp{_ribu(-bm['big']['net'])} sementara {kecil} net beli Rp{_ribu(bm['ritel']['net'])}.")
    # Arah delta seharian (trade flow Stockbit): HAKA jauh melebihi HAKI sepanjang hari, atau sebaliknya.
    tot = cv.get("total") or 0
    if cv.get("sumber") == "seharian" and tot >= MIN_VOLUME_DELTA and abs(cv["akhir"]) >= AMBANG_DELTA * tot:
        porsi = abs(cv["akhir"]) / tot * 100
        if cv["akhir"] > 0:
            poin += 1
            tanda.append(f"Delta seharian +{_ribu(cv['akhir'])} lot ({_koma(porsi)}% dari volume): HAKA lebih banyak sepanjang hari.")
        else:
            poin -= 1
            tanda.append(f"Delta seharian −{_ribu(-cv['akhir'])} lot ({_koma(porsi)}% dari volume): HAKI lebih banyak sepanjang hari.")
    if cv["divergensi"] == "naik_tanpa_pembeli":
        poin -= 1
        tanda.append("Harga naik tetapi delta kumulatif turun: kenaikan tidak didukung pembeli agresif.")
    elif cv["divergensi"] == "turun_ditampung":
        poin += 1
        tanda.append("Harga turun tetapi delta kumulatif naik: penurunan ditampung pembeli.")
    if nb >= 2 and nb > no:
        poin += 1
        tanda.append(f"{nb} kali bid terbaik dihajar lalu terisi lagi tanpa harga turun: ada pembeli besar yang menyerap.")
    if no >= 2 and no > nb:
        poin -= 1
        tanda.append(f"{no} kali offer terbaik disambar lalu terisi lagi tanpa harga naik: ada penjual besar yang membagi barang.")
    label = "Akumulasi" if poin >= 2 else "Cenderung akumulasi" if poin == 1 else "Distribusi" if poin <= -2 else "Cenderung distribusi" if poin == -1 else "Netral"
    return {"label": label, "poin": poin, "tanda": tanda, "bigMoney": bm, "cvd": cv, "serapBid": nb, "serapOffer": no,
            "penyerapan": sp[-20:]}


# ---- Data seharian untuk grafik trade flow ---------------------------------------------------------------------------
def intraday(j) -> list[dict]:
    """Grafik intraday Stockbit (/charts/KODE/daily?timeframe=today) -> [{menit, harga}] per menit sejak pembukaan."""
    out = []
    for x in ((j or {}).get("data") or {}).get("prices") or []:
        m = re.search(r"(\d{1,2}):(\d{2})", str(x.get("formatted_date") or ""))
        h = _angka(x.get("value"))
        if m and h:
            out.append({"menit": int(m[1]) * 60 + int(m[2]), "harga": h})
    return out


def tradeflow_menit(j) -> list[dict]:
    """Grafik trade flow Stockbit (/order-trade/trade-book/chart?time_interval=1m): data.buy dan data.sell berisi lot
    dan nilai KUMULATIF per menit sejak pembukaan. Hasil per menit: kumulatif dan selisih (net) lot serta nilai
    HAKA - HAKI. Uji 30 Nov 2026: BUMI buy 09:00 639.580 lot, 09:01 1.477.169 lot (naik terus = kumulatif)."""
    d = (j or {}).get("data") or {}

    def baca(xs):
        out = {}
        for x in xs or []:
            m = re.search(r"(\d{1,2}):(\d{2})", str(x.get("time") or ""))
            if m:
                ambil = lambda k: _angka((x.get(k) or {}).get("raw") if isinstance(x.get(k), dict) else x.get(k)) or 0
                out[int(m[1]) * 60 + int(m[2])] = (ambil("lot"), ambil("value"))
        return out
    beli, jual = baca(d.get("buy")), baca(d.get("sell"))
    seri, kb, kj, lb, lj = [], (0, 0), (0, 0), (0, 0), (0, 0)
    for menit in sorted(set(beli) | set(jual)):
        kb, kj = beli.get(menit, kb), jual.get(menit, kj)
        seri.append({"menit": menit, "lotBeli": kb[0], "lotJual": kj[0], "nilaiBeli": kb[1], "nilaiJual": kj[1],
                     "netLot": (kb[0] - lb[0]) - (kj[0] - lj[0]), "netNilai": (kb[1] - lb[1]) - (kj[1] - lj[1]),
                     "cvdLot": kb[0] - kj[0], "cvdNilai": kb[1] - kj[1]})
        lb, lj = kb, kj
    return seri


def cvd_menit(tf: list[dict], harga: list[dict]) -> dict | None:
    """Delta kumulatif seharian per menit dari trade flow Stockbit, dengan harga intraday per menit."""
    if len(tf or []) < 2:
        return None
    hs = sorted(harga or [], key=lambda o: o["menit"])
    # Tanpa harga intraday (screening tidak mengambilnya) delta tetap dihitung; hanya divergensi yang butuh harga.
    seri = [{"menit": o["menit"], "harga": next((x["harga"] for x in reversed(hs) if x["menit"] <= o["menit"]), hs[0]["harga"] if hs else None),
             "cvd": o["cvdLot"]} for o in tf]
    langkah = max(1, len(seri) // 400)
    tipis = seri[::langkah] + ([seri[-1]] if (len(seri) - 1) % langkah else [])
    return {"seri": tipis, "divergensi": _divergensi(seri) if hs else None, "akhir": seri[-1]["cvd"], "sumber": "seharian",
            "total": tf[-1]["lotBeli"] + tf[-1]["lotJual"]}


def tradebook_waktu(j) -> list[dict]:
    """Trade book per waktu (group_by=GROUP_BY_TIME, potongan 30 menit) -> [{menit, jam, lotHaka, lotHaki}]."""
    out = []
    for x in ((j or {}).get("data") or {}).get("book") or []:
        m = re.search(r"(\d{1,2}):(\d{2})", str(x.get("time") or ""))
        if not m:
            continue
        a, b = _angka((x.get("buy") or {}).get("lot")) or 0, _angka((x.get("sell") or {}).get("lot")) or 0
        if a or b:
            out.append({"menit": int(m[1]) * 60 + int(m[2]), "jam": f"{int(m[1]):02d}:{m[2]}", "lotHaka": a, "lotHaki": b})
    return out


# ---- Potensi lanjut naik (ARA) besok dari data hari ini --------------------------------------------------------------
def potensi(ob: dict | None, ar: dict | None, an: dict | None) -> dict:
    """Skor 0-100 kekuatan penutupan hari ini sebagai indikasi peluang lanjut naik/ARA besok: harga di ARA atau dekat
    tertinggi, kenaikan hari ini, delta seharian, big money, antrean bid vs offer, dan tembok offer. Dikurangi bila ada
    tembok offer dekat, arus distribusi, atau HAKA yang sering langsung dihajar. Indikasi, bukan kepastian."""
    ob, ar, an = ob or {}, ar or {}, an or {}
    info = ob.get("info") or {}
    h, prev = ob.get("harga"), ob.get("prev")
    ara, high = _angka(info.get("ara")), _angka(info.get("high"))
    if not h or not prev:
        return {"skor": None, "label": None, "alasan": []}
    naik = (h / prev - 1) * 100
    fr = fraksi(h)
    skor, alasan, minus = 0, [], []
    bid, off = ob.get("bid") or [], ob.get("offer") or []
    # Ditutup ARA: offer kosong dan antrean bid di harga terakhir (setelah penutupan, kolom "ara" Stockbit sudah berisi
    # batas ARA besok, mis. TFCO 30 Nov ditutup ARA Rp1.360 tetapi ara = 1.700), atau harga >= ARA selama jam bursa.
    antre_ara = not off and bool(bid) and bid[0].get("harga") == h and naik >= 7
    di_ara = antre_ara or bool(ara and h >= ara)
    if di_ara:
        skor += 35
        b0 = bid[0] if bid and bid[0].get("harga") == h else {}
        alasan.append(f"Ditutup ARA Rp{_ribu(h)}" + (f" dengan antrean bid {_ribu(b0['lot'])} lot" if b0.get("lot") else "")
                      + (f" dari {_ribu(b0['antrean'])} order" if b0.get("antrean") else "") + (", offer kosong" if not off else "") + ".")
    elif high and h >= high - fr and naik >= 5:
        skor += 15
        alasan.append(f"Ditutup di dekat tertinggi hari ini (Rp{_ribu(high)}), naik {_koma(naik)}%.")
    if naik >= 10 and not di_ara:
        skor += 10
        alasan.append(f"Naik {_koma(naik)}% hari ini.")
    elif 5 <= naik < 10 and not (high and h >= high - fr):
        skor += 5
    cv = ar.get("cvd") or {}
    tot = cv.get("total") or 0
    if cv.get("sumber") == "seharian" and tot:
        p = cv["akhir"] / tot
        if p >= 0.10:
            skor += 15
            alasan.append(f"Delta seharian +{_koma(p * 100)}% dari volume: HAKA mendominasi.")
        elif p >= AMBANG_DELTA:
            skor += 8
            alasan.append(f"Delta seharian +{_koma(p * 100)}% dari volume.")
        elif p <= -AMBANG_DELTA:
            skor -= 10
            minus.append(f"Delta seharian {_koma(p * 100)}% dari volume: HAKI lebih banyak.")
    bm = ar.get("bigMoney") or {}
    if bm.get("arah") == "akumulasi" and bm.get("dasar") == "nilai":
        skor += 10
        alasan.append("Big money (>= Rp100 juta) net beli.")
    tb = sum(x.get("lot") or 0 for x in bid[:10]); to = sum(x.get("lot") or 0 for x in off[:10])
    if tb + to and tb / (tb + to) >= 0.65:
        skor += 10
        alasan.append(f"Antrean bid {round(tb / (tb + to) * 100)}% dari 10 harga teratas.")
    tbo = ob.get("tembokOffer")
    if tbo and abs(tbo["harga"] - h) <= 2 * fr:
        skor -= 10
        minus.append(f"Tembok offer {_ribu(tbo['lot'])} lot di Rp{_ribu(tbo['harga'])}, dekat harga.")
    if "istribusi" in str(ar.get("label") or ""):
        skor -= 15
        minus.append(f"Arus dana: {ar['label'].lower()}.")
    if (an.get("pctDihajar") or 0) >= 40:
        skor -= 10
        minus.append(f"{an['pctDihajar']}% HAKA langsung disusul HAKI (pola algo menekan).")
    skor = max(0, min(100, skor))
    label = "Tinggi" if skor >= 60 else "Sedang" if skor >= 40 else "Rendah"
    return {"skor": skor, "label": label, "alasan": alasan, "minus": minus, "naikPct": round(naik, 2), "diAra": di_ara}


# ---- Movers (top gainer) Stockbit ------------------------------------------------------------------------------------
def _kode(x: dict) -> str:
    for k in ("symbol", "code", "stock_code", "company_code", "ticker", "stock", "symbol_2"):
        v = x.get(k)
        if isinstance(v, dict):
            v = v.get("code") or v.get("symbol")
        if isinstance(v, str) and re.fullmatch(r"[A-Z]{4}", v.strip().upper()):
            return v.strip().upper()
    for v in x.values():                      # kode di dalam objek bersarang (mis. stock_detail.code)
        if isinstance(v, dict):
            k = _kode(v)
            if k:
                return k
    return ""


def movers(j) -> list[dict]:
    """Daftar movers Stockbit -> [{t, harga, pct}] dari daftar terpanjang yang berisi kode saham. Nama kolom harga dan
    persen dicari dari beberapa kemungkinan karena format jawabannya belum terdokumentasi."""
    terbaik: list = []

    def nilai(x, kunci):
        for k in kunci:
            v = x.get(k)
            if isinstance(v, dict):
                v = v.get("raw", v.get("value"))
            n = _angka(str(v).replace("%", "")) if v is not None else None
            if n is not None:
                return n
        for v in x.values():
            if isinstance(v, dict):
                n = nilai(v, kunci)
                if n is not None:
                    return n
        return None

    def jalan(v, dalam=0):
        nonlocal terbaik
        if dalam > 6:
            return
        if isinstance(v, list) and v and isinstance(v[0], dict):
            rows = []
            for x in v[:200]:
                t = _kode(x)
                if t:
                    rows.append({"t": t, "harga": nilai(x, ("price", "last", "lastprice", "close")),
                                 "pct": nilai(x, ("percentage", "change_percentage", "percent", "change_percent", "pct", "percentage_change"))})
            if len(rows) > len(terbaik):
                terbaik = rows
        if isinstance(v, dict):
            for w in v.values():
                jalan(w, dalam + 1)
        elif isinstance(v, list):
            for w in v[:3]:
                jalan(w, dalam + 1)
    jalan(j)
    return terbaik


# ---- Sinyal Beli / Jual / Tunggu dengan harga bertahap ---------------------------------------------------------------
PORSI_BELI = (30, 30, 40)   # antre bertahap di tiga harga (Wawasan: cara masuk saham yang digerakkan algo)


def _turun(h: float, n: int) -> float:
    """Harga n fraksi di bawah h (fraksi mengikuti harga yang dilewati)."""
    for _ in range(n):
        h -= fraksi(h - 1)
    return h


def _naik(h: float, n: int) -> float:
    for _ in range(n):
        h += fraksi(h)
    return h


def _bulat(h: float) -> float:
    """Bulatkan ke bawah ke kelipatan fraksi harga BEI."""
    f = fraksi(h)
    return float(int(h // f) * f)


def sinyal(ob: dict | None, ar: dict | None, an: dict | None, pot: dict | None) -> dict:
    """Sinyal berbasis aturan dari data hari ini, bukan saran investasi personal:
    - BELI bila arus dana akumulasi/cenderung akumulasi dan potensi >= 40, atau arus akumulasi dengan delta positif;
    - JUAL bila arus distribusi/cenderung distribusi (termasuk saham ARA yang delta seharian negatif);
    - selain itu TUNGGU.
    Harga: beli selalu bertahap di tiga harga antrean bid (30/30/40%), tidak pernah sekaligus; stop di bawah harga
    terendah hari ini atau tahap terakhir; target dari tertinggi hari ini atau tembok offer. Jual bertahap 50/50."""
    ob, ar, an, pot = ob or {}, ar or {}, an or {}, pot or {}
    h = ob.get("harga")
    if not h:
        return {"aksi": None}
    info = ob.get("info") or {}
    low, high = _angka(info.get("low")), _angka(info.get("high"))
    bid, off = ob.get("bid") or [], ob.get("offer") or []
    label = str(ar.get("label") or "")
    cv = ar.get("cvd") or {}
    delta = (cv.get("akhir") or 0) / cv["total"] if cv.get("sumber") == "seharian" and cv.get("total") else 0
    skor = pot.get("skor") or 0
    akum, dist = "kumulasi" in label, "istribusi" in label
    alasan, catatan = [], []
    if dist:
        aksi = "JUAL"
        alasan.append(f"Arus dana {label.lower()}" + (f", delta seharian {_koma(delta * 100)}% dari volume" if delta else "") + ".")
        if pot.get("diAra"):
            alasan.append("Ditutup ARA tetapi HAKI lebih banyak sepanjang hari: kenaikan dipakai untuk membagi barang.")
    elif akum and (skor >= 40 or delta >= AMBANG_DELTA):
        aksi = "BELI"
        alasan.append(f"Arus dana {label.lower()}" + (f", delta seharian +{_koma(delta * 100)}% dari volume" if delta > 0 else "") + ".")
        if skor >= 40:
            alasan.append(f"Potensi lanjut naik {pot.get('label', '').lower()} (skor {skor}).")
    else:
        aksi = "TUNGGU"
        alasan.append("Arus dana dan potensi belum searah; tunggu konfirmasi." if not akum else "Arus dana mendukung tetapi kekuatan penutupan belum cukup.")
    algo = (an.get("pctDihajar") or 0) >= 40 or (an.get("skor") or 0) >= 35
    if algo:
        catatan.append("Ada tanda algo: jangan HAKA, pakai antrean di bid.")
    out = {"aksi": aksi, "alasan": alasan, "catatan": catatan, "tahap": [], "stop": None, "target": []}
    if aksi == "BELI":
        b0 = bid[0]["harga"] if bid else h
        if pot.get("diAra"):
            # Antre di ARA jarang kebagian; rencana untuk besok dari harga penutupan ke bawah.
            catatan.append("Ditutup ARA: antre di harga ARA jarang kebagian. Rencana di bawah untuk pembukaan besok; batalkan bila dibuka jauh di atas.")
            b0 = h
        tb = (ob.get("tembokBid") or {}).get("harga")
        h1 = b0
        h2 = tb if tb and _turun(b0, 5) <= tb < b0 else _turun(b0, 2)
        # Tahap 3 di harga terendah hari ini hanya bila dalam 5% dari tahap 1 (data asli TFCO 30 Nov: terendah Rp1.070
        # saat penutupan ARA Rp1.360 terlalu jauh); selain itu 3 fraksi di bawah tahap 2.
        h3 = low if low and h1 * 0.95 <= low < h2 else _turun(h2, 3)
        out["tahap"] = [{"porsi": p_, "harga": x} for p_, x in zip(PORSI_BELI, (h1, h2, h3))]
        rata = sum(p_ * x for p_, x in zip(PORSI_BELI, (h1, h2, h3))) / 100
        out["stop"] = _turun(h3, 2)
        # Target dari besar risiko: 1,5x dan 3x jarak rata-rata ke stop; target 1 turun ke tembok offer bila lebih dekat.
        risiko = rata - out["stop"]
        t1, t2 = _naik(_bulat(rata + 1.5 * risiko), 1), _naik(_bulat(rata + 3 * risiko), 1)
        tbo = (ob.get("tembokOffer") or {}).get("harga")
        if tbo and rata < tbo < t1:
            t1 = tbo
            catatan.append(f"Ada tembok offer di Rp{_ribu(tbo)}: target 1 disamakan dengan tembok itu.")
        out["target"] = [t1, max(t2, _naik(t1, 2))]
        out["rataRata"] = round(rata, 1)
        out["risikoPct"] = round((1 - out["stop"] / rata) * 100, 1)
        out["naikPct"] = round((t1 / rata - 1) * 100, 1)
    elif aksi == "JUAL":
        o0 = off[0]["harga"] if off else h
        h1 = o0 if off else h
        h2 = _naik(h1, 2)
        out["tahap"] = [{"porsi": 50, "harga": h1}, {"porsi": 50, "harga": h2}]
        out["stop"] = _turun(low, 1) if low and h * 0.95 <= low < h else _turun(h, 3)
        catatan.append(f"Bagi yang memegang: kurangi bertahap di offer; sisa dijual bila harga ditutup di bawah Rp{_ribu(out['stop'])}.")
        if pot.get("diAra") and not off:
            out["tahap"] = [{"porsi": 50, "harga": h}, {"porsi": 50, "harga": _turun(h, 2)}]
            catatan.append("Offer kosong karena ARA; jual saat antrean ARA mulai menipis atau di pembukaan besok.")
    return out
