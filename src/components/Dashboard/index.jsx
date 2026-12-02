import React, { useMemo, useState } from 'react'
import { open } from '@tauri-apps/plugin-dialog'
import { getDataPaths, getStockReport } from '../../utils/storage'
import { refreshSource } from '../../utils/dataLoader'
import { isTauri } from '../../utils/tauriStorage'
import { itemsWithStatus, summariseItems } from '../../utils/stockReport'
import Icon from '../Icon'
import ItemEnquiry from './ItemEnquiry'
import ExpiryFilter from './ExpiryFilter'
import { fmtDDMMMYYYY, STATUS_STYLE, todayISO } from './expiryUi'

function ExpiryCard({ status, items, onPick }) {
  const style = STATUS_STYLE[status]
  return (
    <div className="ds-card" style={{ flex: 1, minWidth: 280, padding: 0, overflow: 'hidden', borderTop: `4px solid ${style.color}` }}>
      <div style={{ padding: '10px 14px', display: 'flex', alignItems: 'baseline', gap: 8 }}>
        <span style={{ fontWeight: 700, color: style.color }}>{style.label}</span>
        <span style={{ color: 'var(--text-subtle)', fontSize: 12 }}>{items.length} items</span>
      </div>
      <div style={{ maxHeight: 260, overflowY: 'auto', borderTop: '1px solid var(--border)' }}>
        {items.length === 0 && (
          <div style={{ padding: 14, color: 'var(--text-subtle)', fontSize: 13 }}>None</div>
        )}
        {items.map(item => (
          <button
            key={item.itemCode}
            type="button"
            onClick={() => onPick(item.itemCode)}
            title="Show this item's lots"
            style={{
              display: 'flex', gap: 10, width: '100%', textAlign: 'left',
              padding: '6px 14px', border: 'none', borderBottom: '1px solid var(--border)',
              background: style.background, cursor: 'pointer', fontSize: 13, color: 'var(--text)',
            }}
          >
            <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 700, color: style.color, minWidth: 64 }}>{item.itemCode}</span>
            <span>{item.name}</span>
            {item.weeks < 0 && <span style={{ marginLeft: 'auto', fontWeight: 700, color: style.color }}>EXPIRED</span>}
          </button>
        ))}
      </div>
    </div>
  )
}

export default function Dashboard() {
  const [version, setVersion] = useState(0)
  const [tab, setTab] = useState('enquiry')
  const [filterItem, setFilterItem] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')

  const report = useMemo(() => getStockReport(), [version])
  const today = todayISO()
  const items = useMemo(() => summariseItems(report.lots, today), [report, today])
  const shortItems = useMemo(() => itemsWithStatus(items, 'short'), [items])
  const nearItems = useMemo(() => itemsWithStatus(items, 'near'), [items])

  async function load(path) {
    setBusy(true)
    setMessage('')
    const r = await refreshSource('stockReport', path)
    setBusy(false)
    if (r.loaded) {
      setVersion(v => v + 1)
      setMessage(`✓ ${r.count} lots imported (report ${fmtDDMMMYYYY(r.reportDate)})`)
      setTimeout(() => setMessage(''), 5000)
    } else {
      setMessage(`✗ ${r.reason}`)
    }
  }

  async function importFile() {
    const file = await open({
      multiple: false,
      filters: [{ name: 'Stock Report', extensions: ['ps', 'ps1', 'csv', 'txt'] }],
    })
    if (file) load(file)
  }

  function refresh() {
    const path = getDataPaths().stockReport
    if (!path) { setMessage('✗ Set the Stock Report folder or file in Settings → Data Sources.'); return }
    load(path)
  }

  function pickItem(itemCode) {
    setFilterItem(itemCode)
    setTab('filter')
  }

  const loaded = report.lots.length > 0
  const isOld = loaded && report.reportDate !== today

  return (
    <div>
      <div className="ds-card" style={{ padding: '10px 16px', marginBottom: 12, display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', fontSize: 13 }}>
        <span style={{ fontWeight: 600 }}>Stock Report</span>
        <span style={{ color: 'var(--text-subtle)' }} title={report.file || ''}>
          {loaded ? `${report.reportDateText} · ${report.lots.length} lots` : 'not imported'}
        </span>
        <div style={{ flex: 1 }} />
        {isTauri() && (
          <>
            <button type="button" className="btn btn-ghost btn-sm" onClick={importFile} disabled={busy}>Import file…</button>
            <button
              type="button" className="btn btn-ghost btn-sm" title="Refresh from Settings → Data Sources"
              onClick={refresh} disabled={busy}
              style={{ display: 'flex', alignItems: 'center', padding: '6px 10px' }}
            >
              <Icon name="refresh-cw" size={16} style={busy ? { animation: 'spin 0.9s linear infinite' } : undefined} />
            </button>
          </>
        )}
      </div>

      {isOld && (
        <div style={{
          padding: '8px 12px', marginBottom: 12, borderRadius: 8, fontSize: 13, fontWeight: 600,
          background: '#fef9c3', border: '1px solid #fde68a', color: '#854d0e',
        }}>
          ⚠ Stock Report from {fmtDDMMMYYYY(report.reportDate)} — refresh for today's stock.
        </div>
      )}

      {message && (
        <div style={{
          padding: '8px 12px', marginBottom: 12, borderRadius: 8, fontSize: 12, fontFamily: 'var(--font-mono)',
          background: message.startsWith('✓') ? 'var(--success-bg, #ecfdf5)' : 'var(--danger-bg, #fef2f2)',
          color: message.startsWith('✓') ? 'var(--success)' : 'var(--danger)',
          border: `1px solid ${message.startsWith('✓') ? 'var(--success)' : 'var(--danger)'}`,
        }}>
          {message}
        </div>
      )}

      {loaded && (
        <div style={{ display: 'flex', gap: 12, marginBottom: 16, flexWrap: 'wrap' }}>
          <ExpiryCard status="short" items={shortItems} onPick={pickItem} />
          <ExpiryCard status="near" items={nearItems} onPick={pickItem} />
        </div>
      )}

      <div className="tabs mb-12" style={{ display: 'inline-flex', width: 'auto' }}>
        <button type="button" className={`tab-btn ${tab === 'enquiry' ? 'active' : ''}`} style={{ whiteSpace: 'nowrap' }} onClick={() => setTab('enquiry')}>Item Enquiry</button>
        <button type="button" className={`tab-btn ${tab === 'filter' ? 'active' : ''}`} style={{ whiteSpace: 'nowrap' }} onClick={() => setTab('filter')}>Expiry Filter</button>
      </div>

      {tab === 'enquiry'
        ? <ItemEnquiry items={items} />
        : <ExpiryFilter lots={report.lots} today={today} itemCode={filterItem} onClearItem={() => setFilterItem('')} />}
    </div>
  )
}
