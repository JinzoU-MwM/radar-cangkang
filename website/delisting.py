"""Potensi delisting lewat go private dan buyback: saham dengan free float kecil yang pengendalinya tampak memilih
membeli kembali saham publik (penawaran tender) dan keluar dari bursa daripada memenuhi aturan free float BEI.
Bukan delisting paksa karena pailit/bangkrut: sinyal pailit, PKPU, dan rugi mengurangi skor.

Dasar aturan: Peraturan I-A BEI sebagaimana diubah Kep-00045/BEI/03-2026 (31 Maret 2026). Free float minimum 15%.
Emiten berkapitalisasi >= Rp5 T dengan free float < 12,5% wajib mencapai 12,5% paling lambat 31 Maret 2027 dan 15%
paling lambat 31 Maret 2028; emiten di bawah Rp5 T wajib 15% paling lambat 31 Maret 2029. Pelanggaran berujung
sanksi berjenjang (denda, suspensi, hingga delisting); delisting tidak otomatis. Jumlah pemegang saham minimal 300
(Peraturan I-A, syarat tetap tercatat).

Sinyal "tidak mau memenuhi" dihitung dari data yang ada (tanpa memanggil Stockbit): free float sangat kecil,
pemegang tunggal hampir 100%, jumlah pemegang saham sedikit dan terus turun (saham publik diserap), serta berita
go private / penawaran tender, dan laba positif (pengendali mampu membeli kembali). Rencana menambah saham publik
(rights issue, private placement), rugi, serta berita pailit/PKPU/delisting paksa mengurangi skor.
Contoh pola: IBST (iForte 99,99%), EDGE, BTPN (SMBC: go private, tender offer Rp4.500/saham, Des 2026).
Hasil berupa indikasi, bukan kepastian delisting.
"""
from __future__ import annotations

import re

VERSI = 2
FF_BATAS = 15.0          # free float minimum aturan baru (%)
MCAP_BESAR = 5e12        # batas kapitalisasi untuk tenggat bertahap
PEMEGANG_MIN = 300
SKOR_MIN = 5
JUMLAH = 30
ATURAN = ("Peraturan I-A BEI (Kep-00045/BEI/03-2026): free float minimal 15%. Kapitalisasi >= Rp5 T dengan free float "
          "< 12,5%: 12,5% paling lambat 31 Mar 2027 dan 15% paling lambat 31 Mar 2028; di bawah Rp5 T: 15% paling lambat "
          "31 Mar 2029. Sanksi berjenjang sampai suspensi dan delisting; delisting tidak otomatis.")

RX_GO_PRIVATE = re.compile(r"go[- ]?private|delisting sukarela|voluntary delisting|hengkang dari bursa|tinggalkan bursa|"
                           r"keluar dari bursa|(rencana|mau|akan|bakal|siapkan|putuskan)\s+(voluntary\s+)?delisting", re.I)
RX_TENDER = re.compile(r"penawaran tender|tender offer|\bPTW\b|pembelian kembali saham|buyback", re.I)
# Delisting paksa / masalah keuangan: bukan pola go private + buyback.
RX_PAKSA = re.compile(r"pailit|bangkrut|\bPKPU\b|penundaan kewajiban|going concern|delisting paksa|forced delisting|"
                      r"dihapus paksa|suspensi.{0,20}(24|dua puluh empat) bulan|gagal bayar", re.I)
RX_HARGA_TENDER = re.compile(r"Rp\s?([\d.,]+)\s*(?:per|/)\s*saham", re.I)
RX_TAMBAH = re.compile(r"rights? issue|\bHMETD\b|\bPMTHMETD\b|private placement|penambahan modal|penawaran umum terbatas|"
                       r"pelepasan saham|divestasi saham|memenuhi (ketentuan )?free float|menambah free float", re.I)
RX_SANKSI = re.compile(r"suspensi|penghentian sementara|notasi khusus|papan pemantauan", re.I)


def _f(v):
    try:
        return float(v)
    except (TypeError, ValueError):
        return None


def _id(v, d=1) -> str:
    return f"{v:,.{d}f}".replace(",", "#").replace(".", ",").replace("#", ".")


def free_float(ks: dict | None, pemegang: list) -> tuple[float | None, str]:
    """Free float Stockbit (Key Stats) bila ada; bila tidak, perkiraan 100% dikurangi pemegang >= 5%."""
    ff = _f((ks or {}).get("freeFloat"))
    if ff is not None:
        return ff, "Stockbit"
    besar = [p for p in pemegang if (_f(p[1]) or 0) >= 5]
    if not pemegang:
        return None, ""
    return max(0.0, round(100 - sum(_f(p[1]) or 0 for p in besar), 2)), "perkiraan"


