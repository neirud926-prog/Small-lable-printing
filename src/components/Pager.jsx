import React, { useEffect, useState } from 'react'

const PAGE_SIZES = [10, 25, 50, 100]
export const DEFAULT_PAGE_SIZE = 10

/** One page of `rows`; goes back to page 1 whenever `resetKey` or the page size changes. */
export function usePaged(rows, resetKey) {
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE)
  const [page, setPage] = useState(1)
  useEffect(() => setPage(1), [resetKey, pageSize])

  const pageCount = Math.max(1, Math.ceil(rows.length / pageSize))
  const current = Math.min(page, pageCount)
  const start = (current - 1) * pageSize
  return {
    rows: rows.slice(start, start + pageSize),
    pager: { total: rows.length, start, shown: Math.min(pageSize, rows.length - start), page: current, pageCount, pageSize, setPage, setPageSize },
  }
}

const btn = disabled => ({
  padding: '3px 9px', fontSize: 12, borderRadius: 6, border: '1px solid var(--border)',
  background: 'transparent', color: disabled ? 'var(--text-subtle)' : 'var(--text)', cursor: disabled ? 'default' : 'pointer',
})

export default function Pager({ pager, unit = 'rows' }) {
  const { total, start, shown, page, pageCount, pageSize, setPage, setPageSize } = pager
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 14px', fontSize: 12, color: 'var(--text-muted)', flexWrap: 'wrap' }}>
      <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        Show
        <select value={pageSize} onChange={e => setPageSize(Number(e.target.value))} style={{ fontSize: 12, padding: '2px 4px' }}>
          {PAGE_SIZES.map(n => <option key={n} value={n}>{n}</option>)}
        </select>
        per page
      </label>
      <span style={{ marginLeft: 'auto' }}>
        {total === 0 ? `0 ${unit}` : `${start + 1}–${start + shown} of ${total} ${unit}`}
      </span>
      <button type="button" style={btn(page <= 1)} disabled={page <= 1} onClick={() => setPage(page - 1)}>‹ Prev</button>
      <span>Page {page} / {pageCount}</span>
      <button type="button" style={btn(page >= pageCount)} disabled={page >= pageCount} onClick={() => setPage(page + 1)}>Next ›</button>
    </div>
  )
}
