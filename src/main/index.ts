import 'dotenv/config'
import { app, BrowserWindow, screen, ipcMain, globalShortcut, Tray, Menu, nativeImage } from 'electron'
import * as fs from 'fs'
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
  generateCode,
} from '../executors/osExecutor'
import { smartOpen } from '../executors/fileExecutor'
import { GlobalKeyboardListener } from 'node-global-key-listener'

const isDev = process.env.NODE_ENV === 'development'

const WIN_WIDTH = 620
const WIN_HEIGHT_COLLAPSED = 80

let win: BrowserWindow | null = null
let tray: Tray | null = null
let isExecuting = false


// ── Fade helpers ───────────────────────────────────────────────────────────
function fadeIn(w: BrowserWindow, durationMs = 150): void {
  const steps = 12
  const delay = Math.round(durationMs / steps)
  let step = 0
  w.setOpacity(0)
  w.show()
  w.focus()
  const t = setInterval(() => {
    step++
    w.setOpacity(Math.min(1, step / steps))
    if (step >= steps) clearInterval(t)
  }, delay)
}

function fadeOut(w: BrowserWindow, durationMs = 100): void {
  const steps = 8
  const delay = Math.round(durationMs / steps)
  let step = 0
  const startOpacity = w.getOpacity()
  const t = setInterval(() => {
    step++
    const next = startOpacity * (1 - step / steps)
    w.setOpacity(Math.max(0, next))
    if (step >= steps) { clearInterval(t); w.hide(); w.setOpacity(1) }
  }, delay)
}

function showWindow(): void {
  if (!win) return
  fadeIn(win)
}

function toggleWindow(): void {
  if (!win) return
  if (win.isVisible() && win.isFocused()) {
    fadeOut(win)
  } else {
    showWindow()
  }
}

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
    show: false,                         // starts hidden — tray-only until Ctrl+Space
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

  // ── Blur → auto-hide (suppressed while actions are executing) ───────────
  win.on('blur', () => { if (!isExecuting) win?.hide() })

  // ── Global hotkey: Double-Tap Space ───────────────────────────────────────
  const v = new GlobalKeyboardListener()
  let lastSpaceTime = 0

  v.addListener(function (e, down) {
    if (e.state === 'DOWN' && e.name === 'SPACE') {
      const now = Date.now()
      // If tapped twice within 400ms
      if (now - lastSpaceTime < 400) {
        toggleWindow()
        lastSpaceTime = 0
      } else {
        lastSpaceTime = now
      }
    }
  })

  // ── System tray ───────────────────────────────────────────────────────────
  const iconPath = path.join(app.getAppPath(), 'src', 'assets', 'icon.png')
  const icon = nativeImage.createFromPath(iconPath)
  tray = new Tray(icon)
  tray.setToolTip('IntentOS — Type your intent')

  const memoryFile = `${process.env.USERPROFILE}\\.intentos\\memory.json`

  const contextMenu = Menu.buildFromTemplate([
    {
      label: 'Show IntentOS',
      click: showWindow,
    },
    { type: 'separator' },
    {
      label: 'Clear Memory',
      click: () => {
        try {
          if (fs.existsSync(memoryFile)) fs.unlinkSync(memoryFile)
          console.log('[tray] memory cleared')
        } catch (e) {
          console.error('[tray] could not clear memory:', e)
        }
      },
    },
    { type: 'separator' },
    {
      label: 'Quit',
      click: () => app.quit(),
    },
  ])

  tray.setContextMenu(contextMenu)
  tray.on('double-click', showWindow)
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
      isExecuting = true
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
            case 'generate_code':
              await generateCode(String(action.payload), action.targetFilePath)
              break
            default:
              console.log(`[main] Unknown action type: '${action.type}' — skipping`)
          }
        } catch (actionErr) {
          // One bad action never stops the rest
          console.error(`[main] action '${action.type}' threw:`, actionErr)
        }
      }

      isExecuting = false

      // ── Persist session to memory ──────────────────────────────────────
      saveSession(text, result.actions)
      const sessionIndex = getRecentSessions(20).length

      // ── Reply to renderer after all actions complete ───────────────────
      sender.send('intent-result', { ...result, sessionIndex })
    })
    .catch((err: unknown) => {
      console.error('[main] intent handler error:', err)
      sender.send('intent-result', {
        actions: [],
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

// Keep the process alive when the window is closed — tray keeps it running
app.on('window-all-closed', () => {
  // Do NOT quit; tray icon keeps the app alive
})

// Unregister hotkeys cleanly before the process exits
app.on('will-quit', () => {
  globalShortcut.unregisterAll()
})
