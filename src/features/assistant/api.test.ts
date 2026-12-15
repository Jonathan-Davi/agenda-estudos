import { describe, expect, it, vi } from 'vitest'
import { askAssistant, AssistantError, errorText } from './api'

const msgs = [{ role: 'user' as const, text: 'oi' }]
const reply = { text: 'olá', proposals: [] }
const base = { getToken: async () => 'tok', online: () => true }

async function kindOf(p: Promise<unknown>) {
  try {
    await p
  } catch (e) {
    return (e as AssistantError).kind
  }
  return null
}

describe('askAssistant', () => {
  it('offline não chama fetch', async () => {
    const fetch = vi.fn()
    const kind = await kindOf(askAssistant(msgs, 'ctx', { ...base, fetch, online: () => false }))
    expect(kind).toBe('offline')
    expect(fetch).not.toHaveBeenCalled()
  })

  it.each([
    [401, 'unauthorized'],
    [400, 'bad_request'],
    [429, 'rate_limited'],
    [500, 'failed'],
    [502, 'failed'],
  ])('status %i vira %s', async (status, expected) => {
    const fetch = vi.fn(async () => new Response('{}', { status }))
    expect(await kindOf(askAssistant(msgs, 'ctx', { ...base, fetch }))).toBe(expected)
  })

  it('erro de rede vira failed', async () => {
    const fetch = vi.fn(async () => {
      throw new TypeError('rede')
    })
    expect(await kindOf(askAssistant(msgs, 'ctx', { ...base, fetch }))).toBe('failed')
  })

  it('sucesso envia o token e devolve o corpo', async () => {
    const fetch = vi.fn(async () => Response.json(reply))
    const out = await askAssistant(msgs, 'ctx', { ...base, fetch })
    expect(out).toEqual(reply)
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('/api/assistente')
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer tok')
    expect(JSON.parse(init.body as string)).toEqual({ messages: msgs, context: 'ctx' })
  })

  it('errorText traz as mensagens fixas', () => {
    expect(errorText('offline')).toBe('O assistente precisa de internet.')
    expect(errorText('bad_request')).toBe('Não consegui falar com o assistente agora.')
    expect(errorText('failed')).toBe('Não consegui falar com o assistente agora.')
  })
})
