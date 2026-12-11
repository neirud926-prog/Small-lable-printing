import React, { useMemo, useState } from 'react'
import { expiryStatus, lotsInWeekRange, NEAR_EXPIRY_WEEKS } from '../../utils/stockReport'
import Pager, { usePaged } from '../Pager'
import { fmtDDMMMYYYY, STATUS_STYLE } from './expiryUi'

const weeksOrNull = text => (text.trim() === '' ? null : Number(text))

const inputStyle = {
  width: 80, padding: '6px 8px', fontFamily: 'var(--font-mono)', fontSize: 13,
}

export default function ExpiryFilter({ lots, today, itemCode, onClearItem }) {
  const [minWeeks, setMinWeeks] = useState('0')
  const [maxWeeks, setMaxWeeks] = useState(String(NEAR_EXPIRY_WEEKS))
  const [query, setQuery] = useState('')

  const rows = useMemo(() => {
    const pickedItemIgnoresWeekRange = itemCode
      ? { itemCode }
      : { minWeeks: weeksOrNull(minWeeks), maxWeeks: weeksOrNull(maxWeeks), query }
    return lotsInWeekRange(lots, today, pickedItemIgnoresWeekRange)
  }, [lots, today, itemCode, minWeeks, maxWeeks, query])
  const { rows: pageRows, pager } = usePaged(rows, `${itemCode}|${minWeeks}|${maxWeeks}|${query}`)

  return (
    <div>
      <div className="ds-card" style={{ padding: '12px 16px', marginBottom: 12, display: 'flex', gap: 16, alignItems: 'center', flexWrap: 'wrap', fontSize: 13 }}>
        {itemCode ? (
          <>
            <span>Lots of <b style={{ fontFamily: 'var(--font-mono)' }}>{itemCode}</b></span>
            <button type="button" className="btn btn-ghost btn-sm" onClick={onClearItem}>Show all items</button>
          </>
        ) : (
          <>
            <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 600 }}>
              From
              <input className="form-input" type="number" min="0" value={minWeeks} onChange={e => setMinWeeks(e.target.value)} style={inputStyle} />
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 600 }}>
              to under
              <input className="form-input" type="number" min="0" value={maxWeeks} onChange={e => setMaxWeeks(e.target.value)} style={inputStyle} />
              weeks
            </label>
            <input
              className="form-input"
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder="Search item code or name…"
              style={{ ...inputStyle, width: 240, fontFamily: 'var(--font)' }}
            />
          </>
        )}
        <span style={{ marginLeft: 'auto', color: 'var(--text-subtle)' }}>{rows.length} lots</span>
      </div>

      <div className="ds-card" style={{ padding: 0, overflow: 'hidden' }}>
        <table className="data-table">
          <thead>
            <tr>
              {['Item code', 'Item name', 'Lot', 'Expiry', 'Weeks left', 'Qty'].map(h => (
                <th key={h} style={{ padding: '12px 16px' }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {pageRows.map((lot, i) => {
              const style = STATUS_STYLE[expiryStatus(lot.weeks)]
              return (
                <tr key={`${lot.itemCode}-${lot.lot}-${i}`} style={style ? { background: style.background } : undefined}>
                  <td style={{ padding: '10px 16px', fontFamily: 'var(--font-mono)', fontWeight: 600 }}>{lot.itemCode}</td>
                  <td style={{ padding: '10px 16px' }}>{lot.name}</td>
                  <td style={{ padding: '10px 16px', fontFamily: 'var(--font-mono)' }}>{lot.lot}</td>
                  <td style={{ padding: '10px 16px', fontFamily: 'var(--font-mono)', fontWeight: 700, color: style?.color }}>{fmtDDMMMYYYY(lot.expDate)}</td>
                  <td style={{ padding: '10px 16px', fontFamily: 'var(--font-mono)', color: style?.color }}>
                    {lot.weeks < 0 ? 'EXPIRED' : lot.weeks.toFixed(1)}
                  </td>
                  <td style={{ padding: '10px 16px', fontFamily: 'var(--font-mono)' }}>{lot.qty} {lot.uom}</td>
                </tr>
              )
            })}
            {rows.length === 0 && (
              <tr><td colSpan={6} style={{ padding: 40, textAlign: 'center', color: 'var(--text-subtle)' }}>
                {lots.length === 0 ? 'No Stock Report imported.' : 'No lots in this range.'}
              </td></tr>
            )}
          </tbody>
        </table>
        <Pager pager={pager} unit="lots" />
      </div>
    </div>
  )
}
