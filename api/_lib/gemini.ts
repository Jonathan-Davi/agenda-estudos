import { RateLimitError, type AssistantReply, type AssistantRequest } from './assistant.js'

export type GeminiInput = AssistantRequest
export type GeminiOptions = {
  apiKey: string
  model: string
  /** Modelo mais leve, usado quando o principal está sobrecarregado (5xx) ou demora demais. */
  fallbackModel?: string
  fetch: typeof fetch
}

/** Erro que vale tentar de novo em outro modelo: sobrecarga do Google ou tempo esgotado. */
class TransientError extends Error {}

export const FALLBACK_TEXT = 'Não consegui responder agora.'

const INSTRUCTIONS = `Você é o assistente de estudos do app Agenda de Estudos. Responda sempre em português do Brasil, de forma curta e direta.
Você NÃO grava nada: quando o usuário pedir para criar trilhas, matérias, tópicos ou cartões, use a função propor_conteudo para PROPOR o conteúdo. O usuário decide se cria. Para conversa simples, responda só com texto.
Regras das propostas:
- Cartões têm pergunta curta e resposta objetiva.
- Use exatamente os nomes de trilha, matéria e tópico que já existem (listados abaixo) quando o pedido se referir a eles. Toda matéria vai dentro de uma trilha; informe sempre o nome e o tipo (faculdade ou concurso) da trilha.
- Não invente conteúdo jurídico duvidoso; na dúvida, diga que não tem certeza.
- Respeite os limites: até 3 trilhas, 30 matérias, 300 tópicos e 100 cartões por proposta.
Trilhas, matérias e tópicos atuais do usuário:`

const FUNCTION_NAME = 'propor_conteudo'

const proposeFunction = {
  name: FUNCTION_NAME,
  description:
    'Propõe trilhas, matérias, tópicos e cartões (pergunta e resposta) para o usuário revisar e criar. Não grava nada sozinha.',
  parameters: {
    type: 'OBJECT',
    properties: {
      resumo: { type: 'STRING', description: 'Texto curto explicando a proposta ao usuário.' },
      trilhas: {
        type: 'ARRAY',
        items: {
          type: 'OBJECT',
          properties: {
            name: { type: 'STRING', description: 'Nome da trilha.' },
            type: { type: 'STRING', enum: ['faculdade', 'concurso'] },
            subjects: {
              type: 'ARRAY',
              items: {
                type: 'OBJECT',
                properties: {
                  name: { type: 'STRING', description: 'Nome da matéria.' },
                  topics: { type: 'ARRAY', items: { type: 'STRING' }, description: 'Títulos dos tópicos.' },
                  cards: {
                    type: 'ARRAY',
                    items: {
                      type: 'OBJECT',
                      properties: {
                        front: { type: 'STRING', description: 'Pergunta.' },
                        back: { type: 'STRING', description: 'Resposta.' },
                        topic: { type: 'STRING', description: 'Título do tópico do cartão (opcional).' },
                      },
                      required: ['front', 'back'],
                    },
                  },
                },
                required: ['name'],
              },
            },
          },
          required: ['name', 'type', 'subjects'],
        },
      },
    },
    required: ['resumo', 'trilhas'],
  },
}

type Part = { text?: string; functionCall?: { name?: string; args?: { resumo?: unknown; trilhas?: unknown } } }
type GeminiResponse = { candidates?: { content?: { parts?: Part[] } }[] }

export async function callGemini(input: GeminiInput, opts: GeminiOptions): Promise<AssistantReply> {
  let res: Response
  if (opts.fallbackModel) {
    // Os dois cabem nos 60 s da função na Vercel (vercel.json).
    try {
      res = await request(input, opts, opts.model, true, 25000)
    } catch (e) {
      if (!(e instanceof TransientError)) throw e
      res = await request(input, opts, opts.fallbackModel, false, 30000)
    }
  } else {
    res = await request(input, opts, opts.model, true, 55000)
  }

  const data = (await res.json()) as GeminiResponse
  const parts = data.candidates?.[0]?.content?.parts ?? []
  const text = parts.map((p) => p.text ?? '').join('').trim()
  const proposals: AssistantReply['proposals'] = []
  for (const p of parts) {
    if (p.functionCall?.name !== FUNCTION_NAME) continue
    const { resumo, trilhas } = p.functionCall.args ?? {}
    proposals.push({ kind: 'conteudo', summary: typeof resumo === 'string' ? resumo : '', content: { tracks: trilhas } })
  }
  if (!text && proposals.length === 0) return { text: FALLBACK_TEXT, proposals: [] }
  return { text, proposals }
}

async function request(input: GeminiInput, opts: GeminiOptions, model: string, lowThinking: boolean, timeoutMs: number) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`
  let res: Response
  try {
    res = await opts.fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': opts.apiKey },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: `${INSTRUCTIONS}\n${input.context}` }] },
        contents: input.messages.map((m) => ({
          role: m.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: m.text }],
        })),
        tools: [{ functionDeclarations: [proposeFunction] }],
        toolConfig: { functionCallingConfig: { mode: 'AUTO' } },
        // Pensar pouco: com o padrão, respostas com proposta passavam de 30 s. O modelo leve não recebe esta config.
        ...(lowThinking ? { generationConfig: { thinkingConfig: { thinkingLevel: 'low' } } } : {}),
      }),
      signal: AbortSignal.timeout(timeoutMs),
    })
  } catch (e) {
    if (e instanceof Error && e.name === 'TimeoutError') throw new TransientError(`TimeoutError em ${model}`)
    throw e
  }
  if (res.status === 429) throw new RateLimitError()
  if (!res.ok) {
    // A mensagem de erro do Google ajuda a achar a causa no log; ela não traz a chave.
    const body = (await res.json().catch(() => null)) as { error?: { message?: unknown } } | null
    const message = typeof body?.error?.message === 'string' ? body.error.message : ''
    const text = `Gemini HTTP ${res.status}${message ? `: ${message}` : ''}`
    throw res.status >= 500 ? new TransientError(`${text} (${model})`) : new Error(text)
  }
  return res
}
