import { describe, expect, it } from 'vitest'
import { susunKopra, susunBaris, bacaRekening, namaPihak } from '../rekeningKoran.js'

describe('Kopra Mandiri: sel keterangan berlapis', () => {
  const it_ = (str, x, y, page = 1) => ({ str, x, y, w: 10, h: 8, page })
  const items = [
    it_('Posting Date', 34, 300), it_('Remark', 119, 300), it_('Balance', 524, 300),
    it_('06 Mar 2025,', 34, 266), it_('19:09:35', 34, 257),
    it_('MCM InhouseTrf KE', 119, 266), it_('BUDI CONTOH Transfer', 119, 256), it_('Fee', 119, 247), it_('202503061906957418991', 119, 238),
    it_('-', 239, 262), it_('100,000.00', 330, 262), it_('0.00', 460, 262), it_('900,000.00', 524, 262),
    // Baris berikutnya: keterangan mulai di atas baris tanggal.
    it_('Catatan bebas', 119, 197), it_('MCM InhouseTrf DARI', 119, 187),
    it_('07 Mar 2025,', 34, 179), it_('21:30:31', 34, 169), it_('PT ALFA CONTOH', 119, 178), it_('Transfer Fee', 119, 169),
    it_('0.00', 370, 174), it_('50,000.00', 436, 174), it_('950,000.00', 524, 174),
    it_('For further questions, visit Kopra by Mandiri Help Center: koprabymandiri.com/help', 187, 38),
  ]
  it('satu baris per transaksi, nama tidak tertukar', () => {
    const r = bacaRekening(susunBaris(susunKopra(items), 2.5))
    expect(r.trx.map(t => [t.tgl, t.nominal, t.arah, namaPihak(t.ket)])).toEqual([
      ['06/03/2025', 100_000, 'D', 'BUDI CONTOH'],
      ['07/03/2025', 50_000, 'K', 'PT ALFA CONTOH'],
    ])
  })
  it('kode sistem bukan nama; BIC/nama', () => {
    expect(namaPihak('20250710BMRIIDJA010O9 930792938 99102 -')).toBe('(tanpa nama)')
    expect(namaPihak('930792938 - 10:24:05 CENAIDJA/BUDI CONTOH 202507101020500350991')).toBe('BUDI CONTOH')
  })
})
