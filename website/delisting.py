"""Potensi delisting lewat go private dan buyback: saham dengan free float kecil yang pengendalinya tampak memilih
membeli kembali saham publik (penawaran tender) dan keluar dari bursa daripada memenuhi aturan free float BEI.
Bukan delisting paksa karena pailit/bangkrut: sinyal pailit, PKPU, dan rugi mengurangi skor.

Dasar aturan: Peraturan I-A BEI sebagaimana diubah Kep-00045/BEI/03-2026 (31 Maret 2026). Free float minimum 15%.
Emiten berkapitalisasi >= Rp5 T dengan free float < 12,5% wajib mencapai 12,5% paling lambat 31 Maret 2027 dan 15%
paling lambat 31 Maret 2028; emiten di bawah Rp5 T wajib 15% paling lambat 31 Maret 2029. Pelanggaran berujung
sanksi berjenjang (denda, suspensi, hingga delisting); delisting tidak otomatis. Jumlah pemegang saham minimal 300
(Peraturan I-A, syarat tetap tercatat).

Sinyal "tidak mau memenuhi" dihitung dari data yang ada (tanpa memanggil Stockbit): free float sangat kecil,
free float di bawah 10%, pemegang tunggal hampir 100% (lebih kuat bila pengendali asing), saham beredar dan saham
publik sedikit (buyback murah), tidak ada transaksi berarti (tidak ada yang menjual), jumlah pemegang saham sedikit
dan terus turun (saham publik diserap), serta berita
go private / penawaran tender, dan laba positif (pengendali mampu membeli kembali). Rencana menambah saham publik
(rights issue, private placement), rugi, serta berita pailit/PKPU/delisting paksa mengurangi skor.
Contoh pola: IBST (iForte 99,99%), EDGE, BTPN (SMBC: go private, tender offer Rp4.500/saham, Des 2026).
Free float kecil karena aksi korporasi baru yang mendilusi publik (rights issue, private placement, refloat, inbreng,
konversi utang, penerbitan saham baru, merger, tender wajib pengendali baru, lonjakan
jumlah pemegang) dikecualikan, mis. FORU setelah rights issue.
Hasil berupa indikasi, bukan kepastian delisting.
"""
from __future__ import annotations

import math
import re
from datetime import date, timedelta

VERSI = 8
FF_BATAS = 15.0          # free float minimum aturan baru (%)
FF_CALON = 10.0          # calon: free float di bawah 10% (masih jauh dari 15%, perlu menjual banyak saham untuk memenuhi)
PUBLIK_KECIL = 50e6      # saham publik < 50 juta lembar (batas jumlah saham free float aturan lama)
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
# Acuan (sudah/sedang go private) hanya bila rencana go private disebut di JUDUL, atau ada tender SUKARELA (tender wajib
# = pengendali baru setelah akuisisi, bukan go private).
# Pengumuman delisting resmi ("Delisting Saham", "Penghapusan Pencatatan"): go private bila perusahaan masih laba,
# delisting paksa bila rugi.
RX_DELIST_JUDUL = re.compile(r"^\s*(pengumuman\s+)?delisting\s+saham\s*$|penghapusan pencatatan", re.I)
RX_SUKARELA = re.compile(r"tender (offer )?sukarela|penawaran tender sukarela|voluntary tender", re.I)
RX_HARGA_TENDER = re.compile(r"Rp\s?([\d.,]+)\s*(?:per|/)\s*saham", re.I)
RX_TAMBAH = re.compile(r"rights? issue|\bHMETD\b|\bPMTHMETD\b|private placement|penambahan modal|penawaran umum terbatas|"
                       r"pelepasan saham|divestasi saham|memenuhi (ketentuan )?free float|menambah free float|re-?float", re.I)
# Aksi korporasi yang mendilusi publik atau membuat free float kecil untuk sementara (dikecualikan): rights issue /
# private placement / refloat / inbreng / konversi utang jadi saham / penerbitan saham baru / merger milik emiten
# sendiri, dan tender offer WAJIB (pengendali baru setelah akuisisi, wajib refloat). Tender sukarela tetap sinyal
# go private. "Penambahan modal" anak usaha tidak dihitung.
RX_AKSI = re.compile(r"rights? issue|\bHMETD\b|\bPMTHMETD\b|private placement|penawaran umum terbatas|re-?float|"
                     r"tender (offer )?wajib|penawaran tender wajib|mandatory tender|inbreng|konversi (utang|obligasi|pinjaman)|"
                     r"debt (to )?equity|penerbitan saham baru|penggabungan usaha|merger|pengambilalihan|"
                     r"perubahan pengendali|pengendali baru", re.I)
