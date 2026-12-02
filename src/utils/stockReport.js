// Stock Report: the HA "INV Stock onhand with lot details" export for Org NL0,
// Subinventory NL0-S-MAIN (GLOSSARY.md, docs/adr/0001). Every Lot is kept.
// Import is all or nothing: one failed check refuses the whole file.

export const REPORT_TITLE = 'HA: INV Stock onhand with lot details'
export const ORG_CODE = 'NL0'
export const SUBINVENTORY = 'NL0-S-MAIN'
export const COLUMNS = [
  'Cluster', 'Org Code', 'Subinventory', 'Item Code', 'Item Description',
  'Lot Number', 'Expiry Date', 'UOM', 'Onhand Quantity', 'Unit Cost', 'Onhand Value',
]

export const SHORT_EXPIRY_WEEKS = 30
export const NEAR_EXPIRY_WEEKS = 40

const MAX_ERRORS_LISTED = 10

// One CSV line: quoted fields may contain commas and doubled quotes.
function splitCsvLine(line) {
  const fields = []
  let field = ''
  let quoted = false
  for (let i = 0; i < line.length; i++) {
    const c = line[i]
    if (quoted) {
      if (c === '"' && line[i + 1] === '"') { field += '"'; i++ }
      else if (c === '"') quoted = false
      else field += c
    } else if (c === '"') quoted = true
    else if (c === ',') { fields.push(field); field = '' }
    else field += c
  }
  fields.push(field)
  return fields
}

// The report wraps codes as ="ACAR01" so Excel keeps leading zeros.
function unwrapExcelText(value) {
  const m = value.match(/^="(.*)"$/)
  return (m ? m[1] : value).trim()
}

function isoFromDMY(text) {
  const m = text.trim().match(/^(\d{2})\/(\d{2})\/(\d{4})$/)
  if (!m) return null
  const [, dd, mm, yyyy] = m
  const d = new Date(Date.UTC(+yyyy, +mm - 1, +dd))
  if (d.getUTCFullYear() !== +yyyy || d.getUTCMonth() !== +mm - 1 || d.getUTCDate() !== +dd) return null
  return `${yyyy}-${mm}-${dd}`
}

/**
 * Parses and validates a Stock Report.
 * @returns {{ ok: true, reportDate: string, reportDateText: string, lots: object[] }
 *          | { ok: false, errors: { line: number|null, message: string }[] }}
 */
export function parseStockReport(text) {
  const lines = String(text).replace(/^﻿/, '').split(/\r?\n/)
  const errors = []
  const fail = (line, message) => ({ ok: false, errors: [{ line, message }] })

  if ((lines[0] || '').trim() !== REPORT_TITLE) {
    return fail(1, `not a Stock Report: the first line must be "${REPORT_TITLE}"`)
  }
  const header = {}
  let columnLine = -1
  for (let i = 1; i < lines.length; i++) {
    if (lines[i].startsWith('Cluster,')) { columnLine = i; break }
    const m = lines[i].match(/^([^:]+):\s*(.*)$/)
    if (m) header[m[1].trim()] = m[2].trim()
  }
  if (header['Subinventory Code'] !== SUBINVENTORY) {
    return fail(null, `the report is for Subinventory "${header['Subinventory Code'] || '(none)'}", not ${SUBINVENTORY}`)
  }
  if (header['Organization Code'] !== ORG_CODE) {
    return fail(null, `the report is for Organization "${header['Organization Code'] || '(none)'}", not ${ORG_CODE}`)
  }
  const reportDateText = header['Report Date'] || ''
  const reportDate = isoFromDMY(reportDateText.split(/\s+/)[0] || '')
  if (!reportDate) return fail(2, `the Report Date "${reportDateText}" is not DD/MM/YYYY`)
  if (columnLine < 0) return fail(null, 'the column row (Cluster,Org Code,…) is missing')
  if (lines[columnLine].trim() !== COLUMNS.join(',')) {
    return fail(columnLine + 1, `the columns must be: ${COLUMNS.join(', ')}`)
  }

  const lots = []
  for (let i = columnLine + 1; i < lines.length; i++) {
    if (!lines[i].trim()) continue
    const lineNo = i + 1
    const f = splitCsvLine(lines[i])
    if (f.length !== COLUMNS.length) { errors.push({ line: lineNo, message: `${f.length} columns, expected ${COLUMNS.length}` }); continue }
    const [, org, subinv, rawCode, name, rawLot, expiry, uom, qtyText] = f
    const itemCode = unwrapExcelText(rawCode).toUpperCase()
    const expDate = isoFromDMY(expiry)
    const qty = Number(qtyText)
    const problems = []
    if (org.trim() !== ORG_CODE) problems.push(`Org Code is "${org}"`)
    if (subinv.trim() !== SUBINVENTORY) problems.push(`Subinventory is "${subinv}"`)
    if (!itemCode) problems.push('no Item Code')
    if (!expDate) problems.push(`Expiry Date "${expiry}" is not DD/MM/YYYY`)
    if (!qtyText.trim() || !Number.isFinite(qty)) problems.push(`Onhand Quantity "${qtyText}" is not a number`)
    if (problems.length) { errors.push({ line: lineNo, message: problems.join('; ') }); continue }
    lots.push({ itemCode, name: name.trim(), lot: unwrapExcelText(rawLot), expDate, uom: uom.trim(), qty })
  }

  if (errors.length) return { ok: false, errors }
  if (lots.length === 0) return fail(null, 'the report has no stock rows')
  return { ok: true, reportDate, reportDateText, lots }
}

