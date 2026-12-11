// Excel file parser — SheetJS bundled directly (no CDN needed, works offline)
import * as XLSX from 'xlsx'

// Parse Excel file and extract sheets
export async function parseExcelFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = (e) => {
      try {
        const data = new Uint8Array(e.target.result)
        const workbook = XLSX.read(data, { type: 'array' })
        const sheets = {}
        workbook.SheetNames.forEach(name => {
          sheets[name] = XLSX.utils.sheet_to_json(workbook.Sheets[name])
        })
        resolve(sheets)
      } catch (err) {
        reject(err)
      }
    }
    reader.onerror = () => reject(new Error('Failed to read file'))
    reader.readAsArrayBuffer(file)
  })
}

// Extract drugs/products from sheet data
export function extractDrugs(data) {
  // Expected columns: itemCode, name, unit, isSpecial
  return data
    .filter(row => row.itemCode && row.itemCode.trim())
    .map(row => ({
      id: Date.now().toString() + Math.random(),
      itemCode: (row.itemCode || '').toString().trim().toUpperCase(),
      name: (row.name || row['Drug Name'] || '').toString().trim(),
      unit: (row.unit || row['Unit'] || '').toString().trim(),
      isSpecial: ['yes', 'true', '1', 'y'].includes((row.isSpecial || '').toString().toLowerCase()),
    }))
}

// Extract expiry rules from sheet data
export function extractExpiryRules(data) {
  // Expected columns: itemCode, manufacturer, shelfLifeValue, shelfLifeUnit, storage, warning, status, note
  return data
    .filter(row => row.itemCode && row.manufacturer && row.itemCode.trim())
    .map(row => ({
      id: Date.now().toString() + Math.random(),
      itemCode: (row.itemCode || '').toString().trim().toUpperCase(),
      manufacturer: (row.manufacturer || '').toString().trim(),
      shelfLifeValue: parseInt(row.shelfLifeValue || row['Shelf Life Value'] || 0, 10) || '',
      shelfLifeUnit: (row.shelfLifeUnit || row['Shelf Life Unit'] || 'Days').toString().trim(),
      storage: (row.storage || row['Storage'] || '').toString().trim(),
      warning: (row.warning || row['Warning'] || '').toString().trim(),
      note: (row.note || row['Note'] || '').toString().trim(),
      status: (row.status || row['Status'] || 'Active').toString().trim(),
    }))
}

// Extract ABX products from sheet data
export function extractAbx(data) {
  // Expected columns: itemCode, prefix, packSize, description
  return data
    .filter(row => row.itemCode && row.itemCode.trim())
    .map(row => ({
      id: Date.now().toString() + Math.random(),
      itemCode: (row.itemCode || '').toString().trim().toUpperCase(),
      prefix: (row.prefix || '').toString().trim(),
      packSize: (row.packSize || row['Pack Size'] || '').toString().trim(),
      description: (row.description || row['Description'] || '').toString().trim(),
    }))
}

// Extract Prepack from sheet data
export function extractPrepack(data) {
  // Expected columns: drugCode, prefix, description, unit
  return data
    .filter(row => row.drugCode && row.drugCode.trim())
    .map(row => ({
      id: Date.now().toString() + Math.random(),
      drugCode: (row.drugCode || '').toString().trim().toUpperCase(),
      prefix: (row.prefix || '').toString().trim(),
      description: (row.description || row['Description'] || '').toString().trim(),
      unit: (row.unit || row['Unit'] || '').toString().trim(),
    }))
}

// Extract Extemp from sheet data
export function extractExtemp(data) {
  // Expected columns: itemCode, prefix, volume, description
  return data
    .filter(row => row.itemCode && row.itemCode.trim())
    .map(row => ({
      id: Date.now().toString() + Math.random(),
      itemCode: (row.itemCode || '').toString().trim().toUpperCase(),
      prefix: (row.prefix || '').toString().trim(),
      volume: (row.volume || '').toString().trim(),
      description: (row.description || row['Description'] || '').toString().trim(),
    }))
}

// Extract Exp After Open from sheet data
export function extractExpAfterOpen(data) {
  // Expected columns: itemCode, days
  return data
    .filter(row => row.itemCode && row.itemCode.trim())
    .map(row => ({
      id: Date.now().toString() + Math.random(),
      itemCode: (row.itemCode || '').toString().trim().toUpperCase(),
      days: parseInt(row.days || row['Days'] || 0, 10) || '',
    }))
}

// Mobile Shelf / Wooden Cabinet bin assignments.
// `Cabinet & Mobile Shelf Label.xlsm` has ~38 sheets and the first (M1) has no
// headers: its locators are on `Summary` (Item Code, Drug Description, Location).
// `MS.xlsx` has one sheet with Item Code + Location.
export const MOBILE_SHELF_SHEET = 'Summary'
const hasItemCodeAndLocation = rows => !!rows[0] && 'Item Code' in rows[0] && 'Location' in rows[0]

