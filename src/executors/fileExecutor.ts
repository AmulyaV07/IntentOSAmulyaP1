import { exec } from 'child_process'
import fs from 'fs'
import path from 'path'
import os from 'os'

// ─── Locations to search (in order) ──────────────────────────────────────────

const home = os.homedir() // e.g. C:\Users\91766

const SEARCH_LOCATIONS = [
  path.join(home, 'Desktop'),
  path.join(home, 'Documents'),
  path.join(home, 'Downloads'),
  path.join(home, 'OneDrive', 'Desktop'),
  path.join(home, 'OneDrive', 'Documents'),
]

// ─── Exec helper (uses cmd.exe — required for `start` shell builtin) ──────────

function runCmd(cmd: string): Promise<string> {
  return new Promise((resolve, reject) => {
    console.log('[fileExecutor] cmd:', cmd)
    exec(cmd, { shell: 'cmd.exe' }, (error, stdout, stderr) => {
      if (error) {
        console.error('[fileExecutor] cmd error:', stderr || error.message)
        reject(new Error(stderr || error.message))
      } else {
        console.log('[fileExecutor] cmd output:', stdout.trim() || '(no output)')
        resolve(stdout.trim())
      }
    })
  })
}

// ─── 1. openFile — open a fully-qualified path directly ───────────────────────

export async function openFile(filePath: string): Promise<void> {
  console.log('[fileExecutor] openFile:', filePath)
  try {
    // Use explorer.exe for folders, start for files — Start "" handles both
    await runCmd(`start "" "${filePath}"`)
    console.log(`[fileExecutor] openFile: '${filePath}' opened`)
  } catch (err) {
    console.error('[fileExecutor] openFile error:', err)
  }
}

// ─── 2. findAndOpenFile — fuzzy search across common locations ────────────────

export async function findAndOpenFile(filename: string): Promise<void> {
  console.log('[fileExecutor] findAndOpenFile:', filename)

  const term = filename.toLowerCase().replace(/\s+/g, '')

  for (const location of SEARCH_LOCATIONS) {
    // Skip locations that don't exist on this machine
    if (!fs.existsSync(location)) {
      console.log('[fileExecutor] location not found, skipping:', location)
      continue
    }

    let entries: string[]
    try {
      entries = fs.readdirSync(location)
    } catch {
      console.log('[fileExecutor] cannot read:', location)
      continue
    }

    // Case-insensitive, space-normalised partial match
    const match = entries.find((entry) =>
      entry.toLowerCase().replace(/\s+/g, '').includes(term),
    )

    if (match) {
      const fullPath = path.join(location, match)
      console.log(`[fileExecutor] found '${match}' in ${location}`)
      await openFile(fullPath)
      return
    }
  }

  // ── Not found anywhere — fall back to Google search ───────────────────────
  console.log(`[fileExecutor] '${filename}' not found in any location — opening web search`)
  const encoded = encodeURIComponent(filename)
  const searchUrl = `https://www.google.com/search?q=${encoded}`
  try {
    await runCmd(`start "" "${searchUrl}"`)
  } catch (err) {
    console.error('[fileExecutor] fallback search error:', err)
  }
}

// ─── 3. smartOpen — main entry point called by the action router ──────────────

export async function smartOpen(payload: string): Promise<void> {
  console.log('[fileExecutor] smartOpen:', payload)

  const p = payload.trim()

  // Full Windows path (absolute) — open directly
  if (/^[A-Za-z]:[/\\]/.test(p)) {
    await openFile(p)
    return
  }

  // Known file extension — search by filename
  const FILE_EXTS = ['.pdf', '.docx', '.txt', '.xlsx', '.pptx', '.doc', '.csv', '.zip']
  if (FILE_EXTS.some((ext) => p.toLowerCase().endsWith(ext))) {
    await findAndOpenFile(p)
    return
  }

  // Otherwise treat as folder/generic name — fuzzy search
  await findAndOpenFile(p)
}
