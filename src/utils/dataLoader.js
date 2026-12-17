/**
 * dataLoader.js — auto-imports 3 data sources on startup (Tauri only).
 *
 * Sources (paths stored in settings):
 *   1. PHQ .txt    — drug list (itemCode, name, unit, isSpecial)
 *   2. Location .xls — bin locations (itemCode → Bin No.)
 *   3. GTIN .accdb  — barcode map (GTIN → itemCode) via PowerShell bridge
 */

import { readTextFile, writeTextFile } from '@tauri-apps/plugin-fs'
import { invoke }       from '@tauri-apps/api/core'
import * as XLSX        from 'xlsx'
import {
  getDataPaths, getMainStoreLocators, getStockHistory, getStockReport,
  saveDrugs, saveItemLocations, saveGtinMap, runStorageBatch,
  saveMobileShelf, saveEV54Drugs, saveStockReport, saveStockSnapshot, saveMainStoreLocators,
} from './storage'
import { extractEV54Drugs, parseMobileShelfWorkbook } from './excelImporter'
import { isTauri, getSiblingPath } from './tauriStorage'
import { parseStockReport, stockReportErrorText, summariseItems } from './stockReport'
import { stockSnapshot } from './expiryList'
import {
  MAIN_STORE_FILE_PREFIX,
  hasMainStoreLocators,
  localTodayISO,
  mainStoreFileDate,
  parseMainStoreLocatorJson,
  parseMainStoreLocators,
  shouldAdoptMainStoreRecord,
} from './mainStoreLocator'

export const SOURCE_TIMEOUT_MS = 15_000
export const SHARED_MAIN_STORE_FILENAME = 'main-store-locator.json'
const DATA_SOURCE_KEYS = ['phq', 'location', 'mobileShelf', 'ev54Drugs', 'gtin', 'stockReport', 'mainStoreLocator']

export function getSharedMainStorePath() {
  return getSiblingPath(SHARED_MAIN_STORE_FILENAME)
}

function emitDataRefreshed(detail) {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent('sml:data-refreshed', { detail }))
  if (detail?.key === 'mainStoreLocator') {
    window.dispatchEvent(new CustomEvent('sml:main-store-locators'))
  }
}

async function readBinary(path) {
  const raw = await invoke('read_binary_file', { path })
  return raw instanceof Uint8Array ? raw : new Uint8Array(raw)
}

function parsePHQText(text) {
  const drugs = []
  const seen  = new Set()

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trimEnd()
    if (!line) continue

    let cols
    if (line.includes('\t')) {
      cols = line.split('\t')
    } else {
      cols = line.trim().split(/\s{2,}/)
    }

    const itemCode = (cols[0] || '').trim().toUpperCase()
    if (!itemCode || seen.has(itemCode)) continue
    seen.add(itemCode)

    drugs.push({
      id:        itemCode,
      itemCode,
      name:      (cols[1]  || '').trim(),
      unit:      (cols[14] || '').trim(),
      isSpecial: (cols[15] || '').trim().toUpperCase() === 'Y',
    })
  }
  return drugs
}

async function loadLocationXls(path) {
  const arr  = await readBinary(path)
  const wb   = XLSX.read(arr, { type: 'array', sheets: 0 })
  const ws   = wb.Sheets[wb.SheetNames[0]]
  const rows = XLSX.utils.sheet_to_json(ws)
  const map  = {}

  const keys = rows.length > 0 ? Object.keys(rows[0]) : []
  const codeKey = keys.find(k => /item.?code/i.test(k)) || keys[0]
  const binKey  = keys.find(k => /bin|location|loc/i.test(k))  || keys[1]

  for (const row of rows) {
    const code = (
      row['Item Code'] || row['itemCode'] || row['ITEM CODE'] ||
      row['Item_Code'] || row['ItemCode'] || row['ITEMCODE'] ||
      (codeKey ? row[codeKey] : '') || ''
    ).toString().trim().toUpperCase()

    const bin = (
      row['Bin No.']  || row['BIN NO.'] || row['Bin_No'] ||
      row['Location'] || row['location'] || row['LOCATION'] ||
      row['BIN']      || row['Bin']      || row['bin'] ||
      row['Loc']      || row['LOC']      || row['loc'] ||
      (binKey ? row[binKey] : '') || ''
    ).toString().trim()

    if (code && bin) map[code] = bin
  }
  return map
}

export async function loadMobileShelfXls(path) {
  const arr = await readBinary(path)
  const map = {}
  for (const { itemCode, bin } of parseMobileShelfWorkbook(arr)) {
    if (itemCode && bin) map[itemCode] = bin
  }
  return map
}

export async function loadEV54DrugsXls(path) {
  const arr  = await readBinary(path)
  const wb   = XLSX.read(arr, { type: 'array', sheets: 0 })
  const ws   = wb.Sheets[wb.SheetNames[0]]
  const rows = XLSX.utils.sheet_to_json(ws)
  return extractEV54Drugs(rows)
}

