import { describe, expect, it, vi } from 'vitest'
import { store } from '@/db/store'
import type { Flashcard, Question, Topic } from '@/db/types'
import { createSubject, createTopic, createTrack } from '@/db/repos'
import { ImportError, parseContentFile, parseCsv } from './contentFile'
import { importContent } from './importContent'
import { CSV_TEMPLATE, JSON_TEMPLATE } from './templates'

describe('parseCsv', () => {
  it('detecta o separador e respeita aspas', () => {
    expect(parseCsv('a;b;c\r\n1;"x; y";"diz ""oi"""\n\n')).toEqual([
      ['a', 'b', 'c'],
      ['1', 'x; y', 'diz "oi"'],
    ])
    expect(parseCsv('a,b\n1,2')).toEqual([
      ['a', 'b'],
      ['1', '2'],
    ])
    expect(parseCsv('a\tb\n1\t2')).toEqual([
      ['a', 'b'],
      ['1', '2'],
    ])
  })
})

describe('parseContentFile', () => {
  it('lê o modelo CSV: cabeçalho com acento, linhas repetidas viram uma matéria só', () => {
    const { tracks, warnings } = parseContentFile('modelo.csv', '\uFEFF' + CSV_TEMPLATE.replace('materia', 'Matéria'))
    expect(warnings).toEqual([])
    expect(tracks.map((t) => [t.name, t.type, t.subjects.map((s) => s.name)])).toEqual([
      ['Concurso TRT', 'concurso', ['Português', 'Direito Constitucional']],
      ['Faculdade – 5º semestre', 'faculdade', ['Cálculo II']],
    ])
    const pt = tracks[0].subjects[0]
    expect(pt.topics).toEqual(['Crase', 'Concordância verbal'])
    expect(pt.cards).toEqual([{ front: 'Crase antes de verbo?', back: 'Nunca: "começou a estudar".', topic: 'Crase' }])
  })

  it('lê o modelo JSON', () => {
    const { tracks } = parseContentFile('modelo.json', JSON_TEMPLATE)
    expect(tracks[0].subjects[0]).toMatchObject({ name: 'Português', color: '#F2A65A', weeklyGoalMinutes: 300 })
    expect(tracks[1].subjects[0].topics).toEqual(['Integração por partes', 'Séries'])
  })

  it('avisa sobre linhas incompletas e recusa arquivos que não servem', () => {
    const { warnings } = parseContentFile('x.csv', 'trilha,materia,frente\nTRT,,\nTRT,Português,só frente')
    expect(warnings).toEqual(['Linha 2: falta trilha ou matéria; ignorada.', 'Linha 3: cartão sem frente ou sem verso; ignorado.'])
    expect(() => parseContentFile('x.csv', 'nome,valor\na,1')).toThrow(ImportError)
    expect(() => parseContentFile('b.json', '{"app":"agenda-estudos","tables":{}}')).toThrow(/backup completo/)
  })
})

describe('importContent', () => {
  it('acrescenta sem duplicar o que já existe e a prévia não grava nada', async () => {
    const trackId = await createTrack({ name: 'Concurso TRT', type: 'concurso', color: '#fff' })
    const subjectId = await createSubject({ trackId, name: 'portugues', color: '#E07A8B', weeklyGoalMinutes: 0 })
    await createTopic(subjectId, 'CRASE')

    const content = parseContentFile('modelo.csv', CSV_TEMPLATE)
    const write = vi.spyOn(store(), 'write')
    const preview = await importContent(content, { dryRun: true })
    expect(preview).toEqual({
      newTracks: 1,
      newSubjects: 2,
      existingSubjects: 1,
      newTopics: 4,
      newCards: 2,
      newQuestions: 0,
      skipped: 1,
      subjectIds: expect.any(Array),
    })
    expect(preview.subjectIds).toHaveLength(3)
    expect(preview.subjectIds).toContain(subjectId)
    expect(await store().list('topics')).toHaveLength(1)
    expect(write).not.toHaveBeenCalled()

    const done = await importContent(content)
    expect(done).toMatchObject({ ...preview, subjectIds: expect.any(Array) })
    expect(done.subjectIds).toHaveLength(3)
    expect(done.subjectIds).toContain(subjectId)
    expect(write).toHaveBeenCalledTimes(1)
    const topics = (await store().list<Topic>('topics', [['subjectId', '==', subjectId]])).sort((a, b) => a.order - b.order)
    expect(topics.map((t) => [t.title, t.order])).toEqual([
      ['CRASE', 0],
      ['Concordância verbal', 1],
    ])
    const [card] = await store().list<Flashcard>('flashcards', [['subjectId', '==', subjectId]])
    expect(card?.topicId).toBe(topics[0].id)

    // Importar de novo não acrescenta nada.
    expect(await importContent(content)).toMatchObject({ newTracks: 0, newSubjects: 0, newTopics: 0, newCards: 0 })
  })

  it('devolve os ids das matérias, e importar a mesma proposta duas vezes não duplica', async () => {
    const content = {
      tracks: [
        {
          name: 'Faculdade',
          type: 'faculdade' as const,
          subjects: [{ name: 'Cálculo', topics: ['Limites'], cards: [{ front: 'P?', back: 'R', topic: 'Limites' }], questions: [] }],
        },
      ],
      warnings: [],
    }
    const first = await importContent(content)
    expect(first.subjectIds).toHaveLength(1)
    expect(first).toMatchObject({ newSubjects: 1, newTopics: 1, newCards: 1 })
    const second = await importContent(content)
    expect(second).toMatchObject({ newSubjects: 0, existingSubjects: 1, newTopics: 0, newCards: 0 })
    expect(second.subjectIds).toEqual(first.subjectIds)
  })
})

