import { describe, expect, it, vi } from 'vitest'
import { seedExampleData } from './seed'
import { store, type TableName } from './store'
import { BACKUP_TABLES } from './tables'
import type { Flashcard, Topic } from './types'
import {
  applyProposedBlocks,
  blockMinutes,
  createBlock,
  overlapping,
  updateBlock,
  createSubject,
  createTopic,
  createTrack,
  cycleTopicStatus,
  deleteSubject,
  deleteTopic,
  deleteTrack,
  importSyllabus,
  logQuestions,
  parseSyllabus,
  setTopicStatus,
} from './repos'

const rows = (table: TableName) => store().list<Record<string, unknown> & { id: string }>(table)
const countAll = async () =>
  Object.fromEntries(await Promise.all(BACKUP_TABLES.map(async (t) => [t, (await rows(t)).length] as const)))
const put = (table: TableName, value: { id: string } & Record<string, unknown>) =>
  store().write([{ type: 'set', table, value }])

async function makeSubject() {
  const trackId = await createTrack({ name: 'Concurso', type: 'concurso', color: '#F2A65A' })
  const subjectId = await createSubject({ trackId, name: 'Português', color: '#F2A65A', weeklyGoalMinutes: 300 })
  return { trackId, subjectId }
}

describe('tópicos', () => {
  it('cria tópicos em sequência de ordem', async () => {
    const { subjectId } = await makeSubject()
    await createTopic(subjectId, '  Crase ')
    await createTopic(subjectId, 'Regência')
    const topics = (await store().list<Topic>('topics', [['subjectId', '==', subjectId]])).sort((a, b) => a.order - b.order)
    expect(topics.map((t) => [t.title, t.order])).toEqual([
      ['Crase', 0],
      ['Regência', 1],
    ])
  })

  it('registra e limpa a data de conclusão conforme o status', async () => {
    const { subjectId } = await makeSubject()
    const id = await createTopic(subjectId, 'Crase')
    await setTopicStatus(id, 'done')
    expect((await store().get<Topic>('topics', id))?.completedAt).toBeTypeOf('string')
    await setTopicStatus(id, 'doing')
    expect((await store().get<Topic>('topics', id))?.completedAt).toBeUndefined()
  })

  it('dois avanços seguidos sem esperar a tela levam a concluído', async () => {
    const { subjectId } = await makeSubject()
    const id = await createTopic(subjectId, 'Crase')
    await Promise.all([cycleTopicStatus(id), cycleTopicStatus(id)])
    expect((await store().get<Topic>('topics', id))?.status).toBe('done')
    await cycleTopicStatus(id)
    expect((await store().get<Topic>('topics', id))?.status).toBe('todo')
  })

  it('apaga as revisões junto com o tópico', async () => {
    const { subjectId } = await makeSubject()
    const topicId = await createTopic(subjectId, 'Crase')
    await put('reviews', { id: 'r1', topicId, dueDate: '2026-12-20' })
    await deleteTopic(topicId)
    expect(await rows('reviews')).toHaveLength(0)
  })
})

describe('apagar tópico com cartões', () => {
  it('deleteTopic tira o topicId dos cartões sem apagá-los', async () => {
    const { subjectId } = await makeSubject()
    const topicId = await createTopic(subjectId, 'Crase')
    const other = await createTopic(subjectId, 'Vírgula')
    put('flashcards', { id: 'c1', subjectId, topicId, front: 'a', back: 'b' })
    put('flashcards', { id: 'c2', subjectId, topicId: other, front: 'c', back: 'd' })

    await deleteTopic(topicId)

    const card = await store().get<Flashcard>('flashcards', 'c1')
    expect(card).toBeDefined()
    expect(card?.topicId).toBeUndefined()
    expect('topicId' in card!).toBe(false)
    expect((await store().get<Flashcard>('flashcards', 'c2'))?.topicId).toBe(other)
  })
})

