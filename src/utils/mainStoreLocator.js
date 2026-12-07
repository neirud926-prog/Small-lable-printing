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

export function mainStoreFileIsDue(fileDate, now = new Date()) {
  const pad = n => String(n).padStart(2, '0')
  const today = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
  const afterReady = now.getHours() * 60 + now.getMinutes() >= MAIN_STORE_READY_MINUTES
  return afterReady && (!fileDate || fileDate < today)
}
