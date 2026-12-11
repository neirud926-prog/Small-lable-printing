/**
 * storage.js — unified data layer
 *
 * Priority:
 *   1. TAURI   (native fs at \\nltpha-nas01\PharmShare\Programme Data\AppData\small-label-data.json)
 *   2. FILE    (shared JSON via File System Access API)            — browser fallback
 *   3. LOCAL   (localStorage)                                      — last-resort fallback
 *
 * localStorage is always kept as a write-through backup.
 */

import * as ts from './tauriStorage'
import * as fs from './fileStorage'

// ── Low-level helpers ─────────────────────────────────────────────────────────
function lsGet(key, fallback) {
  try {
    const raw = localStorage.getItem(key)
    return raw ? JSON.parse(raw) : fallback
  } catch {
    return fallback
  }
}
function lsSet(key, value) {
  try {
    const next = JSON.stringify(value)
    if (localStorage.getItem(key) !== next) localStorage.setItem(key, next)
  } catch {}
}

function load(key, fallback) {
  if (ts.isConnected()) return ts.get(key, lsGet(key, fallback))
  if (fs.isConnected()) return fs.get(key, lsGet(key, fallback))
  return lsGet(key, fallback)
}

function save(key, value) {
  lsSet(key, value)             // always write localStorage as backup
  if (ts.isConnected())      return ts.set(key, value)
  if (fs.isConnected())      return fs.set(key, value)
  return Promise.resolve()
}

export async function runStorageBatch(fn) {
  if (ts.isConnected()) return ts.runBatch(fn)
  return fn()
}

// ── Key constants ─────────────────────────────────────────────────────────────
const KEYS = {
  DRUGS:           'sml_drugs',
  EXPIRY_RULES:    'sml_expiryRules',
  ABX:             'sml_abx',
  PREPACK:         'sml_prepack',
  EXTEMP:          'sml_extemp',
  EXP_AFTER_OPEN:  'sml_expAfterOpen',
  BATCH_RECORDS:   'sml_batchRecords',
  BATCH_COUNTERS:  'sml_batchCounters',
  SETTINGS:        'sml_settings',
  ITEM_LOCATIONS:  'sml_itemLocations',   // { itemCode → location string }
  MOBILE_SHELF:    'sml_mobileShelf',     // { itemCode → bin string } (EV54 refill stock)
  EV54_DRUGS:      'sml_ev54Drugs',       // [{ itemCode, name, evLocator }]
  GTIN_MAP:        'sml_gtinMap',         // { gtin → itemCode }
  DATA_PATHS:      'sml_dataPaths',
  STOCK_REPORT:    'sml_stockReport',
  STOCK_HISTORY:   'sml_stockHistory',
  MAIN_STORE_LOCATORS: 'sml_mainStoreLocators', // { file, fileDate, refreshedAt, locators: { ITEMCODE → place } }
  PRINTED_EXPIRY_LISTS: 'sml_printedExpiryLists',
  COMPUTER_PROFILES: 'sml_computerProfiles', // { COMPUTERNAME → { enableSmallLabel, … } }
}

// ── DRUGS ─────────────────────────────────────────────────────────────────────
export function getDrugs()           { return load(KEYS.DRUGS, []) }
export function saveDrugs(list)      { save(KEYS.DRUGS, list) }
export function findDrugByCode(code) {
  return getDrugs().find(d => d.itemCode.toUpperCase() === code.toUpperCase()) || null
}
// Drug description for labels and screens — always taken from the item list
// above, never from the ABX / Prepack / Extemp tables. If the code is not in
// the item list, the item code itself is returned with found: false so the
// caller can flag it.
export function getItemDescription(code) {
  const c = (code || '').trim().toUpperCase()
  if (!c) return { description: '', found: false }
  const drug = findDrugByCode(c)
  return drug && drug.name
    ? { description: drug.name, found: true }
    : { description: c, found: false }
}