/** One line for the user, listing the first few failed checks. */
export function stockReportErrorText(errors) {
  const shown = errors.slice(0, MAX_ERRORS_LISTED)
    .map(e => (e.line ? `line ${e.line}: ${e.message}` : e.message))
  const more = errors.length > MAX_ERRORS_LISTED ? ` (+${errors.length - MAX_ERRORS_LISTED} more)` : ''
  return `Stock Report not imported — ${shown.join(' · ')}${more}`
}

function utcDay(iso) {
  const [y, m, d] = iso.split('-').map(Number)
  return Date.UTC(y, m - 1, d)
}

export function weeksToExpiry(expDate, today) {
  return (utcDay(expDate) - utcDay(today)) / (7 * 86400000)
}

/** 'short' (red, under 30 weeks, expired included), 'near' (orange, under 40), or null. */
export function expiryStatus(weeks) {
  if (weeks < SHORT_EXPIRY_WEEKS) return 'short'
  if (weeks < NEAR_EXPIRY_WEEKS) return 'near'
  return null
}

/**
 * Per item: its earliest and longest Lot, Lot count, and Item Expiry Status
 * (from the earliest Lot). Map keyed by item code.
 */
export function summariseItems(lots, today) {
  const items = new Map()
  for (const lot of lots) {
    const item = items.get(lot.itemCode)
    if (!item) {
      items.set(lot.itemCode, { itemCode: lot.itemCode, name: lot.name, earliest: lot, longest: lot, lotCount: 1 })
      continue
    }
    item.lotCount++
    if (lot.expDate < item.earliest.expDate) item.earliest = lot
    if (lot.expDate > item.longest.expDate) item.longest = lot
  }
  for (const item of items.values()) {
    item.weeks = weeksToExpiry(item.earliest.expDate, today)
    item.status = expiryStatus(item.weeks)
  }
  return items
}

/** Items in a status, earliest expiry first. */
export function itemsWithStatus(items, status) {
  return [...items.values()]
    .filter(item => item.status === status)
    .sort((a, b) => a.earliest.expDate.localeCompare(b.earliest.expDate) || a.itemCode.localeCompare(b.itemCode))
}

/** Lots whose Weeks to Expiry fall in [minWeeks, maxWeeks), earliest first. Blank bounds are open. */
export function lotsInWeekRange(lots, today, { minWeeks = null, maxWeeks = null, query = '', itemCode = '' } = {}) {
  const q = query.trim().toUpperCase()
  return lots
    .map(lot => ({ ...lot, weeks: weeksToExpiry(lot.expDate, today) }))
    .filter(lot =>
      (minWeeks === null || lot.weeks >= minWeeks) &&
      (maxWeeks === null || lot.weeks < maxWeeks) &&
      (!itemCode || lot.itemCode === itemCode) &&
      (!q || lot.itemCode.includes(q) || lot.name.toUpperCase().includes(q)))
    .sort((a, b) => a.expDate.localeCompare(b.expDate) || a.itemCode.localeCompare(b.itemCode))
}
