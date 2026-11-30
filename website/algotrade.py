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