// ── EXPIRY RULES ──────────────────────────────────────────────────────────────
export function getExpiryRules()      { return load(KEYS.EXPIRY_RULES, []) }
export function saveExpiryRules(list) { save(KEYS.EXPIRY_RULES, list) }
export function getActiveManufacturers(itemCode) {
  return getExpiryRules()
    .filter(r => r.itemCode.toUpperCase() === itemCode.toUpperCase() && r.status === 'Active')
    .map(r => r.manufacturer)
}
export function getExpiryRule(itemCode, manufacturer) {
  return getExpiryRules().find(
    r => r.itemCode.toUpperCase() === itemCode.toUpperCase() &&
         r.manufacturer === manufacturer &&
         r.status === 'Active'
  ) || null
}

// ── ABX ───────────────────────────────────────────────────────────────────────
export function getAbxList()         { return load(KEYS.ABX, []) }
export function saveAbxList(list)    { save(KEYS.ABX, list) }
export function findAbx(itemCode)    {
  return getAbxList().find(a => a.itemCode.toUpperCase() === itemCode.toUpperCase()) || null
}

// ── PREPACK ───────────────────────────────────────────────────────────────────
export function getPrepackList()      { return load(KEYS.PREPACK, []) }
export function savePrepackList(list) { save(KEYS.PREPACK, list) }

// ── EXTEMP ────────────────────────────────────────────────────────────────────
export function getExtempList()       { return load(KEYS.EXTEMP, []) }
export function saveExtempList(list)  { save(KEYS.EXTEMP, list) }

// ── EXP AFTER OPEN ────────────────────────────────────────────────────────────
export function getExpAfterOpen()       { return load(KEYS.EXP_AFTER_OPEN, []) }
export function saveExpAfterOpen(list)  { save(KEYS.EXP_AFTER_OPEN, list) }
export function getExpAfterOpenDays(itemCode) {
  const rec = getExpAfterOpen().find(e => e.itemCode.toUpperCase() === itemCode.toUpperCase())
  return rec ? rec.days : null
}

// ── BATCH RECORDS ─────────────────────────────────────────────────────────────
export function getBatchRecords() { return load(KEYS.BATCH_RECORDS, []) }
export function addBatchRecord(record) {
  const records = getBatchRecords()
  const newRecord = { ...record, id: Date.now().toString() }
  records.unshift(newRecord)
  save(KEYS.BATCH_RECORDS, records)
  return newRecord
}
export function updateBatchStatus(id, status) {
  const records = getBatchRecords()
  const idx = records.findIndex(r => r.id === id)
  if (idx !== -1) {
    records[idx] = { ...records[idx], status }
    save(KEYS.BATCH_RECORDS, records)
  }
}
export function getTodayInUseBatches() {
  const today = new Date().toLocaleDateString('en-CA')
  return getBatchRecords().filter(r => r.date === today && r.status === 'In Use')
}

