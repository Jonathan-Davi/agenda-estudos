import { describe, expect, it, vi } from 'vitest'
import { readWithFallback } from './readFallback'

const never = () => new Promise<string>(() => {})

describe('readWithFallback', () => {
  it('offline lê só do cache, sem tocar no servidor', async () => {
    const server = vi.fn(never)
    expect(await readWithFallback(server, async () => 'cache', { online: () => false, timeoutMs: 10 })).toBe('cache')
    expect(server).not.toHaveBeenCalled()
  })

  it('online usa o servidor quando responde a tempo', async () => {
    expect(await readWithFallback(async () => 'server', async () => 'cache', { online: () => true, timeoutMs: 50 })).toBe('server')
  })

  it('online mas servidor travado cai no cache após o limite', async () => {
    const t0 = Date.now()
    expect(await readWithFallback(never, async () => 'cache', { online: () => true, timeoutMs: 30 })).toBe('cache')
    expect(Date.now() - t0).toBeLessThan(1000)
  })

  it('erro "unavailable" cai no cache; outros erros são lançados', async () => {
    const env = { online: () => true, timeoutMs: 50 }
    expect(await readWithFallback(() => Promise.reject({ code: 'unavailable' }), async () => 'cache', env)).toBe('cache')
    await expect(readWithFallback(() => Promise.reject({ code: 'permission-denied' }), async () => 'cache', env)).rejects.toBeTruthy()
  })
})