/** The rows holding the mobile-shelf locators, from { sheetName: rows }. */
export function mobileShelfSheet(sheets) {
  const names = Object.keys(sheets)
  const summary = names.find(n => n.trim().toLowerCase() === MOBILE_SHELF_SHEET.toLowerCase())
  if (summary && hasItemCodeAndLocation(sheets[summary])) return sheets[summary]
  const located = names.find(n => hasItemCodeAndLocation(sheets[n]))
  return sheets[located ?? names[0]] || []
}

export function parseMobileShelfWorkbook(arr) {
  const meta = XLSX.read(arr, { type: 'array', bookSheets: true })
  const summaryName = meta.SheetNames.find(
    n => n.trim().toLowerCase() === MOBILE_SHELF_SHEET.toLowerCase()
  )
  if (summaryName) {
    const wb = XLSX.read(arr, { type: 'array', sheets: [summaryName] })
    const rows = XLSX.utils.sheet_to_json(wb.Sheets[summaryName])
    if (hasItemCodeAndLocation(rows)) return extractMobileShelf(rows)
  }
  const wb = XLSX.read(arr, { type: 'array' })
  const sheets = Object.fromEntries(wb.SheetNames.map(n => [n, XLSX.utils.sheet_to_json(wb.Sheets[n])]))
  return extractMobileShelf(mobileShelfSheet(sheets))
}

// Same column conventions as extractLocations (Item Code + Bin No.), but stored
// in a separate table because these bins live on a mobile shelf dedicated to
// EV54 refill — they take display priority over the general item location.
export function extractMobileShelf(data) {
  if (!data || data.length === 0) return []

  const keys    = Object.keys(data[0] || {})
  const codeKey = keys.find(k => /item.?code/i.test(k)) || keys[0]
  const binKey  = keys.find(k => /bin|location|loc/i.test(k)) || keys[1]

  return data
    .map(row => {
      const itemCode = (
        row.itemCode || row['Item Code'] || row['ITEM CODE'] ||
        row['Item_Code'] || row['ItemCode'] || row['ITEMCODE'] ||
        (codeKey ? row[codeKey] : '') || ''
      ).toString().trim().toUpperCase()

      const bin = (
        row['Bin No.']  || row['BIN NO.']  || row['Bin_No'] ||
        row['Bin']      || row['BIN']      || row['bin'] ||
        row.location    || row['Location'] || row['LOCATION'] ||
        row['Bin Location'] || row['BIN LOCATION'] ||
        row['Loc']      || row['LOC']      || row['loc'] ||
        (binKey ? row[binKey] : '') || ''
      ).toString().trim()

      return { itemCode, bin }
    })
    .filter(r => r.itemCode && r.bin && r.bin !== '-')
}

// EV54 Drugs — the authoritative list of drugs the EV54 machine stocks.
// Flexible header matching: tries to find columns containing
//   item/code  →  itemCode
//   desc/name  →  name
//   ev/locator →  evLocator
export function extractEV54Drugs(data) {
  if (!data || data.length === 0) return []

  const keys = Object.keys(data[0] || {})
  const codeKey    = keys.find(k => /item.?code|^code$/i.test(k)) || keys[0]
  const nameKey    = keys.find(k => /desc|name/i.test(k))         || keys[1]
  const locatorKey = keys.find(k => /ev.*locator|locator|ev.*no|position/i.test(k)) || keys[2]

  return data
    .map(row => ({
      itemCode:  (codeKey    ? (row[codeKey]    ?? '') : '').toString().trim().toUpperCase(),
      name:      (nameKey    ? (row[nameKey]    ?? '') : '').toString().trim(),
      evLocator: (locatorKey ? (row[locatorKey] ?? '') : '').toString().trim(),
    }))
    .filter(r => r.itemCode)
}

// Extract item locations from sheet data.
// Accepts any of these headers for item code: itemCode / Item Code / ITEM CODE / Item_Code / ItemCode
// Accepts any of these headers for location: Bin No. / BIN NO. / Bin / BIN / Location / Bin Location / Loc / LOC
// Falls back to regex-based header matching if none of the above match.
export function extractLocations(data) {
  if (!data || data.length === 0) return []

  const keys    = Object.keys(data[0] || {})
  const codeKey = keys.find(k => /item.?code/i.test(k)) || keys[0]
  const binKey  = keys.find(k => /bin|location|loc/i.test(k)) || keys[1]

  return data
    .map(row => {
      const itemCode = (
        row.itemCode || row['Item Code'] || row['ITEM CODE'] ||
        row['Item_Code'] || row['ItemCode'] || row['ITEMCODE'] ||
        (codeKey ? row[codeKey] : '') || ''
      ).toString().trim().toUpperCase()

      const location = (
        row['Bin No.']  || row['BIN NO.']  || row['Bin_No'] ||
        row['Bin']      || row['BIN']      || row['bin'] ||
        row.location    || row['Location'] || row['LOCATION'] ||
        row['Bin Location'] || row['BIN LOCATION'] ||
        row['Loc']      || row['LOC']      || row['loc'] ||
        (binKey ? row[binKey] : '') || ''
      ).toString().trim()

      return { itemCode, location }
    })
    .filter(r => r.itemCode && r.location && r.location !== '-')
}
