/**
 * Main Store locators from the HA store-location export `stock_nlt_YYYYMMDD.txt`.
 *
 * No header. Column 6 is the locator, e.g. `MAIN.L2DM.D6A.10`; only `MAIN.`
 * locators are kept and shown without that prefix (`L2DM.D6A.10`). `TEMP.0.0`
 * is a placeholder, not a place. The item code column is the one whose values
 * look like item codes (ACAR01, 5-AM02) on most rows.
 */
export const MAIN_STORE_FILE_PREFIX = 'stock_nlt_'
export const MAIN_STORE = 'MAIN'

function splitLine(line) {
  const sep = line.includes('\t') ? '\t' : line.includes(',') ? ',' : line.includes('|') ? '|' : null
  const cols = sep ? line.split(sep) : line.trim().split(/\s+/)
  return cols.map(c => c.trim().replace(/^"(.*)"$/, '$1').trim())
}

function placeText(locator) {
  return locator.replace(new RegExp(`^${MAIN_STORE}\\.`), '').replace(/\.0\.0$/, '')
}

/** `stock_nlt_20261207.txt` → `2026-12-07`, or null. */
export function mainStoreFileDate(file) {
  const m = String(file || '').match(/stock_nlt_(\d{4})(\d{2})(\d{2})/i)
  return m ? `${m[1]}-${m[2]}-${m[3]}` : null
}

const LOCATOR_COLUMN = 5
const ITEM_CODE = /^[A-Z0-9-]{5,7}$/

function itemCodeColumn(rows) {
  const hits = new Array(LOCATOR_COLUMN).fill(0)
  for (const cols of rows.slice(0, 200)) {
    for (let i = 0; i < LOCATOR_COLUMN; i++) if (ITEM_CODE.test(cols[i] || '') && /\d/.test(cols[i]) && /[A-Z]/.test(cols[i])) hits[i]++
  }
  const best = Math.max(...hits)
  return best > 0 ? hits.indexOf(best) : -1
}

/**
 * @returns {{ ok: true, locators: Record<string, string> } | { ok: false, reason: string }}
 *   locators: item code → place, several joined with ", ".
 */
export function parseMainStoreLocators(text) {
  const rows = String(text).replace(/^\uFEFF/, '').split(/\r?\n/)
    .filter(line => line.trim())
    .map(line => splitLine(line).map(c => c.toUpperCase()))
    .filter(cols => cols[LOCATOR_COLUMN]?.startsWith(`${MAIN_STORE}.`))
  if (rows.length === 0) return { ok: false, reason: `no ${MAIN_STORE}. locators in column 6` }
  const codeAt = itemCodeColumn(rows)
  if (codeAt < 0) return { ok: false, reason: 'no item code column found before column 6' }

  const places = new Map()
  for (const cols of rows) {
    const itemCode = cols[codeAt]
    const where = cols[LOCATOR_COLUMN]
    if (!itemCode || /\.TEMP\.0\.0$/.test(where)) continue
    const list = places.get(itemCode) || []
    const place = placeText(where)
    if (!list.includes(place)) list.push(place)
    places.set(itemCode, list)
  }
  if (places.size === 0) return { ok: false, reason: `only ${MAIN_STORE}.TEMP.0.0 placeholders in column 6` }
  return { ok: true, locators: Object.fromEntries([...places].map(([code, list]) => [code, list.join(', ')])) }
}

/** Today's file is normally out by 09:30 local time; before that, yesterday's is current. */
export const MAIN_STORE_READY_MINUTES = 9 * 60 + 30

export function localTodayISO(now = new Date()) {
  const pad = n => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

export function mainStoreFileIsDue(fileDate, now = new Date()) {
  const today = localTodayISO(now)
  const afterReady = now.getHours() * 60 + now.getMinutes() >= MAIN_STORE_READY_MINUTES
  return afterReady && (!fileDate || fileDate < today)
}

export function hasMainStoreLocators(record) {
  return Boolean(record && record.locators && typeof record.locators === 'object' && Object.keys(record.locators).length > 0)
}

export function mainStoreRecordSame(a, b) {
  if (!a || !b) return false
  return (
    (a.file || '') === (b.file || '') &&
    (a.fileDate || null) === (b.fileDate || null) &&
    JSON.stringify(a.locators || {}) === JSON.stringify(b.locators || {})
  )
}

export function shouldAdoptMainStoreRecord(candidate, current) {
  if (!hasMainStoreLocators(candidate)) return false
  if (!hasMainStoreLocators(current)) return true
  const cDate = candidate.fileDate || null
  const curDate = current.fileDate || null
  if (cDate && curDate) {
    if (cDate > curDate) return true
    if (cDate < curDate) return false
  } else if (cDate && !curDate) {
    return true
  } else if (!cDate && curDate) {
    return false
  }
  return !mainStoreRecordSame(candidate, current)
}

/**
 * Parses a shared `main-store-locator.json` payload.
 * @returns {{ ok: true, data: { file: string, fileDate: string | null, refreshedAt: string | null, locators: Record<string, string> } } | { ok: false, reason: string }}
 */
export function parseMainStoreLocatorJson(text) {
  let obj
  try {
    obj = JSON.parse(String(text || ''))
  } catch (e) {
    return { ok: false, reason: `invalid JSON: ${e?.message || e}` }
  }
  if (!obj || typeof obj !== 'object' || !obj.locators || typeof obj.locators !== 'object' || Array.isArray(obj.locators)) {
    return { ok: false, reason: 'JSON missing locators map' }
  }
  const locators = {}
  for (const [code, place] of Object.entries(obj.locators)) {
    const k = String(code || '').trim().toUpperCase()
    const v = String(place || '').trim()
    if (k && v) locators[k] = v
  }
  if (Object.keys(locators).length === 0) {
    return { ok: false, reason: 'JSON has no locators' }
  }
  const file = typeof obj.file === 'string' ? obj.file : ''
  const fileDate = (typeof obj.fileDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(obj.fileDate))
    ? obj.fileDate
    : mainStoreFileDate(file)
  const refreshedAt = typeof obj.refreshedAt === 'string' ? obj.refreshedAt : null
  return { ok: true, data: { file, fileDate, refreshedAt, locators } }
}
