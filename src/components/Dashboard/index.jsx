import React, { useEffect, useMemo, useRef, useState } from 'react'
import { open } from '@tauri-apps/plugin-dialog'
import {
  getDataPaths, getPrintedExpiryLists, getStockHistory, getStockReport,
  savePrintedExpiryList, saveStockSnapshot,
} from '../../utils/storage'
import { refreshSource } from '../../utils/dataLoader'
import { isTauri } from '../../utils/tauriStorage'
import { itemsExpiringWithin, NEAR_EXPIRY_WEEKS, SHORT_EXPIRY_WEEKS, summariseItems } from '../../utils/stockReport'
import {
  buildExpiryReportHTML, compareLists, fmtDateTime, listFromSnapshot, removedReasonText, stockSnapshot,
} from '../../utils/expiryList'
import Icon from '../Icon'
import Pager, { usePaged } from '../Pager'
import ItemEnquiry from './ItemEnquiry'
import ExpiryFilter from './ExpiryFilter'
import { fmtDDMMMYYYY, STATUS_STYLE, todayISO } from './expiryUi'

const CARD_RANGES = [
  { weeks: SHORT_EXPIRY_WEEKS, status: 'short' },
  { weeks: NEAR_EXPIRY_WEEKS, status: 'near' },
]

const toggleStyle = active => ({
  padding: '4px 10px', fontSize: 12, fontWeight: 600, borderRadius: 6, cursor: 'pointer',
  border: '1px solid var(--border)',
  background: active ? 'var(--text)' : 'transparent',
  color: active ? 'var(--surface, #fff)' : 'var(--text-muted)',
})

function printHtml(html) {
  const iframe = document.createElement('iframe')
  iframe.style.cssText = 'position:fixed;left:-9999px;top:-9999px;width:210mm;height:297mm;border:none;'
  iframe.srcdoc = html
  iframe.onload = () => {
    iframe.contentWindow.focus()
    iframe.contentWindow.print()
    setTimeout(() => iframe.remove(), 1000)
  }
  document.body.appendChild(iframe)
}

function compareBases(weeks, report, printedLists) {
  const printed = printedLists[weeks]
  const bases = []
  if (printed) {
    bases.push({ key: 'printed', label: `the list printed ${fmtDateTime(printed.printedAt)}`, list: printed.items })
  }
  for (const snapshot of getStockHistory().slice().reverse()) {
    if (snapshot.reportDate >= report.reportDate) continue
    bases.push({ key: snapshot.reportDate, label: `the Stock Report of ${fmtDDMMMYYYY(snapshot.reportDate)}`, list: listFromSnapshot(snapshot, weeks) })
  }
  return bases
}

