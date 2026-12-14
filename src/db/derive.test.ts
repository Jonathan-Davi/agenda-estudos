import { describe, expect, it } from 'vitest'
import { dueFlashcards, dueReviews, nextReviews, sortBlocks, topicCounts } from './derive'
import type { Flashcard, Review, ScheduleBlock, Subject, Topic } from './types'

const subj = (id: string, archived = false) => ({ id, trackId: 't', name: id, archived }) as Subject
const topic = (id: string, subjectId: string, status = 'todo') => ({ id, subjectId, status, order: 0 }) as Topic
const review = (id: string, topicId: string, dueDate: string, doneAt?: string) =>
  ({ id, topicId, dueDate, doneAt }) as Review
const card = (id: string, subjectId: string, dueDate: string, createdAt = '2026-01-01') =>
  ({ id, subjectId, dueDate, createdAt }) as Flashcard

describe('topicCounts', () => {
  it('conta concluídos e total por matéria', () => {
    const r = topicCounts([topic('a', 's1', 'done'), topic('b', 's1'), topic('c', 's2', 'done')])
    expect(r).toEqual({ s1: { done: 1, total: 2 }, s2: { done: 1, total: 1 } })
  })
})

describe('dueReviews', () => {
  const subjects = [subj('s1'), subj('s2', true)]
  const topics = [topic('t1', 's1'), topic('t2', 's2')]

  it('exclui feitas, futuras, tópicos apagados e matérias arquivadas, ordenando por data', () => {
    const reviews = [
      review('r1', 't1', '2026-02-02'),
      review('r2', 't1', '2026-02-01'),
      review('r3', 't1', '2026-02-01', '2026-02-01T10:00'),
      review('r4', 't1', '2026-03-01'),
      review('r5', 'apagado', '2026-02-01'),
      review('r6', 't2', '2026-02-01'),
    ]
    const r = dueReviews(reviews, topics, subjects, '2026-02-05')
    expect(r.map((x) => x.review.id)).toEqual(['r2', 'r1'])
    expect(r[0].subject.id).toBe('s1')
  })
})

describe('nextReviews', () => {
  it('guarda a pendente mais próxima de cada tópico da matéria', () => {
    const reviews = [
      review('a', 't1', '2026-02-10'),
      review('b', 't1', '2026-02-05'),
      review('c', 't1', '2026-02-01', 'feita'),
      review('d', 'outro', '2026-02-01'),
    ]
    const m = nextReviews(reviews, ['t1'])
    expect([...m.keys()]).toEqual(['t1'])
    expect(m.get('t1')!.id).toBe('b')
  })
})

describe('dueFlashcards', () => {
  const subjects = [subj('s1'), subj('s2'), subj('arq', true)]
  const cards = [
    card('c1', 's1', '2026-02-03'),
    card('c2', 's2', '2026-02-01'),
    card('c3', 'arq', '2026-02-01'),
    card('c4', 's1', '2026-02-01', '2026-01-02'),
    card('c5', 's1', '2026-09-01'),
  ]
  it('ignora arquivadas e futuras; mais atrasados primeiro', () => {
    expect(dueFlashcards(cards, subjects, '2026-02-05').map((x) => x.card.id)).toEqual(['c2', 'c4', 'c1'])
  })
  it('filtra por matéria', () => {
    expect(dueFlashcards(cards, subjects, '2026-02-05', 's1').map((x) => x.card.id)).toEqual(['c4', 'c1'])
  })
})

describe('sortBlocks', () => {
  it('ordena por dia e horário de início sem alterar a lista original', () => {
    const blocks = [
      { id: '1', date: '2026-02-01', start: '10:00' },
      { id: '2', date: '2026-02-01', start: '08:00' },
      { id: '3', date: '2026-01-31', start: '23:00' },
    ] as ScheduleBlock[]
    expect(sortBlocks(blocks).map((b) => b.id)).toEqual(['3', '2', '1'])
    expect(blocks[0].id).toBe('1')
  })
})