RX_ANAK = re.compile(r"anak (usaha|perusahaan)|entitas anak", re.I)
# Yang dicari: free float kecil SEJAK LAMA tanpa aksi korporasi; pengendali tidak bergerak menambah saham publik.
AKSI_HARI = 730          # aksi korporasi 2 tahun terakhir membuat saham dikecualikan
LONJAK = 0.5             # jumlah pemegang naik >= 50% dalam 6 bulan terakhir: tanda aksi korporasi (rights issue, IPO)
LONJAK_LAMA = 1.0        # riwayat lebih lama: hanya lonjakan >= 100% antarbulan (lonjakan kecil bisa dari ritel masuk saat harga digoreng)
# Peringatan BEI soal free float (peringatan tertulis, notasi khusus, papan pemantauan) yang belum ditanggapi dengan aksi
# memenuhi: pengendali tidak bergerak, sinyal go private.
RX_PERINGATAN = re.compile(r"peringatan[^.]{0,60}free float|free float[^.]{0,60}(peringatan|notasi|tidak memenuhi|belum memenuhi|"
                           r"belum penuhi|tidak penuhi)|(notasi khusus|papan pemantauan)[^.]{0,60}free float|"
                           r"(tidak|belum) (memenuhi|penuhi)[^.]{0,40}(ketentuan )?(jumlah saham )?free float", re.I)
# Status suspensi: penghentian sementara perdagangan yang belum dicabut (pencabutan "hanya di pasar negosiasi" belum
# membuka pasar reguler). Calon harus masih bisa diperdagangkan.
RX_SUSPEN = re.compile(r"penghentian sementara perdagangan|suspensi saham|disuspensi|\bsuspen|\bgembok|bekukan saham|hentikan (sementara )?perdagangan", re.I)
RX_BUKA = re.compile(r"pencabutan penghentian sementara|pembukaan penghentian sementara|buka (lagi )?(suspensi|gembok)|cabut suspensi|"
                     r"suspensi dicabut|lepas (dari )?suspensi|dibuka kembali|kembali diperdagangkan", re.I)
RX_NEGO = re.compile(r"hanya di pasar negosiasi", re.I)
# Bantahan: "Bantah Mau Delisting" bukan rencana go private.
RX_BANTAH = re.compile(r"bantah|tidak (ada )?(rencana|berencana)|belum (ada )?rencana|tidak akan (go private|delisting)", re.I)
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


def sinyal_berita(berita: list, hari_ini: str | None = None) -> dict:
    """Berita/keterbukaan yang menyinggung go private, tender, tambah saham publik, atau sanksi bursa; "aksi" = aksi
    korporasi AKSI_HARI hari terakhir yang membuat free float kecil untuk sementara."""
    out = {"goPrivate": [], "tender": [], "tambah": [], "sanksi": [], "paksa": [], "bantah": [], "aksi": [], "peringatan": [], "hargaTender": None,
           "suspen": None, "buka": None, "goPrivateJudul": False, "sukarela": False, "delisting": None}
    batas = ((date.fromisoformat(hari_ini) if hari_ini else date.today()) - timedelta(days=AKSI_HARI)).isoformat()
    for u in berita or []:
        teks = f"{u.get('title') or ''} {u.get('summary') or ''}"
        ringkas = {"date": str(u.get("date") or "")[:10], "title": str(u.get("title") or "")[:160], "url": u.get("url") or ""}
        judul = str(u.get("title") or "")
        bantah = bool(RX_BANTAH.search(teks) and re.search(r"delisting|go[- ]?private", teks, re.I))
        if bantah and len(out["bantah"]) < 3:
            out["bantah"].append(ringkas)
        if not bantah and RX_GO_PRIVATE.search(judul):
            out["goPrivateJudul"] = True
        if RX_DELIST_JUDUL.search(judul) and not out["delisting"]:
            out["delisting"] = ringkas
        if RX_SUKARELA.search(teks):
            out["sukarela"] = True
        if RX_PERINGATAN.search(teks) and len(out["peringatan"]) < 3:
            out["peringatan"].append(ringkas)
        # Kejadian suspensi/pencabutan terbaru (dari judul): dipakai menentukan status perdagangan kini.
        if RX_BUKA.search(judul) and not RX_NEGO.search(judul):
            if not out["buka"] or ringkas["date"] > out["buka"]["date"]:
                out["buka"] = ringkas
        elif RX_SUSPEN.search(judul) or RX_NEGO.search(judul):
            if not out["suspen"] or ringkas["date"] > out["suspen"]["date"]:
                out["suspen"] = ringkas
        # Aksi korporasi dicek dari judul saja: ringkasan laporan rutin sering menyinggung rights issue lama.
        if RX_AKSI.search(judul) and not RX_ANAK.search(judul) and ringkas["date"] >= batas and len(out["aksi"]) < 3:
            out["aksi"].append(ringkas)
        for k, rx in (("goPrivate", RX_GO_PRIVATE), ("tender", RX_TENDER), ("tambah", RX_TAMBAH), ("sanksi", RX_SANKSI),
                      ("paksa", RX_PAKSA)):
            if (bantah and k in ("goPrivate", "tambah")) or (k == "tambah" and RX_ANAK.search(teks)):
                continue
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