def tren_pemegang(jumlah: list, bulan: int = 6) -> dict | None:
    """Jumlah pemegang saham terakhir dan perubahannya dibanding ±`bulan` bulan sebelumnya."""
    rows = sorted((r for r in jumlah or [] if len(r) >= 2 and _f(r[1])), key=lambda r: r[0])
    if not rows:
        return None
    akhir = rows[-1]
    awal = rows[-1 - bulan] if len(rows) > bulan else rows[0]
    ubah = akhir[1] / awal[1] - 1 if awal[1] and awal is not akhir else None
    return {"n": int(akhir[1]), "tgl": akhir[0], "awal": int(awal[1]), "awalTgl": awal[0], "ubah": ubah}


def kelompok(pemegang: list) -> tuple[str, float, list[str]] | None:
    """Pemegang terbesar beserta afiliasi yang namanya berawalan sama (mis. DIGITAL EDGE + DIGITAL EDGE (HK) SPVI)."""
    if not pemegang:
        return None
    top = max(pemegang, key=lambda p: _f(p[1]) or 0)
    kata = re.sub(r"[^A-Z0-9 ]", " ", str(top[0]).upper()).split()
    kunci = " ".join(kata[:2]) if len(kata) >= 2 and len(kata[0]) > 2 else str(top[0]).upper()
    anggota = [p for p in pemegang if p is top or (len(kunci) >= 6 and re.sub(r"[^A-Z0-9 ]", " ", str(p[0]).upper()).split()[:len(kunci.split())] == kunci.split())]
    return str(top[0]), round(sum(_f(p[1]) or 0 for p in anggota), 2), [str(p[0]) for p in anggota]


def tenggat(mcap: float | None, ff: float | None) -> str:
    if mcap and mcap >= MCAP_BESAR and (ff is None or ff < 12.5):
        return "12,5% paling lambat 31 Mar 2027, 15% paling lambat 31 Mar 2028"
    return "15% paling lambat 31 Mar 2029"


def sinyal_berita(berita: list) -> dict:
    """Berita/keterbukaan yang menyinggung go private, tender, tambah saham publik, atau sanksi bursa."""
    out = {"goPrivate": [], "tender": [], "tambah": [], "sanksi": [], "paksa": [], "hargaTender": None}
    for u in berita or []:
        teks = f"{u.get('title') or ''} {u.get('summary') or ''}"
        ringkas = {"date": str(u.get("date") or "")[:10], "title": str(u.get("title") or "")[:160], "url": u.get("url") or ""}
        for k, rx in (("goPrivate", RX_GO_PRIVATE), ("tender", RX_TENDER), ("tambah", RX_TAMBAH), ("sanksi", RX_SANKSI),
                      ("paksa", RX_PAKSA)):
            if rx.search(teks) and len(out[k]) < 3:
                out[k].append(ringkas)
        # Harga tender offer dari berita terbaru yang menyebut tender/go private: "tender offer Rp4.500 per saham".
        if out["hargaTender"] is None and (RX_TENDER.search(teks) or RX_GO_PRIVATE.search(teks)):
            m = RX_HARGA_TENDER.search(teks)
            v = _f(m.group(1).rstrip(".,").replace(".", "").replace(",", ".")) if m else None
            if v and 10 <= v <= 1e6:
                out["hargaTender"] = {"harga": v, **ringkas}
    return out


def laba_4q(ks: dict | None) -> float | None:
    """Laba bersih 4 kuartal terakhir dari Key Stats (Rp)."""
    q = ((ks or {}).get("kuartal") or {}).get("Net Income") or {}
    urut = sorted(q, key=lambda k: (k[-2:], k[:2]))[-4:]
    return sum(q[k] for k in urut) if len(urut) == 4 else None


