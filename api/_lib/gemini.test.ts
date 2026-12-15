import { describe, expect, it, vi } from 'vitest'
import { RateLimitError } from './assistant.js'
import { callGemini } from './gemini.js'

const input = {
  messages: [
    { role: 'user' as const, text: 'oi' },
    { role: 'assistant' as const, text: 'olá' },
    { role: 'user' as const, text: 'faz cartões' },
  ],
  context: 'Trilha X',
}

function fakeFetch(status: number, json: unknown) {
  return vi.fn(async (_url: string | URL | Request, _init?: RequestInit) =>
    new Response(JSON.stringify(json), { status, headers: { 'content-type': 'application/json' } }),
  )
}

const opts = (f: ReturnType<typeof fakeFetch>) => ({ apiKey: 'KEY', model: 'modelo-x', fetch: f as unknown as typeof fetch })

describe('callGemini', () => {
  it('monta o pedido: chave no header, função, papéis e contexto', async () => {
    const f = fakeFetch(200, { candidates: [{ content: { parts: [{ text: 'ok' }] } }] })
    await callGemini(input, opts(f))
    const [url, init] = f.mock.calls[0]
    expect(String(url)).toBe('https://generativelanguage.googleapis.com/v1beta/models/modelo-x:generateContent')
    expect((init!.headers as Record<string, string>)['x-goog-api-key']).toBe('KEY')
    expect(String(url)).not.toContain('KEY')
    expect(init!.signal).toBeDefined()
    const sent = JSON.parse(String(init!.body))
    expect(sent.generationConfig).toEqual({ thinkingConfig: { thinkingLevel: 'low' } })
    const body = JSON.parse(init!.body as string)
    expect(body.tools[0].functionDeclarations[0].name).toBe('propor_conteudo')
    expect(body.toolConfig.functionCallingConfig.mode).toBe('AUTO')
    expect(body.contents.map((c: { role: string }) => c.role)).toEqual(['user', 'model', 'user'])
    expect(body.contents[1].parts[0].text).toBe('olá')
    expect(body.systemInstruction.parts[0].text).toContain('Trilha X')
    const params = body.tools[0].functionDeclarations[0].parameters
    expect(params.properties.resumo.type).toBe('STRING')
    expect(params.properties.trilhas.type).toBe('ARRAY')
  })

  it('texto + 2 chamadas de função → 2 propostas', async () => {
    const args = (n: string) => ({ resumo: `r${n}`, trilhas: [{ name: n, type: 'concurso', subjects: [] }] })
    const f = fakeFetch(200, {
      candidates: [
        {
          content: {
            parts: [
              { text: 'Segue' },
              { text: ' a proposta.' },
              { functionCall: { name: 'propor_conteudo', args: args('A') } },
              { functionCall: { name: 'propor_conteudo', args: args('B') } },
              { functionCall: { name: 'outra', args: {} } },
            ],
          },
        },
      ],
    })
    const r = await callGemini(input, opts(f))
    expect(r.text).toBe('Segue a proposta.')
    expect(r.proposals).toEqual([
      { kind: 'conteudo', summary: 'rA', content: { tracks: args('A').trilhas } },
      { kind: 'conteudo', summary: 'rB', content: { tracks: args('B').trilhas } },
    ])
  })

  it('HTTP 429 → RateLimitError', async () => {
    const f = fakeFetch(429, { error: {} })
    await expect(callGemini(input, opts(f))).rejects.toBeInstanceOf(RateLimitError)
  })

  it('outro HTTP de erro → lança erro comum', async () => {
    const f = fakeFetch(500, {})
    const p = callGemini(input, opts(f))
    await expect(p).rejects.toThrow()
    await expect(p).rejects.not.toBeInstanceOf(RateLimitError)
  })

  it('erro HTTP leva o status e a mensagem do Google, nunca a chave', async () => {
    const f = fakeFetch(404, { error: { message: 'models/modelo-x is not found' } })
    const p = callGemini(input, opts(f))
    await expect(p).rejects.toThrow('Gemini HTTP 404: models/modelo-x is not found')
    await expect(p).rejects.not.toThrow(/KEY/)
  })

  it('modelo sobrecarregado (503) → tenta o modelo leve, sem config de raciocínio', async () => {
    const f = vi.fn(async (url: string | URL | Request, _init?: RequestInit) =>
      String(url).includes('modelo-x:')
        ? new Response(JSON.stringify({ error: { message: 'high demand' } }), { status: 503 })
        : new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: 'ok leve' }] } }] }), { status: 200 }),
    )
    const r = await callGemini(input, { ...opts(f as never), fallbackModel: 'leve-y' })
    expect(r.text).toBe('ok leve')
    expect(String(f.mock.calls[1][0])).toContain('/models/leve-y:generateContent')
    expect(JSON.parse(String(f.mock.calls[1][1]!.body)).generationConfig).toBeUndefined()
  })

  it('tempo esgotado no primeiro modelo → tenta o modelo leve', async () => {
    const f = vi.fn(async (url: string | URL | Request, _init?: RequestInit) => {
      if (String(url).includes('modelo-x:')) throw new DOMException('timeout', 'TimeoutError')
      return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: 'ok' }] } }] }), { status: 200 })
    })
    const r = await callGemini(input, { ...opts(f as never), fallbackModel: 'leve-y' })
    expect(r.text).toBe('ok')
  })

  it('erro de pedido (400) não troca de modelo', async () => {
    const f = fakeFetch(400, { error: { message: 'bad' } })
    await expect(callGemini(input, { ...opts(f), fallbackModel: 'leve-y' })).rejects.toThrow('Gemini HTTP 400: bad')
    expect(f).toHaveBeenCalledTimes(1)
  })

  it('sem candidatos → "Não consegui responder agora."', async () => {
    const r = await callGemini(input, opts(fakeFetch(200, { candidates: [] })))
    expect(r).toEqual({ text: 'Não consegui responder agora.', proposals: [] })
    const r2 = await callGemini(input, opts(fakeFetch(200, {})))
    expect(r2.text).toBe('Não consegui responder agora.')
  })

  it('bloqueada por segurança → "Não consegui responder agora."', async () => {
    const f = fakeFetch(200, { candidates: [{ finishReason: 'SAFETY' }] })
    const r = await callGemini(input, opts(f))
    expect(r).toEqual({ text: 'Não consegui responder agora.', proposals: [] })
  })
})
