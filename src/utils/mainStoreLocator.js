/**
 * Main Store locators from the HA store-location export `stock_nlt_YYYYMMDD.txt`.
 *
 * Same layout as the PMH sheet BCS reads (`pmhStoreLocations`, D274): no header,
 * five columns — hospital, store, item code, locator, active flag — e.g.
 * `NLT  MAIN  ACAR01  MAIN.L2DM.D6A.10  Y`. Only store `MAIN` is kept; the store
 * prefix is dropped from what is shown (`L2DM.D6A.10`), and `TEMP.0.0` is a
 * placeholder, not a place.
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

/**
 * @returns {{ ok: true, locators: Record<string, string> } | { ok: false, reason: string }}
 *   locators: item code → place, active places first, several joined with ", ".
 */
export function parseMainStoreLocators(text) {
  const places = new Map()
  const storesSeen = new Set()
  for (const raw of String(text).replace(/^﻿/, '').split(/\r?\n/)) {
    if (!raw.trim()) continue
    const [, store = '', code = '', locator = '', flag = ''] = splitLine(raw)
    const storeCode = store.toUpperCase()
    if (storeCode) storesSeen.add(storeCode)
    if (storeCode !== MAIN_STORE) continue
    const itemCode = code.toUpperCase()
    const where = locator.toUpperCase()
    if (!itemCode || !where || /\.TEMP\.0\.0$/.test(where)) continue
    const list = places.get(itemCode) || []
    list.push({ place: placeText(where), active: flag.toUpperCase() !== 'N' })
    places.set(itemCode, list)
  }
  if (places.size === 0) {
    const seen = [...storesSeen].slice(0, 8).join(', ') || 'none'
    return { ok: false, reason: `no ${MAIN_STORE} store rows (store column had: ${seen})` }
  }
  const locators = {}
  for (const [itemCode, list] of places) {
    const active = list.filter(p => p.active)
    locators[itemCode] = [...new Set((active.length ? active : list).map(p => p.place))].join(', ')
  }
  return { ok: true, locators }
}

/** Today's file is normally out by 09:30 local time; before that, yesterday's is current. */
export const MAIN_STORE_READY_MINUTES = 9 * 60 + 30

export function mainStoreFileIsDue(fileDate, now = new Date()) {
  const pad = n => String(n).padStart(2, '0')
  const today = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
  const afterReady = now.getHours() * 60 + now.getMinutes() >= MAIN_STORE_READY_MINUTES
  return afterReady && (!fileDate || fileDate < today)
}
