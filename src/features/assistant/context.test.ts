import { describe, expect, it } from 'vitest'
import type { Subject, Topic, Track } from '@/db/types'
import { buildContext, MAX_CONTEXT_CHARS } from './context'

const track = (over: Partial<Track> = {}): Track => ({ id: 't1', name: 'TRT', type: 'concurso', color: '#000', ...over })
const subject = (over: Partial<Subject> = {}): Subject => ({
  id: 's1',
  trackId: 't1',
  name: 'Português',
  color: '#000',
  weeklyGoalMinutes: 60,
  archived: false,
  ...over,
})
const topic = (over: Partial<Topic> = {}): Topic => ({ id: 'x', subjectId: 's1', title: 'Tópico', status: 'todo', order: 0, ...over })

describe('buildContext', () => {
  it('lista trilha, matérias e tópicos em ordem', () => {
    const tracks = [track()]
    const subjects = [subject({ id: 's1', name: 'Português' }), subject({ id: 's2', name: 'Direito' })]
    const topics = [
      topic({ id: 'a', subjectId: 's1', title: 'Crase', order: 1 }),
      topic({ id: 'b', subjectId: 's1', title: 'Pronomes', order: 0 }),
      topic({ id: 'c', subjectId: 's2', title: 'Constituição', order: 0 }),
    ]
    expect(buildContext(tracks, subjects, topics)).toBe(
      [
        'Trilha: TRT (concurso)',
        '- Matéria: Direito',
        '  · Constituição',
        '- Matéria: Português',
        '  · Pronomes',
        '  · Crase',
      ].join('\n'),
    )
  })

  it('ordena trilhas e matérias por nome (pt-BR)', () => {
    const tracks = [track({ id: 't1', name: 'Faculdade', type: 'faculdade' }), track({ id: 't2', name: 'Concurso' })]
    const subjects = [subject({ id: 's1', trackId: 't1', name: 'Cálculo' }), subject({ id: 's2', trackId: 't1', name: 'Álgebra' })]
    const text = buildContext(tracks, subjects, [])
    expect(text.indexOf('Trilha: Concurso')).toBeLessThan(text.indexOf('Trilha: Faculdade'))
    expect(text.indexOf('Álgebra')).toBeLessThan(text.indexOf('Cálculo'))
  })

  it('deixa de fora matérias arquivadas e os tópicos delas', () => {
    const subjects = [subject({ id: 's1', name: 'Português' }), subject({ id: 's2', name: 'Velha', archived: true })]
    const topics = [topic({ subjectId: 's2', title: 'Tópico antigo' })]
    const text = buildContext([track()], subjects, topics)
    expect(text).not.toContain('Velha')
    expect(text).not.toContain('Tópico antigo')
    expect(text).toContain('- Matéria: Português')
  })

  it('corta a lista de tópicos quando passa de 400, mas mantém trilhas e matérias', () => {
    const topics = Array.from({ length: 401 }, (_, i) => topic({ id: `t${i}`, title: `T${i}`, order: i }))
    const text = buildContext([track()], [subject()], topics)
    expect(text.split('\n').some((line) => line.startsWith('  · '))).toBe(false)
    expect(text).toContain('- Matéria: Português')
    expect(text.endsWith('(lista de tópicos cortada)')).toBe(true)
  })

  it('lista todos os tópicos quando são exatamente 400', () => {
    const topics = Array.from({ length: 400 }, (_, i) => topic({ id: `t${i}`, title: `T${i}`, order: i }))
    const text = buildContext([track()], [subject()], topics)
    expect(text.split('\n').filter((line) => line.startsWith('  · '))).toHaveLength(400)
    expect(text).not.toContain('(lista de tópicos cortada)')
  })

  it('não conta tópicos de matérias arquivadas no limite de 400', () => {
    const archivedTopics = Array.from({ length: 300 }, (_, i) => topic({ id: `a${i}`, subjectId: 's2', order: i }))
    const topics = [...archivedTopics, topic({ id: 'ok', subjectId: 's1', title: 'Visível' })]
    const subjects = [subject({ id: 's1' }), subject({ id: 's2', archived: true })]
    const text = buildContext([track()], subjects, topics)
    expect(text).toContain('  · Visível')
    expect(text).not.toContain('(lista de tópicos cortada)')
  })

  it('sem trilhas, avisa que não há nenhuma', () => {
    expect(buildContext([], [], [])).toBe('Nenhuma trilha cadastrada ainda.')
  })

  it('nunca passa de 60 000 caracteres e avisa que cortou', () => {
    expect(MAX_CONTEXT_CHARS).toBe(60_000)
    const tracks = [track()]
    const subjects = Array.from({ length: 3000 }, (_, i) => subject({ id: `s${i}`, name: `Matéria com nome bem comprido número ${i}` }))
    const text = buildContext(tracks, subjects, [])
    expect(text.length).toBeLessThanOrEqual(MAX_CONTEXT_CHARS)
    expect(text.endsWith('(lista cortada)')).toBe(true)
  })

  it('contexto que cabe não é mexido', () => {
    expect(buildContext([track()], [subject()], [topic()])).not.toContain('(lista cortada)')
  })
})
