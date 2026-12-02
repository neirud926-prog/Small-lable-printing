import { describe, expect, it } from 'vitest'
import { buildExpiryReportHTML, compareLists, listFromSnapshot, stockSnapshot } from './expiryList'
import { itemsExpiringWithin, summariseItems } from './stockReport'

const weeksFrom = (date, weeks) => {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + 7 * weeks)).toISOString().slice(0, 10)
}
const lot = (itemCode, date, weeks, name = itemCode) => ({ itemCode, name, lot: `L${weeks}`, expDate: weeksFrom(date, weeks) })

describe('stock snapshots', () => {
  const day1 = '2026-12-01'
  const items = summariseItems([
    lot('SHORT', day1, 10),
    lot('NEAR', day1, 35),
    lot('FINE', day1, 60),
    lot('MIXED', day1, 10), lot('MIXED', day1, 45),
  ], day1)

  it('keeps items whose longest lot was under 40 weeks on the report date', () => {
    expect(Object.keys(stockSnapshot(items, day1).items).sort()).toEqual(['NEAR', 'SHORT'])
  })

  it('rebuilds the 30- and 40-week lists as they stood on that date', () => {
    const snapshot = stockSnapshot(items, day1)
    expect(listFromSnapshot(snapshot, 30).map(i => i.itemCode)).toEqual(['SHORT'])
    expect(listFromSnapshot(snapshot, 40).map(i => i.itemCode).sort()).toEqual(['NEAR', 'SHORT'])
  })
})

describe('compareLists', () => {
  const today = '2026-12-08'
  const previous = [
    { itemCode: 'GONE', name: 'OUT OF STOCK NOW' },
    { itemCode: 'RESTOCKED', name: 'NEW LOT ARRIVED' },
    { itemCode: 'STAYS', name: 'STILL SHORT' },
  ]
  const items = summariseItems([
    lot('RESTOCKED', today, 5), lot('RESTOCKED', today, 52),
    lot('STAYS', today, 8),
    lot('ARRIVES', today, 20),
  ], today)
  const current = itemsExpiringWithin(items, 30)

  it('lists removed items with why, and new items', () => {
    const { removed, added } = compareLists(previous, current, items)
    expect(removed).toEqual([
      { itemCode: 'GONE', name: 'OUT OF STOCK NOW', reason: 'not-in-stock' },
      { itemCode: 'RESTOCKED', name: 'NEW LOT ARRIVED', reason: 'longer-lot', expDate: weeksFrom(today, 52) },
    ])
    expect(added.map(i => i.itemCode)).toEqual(['ARRIVES'])
  })

  it('puts the list and the changes on the printed report', () => {
    const comparison = compareLists(previous, current, items)
    const html = buildExpiryReportHTML({
      reportDateText: '08/12/2026 09:00:00', weeks: 30, sortBy: 'expiry', list: current,
      comparison, base: { label: 'the list printed 01DEC2026 10:00' }, printedAt: '2026-12-08T10:00:00',
    })
    expect(html).toContain('under 30 weeks')
    expect(html).toContain('2 items')
    expect(html).toMatch(/ARRIVES<\/td>[\s\S]*?NEW/)
    expect(html).toContain('Compared with the list printed 01DEC2026 10:00: <b>2</b> removed, <b>1</b> new.')
    expect(html).toContain('Not in stock')
    expect(html).toMatch(/New lot — longest now \d{2}[A-Z]{3}\d{4}/)
  })

  it('says so when there is nothing to compare with, and escapes names', () => {
    const html = buildExpiryReportHTML({
      reportDateText: 'x', weeks: 40, sortBy: 'name', list: [{ itemCode: 'A1', name: 'A<B', status: 'short' }],
      comparison: null, base: null, printedAt: '2026-12-08T10:00:00',
    })
    expect(html).toContain('No earlier list to compare with.')
    expect(html).toContain('A&lt;B')
    expect(html).toContain('&lt;30 wk')
  })
})