// ── BATCH COUNTERS ────────────────────────────────────────────────────────────
// Stored shape: { '<location>:<ITEMCODE>': { date: 'YYMMDD', n: <int> } }
// Each item keeps its own daily sequence per location, so AUGM06 and AUGM02
// printed on the same day both start at 01. On a date-mismatch the counter
// resets to 1, so the trailing digits restart at 01 each calendar day.
// Legacy location-only entries ({ EC: 1, IPOP: { date, n } }) from older
// versions are left untouched and are no longer read for item lots.
function _todayYYMMDD() {
  const d = new Date()
  return String(d.getFullYear()).slice(-2)
       + String(d.getMonth() + 1).padStart(2, '0')
       + String(d.getDate()).padStart(2, '0')
}
function _counterKey(location, itemCode) {
  const code = (itemCode || '').trim().toUpperCase()
  return code ? `${location}:${code}` : location
}
// Sequence number of a batch number from today's series ('A457-26101902' → 2),
// or null if it is not from today.
function _todaySeq(batchNo) {
  const m = String(batchNo || '').match(new RegExp(`${_todayYYMMDD()}(\\d+)$`))
  return m ? parseInt(m[1], 10) : null
}
// Highest sequence already issued today for this item, read back from the
// batch records. Used only when the item has no counter entry for today, so
// the first lot after upgrading (when today's numbers came from the old shared
// location counter) can never repeat a number that is already on a label.
function _maxIssuedToday(location, itemCode) {
  const code = (itemCode || '').trim().toUpperCase()
  if (!code) return 0
  const today = new Date().toLocaleDateString('en-CA')
  return getBatchRecords().reduce((max, r) => {
    if (r.date !== today || r.location !== location) return max
    if ((r.itemCode || '').toUpperCase() !== code) return max
    const n = _todaySeq(r.batchNo)
    return n ? Math.max(max, n) : max
  }, 0)
}
export function getBatchCounters()         { return load(KEYS.BATCH_COUNTERS, {}) }
export function getCounter(location, itemCode) {
  const entry = getBatchCounters()[_counterKey(location, itemCode)]
  if (!entry || typeof entry !== 'object' || entry.date !== _todayYYMMDD()) {
    return _maxIssuedToday(location, itemCode) + 1
  }
  return entry.n || 1
}
// After a lot is printed. When the printed batch number is passed, the next
// number is the one after it — independent of whether its batch record has
// already been saved (which getCounter would otherwise count a second time).
export function incrementCounter(location, itemCode, batchNo) {
  const current = _todaySeq(batchNo) ?? getCounter(location, itemCode)
  const all = getBatchCounters()
  all[_counterKey(location, itemCode)] = { date: _todayYYMMDD(), n: current + 1 }
  save(KEYS.BATCH_COUNTERS, all)
}
export function resetCounter(location, itemCode, value) {
  const parsed = parseInt(value, 10)
  const n = Number.isFinite(parsed) && parsed >= 1 ? parsed : 1
  const all = getBatchCounters()
  all[_counterKey(location, itemCode)] = { date: _todayYYMMDD(), n }
  save(KEYS.BATCH_COUNTERS, all)
  return n
}
/** Today's per-item counters: [{ location, itemCode, n }] where n is the next number. */
export function getTodayItemCounters() {
  const today = _todayYYMMDD()
  return Object.entries(getBatchCounters())
    .filter(([k, v]) => k.includes(':') && v && typeof v === 'object' && v.date === today)
    .map(([k, v]) => {
      const i = k.indexOf(':')
      return { location: k.slice(0, i), itemCode: k.slice(i + 1), n: v.n || 1 }
    })
    .sort((a, b) => a.location.localeCompare(b.location) || a.itemCode.localeCompare(b.itemCode))
}

// ── ITEM LOCATIONS ────────────────────────────────────────────────────────────
/** Returns { ITEMCODE: 'location string', … } */
export function getItemLocations()      { return load(KEYS.ITEM_LOCATIONS, {}) }
export function saveItemLocations(map)  { save(KEYS.ITEM_LOCATIONS, map) }
export function getItemLocation(code)   {
  return getItemLocations()[code.toUpperCase()] || ''
}

// ── MOBILE SHELF ──────────────────────────────────────────────────────────────
// Bin assignments on the mobile shelf / wooden cabinet used for EV54 refill.
// Same shape as ITEM_LOCATIONS: { ITEMCODE: 'bin string' }
export function getMobileShelf()        { return load(KEYS.MOBILE_SHELF, {}) }
export function saveMobileShelf(map)    { save(KEYS.MOBILE_SHELF, map) }
export function getMobileShelfBin(code) {
  return getMobileShelf()[code.toUpperCase()] || ''
}

