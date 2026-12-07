import { describe, expect, it } from 'vitest'
import { mainStoreFileDate, mainStoreFileIsDue, parseMainStoreLocators } from './mainStoreLocator'

describe('parseMainStoreLocators', () => {
  it('keeps the MAIN store, drops the store prefix and TEMP placeholders', () => {
    const text = [
      'NLT\tMAIN\tACAR01\tMAIN.L2DM.D6A.10\tY',
      'NLT\tMAIN\tACAR02\tMAIN.TEMP.0.0\tY',
      'NLT\tMAIN\tAB1201\tMAIN.CT.0.0\tY',
      'NLT\tWKS\tACAR01\tWKS.1F.7.A\tY',
    ].join('\r\n')
    expect(parseMainStoreLocators(text)).toEqual({ ok: true, locators: { ACAR01: 'L2DM.D6A.10', AB1201: 'CT' } })
  })

  it('prefers active places, and lists several', () => {
    const text = [
      'NLT,MAIN,BELZ02,MAIN.L2DM.B1E.4,N',
      'NLT,MAIN,BELZ02,MAIN.L2DM.D6A.10,Y',
      'NLT,MAIN,NORM34,MAIN.L2DM.D6C.12,Y',
      'NLT,MAIN,NORM34,MAIN.NQ1M.A1.1,Y',
    ].join('\n')
    expect(parseMainStoreLocators(text).locators).toEqual({ BELZ02: 'L2DM.D6A.10', NORM34: 'L2DM.D6C.12, NQ1M.A1.1' })
  })

  it('reads space-separated columns', () => {
    expect(parseMainStoreLocators('NLT   MAIN   acet41   MAIN.L2AM.C3B.2   Y').locators).toEqual({ ACET41: 'L2AM.C3B.2' })
  })

  it('refuses a file with no MAIN rows, naming the stores it found', () => {
    const r = parseMainStoreLocators('NLT\tWKS\tACAR01\tWKS.1F.7.A\tY')
    expect(r.ok).toBe(false)
    expect(r.reason).toMatch(/no MAIN store rows.*WKS/)
  })
})

describe('daily file', () => {
  it('reads the date from the file name', () => {
    expect(mainStoreFileDate('\\\\nas\\NLT\\stock_nlt_20261207.txt')).toBe('2026-12-07')
    expect(mainStoreFileDate('other.txt')).toBe(null)
  })

  it('is due after 09:30 when the loaded file is older than today', () => {
    expect(mainStoreFileIsDue('2026-12-06', new Date(2026, 11, 7, 9, 29))).toBe(false)
    expect(mainStoreFileIsDue('2026-12-06', new Date(2026, 11, 7, 9, 30))).toBe(true)
    expect(mainStoreFileIsDue('2026-12-07', new Date(2026, 11, 7, 14, 0))).toBe(false)
    expect(mainStoreFileIsDue(null, new Date(2026, 11, 7, 10, 0))).toBe(true)
  })
})