def nilai_satu(t: str, ks: dict | None, profil: dict | None, berita: list | None = None) -> dict | None:
    """Skor potensi delisting satu saham; None bila free float sudah >= 15% atau data tidak cukup."""
    pem = [p for p in (profil or {}).get("pemegang") or [] if p and p[0]]
    ff, sumber = free_float(ks, pem)
    if ff is None or ff >= FF_BATAS:
        return None
    kel = kelompok(pem)
    top, top_pct = (kel[0], kel[1]) if kel else (None, None)
    tr = tren_pemegang((profil or {}).get("jumlah"))
    mcap = _f((ks or {}).get("mcap"))
    skor, alasan = 0, []

    s = 4 if ff < 5 else 3 if ff < 7.5 else 2 if ff < 10 else 1
    skor += s
    alasan.append(f"Free float {_id(ff, 2)}% ({sumber}), di bawah minimum 15%" + (" dan di bawah batas lama 7,5%" if ff < 7.5 else ""))
    if top_pct is not None and top_pct >= 80:
        skor += 3 if top_pct >= 95 else 2 if top_pct >= 90 else 1
        alasan.append(f"Pengendali {top} {_id(top_pct, 2)}%" + (f" bersama {len(kel[2]) - 1} afiliasi" if len(kel[2]) > 1 else ""))
    if tr:
        if tr["n"] < PEMEGANG_MIN:
            skor += 3
            alasan.append(f"Hanya {tr['n']} pemegang saham ({tr['tgl']}), di bawah syarat {PEMEGANG_MIN}")
        elif tr["n"] < 1000:
            skor += 2 if tr["n"] < 500 else 1
            alasan.append(f"Pemegang saham sedikit: {_id(tr['n'], 0)} ({tr['tgl']})")
        if tr["ubah"] is not None and tr["ubah"] <= -0.1:
            skor += 2 if tr["ubah"] <= -0.3 else 1
            alasan.append(f"Jumlah pemegang turun {_id(-tr['ubah'] * 100, 0)}% sejak {tr['awalTgl']} ({_id(tr['awal'], 0)} → {_id(tr['n'], 0)}): saham publik diserap")
    laba = laba_4q(ks)
    if laba is not None:
        if laba > 0:
            skor += 1
            alasan.append("Laba bersih 4 kuartal terakhir positif: pengendali mampu membeli kembali saham publik")
        else:
            skor -= 2
            alasan.append("Rugi 4 kuartal terakhir: risiko delisting paksa, bukan go private")
    sb = sinyal_berita(berita)
    if sb["goPrivate"]:
        skor += 4
        alasan.append("Berita/keterbukaan: rencana go private atau delisting sukarela")
    if sb["tender"]:
        skor += 2
        alasan.append("Ada penawaran tender atau pembelian kembali saham")
    if sb["hargaTender"]:
        alasan.append(f"Harga tender disebut Rp{_id(sb['hargaTender']['harga'], 0)}/saham ({sb['hargaTender']['date']})")
    if sb["paksa"]:
        skor -= 4
        alasan.append("Ada berita pailit/PKPU/gagal bayar atau delisting paksa: bukan pola buyback")
    if sb["tambah"]:
        skor -= 3
        alasan.append("Ada rencana menambah saham publik (rights issue/placement): cenderung memenuhi aturan")
    return {"t": t, "skor": skor, "ff": ff, "ffSumber": sumber, "mcap": mcap,
            "pengendali": [top, top_pct] if top else None,
            "pemegang": [[p[0], _f(p[1])] for p in sorted(pem, key=lambda p: -(_f(p[1]) or 0))[:4]],
            "jumlahPemegang": tr, "tenggat": tenggat(mcap, ff), "alasan": alasan, "berita": sb, "laba4q": laba,
            "hargaTender": sb["hargaTender"],
            "kuat": "Kuat" if skor >= 10 else "Sedang" if skor >= 7 else "Lemah"}


def nilai(ks_semua: dict, profil_semua: dict, harga: dict | None = None, nama: dict | None = None,
          kode_aktif: dict | set | None = None, berita_fn=None, jumlah: int = JUMLAH, skor_min: int = SKOR_MIN) -> dict:
    """Daftar potensi delisting. berita_fn(t) -> list berita (dipanggil hanya untuk calon yang lolos tahap data)."""
    harga, nama = harga or {}, nama or {}
    kode = set(ks_semua or {}) | set(profil_semua or {})
    if kode_aktif:
        kode &= set(kode_aktif)
    kode = {t for t in kode if re.fullmatch(r"[A-Z]{4}", t) and not t.startswith("X")}   # tanpa ETF/reksa dana (Xxxx)
    tahap1 = [r for t in sorted(kode) if (r := nilai_satu(t, (ks_semua or {}).get(t), (profil_semua or {}).get(t)))]
    # Berita hanya untuk calon yang skornya sudah dekat ambang (hemat panggilan).
    calon = sorted(tahap1, key=lambda r: -r["skor"])[: jumlah * 2]
    rows = []
    for r in calon:
        if berita_fn and r["skor"] >= skor_min - 3:
            try:
                r = nilai_satu(r["t"], (ks_semua or {}).get(r["t"]), (profil_semua or {}).get(r["t"]), berita_fn(r["t"])) or r
            except Exception:
                pass
        if r["skor"] >= skor_min:
            h = harga.get(r["t"]) or {}
            r.update({"nama": nama.get(r["t"], ""), "harga": h.get("h"), "ubah1m": h.get("m")})
            if r.get("hargaTender") and r["harga"]:
                r["hargaTender"]["premi"] = r["hargaTender"]["harga"] / r["harga"] - 1
            rows.append(r)
    rows.sort(key=lambda r: (-r["skor"], r["ff"]))
    return {"versi": VERSI, "aturan": ATURAN, "dinilai": len(kode), "ffKecil": len(tahap1), "rows": rows[:jumlah]}
