import { addDays, differenceInCalendarDays } from 'date-fns'
import { newId } from '../schema'
import { store, type WriteOp } from '../store'
import { listIn, serialized } from './util'
import type { Review, Topic } from '../types'
import { parseISODate, toISODate } from '@/lib/dates'

/** Dias depois da conclusão do tópico em que cada revisão vence. */
export const REVIEW_INTERVALS = [1, 7, 30] as const

/**
 * Monta as operações que agendam as revisões de um tópico recém-concluído, trocando as pendentes
 * que já existiam. As revisões já feitas ficam no histórico. Quem chama grava tudo num só `write`.
 */
export async function scheduleReviews(topicId: string, completedAt: Date): Promise<WriteOp[]> {
  const ops = await clearPendingReviews(topicId)
  for (const days of REVIEW_INTERVALS) {
    ops.push({
      type: 'set',
      table: 'reviews',
      value: { id: newId(), topicId, dueDate: toISODate(addDays(completedAt, days)) },
    })
  }
  return ops
}

/** Monta as operações que removem as revisões ainda não feitas (ex.: o tópico deixou de estar concluído). */
export async function clearPendingReviews(topicId: string): Promise<WriteOp[]> {
  const reviews = await store().list<Review>('reviews', [['topicId', '==', topicId]])
  return reviews.filter((r) => !r.doneAt).map((r) => ({ type: 'delete', table: 'reviews', id: r.id }))
}

export function completeReview(id: string) {
  store().write([{ type: 'update', table: 'reviews', id, changes: { doneAt: new Date().toISOString() } }])
}

/** Joga a revisão para amanhã (ou `days` dias a partir de hoje). */
export function postponeReview(id: string, days = 1) {
  store().write([{ type: 'update', table: 'reviews', id, changes: { dueDate: toISODate(addDays(new Date(), days)) } }])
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
  return serialized(async () => {
    const done = await store().list<Topic>('topics', [['status', '==', 'done']])
    const existing = new Set((await listIn<Review>('reviews', 'topicId', done.map((t) => t.id))).map((r) => r.topicId))
    const ops: WriteOp[] = []
    let count = 0
    for (const topic of done) {
      if (existing.has(topic.id)) continue
      const completedAt = topic.completedAt ? new Date(topic.completedAt) : today
      // Ids fixos: se a leitura de revisões vier incompleta (cache), regravar sobrescreve em vez de duplicar.
      backfillDueDates(completedAt, today).forEach((dueDate, i) => {
        ops.push({ type: 'set', table: 'reviews', value: { id: `${topic.id}-backfill-${i}`, topicId: topic.id, dueDate } })
      })
      count++
    }
    if (ops.length) store().write(ops)
    return count
  })
}
