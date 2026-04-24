// ─── Types ────────────────────────────────────────────────────────────────────

export type ActionType =
  | 'open_app'
  | 'open_url'
  | 'set_volume'
  | 'enable_focus_assist'
  | 'disable_focus_assist'
  | 'open_file'
  | 'search_youtube'
  | 'search_web'
  | 'kill_app'

export interface IntentAction {
  type: ActionType
  payload: string | number
  reason: string
}

export interface IntentResult {
  actions: IntentAction[]
  summary: string
}

// ─── System prompt ────────────────────────────────────────────────────────────

const SYSTEM_PROMPT = `You are an intent parser for a Windows desktop automation system. Given a user's plain English intent, return a JSON array of action steps that cover ALL necessary actions to fully complete the intent.

CRITICAL RULES:
- NEVER use open_app for any document, PDF, notes, or file — ALWAYS use open_file
- open_app is ONLY for software applications: chrome, spotify, vlc, code, steam, discord, notepad
- If user says "open my notes", "open PDF", "open document", "open sem 2" — ALWAYS use open_file
- For open_file, set payload to the exact file/folder name the user mentioned, e.g. "sem 2 notes", "maths notes", "resume.pdf"

Rules:
- For ANY movie/video/music/entertainment intent: ALWAYS include set_volume with payload 40 as the FIRST action
- For ANY study/work/focus intent: ALWAYS include enable_focus_assist as the FIRST action
- For opening apps: use open_app with just the executable name (chrome, spotify, code, vlc, steam, discord, notepad)
- Never use open_app for opening documents, PDFs, notes, or files — always use open_file. open_app is ONLY for applications
- For opening files or folders: use open_file with ONLY the file or folder name the user mentioned (e.g., "sem 2 notes", "resume.pdf", "downloads") — do NOT include a full Windows path
- For YouTube: use search_youtube with the search query as payload
- For web search: use search_web with the query
- Always return 2-4 actions per intent, never just 1

Each step must have: type (one of: open_app, open_url, set_volume, enable_focus_assist, disable_focus_assist, open_file, search_youtube, search_web, kill_app), payload (string or number), reason (one short sentence)
Return ONLY a raw JSON array. No markdown, no backticks, no explanation.`

// ─── Fallback ─────────────────────────────────────────────────────────────────

const FALLBACK: IntentAction[] = [
  {
    type: 'search_web',
    payload: 'how to fix intent',
    reason: 'Fallback due to error',
  },
]

// ─── Main function ────────────────────────────────────────────────────────────

export async function parseIntent(
  userInput: string,
  context: string,
): Promise<IntentResult> {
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
          { role: 'system', content: SYSTEM_PROMPT },
          {
            role: 'user',
            content: `Intent: ${userInput}\nRecent activity: ${context}`,
          },
        ],
        temperature: 0.3,
        max_tokens: 500,
      }),
    })

    if (!res.ok) {
      const errBody = await res.text()
      console.error('[engine] Groq API error:', res.status, errBody)
      return { actions: FALLBACK, summary: 'API error — fallback used' }
    }

    const data = (await res.json()) as {
      choices: Array<{ message: { content: string } }>
    }

    const raw = data.choices[0].message.content.trim()
    const actions = JSON.parse(raw) as IntentAction[]

    if (!Array.isArray(actions) || actions.length === 0) {
      return { actions: FALLBACK, summary: 'Empty response — fallback used' }
    }

    const summary =
      actions.length === 1
        ? `1 action: ${actions[0].type}`
        : `${actions.length} actions: ${actions.map((a) => a.type).join(', ')}`

    return { actions, summary }
  } catch (err) {
    console.error('[engine] parseIntent error:', err)
    return { actions: FALLBACK, summary: 'Exception — fallback used' }
  }
}