describe('importação do edital', () => {
  it('separa uma linha por tópico e ignora linhas vazias', () => {
    expect(parseSyllabus('1. Crase\r\n\n   2.  Regência   verbal \n\t\n3. Concordância')).toEqual([
      '1. Crase',
      '2. Regência verbal',
      '3. Concordância',
    ])
  })

  it('adiciona os tópicos depois dos que já existem', async () => {
    const { subjectId } = await makeSubject()
    await createTopic(subjectId, 'Já existia')
    const created = await importSyllabus(subjectId, 'Crase\nRegência')
    expect(created).toBe(2)
    const topics = (await store().list<Topic>('topics', [['subjectId', '==', subjectId]])).sort((a, b) => a.order - b.order)
    expect(topics.map((t) => t.title)).toEqual(['Já existia', 'Crase', 'Regência'])
    expect(topics.map((t) => t.order)).toEqual([0, 1, 2])
  })
})

describe('exclusão em cascata', () => {
  it('apagar a matéria remove todo o histórico dela e mantém o das outras', async () => {
    const { trackId, subjectId } = await makeSubject()
    const other = await createSubject({ trackId, name: 'Raciocínio', color: '#7BC8A4', weeklyGoalMinutes: 60 })
    for (const s of [subjectId, other]) {
      const topicId = await createTopic(s, 'Tópico')
      put('reviews', { id: `rev-${s}`, topicId, dueDate: '2026-12-20' })
      put('deadlines', { id: `dl-${s}`, subjectId: s, kind: 'prova', title: 'Prova', date: '2026-12-20', done: false })
      put('blocks', { id: `bl-${s}`, subjectId: s, date: '2026-12-20', start: '08:00', end: '09:00' })
      put('sessions', { id: `se-${s}`, subjectId: s, startedAt: new Date().toISOString(), durationMinutes: 25, type: 'pomodoro' })
      put('questionLogs', { id: `ql-${s}`, subjectId: s, date: '2026-12-11', total: 10, correct: 7 })
      put('questions', { id: `qu-${s}`, subjectId: s, kind: 'open', difficulty: 'easy', statement: 'Q', answer: 'A', createdAt: 'x' })
    }

    await deleteSubject(subjectId)

    expect(await countAll()).toEqual({
      tracks: 1,
      subjects: 1,
      topics: 1,
      deadlines: 1,
      blocks: 1,
      sessions: 1,
      questionLogs: 1,
      reviews: 1,
      flashcards: 0,
      questions: 1,
    })
    expect((await rows('subjects'))[0].id).toBe(other)
  })

  it('apagar a matéria apaga 600 sessões dela e mantém as da outra', async () => {
    const { trackId, subjectId } = await makeSubject()
    const other = await createSubject({ trackId, name: 'Raciocínio', color: '#7BC8A4', weeklyGoalMinutes: 60 })
    const session = (s: string, i: number) => ({
      type: 'set' as const,
      table: 'sessions' as const,
      value: { id: `${s}-${i}`, subjectId: s, startedAt: new Date().toISOString(), durationMinutes: 25, type: 'livre' },
    })
    store().write([
      ...Array.from({ length: 600 }, (_, i) => session(subjectId, i)),
      ...Array.from({ length: 3 }, (_, i) => session(other, i)),
    ])

    await deleteSubject(subjectId)

    const left = await rows('sessions')
    expect(left).toHaveLength(3)
    expect(left.every((r) => r.subjectId === other)).toBe(true)
  })

  it('apagar a trilha remove as matérias dela', async () => {
    const { trackId, subjectId } = await makeSubject()
    await createTopic(subjectId, 'Crase')
    await deleteTrack(trackId)
    expect(await countAll()).toMatchObject({ tracks: 0, subjects: 0, topics: 0 })
  })
})