def sepi(tek: dict | None) -> tuple[int, str] | None:
    """Transaksi sepi dari ringkasan teknikal harian (Recovery): harga tidak bergerak berbulan-bulan dan volume kosong
    berarti hampir tidak ada yang menjual (atau saham disuspensi)."""
    if not tek:
        return None
    ret = tek.get("ret") or {}

    def diam(k):
        return ret.get(k) is not None and abs(ret[k]) < 0.01
    # Harga diam total 3 bulan tanpa volume: kemungkinan suspensi (lihat status_suspen), bukan sekadar sepi.
    if diam("1M") and diam("3M") and tek.get("volRasio") is None:
        return None
    if diam("1M") or (tek.get("volRasio") is not None and tek["volRasio"] < 0.3):
        return 1, "Transaksi sangat sepi sebulan terakhir: hampir tidak ada yang menjual"
    return None


def status_suspen(sb: dict, tek: dict | None) -> str:
    """Alasan saham dianggap sedang disuspensi ("" bila masih diperdagangkan)."""
    s, b = sb.get("suspen"), sb.get("buka")
    if s and (not b or s["date"] >= b["date"]):
        return f"Sedang disuspensi sejak {s['date']}: {s['title'][:80]}"
    ret = (tek or {}).get("ret") or {}
    diam = all(ret.get(k) is not None and abs(ret[k]) < 0.01 for k in ("1M", "3M"))
    if tek and diam and tek.get("volRasio") is None and not (b and s is None):
        return "Tidak ada transaksi 3 bulan (harga diam, volume kosong): kemungkinan disuspensi"
    return ""


def lonjakan(jumlah: list) -> tuple[str, float] | None:
    """Kenaikan jumlah pemegang saham terbesar antarbulan di seluruh riwayat (bila >= LONJAK_LAMA): (tanggal, persen)."""
    rows = sorted((x for x in jumlah or [] if len(x) >= 2 and _f(x[1])), key=lambda x: x[0])
    naik = [(b[0], b[1] / a[1] - 1) for a, b in zip(rows, rows[1:]) if a[1]]
    best = max(naik, key=lambda x: x[1], default=None)
    return best if best and best[1] >= LONJAK_LAMA else None


PENGENDALI_BARU = 50.0   # pemegang yang naik dari < 5% ke >= 50% dalam AKSI_HARI: pengendali baru setelah akuisisi


