import { handleAssistant } from './_lib/assistant'
import { callGemini } from './_lib/gemini'
import { verifyIdToken } from './_lib/verifyToken'

const json = (body: unknown, status: number) => Response.json(body, { status })

export default {
  async fetch(request: Request): Promise<Response> {
    const apiKey = process.env.GEMINI_API_KEY
    if (!apiKey) return json({ error: 'ai_failed' }, 500)
    const model = process.env.GEMINI_MODEL ?? 'gemini-flash-latest'
    const projectId = process.env.VITE_FIREBASE_PROJECT_ID ?? ''
    return handleAssistant(request, {
      verify: (token) => verifyIdToken(token, projectId),
      callGemini: (input) => callGemini(input, { apiKey, model, fetch }),
    })
  },
}
