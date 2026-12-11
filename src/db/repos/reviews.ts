import { addDays, differenceInCalendarDays } from 'date-fns'
import { db, newId } from '../schema'
import type { Review, Topic } from '../types'
import { parseISODate, toISODate } from '@/lib/dates'

/** Dias depois da conclusão do tópico em que cada revisão vence. */
export const REVIEW_INTERVALS = [1, 7, 30] as const

/**
 * Agenda as revisões de um tópico recém-concluído, trocando as pendentes que já existiam.
 * As revisões já feitas ficam no histórico. Precisa rodar numa transação com `topics` e `reviews`.
 */
export async function scheduleReviews(topicId: string, completedAt: Date) {
  await clearPendingReviews(topicId)
  await db.reviews.bulkAdd(
    REVIEW_INTERVALS.map((days) => ({ id: newId(), topicId, dueDate: toISODate(addDays(completedAt, days)) })),
  )
}

/** Remove as revisões ainda não feitas (ex.: o tópico deixou de estar concluído). */
export function clearPendingReviews(topicId: string) {
  return db.reviews
    .where('topicId')
    .equals(topicId)
    .filter((r) => !r.doneAt)
    .delete()
}

export function completeReview(id: string) {
  return db.reviews.update(id, { doneAt: new Date().toISOString() })
}

/** Joga a revisão para amanhã (ou `days` dias a partir de hoje). */
export function postponeReview(id: string, days = 1) {
  return db.reviews.update(id, { dueDate: toISODate(addDays(new Date(), days)) })
}

/**
 * Qual revisão é esta (1ª, 2ª, 3ª), pela distância entre a conclusão do tópico e o vencimento original.
 * Se a revisão foi adiada, usa a mais próxima.
 */
export function reviewNumber(review: Review, topic: Pick<Topic, 'completedAt'>) {
  if (!topic.completedAt) return undefined
  const gap = differenceInCalendarDays(parseISODate(review.dueDate), new Date(topic.completedAt))
  let best = 0
  REVIEW_INTERVALS.forEach((d, i) => {
    if (gap >= d) best = i
  })
  return best + 1
}

/**
 * Datas das revisões de um tópico concluído antes de existir revisão espaçada.
 * As que ainda estão no futuro mantêm a data; as que já passaram viram uma só, para hoje,
 * em vez de aparecerem todas atrasadas de uma vez.
 */
export function backfillDueDates(completedAt: Date, today: Date): string[] {
  const todayISO = toISODate(today)
  const dates = REVIEW_INTERVALS.map((days) => toISODate(addDays(completedAt, days)))
  const future = dates.filter((d) => d > todayISO)
  return future.length < dates.length ? [todayISO, ...future] : future
}

/**
 * Cria revisões para os tópicos concluídos que não têm nenhuma (concluídos antes da v2 ou vindos de
 * um backup antigo). Tópico que já teve revisão, feita ou não, fica como está; por isso pode rodar
 * sempre que o app abre. Devolve quantos tópicos ganharam revisões.
 */
export function backfillReviews(today = new Date()) {
  return db.transaction('rw', db.topics, db.reviews, async () => {
    const done = await db.topics.where('status').equals('done').toArray()
    let count = 0
    for (const topic of done) {
      if ((await db.reviews.where('topicId').equals(topic.id).count()) > 0) continue
      const completedAt = topic.completedAt ? new Date(topic.completedAt) : today
      const dates = backfillDueDates(completedAt, today)
      await db.reviews.bulkAdd(dates.map((dueDate) => ({ id: newId(), topicId: topic.id, dueDate })))
      count++
    }
    return count
  })
}