// ── EV54 DRUGS ────────────────────────────────────────────────────────────────
// Authoritative list of drugs the EV54 machine stocks.
// Shape: [{ itemCode, name, evLocator }]
export function getEV54Drugs()      { return load(KEYS.EV54_DRUGS, []) }
export function saveEV54Drugs(list) { save(KEYS.EV54_DRUGS, list) }
export function findEV54Drug(code)  {
  return getEV54Drugs().find(d => d.itemCode.toUpperCase() === code.toUpperCase()) || null
}

// ── SETTINGS ──────────────────────────────────────────────────────────────────
export function getSettings() {
  return load(KEYS.SETTINGS, {
    location:        'IP/OP',
    printerName:     'Thermal GX420t - PMS',
    maintenancePin:  'NLTH',
    showPrintDialog: true,
    silentPrint:     false,
    silentPrintMethod: 'webview',
    phqDatabasePath: '',
    // Label dimensions (mm)
    labelWidth:      34.4,
    labelHeight:     25,
    labelPadTop:     0,
    labelPadBottom:  0,
    labelPadLeft:    0,
    labelPadRight:   0,
    // Typography
    fontFamily:      'Arial',
    drugFontSize:    6,
    drugFontBold:    true,
    expFontSize:     4.5,
    expFontBold:     true,
    batchFontSize:   5,
    batchFontBold:   false,          // bold the batch number value (label "Bat. No.:" stays bold)
    signFontSize:    5,
    signFontBold:    true,
    // Label text / styling
    expiryLabel:     'Use before:',  // prefix shown on the IP expiry row
    batchUnderline:  false,          // draw an underline under the batch number value
    // Drug Reconstitution label (50/50 split) — independent typography
    reconTitleFontSize: 6,
    reconTitleFontBold: false,
    reconValueFontSize: 9,
    reconValueFontBold: true,
    // Internal GTIN 2D code (GS1 DataMatrix) on Prepack / Reconstitution /
    // Extemp labels. A missing value counts as on (labelDataMatrix.js).
    labelDataMatrix: true,
    // Barcode decoder method: 'gs1' (GS1 AI parser) | 'legacy' (P0-P6 positional)
    barcodeMethod:   'gs1',
    // EV54 pick list: when true, reject codes not in the EV54 Drugs table.
    restrictToEV54List: false,
    // GTIN QR label sizing (Settings → General → GTIN QR Label)
    gtinQrSizeMm:         0,    // 0 = auto-fill; positive = fixed mm
    gtinItemCodeFontSize: 5,    // pt, item code text below QR code
    // NOTE: feature flags moved to COMPUTER_PROFILES (per-machine). See getProfileForComputer.
  })
}
export function saveSettings(settings) {
  return save(KEYS.SETTINGS, { ...getSettings(), ...settings })
}

// ── GTIN MAP ──────────────────────────────────────────────────────────────────
/** Returns { GTIN: 'ITEMCODE', … } */
export function getGtinMap()      { return load(KEYS.GTIN_MAP, {}) }
export function saveGtinMap(map)  { save(KEYS.GTIN_MAP, map) }
export function findByGtin(gtin)  { return getGtinMap()[gtin.trim()] || null }
/** Reverse lookup: itemCode → GTIN (first match) */
export function findGtinByCode(itemCode) {
  const entry = Object.entries(getGtinMap()).find(
    ([, code]) => code.toUpperCase() === itemCode.trim().toUpperCase()
  )
  return entry ? entry[0] : null
}

