import { exec } from 'child_process'
import * as fs from 'fs'
import * as path from 'path'

const run = (cmd: string): Promise<string> =>
  new Promise((resolve, reject) => {
    exec(cmd, (err, stdout, stderr) => {
      if (err) reject(stderr || err.message)
      else resolve(stdout)
    })
  })

const SEARCH_ROOTS = [
  process.env.USERPROFILE + '\\Desktop',
  process.env.USERPROFILE + '\\Documents',
  process.env.USERPROFILE + '\\Downloads',
  process.env.USERPROFILE + '\\OneDrive\\Desktop',
  process.env.USERPROFILE + '\\OneDrive\\Documents',
  process.env.USERPROFILE + '\\OneDrive\\Downloads',
]

function searchRecursive(dir: string, term: string, depth = 0): string | null {
  if (depth > 3) return null
  let items: fs.Dirent[]
  try { items = fs.readdirSync(dir, { withFileTypes: true }) }
  catch { return null }

  // first pass — exact contains match at this level
  for (const item of items) {
    if (item.name.toLowerCase().includes(term.toLowerCase())) {
      return path.join(dir, item.name)
    }
  }

  // second pass — go into subfolders
  for (const item of items) {
    if (item.isDirectory() && !item.name.startsWith('.') && !item.name.startsWith('$')) {
      const found = searchRecursive(path.join(dir, item.name), term, depth + 1)
      if (found) return found
    }
  }
  return null
}

export async function smartOpen(payload: string): Promise<void> {
  console.log('smartOpen called with:', payload)

  // try to find it
  let foundPath: string | null = null
  for (const root of SEARCH_ROOTS) {
    foundPath = searchRecursive(root, payload)
    if (foundPath) break
  }

  if (foundPath) {
    console.log('Found at:', foundPath)
    await run(`powershell -c "Invoke-Item '${foundPath.replace(/'/g, "''")}'"`).catch(e => {
      // fallback if Invoke-Item fails
      exec(`explorer "${foundPath}"`)
    })
  } else {
    console.log('Not found, opening explorer to search')
    exec(`explorer /root,"${SEARCH_ROOTS[1]}"`)
  }
}

export async function openFile(filePath: string): Promise<void> {
  await run(`powershell -c "Invoke-Item '${filePath.replace(/'/g, "''")}'"`).catch(() => {
    exec(`explorer "${filePath}"`)
  })
}
