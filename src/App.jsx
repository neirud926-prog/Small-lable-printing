import React, { useState, useEffect } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import AppShell from './components/AppShell'
import Dashboard from './components/Dashboard'
import SmallLabelPrint from './components/SmallLabelPrint'
import Reconstitution from './components/Reconstitution/index'
import Maintenance from './components/Maintenance/index'
import EV54Tools from './components/EV54Tools/index'
import Settings from './components/Settings'
import FileConnect from './components/FileConnect'
import { tryRestore, onRemoteChange, hasStoredHandle, pickExisting } from './utils/fileStorage'
import { init as initTauri, isTauri }                       from './utils/tauriStorage'
import { autoLoad, refreshSource }                           from './utils/dataLoader'
import { mainStoreFileIsDue }                                from './utils/mainStoreLocator'
import { getDataPaths, getMainStoreLocators, isFreshInstall, seedFromBundle } from './utils/storage'
import { AppProvider, useApp }                               from './utils/AppContext'
import seedData                                              from './assets/small-label-backup.json'

const pageVariants = {
  initial: { opacity: 0, x: 40 },
  animate: { opacity: 1, x: 0, transition: { duration: 0.25, ease: 'easeOut' } },
  exit:    { opacity: 0, x: -40, transition: { duration: 0.2, ease: 'easeIn' } },
}

export default function App() {
  return (
    <AppProvider>
      <AppInner />
    </AppProvider>
  )
}

