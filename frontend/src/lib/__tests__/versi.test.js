import { describe, it, expect } from 'vitest'
import { adaVersiBaru } from '../versi.js'

describe('versi', () => {
  it('versi baru hanya bila deploy live dengan commit berbeda', () => {
    expect(adaVersiBaru({ deploy: { hasil: 'live', commit: 'abcdef1234' } }, 'abcdef1')).toBe(false)
    expect(adaVersiBaru({ deploy: { hasil: 'live', commit: '1234567aa' } }, 'abcdef1')).toBe(true)
    expect(adaVersiBaru({ deploy: { hasil: 'menguji', commit: '1234567' } }, 'abcdef1')).toBe(false)
    expect(adaVersiBaru({ deploy: { hasil: 'live', commit: '1234567' } }, '')).toBe(false)
    expect(adaVersiBaru(null, 'abcdef1')).toBe(false)
  })
})
