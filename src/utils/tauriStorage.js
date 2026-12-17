/**
 * tauriStorage.js — native file-system db for Tauri builds.
 *
 * Reads/writes one JSON file. Every set() triggers an immediate disk write
 * (matches the Excel `Workbook.Save` pattern — no drafts, no export button,
 * no data loss on unexpected close).
 *
 * MULTI-PC SYNC
 * ─────────────
 * The data-file path is per-PC config (stored in localStorage under
 * SML_DATA_PATH_KEY) so each PC can be pointed at a shared UNC location.
 * To share data between PCs, set every PC's path to the same UNC file:
 *     \\SERVER\pharmacy-share\small-label-data.json
 * The default `D:/SmallLabel/small-label-data.json` keeps existing
 * single-PC installs working.
 */

import { readTextFile, writeTextFile, exists, mkdir } from '@tauri-apps/plugin-fs'

// ── Configuration ───────────────────────────────────────────────────────────
export const DEFAULT_DATA_PATH = '\\\\nltpha-nas01\\PharmShare\\Programme Data\\AppData\\small-label-data.json'
export const SML_DATA_PATH_KEY = 'sml_dataPath'

const RETIRED_DATA_PATHS = new Set([
  'd:/smalllabel/small-label-data.json',
  'd:\\smalllabel\\small-label-data.json',
])

export function getDataPath() {
  try {
    const stored = (typeof localStorage !== 'undefined') && localStorage.getItem(SML_DATA_PATH_KEY)
    const trimmed = stored ? stored.trim() : ''
    if (trimmed && !RETIRED_DATA_PATHS.has(trimmed.toLowerCase())) return trimmed
  } catch { /* ignore */ }
  return DEFAULT_DATA_PATH
}

export function setDataPath(path) {
  try {
    if (path && path.trim()) localStorage.setItem(SML_DATA_PATH_KEY, path.trim())
    else                     localStorage.removeItem(SML_DATA_PATH_KEY)
  } catch { /* ignore */ }
}

function dirOf(filePath) {
  const i = Math.max(filePath.lastIndexOf('/'), filePath.lastIndexOf('\\'))
  return i > 0 ? filePath.substring(0, i) : filePath
}

export function isTauri() {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window
}

let _cache       = null
let _connected   = false
let _writeQueue  = Promise.resolve()
let _activePath  = null
let _writeFailed = false
let _batchDepth  = 0
let _batchDirty  = false

export function isConnected()    { return _connected }
export function getFilePath()    { return _activePath || getDataPath() }
export function getSiblingPath(filename) {
  const filePath = getFilePath()
  const i = Math.max(filePath.lastIndexOf('/'), filePath.lastIndexOf('\\'))
  if (i < 0) return filename
  return `${filePath.substring(0, i)}${filePath[i]}${filename}`
}
export function lastWriteFailed(){ return _writeFailed }

export async function init() {
  if (!isTauri()) return false

  const path = getDataPath()
  let loaded = false
  try {
    const text = (await readTextFile(path)).trim()
    _cache = text ? JSON.parse(text) : {}
    loaded = true
  } catch {
    loaded = false
  }

  if (!loaded) {
    const dir = dirOf(path)
    if (!(await exists(dir))) {
      await mkdir(dir, { recursive: true })
    }
    if (!(await exists(path))) {
      await writeTextFile(path, '{}')
      _cache = {}
    } else {
      const text = (await readTextFile(path)).trim()
      _cache = text ? JSON.parse(text) : {}
    }
  }

  _activePath = path
  _connected  = true

  let hydratedAny = false
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i)
      if (!k || !k.startsWith('sml_')) continue
      if (k === SML_DATA_PATH_KEY) continue
      if (_cache[k] !== undefined) continue
      const raw = localStorage.getItem(k)
      if (raw === null) continue
      try { _cache[k] = JSON.parse(raw) } catch { _cache[k] = raw }
      hydratedAny = true
    }
  } catch { /* localStorage iteration failed — non-fatal */ }
  if (hydratedAny) await _flush()

  return true
}

function sameJson(a, b) {
  if (Object.is(a, b)) return true
  if (a === undefined || b === undefined) return false
  return JSON.stringify(a) === JSON.stringify(b)
}

export function get(key, fallback) {
  if (!_cache) return fallback
  return _cache[key] !== undefined ? _cache[key] : fallback
}

export function set(key, value) {
  if (!_cache) _cache = {}
  if (Object.prototype.hasOwnProperty.call(_cache, key) && sameJson(_cache[key], value)) {
    return Promise.resolve(false)
  }
  _cache[key] = value
  if (_batchDepth > 0) {
    _batchDirty = true
    return Promise.resolve(true)
  }
  return _flush()
}

export async function runBatch(fn) {
  _batchDepth++
  try {
    return await fn()
  } finally {
    _batchDepth--
    if (_batchDepth === 0 && _batchDirty) {
      _batchDirty = false
      await _flush()
    }
  }
}

export function getAll()       { return { ..._cache } }
export function setAll(data)   { _cache = { ...data }; return _flush() }

export async function switchPath(newPath, data) {
  if (!newPath || !newPath.trim()) throw new Error('switchPath: empty path')
  const path = newPath.trim()
  const dir  = dirOf(path)
  if (!(await exists(dir))) await mkdir(dir, { recursive: true })
  _cache      = { ...data }
  _activePath = path
  await _flush()
}

function _flush() {
  const content = JSON.stringify(_cache)
  const path    = _activePath || getDataPath()
  const attempt = _writeQueue
    .catch(() => {})
    .then(() => writeTextFile(path, content))
  _writeQueue = attempt.then(
    () => { _writeFailed = false },
    (err) => {
      _writeFailed = true
      const detail = err?.message || String(err)
      try { console.error('tauriStorage write failed:', detail) } catch { /* ignore */ }
      try {
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('sml:storage-write-error', { detail }))
        }
      } catch { /* ignore */ }
    },
  )
  return attempt
}