function AppInner() {
  const [view,        setView]        = useState('dashboard')
  const [connected,   setConnected]   = useState(false)
  const [loading,     setLoading]     = useState(true)    // while tryRestore() runs
  const [remoteAlert, setRemoteAlert] = useState(false)   // another PC changed data
  const [needReconnect, setNeedReconnect] = useState(false) // had file, lost permission
  const [printError,  setPrintError]  = useState(null)    // silent print failure message
  const { effectiveFlags } = useApp()

  // Always-allowed views (independent of profile flags).
  const ALWAYS_ALLOWED = new Set(['dashboard'])
  const VIEW_FLAG = {
    smalllabel:     'enableSmallLabel',
    reconstitution: 'enableReconstitution',
    ev54tools:      'enableEV54Tools',
    maintenance:    'enableMaintenance',
    settings:       'enableSettings',
  }
  function isViewAllowed(v) {
    if (ALWAYS_ALLOWED.has(v)) return true
    const flag = VIEW_FLAG[v]
    return !flag || effectiveFlags[flag] === true
  }

  useEffect(() => {
    if (!isViewAllowed(view)) setView('dashboard')
  }, [effectiveFlags, view])

  // On mount: connect to the data file first, then seed if truly empty.
  useEffect(() => {
    async function init() {
      // 1. Native app — connect to the data file BEFORE seeding so the seed
      //    lands on disk (and in any shared file) instead of localStorage only.
      let tauriReady = false
      if (isTauri()) {
        try {
          tauriReady = await initTauri()
        } catch (e) {
          console.error('Tauri storage init failed:', e)
        }
      }

      // 2. Bundled seed — runs AFTER initTauri() so importAllData() reaches
      //    ts.setAll() and persists every seeded key to the data file.
      try {
        if (isFreshInstall()) {
          await seedFromBundle(seedData)
          console.log('Fresh install — seeded bundled drug database')
        }
      } catch (e) {
        console.warn('Seed bundle failed:', e)
      }

      if (tauriReady) {
        try { await autoLoad() } catch (e) { console.warn('autoLoad failed:', e) }
        setConnected(true); setLoading(false); return
      }

      // 3. Browser fallback — previously-picked shared file (File System Access API)
      if (await tryRestore()) { setConnected(true); setLoading(false); return }

      // 4. Had a file before but lost permission — minimal reconnect prompt
      if (hasStoredHandle()) { setNeedReconnect(true); setLoading(false); return }

      // 5. Nothing found — show the connect screen
      setLoading(false)
    }
    init()
  }, [])

  // Wire up remote-change banner for file-picker mode (Tauri mode has no remote sync).
  useEffect(() => {
    onRemoteChange(() => setRemoteAlert(true))
  }, [])

  // The Main Store locator file is replaced daily around 09:30: once it is due, re-read it every 15 minutes until today's is in.
  useEffect(() => {
    if (!connected || !isTauri()) return
    async function refreshMainStoreWhenDue() {
      if (!mainStoreFileIsDue(getMainStoreLocators().fileDate)) return
      const r = await refreshSource('mainStoreLocator', getDataPaths().mainStoreLocator)
      if (r.loaded) window.dispatchEvent(new CustomEvent('sml:main-store-locators'))
    }
    refreshMainStoreWhenDue()
    const timer = setInterval(refreshMainStoreWhenDue, 15 * 60 * 1000)
    return () => clearInterval(timer)
  }, [connected])

  // Listen for silent-print errors dispatched by labelPrint.js
  useEffect(() => {
    const handler = (e) => setPrintError(e.detail)
    window.addEventListener('sml:print-error', handler)
    return () => window.removeEventListener('sml:print-error', handler)
  }, [])

  const navigate = (page) => setView(page)

  // ── Loading splash ─────────────────────────────────────────────────────────
  if (loading) {
    return (
      <div style={{
        minHeight: '100vh', display: 'flex', alignItems: 'center',
        justifyContent: 'center', background: 'var(--bg)',
      }}>
        <div style={{ textAlign: 'center', color: 'var(--text-muted)', fontSize: 14 }}>
          <div style={{ fontSize: 36, marginBottom: 12 }}>⏳</div>
          Connecting to data file…
        </div>
      </div>
    )
  }

  // ── Minimal reconnect prompt (had file, lost permission) ─────────────────
  if (needReconnect) {
    const storedName = localStorage.getItem('sml_connectedFileName') || 'your data file'
    return (
      <div style={{
        minHeight: '100vh', display: 'flex', alignItems: 'center',
        justifyContent: 'center', background: 'var(--bg)', padding: 24,
      }}>
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          style={{ maxWidth: 400, width: '100%', textAlign: 'center' }}
        >
          <div style={{ fontSize: 44, marginBottom: 12 }}>🔐</div>
          <div style={{ fontWeight: 700, fontSize: 18, marginBottom: 8 }}>Permission Required</div>
          <div style={{ color: 'var(--text-muted)', fontSize: 13, marginBottom: 20, lineHeight: 1.6 }}>
            Chrome needs permission to access your data file:<br />
            <strong style={{ color: 'var(--text)' }}>{storedName}</strong><br />
            Click below to grant access — this takes one click.
          </div>
          <button
            className="btn btn-primary"
            style={{ fontSize: 15, padding: '12px 32px', marginBottom: 12 }}
            onClick={async () => {
              try {
                await pickExisting()
                setNeedReconnect(false)
                setConnected(true)
              } catch (e) {
                if (e.name !== 'AbortError') {
                  setNeedReconnect(false)
                }
              }
            }}
          >
            📂 Reconnect to File
          </button>
          <div style={{ marginTop: 8 }}>
            <button
              className="btn btn-ghost btn-sm"
              style={{ color: 'var(--text-muted)', fontSize: 12 }}
              onClick={() => { setNeedReconnect(false) }}
            >
              Use local storage only
            </button>
          </div>
        </motion.div>
      </div>
    )
  }

  // ── File picker screen (first run or after disconnect) ─────────────────────
  if (!connected) {
    return <FileConnect onConnected={() => setConnected(true)} />
  }

  // ── Main app (AppShell wraps all destinations) ─────────────────────────────
  const renderView = () => {
    switch (view) {
      case 'dashboard':      return <Dashboard        navigate={navigate} key="dashboard" />
      case 'smalllabel':     return <SmallLabelPrint  navigate={navigate} key="smalllabel" />
      case 'reconstitution': return <Reconstitution   navigate={navigate} key="reconstitution" />
      case 'maintenance':    return <Maintenance      navigate={navigate} key="maintenance" />
      case 'ev54tools':      return <EV54Tools        navigate={navigate} key="ev54tools" />
      case 'settings':       return <Settings         navigate={navigate} key="settings" />
      default:               return <Dashboard        navigate={navigate} key="dashboard" />
    }
  }

  return (
    <AppShell view={view} onNav={navigate}>
      {/* Silent-print error banner */}
      <AnimatePresence>
        {printError && (
          <motion.div
            initial={{ y: -12, opacity: 0 }}
            animate={{ y: 0,   opacity: 1 }}
            exit={{   y: -12, opacity: 0 }}
            style={{
              marginBottom: 14,
              background: 'var(--danger-bg)', color: 'var(--danger)',
              padding: '10px 14px', borderRadius: 10, border: '1px solid var(--danger)',
              display: 'flex', alignItems: 'center', justifyContent: 'space-between',
              fontSize: 13, gap: 12,
            }}
          >
            <span>Print error: {printError}</span>
            <button className="btn btn-sm btn-ghost" onClick={() => setPrintError(null)}>Dismiss</button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Remote-change notification banner */}
      <AnimatePresence>
        {remoteAlert && (
          <motion.div
            initial={{ y: -12, opacity: 0 }}
            animate={{ y: 0,   opacity: 1 }}
            exit={{   y: -12, opacity: 0 }}
            style={{
              marginBottom: 14,
              background: 'var(--info-bg)', color: 'var(--info)',
              padding: '10px 14px', borderRadius: 10, border: '1px solid var(--info)',
              display: 'flex', alignItems: 'center', justifyContent: 'space-between',
              fontSize: 13, gap: 12,
            }}
          >
            <span>Data was updated by another PC.</span>
            <div style={{ display: 'flex', gap: 8 }}>
              <button className="btn btn-sm btn-primary" onClick={() => window.location.reload()}>Reload now</button>
              <button className="btn btn-sm btn-ghost"   onClick={() => setRemoteAlert(false)}>Dismiss</button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence mode="wait">
        <motion.div
          key={view}
          variants={pageVariants}
          initial="initial"
          animate="animate"
          exit="exit"
        >
          {renderView()}
        </motion.div>
      </AnimatePresence>
    </AppShell>
  )
}
