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
  const raw = appName.replace(/['"`;\|&<>]/g, '').trim().toLowerCase()

  // ── Named app mappings — resolve common aliases before any search ──────────
  const DIRECT: Record<string, string> = {
    settings:    'ms-settings:',
    calculator:  'calc',
    calc:        'calc',
    notepad:     'notepad',
  }
  const SEARCH_NAME: Record<string, string> = {
    vscode:    'visual studio code',
    'vs code': 'visual studio code',
    code:      'visual studio code',
    word:      'microsoft word',
    excel:     'microsoft excel',
    whatsapp:  'whatsapp',
  }

  // If it has a direct shell command, fire immediately and return
  if (DIRECT[raw]) {
    const target = DIRECT[raw]
    console.log(`[executor] openApp '${raw}' → direct launch: ${target}`)
    const { exec } = await import('child_process')
    exec(`powershell -c "Start-Process '${target}'"`)
    return
  }

  // Resolve search term (use alias if defined, otherwise use raw name)
  const safe = SEARCH_NAME[raw] ?? raw

  console.log(`[executor] openApp searching for: '${safe}'`)

  const cmd = `
    $name = '${safe}'
    $launched = $false
    $startMenuPaths = @(
      "$env:APPDATA\\Microsoft\\Windows\\Start Menu\\Programs",
      "C:\\ProgramData\\Microsoft\\Windows\\Start Menu\\Programs"
    )

    # Step 1a — Search Start Menu for exact *.lnk match
    $lnk = Get-ChildItem -Path $startMenuPaths -Recurse \`
      -Filter "*$name*.lnk" -ErrorAction SilentlyContinue |
      Select-Object -First 1
    if ($lnk) {
      Write-Output "Step1a found: $($lnk.FullName)"
      Start-Process $lnk.FullName
      $launched = $true
    }

    # Step 1b — Fallback: search Start Menu without extension (broader match)
    if (-not $launched) {
      $any = Get-ChildItem -Path $startMenuPaths -Recurse \`
        -Filter "*$name*" -ErrorAction SilentlyContinue |
        Where-Object { -not $_.PSIsContainer } |
        Select-Object -First 1
      if ($any) {
        Write-Output "Step1b found: $($any.FullName)"
        Start-Process $any.FullName
        $launched = $true
      }
    }

    # Step 2 — Search WindowsApps folder for Store apps
    if (-not $launched) {
      $store = Get-ChildItem -Path "$env:USERPROFILE\\AppData\\Local\\Microsoft\\WindowsApps" \`
        -Filter "*$name*.exe" -ErrorAction SilentlyContinue |
        Select-Object -First 1
      if ($store) {
        Write-Output "Step2 (WindowsApps) found: $($store.FullName)"
        Start-Process $store.FullName
        $launched = $true
      }
    }

    # Step 3 — Direct Start-Process for PATH apps
    if (-not $launched) {
      try {
        Start-Process $name -ErrorAction Stop
        $launched = $true
        Write-Output "Step3 (PATH direct): launched $name"
      } catch {}
    }

    # Step 4 — Last resort: crawl .exe in install directories
    if (-not $launched) {
      $exe = Get-ChildItem \`
        -Path "$env:LOCALAPPDATA", "$env:PROGRAMFILES", "$env:PROGRAMFILES(X86)" \`
        -Recurse -Filter "*$name*.exe" -ErrorAction SilentlyContinue |
        Where-Object { $_.Name -notmatch 'unins|setup|update|crash|helper' } |
        Select-Object -First 1
      if ($exe) {
        Write-Output "Step4 (exe crawl) found: $($exe.FullName)"
        Start-Process $exe.FullName
        $launched = $true
      }
    }

    if (-not $launched) {
      Write-Output "trying direct launch: $name"
      Start-Process $name
    }
  `

  try {
    const out = await run(cmd)
    console.log(`[executor] openApp '${safe}':`, out || 'done')
  } catch (err) {
    console.error(`[executor] openApp '${safe}' all steps failed:`, err)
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

// ─── 10. Generate Code ─────────────────────────────────────────────────────────

export async function generateCode(prompt: string, filename?: string): Promise<void> {
  console.log('[executor] Executing generateCode:', prompt, filename)

  try {
    const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.GROQ_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'llama-3.3-70b-versatile',
        messages: [
          { role: 'system', content: 'You are a master coder. Output ONLY the raw code for the requested functionality. NO markdown formatting, NO backticks, NO explanations, NO surrounding text. Just the exact raw text that should be written to the file.' },
          { role: 'user', content: prompt },
        ],
        temperature: 0.2,
        max_tokens: 2000,
      }),
    })

    if (!res.ok) {
      console.error('[executor] generateCode API error:', await res.text())
      return
    }

    const data = await res.json() as { choices: Array<{ message: { content: string } }> }
    let code = data.choices[0].message.content.trim()

    // Remove any accidental markdown blocks that the LLM might stubbornly include
    if (code.startsWith('\`\`\`')) {
      const lines = code.split('\\n')
      lines.shift()
      if (lines[lines.length - 1].trim() === '\`\`\`') lines.pop()
      code = lines.join('\\n')
    }

    const fs = require('fs')
    const path = require('path')

    let safeFilename = ''
    if (filename) {
      safeFilename = filename.replace(/['"`;|&<>]/g, '').trim()
    } else {
      let ext = '.txt'
      const p = prompt.toLowerCase()
      if (p.includes('cpp') || p.includes('c++')) ext = '.cpp'
      else if (p.includes(' c ') || p.endsWith(' c')) ext = '.c'
      else if (p.includes('python') || p.includes('.py')) ext = '.py'
      else if (p.includes('javascript') || p.includes(' js ')) ext = '.js'
      else if (p.includes('typescript') || p.includes(' ts ')) ext = '.ts'
      else if (p.includes('html')) ext = '.html'
      
      safeFilename = 'generated_code_' + Date.now().toString().slice(-6) + ext
    }

    const desktopFolder = path.join(process.env.USERPROFILE || '', 'Desktop', 'IntentOS_Projects')
    
    if (!fs.existsSync(desktopFolder)) {
      fs.mkdirSync(desktopFolder, { recursive: true })
    }

    const fullPath = path.join(desktopFolder, safeFilename)
    fs.writeFileSync(fullPath, code, 'utf-8')
    console.log(`[executor] generateCode: wrote ${code.length} bytes to ${fullPath}`)

    // Open it in VS Code as requested
    try {
      await run(`code "${fullPath}"`)
    } catch {
      await openFile(fullPath)
    }

  } catch (err) {
    console.error('[executor] generateCode error:', err)
  }
}
