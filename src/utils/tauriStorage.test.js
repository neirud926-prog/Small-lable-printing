import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'

const fsState = vi.hoisted(() => ({
  files: new Map(),
  dirs: new Set(),
  reads: [],
  writes: [],
  existsCalls: [],
}))

vi.mock('@tauri-apps/plugin-fs', () => ({
  readTextFile: vi.fn(async (path) => {
    fsState.reads.push(path)
    if (!fsState.files.has(path)) throw new Error(`ENOENT: ${path}`)
    return fsState.files.get(path)
  }),
  writeTextFile: vi.fn(async (path, content) => {
    fsState.writes.push({ path, content })
    fsState.files.set(path, content)
  }),
  exists: vi.fn(async (path) => {
    fsState.existsCalls.push(path)
    return fsState.files.has(path) || fsState.dirs.has(path)
  }),
  mkdir: vi.fn(async (path) => {
    fsState.dirs.add(path)
  }),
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

describe('tauriStorage', () => {
  const EXPECTED_DEFAULT = '\\\\nltpha-nas01\\PharmShare\\Programme Data\\AppData\\small-label-data.json'

  beforeEach(() => {
    vi.resetModules()
    fsState.files.clear()
    fsState.dirs.clear()
    fsState.reads.length = 0
    fsState.writes.length = 0
    fsState.existsCalls.length = 0
    vi.stubGlobal('localStorage', memoryStorage())
    vi.stubGlobal('window', { __TAURI_INTERNALS__: {}, dispatchEvent: vi.fn() })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('defaults to the shared AppData path and migrates retired D:/SmallLabel paths', async () => {
    const ts = await import('./tauriStorage')
    expect(ts.DEFAULT_DATA_PATH).toBe(EXPECTED_DEFAULT)
    expect(ts.getDataPath()).toBe(EXPECTED_DEFAULT)

    localStorage.setItem(ts.SML_DATA_PATH_KEY, 'D:/SmallLabel/small-label-data.json')
    expect(ts.getDataPath()).toBe(EXPECTED_DEFAULT)

    localStorage.setItem(ts.SML_DATA_PATH_KEY, 'D:\\SmallLabel\\small-label-data.json')
    expect(ts.getDataPath()).toBe(EXPECTED_DEFAULT)

    localStorage.setItem(ts.SML_DATA_PATH_KEY, '\\\\server\\custom\\data.json')
    expect(ts.getDataPath()).toBe('\\\\server\\custom\\data.json')
  })

  it('reads an existing Data File in a single round-trip without extra exists checks', async () => {
    fsState.files.set(EXPECTED_DEFAULT, JSON.stringify({ sml_drugs: [{ itemCode: 'PARA01' }] }))
    const ts = await import('./tauriStorage')

    expect(await ts.init()).toBe(true)
    expect(fsState.reads).toEqual([EXPECTED_DEFAULT])
    expect(fsState.existsCalls).toEqual([])
    expect(fsState.writes).toEqual([])
    expect(ts.get('sml_drugs')).toEqual([{ itemCode: 'PARA01' }])
  })

  it('batches writes into one compact JSON flush and skips unchanged values', async () => {
    fsState.files.set(EXPECTED_DEFAULT, JSON.stringify({ sml_itemLocations: { A: '1' } }))
    const ts = await import('./tauriStorage')
    await ts.init()

    expect(await ts.set('sml_itemLocations', { A: '1' })).toBe(false)
    expect(fsState.writes).toHaveLength(0)

    await ts.runBatch(async () => {
      await ts.set('sml_itemLocations', { A: '1' })
      await ts.set('sml_mobileShelf', { B: 'M1' })
      await ts.set('sml_gtinMap', { '0123': 'B' })
      expect(fsState.writes).toHaveLength(0)
    })

    expect(fsState.writes).toHaveLength(1)
    expect(fsState.writes[0].content).not.toContain('\n  ')
    expect(JSON.parse(fsState.writes[0].content)).toEqual({
      sml_itemLocations: { A: '1' },
      sml_mobileShelf: { B: 'M1' },
      sml_gtinMap: { '0123': 'B' },
    })
  })
})