const STOCK_REPORT_FILE_PREFIX = 'HA__INV_Stock_onhand_with_lot'

async function loadStockReport(path) {
  const [file, text] = await invoke('read_stock_report', { path, prefix: STOCK_REPORT_FILE_PREFIX })
  return { file, parsed: parseStockReport(text) }
}

async function loadGtinAccdb(path) {
  const records = await invoke('query_gtin_db', { path })
  const map = {}
  for (const r of records) {
    if (r.GTIN && r.ItemCode) map[r.GTIN.toString().trim()] = r.ItemCode.toString().trim().toUpperCase()
  }
  return map
}

async function readSharedMainStoreJson(sharedPath) {
  if (!isTauri() || !sharedPath) return null
  try {
    const text = await readTextFile(sharedPath)
    const parsed = parseMainStoreLocatorJson(text)
    return parsed.ok ? parsed.data : null
  } catch {
    return null
  }
}

async function writeSharedMainStoreJson(sharedPath, record) {
  if (!isTauri() || !sharedPath || !hasMainStoreLocators(record)) return false
  try {
    await writeTextFile(sharedPath, JSON.stringify(record))
    return true
  } catch {
    return false
  }
}

function rejectAfter(promise, ms) {
  if (!Number.isFinite(ms) || ms <= 0) return promise
  let timer
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`timed out after ${Math.round(ms / 1000)}s`)), ms)
  })
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer))
}

async function loadMainStoreLocator(path, { forceRemote = false, timeoutMs = SOURCE_TIMEOUT_MS } = {}) {
  const sharedPath = getSharedMainStorePath()
  let shared = await readSharedMainStoreJson(sharedPath)
  let cur = getMainStoreLocators()

  if (shouldAdoptMainStoreRecord(shared, cur)) {
    saveMainStoreLocators(shared)
    cur = shared
  } else if (shouldAdoptMainStoreRecord(cur, shared)) {
    if (await writeSharedMainStoreJson(sharedPath, cur)) {
      shared = cur
    }
  }

  const fallback = hasMainStoreLocators(shared) ? shared : (hasMainStoreLocators(cur) ? cur : null)

  if (!forceRemote && hasMainStoreLocators(shared) && shared.fileDate && shared.fileDate >= localTodayISO()) {
    return {
      key: 'mainStoreLocator',
      loaded: true,
      count: Object.keys(shared.locators).length,
      file: shared.file,
      fileDate: shared.fileDate,
      source: 'shared-json',
    }
  }

  const trimmedPath = (path || '').trim()
  if (!trimmedPath) {
    if (fallback) {
      return {
        key: 'mainStoreLocator',
        loaded: true,
        count: Object.keys(fallback.locators).length,
        file: fallback.file,
        fileDate: fallback.fileDate,
        source: 'shared-json',
      }
    }
    return { key: 'mainStoreLocator', loaded: false, reason: 'no path configured' }
  }

  const driveTimeout = fallback
    ? Math.min(Math.max(10, Math.floor(timeoutMs * 0.5)), 6_000)
    : timeoutMs

  try {
    let next
    if (trimmedPath.toLowerCase().endsWith('.json')) {
      const text = await rejectAfter(readTextFile(trimmedPath), driveTimeout)
      const parsed = parseMainStoreLocatorJson(text)
      if (!parsed.ok) throw new Error(parsed.reason)
      next = parsed.data
    } else {
      const [file, text] = await rejectAfter(
        invoke('read_stock_report', { path: trimmedPath, prefix: MAIN_STORE_FILE_PREFIX }),
        driveTimeout,
      )
      const parsed = parseMainStoreLocators(text)
      if (!parsed.ok) throw new Error(parsed.reason)
      next = {
        file,
        fileDate: mainStoreFileDate(file),
        refreshedAt: new Date().toISOString(),
        locators: parsed.locators,
      }
    }

    if (shouldAdoptMainStoreRecord(next, cur)) {
      saveMainStoreLocators(next)
      cur = next
    }
    let savedToSharedJson = false
    if (shouldAdoptMainStoreRecord(next, shared)) {
      savedToSharedJson = await writeSharedMainStoreJson(sharedPath, next)
      if (savedToSharedJson) shared = next
    }

    const active = hasMainStoreLocators(cur) ? cur : next
    return {
      key: 'mainStoreLocator',
      loaded: true,
      count: Object.keys(active.locators).length,
      file: active.file,
      fileDate: active.fileDate,
      source: 'drive',
      savedToSharedJson,
    }
  } catch (e) {
    const reason = e?.message || String(e)
    if (fallback) {
      return {
        key: 'mainStoreLocator',
        loaded: true,
        count: Object.keys(fallback.locators).length,
        file: fallback.file,
        fileDate: fallback.fileDate,
        source: 'shared-json',
        driveError: reason,
      }
    }
    return { key: 'mainStoreLocator', loaded: false, reason }
  }
}

