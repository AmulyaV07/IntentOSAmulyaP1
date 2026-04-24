import { useState, useEffect, useRef, useCallback, KeyboardEvent, CSSProperties } from 'react'

// ─── Constants ───────────────────────────────────────────────────────────────
const H_COLLAPSED = 80
const H_EXPANDED = 260
const H_WITH_HISTORY = 360   // history panel adds ~100px
const H_WITH_RESUME = 116    // resume suggestion banner
const AUTO_COLLAPSE_MS = 5000
const TRANSITION_MS = 300

// ─── Types ───────────────────────────────────────────────────────────────────
type Phase = 'idle' | 'loading' | 'result'

interface HistorySession {
  intent: string
  timestamp: string
}

// ─── Helpers ─────────────────────────────────────────────────────────────────
function timeAgo(isoString: string): string {
  const diff = Date.now() - new Date(isoString).getTime()
  const mins  = Math.floor(diff / 60_000)
  const hours = Math.floor(diff / 3_600_000)
  const days  = Math.floor(diff / 86_400_000)
  if (mins  <  1) return 'just now'
  if (mins  < 60) return `${mins}m ago`
  if (hours < 24) return `${hours}h ago`
  if (days  ===1) return 'yesterday'
  return `${days} days ago`
}

// ─── Component ───────────────────────────────────────────────────────────────
const App = () => {
  const [query,        setQuery]        = useState('')
  const [phase,        setPhase]        = useState<Phase>('idle')
  const [results,      setResults]      = useState<string[]>([])
  const [cardVisible,  setCardVisible]  = useState(false)
  const [sessionIndex, setSessionIndex] = useState(0)

  // History panel
  const [historyOpen,    setHistoryOpen]    = useState(false)
  const [historyItems,   setHistoryItems]   = useState<HistorySession[]>([])
  const [historyLoaded,  setHistoryLoaded]  = useState(false)

  // Resume suggestion
  const [resumeIntent, setResumeIntent] = useState<string | null>(null)
  const [resumeDismissed, setResumeDismissed] = useState(false)

  const inputRef = useRef<HTMLInputElement>(null)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const clearTimer = () => {
    if (timerRef.current) { clearTimeout(timerRef.current); timerRef.current = null }
  }

  // ── On mount: load resume suggestion ─────────────────────────────────────
  useEffect(() => {
    window.electronAPI.getHistory().then((sessions) => {
      if (sessions.length > 0) {
        const last = sessions[sessions.length - 1]
        setResumeIntent(last.intent)
      }
    }).catch(() => {})
  }, [])

  // ── Resize window based on active panels ─────────────────────────────────
  const computeHeight = useCallback((
    p: Phase,
    hOpen: boolean,
    hasResume: boolean,
  ): number => {
    if (p === 'result') return H_EXPANDED
    if (hOpen) return H_WITH_HISTORY
    if (hasResume) return H_WITH_RESUME
    return H_COLLAPSED
  }, [])

  // ── Collapse back to bar ──────────────────────────────────────────────────
  const collapse = useCallback(() => {
    clearTimer()
    setCardVisible(false)
    timerRef.current = setTimeout(() => {
      setPhase('idle')
      setResults([])
      const showResume = !!resumeIntent && !resumeDismissed
      window.electronAPI.resizeWindow(
        computeHeight('idle', historyOpen, showResume)
      )
    }, TRANSITION_MS)
  }, [historyOpen, resumeIntent, resumeDismissed, computeHeight])

  // ── Toggle history panel ──────────────────────────────────────────────────
  const toggleHistory = useCallback(async () => {
    const next = !historyOpen
    setHistoryOpen(next)

    if (next && !historyLoaded) {
      try {
        const sessions = await window.electronAPI.getHistory()
        setHistoryItems([...sessions].reverse())   // newest first
        setHistoryLoaded(true)
      } catch { /* silent */ }
    }

    if (phase !== 'result') {
      const showResume = !!resumeIntent && !resumeDismissed
      window.electronAPI.resizeWindow(
        computeHeight('idle', next, showResume)
      )
    }
  }, [historyOpen, historyLoaded, phase, resumeIntent, resumeDismissed, computeHeight])

  // ── Listen for results from engine ────────────────────────────────────────
  useEffect(() => {
    window.electronAPI.onIntentResult((actions, idx) => {
      clearTimer()
      setResults(actions)
      setSessionIndex(idx)
      setPhase('result')
      setHistoryLoaded(false)   // force refresh next time history opens
      window.electronAPI.resizeWindow(H_EXPANDED)
      timerRef.current = setTimeout(() => setCardVisible(true), 60)
      timerRef.current = setTimeout(collapse, AUTO_COLLAPSE_MS)
    })
    return () => clearTimer()
  }, [collapse])

  // ── Submit intent ─────────────────────────────────────────────────────────
  const submit = useCallback((text?: string) => {
    const txt = (text ?? query).trim()
    if (!txt) return

    clearTimer()
    setCardVisible(false)
    setHistoryOpen(false)
    timerRef.current = setTimeout(() => {
      setResults([])
      window.electronAPI.resizeWindow(H_COLLAPSED)
    }, phase === 'result' ? TRANSITION_MS : 0)

    setQuery('')
    setPhase('loading')
    window.electronAPI.sendIntent(txt)
  }, [query, phase])

  // ── Resume click ──────────────────────────────────────────────────────────
  const handleResume = useCallback(() => {
    if (!resumeIntent) return
    setResumeDismissed(true)
    window.electronAPI.resizeWindow(H_COLLAPSED)
    submit(resumeIntent)
  }, [resumeIntent, submit])

  // ── Paste history item into input ─────────────────────────────────────────
  const pasteHistory = useCallback((intent: string) => {
    setQuery(intent)
    setHistoryOpen(false)
    window.electronAPI.resizeWindow(H_COLLAPSED)
    inputRef.current?.focus()
  }, [])

  // ── Keyboard handler ──────────────────────────────────────────────────────
  const handleKeyDown = useCallback(
    (e: KeyboardEvent<HTMLInputElement>) => {
      if (e.key === 'Enter') submit()
      if (e.key === 'Escape') {
        setQuery('')
        if (historyOpen) { setHistoryOpen(false); window.electronAPI.resizeWindow(H_COLLAPSED) }
        else if (phase === 'result') collapse()
      }
    },
    [submit, collapse, phase, historyOpen],
  )

  const showResumeBanner = !!resumeIntent && !resumeDismissed && phase === 'idle' && !historyOpen

  // ─── Render ───────────────────────────────────────────────────────────────
  return (
    <div className="shell">

      {/* ── Command bar (always 80px tall) ── */}
      <div className="command-bar">

        {/* Search icon */}
        <span className="icon-search" aria-hidden>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none"
            stroke="currentColor" strokeWidth="2.2"
            strokeLinecap="round" strokeLinejoin="round">
            <circle cx="11" cy="11" r="8" />
            <path d="m21 21-4.35-4.35" />
          </svg>
        </span>

        {/* Input */}
        <input
          ref={inputRef}
          id="command-input"
          type="text"
          placeholder="What do you want to do?"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={handleKeyDown}
          autoFocus
          spellCheck={false}
          autoComplete="off"
          aria-label="Intent input"
        />

        {/* Pulsing dot loader */}
        {phase === 'loading' && (
          <div className="dot-loader" role="status" aria-label="Processing">
            <span /><span /><span />
          </div>
        )}

        {/* History toggle button */}
        {phase !== 'loading' && (
          <button
            id="history-btn"
            className={`history-btn${historyOpen ? ' active' : ''}`}
            onClick={toggleHistory}
            aria-label="Toggle history"
            title="Recent activity"
          >
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none"
              stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="10" />
              <polyline points="12 6 12 12 16 14" />
            </svg>
          </button>
        )}

        {/* Dismiss button */}
        {phase === 'result' && (
          <button
            id="dismiss-btn"
            className="dismiss-btn"
            onClick={collapse}
            aria-label="Dismiss results"
          >
            <svg width="11" height="11" viewBox="0 0 24 24" fill="none"
              stroke="currentColor" strokeWidth="2.8" strokeLinecap="round">
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        )}
      </div>

      {/* ── Resume suggestion banner ── */}
      {showResumeBanner && (
        <div className="resume-banner">
          <span className="resume-label">Resume:</span>
          <span className="resume-intent">{resumeIntent}</span>
          <button
            id="resume-run-btn"
            className="resume-run-btn"
            onClick={handleResume}
            aria-label="Run last intent again"
          >
            ↵ Run
          </button>
          <button
            id="resume-dismiss-btn"
            className="resume-dismiss-btn"
            onClick={() => {
              setResumeDismissed(true)
              window.electronAPI.resizeWindow(H_COLLAPSED)
            }}
            aria-label="Dismiss suggestion"
          >
            ✕
          </button>
        </div>
      )}

      {/* ── History panel ── */}
      {historyOpen && (
        <div className="history-panel" role="list" aria-label="Recent intents">
          <p className="history-heading">Recent activity</p>
          {historyItems.length === 0 ? (
            <p className="history-empty">No history yet.</p>
          ) : (
            historyItems.map((item, i) => (
              <button
                key={i}
                id={`history-item-${i}`}
                className="history-item"
                role="listitem"
                onClick={() => pasteHistory(item.intent)}
                title="Click to paste into input"
              >
                <span className="history-item-text">{item.intent}</span>
                <span className="history-item-time">{timeAgo(item.timestamp)}</span>
              </button>
            ))
          )}
        </div>
      )}

      {/* ── Result card ── */}
      <div
        className={`result-card${cardVisible ? ' visible' : ''}`}
        aria-live="polite"
      >
        <p className="result-label">Completed</p>

        {results.map((action, i) => (
          <div
            className="result-item"
            key={i}
            style={{ '--i': i } as CSSProperties}
          >
            <span className="check-icon">
              <svg width="9" height="9" viewBox="0 0 24 24" fill="none"
                stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="20 6 9 17 4 12" />
              </svg>
            </span>
            <span className="action-text">{action}</span>
          </div>
        ))}

        {/* Session counter badge */}
        {sessionIndex > 0 && (
          <p className="session-badge">Session {sessionIndex} saved to memory</p>
        )}
      </div>

    </div>
  )
}

export default App
