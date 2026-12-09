// Pembaca xlsx minimal yang ikut membawa warna isi sel (read-excel-file tidak membaca warna). Dipakai untuk Excel hasil
// tab Pendapatan versi lama (tanpa sheet "Data invoice"): keberangkatan tiap transaksi hanya tercatat sebagai warna
// sel nominal. Hasil: [{ sheet, data: [[{ v, warna }]] }] — v: angka atau teks, warna: rgb isi sel ('FFFFFF00') atau ''.
import { unzipSync, strFromU8 } from 'fflate'

const ENTITAS = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }
const teksXml = s => String(s).replace(/&(amp|lt|gt|quot|apos|#\d+|#x[0-9a-f]+);/gi, (_, e) =>
  e[0] === '#' ? String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : +e.slice(1)) : ENTITAS[e.toLowerCase()])
const atribut = (tag, nama) => tag.match(new RegExp(`\\s${nama}="([^"]*)"`))?.[1]
// Gabungan semua <t> di dalam potongan XML (teks kaya dipecah jadi beberapa <r><t>).
const isiT = xml => [...String(xml).matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map(m => teksXml(m[1])).join('')
const kolomKe = ref => [...ref.replace(/\d+/g, '')].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1

export function bacaXlsxBerwarna(bytes) {
  const f = unzipSync(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes))
  const baca = p => (f[p] ? strFromU8(f[p]) : '')
  const bersama = [...baca('xl/sharedStrings.xml').matchAll(/<si>([\s\S]*?)<\/si>/g)].map(m => isiT(m[1]))
  const gaya = baca('xl/styles.xml')
  const isiFill = [...(gaya.match(/<fills[^>]*>([\s\S]*?)<\/fills>/)?.[1] || '').matchAll(/<fill>([\s\S]*?)<\/fill>/g)]
    .map(m => (/patternType="solid"/.test(m[1]) ? (m[1].match(/<fgColor[^>]*rgb="([0-9A-Fa-f]{8})"/)?.[1] || '').toUpperCase() : ''))
  const xf = [...(gaya.match(/<cellXfs[^>]*>([\s\S]*?)<\/cellXfs>/)?.[1] || '').matchAll(/<xf\b[^>]*>/g)].map(m => isiFill[+(atribut(m[0], 'fillId') || 0)] || '')
  const rels = Object.fromEntries([...baca('xl/_rels/workbook.xml.rels').matchAll(/<Relationship\b[^>]*>/g)].map(m => [atribut(m[0], 'Id'), atribut(m[0], 'Target')]))
  return [...baca('xl/workbook.xml').matchAll(/<sheet\b[^>]*>/g)].map(m => {
    const target = String(rels[atribut(m[0], 'r:id')] || '').replace(/^\/?(xl\/)?/, '')
    const data = []
    for (const r of baca(`xl/${target}`).matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>|<row\b[^>]*\/>/g)) {
      const iBaris = +(atribut(r[0], 'r') || data.length + 1) - 1
      const baris = []
      for (const c of (r[1] || '').matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const tag = `<c${c[1]}>`, isi = c[2] || '', t = atribut(tag, 't')
        const nilai = isi.match(/<v>([\s\S]*?)<\/v>/)?.[1]
        let v = ''
        if (t === 's') v = bersama[+nilai] ?? ''
        else if (t === 'inlineStr') v = isiT(isi)
        else if (t === 'str' || t === 'e') v = teksXml(nilai ?? '')
        else if (nilai != null && nilai !== '') v = Number(nilai)
        baris[kolomKe(atribut(tag, 'r') || 'A1')] = { v, warna: xf[+(atribut(tag, 's') || 0)] || '' }
      }
      data[iBaris] = baris
    }
    return { sheet: teksXml(atribut(m[0], 'name') || ''), data: Array.from(data, b => b || []) }
  })
}