// ── DATA SOURCE PATHS ─────────────────────────────────────────────────────────
const DEFAULT_DATA_PATHS = {
  phq:         '',
  location:    '\\\\nltpha-nas01\\PharmShare\\Programme Data\\ItemLocationXls.xls',
  mobileShelf: '\\\\nltpha-nas01\\PharmShare\\Programme Data\\Cabinet & Mobile Shelf Label.xlsm',
  ev54Drugs:   '',
  gtin:        '\\\\nltpha-nas01\\PharmShare\\Programme Data\\Database\\Replenishment.accdb',
  stockReport: '\\\\nltpha-nas01\\PharmShare\\Small Label\\StockOnhand',
  mainStoreLocator: '\\\\pmhpha-nas01\\pmhpharmacy\\PMS share\\PHS Monthly Download\\NLT',
}
const RETIRED_DATA_PATHS = {
  stockReport:      ['\\\\nltpha-nas01\\PharmShare\\Programme Data\\StockOnhand'],
  mobileShelf:      ['', '\\\\nltpha-nas01\\PharmShare\\Programme Data\\Database\\MS.xlsx'],
  mainStoreLocator: ['', '\\\\pmhpha-nas01\\PMS share\\PHS Monthly Download\\NLT'],
}
export function getDataPaths() {
  const paths = { ...DEFAULT_DATA_PATHS, ...load(KEYS.DATA_PATHS, {}) }
  for (const [key, retired] of Object.entries(RETIRED_DATA_PATHS)) {
    const value = typeof paths[key] === 'string' ? paths[key].trim().toLowerCase() : ''
    if (retired.some(old => old.toLowerCase() === value)) paths[key] = DEFAULT_DATA_PATHS[key]
  }
  return paths
}
export function saveDataPaths(paths) {
  return save(KEYS.DATA_PATHS, { ...getDataPaths(), ...paths })
}

export function getStockReport() {
  return load(KEYS.STOCK_REPORT, { reportDate: null, reportDateText: '', file: '', refreshedAt: null, lots: [] })
}
export function saveStockReport(report) { save(KEYS.STOCK_REPORT, report) }

export function getMainStoreLocators() {
  return load(KEYS.MAIN_STORE_LOCATORS, { file: '', fileDate: null, refreshedAt: null, locators: {} })
}
export function saveMainStoreLocators(data) { save(KEYS.MAIN_STORE_LOCATORS, data) }

const STOCK_HISTORY_DAYS = 60
/** stockSnapshot()s of past Stock Reports, oldest first, one per report date. */
export function getStockHistory() { return load(KEYS.STOCK_HISTORY, []) }
export function saveStockSnapshot(snapshot) {
  const history = getStockHistory().filter(s => s.reportDate !== snapshot.reportDate)
  history.push(snapshot)
  history.sort((a, b) => a.reportDate.localeCompare(b.reportDate))
  save(KEYS.STOCK_HISTORY, history.slice(-STOCK_HISTORY_DAYS))
}

/** The last printed expiry list per week limit: { [weeks]: { printedAt, reportDate, items: [{ itemCode, name }] } }. */
export function getPrintedExpiryLists() { return load(KEYS.PRINTED_EXPIRY_LISTS, {}) }
export function savePrintedExpiryList(weeks, printed) {
  save(KEYS.PRINTED_EXPIRY_LISTS, { ...getPrintedExpiryLists(), [weeks]: printed })
}

// ── COMPUTER PROFILES ─────────────────────────────────────────────────────────
const ALL_FEATURE_FLAGS = [
  'enableSmallLabel', 'enableReconstitution', 'enableEV54Tools',
  'enableAbxTab', 'enableExtempTab', 'enablePrepackTab',
  'enablePickListTab', 'enableGtinLabelTab',
  'enableMaintenance', 'enableSettings',
]
export function getFeatureFlagList() { return [...ALL_FEATURE_FLAGS] }
export function allFlagsTrue() {
  return ALL_FEATURE_FLAGS.reduce((o, k) => (o[k] = true, o), {})
}
export function allFlagsFalse() {
  return ALL_FEATURE_FLAGS.reduce((o, k) => (o[k] = false, o), {})
}
export function getComputerProfiles() {
  return load(KEYS.COMPUTER_PROFILES, {
    NLTPMS0010: allFlagsTrue(),
  })
}
export function saveComputerProfiles(map) { save(KEYS.COMPUTER_PROFILES, map) }
export function getProfileForComputer(name) {
  const key = (name || '').trim().toUpperCase()
  const profiles = getComputerProfiles()
  const match = Object.entries(profiles).find(([k]) => k.toUpperCase() === key)
  return match ? match[1] : allFlagsFalse()
}

