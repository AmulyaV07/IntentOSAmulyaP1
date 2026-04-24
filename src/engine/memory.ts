import * as fs from 'fs'
import * as path from 'path'

// ── Types ──────────────────────────────────────────────────────────────────

interface Action {
  type: string
  payload?: unknown
}

interface Session {
  intent: string
  actions: Action[]
  timestamp: string
}

// ── Paths ──────────────────────────────────────────────────────────────────

const INTENTOS_DIR = path.join(process.env.USERPROFILE ?? 'C:\\Users\\Default', '.intentos')
const MEMORY_FILE = path.join(INTENTOS_DIR, 'memory.json')
const MAX_SESSIONS = 20

// ── Helpers ────────────────────────────────────────────────────────────────

function ensureStorage(): void {
  if (!fs.existsSync(INTENTOS_DIR)) {
    fs.mkdirSync(INTENTOS_DIR, { recursive: true })
  }
  if (!fs.existsSync(MEMORY_FILE)) {
    fs.writeFileSync(MEMORY_FILE, JSON.stringify([]), 'utf-8')
  }
}

function readMemory(): Session[] {
  try {
    ensureStorage()
    const raw = fs.readFileSync(MEMORY_FILE, 'utf-8')
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function writeMemory(sessions: Session[]): void {
  ensureStorage()
  fs.writeFileSync(MEMORY_FILE, JSON.stringify(sessions, null, 2), 'utf-8')
}

// ── Exported API ───────────────────────────────────────────────────────────

/**
 * Saves a completed session (intent + actions) to persistent memory.
 * Automatically trims history to MAX_SESSIONS (20).
 */
export function saveSession(intent: string, actions: Action[]): void {
  const sessions = readMemory()

  const newSession: Session = {
    intent,
    actions,
    timestamp: new Date().toISOString(),
  }

  sessions.push(newSession)

  // Keep only the most recent MAX_SESSIONS
  if (sessions.length > MAX_SESSIONS) {
    sessions.splice(0, sessions.length - MAX_SESSIONS)
  }

  writeMemory(sessions)
  console.log('[memory] Session saved. Total stored:', sessions.length)
}

/**
 * Returns the last `n` sessions from memory (most recent last).
 */
export function getRecentSessions(n: number): Session[] {
  const sessions = readMemory()
  return sessions.slice(-n)
}

/**
 * Returns a short natural-language string summarising recent activity.
 * Example: "User recently: watched inception, studied calculus, opened spotify"
 */
export function getContext(): string {
  const recent = getRecentSessions(3)
  if (recent.length === 0) return 'No previous activity'

  const labels = recent.map((s) => s.intent.trim().toLowerCase())
  return `User recently: ${labels.join(', ')}`
}
