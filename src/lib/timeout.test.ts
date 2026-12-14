import { afterEach, describe, expect, it, vi } from 'vitest'
import { TimeoutError, withTimeout } from './timeout'

afterEach(() => vi.useRealTimers())

describe('withTimeout', () => {
  it('devolve o resultado quando chega a tempo', async () => {
    await expect(withTimeout(Promise.resolve(7), 1000)).resolves.toBe(7)
  })

  it('repassa o erro da promessa', async () => {
    await expect(withTimeout(Promise.reject(new Error('x')), 1000)).rejects.toThrow('x')
  })

  it('rejeita com TimeoutError quando passa do tempo', async () => {
    vi.useFakeTimers()
    const p = withTimeout(new Promise(() => {}), 3000)
    const check = expect(p).rejects.toBeInstanceOf(TimeoutError)
    await vi.advanceTimersByTimeAsync(3000)
    await check
  })
})
