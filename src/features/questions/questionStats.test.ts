import { describe, expect, it } from 'vitest'
import type { QuestionLog } from '@/db/types'
import { accuracyByTopic } from './questionStats'

const log = (topicId: string | undefined, total: number, correct: number): QuestionLog => ({
  id: `${topicId}-${total}-${correct}`,
  subjectId: 's',
  topicId,
  date: '2026-12-11',
  total,
  correct,
})

describe('accuracyByTopic', () => {
  it('soma por tópico e ordena do pior para o melhor aproveitamento', () => {
    const result = accuracyByTopic([log('crase', 10, 9), log('regencia', 20, 10), log('crase', 10, 7), log(undefined, 5, 3)])
    expect(result.map((r) => [r.topicId, r.total, r.correct])).toEqual([
      ['regencia', 20, 10],
      [null, 5, 3],
      ['crase', 20, 16],
    ])
  })

  it('no empate de aproveitamento, quem tem mais questões vem antes', () => {
    const result = accuracyByTopic([log('a', 10, 5), log('b', 40, 20)])
    expect(result.map((r) => r.topicId)).toEqual(['b', 'a'])
  })
})
