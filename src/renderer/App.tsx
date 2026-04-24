import { useState, useEffect, useRef, useCallback, KeyboardEvent, CSSProperties } from 'react'

// ─── Constants ───────────────────────────────────────────────────────────────
const H_COLLAPSED = 80
const H_EXPANDED = 260
const AUTO_COLLAPSE_MS = 5000
const TRANSITION_MS = 300

// ─── Types ───────────────────────────────────────────────────────────────────
type Phase = 'idle' | 'loading' | 'result'

// ─── Component ───────────────────────────────────────────────────────────────
const App = () => {
  const [query, setQuery] = useState('')
  const [phase, setPhase] = useState<Phase>('idle')
  const [results, setResults] = useState<string[]>([])
  const [cardVisible, setCardVisible] = useState(false)

  const inputRef = useRef<HTMLInputElement>(null)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const clearTimer = () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current)
      timerRef.current = null
    }
  }

  // ── Collapse back to bar ──────────────────────────────────────────────────
  const collapse = useCallback(() => {
    clearTimer()
    setCardVisible(false)
    timerRef.current = setTimeout(() => {
      setPhase('idle')
      setResults([])
      window.electronAPI.resizeWindow(H_COLLAPSED)
    }, TRANSITION_MS)
  }, [])

  // ── Listen for results from engine ────────────────────────────────────────
  useEffect(() => {
    window.electronAPI.onIntentResult((actions) => {
      clearTimer()
      setResults(actions)
      setPhase('result')
      window.electronAPI.resizeWindow(H_EXPANDED)
      // Short delay lets the window physically expand before the card fades in
      timerRef.current = setTimeout(() => setCardVisible(true), 60)
      timerRef.current = setTimeout(collapse, AUTO_COLLAPSE_MS)
    })
    return () => clearTimer()
  }, [collapse])

  // ── Submit intent ─────────────────────────────────────────────────────────
  const submit = useCallback(() => {
    const text = query.trim()
    if (!text) return

    clearTimer()
    // If a result card is open, fold it first
    setCardVisible(false)
    timerRef.current = setTimeout(() => {
      setResults([])
      window.electronAPI.resizeWindow(H_COLLAPSED)
    }, phase === 'result' ? TRANSITION_MS : 0)

    setQuery('')
    setPhase('loading')
    window.electronAPI.sendIntent(text)
  }, [query, phase])

  // ── Keyboard handler ──────────────────────────────────────────────────────
  const handleKeyDown = useCallback(
    (e: KeyboardEvent<HTMLInputElement>) => {
      if (e.key === 'Enter') submit()
      if (e.key === 'Escape') {
        setQuery('')
        if (phase === 'result') collapse()
      }
    },
    [submit, collapse, phase],
  )

  // ─── Render ───────────────────────────────────────────────────────────────
  return (
    <div className="shell">

      {/* ── Command bar (always 80px) ── */}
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
      </div>

    </div>
  )
}

export default App
