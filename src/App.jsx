import React, { useState, useEffect, useRef, useCallback } from 'react'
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
  const [loading,     setLoading]     = useState(true)
  const [remoteAlert, setRemoteAlert] = useState(false)
  const [needReconnect, setNeedReconnect] = useState(false)
  const [printError,  setPrintError]  = useState(null)
  const [globalQuery, setGlobalQuery] = useState(null)
  const [syncState,   setSyncState]   = useState({ status: 'idle', done: 0, total: 0, errors: [] })
  const syncRunningRef = useRef(false)
  const syncClearRef   = useRef(null)
  const { effectiveFlags } = useApp()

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

  const runBackgroundSync = useCallback(async () => {
    if (!isTauri() || syncRunningRef.current) return
    syncRunningRef.current = true
    clearTimeout(syncClearRef.current)
    setSyncState({ status: 'syncing', done: 0, total: 0, errors: [] })
    try {
      const res = await autoLoad({
        onProgress: ({ done, total }) => {
          setSyncState(prev => ({ ...prev, status: 'syncing', done, total }))
        },
      })
      if (res?.skipped) {
        setSyncState({ status: 'idle', done: 0, total: 0, errors: [] })
      } else if (res?.errors?.length) {
        setSyncState({ status: 'warn', done: 0, total: 0, errors: res.errors })
      } else {
        setSyncState({ status: 'done', done: 0, total: 0, errors: [] })
        syncClearRef.current = setTimeout(() => {
          setSyncState(s => (s.status === 'done' ? { status: 'idle', done: 0, total: 0, errors: [] } : s))
        }, 2500)
      }
    } catch (e) {
      setSyncState({ status: 'warn', done: 0, total: 0, errors: [e?.message || String(e)] })
    } finally {
      syncRunningRef.current = false
    }
  }, [])

  useEffect(() => {
    async function init() {
      let tauriReady = false
      if (isTauri()) {
        try {
          tauriReady = await initTauri()
        } catch (e) {
          console.error('Tauri storage init failed:', e)
        }
      }

      try {
        if (isFreshInstall()) {
          await seedFromBundle(seedData)
          console.log('Fresh install — seeded bundled drug database')
        }
      } catch (e) {
        console.warn('Seed bundle failed:', e)
      }

      if (tauriReady) {
        setConnected(true)
        setLoading(false)
        runBackgroundSync()
        return
      }

      if (await tryRestore()) { setConnected(true); setLoading(false); return }
      if (hasStoredHandle()) { setNeedReconnect(true); setLoading(false); return }
      setLoading(false)
    }
    init()
    return () => clearTimeout(syncClearRef.current)
  }, [runBackgroundSync])

  useEffect(() => {
    onRemoteChange(() => setRemoteAlert(true))
  }, [])

  useEffect(() => {
    if (!connected || !isTauri()) return
    async function refreshMainStoreWhenDue() {
      if (!mainStoreFileIsDue(getMainStoreLocators().fileDate)) return
      await refreshSource('mainStoreLocator', getDataPaths().mainStoreLocator)
    }
    const timer = setInterval(refreshMainStoreWhenDue, 15 * 60 * 1000)
    return () => clearInterval(timer)
  }, [connected])

  useEffect(() => {
    const handler = (e) => setPrintError(e.detail)
    window.addEventListener('sml:print-error', handler)
    return () => window.removeEventListener('sml:print-error', handler)
  }, [])

  const navigate = (page) => setView(page)
  const handleGlobalSearch = (text) => {
    setGlobalQuery({ text, seq: Date.now() })
    setView('dashboard')
  }

  if (loading) {
    return (
      <div style={{
        minHeight: '100vh', display: 'flex', alignItems: 'center',
        justifyContent: 'center', background: 'var(--bg)',
      }}>
        <div style={{ textAlign: 'center', color: 'var(--text-muted)', fontSize: 14 }}>
          Connecting to data file…
        </div>
      </div>
    )
  }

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
            Reconnect to File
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

  if (!connected) {
    return <FileConnect onConnected={() => setConnected(true)} />
  }

  const renderView = () => {
    switch (view) {
      case 'dashboard':      return <Dashboard        navigate={navigate} initialQuery={globalQuery} key="dashboard" />
      case 'smalllabel':     return <SmallLabelPrint  navigate={navigate} key="smalllabel" />
      case 'reconstitution': return <Reconstitution   navigate={navigate} key="reconstitution" />
      case 'maintenance':    return <Maintenance      navigate={navigate} key="maintenance" />
      case 'ev54tools':      return <EV54Tools        navigate={navigate} key="ev54tools" />
      case 'settings':       return <Settings         navigate={navigate} key="settings" />
      default:               return <Dashboard        navigate={navigate} initialQuery={globalQuery} key="dashboard" />
    }
  }

  return (
    <AppShell view={view} onNav={navigate} onGlobalSearch={handleGlobalSearch} syncState={syncState} onRetrySync={runBackgroundSync}>
      <AnimatePresence>
        {printError && (
          <motion.div
            initial={{ y: -12, opacity: 0 }}
            animate={{ y: 0,   opacity: 1 }}
            exit={{   y: -12, opacity: 0 }}
            className="notice notice-danger"
            style={{ marginBottom: 14, justifyContent: 'space-between' }}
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
