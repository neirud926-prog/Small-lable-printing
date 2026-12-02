import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  COLUMNS, expiryStatus, itemsExpiringWithin, lotsInWeekRange, parseStockReport,
  stockReportErrorText, summariseItems, weeksToExpiry,
} from './stockReport'

const SAMPLE = readFileSync(new URL('../../HA__INV_Stock_onhand_with_lot__021226.ps', import.meta.url), 'utf8')

const report = rows => [
  '﻿HA: INV Stock onhand with lot details',
  'Report Date: 02/12/2026 12:03:28',
  'Organization Code: NL0',
  'Subinventory Code: NL0-S-MAIN',
  'Item Code: ',
  'Onhand Quantity Greater Than: 0',
  '',
  COLUMNS.join(','),
  ...rows,
].join('\r\n')

const row = ({ code = 'ACAR01', name = 'ACARBOSE TABLET 100MG', lot = 'L1', exp = '01/01/2028', qty = '500', subinv = 'NL0-S-MAIN', org = 'NL0' } = {}) =>
  `DKW,${org},${subinv},"=""${code}""",${name},"=""${lot}""",${exp},TAB,${qty},1,500`

describe('parseStockReport', () => {
  it('reads every lot of the sample report', () => {
    const r = parseStockReport(SAMPLE)
    expect(r.ok).toBe(true)
    expect(r.reportDate).toBe('2026-12-02')
    expect(r.lots).toHaveLength(1226)
    expect(new Set(r.lots.map(l => l.itemCode)).size).toBe(1005)
    expect(r.lots[0]).toEqual({ itemCode: 'ACAR01', name: 'ACARBOSE TABLET 100MG', lot: 'BXK9T31', expDate: '2028-01-01', uom: 'TAB', qty: 500 })
    expect(r.lots.filter(l => l.itemCode === 'ACEC02').map(l => l.lot)).toEqual(['2607151', '2609071'])
  })

  it('keeps commas inside a quoted description', () => {
    const r = parseStockReport(report([row({ name: '"SODIUM CHLORIDE, 0.9%"' })]))
    expect(r.ok && r.lots[0].name).toBe('SODIUM CHLORIDE, 0.9%')
  })

  it.each([
    ['a different first line', 'Item,Lot\nX,Y', /first line/],
    ['another subinventory in the header', report([row()]).replace('Subinventory Code: NL0-S-MAIN', 'Subinventory Code: NL0-S-WARD'), /Subinventory "NL0-S-WARD"/],
    ['another organization in the header', report([row()]).replace('Organization Code: NL0', 'Organization Code: KWH'), /Organization "KWH"/],
    ['changed columns', report([row()]).replace('Onhand Quantity,', 'Qty,'), /columns must be/],
    ['no stock rows', report([]), /no stock rows/],
  ])('refuses %s', (_, text, message) => {
    const r = parseStockReport(text)
    expect(r.ok).toBe(false)
    expect(stockReportErrorText(r.errors)).toMatch(message)
  })

  it('refuses the whole file when any row fails, naming each line', () => {
    const r = parseStockReport(report([
      row(),
      row({ subinv: 'NL0-S-WARD' }),
      row({ exp: '31/02/2028' }),
      row({ qty: 'ten' }),
      row({ code: '' }),
      row({ org: 'KWH' }),
    ]))
    expect(r.ok).toBe(false)
    expect(r.errors.map(e => e.line)).toEqual([10, 11, 12, 13, 14])
    expect(r.errors[0].message).toMatch(/Subinventory is "NL0-S-WARD"/)
    expect(r.errors[1].message).toMatch(/31\/02\/2028/)
    expect(r.errors[2].message).toMatch(/"ten" is not a number/)
    expect(r.errors[3].message).toMatch(/no Item Code/)
    expect(r.errors[4].message).toMatch(/Org Code is "KWH"/)
  })

  it('lists at most ten failed lines', () => {
    const r = parseStockReport(report(Array.from({ length: 12 }, () => row({ qty: 'x' }))))
    expect(stockReportErrorText(r.errors)).toMatch(/\(\+2 more\)$/)
  })
})

const TODAY = '2026-12-02'
const weeksFrom = weeks => new Date(Date.UTC(2026, 11, 2 + 7 * weeks)).toISOString().slice(0, 10)

