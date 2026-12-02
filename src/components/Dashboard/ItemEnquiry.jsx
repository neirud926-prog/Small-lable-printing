import React, { useMemo, useState } from 'react'
import { getDrugs, getItemLocation, getGtinMap, getExpAfterOpenDays, getSettings } from '../../utils/storage'
import { classifyScannedInput, resolveScannedGtin } from '../../utils/barcodeDecoder'
import Icon from '../Icon'
import { addDaysISO, fmtDDMMMYYYY, STATUS_STYLE } from './expiryUi'

// `items`: summariseItems() of the Stock Report, keyed by item code.
export default function ItemEnquiry({ items }) {
  const [q, setQ]             = useState('')
  const [days, setDays]       = useState('')

  const drugs = useMemo(() => getDrugs(), [])
  const gtinMap = useMemo(() => {
    const map = {}
    const raw = getGtinMap()
    Object.entries(raw).forEach(([gtin, item]) => {
      const code = (item || '').toString().toUpperCase()
      if (!map[code]) map[code] = gtin
    })
    return map
  }, [])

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
    if (!v) return drugs.slice(0, 200)
    // A scanned Internal GTIN (Tiny 2D Code Print ADR-0002) names its item directly — show just
    // that item. Anything else searches as before.
    const scan = classifyScannedInput(q, barcodeMethod)
    if (scan.kind === 'gtin') {
      const r = resolveScannedGtin(scan, { isItemCode: code => drugCodes.has(code), allowLastSix: false })
      if (r.source === 'internal-gtin') return drugs.filter(d => d.itemCode.toUpperCase() === r.itemCode)
    }
    return drugs.filter(d =>
      d.itemCode.toUpperCase().includes(v) ||
      (d.name || '').toUpperCase().includes(v) ||
      (gtinMap[d.itemCode.toUpperCase()] || '').includes(v)
    ).slice(0, 200)
  }, [q, drugs, gtinMap, drugCodes, barcodeMethod])

  return (
    <div>
      {/* Reference-dates + day-calculator widget */}
      <div
        className="ds-card"
        style={{
          padding: '12px 16px', marginBottom: 12, display: 'flex',
          gap: 24, flexWrap: 'wrap', alignItems: 'center', fontSize: 13,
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
            type="number"
            min="1"
            step="1"
            value={days}
            onChange={e => setDays(e.target.value.replace(/[^0-9]/g, ''))}
            placeholder="e.g. 100"
            style={{
              width: 90, padding: '4px 8px', border: '1px solid var(--border)',
              borderRadius: 6, fontFamily: 'var(--font-mono)', fontSize: 13,
            }}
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
          <div style={{ position: 'absolute', left: 16, top: 18, color: 'var(--text-subtle)' }}>
            <Icon name="search" size={20} />
          </div>
          <input
            autoFocus
            value={q}
            onChange={e => setQ(e.target.value)}
            placeholder="Search drug name, item code, or GTIN…"
            style={{
              width: '100%', boxSizing: 'border-box',
              padding: '16px 16px 16px 48px',
              border: '1px solid var(--border)', borderRadius: 12,
              font: '500 16px var(--font)', outline: 'none',
              background: 'var(--surface2)', color: 'var(--text)',
            }}
          />
        </div>
        <div style={{ display: 'flex', gap: 14, marginTop: 14, fontSize: 12, color: 'var(--text-subtle)' }}>
          <span>{filtered.length} of {drugs.length} drugs</span>
          <span>·</span>
          <span>Read-only — for printing, use <b style={{ color: 'var(--text-muted)' }}>Small Label Print</b></span>
        </div>
      </div>

      <div className="ds-card" style={{ marginTop: 16, padding: 0, overflow: 'hidden' }}>
        <table className="data-table">
          <thead>
            <tr>
              <th style={{ padding: '12px 16px' }}>Item code</th>
              <th style={{ padding: '12px 16px' }}>Drug name</th>
              <th style={{ padding: '12px 16px' }}>Location</th>
              <th style={{ padding: '12px 16px' }}>Longest Exp</th>
              <th style={{ padding: '12px 16px' }}>Exp after opening</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((d, i) => {
              const code = d.itemCode.toUpperCase()
              const loc  = getItemLocation(code) || '—'
              const days = getExpAfterOpenDays(code)
              const item = items.get(code) || null
              const s    = item?.longest || null
              // Coloured by the earliest Lot, like the cards; the date shown is the longest Lot.
              const status = item ? STATUS_STYLE[item.status] : null
              const rowStyle = status ? { background: status.background } : undefined
              return (
                <tr key={`${code}-${i}`} style={rowStyle}>
                  <td style={{ padding: '12px 16px', fontFamily: 'var(--font-mono)', fontWeight: 600 }}>{d.itemCode}</td>
                  <td style={{ padding: '12px 16px' }}>{d.name}</td>
                  <td style={{ padding: '12px 16px' }}>
                    <span style={{
                      display: 'inline-flex', padding: '2px 8px', borderRadius: 99,
                      font: '600 11px var(--font-mono)',
                      background: loc === '—' ? 'var(--neutral-100)' : 'var(--primary-50)',
                      color:      loc === '—' ? 'var(--text-subtle)' : 'var(--primary-800)',
                    }}>{loc}</span>
                  </td>
                  <td style={{ padding: '12px 16px', fontFamily: 'var(--font-mono)', fontSize: 12 }}>
                    {s ? (
                      <span>
                        {status && (
                          <span title={`Earliest lot ${item.earliest.lot} expires ${fmtDDMMMYYYY(item.earliest.expDate)}`} style={{ color: status.color, marginRight: 4 }}>⚠</span>
                        )}
                        <b>{fmtDDMMMYYYY(s.expDate)}</b>
                        {item.lotCount > 1 && (
                          <span style={{ marginLeft: 6, fontSize: 11, color: status?.color || 'var(--text-subtle)' }}>+{item.lotCount - 1} lots</span>
                        )}
                        <div style={{ fontSize: 10, color: 'var(--text-subtle)', marginTop: 2 }}>
                          {s.lot ? `lot ${s.lot} · ` : ''}{s.qty} {s.uom}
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
      </div>
    </div>
  )
}
