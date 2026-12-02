// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest'

const invoke = vi.fn()
vi.mock('@tauri-apps/api/core', () => ({ invoke: (...args) => invoke(...args) }))

const { buildSmallLabelHTML, buildPrepackLabelHTML, buildFullPageHTML, printLabel } = await import('./labelPrint')

const SETTINGS = { labelWidth: 34.4, labelHeight: 25, silentPrint: true, printerName: 'GX420t' }
const flush = () => new Promise(resolve => setTimeout(resolve, 0))

describe('silent small-label print', () => {
  beforeEach(() => {
    invoke.mockReset()
    invoke.mockResolvedValue(undefined)
    window.__TAURI_INTERNALS__ = {}
  })

  it('sends the preview page to the hidden WebView2 window by default', async () => {
    const html = buildSmallLabelHTML('PARACETAMOL TABLET 500MG', 'OP', 'B123', '', 'PARA01', SETTINGS)
    printLabel(html, 1, SETTINGS)
    await flush()
    expect(invoke).toHaveBeenCalledTimes(1)
    expect(invoke).toHaveBeenCalledWith('print_label_webview', {
      html: buildFullPageHTML(html, SETTINGS),
      printerName: 'GX420t',
      widthMm: 34.4,
      heightMm: 25,
    })
  })

  it('prints each copy as its own job', async () => {
    printLabel(buildSmallLabelHTML('X', 'OP', '', '', 'PARA01', SETTINGS), 3, SETTINGS)
    await flush()
    expect(invoke.mock.calls.map(([command]) => command)).toEqual(Array(3).fill('print_label_webview'))
  })

  it('uses the legacy PowerShell command when chosen in Settings', async () => {
    const settings = { ...SETTINGS, silentPrintMethod: 'powershell' }
    printLabel(buildSmallLabelHTML('X', 'IP', 'B1', '01-Jan-2027', 'PARA01', settings), 1, settings)
    await flush()
    expect(invoke.mock.calls[0][0]).toBe('print_label_powershell')
  })

  it('reports a WebView2 print failure without trying another method', async () => {
    invoke.mockRejectedValue('the printer is not available')
    const errors = []
    window.addEventListener('sml:print-error', e => errors.push(e.detail))
    printLabel(buildSmallLabelHTML('X', 'OP', '', '', 'PARA01', SETTINGS), 1, SETTINGS)
    await flush()
    expect(invoke).toHaveBeenCalledTimes(1)
    expect(errors).toEqual(['the printer is not available'])
  })

  it('leaves Prepack / Extemp labels on their existing path', async () => {
    printLabel(buildPrepackLabelHTML('PARACETAMOL', 'PP-26101901', '19 APR 2027', SETTINGS), 1, SETTINGS)
    await flush()
    expect(invoke.mock.calls[0][0]).toBe('print_label_html')
  })
})
