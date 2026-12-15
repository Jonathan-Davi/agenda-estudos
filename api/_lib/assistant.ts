// Contrato HTTP de POST /api/assistente. O app (src/features/assistant/) mantém uma cópia destes tipos:
// não importa código de servidor. Se mudar aqui, mude lá.
export type ChatMessage = { role: 'user' | 'assistant'; text: string }
export type AssistantRequest = { messages: ChatMessage[]; context: string }
export type AssistantReply = { text: string; proposals: { kind: 'conteudo'; summary: string; content: unknown }[] }

export const LIMITS = { messages: 20, messageChars: 4000, contextChars: 60000 }

/** A IA recusou por limite de uso (HTTP 429 do Gemini). */
export class RateLimitError extends Error {
  constructor() {
    super('rate_limited')
  }
}

export type AssistantDeps = {
  /** Confere o ID token e devolve o uid; lança se for inválido. */
  verify(token: string): Promise<string>
  callGemini(input: AssistantRequest): Promise<AssistantReply>
}

const json = (body: unknown, status: number) => Response.json(body, { status })

function parseRequest(body: unknown): AssistantRequest | null {
  if (typeof body !== 'object' || body === null) return null
  const { messages, context } = body as Record<string, unknown>
  if (typeof context !== 'string' || context.length > LIMITS.contextChars) return null
  if (!Array.isArray(messages) || messages.length < 1 || messages.length > LIMITS.messages) return null
  const clean: ChatMessage[] = []
  for (const m of messages) {
    if (typeof m !== 'object' || m === null) return null
    const { role, text } = m as Record<string, unknown>
    if (role !== 'user' && role !== 'assistant') return null
    if (typeof text !== 'string' || text.length > LIMITS.messageChars) return null
    if (text.trim() === '') return null
    clean.push({ role, text })
  }
  return { messages: clean, context }
}

export async function handleAssistant(req: Request, deps: AssistantDeps): Promise<Response> {
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405)

  const auth = req.headers.get('authorization') ?? ''
  const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : ''
  if (!token) return json({ error: 'unauthorized' }, 401)
  try {
    await deps.verify(token)
  } catch {
    return json({ error: 'unauthorized' }, 401)
  }

  let body: unknown
  try {
    body = await req.json()
  } catch {
    return json({ error: 'bad_request' }, 400)
  }
  const input = parseRequest(body)
  if (!input) return json({ error: 'bad_request' }, 400)

  try {
    return json(await deps.callGemini(input), 200)
  } catch (e) {
    if (e instanceof RateLimitError) return json({ error: 'rate_limited' }, 429)
    // Só o nome e a mensagem do erro: nunca o token nem a chave.
    const detail = e instanceof Error ? `${e.name === 'Error' ? '' : `${e.name}: `}${e.message}` : String(e)
    console.error('[assistente]', detail)
    return json({ error: 'ai_failed', detail: detail.slice(0, 200) }, 502)
  }
}
