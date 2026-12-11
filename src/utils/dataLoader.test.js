import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import * as XLSX from 'xlsx'

const mockState = vi.hoisted(() => ({
  files: new Map(),
  writes: [],
  invokeImpl: null,
}))

vi.mock('@tauri-apps/plugin-fs', () => ({
  readTextFile: vi.fn(async (path) => {
    if (!mockState.files.has(path)) throw new Error(`ENOENT: ${path}`)
    return mockState.files.get(path)
  }),
  writeTextFile: vi.fn(async (path, content) => {
    mockState.writes.push({ path, content })
    mockState.files.set(path, content)
  }),
  exists: vi.fn(async (path) => mockState.files.has(path)),
  mkdir: vi.fn(async () => {}),
}))

vi.mock('@tauri-apps/api/core', () => ({
  invoke: vi.fn((cmd, args) => mockState.invokeImpl(cmd, args)),
}))

function memoryStorage() {
  const m = new Map()
  return {
    get length() { return m.size },
    key: i => Array.from(m.keys())[i] ?? null,
    getItem: k => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => { m.set(k, String(v)) },
    removeItem: k => { m.delete(k) },
    clear: () => m.clear(),
  }
}

describe('dataLoader autoLoad', () => {
  beforeEach(() => {
    vi.resetModules()
    mockState.files.clear()
    mockState.writes.length = 0
    vi.stubGlobal('localStorage', memoryStorage())
    vi.stubGlobal('CustomEvent', class CustomEvent {
      constructor(type, init) {
        this.type = type
        this.detail = init?.detail
      }
    })
    const events = []
    vi.stubGlobal('window', {
      __TAURI_INTERNALS__: {},
      dispatchEvent: vi.fn((ev) => events.push(ev)),
      __events: events,
    })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('loads healthy sources in parallel, times out stalled sources cleanly, and flushes once', async () => {
    const ts = await import('./tauriStorage')
    mockState.files.set(ts.DEFAULT_DATA_PATH, JSON.stringify({
      sml_dataPaths: {
        phq: '',
        location: 'loc.xls',
        mobileShelf: 'ms.xlsm',
        ev54Drugs: '',
        gtin: 'gtin.accdb',
        stockReport: '',
        mainStoreLocator: 'nlt',
      },
    }))
    await ts.init()

    const locWb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(locWb, XLSX.utils.json_to_sheet([{ 'Item Code': 'PARA01', 'Bin No.': 'A1' }]), 'Sheet1')
    const locBytes = new Uint8Array(XLSX.write(locWb, { type: 'array', bookType: 'xlsx' })).buffer

    const msWb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(msWb, XLSX.utils.json_to_sheet([{ A: 1 }]), 'M1')
    XLSX.utils.book_append_sheet(msWb, XLSX.utils.json_to_sheet([{ 'Item Code': 'PARA01', Location: 'M1-A' }]), 'Summary')
    const msBytes = new Uint8Array(XLSX.write(msWb, { type: 'array', bookType: 'xlsx' })).buffer

    mockState.invokeImpl = async (cmd, args) => {
      if (cmd === 'read_binary_file' && args.path === 'loc.xls') return locBytes
      if (cmd === 'read_binary_file' && args.path === 'ms.xlsm') return msBytes
      if (cmd === 'query_gtin_db') return [{ ItemCode: 'PARA01', GTIN: '1234567890123' }]
      if (cmd === 'read_stock_report') return new Promise(() => {})
      throw new Error(`unexpected ${cmd}`)
    }

    const { autoLoad } = await import('./dataLoader')
    const progress = []
    const res = await autoLoad({ timeoutMs: 40, onProgress: p => progress.push(p) })

    expect(res.locationLoaded).toBe(true)
    expect(res.mobileShelfLoaded).toBe(true)
    expect(res.gtinLoaded).toBe(true)
    expect(res.mainStoreLocatorLoaded).toBe(false)
    expect(res.errors).toEqual(['Main Store locator: timed out after 0s'])
    expect(progress).toHaveLength(4)
    expect(mockState.writes).toHaveLength(1)
    expect(window.__events.filter(e => e.type === 'sml:data-refreshed')).toHaveLength(3)
  })

  it('skips flushing the Data File when a subsequent autoLoad sees identical payloads', async () => {
    const ts = await import('./tauriStorage')
    mockState.files.set(ts.DEFAULT_DATA_PATH, JSON.stringify({
      sml_dataPaths: {
        phq: '',
        location: 'loc.xls',
        mobileShelf: '',
        ev54Drugs: '',
        gtin: 'gtin.accdb',
        stockReport: 'sr',
        mainStoreLocator: 'nlt',
      },
    }))
    await ts.init()

    const locWb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(locWb, XLSX.utils.json_to_sheet([{ 'Item Code': 'PARA01', 'Bin No.': 'A1' }]), 'Sheet1')
    const locBytes = new Uint8Array(XLSX.write(locWb, { type: 'array', bookType: 'xlsx' })).buffer

    const stockCsv = [
      'HA: INV Stock onhand with lot details',
      'Report Date: 02/12/2026 09:00',
      'Organization Code: NL0',
      'Subinventory Code: NL0-S-MAIN',
      'Cluster,Org Code,Subinventory,Item Code,Item Description,Lot Number,Expiry Date,UOM,Onhand Quantity,Unit Cost,Onhand Value',
      'KWC,NL0,NL0-S-MAIN,="PARA01",PARACETAMOL 500MG,="L1",31/12/2027,TAB,100,1,100',
    ].join('\n')
    const locatorTxt = 'KWC\tNL0\tPARA01\tPARACETAMOL\tTAB\tMAIN.L1A.01\t100'

    mockState.invokeImpl = async (cmd, args) => {
      if (cmd === 'read_binary_file') return locBytes
      if (cmd === 'query_gtin_db') return [{ ItemCode: 'PARA01', GTIN: '1234567890123' }]
      if (cmd === 'read_stock_report' && args.path === 'sr') return ['sr\\HA__INV_Stock_onhand_with_lot__021226.ps', stockCsv]
      if (cmd === 'read_stock_report' && args.path === 'nlt') return ['nlt\\stock_nlt_20261202.txt', locatorTxt]
      throw new Error(`unexpected ${cmd}`)
    }

    const { autoLoad } = await import('./dataLoader')
    const first = await autoLoad({ timeoutMs: 200 })
    expect(first.errors).toEqual([])
    expect(first.stockReportLoaded).toBe(true)
    expect(first.mainStoreLocatorLoaded).toBe(true)
    expect(mockState.writes).toHaveLength(1)

    mockState.writes.length = 0
    const second = await autoLoad({ timeoutMs: 200 })
    expect(second.errors).toEqual([])
    expect(mockState.writes).toHaveLength(0)
  })
})