const QUESTOES_JSON = JSON.stringify({
  trilhas: [
    {
      nome: 'Concurso TRT',
      tipo: 'concurso',
      materias: [
        {
          nome: 'Português',
          questoes: [
            {
              tipo: 'multipla',
              dificuldade: 'Médio',
              topico: 'Crase',
              enunciado: 'Qual usa crase?',
              alternativas: ['Vou a pé', 'Vou à escola', 'Vou a ele'],
              correta: 'B',
              resolucao: 'Há artigo.',
            },
            { tipo: 'aberta', dificuldade: 'facil', enunciado: 'O que é crase?', resposta: 'Fusão de a + a.' },
          ],
        },
      ],
    },
  ],
})

describe('questões no arquivo', () => {
  it('lê questões de múltipla escolha e abertas', () => {
    const { tracks, warnings } = parseContentFile('q.json', QUESTOES_JSON)
    expect(warnings).toEqual([])
    const s = tracks[0].subjects[0]
    expect(s.topics).toEqual(['Crase'])
    expect(s.questions).toHaveLength(2)
    expect(s.questions[0]).toMatchObject({
      kind: 'choice',
      difficulty: 'medium',
      correctIndex: 1,
      topic: 'Crase',
      explanation: 'Há artigo.',
      options: ['Vou a pé', 'Vou à escola', 'Vou a ele'],
    })
    expect(s.questions[1]).toMatchObject({ kind: 'open', difficulty: 'easy', answer: 'Fusão de a + a.' })
  })

  it('avisa e ignora questões inválidas', () => {
    const json = JSON.stringify({
      trilhas: [
        {
          nome: 'T',
          materias: [
            {
              nome: 'M',
              questoes: [
                { tipo: 'x', dificuldade: 'facil', enunciado: 'a', resposta: 'b' },
                { tipo: 'aberta', dificuldade: '?', enunciado: 'a', resposta: 'b' },
                { tipo: 'multipla', dificuldade: 'facil', enunciado: 'a', alternativas: ['1', '2', '3'], correta: 'E' },
                { tipo: 'aberta', dificuldade: 'facil', enunciado: 'a' },
              ],
            },
          ],
        },
      ],
    })
    const { tracks, warnings } = parseContentFile('q.json', json)
    expect(tracks[0].subjects[0].questions).toEqual([])
    expect(warnings).toHaveLength(4)
    expect(warnings[0]).toMatch(/^Questão 1 de "M": .*; ignorada\.$/)
    expect(warnings[3]).toBe('Questão 4 de "M": Escreva a resposta.; ignorada.')
  })

  it('importa questões numa matéria existente e não duplica na segunda vez', async () => {
    const trackId = await createTrack({ name: 'Concurso TRT', type: 'concurso', color: '#fff' })
    const subjectId = await createSubject({ trackId, name: 'Português', color: '#E07A8B', weeklyGoalMinutes: 0 })
    const content = parseContentFile('q.json', QUESTOES_JSON)

    const first = await importContent(content)
    expect(first.newQuestions).toBe(2)
    const topics = await store().list<Topic>('topics', [['subjectId', '==', subjectId]])
    const rows = await store().list<Question>('questions', [['subjectId', '==', subjectId]])
    expect(rows).toHaveLength(2)
    const choice = rows.find((q) => q.kind === 'choice')!
    expect(choice.topicId).toBe(topics.find((t) => t.title === 'Crase')!.id)
    expect(choice.lastResult).toBeUndefined()
    expect(typeof choice.createdAt).toBe('string')

    const second = await importContent(content)
    expect(second.newQuestions).toBe(0)
    expect(second.skipped).toBeGreaterThanOrEqual(2)
    expect(await store().list('questions')).toHaveLength(2)
  })

  it('questões importadas guardam a ordem do arquivo', async () => {
    const enunciados = ['Primeira?', 'Segunda?', 'Terceira?', 'Quarta?']
    const file = JSON.stringify({
      trilhas: [{ nome: 'T', tipo: 'concurso', materias: [{ nome: 'M', questoes: enunciados.map((enunciado) => ({ tipo: 'aberta', dificuldade: 'facil', enunciado, resposta: 'x' })) }] }],
    })
    await importContent(parseContentFile('q.json', file))
    const rows = await store().list<Question>('questions')
    // Sem empate: o banco ordena por createdAt e, num empate, a ordem do Firestore é aleatória.
    expect(new Set(rows.map((q) => q.createdAt)).size).toBe(enunciados.length)
    const ordered = [...rows].sort((a, b) => a.createdAt.localeCompare(b.createdAt)).map((q) => q.statement)
    expect(ordered).toEqual(enunciados)
  })
})