describe('expiry status', () => {
  it('counts weeks from today', () => {
    expect(weeksToExpiry('2026-12-09', '2026-12-02')).toBe(1)
    expect(weeksToExpiry('2026-11-25', '2026-12-02')).toBe(-1)
  })

  it('is red under 30 weeks (expired included), orange under 40, else none', () => {
    expect(expiryStatus(-3)).toBe('short')
    expect(expiryStatus(29.9)).toBe('short')
    expect(expiryStatus(30)).toBe('near')
    expect(expiryStatus(39.9)).toBe('near')
    expect(expiryStatus(40)).toBe(null)
  })

  it('takes an item\'s status from its longest lot: short only when every lot is', () => {
    const lots = [
      { itemCode: 'BOTH', name: 'TWO LOTS', lot: 'w10', expDate: weeksFrom(10) },
      { itemCode: 'BOTH', name: 'TWO LOTS', lot: 'w31', expDate: weeksFrom(31) },
      { itemCode: 'ONE', name: 'ONE LOT', lot: 'w10', expDate: weeksFrom(10) },
      { itemCode: 'NEAR', name: 'NEAR', lot: 'w35', expDate: weeksFrom(35) },
      { itemCode: 'FINE', name: 'FINE', lot: 'w50', expDate: weeksFrom(50) },
    ]
    const items = summariseItems(lots, TODAY)
    const both = items.get('BOTH')
    expect([both.earliest.lot, both.longest.lot, both.lotCount, both.status]).toEqual(['w10', 'w31', 2, 'near'])
    expect(items.get('ONE').status).toBe('short')
    expect(items.get('NEAR').status).toBe('near')
    expect(items.get('FINE').status).toBe(null)
    expect(itemsExpiringWithin(items, 30).map(i => i.itemCode)).toEqual(['ONE'])
    expect(itemsExpiringWithin(items, 40).map(i => i.itemCode)).toEqual(['ONE', 'BOTH', 'NEAR'])
  })

  it('finds 55 items under 30 weeks and 108 under 40 in the sample on its report date', () => {
    const items = summariseItems(parseStockReport(SAMPLE).lots, '2026-12-02')
    expect(itemsExpiringWithin(items, 30)).toHaveLength(55)
    expect(itemsExpiringWithin(items, 40)).toHaveLength(108)
  })
})

describe('itemsExpiringWithin', () => {
  const items = summariseItems([
    { itemCode: 'Z1', name: 'ASPIRIN', lot: 'z', expDate: '2027-04-01' },
    { itemCode: 'A1', name: 'ZINC', lot: 'a', expDate: '2027-02-01' },
    { itemCode: 'M1', name: 'MORPHINE', lot: 'm', expDate: '2027-02-01' },
  ], '2026-12-02')

  it('sorts by earliest expiry, then item code', () => {
    expect(itemsExpiringWithin(items, 40, 'expiry').map(i => i.itemCode)).toEqual(['A1', 'M1', 'Z1'])
  })

  it('sorts by name', () => {
    expect(itemsExpiringWithin(items, 40, 'name').map(i => i.name)).toEqual(['ASPIRIN', 'MORPHINE', 'ZINC'])
  })
})

describe('lotsInWeekRange', () => {
  const today = '2026-12-02'
  const weeksFromToday = weeks => new Date(Date.UTC(2026, 11, 2 + 7 * weeks)).toISOString().slice(0, 10)
  const lots = [
    { itemCode: 'A', name: 'ALPHA', lot: '1', expDate: weeksFromToday(5) },
    { itemCode: 'B', name: 'BETA', lot: '2', expDate: weeksFromToday(30) },
    { itemCode: 'A', name: 'ALPHA', lot: '3', expDate: weeksFromToday(40) },
  ]

  it('keeps lots from min (inclusive) to max (exclusive), earliest first', () => {
    expect(lotsInWeekRange(lots, today, { minWeeks: 0, maxWeeks: 40 }).map(l => l.lot)).toEqual(['1', '2'])
    expect(lotsInWeekRange(lots, today, { minWeeks: 30, maxWeeks: null }).map(l => l.lot)).toEqual(['2', '3'])
  })

  it('narrows by search text or one item', () => {
    expect(lotsInWeekRange(lots, today, { query: 'bet' }).map(l => l.lot)).toEqual(['2'])
    expect(lotsInWeekRange(lots, today, { itemCode: 'A' }).map(l => l.lot)).toEqual(['1', '3'])
  })
})
