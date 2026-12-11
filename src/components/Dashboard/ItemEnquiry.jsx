import React, { useEffect, useMemo, useState } from 'react'
import { getDrugs, getItemLocation, getMainStoreLocators, getMobileShelfBin, getGtinMap, getExpAfterOpenDays, getSettings } from '../../utils/storage'
import { classifyScannedInput, resolveScannedGtin } from '../../utils/barcodeDecoder'
import { expiryStatus, lotsInWeekRange } from '../../utils/stockReport'
import Icon from '../Icon'
import Pager, { usePaged } from '../Pager'
import { fmtDateTime } from '../../utils/expiryList'
import { addDaysISO, fmtDDMMMYYYY, STATUS_STYLE, todayISO } from './expiryUi'

const LOCATION_CHIPS = [
  { key: 'bin',    label: 'Bin shelf',    bg: 'var(--primary-50)', fg: 'var(--primary-800)' },
  { key: 'mobile', label: 'Mobile shelf', bg: 'var(--success-bg)', fg: 'var(--success)' },
  { key: 'main',   label: 'Main store',   bg: 'var(--warning-bg)', fg: 'var(--warning-text)' },
]

function itemLocations(code, mainStore) {
  return {
    bin: getItemLocation(code),
    mobile: getMobileShelfBin(code),
    main: mainStore.locators[code] || '',
  }
}

function Locations({ locations }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
      {LOCATION_CHIPS.map(c => (
        <span key={c.key} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11 }}>
          <span style={{ color: 'var(--text-subtle)', minWidth: 70 }}>{c.label}</span>
          <span style={{
            padding: '1px 7px', borderRadius: 99, font: '600 11px var(--font-mono)',
            background: locations[c.key] ? c.bg : 'var(--neutral-100)',
            color: locations[c.key] ? c.fg : 'var(--text-subtle)',
          }}>{locations[c.key] || '—'}</span>
        </span>
      ))}
    </div>
  )
}

