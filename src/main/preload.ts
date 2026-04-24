import { contextBridge, ipcRenderer } from 'electron'

// ─── Types (mirror IntentAction from engine) ──────────────────────────────────
interface IntentAction {
  type: string
  payload: string | number
  reason: string
}

interface IntentResult {
  actions: IntentAction[]
  summary: string
}

// ─── Bridge ───────────────────────────────────────────────────────────────────
contextBridge.exposeInMainWorld('electronAPI', {
  // ── Intent pipeline ──────────────────────────────────────────────────────
  sendIntent: (text: string) => {
    ipcRenderer.send('intent', text)
  },

  onIntentResult: (callback: (actions: string[]) => void) => {
    ipcRenderer.removeAllListeners('intent-result')
    ipcRenderer.on('intent-result', (_event, result: IntentResult | string[]) => {
      // Support both new { actions, summary } shape and legacy string[] shape
      if (Array.isArray(result)) {
        callback(result as string[])
      } else {
        // Map each IntentAction to a readable display string for the UI
        const strings = result.actions.map(
          (a) => `${a.type}: ${String(a.payload)}`,
        )
        callback(strings)
      }
    })
  },

  // ── Window control ────────────────────────────────────────────────────────
  resizeWindow: (height: number) => {
    ipcRenderer.send('window:resize', height)
  },

  // ── Generic channels (legacy) ─────────────────────────────────────────────
  send: (channel: string, data?: unknown) => {
    const allowed = ['app:quit', 'app:minimize']
    if (allowed.includes(channel)) ipcRenderer.send(channel, data)
  },

  on: (channel: string, callback: (...args: unknown[]) => void) => {
    const allowed = ['app:message']
    if (allowed.includes(channel)) {
      ipcRenderer.on(channel, (_event, ...args) => callback(...args))
    }
  },
})
