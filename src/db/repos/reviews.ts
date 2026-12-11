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
