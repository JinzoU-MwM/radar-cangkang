// Generator berkas Microsoft Word (.docx / OOXML murni) untuk tab Beban Usaha menggunakan fflate (tanpa dependensi baru).
// Mendukung kop & footer gambar (PNG/JPEG), warna aksen (ikut kop/format), font Sans/Serif, tabel rapi, terbilang,
// coret "Tunai" pada Reimbursement, dan 1 halaman per transaksi (atau tabel rekap multi-tanggal).
import { zipSync, strToU8 } from 'fflate'
import { FORMAT_BEBAN, bulanDariTgl, kategoriPos, terbilang, tanggalPanjang } from './bebanUsaha.js'
import { hexKeRgb, campurPutih, rgbKeHex } from './bebanUsahaPdf.js'

const ROMAWI = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII']
const rp = v => `Rp ${Math.round(Number(v) || 0).toLocaleString('id-ID')}`
const kapitalAwal = s => { const t = String(s || '').trim(); return t ? t[0].toUpperCase() + t.slice(1) : '' }
const hex6 = h => String(h || '0F5C35').replace(/^#/, '').toUpperCase().padStart(6, '0').slice(0, 6)
const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

function dataUrlKeBytes(dataUrl) {
  const m = String(dataUrl || '').match(/^data:image\/(png|jpe?g);base64,(.+)$/i)
  if (!m) return null
  const ext = m[1].toLowerCase() === 'png' ? 'png' : 'jpeg'
  const bin = typeof atob === 'function' ? atob(m[2]) : Buffer.from(m[2], 'base64').toString('binary')
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return { ext, bytes }
}

function judulJenis(jenis) {
  switch (jenis) {
    case 'slip-gaji': return 'SLIP GAJI KARYAWAN'
    case 'pengajuan-reimburse': return 'FORM PENGAJUAN REIMBURSEMENT'
    case 'spd': return 'SURAT PERJALANAN DINAS (SPD)'
    case 'fee-agen': return 'SURAT PERNYATAAN PEMBAYARAN FEE AGEN'
    case 'rekap-periode': return 'REKAP PENGELUARAN BEBAN USAHA'
    case 'bkk': return 'BUKTI KAS / BANK KELUAR'
    case 'invoice-vendor': return 'BUKTI PENGELUARAN / INVOICE'
    default: return 'FORM REIMBURSEMENT'
  }
}

function nomorDokumen(jenis, urut, tgl, kodePt = 'PT') {
  const b = bulanDariTgl(tgl)
  const rom = b ? (ROMAWI[b.bulan - 1] || 'I') : 'I'
  const bln2 = b ? String(b.bulan).padStart(2, '0') : '01'
  const thn = b ? String(b.tahun) : String(new Date().getFullYear())
  const n3 = String(urut).padStart(3, '0')
  const kp = (kodePt || 'PT').replace(/[^A-Z0-9]/gi, '').slice(0, 4).toUpperCase() || 'PT'
  if (jenis === 'bkk') return `BKK/${thn}/${bln2}/${n3}`
  if (jenis === 'spd') return `${n3}/SPD/${rom}/${thn}`
  if (jenis === 'fee-agen') return `${n3}/FEE/${rom}/${thn}`
  return `${kp}/${bln2}/${thn}/${n3}`
}

// Helper paragraf & run WordprocessingML
function r(teks, { b = false, i = false, u = false, strike = false, sz = 20, color = '1E1E1E', font = 'Calibri' } = {}) {
  const pr = [
    `<w:rFonts w:ascii="${font}" w:hAnsi="${font}" w:cs="${font}"/>`,
    b ? '<w:b/>' : '',
    i ? '<w:i/>' : '',
    u ? '<w:u w:val="single"/>' : '',
    strike ? '<w:strike/>' : '',
    `<w:color w:val="${hex6(color)}"/>`,
    `<w:sz w:val="${sz}"/><w:szCs w:val="${sz}"/>`,
  ].join('')
  return `<w:r><w:rPr>${pr}</w:rPr><w:t xml:space="preserve">${esc(teks)}</w:t></w:r>`
}

function p(runs, { align = 'left', before = 40, after = 80, shd = '', border = '', pageBreak = false } = {}) {
  const jc = align !== 'left' ? `<w:jc w:val="${align}"/>` : ''
  const fill = shd ? `<w:shd w:val="clear" w:color="auto" w:fill="${hex6(shd)}"/>` : ''
  const pbr = pageBreak ? '<w:pageBreakBefore/>' : ''
  return `<w:p><w:pPr>${pbr}${jc}<w:spacing w:before="${before}" w:after="${after}"/>${fill}${border}</w:pPr>${runs}</w:p>`
}

function gambarXml(rid, cx, cy, id, nama) {
  return `<w:p><w:pPr><w:jc w:val="center"/><w:spacing w:before="0" w:after="120"/></w:pPr><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${id}" name="${esc(nama)}"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${id}" name="${esc(nama)}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rid}" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`
}

function tabelXml(rows, { lebar = [], borderColor = 'CCCCCC', tanpaBorder = false } = {}) {
  const bdr = tanpaBorder
    ? '<w:tblBorders><w:top w:val="none"/><w:left w:val="none"/><w:bottom w:val="none"/><w:right w:val="none"/><w:insideH w:val="none"/><w:insideV w:val="none"/></w:tblBorders>'
    : `<w:tblBorders><w:top w:val="single" w:sz="4" w:color="${hex6(borderColor)}"/><w:left w:val="single" w:sz="4" w:color="${hex6(borderColor)}"/><w:bottom w:val="single" w:sz="4" w:color="${hex6(borderColor)}"/><w:right w:val="single" w:sz="4" w:color="${hex6(borderColor)}"/><w:insideH w:val="single" w:sz="4" w:color="${hex6(borderColor)}"/><w:insideV w:val="single" w:sz="4" w:color="${hex6(borderColor)}"/></w:tblBorders>`
  const grid = lebar.map(w => `<w:gridCol w:w="${w}"/>`).join('')
  const trs = rows.map(row => {
    const tcs = row.cells.map((c, idx) => {
      const w = lebar[idx] || 2000
      const span = c.span > 1 ? `<w:gridSpan w:val="${c.span}"/>` : ''
      const shd = c.shd ? `<w:shd w:val="clear" w:color="auto" w:fill="${hex6(c.shd)}"/>` : ''
      const pad = '<w:tcMar><w:top w:w="70" w:type="dxa"/><w:bottom w:w="70" w:type="dxa"/><w:left w:w="100" w:type="dxa"/><w:right w:w="100" w:type="dxa"/></w:tcMar>'
      const body = p(r(c.text, { b: c.b, i: c.i, sz: c.sz || 19, color: c.color || '1E1E1E', font: c.font || 'Calibri' }), { align: c.align || 'left', before: 20, after: 20 })
      return `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/>${span}${shd}${pad}</w:tcPr>${body}</w:tc>`
    }).join('')
    return `<w:tr>${trsHeader(row.hdr)}${tcs}</w:tr>`
  }).join('')
  return `<w:tbl><w:tblPr><w:tblW w:w="9600" w:type="dxa"/>${bdr}</w:tblPr><w:tblGrid>${grid}</w:tblGrid>${trs}</w:tbl>`
}
const trsHeader = isHdr => (isHdr ? '<w:trPr><w:tblHeader/></w:trPr>' : '')

function blokTtdXml({ jenis, formatId, kota, tglPanjang, pemohon, jabPemohon, direktur, jabDirektur, font }) {
  const tglLabel = `${kota || 'Jakarta'}, ${tglPanjang}`
  const nmPem = String(pemohon || '').trim(), jbPem = String(jabPemohon || 'Staf Admin').trim()
  const nmDir = String(direktur || '').trim(), jbDir = String(jabDirektur || 'Direktur Utama').trim()
  const tampilPem = nmPem || '( ........................... )'
  const tampilDir = nmDir || '( ........................... )'
  const subPem = nmPem && nmPem.toLowerCase() === jbPem.toLowerCase() ? '' : jbPem
  const subDir = nmDir && nmDir.toLowerCase() === jbDir.toLowerCase() ? '' : jbDir
  if (formatId === 'voucher' || formatId === 'mono-akuntansi') {
    return tabelXml([
      {
        cells: [
          { text: 'Dibuat oleh,', align: 'center', sz: 18, font },
          { text: 'Diperiksa oleh,', align: 'center', sz: 18, font },
          { text: `Disetujui oleh, (${tglLabel})`, align: 'center', sz: 18, font },
        ],
      },
      {
        cells: [
          { text: `\n\n${tampilPem}${subPem ? `\n${subPem}` : ''}`, align: 'center', b: true, sz: 18, font },
          { text: '\n\nKeuangan / Accounting', align: 'center', b: true, sz: 18, font },
          { text: `\n\n${tampilDir}${subDir ? `\n${subDir}` : ''}`, align: 'center', b: true, sz: 18, font },
        ],
      },
    ], { lebar: [3200, 3200, 3200], borderColor: '999999' })
  }
  const satuTtd = jenis === 'slip-gaji' && formatId !== 'catur'
  if (satuTtd || formatId === 'sinar-cahaya' || formatId === 'wardah' || formatId === 'serif-dua-garis') {
    const al = formatId === 'sinar-cahaya' || formatId === 'wardah' || formatId === 'serif-dua-garis' ? 'center' : 'right'
    return [
      p(r(tglLabel, { sz: 19, font }), { align: al, before: 260, after: 40 }),
      p(r('Mengetahui & Menyetujui,', { sz: 19, font }), { align: al, before: 0, after: 560 }),
      p(r(tampilDir, { b: true, sz: 20, font }), { align: al, before: 0, after: 20 }),
      subDir ? p(r(subDir, { sz: 18, color: '555555', font }), { align: al, before: 0, after: 80 }) : '',
    ].join('')
  }
  return p('', { before: 200, after: 40 }) + tabelXml([
    { cells: [{ text: '', font }, { text: tglLabel, align: 'center', sz: 19, font }] },
    { cells: [{ text: formatId === 'catur' ? 'Penerima,' : 'Diajukan oleh,', align: 'center', sz: 19, font }, { text: 'Mengetahui & Menyetujui,', align: 'center', sz: 19, font }] },
    { cells: [{ text: '', font }, { text: '', font }] },
    { cells: [{ text: '', font }, { text: '', font }] },
    { cells: [{ text: tampilPem, align: 'center', b: true, sz: 20, font }, { text: tampilDir, align: 'center', b: true, sz: 20, font }] },
    { cells: [{ text: subPem, align: 'center', sz: 18, color: '555555', font }, { text: subDir, align: 'center', sz: 18, color: '555555', font }] },
  ], { lebar: [4800, 4800], tanpaBorder: true })
}

function halamanTransaksiXml(item, {
  urut, pageBreak, jenis, namaPos, formatId, utamaHex, warna2Hex, tintHex, font,
  namaPt, alamatPt, kota, pemohon, jabPemohon, direktur, jabDirektur, kodePt, kopRid, kopDim, footerRid, footerDim,
}) {
  const b = bulanDariTgl(item.tgl)
  const periode = b ? `${b.nama.toUpperCase()} ${b.tahun}` : ''
  const tglPanjang = tanggalPanjang(item.tgl)
  const nomor = nomorDokumen(jenis, urut, item.tgl, kodePt)
  const judul = judulJenis(jenis)
  const kat = kategoriPos(namaPos)
  const terb = kapitalAwal(terbilang(item.nominal))
  const mono = formatId === 'sinar-cahaya' || formatId === 'catur' || formatId === 'wardah' || formatId === 'serif-dua-garis' || formatId === 'mono-akuntansi'
  const hdrBg = mono ? 'EFEFEF' : utamaHex
  const hdrFg = mono ? '1E1E1E' : 'FFFFFF'

  const out = []
  if (pageBreak) out.push(p('', { before: 0, after: 0, pageBreak: true }))
  if (kopRid) {
    out.push(gambarXml(kopRid, kopDim.cx, kopDim.cy, urut * 2, 'KopSurat'))
  } else {
    // Tanpa gambar kop: sisakan ruang kosong di atas agar kop surat bisa ditempel manual di Word.
    out.push(p('', { before: 0, after: 1400 }))
  }

  // Judul & Periode
  if (formatId === 'fadilah' || formatId === 'slate-minimalis' || formatId === 'navy-eksekutif') {
    out.push(tabelXml([{
      cells: [
        { text: judul, b: true, sz: 26, color: formatId === 'navy-eksekutif' ? 'FFFFFF' : utamaHex, shd: formatId === 'navy-eksekutif' ? utamaHex : '', font },
        { text: `PERIODE : ${periode}`, b: true, sz: 18, align: 'right', color: formatId === 'navy-eksekutif' ? 'FFFFFF' : '1E1E1E', shd: formatId === 'navy-eksekutif' ? utamaHex : tintHex, font },
      ],
    }], { lebar: [6000, 3600], borderColor: utamaHex }))
  } else {
    const al = formatId === 'charis' || formatId === 'emerald-ringkas' ? 'left' : 'center'
    const gayaSurat = formatId === 'wardah' || formatId === 'bintang-madani' || formatId === 'serif-dua-garis' || formatId === 'indigo-audit'
    out.push(p(r(judul, { b: true, sz: 28, u: gayaSurat, color: mono ? '1E1E1E' : utamaHex, font }), { align: al, before: 120, after: 40 }))
    out.push(p(r(gayaSurat ? `Nomor: ${nomor}  |  Tanggal: ${tglPanjang}` : `PERIODE : ${periode}`, { b: true, sz: 19, color: '444444', font }), { align: al, before: 0, after: 140 }))
  }

  // Meta pengajuan
  if (jenis !== 'slip-gaji' || formatId === 'catur' || formatId === 'noorhana' || formatId === 'teal-hr' || formatId === 'voucher' || formatId === 'mono-akuntansi' || formatId === 'wardah' || formatId === 'serif-dua-garis') {
    const lblNama = jenis === 'slip-gaji' ? 'Penerima / Admin' : 'Nama Pemohon'
    const isTintMeta = formatId === 'fadilah' || formatId === 'slate-minimalis' || formatId === 'navy-eksekutif'
    out.push(tabelXml([
      {
        cells: [
          { text: `${lblNama} : ${pemohon || (jenis === 'slip-gaji' ? 'Seluruh Karyawan' : '-')}`, sz: 19, shd: isTintMeta ? tintHex : '', font },
          { text: `Nomor : ${nomor}`, sz: 19, shd: isTintMeta ? tintHex : '', font },
        ],
      },
      {
        cells: [
          { text: `Jabatan : ${jabPemohon || 'Staf Admin'}`, sz: 19, shd: isTintMeta ? tintHex : '', font },
          { text: `Tanggal : ${tglPanjang}`, sz: 19, shd: isTintMeta ? tintHex : '', font },
        ],
      },
    ], { lebar: [4800, 4800], tanpaBorder: !isTintMeta, borderColor: 'B8C7C2' }))
    out.push(p('', { before: 40, after: 40 }))
  } else {
    out.push(p(r('Rekap Gaji Seluruh Karyawan', { b: true, sz: 20, color: utamaHex, font }), { before: 60, after: 80 }))
  }

  // Tabel rincian
  const rincian = item.items?.length
    ? item.items.map((it, i) => ({ no: String(i + 1), tgl: tglPanjang, ket: `${it.nama}${it.qty ? ` (${it.qty} ${it.satuan || 'unit'})` : ''}`, nominal: it.total ?? (it.qty || 1) * (it.harga || 0) }))
    : [{ no: '1', tgl: tglPanjang, ket: jenis === 'slip-gaji' ? 'Gaji Pokok' : (item.ket || namaPos), nominal: item.nominal }]

  if (jenis === 'slip-gaji') {
    out.push(tabelXml([
      { hdr: true, cells: [{ text: 'No', align: 'center', b: true, color: hdrFg, shd: hdrBg, font }, { text: 'Penghasilan', b: true, color: hdrFg, shd: hdrBg, font }, { text: 'Jumlah (Rp)', align: 'right', b: true, color: hdrFg, shd: hdrBg, font }] },
      { cells: [{ text: '1', align: 'center', font }, { text: 'Gaji Pokok', font }, { text: rp(item.nominal), align: 'right', font }] },
      { cells: [{ text: '2', align: 'center', font }, { text: 'Lembur & Tunjangan', font }, { text: 'Rp -', align: 'right', font }] },
      { cells: [{ text: 'Total Penghasilan', span: 2, align: 'left', b: true, shd: tintHex, font }, { text: rp(item.nominal), align: 'right', b: true, shd: tintHex, font }] },
    ], { lebar: [900, 6200, 2500] }))
    if (formatId === 'bina-insani' || formatId === 'fadilah') {
      out.push(p(r('B. Rincian Potongan', { b: true, sz: 19, color: utamaHex, font }), { before: 120, after: 40 }))
      out.push(tabelXml([
        { hdr: true, cells: [{ text: 'No', align: 'center', b: true, color: hdrFg, shd: hdrBg, font }, { text: 'Potongan', b: true, color: hdrFg, shd: hdrBg, font }, { text: 'Jumlah (Rp)', align: 'right', b: true, color: hdrFg, shd: hdrBg, font }] },
        { cells: [{ text: '1', align: 'center', font }, { text: 'Potongan Lain-lain', font }, { text: 'Rp -', align: 'right', font }] },
      ], { lebar: [900, 6200, 2500] }))
    }
  } else if (jenis === 'pengajuan-reimburse') {
    out.push(tabelXml([
      { hdr: true, cells: [{ text: 'No', align: 'center', b: true, color: hdrFg, shd: hdrBg, font }, { text: 'Tanggal', b: true, color: hdrFg, shd: hdrBg, font }, { text: 'Uraian Pembayaran', b: true, color: hdrFg, shd: hdrBg, font }, { text: 'Kategori', b: true, color: hdrFg, shd: hdrBg, font }, { text: 'Jumlah (Rp)', align: 'right', b: true, color: hdrFg, shd: hdrBg, font }] },
      ...rincian.map(x => ({ cells: [{ text: x.no, align: 'center', font }, { text: x.tgl, font }, { text: x.ket, font }, { text: kat, font }, { text: rp(x.nominal), align: 'right', font }] })),
    ], { lebar: [700, 1800, 3500, 1400, 2200] }))
  } else {
    out.push(tabelXml([
      { hdr: true, cells: [{ text: 'No', align: 'center', b: true, color: hdrFg, shd: hdrBg, font }, { text: 'Tanggal', b: true, color: hdrFg, shd: hdrBg, font }, { text: 'Uraian Pengeluaran', b: true, color: hdrFg, shd: hdrBg, font }, { text: 'Jumlah (Rp)', align: 'right', b: true, color: hdrFg, shd: hdrBg, font }] },
      ...rincian.map(x => ({ cells: [{ text: x.no, align: 'center', font }, { text: x.tgl, font }, { text: x.ket, font }, { text: rp(x.nominal), align: 'right', font }] })),
      { cells: [{ text: 'Total Pengeluaran', span: 3, align: 'left', b: true, shd: tintHex, font }, { text: rp(item.nominal), align: 'right', b: true, shd: tintHex, font }] },
    ], { lebar: [700, 1900, 4600, 2400] }))
  }

  // Kotak Total & Terbilang
  const labelTot = jenis === 'slip-gaji' ? 'TOTAL GAJI DITERIMA' : jenis === 'pengajuan-reimburse' ? 'TOTAL PENGAJUAN REIMBURSEMENT' : 'TOTAL REIMBURSEMENT'
  const totBg = (formatId === 'charis' || formatId === 'navy-eksekutif' || formatId === 'indigo-audit') ? utamaHex : (formatId === 'bina-insani' || formatId === 'amber-hangat') ? warna2Hex : tintHex
  const totFg = (formatId === 'charis' || formatId === 'navy-eksekutif' || formatId === 'indigo-audit') ? 'FFFFFF' : '1E1E1E'
  out.push(p('', { before: 80, after: 20 }))
  out.push(tabelXml([{
    cells: [
      { text: labelTot, b: true, sz: 21, color: totFg, shd: totBg, font },
      { text: rp(item.nominal), b: true, sz: 22, align: 'right', color: totFg, shd: totBg, font },
    ],
  }], { lebar: [6000, 3600], borderColor: utamaHex }))
  out.push(p(r('Terbilang : ', { b: true, sz: 19, color: utamaHex, font }) + r(terb, { i: true, sz: 19, font }), { before: 100, after: 100, shd: tintHex }))

  if (jenis === 'reimbursement') {
    out.push(p(
      r('Metode pembayaran : ', { sz: 19, font })
      + r('Tunai', { strike: item.metode === 'transfer', sz: 19, font })
      + r(' / ', { sz: 19, font })
      + r('Transfer Bank', { strike: item.metode === 'tunai', sz: 19, font })
      + r(' (coret yang tidak perlu)', { sz: 19, font }),
      { before: 60, after: 100 },
    ))
  }

  out.push(blokTtdXml({ jenis, formatId, kota, tglPanjang, pemohon, jabPemohon, direktur, jabDirektur, font }))
  if (footerRid) out.push(p('', { before: 120, after: 0 }) + gambarXml(footerRid, footerDim.cx, footerDim.cy, urut * 2 + 1, 'Footer'))
  return out.join('')
}

function halamanRekapXml(items, {
  judulAtas, subjudul, jenis, namaPos, formatId, utamaHex, tintHex, font,
  namaPt, alamatPt, kota, pemohon, jabPemohon, direktur, jabDirektur, kodePt, kopRid, kopDim, footerRid, footerDim,
}) {
  const total = items.reduce((s, x) => s + x.nominal, 0)
  const tglAkhir = items.at(-1)?.tgl || `31/12/${new Date().getFullYear()}`
  const tglPanjang = tanggalPanjang(tglAkhir)
  const terb = kapitalAwal(terbilang(total))
  const out = []
  if (kopRid) out.push(gambarXml(kopRid, kopDim.cx, kopDim.cy, 2, 'KopSurat'))
  else out.push(p('', { before: 0, after: 1400 }))
  out.push(p(r(judulAtas, { b: true, sz: 26, color: utamaHex, font }), { align: 'center', before: 100, after: 30 }))
  out.push(p(r(subjudul, { sz: 18, color: '555555', font }), { align: 'center', before: 0, after: 120 }))

  const isAhmada = formatId === 'ahmada'
  const hdr = isAhmada
    ? [{ text: 'No. Bukti', b: true, color: 'FFFFFF', shd: utamaHex, font }, { text: 'Tanggal', b: true, color: 'FFFFFF', shd: utamaHex, font }, { text: 'Uraian', b: true, color: 'FFFFFF', shd: utamaHex, font }, { text: 'Nominal (Rp)', align: 'right', b: true, color: 'FFFFFF', shd: utamaHex, font }]
    : [{ text: 'No', align: 'center', b: true, color: 'FFFFFF', shd: utamaHex, font }, { text: 'Tanggal', b: true, color: 'FFFFFF', shd: utamaHex, font }, { text: 'No. Jurnal', b: true, color: 'FFFFFF', shd: utamaHex, font }, { text: 'Uraian Pengeluaran', b: true, color: 'FFFFFF', shd: utamaHex, font }, { text: 'Jumlah (Rp)', align: 'right', b: true, color: 'FFFFFF', shd: utamaHex, font }]

  const bodyRows = items.map((it, idx) => ({
    cells: isAhmada
      ? [{ text: nomorDokumen('bkk', idx + 1, it.tgl, kodePt), sz: 18, font }, { text: tanggalPanjang(it.tgl), sz: 18, font }, { text: it.ket || namaPos, sz: 18, font }, { text: rp(it.nominal), align: 'right', sz: 18, font }]
      : [{ text: String(idx + 1), align: 'center', sz: 18, font }, { text: tanggalPanjang(it.tgl), sz: 18, font }, { text: it.noJurnal || '-', sz: 18, font }, { text: it.ket || namaPos, sz: 18, font }, { text: rp(it.nominal), align: 'right', sz: 18, font }],
  }))
  const totRow = {
    cells: [
      { text: `TOTAL (${items.length} transaksi)`, span: isAhmada ? 3 : 4, align: 'left', b: true, shd: tintHex, font },
      { text: rp(total), align: 'right', b: true, shd: tintHex, font },
    ],
  }
  out.push(tabelXml([{ hdr: true, cells: hdr }, ...bodyRows, totRow], { lebar: isAhmada ? [2100, 1800, 3500, 2200] : [650, 1750, 1200, 3800, 2200] }))
  out.push(p(r('Terbilang : ', { b: true, sz: 19, color: utamaHex, font }) + r(terb, { i: true, sz: 19, font }), { before: 100, after: 100, shd: tintHex }))
  out.push(blokTtdXml({ jenis, formatId, kota, tglPanjang, pemohon, jabPemohon, direktur, jabDirektur, font }))
  if (footerRid) out.push(p('', { before: 120, after: 0 }) + gambarXml(footerRid, footerDim.cx, footerDim.cy, 3, 'Footer'))
  return out.join('')
}

function kemasDocx(bodyXml, { kop = null, footer = null } = {}) {
  const files = {}
  const rels = []
  const mediaExts = new Set()
  const kopImg = kop?.dataUrl ? dataUrlKeBytes(kop.dataUrl) : null
  const footImg = footer?.dataUrl ? dataUrlKeBytes(footer.dataUrl) : null
  if (kopImg) {
    files[`word/media/kop.${kopImg.ext}`] = kopImg.bytes
    mediaExts.add(kopImg.ext)
    rels.push(`<Relationship Id="rIdKop" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/kop.${kopImg.ext}"/>`)
  }
  if (footImg) {
    files[`word/media/footer.${footImg.ext}`] = footImg.bytes
    mediaExts.add(footImg.ext)
    rels.push(`<Relationship Id="rIdFoot" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/footer.${footImg.ext}"/>`)
  }

  const extTypes = [...mediaExts].map(e => `<Default Extension="${e}" ContentType="image/${e}"/>`).join('')
  files['[Content_Types].xml'] = strToU8(
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
    + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
    + '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
    + '<Default Extension="xml" ContentType="application/xml"/>'
    + extTypes
    + '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>'
    + '</Types>',
  )
  files['_rels/.rels'] = strToU8(
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
    + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
    + '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>'
    + '</Relationships>',
  )
  files['word/_rels/document.xml.rels'] = strToU8(
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
    + `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${rels.join('')}</Relationships>`,
  )
  // A4: 11906 x 16838 twips, margin 1134 twips (~20 mm)
  files['word/document.xml'] = strToU8(
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
    + '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
    + `<w:body>${bodyXml}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="850" w:right="1134" w:bottom="850" w:left="1134"/></w:sectPr></w:body></w:document>`,
  )
  return zipSync(files)
}

function dimensiEmu(img, maksLebarCm, maksTinggiCm) {
  if (!img) return { cx: 0, cy: 0 }
  const emuPerCm = 360000
  const rasio = (img.h || 160) / Math.max(1, img.w || 800)
  let w = maksLebarCm, h = w * rasio
  if (h > maksTinggiCm) { h = maksTinggiCm; w = h / rasio }
  return { cx: Math.round(w * emuPerCm), cy: Math.round(h * emuPerCm) }
}

// Bangun Word (.docx, Uint8Array) untuk satu pos Beban Usaha.
export function buatDocxPos(pos, {
  items, formatId = 'bina-insani', warnaUtama, warnaSekunder,
  kop = null, footer = null, identitas = {},
} = {}) {
  const daftar = items || pos.terpilih || []
  const fmt = FORMAT_BEBAN.find(f => f.id === formatId) || FORMAT_BEBAN[0]
  const utamaRgb = hexKeRgb(warnaUtama || fmt.warna)
  const utamaHex = hex6(warnaUtama || fmt.warna)
  const warna2Hex = hex6(warnaSekunder || fmt.warna2)
  const tintHex = hex6(rgbKeHex(campurPutih(utamaRgb, 0.9)))
  const font = fmt.fontWord || (fmt.font === 'times' ? 'Times New Roman' : 'Calibri')
  const kodePt = (identitas.namaPt || 'PT').replace(/^PT\.?\s+/i, '').split(/\s+/).map(w => w[0] || '').join('').slice(0, 4) || 'PT'
  const kopRid = kop?.dataUrl && dataUrlKeBytes(kop.dataUrl) ? 'rIdKop' : ''
  const footerRid = footer?.dataUrl && dataUrlKeBytes(footer.dataUrl) ? 'rIdFoot' : ''
  const opsi = {
    jenis: pos.jenis || 'reimbursement',
    namaPos: pos.nama,
    formatId: fmt.id,
    utamaHex,
    warna2Hex,
    tintHex,
    font,
    namaPt: identitas.namaPt || '',
    alamatPt: identitas.alamatPt || '',
    kota: identitas.kota || 'Jakarta',
    pemohon: identitas.pemohon || '',
    jabPemohon: identitas.jabPemohon || 'Staf Admin',
    direktur: identitas.direktur || '',
    jabDirektur: identitas.jabDirektur || 'Direktur Utama',
    kodePt,
    kopRid,
    kopDim: dimensiEmu(kop, kop?.dariHalaman ? 18.6 : 17.5, 4.0),
    footerRid,
    footerDim: dimensiEmu(footer, footer?.dariHalaman ? 18.6 : 17.5, 2.5),
  }

  let bodyXml = ''
  if (pos.jenis === 'rekap-periode' || fmt.id === 'delta-cipta' || fmt.id === 'ahmada') {
    bodyXml = halamanRekapXml(daftar, {
      ...opsi,
      judulAtas: fmt.id === 'ahmada' ? `DAFTAR BUKTI BEBAN USAHA — ${pos.nama.toUpperCase()}` : `REKAP ${pos.nama.toUpperCase()}`,
      subjudul: `${daftar.length} tanggal terpilih`,
    })
  } else {
    bodyXml = daftar.map((it, idx) => halamanTransaksiXml(it, { ...opsi, urut: idx + 1, pageBreak: idx > 0 })).join('')
  }
  return kemasDocx(bodyXml, { kop, footer })
}

// Bangun Word (.docx) Rekap Sisa untuk transaksi belum masuk sampling >55%.
export function buatDocxSisa(pos, { items, formatId = 'bina-insani', warnaUtama, kop = null, footer = null, identitas = {} } = {}) {
  const fmt = FORMAT_BEBAN.find(f => f.id === formatId) || FORMAT_BEBAN[0]
  const utamaRgb = hexKeRgb(warnaUtama || fmt.warna)
  const utamaHex = hex6(warnaUtama || fmt.warna)
  const tintHex = hex6(rgbKeHex(campurPutih(utamaRgb, 0.9)))
  const font = fmt.fontWord || (fmt.font === 'times' ? 'Times New Roman' : 'Calibri')
  const kopRid = kop?.dataUrl && dataUrlKeBytes(kop.dataUrl) ? 'rIdKop' : ''
  const footerRid = footer?.dataUrl && dataUrlKeBytes(footer.dataUrl) ? 'rIdFoot' : ''
  const bodyXml = halamanRekapXml(items || [], {
    judulAtas: `FORM REIMBURSEMENT — SISA ${pos.nama.toUpperCase()}`,
    subjudul: `Transaksi belum masuk sampling utama (${(items || []).length} tanggal)`,
    jenis: 'reimbursement',
    namaPos: pos.nama,
    formatId: fmt.id,
    utamaHex,
    tintHex,
    font,
    namaPt: identitas.namaPt || '',
    alamatPt: identitas.alamatPt || '',
    kota: identitas.kota || 'Jakarta',
    pemohon: identitas.pemohon || '',
    jabPemohon: identitas.jabPemohon || 'Staf Admin',
    direktur: identitas.direktur || '',
    jabDirektur: identitas.jabDirektur || 'Direktur Utama',
    kodePt: 'SISA',
    kopRid,
    kopDim: dimensiEmu(kop, kop?.dariHalaman ? 18.6 : 17.5, 4.0),
    footerRid,
    footerDim: dimensiEmu(footer, footer?.dariHalaman ? 18.6 : 17.5, 2.5),
  })
  return kemasDocx(bodyXml, { kop, footer })
}
