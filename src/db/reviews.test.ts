import { describe, expect, it } from 'vitest'
import { setStore, store } from './store'
import type { Review, Topic } from './types'
import {
  backfillDueDates,
  backfillReviews,
  completeReview,
  createSubject,
  createTopic,
  createTrack,
  cycleTopicStatus,
  postponeReview,
  reviewNumber,
  setTopicStatus,
} from './repos'
import { isoDaysFromToday } from '@/lib/dates'

async function makeTopic() {
  const trackId = await createTrack({ name: 'TRT', type: 'concurso', color: '#fff' })
  const subjectId = await createSubject({ trackId, name: 'Português', color: '#fff', weeklyGoalMinutes: 0 })
  return createTopic(subjectId, 'Crase')
}

const reviewsOf = async (topicId: string) =>
  (await store().list<Review>('reviews', [['topicId', '==', topicId]])).sort((a, b) => a.dueDate.localeCompare(b.dueDate))
const reviewCount = async () => (await store().list('reviews')).length

describe('revisões', () => {
  it('concluir o tópico agenda revisões em 1, 7 e 30 dias', async () => {
    const id = await makeTopic()
    await setTopicStatus(id, 'done')
    expect((await reviewsOf(id)).map((r) => r.dueDate)).toEqual([
      isoDaysFromToday(1),
      isoDaysFromToday(7),
      isoDaysFromToday(30),
    ])
  })

  it('reabrir o tópico cancela as pendentes e mantém as feitas', async () => {
    const id = await makeTopic()
    await setTopicStatus(id, 'done')
    const [first] = await reviewsOf(id)
    await completeReview(first.id)

    await setTopicStatus(id, 'todo')
    const left = await reviewsOf(id)
    expect(left).toHaveLength(1)
    expect(left[0].doneAt).toBeDefined()
  })

  it('concluir de novo não duplica as revisões pendentes', async () => {
    const id = await makeTopic()
    await setTopicStatus(id, 'done')
    await setTopicStatus(id, 'done') // sem mudança: nada acontece
    await setTopicStatus(id, 'doing')
    await setTopicStatus(id, 'done')
    expect((await reviewsOf(id)).filter((r) => !r.doneAt)).toHaveLength(3)
  })

  it('o ciclo pelo toque também agenda e cancela', async () => {
    const id = await makeTopic()
    await cycleTopicStatus(id) // estudando
    await cycleTopicStatus(id) // concluído
    expect(await reviewCount()).toBe(3)
    await cycleTopicStatus(id) // a estudar
    expect(await reviewCount()).toBe(0)
  })

  it('adiar joga a revisão para amanhã', async () => {
    const id = await makeTopic()
    await setTopicStatus(id, 'done')
    const [, second] = await reviewsOf(id)
    await postponeReview(second.id)
    expect((await store().get<Review>('reviews', second.id))?.dueDate).toBe(isoDaysFromToday(1))
  })

  it('sabe qual revisão é (1ª, 2ª, 3ª), mesmo adiada', () => {
    const topic = { completedAt: new Date(2026, 11, 1, 15).toISOString() }
    const review = (dueDate: string) => ({ id: 'r', topicId: 't', dueDate })
    expect(reviewNumber(review('2026-12-02'), topic)).toBe(1)
    expect(reviewNumber(review('2026-12-04'), topic)).toBe(1) // 1ª adiada 2 dias
    expect(reviewNumber(review('2026-12-08'), topic)).toBe(2)
    expect(reviewNumber(review('2026-12-31'), topic)).toBe(3)
    expect(reviewNumber(review('2026-12-02'), {})).toBeUndefined()
  })
})

describe('revisões de tópicos concluídos antes da v2', () => {
  const today = new Date(2026, 11, 11)

  it('mantém as datas futuras e junta as atrasadas numa revisão para hoje', () => {
    expect(backfillDueDates(new Date(2026, 11, 1), today)).toEqual(['2026-12-11', '2026-12-31'])
    expect(backfillDueDates(new Date(2026, 9, 1), today)).toEqual(['2026-12-11'])
    expect(backfillDueDates(new Date(2026, 11, 10), today)).toEqual(['2026-12-11', '2026-12-17', '2027-01-09'])
    expect(backfillDueDates(new Date(2026, 11, 11), today)).toEqual(['2026-12-12', '2026-12-18', '2027-01-10'])
  })

  it('cria revisões só para concluídos sem nenhuma, e rodar de novo não duplica', async () => {
    const old = await makeTopic()
    store().write([{ type: 'update', table: 'topics', id: old, changes: { status: 'done', completedAt: new Date(2026, 10, 1).toISOString() } }])
    const withReviews = await createTopic((await store().get<Topic>('topics', old))!.subjectId, 'Vírgula')
    await setTopicStatus(withReviews, 'done')
    const before = await reviewsOf(withReviews)

    expect(await backfillReviews(today)).toBe(1)
    expect((await reviewsOf(old)).map((r) => r.dueDate)).toEqual(['2026-12-11'])
    expect(await reviewsOf(withReviews)).toEqual(before)
    expect(await backfillReviews(today)).toBe(0)
    expect(await reviewCount()).toBe(4)
  })

  it('é idempotente mesmo se a leitura das revisões existentes vier vazia', async () => {
    const old = await makeTopic()
    store().write([{ type: 'update', table: 'topics', id: old, changes: { status: 'done', completedAt: new Date(2026, 10, 1).toISOString() } }])
    await backfillReviews(today)
    const expected = (await reviewsOf(old)).length
    expect(expected).toBe(1)

    // Simula leitura incompleta do cache: as revisões não aparecem na listagem.
    const real = store()
    const blind = { ...real, list: (t: never, f?: never) => (t === 'reviews' ? Promise.resolve([]) : real.list(t, f)) }
    setStore(blind as typeof real)
    await backfillReviews(today)
    await backfillReviews(today)
    setStore(real)

    expect(await reviewsOf(old)).toHaveLength(expected)
  })
})