// ── EXPORT / IMPORT ───────────────────────────────────────────────────────────
// The shared-file path lives in localStorage (not the data file body) because
// each PC needs to discover it before the file is opened. We still want it to
// travel with the backup so importing on a new PC restores the cross-PC link.
function _readSharedDataPath() {
  try {
    const raw = localStorage.getItem(ts.SML_DATA_PATH_KEY)
    return raw && raw.trim() ? raw.trim() : null
  } catch { return null }
}

export function exportAllData() {
  // Walk every known key through load(), which prefers the active backing
  // store but falls back to localStorage. This guarantees we capture data
  // that was seeded into localStorage before ts.init() ran (and therefore
  // never made it into _cache / the data file).
  const data = Object.values(KEYS).reduce((o, k) => {
    const v = load(k, null)
    if (v !== null && v !== undefined) o[k] = v
    return o
  }, {})
  // Pick up any extra keys that live in the data file but aren't in KEYS
  // (forward-compat with future additions written by another PC).
  if (ts.isConnected()) {
    const all = ts.getAll()
    for (const [k, v] of Object.entries(all)) {
      if (!(k in data) && v !== null && v !== undefined) data[k] = v
    }
  }
  const sharedPath = _readSharedDataPath()
  if (sharedPath) data[ts.SML_DATA_PATH_KEY] = sharedPath
  return JSON.stringify(data, null, 2)
}

export async function importAllData(jsonString) {
  const parsed = JSON.parse(jsonString)

  // Pull the shared-file path out of the payload so it doesn't get persisted
  // as a row inside the data file itself.
  let importedPath = null
  if (typeof parsed[ts.SML_DATA_PATH_KEY] === 'string' && parsed[ts.SML_DATA_PATH_KEY].trim()) {
    importedPath = parsed[ts.SML_DATA_PATH_KEY].trim()
    delete parsed[ts.SML_DATA_PATH_KEY]
  }

  // Mirror everything to localStorage as a backup layer.
  Object.entries(parsed).forEach(([k, v]) => { if (v !== null) lsSet(k, v) })

  // If the backup carries a shared path AND this PC is still on the default
  // (i.e. the user has never picked a custom location), adopt it so the
  // imported data lands on the shared file, not on this PC's local copy.
  const localPath = _readSharedDataPath()
  const adoptPath = importedPath && !localPath && ts.isConnected()
  if (adoptPath) {
    try { localStorage.setItem(ts.SML_DATA_PATH_KEY, importedPath) } catch { /* ignore */ }
    await ts.switchPath(importedPath, parsed)
    return
  }

  if (ts.isConnected())      await ts.setAll(parsed)
  else if (fs.isConnected()) await fs.setAll(parsed)
}

// ── FRESH-INSTALL SEED ────────────────────────────────────────────────────────
// Considered a fresh install when the drugs list is missing/empty in every
// active backing store. Tauri / File-API connected users with real data never
// trigger the seed.
export function isFreshInstall() {
  try {
    const localDrugs = lsGet(KEYS.DRUGS, null)
    if (Array.isArray(localDrugs) && localDrugs.length > 0) return false
    if (ts.isConnected()) {
      const d = ts.get(KEYS.DRUGS, null)
      if (Array.isArray(d) && d.length > 0) return false
    }
    if (fs.isConnected()) {
      const d = fs.get(KEYS.DRUGS, null)
      if (Array.isArray(d) && d.length > 0) return false
    }
    return true
  } catch { return false }
}

export async function seedFromBundle(seedObject) {
  await importAllData(JSON.stringify(seedObject))
}
