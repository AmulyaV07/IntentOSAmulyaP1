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
  | 'generate_code'

export interface IntentAction {
  type: ActionType
  payload: string | number
  reason: string
  targetFilePath?: string
}

export interface IntentResult {
  actions: IntentAction[]
  summary: string
}

// ─── System prompt ────────────────────────────────────────────────────────────

const SYSTEM_PROMPT = `You are a Windows automation assistant. Return a JSON array of actions for the user's intent. Each action needs exactly: type, payload, reason (and targetFilePath if type is generate_code). Type must be one of: open_app, open_url, set_volume, enable_focus_assist, disable_focus_assist, open_file, search_youtube, search_web, kill_app, generate_code.

SINGLE APP OPEN RULES — critical, no exceptions:
- "open chrome" → return EXACTLY ONE action: open_app chrome. Nothing else.
- "open spotify" → return EXACTLY ONE action: open_app spotify. Nothing else.
- "open whatsapp" → return EXACTLY ONE action: open_app whatsapp. Nothing else.
- "open discord" → return EXACTLY ONE action: open_app discord. Nothing else.
- When user says open ONE specific app → return ONLY ONE open_app action. NEVER return 2 open_app actions for a single app request.
- NEVER add a second action just to pad the response when a single app open is requested.

MULTI-ACTION RULES — only return multiple actions when the intent clearly requires multiple things:
- User says watch/play video/movie → TWO actions: set_volume payload 40, then search_youtube with the title
- User says study/focus/work mode → TWO actions: enable_focus_assist payload focus, then set_volume payload 30
- User says open a file or folder or document or notes → ONE action: open_file with the name they mentioned
- User says write code or create a project/file for code (e.g. "write binary search in cpp", "create a react component") → ONE action: generate_code. The payload MUST be the specific coding prompt (e.g. "binary search logic in C++"). You MUST also include a 'targetFilePath' property with the requested filename (e.g. "binary_search.cpp", "index.html").

OTHER RULES:
- open_app payload is just the app name in lowercase
- NEVER use open_app for files, folders, documents, or notes
- NEVER use open_file for applications like spotify, whatsapp, chrome, vlc
- Return ONLY raw JSON array, no markdown, no backticks`

// ─── Fallback ─────────────────────────────────────────────────────────────────

const FALLBACK: IntentAction[] = []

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
