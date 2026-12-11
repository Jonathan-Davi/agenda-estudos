import { beforeEach, describe, expect, it } from 'vitest'
import { db } from './schema'
import { clearAllData } from './seed'
import {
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

beforeEach(clearAllData)

async function makeTopic() {
  const trackId = await createTrack({ name: 'TRT', type: 'concurso', color: '#fff' })
  const subjectId = await createSubject({ trackId, name: 'Português', color: '#fff', weeklyGoalMinutes: 0 })
  return createTopic(subjectId, 'Crase')
}

const reviewsOf = async (topicId: string) => (await db.reviews.where('topicId').equals(topicId).sortBy('dueDate'))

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
    expect(await db.reviews.count()).toBe(3)
    await cycleTopicStatus(id) // a estudar
    expect(await db.reviews.count()).toBe(0)
  })

  it('adiar joga a revisão para amanhã', async () => {
    const id = await makeTopic()
    await setTopicStatus(id, 'done')
    const [, second] = await reviewsOf(id)
    await postponeReview(second.id)
    expect((await db.reviews.get(second.id))?.dueDate).toBe(isoDaysFromToday(1))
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
