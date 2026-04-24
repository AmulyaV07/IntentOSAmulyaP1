import 'dotenv/config'
import { app, BrowserWindow, screen, ipcMain } from 'electron'
import path from 'path'
import { parseIntent } from '../engine/intentEngine'
import { saveSession, getContext, getRecentSessions } from '../engine/memory'
import {
  setVolume,
  enableFocusAssist,
  disableFocusAssist,
  openApp,
  killApp,
  openUrl,
  searchYouTube,
  searchWeb,
} from '../executors/osExecutor'
import { smartOpen } from '../executors/fileExecutor'

const isDev = process.env.NODE_ENV === 'development'

const WIN_WIDTH = 620
const WIN_HEIGHT_COLLAPSED = 80

let win: BrowserWindow | null = null

function createWindow(): void {
  const { width: screenWidth } = screen.getPrimaryDisplay().workAreaSize

  win = new BrowserWindow({
    width: WIN_WIDTH,
    height: WIN_HEIGHT_COLLAPSED,
    x: Math.round((screenWidth - WIN_WIDTH) / 2),
    y: 8,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    skipTaskbar: true,
    resizable: false,
    maximizable: false,
    minimizable: false,
    fullscreenable: false,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  })

  win.setAlwaysOnTop(true, 'screen-saver')

  if (isDev) {
    win.loadURL('http://localhost:5173')
    // win.webContents.openDevTools({ mode: 'detach' })
  } else {
    win.loadFile(path.join(__dirname, '../renderer/index.html'))
  }

  win.once('ready-to-show', () => {
    win?.show()
  })
}

// ── IPC: window resize ─────────────────────────────────────────────────────
ipcMain.on('window:resize', (_event, height: number) => {
  if (!win) return
  const { width: sw } = screen.getPrimaryDisplay().workAreaSize
  win.setBounds(
    {
      width: WIN_WIDTH,
      height: Math.max(80, Math.min(height, 600)),
      x: Math.round((sw - WIN_WIDTH) / 2),
      y: 8,
    },
    true,
  )
})

// ── IPC: intent → Groq engine → OS executor ───────────────────────────────
ipcMain.on('intent', (_event, text: string) => {
  console.log('[main] intent received:', text)

  const sender = _event.sender

  const context = getContext()
  console.log('[main] memory context:', context)

  parseIntent(text, context)
    .then(async (result) => {
      console.log('[main] intent result:', result.summary)

      // ── Execute each action sequentially ──────────────────────────────
      for (const action of result.actions) {
        console.log('[main] ACTION:', action.type, '|', action.payload)
        try {
          switch (action.type) {
            case 'set_volume':
              await setVolume(Number(action.payload))
              break
            case 'enable_focus_assist':
              await enableFocusAssist()
              break
            case 'disable_focus_assist':
              await disableFocusAssist()
              break
            case 'open_app':
              await openApp(String(action.payload))
              break
            case 'kill_app':
              await killApp(String(action.payload))
              break
            case 'open_url':
              await openUrl(String(action.payload))
              break
            case 'search_youtube':
              await searchYouTube(String(action.payload))
              break
            case 'search_web':
              await searchWeb(String(action.payload))
              break
            case 'open_file':
              await smartOpen(String(action.payload))
              break
            default:
              console.log(`[main] Unknown action type: '${action.type}' — skipping`)
          }
        } catch (actionErr) {
          // One bad action never stops the rest
          console.error(`[main] action '${action.type}' threw:`, actionErr)
        }
      }

      // ── Persist session to memory ──────────────────────────────────────
      saveSession(text, result.actions)
      const sessionIndex = getRecentSessions(20).length

      // ── Reply to renderer after all actions complete ───────────────────
      sender.send('intent-result', { ...result, sessionIndex })
    })
    .catch((err: unknown) => {
      console.error('[main] intent handler error:', err)
      sender.send('intent-result', {
        actions: [
          {
            type: 'search_web',
            payload: 'how to fix intent',
            reason: 'Fallback due to error',
          },
        ],
        summary: 'Error — fallback used',
      })
    })
})

// ── IPC: history fetch ────────────────────────────────────────────────────
ipcMain.handle('get-history', () => {
  return getRecentSessions(5).map((s) => ({
    intent: s.intent,
    timestamp: s.timestamp,
  }))
})

// ── Lifecycle ──────────────────────────────────────────────────────────────
app.whenReady().then(createWindow)

app.on('window-all-closed', () => {
  app.quit()
})

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow()
})