def insider_sinyal(holders: list | None, hari_ini: str | None = None) -> dict:
    """Dari pergerakan pemegang saham 5%+ (InsiderNews Stockbit, `holders` hasil get_insider): pengendali baru dalam
    AKSI_HARI (mis. ANJT: First Resources 0% -> 95,92% sejak Mei 2025) dan apakah pengendali pernah menjual."""
    out = {"baru": None, "tidakJual": None, "jual": None}
    if not holders:
        return out
    batas = ((date.fromisoformat(hari_ini) if hari_ini else date.today()) - timedelta(days=AKSI_HARI)).isoformat()
    kata1 = lambda n: (re.sub(r"[^A-Z0-9 ]", " ", str(n).upper()).split() or [""])[0]
    # Pengendali lama yang melepas (dari >= 50% ke < 5%): bila namanya segrup dengan pemegang baru (kata pertama sama,
    # mis. IRON MOUNTAIN HONG KONG -> IRON MOUNTAIN ASIA), itu pengalihan internal grup, bukan pengendali baru.
    lepas = {kata1(h.get("name")) for h in holders if (_f(h.get("from")) or 0) >= PENGENDALI_BARU and (_f(h.get("to")) or 0) < 5}
    for h in holders:
        if ((_f(h.get("from")) or 0) < 5 and (_f(h.get("to")) or 0) >= PENGENDALI_BARU and str(h.get("firstDate") or "") >= batas
                and kata1(h.get("name")) not in lepas):
            out["baru"] = h
            break
    top = max(holders, key=lambda h: _f(h.get("to")) or 0)
    if (_f(top.get("to")) or 0) >= PENGENDALI_BARU:
        if top.get("sells"):
            out["jual"] = top
        elif top.get("buys"):
            out["tidakJual"] = top
    return out


def kecuali(tr: dict | None, sb: dict, jumlah: list | None = None, ins: dict | None = None) -> str:
    """Alasan dikecualikan: free float kecil karena aksi korporasi, bukan kecil sejak lama."""
    if ins and ins.get("baru"):
        h = ins["baru"]
        return (f"Pengendali baru: {h['name']} {_id(_f(h.get('from')) or 0, 2)}% → {_id(_f(h.get('to')) or 0, 2)}% sejak "
                f"{h.get('firstDate')} (akuisisi; pengendali baru biasanya wajib refloat)")
    if tr and tr.get("ubah") is not None and tr["ubah"] >= LONJAK:
        return f"Jumlah pemegang saham melonjak {_id(tr['ubah'] * 100, 0)}% sejak {tr['awalTgl']}: free float kecil karena aksi korporasi"
    lj = lonjakan(jumlah)
    if lj:
        return f"Jumlah pemegang saham melonjak {_id(lj[1] * 100, 0)}% pada {lj[0]}: pernah ada aksi korporasi"
    if sb["aksi"]:
        a = sb["aksi"][0]
        return f"Aksi korporasi {a['date']}: {a['title'][:90]}"
    return ""