function ExpiryCard({ items, report, onPick }) {
  const [weeks, setWeeks] = useState(SHORT_EXPIRY_WEEKS)
  const [sortBy, setSortBy] = useState('expiry')
  const [baseKey, setBaseKey] = useState('')
  const [printedLists, setPrintedLists] = useState(getPrintedExpiryLists)
  const shown = useMemo(() => itemsExpiringWithin(items, weeks, sortBy), [items, weeks, sortBy])
  const border = STATUS_STYLE[CARD_RANGES.find(r => r.weeks === weeks).status].color

  const bases = useMemo(() => compareBases(weeks, report, printedLists), [weeks, report, printedLists])
  const base = bases.find(b => b.key === baseKey) || bases[0] || null
  const comparison = useMemo(() => (base ? compareLists(base.list, shown, items) : null), [base, shown, items])
  const added = new Set(comparison ? comparison.added.map(i => i.itemCode) : [])
  const { rows: pageRows, pager } = usePaged(shown, `${weeks}|${sortBy}`)

  function print() {
    const printedAt = new Date().toISOString()
    printHtml(buildExpiryReportHTML({
      reportDateText: report.reportDateText, weeks, sortBy, list: shown, comparison, base, printedAt,
    }))
    savePrintedExpiryList(weeks, {
      printedAt, reportDate: report.reportDate,
      items: shown.map(({ itemCode, name }) => ({ itemCode, name })),
    })
    setBaseKey('')
    setPrintedLists(getPrintedExpiryLists())
  }
  return (
    <div className="ds-card" style={{ padding: 0, overflow: 'hidden', marginBottom: 16, borderTop: `4px solid ${border}` }}>
      <div style={{ padding: '10px 14px', display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        {CARD_RANGES.map(r => (
          <button key={r.weeks} type="button" style={toggleStyle(weeks === r.weeks)} onClick={() => setWeeks(r.weeks)}>
            Under {r.weeks} weeks
          </button>
        ))}
        <span style={{ color: 'var(--text-subtle)', fontSize: 12, marginLeft: 4 }}>{shown.length} items</span>
        <span style={{ marginLeft: 'auto', fontSize: 12, color: 'var(--text-muted)' }}>Sort by</span>
        {[['expiry', 'Expiry'], ['name', 'Name']].map(([value, label]) => (
          <button key={value} type="button" style={toggleStyle(sortBy === value)} onClick={() => setSortBy(value)}>
            {label}
          </button>
        ))}
        <button type="button" className="btn btn-primary btn-sm" style={{ marginLeft: 8 }} onClick={print} disabled={shown.length === 0}>
          <Icon name="printer" size={14} /> Print report
        </button>
      </div>
      <div style={{ borderTop: '1px solid var(--border)' }}>
        {shown.length === 0 && (
          <div style={{ padding: 14, color: 'var(--text-subtle)', fontSize: 13 }}>None</div>
        )}
        {pageRows.map(item => {
          const style = STATUS_STYLE[item.status]
          return (
            <button
              key={item.itemCode}
              type="button"
              onClick={() => onPick(item.itemCode)}
              title="Show this item's lots"
              style={{
                display: 'flex', gap: 10, width: '100%', textAlign: 'left',
                padding: '6px 14px', border: 'none', borderBottom: '1px solid var(--border-soft)',
                background: style.background, cursor: 'pointer', fontSize: 13, color: 'var(--text)',
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 700, color: style.color, minWidth: 64 }}>{item.itemCode}</span>
              <span>{item.name}</span>
              <span style={{ marginLeft: 'auto', display: 'flex', gap: 8, fontWeight: 700 }}>
                {added.has(item.itemCode) && <span style={{ color: 'var(--primary-800)' }}>NEW</span>}
                {item.weeks < 0 && <span style={{ color: style.color }}>EXPIRED</span>}
              </span>
            </button>
          )
        })}
        <Pager pager={pager} unit="items" />
      </div>
      <div style={{ padding: '8px 14px', borderTop: '1px solid var(--border)', fontSize: 12, display: 'flex', flexDirection: 'column', gap: 6 }}>
        {base ? (
          <>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span style={{ color: 'var(--text-muted)' }}>Compare with</span>
              <select value={base.key} onChange={e => setBaseKey(e.target.value)} style={{ fontSize: 12, padding: '2px 6px', borderRadius: 6, border: '1px solid var(--border)', background: 'var(--surface)' }}>
                {bases.map(b => <option key={b.key} value={b.key}>{b.label}</option>)}
              </select>
              <span><b>{comparison.removed.length}</b> removed · <b>{comparison.added.length}</b> new</span>
            </div>
            {comparison.removed.length > 0 && (
              <details>
                <summary style={{ cursor: 'pointer', color: 'var(--text-muted)' }}>Removed from the list</summary>
                {comparison.removed.map(r => (
                  <div key={r.itemCode} style={{ display: 'flex', gap: 10, padding: '2px 0' }}>
                    <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 700, minWidth: 64 }}>{r.itemCode}</span>
                    <span>{r.name}</span>
                    <span style={{ marginLeft: 'auto', color: 'var(--text-muted)' }}>{removedReasonText(r)}</span>
                  </div>
                ))}
              </details>
            )}
          </>
        ) : (
          <span style={{ color: 'var(--text-subtle)' }}>No earlier list to compare with yet — print this list, or import another day's Stock Report.</span>
        )}
      </div>
    </div>
  )
}

