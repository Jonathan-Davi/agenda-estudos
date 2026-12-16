import { describe, expect, it } from 'vitest'
import type { Question } from '../../db/types'
import { drawBattery, matching, resolveBattery, summarize } from './battery'

function q(over: Partial<Question> = {}): Question {
  return {
    id: 'q',
    subjectId: 's',
    kind: 'open',
    difficulty: 'easy',
    statement: 'Q?',
    answer: 'R',
    createdAt: '2026-12-16T00:00:00.000Z',
    ...over,
  }
}

describe('matching', () => {
  const pool = [
    q({ id: 'a', topicId: 't1', difficulty: 'easy', lastResult: 'wrong' }),
    q({ id: 'b', topicId: 't1', difficulty: 'hard', lastResult: 'correct' }),
    q({ id: 'c', topicId: 't2', difficulty: 'hard' }),
    q({ id: 'd', difficulty: 'medium' }),
  ]
  const all = { topicId: 'all', difficulty: 'all', which: 'all' } as const
  const ids = (f: Parameters<typeof matching>[1]) => matching(pool, f).map((x) => x.id)

  it('filtra por tópico, dificuldade, erradas e nunca feitas', () => {
    expect(ids(all)).toEqual(['a', 'b', 'c', 'd'])
    expect(ids({ ...all, topicId: 't1' })).toEqual(['a', 'b'])
    expect(ids({ ...all, difficulty: 'hard' })).toEqual(['b', 'c'])
    expect(ids({ ...all, which: 'wrong' })).toEqual(['a'])
    expect(ids({ ...all, which: 'unseen' })).toEqual(['c', 'd'])
    expect(ids({ topicId: 't2', difficulty: 'easy', which: 'all' })).toEqual([])
  })
})

describe('drawBattery', () => {
  it('sorteia no máximo count, sem repetir, e "all" devolve todas', () => {
    const pool = Array.from({ length: 7 }, (_, i) => q({ id: `q${i}` }))
    expect(new Set(drawBattery(pool, 5, () => 0.3)).size).toBe(5)
    expect(drawBattery(pool, 20)).toHaveLength(7)
    expect(drawBattery(pool, 'all')).toHaveLength(7)
    expect(drawBattery([], 5)).toEqual([])
  })
})

describe('resolveBattery', () => {
  it('pula ids apagados', () =>
    expect(resolveBattery(['a', 'x', 'b'], [q({ id: 'b' }), q({ id: 'a' })]).map((x) => x.id)).toEqual(['a', 'b']))
})

describe('summarize', () => {
  it('agrupa por tópico e lista as erradas', () => {
    const r = summarize([
      { questionId: 'a', topicId: 't1', correct: true },
      { questionId: 'b', topicId: 't1', correct: false },
      { questionId: 'c', correct: false },
      { questionId: 'd', topicId: 't2', correct: true },
    ])
    expect(r.total).toBe(4)
    expect(r.correct).toBe(2)
    expect(r.wrongIds).toEqual(['b', 'c'])
    expect(r.byTopic).toEqual([
      { topicId: 't1', total: 2, correct: 1 },
      { topicId: null, total: 1, correct: 0 },
      { topicId: 't2', total: 1, correct: 1 },
    ])
  })
})
