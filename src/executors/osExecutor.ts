import { exec } from 'child_process'

// ─── Promisified exec helper ──────────────────────────────────────────────────

export function run(cmd: string): Promise<string> {
  return new Promise((resolve, reject) => {
    console.log('[run] PowerShell cmd:', cmd.trim().slice(0, 120))
    exec(cmd, { shell: 'powershell.exe' }, (error, stdout, stderr) => {
      if (error) {
        console.error('[run] PowerShell error:', stderr || error.message)
        reject(new Error(stderr || error.message))
      } else {
        console.log('[run] PowerShell output:', stdout.trim() || '(no output)')
        resolve(stdout.trim())
      }
    })
  })
}

// ─── 1. Set system volume (percent: 0–100) ────────────────────────────────────

export async function setVolume(percent: number): Promise<void> {
  console.log('[executor] Executing setVolume:', percent)
  const steps = Math.round(Math.max(0, Math.min(100, percent)) / 2)
  const cmd = `
    $sh = New-Object -ComObject WScript.Shell
    for ($i = 0; $i -lt 50; $i++) { $sh.SendKeys([char]174) }
    Start-Sleep -Milliseconds 300
    for ($i = 0; $i -lt ${steps}; $i++) { $sh.SendKeys([char]175) }
  `
  try {
    await run(cmd)
    console.log(`[executor] setVolume: done — ${percent}% (${steps} key presses)`)
  } catch (err) {
    console.error('[executor] setVolume error:', err)
  }
}

// ─── 2. Enable Focus Assist (suppress toasts) ─────────────────────────────────

export async function enableFocusAssist(): Promise<void> {
  console.log('[executor] Executing enableFocusAssist')
  const cmd = `Set-ItemProperty -Path 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Notifications\\Settings' -Name 'NOC_GLOBAL_SETTING_TOASTS_ENABLED' -Value 0`
  try {
    await run(cmd)
    console.log('[executor] enableFocusAssist: toasts disabled')
  } catch (err) {
    console.error('[executor] enableFocusAssist error:', err)
  }
}

// ─── 3. Disable Focus Assist (restore toasts) ─────────────────────────────────

export async function disableFocusAssist(): Promise<void> {
  console.log('[executor] Executing disableFocusAssist')
  const cmd = `Set-ItemProperty -Path 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Notifications\\Settings' -Name 'NOC_GLOBAL_SETTING_TOASTS_ENABLED' -Value 1`
  try {
    await run(cmd)
    console.log('[executor] disableFocusAssist: toasts restored')
  } catch (err) {
    console.error('[executor] disableFocusAssist error:', err)
  }
}

// ─── 4. Open application by name ──────────────────────────────────────────────

export async function openApp(appName: string): Promise<void> {
  console.log('[executor] Executing openApp:', appName)
  const safe = appName.replace(/['"`;|&<>]/g, '').trim()
  const cmd = `Start-Process '${safe}'`
  try {
    await run(cmd)
    console.log(`[executor] openApp: '${safe}' launched`)
  } catch (err) {
    console.error(`[executor] openApp '${safe}' error:`, err)
  }
}

// ─── 5. Kill application by name ──────────────────────────────────────────────

export async function killApp(appName: string): Promise<void> {
  console.log('[executor] Executing killApp:', appName)
  const safe = appName.replace(/['"`;|&<>]/g, '').trim()
  const exeName = safe.endsWith('.exe') ? safe : `${safe}.exe`
  const cmd = `taskkill /IM "${exeName}" /F`
  try {
    await run(cmd)
    console.log(`[executor] killApp: '${exeName}' terminated`)
  } catch (err) {
    console.error(`[executor] killApp '${exeName}' error:`, err)
  }
}

// ─── 6. Open URL in default browser ───────────────────────────────────────────

export async function openUrl(url: string): Promise<void> {
  console.log('[executor] Executing openUrl:', url)
  const safe = url.replace(/['"`;|&<>]/g, '').trim()
  const cmd = `Start-Process '${safe}'`
  try {
    await run(cmd)
    console.log(`[executor] openUrl: '${safe}' opened`)
  } catch (err) {
    console.error(`[executor] openUrl '${safe}' error:`, err)
  }
}

// ─── 7. Search YouTube ─────────────────────────────────────────────────────────

export async function searchYouTube(query: string): Promise<void> {
  console.log('[executor] Executing searchYouTube:', query)
  const encoded = encodeURIComponent(query)
  const url = `https://www.youtube.com/results?search_query=${encoded}`
  await openUrl(url)
}

// ─── 8. Search the web (Google) ───────────────────────────────────────────────

export async function searchWeb(query: string): Promise<void> {
  console.log('[executor] Executing searchWeb:', query)
  const encoded = encodeURIComponent(query)
  const url = `https://www.google.com/search?q=${encoded}`
  await openUrl(url)
}

// ─── 9. Open file by path ─────────────────────────────────────────────────────

export async function openFile(filePath: string): Promise<void> {
  console.log('[executor] Executing openFile:', filePath)
  const safe = filePath.replace(/['"`;|&<>]/g, '').trim()
  const cmd = `Start-Process '${safe}'`
  try {
    await run(cmd)
    console.log(`[executor] openFile: '${safe}' opened`)
  } catch (err) {
    console.error(`[executor] openFile '${safe}' error:`, err)
  }
}
