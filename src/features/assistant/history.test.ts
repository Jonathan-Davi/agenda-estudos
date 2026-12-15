import { beforeEach, describe, expect, it } from 'vitest'
import { clearAllHistories, loadHistory, saveHistory, toRequestMessages, type StoredMessage } from './history'

function installStorage() {
  const data = new Map<string, string>()
  ;(globalThis as { localStorage?: unknown }).localStorage = {
    get length() {
      return data.size
    },
    key: (i: number) => [...data.keys()][i] ?? null,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
  }
  return data
}

const user = (i: number): StoredMessage => ({ id: `u${i}`, role: 'user', text: `m${i}` })

describe('histórico do assistente', () => {
  let data: Map<string, string>
  beforeEach(() => {
    data = installStorage()
  })

  it('JSON quebrado começa conversa nova', () => {
    data.set('assistente:a', '{quebrado')
    expect(loadHistory('a')).toEqual([])
    data.set('assistente:a', '{"x":1}')
    expect(loadHistory('a')).toEqual([])
  })

  it('guarda só as últimas 50', () => {
    saveHistory('a', Array.from({ length: 60 }, (_, i) => user(i)))
    const back = loadHistory('a')
    expect(back).toHaveLength(50)
    expect(back[0].id).toBe('u10')
    expect(back[49].id).toBe('u59')
  })

  it('toRequestMessages ignora erros e corta em 20', () => {
    const msgs: StoredMessage[] = [
      ...Array.from({ length: 25 }, (_, i) => user(i)),
      { id: 'e', role: 'error', text: 'falhou' },
    ]
    const out = toRequestMessages(msgs)
    expect(out).toHaveLength(20)
    expect(out.every((m) => m.role === 'user')).toBe(true)
    expect(out[19].text).toBe('m24')
  })

  it('toRequestMessages corta cada texto em 4000 caracteres, mantendo o começo', () => {
    const long = 'a'.repeat(3999) + 'b' + 'c'.repeat(1000)
    const out = toRequestMessages([user(1), { id: 'r', role: 'assistant', text: long, proposals: [] }])
    expect(out[1].text).toHaveLength(4000)
    expect(out[1].text.endsWith('ab')).toBe(true)
    expect(out[0].text).toBe('m1')
  })

  it('clearAllHistories remove só assistente:*', () => {
    saveHistory('a', [user(1)])
    saveHistory('b', [user(2)])
    data.set('outra', 'x')
    clearAllHistories()
    expect([...data.keys()]).toEqual(['outra'])
  })
})
