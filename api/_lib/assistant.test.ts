import { describe, expect, it, vi } from 'vitest'
import { handleAssistant, RateLimitError, type AssistantReply } from './assistant.js'

const reply: AssistantReply = { text: 'oi', proposals: [] }

function deps(over: Partial<Parameters<typeof handleAssistant>[1]> = {}) {
  return {
    verify: vi.fn(async () => 'uid1'),
    callGemini: vi.fn(async () => reply),
    ...over,
  }
}

function req(body: unknown, init: { method?: string; token?: string | null } = {}) {
  const headers: Record<string, string> = { 'content-type': 'application/json' }
  if (init.token !== null) headers.authorization = `Bearer ${init.token ?? 'tok'}`
  return new Request('https://x.test/api/assistente', {
    method: init.method ?? 'POST',
    headers,
    body: init.method === 'GET' ? undefined : JSON.stringify(body),
  })
}

const ok = { messages: [{ role: 'user', text: 'oi' }], context: 'ctx' }

describe('handleAssistant', () => {
  it('só aceita POST', async () => {
    const res = await handleAssistant(req(ok, { method: 'GET' }), deps())
    expect(res.status).toBe(405)
  })

  it('sem token → 401 e não chama a IA', async () => {
    const d = deps()
    const res = await handleAssistant(req(ok, { token: null }), d)
    expect(res.status).toBe(401)
    expect(await res.json()).toEqual({ error: 'unauthorized' })
    expect(d.callGemini).not.toHaveBeenCalled()
  })

  it('token inválido → 401 e não chama a IA', async () => {
    const d = deps({ verify: vi.fn(async () => { throw new Error('ruim') }) })
    const res = await handleAssistant(req(ok), d)
    expect(res.status).toBe(401)
    expect(d.callGemini).not.toHaveBeenCalled()
  })

  it('mensagem vazia (ou só espaços) → 400', async () => {
    for (const text of ['', '  \n ']) {
      const d = deps()
      const res = await handleAssistant(req({ messages: [{ role: 'user', text }], context: '' }), d)
      expect(res.status).toBe(400)
      expect(d.callGemini).not.toHaveBeenCalled()
    }
  })

  it('21 mensagens → 400', async () => {
    const messages = Array.from({ length: 21 }, () => ({ role: 'user', text: 'a' }))
    const res = await handleAssistant(req({ messages, context: '' }), deps())
    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: 'bad_request' })
  })

  it('mensagem com mais de 4000 caracteres, contexto grande, papel ou corpo inválido → 400', async () => {
    const bad = [
      { messages: [{ role: 'user', text: 'a'.repeat(4001) }], context: '' },
      { messages: [{ role: 'user', text: 'a' }], context: 'a'.repeat(60001) },
      { messages: [{ role: 'system', text: 'a' }], context: '' },
      { messages: [], context: '' },
      { messages: [{ role: 'user', text: 'a' }], context: 5 },
      'lixo',
    ]
    for (const b of bad) {
      const res = await handleAssistant(req(b), deps())
      expect(res.status).toBe(400)
    }
  })

  it('JSON quebrado → 400', async () => {
    const r = new Request('https://x.test/api/assistente', {
      method: 'POST',
      headers: { authorization: 'Bearer tok' },
      body: '{nao-json',
    })
    expect((await handleAssistant(r, deps())).status).toBe(400)
  })

  it('limite do Gemini → 429', async () => {
    const d = deps({ callGemini: vi.fn(async () => { throw new RateLimitError() }) })
    const res = await handleAssistant(req(ok), d)
    expect(res.status).toBe(429)
    expect(await res.json()).toEqual({ error: 'rate_limited' })
  })

  it('outro erro da IA → 502', async () => {
    const d = deps({ callGemini: vi.fn(async () => { throw new Error('x') }) })
    const res = await handleAssistant(req(ok), d)
    expect(res.status).toBe(502)
    expect(await res.json()).toEqual({ error: 'ai_failed', detail: 'x' })
  })

  it('erro da IA fica no log do servidor, com detalhe curto', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const d = deps({ callGemini: vi.fn(async () => { throw new Error('Gemini HTTP 400: ' + 'a'.repeat(500)) }) })
    const res = await handleAssistant(req(ok), d)
    const body = (await res.json()) as { detail: string }
    expect(body.detail.length).toBeLessThanOrEqual(200)
    expect(log).toHaveBeenCalledWith('[assistente]', expect.stringContaining('Gemini HTTP 400'))
    log.mockRestore()
  })

  it('sucesso → 200 com a resposta', async () => {
    const d = deps()
    const res = await handleAssistant(req(ok), d)
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual(reply)
    expect(d.verify).toHaveBeenCalledWith('tok')
    expect(d.callGemini).toHaveBeenCalledWith(ok)
  })
})