export default function Dashboard({ initialQuery }) {
  const [version, setVersion] = useState(0)
  const [tab, setTab] = useState('enquiry')
  const [filterItem, setFilterItem] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const filterRef = useRef(null)

  const report = useMemo(() => getStockReport(), [version])
  const today = todayISO()
  const items = useMemo(() => summariseItems(report.lots, today), [report, today])

  useEffect(() => {
    if (initialQuery && typeof initialQuery.text === 'string') {
      setTab('enquiry')
    }
  }, [initialQuery])

  useEffect(() => {
    const onRefresh = (e) => {
      if (e.detail?.key === 'stockReport') setVersion(v => v + 1)
    }
    window.addEventListener('sml:data-refreshed', onRefresh)
    return () => window.removeEventListener('sml:data-refreshed', onRefresh)
  }, [])

  useEffect(() => {
    if (report.reportDate && !getStockHistory().some(s => s.reportDate === report.reportDate)) {
      saveStockSnapshot(stockSnapshot(summariseItems(report.lots, report.reportDate), report.reportDate))
    }
  }, [report])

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
    requestAnimationFrame(() => filterRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
  }

  const loaded = report.lots.length > 0
  const isOld = loaded && report.reportDate !== today

  return (
    <div>
      <div className="ds-card" style={{ padding: '10px 16px', marginBottom: 12, display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', fontSize: 13 }}>
        <span style={{ fontWeight: 600 }}>Stock Report</span>
        <span style={{ color: 'var(--text-subtle)', fontVariantNumeric: 'tabular-nums' }} title={report.file || ''}>
          {loaded ? `${report.reportDateText} · ${report.lots.length} lots` : 'not imported'}
        </span>
        <div style={{ flex: 1 }} />
        {isTauri() && (
          <>
            <button type="button" className="btn btn-ghost btn-sm" onClick={importFile} disabled={busy}>Import file…</button>
            <button
              type="button" className="btn btn-ghost btn-sm" title="Refresh from Settings → Data Sources"
              aria-label="Refresh Stock Report"
              onClick={refresh} disabled={busy}
              style={{ display: 'flex', alignItems: 'center', padding: '6px 10px' }}
            >
              <Icon name="refresh-cw" size={16} style={busy ? { animation: 'spin 0.9s linear infinite' } : undefined} />
            </button>
          </>
        )}
      </div>

      {isOld && (
        <div className="notice notice-warning" style={{ marginBottom: 12, fontWeight: 600 }}>
          <Icon name="alert-triangle" size={15} />
          <span>Stock Report from {fmtDDMMMYYYY(report.reportDate)} — refresh for today's stock.</span>
        </div>
      )}

      {message && (
        <div
          className={`notice ${message.startsWith('✓') ? 'notice-success' : 'notice-danger'}`}
          style={{ marginBottom: 12, fontSize: 12, fontFamily: 'var(--font-mono)' }}
        >
          {message}
        </div>
      )}

      <div className="tabs mb-12" style={{ display: 'inline-flex', width: 'auto' }}>
        {[['enquiry', 'Item Enquiry'], ['short', 'Short Exp item (Main Store)']].map(([id, label]) => (
          <button key={id} type="button" className={`tab-btn ${tab === id ? 'active' : ''}`} style={{ whiteSpace: 'nowrap' }} onClick={() => setTab(id)}>{label}</button>
        ))}
      </div>

      {tab === 'enquiry' ? <ItemEnquiry items={items} report={report} initialQuery={initialQuery} /> : (
        <>
          {loaded
            ? <ExpiryCard items={items} report={report} onPick={pickItem} />
            : <div className="ds-card" style={{ padding: 16, marginBottom: 16, color: 'var(--text-subtle)' }}>No Stock Report imported yet.</div>}
          <h3 ref={filterRef} style={{ margin: '4px 0 10px', fontSize: 15, scrollMarginTop: 16 }}>Expiry Filter</h3>
          <ExpiryFilter lots={report.lots} today={today} itemCode={filterItem} onClearItem={() => setFilterItem('')} />
        </>
      )}
    </div>
  )
}