def nilai_satu(t: str, ks: dict | None, profil: dict | None, berita: list | None = None, tek: dict | None = None,
               hari_ini: str | None = None, insider: list | None = None) -> dict | None:
    """Skor potensi delisting satu saham; None bila free float sudah >= FF_CALON atau data tidak cukup. Bila free float
    kecil karena aksi korporasi baru, hasil membawa "kecuali" (alasan) dan tidak masuk daftar."""
    pem = [p for p in (profil or {}).get("pemegang") or [] if p and p[0]]
    ff, sumber = free_float(ks, pem)
    if ff is None or ff >= FF_CALON:
        return None
    kel = kelompok(pem)
    top, top_pct = (kel[0], kel[1]) if kel else (None, None)
    tr = tren_pemegang((profil or {}).get("jumlah"))
    mcap = _f((ks or {}).get("mcap"))
    skor, alasan, asing = 0, [], False

    s = 4 if ff < 5 else 3 if ff < 7.5 else 2 if ff < 10 else 1
    skor += s
    alasan.append(f"Free float {_id(ff, 2)}% ({sumber}), di bawah minimum 15%" + (" dan di bawah batas lama 7,5%" if ff < 7.5 else ""))
    if top_pct is not None and top_pct >= 80:
        skor += 3 if top_pct >= 95 else 2 if top_pct >= 90 else 1
        alasan.append(f"Pengendali {top} {_id(top_pct, 2)}%" + (f" bersama {len(kel[2]) - 1} afiliasi" if len(kel[2]) > 1 else ""))
        # Pengendali asing (induk multinasional): lebih sering memilih go private daripada mengurus free float.
        dom = next((str(p[2]) for p in pem if str(p[0]) == top and len(p) > 2), "")
        asing = bool(dom and dom.upper() not in ("INDONESIA", "-", ""))
        if asing:
            skor += 1
            alasan.append(f"Pengendali asing ({dom.title()}): induk multinasional cenderung go private")
    # Saham beredar dan saham publik sedikit: biaya buyback kecil bagi pengendali.
    saham = _f((ks or {}).get("saham"))
    publik = saham * ff / 100 if saham else None
    if publik is not None:
        if publik < PUBLIK_KECIL:
            skor += 2
            alasan.append(f"Saham publik hanya ±{_id(publik / 1e6, 1)} juta lembar: buyback murah bagi pengendali")
        elif publik < 4 * PUBLIK_KECIL:
            skor += 1
            alasan.append(f"Saham publik sedikit: ±{_id(publik / 1e6, 0)} juta lembar")
    if saham and saham < 1e9:
        skor += 1
        alasan.append(f"Saham beredar sedikit: {_id(saham / 1e6, 0)} juta lembar")
    sp = sepi(tek)
    if sp:
        skor += sp[0]
        alasan.append(sp[1])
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
    sb = sinyal_berita(berita, hari_ini)
    if sb["peringatan"]:
        skor += 3
        alasan.append(f"Sudah diperingatkan BEI soal free float ({sb['peringatan'][0]['date']}) dan belum ada aksi memenuhi")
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
        alasan.append("Ada rencana menambah saham publik (rights issue/placement/refloat): cenderung memenuhi aturan")
    if sb["bantah"]:
        skor -= 2
        alasan.append("Pengendali/emiten membantah rencana delisting")
    ins = insider_sinyal(insider, hari_ini)
    if ins["tidakJual"]:
        skor += 1
        alasan.append(f"Pengendali {ins['tidakJual']['name']} hanya menambah saham, tidak pernah menjual (2 tahun)")
    elif ins["jual"]:
        skor -= 1
        alasan.append(f"Pengendali {ins['jual']['name']} pernah menjual saham (2 tahun): bisa mengarah ke refloat")
    if berita is not None and not sb["aksi"]:
        skor += 1
        alasan.append("Free float kecil sejak lama: tidak ada aksi korporasi (rights issue, placement, merger) 2 tahun terakhir")
    return {"t": t, "skor": skor, "ff": ff, "ffSumber": sumber, "mcap": mcap, "saham": saham, "sahamPublik": publik,
            "pengendali": [top, top_pct] if top else None,
            "pemegang": [[p[0], _f(p[1])] for p in sorted(pem, key=lambda p: -(_f(p[1]) or 0))[:4]],
            "jumlahPemegang": tr, "tenggat": tenggat(mcap, ff), "alasan": alasan, "berita": sb, "laba4q": laba,
            "hargaTender": sb["hargaTender"], "kecuali": (f"Sudah diumumkan delisting {sb['delisting']['date']} saat perusahaan rugi: delisting paksa, bukan go private"
                        if sb["delisting"] and laba is not None and laba <= 0 else kecuali(tr, sb, (profil or {}).get("jumlah"), ins)),
            "suspen": status_suspen(sb, tek), "proses": bool(sb["goPrivateJudul"] or sb["sukarela"] or (sb["delisting"] and (laba is None or laba > 0))),
            "asing": asing,
            "kuat": "Kuat" if skor >= 10 else "Sedang" if skor >= 7 else "Lemah"}


def fitur(r: dict) -> list[float]:
    """Profil kepemilikan untuk kemiripan dengan acuan: free float, porsi pengendali, jumlah pemegang, saham publik,
    pengendali asing, laba. Skala log untuk besaran yang rentangnya lebar."""
    jp = (r.get("jumlahPemegang") or {}).get("n") or 2000
    return [math.log10((r.get("ff") or 5) + 0.05), (((r.get("pengendali") or [None, 80])[1]) or 80) / 25,
            math.log10(jp), math.log10((r.get("sahamPublik") or 1e8) + 1e5) / 1.5,
            1.0 if r.get("asing") else 0.0, 0.0 if (r.get("laba4q") or 0) > 0 else 0.7]


def mirip(r: dict, acuan: list[dict]) -> dict | None:
    """Acuan yang profilnya paling dekat dengan calon dan persen kemiripannya (100% = identik)."""
    if not acuan:
        return None
    f = fitur(r)
    jarak = [(math.dist(f, fitur(a)), a) for a in acuan]
    d, a = min(jarak, key=lambda x: x[0])
    return {"t": a["t"], "persen": max(0, round(100 - d * 40))}


