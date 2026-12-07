import { describe, expect, it } from 'vitest'
import { mainStoreFileDate, mainStoreFileIsDue, parseMainStoreLocators } from './mainStoreLocator'

describe('parseMainStoreLocators', () => {
  it('reads the locator from column 6, keeps MAIN only and drops the prefix and TEMP placeholders', () => {
    const text = [
      'NLT\tNL0\tACAR01\tACARBOSE TAB 100MG\tTAB\tMAIN.L2DM.D6A.10\tY',
      'NLT\tNL0\tACAR02\tACARBOSE TAB 50MG\tTAB\tMAIN.TEMP.0.0\tY',
      'NLT\tNL0\tAB1201\tSOMETHING\tVAL\tMAIN.CT.0.0\tY',
      'NLT\tNL0\tACET41\tACETYLCYSTEINE\tPAK\tWKS.1F.7.A\tY',
    ].join('\r\n')
    expect(parseMainStoreLocators(text)).toEqual({ ok: true, locators: { ACAR01: 'L2DM.D6A.10', AB1201: 'CT' } })
  })

  it('finds the item code column wherever it is, and lists several places', () => {
    const text = [
      'NORM34,X,Y,1,2,MAIN.L2DM.D6C.12',
      'NORM34,X,Y,1,2,MAIN.NQ1M.A1.1',
      '5-AM02,X,Y,1,2,main.l2mm.f1a.1',
    ].join('\n')
    expect(parseMainStoreLocators(text).locators).toEqual({ NORM34: 'L2DM.D6C.12, NQ1M.A1.1', '5-AM02': 'L2MM.F1A.1' })
  })

  it('refuses a file with no MAIN locators in column 6', () => {
    const r = parseMainStoreLocators('NLT\tMAIN\tACAR01\tMAIN.L2DM.D6A.10\tY')
    expect(r.ok).toBe(false)
    expect(r.reason).toMatch(/column 6/)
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