describe('agenda', () => {
  it('cria cópias do bloco nas semanas seguintes, no mesmo dia da semana', async () => {
    const { subjectId } = await makeSubject()
    // 28/12/2026 é segunda; as cópias atravessam a virada do ano.
    await createBlock({ subjectId, date: '2026-12-28', start: '08:00', end: '09:30' }, 2)
    const dates = (await rows('blocks')).map((b) => b.date).sort()
    expect(dates).toEqual(['2026-12-28', '2027-01-04', '2027-01-11'])
  })

  it('recusa bloco que termina antes de começar, ao criar e ao editar', async () => {
    const { subjectId } = await makeSubject()
    await expect(createBlock({ subjectId, date: '2026-12-11', start: '10:00', end: '09:00' })).rejects.toThrow()
    const [id] = await createBlock({ subjectId, date: '2026-12-11', start: '08:00', end: '09:00' })
    await expect(updateBlock(id, { end: '07:30' })).rejects.toThrow()
    expect((await store().get<{ end: string }>('blocks', id))?.end).toBe('09:00')
  })

  it('calcula duração e detecta sobreposição', () => {
    const blocks = [
      { id: 'a', subjectId: 's', date: 'd', start: '08:00', end: '09:30' },
      { id: 'b', subjectId: 's', date: 'd', start: '14:00', end: '15:00' },
    ]
    expect(blockMinutes(blocks[0])).toBe(90)
    expect(overlapping(blocks, { start: '09:00', end: '10:00' }).map((b) => b.id)).toEqual(['a'])
    expect(overlapping(blocks, { start: '09:30', end: '14:00' })).toEqual([])
    expect(overlapping(blocks, { start: '08:30', end: '09:00' }, 'a')).toEqual([])
  })
})

describe('aplicar a semana gerada', () => {
  it('cria todos os blocos propostos de uma vez e não mexe nos que já existiam', async () => {
    put('blocks', { id: 'antigo', subjectId: 's1', date: '2026-12-14', start: '08:00', end: '09:00' })
    const spy = vi.spyOn(store(), 'write')
    const ids = applyProposedBlocks([
      { subjectId: 's1', topicId: 't1', date: '2026-12-14', start: '19:00', end: '19:50' },
      { subjectId: 's2', date: '2026-12-15', start: '20:00', end: '20:50' },
    ])
    expect(spy).toHaveBeenCalledTimes(1)
    expect(ids).toHaveLength(2)
    const all = await rows('blocks')
    expect(all).toHaveLength(3)
    expect(all.find((b) => b.id === 'antigo')).toEqual({ id: 'antigo', subjectId: 's1', date: '2026-12-14', start: '08:00', end: '09:00' })
    expect(all.find((b) => b.id === ids[0])).toEqual({ id: ids[0], subjectId: 's1', topicId: 't1', date: '2026-12-14', start: '19:00', end: '19:50' })
    expect(all.find((b) => b.id === ids[1])).toEqual({ id: ids[1], subjectId: 's2', date: '2026-12-15', start: '20:00', end: '20:50' })
    spy.mockRestore()
  })

  it('lista vazia não grava nada', () => {
    const spy = vi.spyOn(store(), 'write')
    expect(applyProposedBlocks([])).toEqual([])
    expect(spy).not.toHaveBeenCalled()
    spy.mockRestore()
  })
})

describe('registro de questões', () => {
  it('recusa acertos maiores que o total', async () => {
    const { subjectId } = await makeSubject()
    await expect(logQuestions({ subjectId, date: '2026-12-11', total: 10, correct: 11 })).rejects.toThrow()
  })
})

describe('dados de exemplo', () => {
  it('carrega com o banco vazio e se recusa a carregar de novo', async () => {
    await seedExampleData()
    const counts = await countAll()
    expect(counts.tracks).toBe(2)
    expect(counts.subjects).toBe(6)
    expect(counts.topics).toBeGreaterThan(0)
    await expect(seedExampleData()).rejects.toThrow()
    expect(await rows('tracks')).toHaveLength(2)
  })

  it('todos os registros apontam para matérias e tópicos que existem', async () => {
    await seedExampleData()
    const subjectIds = new Set((await rows('subjects')).map((r) => r.id))
    const topicIds = new Set((await rows('topics')).map((r) => r.id))
    for (const table of ['topics', 'deadlines', 'blocks', 'sessions', 'questionLogs'] as const) {
      for (const row of await rows(table)) expect(subjectIds.has(row.subjectId as string)).toBe(true)
    }
    for (const b of await rows('blocks')) if (b.topicId) expect(topicIds.has(b.topicId as string)).toBe(true)
  })
})