export async function refreshSource(key, path, options = {}) {
  if (key === 'mainStoreLocator') {
    const res = await loadMainStoreLocator(path, options)
    if (res.loaded) emitDataRefreshed(res)
    return res
  }
  if (!path) return { key, loaded: false, reason: 'no path configured' }
  try {
    let res
    switch (key) {
      case 'phq': {
        const drugs = parsePHQText(await readTextFile(path))
        res = drugs.length > 0
          ? (saveDrugs(drugs), { key, loaded: true, count: drugs.length })
          : { key, loaded: false, reason: 'no rows parsed' }
        break
      }
      case 'location': {
        const map = await loadLocationXls(path)
        res = Object.keys(map).length > 0
          ? (saveItemLocations(map), { key, loaded: true, count: Object.keys(map).length })
          : { key, loaded: false, reason: 'no rows parsed' }
        break
      }
      case 'mobileShelf': {
        const map = await loadMobileShelfXls(path)
        res = Object.keys(map).length > 0
          ? (saveMobileShelf(map), { key, loaded: true, count: Object.keys(map).length })
          : { key, loaded: false, reason: 'no rows parsed' }
        break
      }
      case 'ev54Drugs': {
        const list = await loadEV54DrugsXls(path)
        res = list.length > 0
          ? (saveEV54Drugs(list), { key, loaded: true, count: list.length })
          : { key, loaded: false, reason: 'no rows parsed' }
        break
      }
      case 'gtin': {
        const map = await loadGtinAccdb(path)
        saveGtinMap(map)
        res = { key, loaded: true, count: Object.keys(map).length }
        break
      }
      case 'stockReport': {
        const { file, parsed } = await loadStockReport(path)
        if (!parsed.ok) {
          res = { key, loaded: false, reason: stockReportErrorText(parsed.errors) }
          break
        }
        const { reportDate, reportDateText, lots } = parsed
        const cur = getStockReport()
        const reportChanged =
          cur.reportDate !== reportDate ||
          cur.reportDateText !== reportDateText ||
          cur.file !== file ||
          JSON.stringify(cur.lots) !== JSON.stringify(lots)
        if (reportChanged) {
          saveStockReport({ reportDate, reportDateText, file, refreshedAt: new Date().toISOString(), lots })
        }
        if (reportChanged || !getStockHistory().some(s => s.reportDate === reportDate)) {
          saveStockSnapshot(stockSnapshot(summariseItems(lots, reportDate), reportDate))
        }
        res = { key, loaded: true, count: lots.length, reportDate, file }
        break
      }
      default:
        res = { key, loaded: false, reason: `unknown source '${key}'` }
    }
    if (res.loaded) emitDataRefreshed(res)
    return res
  } catch (e) {
    return { key, loaded: false, reason: e.message || String(e) }
  }
}

function withTimeout(promise, ms, key) {
  if (!Number.isFinite(ms) || ms <= 0) return promise
  let timer
  const timeout = new Promise(resolve => {
    timer = setTimeout(() => {
      resolve({ key, loaded: false, reason: `timed out after ${Math.round(ms / 1000)}s` })
    }, ms)
  })
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer))
}

export async function autoLoad({ onProgress, timeoutMs = SOURCE_TIMEOUT_MS } = {}) {
  if (!isTauri()) return { skipped: true }

  const paths  = getDataPaths()
  const errors = []
  const result = {
    phqLoaded: false, locationLoaded: false, mobileShelfLoaded: false,
    ev54DrugsLoaded: false, gtinLoaded: false, stockReportLoaded: false, mainStoreLocatorLoaded: false,
    errors,
  }
  const keyToFlag = {
    phq: 'phqLoaded', location: 'locationLoaded', mobileShelf: 'mobileShelfLoaded',
    ev54Drugs: 'ev54DrugsLoaded', gtin: 'gtinLoaded', stockReport: 'stockReportLoaded', mainStoreLocator: 'mainStoreLocatorLoaded',
  }
  const labelFor = { phq: 'PHQ', location: 'Location', mobileShelf: 'Mobile Shelf',
                     ev54Drugs: 'EV54 Drugs', gtin: 'GTIN', stockReport: 'Stock Report', mainStoreLocator: 'Main Store locator' }

  const configured = DATA_SOURCE_KEYS.filter(key => Boolean(paths[key]) || key === 'mainStoreLocator')
  const total = configured.length
  let done = 0

  await runStorageBatch(async () => {
    await Promise.all(
      configured.map(async (key) => {
        const r = await withTimeout(refreshSource(key, paths[key], { timeoutMs }), timeoutMs, key)
        done++
        if (r.loaded) {
          result[keyToFlag[key]] = true
        } else if (r.reason && r.reason !== 'no path configured') {
          errors.push(`${labelFor[key]}: ${r.reason}`)
        }
        onProgress?.({ key, label: labelFor[key], ...r, done, total })
      }),
    )
  })

  return result
}
