import { describe, expect, it } from 'vitest'
import type { Question, Topic } from '@/db/types'
import { groupByTopic } from './groupByTopic'

const topic = (id: string, order: number): Topic => ({ id, subjectId: 's', title: id, status: 'todo', order }) as Topic
const q = (id: string, topicId?: string): Question =>
  ({ id, subjectId: 's', topicId, kind: 'open', difficulty: 'easy', statement: id, answer: 'a', createdAt: '' }) as Question

describe('groupByTopic', () => {
  it('ordena pelos tópicos, deixa "Sem tópico" por último e omite grupos vazios', () => {
    const groups = groupByTopic([q('1'), q('2', 'b'), q('3', 'a'), q('4', 'apagado')], [topic('b', 2), topic('a', 1), topic('c', 3)])
    expect(groups.map((g) => g.title)).toEqual(['a', 'b', 'Sem tópico'])
    expect(groups[2].questions.map((x) => x.id)).toEqual(['1', '4'])
  })
})
