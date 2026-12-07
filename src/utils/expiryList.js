import { NEAR_EXPIRY_WEEKS, SHORT_EXPIRY_WEEKS, weeksToExpiry } from './stockReport'

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC']
const fmtDate = iso => {
  const [y, m, d] = iso.slice(0, 10).split('-')
  return `${d}${MONTHS[Number(m) - 1]}${y}`
}
const fmtDateTime = iso => {
  const d = new Date(iso)
  const pad = n => String(n).padStart(2, '0')
  return `${fmtDate(`${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`)} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}
const escapeHtml = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])

/** What a Stock Report's longest lots were on its own date, for items under 40 weeks then. */
export function stockSnapshot(items, reportDate) {
  const snapshot = { reportDate, items: {} }
  for (const item of items.values()) {
    if (weeksToExpiry(item.longest.expDate, reportDate) < NEAR_EXPIRY_WEEKS) {
      snapshot.items[item.itemCode] = [item.name, item.longest.expDate]
    }
  }
  return snapshot
}

/** The card's list as it stood on a snapshot's report date. */
export function listFromSnapshot(snapshot, weeks) {
  return Object.entries(snapshot.items)
    .filter(([, [, expDate]]) => weeksToExpiry(expDate, snapshot.reportDate) < weeks)
    .map(([itemCode, [name]]) => ({ itemCode, name }))
}

/**
 * Items that left or joined the list. A removed item is either no longer in stock
 * or now has a longest Lot past the limit (`expDate`).
 */
export function compareLists(previous, current, items) {
  const now = new Set(current.map(i => i.itemCode))
  const before = new Set(previous.map(i => i.itemCode))
  const removed = previous
    .filter(i => !now.has(i.itemCode))
    .map(i => {
      const item = items.get(i.itemCode)
      return item
        ? { ...i, reason: 'longer-lot', expDate: item.longest.expDate }
        : { ...i, reason: 'not-in-stock' }
    })
    .sort((a, b) => a.itemCode.localeCompare(b.itemCode))
  const added = current.filter(i => !before.has(i.itemCode))
  return { removed, added }
}

export function removedReasonText(entry) {
  return entry.reason === 'not-in-stock' ? 'Not in stock' : `New lot — longest now ${fmtDate(entry.expDate)}`
}

/**
 * The printable A4 report of the card's list.
 * `base` describes what it was compared with ({ label }), or is null when there is nothing to compare.
 */
export function buildExpiryReportHTML({ reportDateText, weeks, sortBy, list, comparison, base, printedAt }) {
  const addedCodes = new Set(comparison ? comparison.added.map(i => i.itemCode) : [])
  const showShortMark = weeks > SHORT_EXPIRY_WEEKS
  const rows = list.map((item, n) => `
    <tr>
      <td class="n">${n + 1}</td>
      <td class="code">${escapeHtml(item.itemCode)}</td>
      <td>${escapeHtml(item.name)}</td>
      ${showShortMark ? `<td class="mark">${item.status === 'short' ? `&lt;${SHORT_EXPIRY_WEEKS} wk` : ''}</td>` : ''}
      <td class="mark">${addedCodes.has(item.itemCode) ? 'NEW' : ''}</td>
    </tr>`).join('')

  const changes = !comparison ? '<p class="muted">No earlier list to compare with.</p>' : `
    <p>Compared with ${escapeHtml(base.label)}: <b>${comparison.removed.length}</b> removed, <b>${comparison.added.length}</b> new.</p>
    ${comparison.removed.length === 0 ? '' : `
    <table>
      <thead><tr><th>Item code</th><th>Item name</th><th>Why removed</th></tr></thead>
      <tbody>${comparison.removed.map(r => `
        <tr><td class="code">${escapeHtml(r.itemCode)}</td><td>${escapeHtml(r.name)}</td><td>${escapeHtml(removedReasonText(r))}</td></tr>`).join('')}
      </tbody>
    </table>`}`

  return `<!DOCTYPE html>
<html><head><meta charset="UTF-8"><title>Short Exp item (Main Store)</title>
<style>
  @page { size: A4; margin: 12mm; }
  body { font: 10pt Arial, sans-serif; color: #000; }
  h1 { font-size: 14pt; margin: 0 0 4px; }
  h2 { font-size: 11pt; margin: 16px 0 6px; }
  .meta, .muted { color: #444; margin: 0 0 8px; }
  table { width: 100%; border-collapse: collapse; }
  th, td { border-bottom: 0.5pt solid #999; padding: 3px 6px; text-align: left; vertical-align: top; }
  th { border-bottom: 1pt solid #000; }
  .n { width: 24px; color: #666; }
  .code { font-family: Consolas, monospace; font-weight: bold; white-space: nowrap; }
  .mark { white-space: nowrap; font-weight: bold; }
  tr { page-break-inside: avoid; }
</style></head>
<body>
  <h1>Short Exp item (Main Store) — under ${weeks} weeks</h1>
  <p class="meta">NL0-S-MAIN · Stock Report ${escapeHtml(reportDateText)} · ${list.length} items · sorted by ${sortBy === 'name' ? 'name' : 'expiry'} · printed ${fmtDateTime(printedAt)}</p>
  <table>
    <thead><tr><th class="n">#</th><th>Item code</th><th>Item name</th>${showShortMark ? `<th>Under ${SHORT_EXPIRY_WEEKS}</th>` : ''}<th>Change</th></tr></thead>
    <tbody>${rows}</tbody>
  </table>
  <h2>Changes</h2>
  ${changes}
</body></html>`
}

export { fmtDateTime }