def nilai(ks_semua: dict, profil_semua: dict, harga: dict | None = None, nama: dict | None = None,
          kode_aktif: dict | set | None = None, berita_fn=None, jumlah: int = JUMLAH, skor_min: int = SKOR_MIN,
          tek_semua: dict | None = None, hari_ini: str | None = None, insider_fn=None) -> dict:
    """Daftar potensi delisting. Saham yang sudah/sedang go private (berita rencana go private atau tender sukarela
    berharga) menjadi ACUAN, bukan calon; calon adalah saham lain yang masih diperdagangkan (tidak disuspensi), tanpa
    aksi korporasi, dengan profil mirip acuan. berita_fn(t) -> list berita (hanya untuk calon yang lolos tahap data)."""
    harga, nama = harga or {}, nama or {}
    kode = set(ks_semua or {}) | set(profil_semua or {})
    if kode_aktif:
        kode &= set(kode_aktif)
    kode = {t for t in kode if re.fullmatch(r"[A-Z]{4}", t) and not t.startswith("X")}   # tanpa ETF/reksa dana (Xxxx)
    tek_semua = tek_semua or {}
    semua = [r for t in sorted(kode) if (r := nilai_satu(t, (ks_semua or {}).get(t), (profil_semua or {}).get(t), None, tek_semua.get(t), hari_ini))]
    dikecualikan = [r for r in semua if r["kecuali"]]
    tahap1 = [r for r in semua if not r["kecuali"]]
    # Berita hanya untuk calon yang skornya sudah dekat ambang (hemat panggilan).
    calon = sorted(tahap1, key=lambda r: -r["skor"])[: jumlah * 3]
    rows, acuan = [], []
    for r in calon:
        if berita_fn and r["skor"] >= skor_min - 3:
            try:
                ins = None
                if insider_fn:
                    try:
                        ins = insider_fn(r["t"])
                    except Exception:
                        ins = None
                r = nilai_satu(r["t"], (ks_semua or {}).get(r["t"]), (profil_semua or {}).get(r["t"]), berita_fn(r["t"]), tek_semua.get(r["t"]),
                               hari_ini, ins) or r
            except Exception:
                pass
            # Yang sudah berproses go private tetap acuan walau pengendalinya baru (mis. IPAC: APAC akuisisi lalu tender sukarela).
            if r["kecuali"] and not r["proses"]:
                dikecualikan.append(r)
                continue
        h = harga.get(r["t"]) or {}
        r.update({"nama": nama.get(r["t"], ""), "harga": h.get("h"), "ubah1m": h.get("m")})
        if r.get("hargaTender") and r["harga"]:
            r["hargaTender"]["premi"] = r["hargaTender"]["harga"] / r["harga"] - 1
        if r["proses"]:
            acuan.append(r)                       # sudah/sedang go private: acuan, bukan calon
        elif r["suspen"]:
            r["kecuali"] = r["suspen"]            # calon harus masih bisa diperdagangkan
            dikecualikan.append(r)
        elif r["skor"] >= skor_min:
            rows.append(r)
    for r in rows:
        r["mirip"] = mirip(r, acuan)
    rows.sort(key=lambda r: (-r["skor"], -((r.get("mirip") or {}).get("persen") or 0), r["ff"]))
    acuan.sort(key=lambda r: -r["skor"])
    kec = sorted(dikecualikan, key=lambda r: -r["skor"])[:jumlah]
    return {"versi": VERSI, "aturan": ATURAN, "ffCalon": FF_CALON, "dinilai": len(kode), "ffKecil": len(semua), "rows": rows[:jumlah],
            "dikecualikan": [{"t": r["t"], "nama": nama.get(r["t"], ""), "ff": r["ff"], "alasan": r["kecuali"]} for r in kec],
            "nDikecualikan": len(dikecualikan),
            "acuan": [{"t": r["t"], "nama": r.get("nama", ""), "ff": r["ff"], "pengendali": r["pengendali"], "jumlahPemegang": r["jumlahPemegang"],
                       "sahamPublik": r["sahamPublik"], "hargaTender": r["hargaTender"], "harga": r.get("harga"), "suspen": r["suspen"],
                       "berita": (r["berita"]["goPrivate"] or r["berita"]["tender"])[:2]} for r in acuan]}
