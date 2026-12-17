import { describe, expect, it } from 'vitest'
import {
  mainStoreFileDate,
  mainStoreFileIsDue,
  parseMainStoreLocatorJson,
  parseMainStoreLocators,
  shouldAdoptMainStoreRecord,
} from './mainStoreLocator'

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

describe('shared main-store-locator.json helpers', () => {
  it('parses valid locator JSON and normalises item codes', () => {
    const res = parseMainStoreLocatorJson(JSON.stringify({
      file: '\\\\pmhpha-nas01\\NLT\\stock_nlt_20261217.txt',
      refreshedAt: '2026-12-17T01:30:00.000Z',
      locators: { para01: ' L2DM.D6A.10 ', '': 'ignored' },
    }))
    expect(res).toEqual({
      ok: true,
      data: {
        file: '\\\\pmhpha-nas01\\NLT\\stock_nlt_20261217.txt',
        fileDate: '2026-12-17',
        refreshedAt: '2026-12-17T01:30:00.000Z',
        locators: { PARA01: 'L2DM.D6A.10' },
      },
    })
  })

  it('rejects malformed or empty locator JSON', () => {
    expect(parseMainStoreLocatorJson('{bad').ok).toBe(false)
    expect(parseMainStoreLocatorJson(JSON.stringify({ locators: {} })).ok).toBe(false)
    expect(parseMainStoreLocatorJson(JSON.stringify({ locators: [] })).ok).toBe(false)
  })

  it('never replaces a newer fileDate with an older record', () => {
    const older = { file: 'stock_nlt_20261211.txt', fileDate: '2026-12-11', locators: { PARA01: 'A1' } }
    const newer = { file: 'stock_nlt_20261217.txt', fileDate: '2026-12-17', locators: { PARA01: 'B2' } }
    const sameNewer = { file: 'stock_nlt_20261217.txt', fileDate: '2026-12-17', locators: { PARA01: 'B2' } }
    const editedSameDay = { file: 'stock_nlt_20261217.txt', fileDate: '2026-12-17', locators: { PARA01: 'B3' } }

    expect(shouldAdoptMainStoreRecord(newer, older)).toBe(true)
    expect(shouldAdoptMainStoreRecord(older, newer)).toBe(false)
    expect(shouldAdoptMainStoreRecord(sameNewer, newer)).toBe(false)
    expect(shouldAdoptMainStoreRecord(editedSameDay, newer)).toBe(true)
  })
})
