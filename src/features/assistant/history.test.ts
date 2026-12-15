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

  it('formato errado no histórico: só as mensagens bem formadas voltam, sem mudança', () => {
    const save = (v: unknown) => data.set('assistente:a', JSON.stringify(v))
    save([null])
    expect(loadHistory('a')).toEqual([])
    save([{}])
    expect(loadHistory('a')).toEqual([])
    save([{ id: 'r', role: 'assistant', text: 'oi' }])
    expect(loadHistory('a')).toEqual([{ id: 'r', role: 'assistant', text: 'oi', proposals: [] }])

    const valid: StoredMessage[] = [
      { id: 'u1', role: 'user', text: 'oi' },
      {
        id: 'r1',
        role: 'assistant',
        text: '',
        proposals: [
          { id: 'p1', summary: 'S', content: { tracks: [] } },
          { id: 'p2', summary: '', content: null, created: { at: 'x', subjectIds: ['s1'], newTopics: 1, newCards: 0 } },
          { id: 'p3', summary: '', content: 1, discarded: true },
        ],
      },
      { id: 'e1', role: 'error', text: 'falhou', retry: true },
    ]
    save([
      valid[0],
      'texto',
      { id: 'x', role: 'sistema', text: 'a' },
      { id: 1, role: 'user', text: 'a' },
      { id: 'y', role: 'user' },
      valid[1],
      { id: 'z', role: 'assistant', text: 'a', proposals: 'nada' },
      valid[2],
      { id: 'w', role: 'error', text: 'a', retry: 'sim' },
    ])
    expect(loadHistory('a')).toEqual([valid[0], valid[1], { id: 'z', role: 'assistant', text: 'a', proposals: [] }, valid[2]])
  })

  it('propostas malformadas saem; as boas ficam', () => {
    const good = { id: 'p1', summary: 'S', content: {} }
    data.set(
      'assistente:a',
      JSON.stringify([
        {
          id: 'r',
          role: 'assistant',
          text: 't',
          proposals: [
            null,
            { summary: 'sem id', content: {} },
            { id: 'p2', summary: 3, content: {} },
            { id: 'p3', summary: '', content: {}, created: { subjectIds: 'x', newTopics: 1, newCards: 1 } },
            { id: 'p4', summary: '', content: {}, created: { at: 'x', subjectIds: [1], newTopics: 1, newCards: 1 } },
            good,
          ],
        },
      ]),
    )
    expect(loadHistory('a')).toEqual([{ id: 'r', role: 'assistant', text: 't', proposals: [good] }])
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

  it('assistente só com proposta nunca vai com texto vazio e a IA vê a proposta e o estado', () => {
    const msgs: StoredMessage[] = [
      user(1),
      {
        id: 'a',
        role: 'assistant',
        text: '',
        proposals: [
          { id: 'p1', summary: 'Trilha TRT', content: { cards: 2 } },
          { id: 'p2', summary: 'Outra', content: [1], created: { at: 'x', subjectIds: [], newTopics: 0, newCards: 0 } },
          { id: 'p3', summary: 'Velha', content: null, discarded: true },
        ],
      },
    ]
    const out = toRequestMessages(msgs)
    expect(out[1].text.trim()).not.toBe('')
    expect(out[1].text).toContain('Trilha TRT')
    expect(out[1].text).toContain('{"cards":2}')
    expect(out[1].text).toContain('[proposta criada]')
    expect(out[1].text).toContain('[proposta descartada]')
  })

  it('assistente sem texto e sem proposta também não vai vazio; e o total continua em 4000', () => {
    const out = toRequestMessages([
      { id: 'a', role: 'assistant', text: '', proposals: [] },
      { id: 'b', role: 'assistant', text: 'x', proposals: [{ id: 'p', summary: 's', content: 'y'.repeat(6000) }] },
    ])
    expect(out[0].text.trim()).not.toBe('')
    expect(out[1].text).toHaveLength(4000)
  })

  it('clearAllHistories remove só assistente:*', () => {
    saveHistory('a', [user(1)])
    saveHistory('b', [user(2)])
    data.set('outra', 'x')
    clearAllHistories()
    expect([...data.keys()]).toEqual(['outra'])
  })
})