function ItemDetail({ drug, report, mainStore }) {
  const code = drug.itemCode.toUpperCase()
  const lots = useMemo(() => lotsInWeekRange(report.lots, todayISO(), { itemCode: code }), [report, code])
  const locations = itemLocations(code, mainStore)
  const total = lots.reduce((sum, l) => sum + l.qty, 0)
  return (
    <div className="ds-card" style={{ marginTop: 16, padding: 0, overflow: 'hidden', borderTop: '4px solid var(--primary-700)' }}>
      <div style={{ padding: '12px 16px', display: 'flex', gap: 24, alignItems: 'flex-start', flexWrap: 'wrap' }}>
        <div>
          <div style={{ font: '700 18px var(--font-mono)' }}>{drug.itemCode}</div>
          <div style={{ fontSize: 14 }}>{drug.name}</div>
        </div>
        <Locations locations={locations} />
        <div style={{ marginLeft: 'auto', textAlign: 'right', fontSize: 12, color: 'var(--text-muted)', fontVariantNumeric: 'tabular-nums' }}>
          <div>Last update</div>
          <div style={{ fontFamily: 'var(--font-mono)', color: 'var(--text)', fontWeight: 600 }}>
            {report.reportDateText || 'no Stock Report'}
          </div>
          {report.refreshedAt && <div>imported {fmtDateTime(report.refreshedAt)}</div>}
          <div style={{ marginTop: 4 }}>Main Store locator {mainStore.fileDate ? fmtDDMMMYYYY(mainStore.fileDate) : 'not loaded'}</div>
        </div>
      </div>
      <table className="data-table">
        <thead>
          <tr>
            {['Lot', 'Expiry', 'Weeks left', 'Qty'].map(h => <th key={h} style={{ padding: '10px 16px' }}>{h}</th>)}
          </tr>
        </thead>
        <tbody>
          {lots.map((lot, i) => {
            const style = STATUS_STYLE[expiryStatus(lot.weeks)]
            return (
              <tr key={`${lot.lot}-${i}`} style={style ? { background: style.background } : undefined}>
                <td style={{ padding: '8px 16px', fontFamily: 'var(--font-mono)' }}>{lot.lot}</td>
                <td style={{ padding: '8px 16px', fontFamily: 'var(--font-mono)', fontWeight: 700, color: style?.color }}>{fmtDDMMMYYYY(lot.expDate)}</td>
                <td style={{ padding: '8px 16px', fontFamily: 'var(--font-mono)', color: style?.color }}>{lot.weeks < 0 ? 'EXPIRED' : lot.weeks.toFixed(1)}</td>
                <td style={{ padding: '8px 16px', fontFamily: 'var(--font-mono)' }}>{lot.qty} {lot.uom}</td>
              </tr>
            )
          })}
          {lots.length === 0 ? (
            <tr><td colSpan={4} style={{ padding: 20, textAlign: 'center', color: 'var(--text-subtle)' }}>Not in the Main Store Stock Report.</td></tr>
          ) : (
            <tr>
              <td colSpan={3} style={{ padding: '8px 16px', fontWeight: 700, textAlign: 'right' }}>Total ({lots.length} {lots.length === 1 ? 'lot' : 'lots'})</td>
              <td style={{ padding: '8px 16px', fontFamily: 'var(--font-mono)', fontWeight: 700 }}>{total} {lots[0].uom}</td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  )
}

export default function ItemEnquiry({ items, report, initialQuery }) {
  const [q, setQ]             = useState('')
  const [days, setDays]       = useState('')
  const [dataVersion, setDataVersion] = useState(0)
  const [mainStore, setMainStore] = useState(getMainStoreLocators)

  useEffect(() => {
    if (initialQuery && typeof initialQuery.text === 'string') {
      setQ(initialQuery.text)
    }
  }, [initialQuery])

  useEffect(() => {
    const reload = () => {
      setMainStore(getMainStoreLocators())
      setDataVersion(v => v + 1)
    }
    window.addEventListener('sml:data-refreshed', reload)
    window.addEventListener('sml:main-store-locators', reload)
    return () => {
      window.removeEventListener('sml:data-refreshed', reload)
      window.removeEventListener('sml:main-store-locators', reload)
    }
  }, [])

  const drugs = useMemo(() => getDrugs(), [dataVersion])
  const gtinMap = useMemo(() => {
    const map = {}
    const raw = getGtinMap()
    Object.entries(raw).forEach(([gtin, item]) => {
      const code = (item || '').toString().toUpperCase()
      if (!map[code]) map[code] = gtin
    })
    return map
  }, [dataVersion])

  const ref40 = fmtDDMMMYYYY(addDaysISO(280))
  const ref26 = fmtDDMMMYYYY(addDaysISO(182))

  const daysNum = parseInt(days, 10)
  const daysValid = Number.isFinite(daysNum) && daysNum > 0
  const calcDate = daysValid ? fmtDDMMMYYYY(addDaysISO(daysNum)) : ''
  const calcWeeks = daysValid ? (daysNum / 7).toFixed(2) : ''

  const drugCodes = useMemo(() => new Set(drugs.map(d => d.itemCode.toUpperCase())), [drugs])
  const barcodeMethod = getSettings().barcodeMethod || 'gs1'

  const filtered = useMemo(() => {
    const v = q.trim().toUpperCase()
    if (!v) return drugs
    const scan = classifyScannedInput(q, barcodeMethod)
    if (scan.kind === 'gtin') {
      const r = resolveScannedGtin(scan, { isItemCode: code => drugCodes.has(code), allowLastSix: false })
      if (r.source === 'internal-gtin') return drugs.filter(d => d.itemCode.toUpperCase() === r.itemCode)
    }
    return drugs.filter(d =>
      d.itemCode.toUpperCase().includes(v) ||
      (d.name || '').toUpperCase().includes(v) ||
      (gtinMap[d.itemCode.toUpperCase()] || '').includes(v)
    )
  }, [q, drugs, gtinMap, drugCodes, barcodeMethod])

  const { rows: pageRows, pager } = usePaged(filtered, q)
  const exact = filtered.find(d => d.itemCode.toUpperCase() === q.trim().toUpperCase())
  const picked = exact || (filtered.length === 1 && q.trim() ? filtered[0] : null)

  return (
    <div>
      <div
        className="ds-card"
        style={{
          padding: '12px 16px', marginBottom: 12, display: 'flex',
          gap: 24, flexWrap: 'wrap', alignItems: 'center', fontSize: 13, fontVariantNumeric: 'tabular-nums',
        }}
      >
        <div style={{ display: 'flex', gap: 16, alignItems: 'center', flexWrap: 'wrap' }}>
          <span style={{ color: 'var(--text-subtle)', fontWeight: 600 }}>Reference dates:</span>
          <span><b>40 weeks:</b> <code style={{ fontFamily: 'var(--font-mono)' }}>{ref40}</code></span>
          <span style={{ color: 'var(--text-subtle)' }}>·</span>
          <span><b>26 weeks:</b> <code style={{ fontFamily: 'var(--font-mono)' }}>{ref26}</code></span>
        </div>
        <div style={{ flex: 1 }} />
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <label htmlFor="day-calc" style={{ fontWeight: 600 }}>Days:</label>
          <input
            id="day-calc"
            className="form-input"
            type="number"
            min="1"
            step="1"
            value={days}
            onChange={e => setDays(e.target.value.replace(/[^0-9]/g, ''))}
            placeholder="e.g. 100"
            style={{ width: 96, padding: '5px 8px', fontFamily: 'var(--font-mono)', fontSize: 13 }}
          />
          {daysValid && (
            <span style={{ color: 'var(--text)' }}>
              → <code style={{ fontFamily: 'var(--font-mono)' }}>{calcDate}</code>
              <span style={{ color: 'var(--text-subtle)', marginLeft: 6 }}>({calcWeeks} weeks)</span>
            </span>
          )}
        </div>
      </div>

      <div className="ds-card" style={{ padding: '16px 18px' }}>
        <div style={{ position: 'relative' }}>
          <div style={{ position: 'absolute', left: 16, top: 16, color: 'var(--text-subtle)', pointerEvents: 'none' }}>
            <Icon name="search" size={18} />
          </div>
          <input
            autoFocus
            className="enquiry-search-input"
            value={q}
            onChange={e => setQ(e.target.value)}
            placeholder="Search drug name, item code, or GTIN…"
          />
        </div>
        <div style={{ display: 'flex', gap: 14, marginTop: 12, fontSize: 12, color: 'var(--text-subtle)' }}>
          <span>{filtered.length} of {drugs.length} drugs</span>
          <span>·</span>
          <span>Type a full item code to see every lot</span>
          <span>·</span>
          <span>Read-only — for printing, use <b style={{ color: 'var(--text-muted)' }}>Small Label Print</b></span>
        </div>
      </div>

      {picked && <ItemDetail drug={picked} report={report} mainStore={mainStore} />}

      <div className="ds-card" style={{ marginTop: 16, padding: 0, overflow: 'hidden' }}>
        <table className="data-table">
          <thead>
            <tr>
              <th style={{ padding: '12px 16px' }}>Item code</th>
              <th style={{ padding: '12px 16px' }}>Drug name</th>
              <th style={{ padding: '12px 16px' }}>Locations</th>
              <th style={{ padding: '12px 16px' }}>Longest Exp</th>
              <th style={{ padding: '12px 16px' }}>Exp after opening</th>
            </tr>
          </thead>
          <tbody>
            {pageRows.map((d, i) => {
              const code = d.itemCode.toUpperCase()
              const days = getExpAfterOpenDays(code)
              const item = items.get(code) || null
              const longestLot = item?.longest || null
              const itemStatus = item ? STATUS_STYLE[item.status] : null
              const rowStyle = itemStatus ? { background: itemStatus.background } : undefined
              return (
                <tr key={`${code}-${i}`} style={rowStyle}>
                  <td style={{ padding: '12px 16px', fontFamily: 'var(--font-mono)', fontWeight: 600 }}>{d.itemCode}</td>
                  <td style={{ padding: '12px 16px' }}>{d.name}</td>
                  <td style={{ padding: '12px 16px' }}>
                    <Locations locations={itemLocations(code, mainStore)} />
                  </td>
                  <td style={{ padding: '12px 16px', fontFamily: 'var(--font-mono)', fontSize: 12 }}>
                    {longestLot ? (
                      <span>
                        {itemStatus && (
                          <span title={`Earliest lot ${item.earliest.lot} expires ${fmtDDMMMYYYY(item.earliest.expDate)}`} style={{ color: itemStatus.color, marginRight: 5, display: 'inline-flex', verticalAlign: 'text-bottom' }}>
                            <Icon name="alert-triangle" size={13} />
                          </span>
                        )}
                        <b>{fmtDDMMMYYYY(longestLot.expDate)}</b>
                        {item.lotCount > 1 && (
                          <span style={{ marginLeft: 6, fontSize: 11, color: itemStatus?.color || 'var(--text-subtle)' }}>+{item.lotCount - 1} lots</span>
                        )}
                        <div style={{ fontSize: 10, color: 'var(--text-subtle)', marginTop: 2 }}>
                          {longestLot.lot ? `lot ${longestLot.lot} · ` : ''}{longestLot.qty} {longestLot.uom}
                        </div>
                      </span>
                    ) : '—'}
                  </td>
                  <td style={{ padding: '12px 16px', fontFamily: 'var(--font-mono)' }}>{days ? `${days} d` : '—'}</td>
                </tr>
              )
            })}
            {filtered.length === 0 && (
              <tr><td colSpan={5} style={{ padding: 40, textAlign: 'center', color: 'var(--text-subtle)' }}>
                {drugs.length === 0
                  ? 'No drugs loaded. Import drug data in Maintenance.'
                  : `No drugs match "${q}"`}
              </td></tr>
            )}
          </tbody>
        </table>
        <Pager pager={pager} unit="drugs" />
      </div>
    </div>
  )
}
