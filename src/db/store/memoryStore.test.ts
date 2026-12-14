import { describe, expect, it } from 'vitest'
import { runStoreContract } from './contract'
import { createMemoryStore } from './memoryStore'

runStoreContract('memória', createMemoryStore)

describe('memoryStore', () => {
  it('divide 1.200 operações em 3 lotes', () => {
    const s = createMemoryStore()
    const ops = Array.from({ length: 1200 }, (_, i) => ({
      type: 'set' as const,
      table: 'sessions' as const,
      value: { id: String(i) },
    }))
    s.write(ops)
    expect(s.writesFlushed).toBe(3)
  })
})
