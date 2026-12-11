import React, { useState } from 'react'
import Icon from './Icon'
import logo from '../assets/logo-nlth.jpg'
import { useApp } from '../utils/AppContext'
import { getSettings } from '../utils/storage'
import UnlockDialog from './UnlockDialog'

const ALL_NAV = [
  { id: 'dashboard',     label: 'Short Exp item',    icon: 'layout-grid' },
  { section: 'Work' },
  { id: 'smalllabel',    label: 'Small Label Print', icon: 'tag',        flag: 'enableSmallLabel' },
  { id: 'reconstitution',label: 'Reconstitution',    icon: 'pill',       flag: 'enableReconstitution' },
  { id: 'ev54tools',     label: 'EV54 Tools',        icon: 'bot',        flag: 'enableEV54Tools' },
  { section: 'Data' },
  { id: 'maintenance',   label: 'Maintenance',       icon: 'wrench',     flag: 'enableMaintenance' },
  { section: 'System' },
  { id: 'settings',      label: 'Settings',          icon: 'settings-2', flag: 'enableSettings' },
]

const CRUMB = {
  dashboard:      ['Lookup',  'Short Exp item'],
  smalllabel:     ['Work',    'Small Label Print'],
  reconstitution: ['Work',    'Reconstitution'],
  ev54tools:      ['Work',    'EV54 Tools'],
  maintenance:    ['Data',    'Maintenance'],
  settings:       ['System',  'Settings'],
}

const SUBTITLE = {
  dashboard:      'Short-expiry stock and item lookup — read-only. For printing, use Small Label Print.',
  smalllabel:     'Scan a barcode or enter a 6-character item code.',
  reconstitution: 'Generate and reprint labels for compounded preparations.',
  ev54tools:      'Refill the EV54 dispensing robot with printed pick-lists.',
  maintenance:    'Product data, expiry rules, and batch history.',
  settings:       'Printer, fonts, data sources, and PIN.',
}

function SyncPill({ syncState, onRetrySync }) {
  if (!syncState || syncState.status === 'idle') return null
  if (syncState.status === 'syncing') {
    const progress = syncState.total > 0 ? ` ${syncState.done}/${syncState.total}` : ''
    return (
      <span className="sync-pill sync-pill--syncing" title="Refreshing Data Sources in the background">
        <Icon name="refresh-cw" size={12} style={{ animation: 'spin 0.9s linear infinite' }} />
        Refreshing{progress}
      </span>
    )
  }
  if (syncState.status === 'done') {
    return (
      <span className="sync-pill sync-pill--done">
        <Icon name="check" size={12} />
        Synced
      </span>
    )
  }
  const detail = syncState.errors?.join(' | ') || 'One or more Data Sources could not be refreshed'
  return (
    <button
      type="button"
      className="sync-pill sync-pill--warn"
      onClick={onRetrySync}
      title={`${detail} — click to retry`}
    >
      <Icon name="alert-triangle" size={12} />
      Sync issue ({syncState.errors?.length || 1}) · Retry
    </button>
  )
}

export default function AppShell({ view, onNav, children, onGlobalSearch, syncState, onRetrySync }) {
  const crumb = CRUMB[view] || CRUMB.dashboard
  const { effectiveFlags, sessionUnlocked, computerName, unlock, lock } = useApp()
  const [unlockOpen, setUnlockOpen] = useState(false)
  const activeLocation = getSettings().location || 'IP/OP'

  const visibleNav = ALL_NAV.filter(n => !n.flag || effectiveFlags[n.flag] === true)

  return (
    <div className="app-layout">
      <aside className="rail">
        <div className="rail-brand">
          <div className="rail-mark"><img src={logo} alt="NLTH" /></div>
          <div className="rail-word">RxStation <span>· NLTH</span></div>
        </div>
        <nav className="rail-nav">
          {visibleNav.map((n, i) => n.section
            ? <div key={i} className="rail-section">{n.section}</div>
            : (
              <button
                key={n.id}
                type="button"
                className={`rail-item ${view === n.id ? 'active' : ''}`}
                onClick={() => onNav(n.id)}
              >
                <Icon name={n.icon} size={17} />
                <span>{n.label}</span>
                {n.badge && <span className="rail-badge">{n.badge}</span>}
              </button>
            )
          )}
        </nav>
        <div className="rail-foot">
          {sessionUnlocked ? (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={lock}
              style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '6px 10px' }}
              title="Re-lock and reset to this PC's profile"
              aria-label="Lock session"
            >
              <Icon name="lock" size={16} />
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setUnlockOpen(true)}
              style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '6px 10px' }}
              title="Unlock all functions for this session (admin)"
              aria-label="Admin unlock"
            >
              <Icon name="unlock" size={16} />
            </button>
          )}
          <div className="rail-avatar">RX</div>
          <div className="rail-foot-meta">
            {computerName || 'RxStation'}
            <small>Pharmacy workstation</small>
          </div>
        </div>
      </aside>

      <main className="shell-main">
        <header className="topbar">
          <div className="crumb">
            <span>{crumb[0]}</span>
            <Icon name="chevron-right" size={13} />
            <b>{crumb[1]}</b>
          </div>
          <div className="topbar-search">
            <Icon name="search" size={14} />
            <input
              placeholder="Search drug, item code, GTIN…"
              onKeyDown={e => {
                if (e.key === 'Enter' && onGlobalSearch) onGlobalSearch(e.currentTarget.value)
              }}
            />
          </div>
          <div className="top-actions">
            <SyncPill syncState={syncState} onRetrySync={onRetrySync} />
            <span className="chip"><span className="dot" />{activeLocation}</span>
          </div>
        </header>

        {sessionUnlocked && (
          <div className="notice notice-danger" style={{ margin: '14px 28px 0', fontWeight: 600 }}>
            <Icon name="alert-triangle" size={16} />
            <span>
              Developer unlock active on <code>{computerName || 'this PC'}</code> —
              please do not import any data from this PC.
            </span>
          </div>
        )}

        <div className="view">
          <div className="view-head">
            <div>
              <div className="view-title">{crumb[1]}</div>
              <div className="view-sub">{SUBTITLE[view] || ''}</div>
            </div>
          </div>
          {children}
        </div>
      </main>

      <UnlockDialog open={unlockOpen} onClose={() => setUnlockOpen(false)} onUnlock={unlock} />
    </div>
  )
}
