import { describe, expect, it } from 'vitest'
import { store } from './store'
import type { Question } from './types'
import {
  createQuestion,
  createSubject,
  createTopic,
  createTrack,
  deleteQuestion,
  deleteSubject,
  deleteTopic,
  normalizeQuestionInput,
  updateQuestion,
  validateQuestion,
} from './repos'

const base = { subjectId: 's', kind: 'choice' as const, difficulty: 'easy' as const, statement: 'Q?' }

describe('validateQuestion', () => {
  it('valida múltipla escolha e aberta', () => {
    expect(validateQuestion({ ...base, options: ['a', 'b'], correctIndex: 1 })).toBeNull()
    expect(validateQuestion({ ...base, statement: '  ', options: ['a', 'b'], correctIndex: 0 })).not.toBeNull()
    expect(validateQuestion({ ...base, options: ['a'], correctIndex: 0 })).not.toBeNull()
    expect(validateQuestion({ ...base, options: ['a', 'b', 'c', 'd', 'e', 'f'], correctIndex: 0 })).not.toBeNull()
    expect(validateQuestion({ ...base, options: ['a', ' '], correctIndex: 0 })).not.toBeNull()
    expect(validateQuestion({ ...base, options: ['a', 'b', 'c'], correctIndex: 4 })).not.toBeNull()
    expect(validateQuestion({ ...base, options: ['a', 'b'] })).not.toBeNull()
    expect(validateQuestion({ ...base, kind: 'open', answer: ' ' })).not.toBeNull()
    expect(validateQuestion({ ...base, kind: 'open', answer: '42' })).toBeNull()
  })

  it('normaliza: tira espaços e campos do outro tipo', () => {
    const open = normalizeQuestionInput({
      ...base,
      kind: 'open',
      statement: ' Q ',
      answer: ' R ',
      options: ['a', 'b'],
      correctIndex: 0,
      explanation: '  ',
    })
    expect(open).toEqual({ subjectId: 's', topicId: undefined, kind: 'open', difficulty: 'easy', statement: 'Q', answer: 'R' })
    const choice = normalizeQuestionInput({ ...base, options: [' a', 'b '], correctIndex: 1, answer: 'x', explanation: ' Porque ' })
    expect(choice.options).toEqual(['a', 'b'])
    expect(choice.answer).toBeUndefined()
    expect(choice.explanation).toBe('Porque')
  })

  it('createQuestion lança a mensagem quando inválida', () => {
    expect(() => createQuestion({ ...base, options: ['a'], correctIndex: 0 })).toThrow('alternativas')
  })
})

describe('repo de questões', () => {
  async function setup() {
    const trackId = await createTrack({ name: 'TRT', type: 'concurso', color: '#fff' })
    const subjectId = await createSubject({ trackId, name: 'Português', color: '#fff', weeklyGoalMinutes: 0 })
    const topicId = await createTopic(subjectId, 'Crase')
    return { subjectId, topicId }
  }

  it('cria, edita sem perder o último resultado e apaga', async () => {
    const { subjectId } = await setup()
    const id = createQuestion({ subjectId, kind: 'choice', difficulty: 'easy', statement: 'Q?', options: ['a', 'b'], correctIndex: 0 })
    store().write([{ type: 'update', table: 'questions', id, changes: { lastResult: 'wrong' } }])
    updateQuestion(id, { subjectId, kind: 'open', difficulty: 'hard', statement: 'Nova?', answer: 'Sim' })
    const q = await store().get<Question>('questions', id)
    expect(q).toMatchObject({ kind: 'open', difficulty: 'hard', statement: 'Nova?', answer: 'Sim', lastResult: 'wrong' })
    expect(q?.options).toBeUndefined()
    expect(q?.correctIndex).toBeUndefined()
    deleteQuestion(id)
    expect(await store().list('questions')).toHaveLength(0)
  })

  it('apagar a matéria apaga as questões; apagar o tópico só tira o topicId', async () => {
    const { subjectId, topicId } = await setup()
    const a = createQuestion({ subjectId, topicId, kind: 'open', difficulty: 'easy', statement: 'A', answer: 'a' })
    createQuestion({ subjectId, kind: 'open', difficulty: 'easy', statement: 'B', answer: 'b' })
    await deleteTopic(topicId)
    const q = await store().get<Question>('questions', a)
    expect(q).toBeDefined()
    expect(q?.topicId).toBeUndefined()
    await deleteSubject(subjectId)
    expect(await store().list('questions')).toHaveLength(0)
  })
})
