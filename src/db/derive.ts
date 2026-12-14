import type { Flashcard, Review, ScheduleBlock, Subject, Topic } from './types'

/** Funções puras: o Firestore só filtra por um campo, o resto da lógica das consultas vive aqui. */

/** Tópicos concluídos e totais de cada matéria, por id da matéria. */
export function topicCounts(topics: Topic[]): Record<string, { done: number; total: number }> {
  const counts: Record<string, { done: number; total: number }> = {}
  for (const t of topics) {
    const c = (counts[t.subjectId] ??= { done: 0, total: 0 })
    c.total++
    if (t.status === 'done') c.done++
  }
  return counts
}

/** Revisões pendentes até `todayISO`, com tópico e matéria; ignora órfãs e matérias arquivadas. */
export function dueReviews(reviews: Review[], topics: Topic[], subjects: Subject[], todayISO: string) {
  const topicById = new Map(topics.map((t) => [t.id, t]))
  const subjectById = new Map(subjects.map((s) => [s.id, s]))
  return reviews
    .filter((r) => !r.doneAt && r.dueDate <= todayISO)
    .map((review) => {
      const topic = topicById.get(review.topicId)
      return { review, topic, subject: topic && subjectById.get(topic.subjectId) }
    })
    .filter((x): x is { review: Review; topic: Topic; subject: Subject } => !!x.topic && !!x.subject && !x.subject.archived)
    .sort((a, b) => a.review.dueDate.localeCompare(b.review.dueDate))
}

/** Próxima revisão pendente de cada tópico de `topicIds`, por id do tópico. */
export function nextReviews(reviews: Review[], topicIds: string[]): Map<string, Review> {
  const ids = new Set(topicIds)
  const next = new Map<string, Review>()
  for (const r of reviews) {
    if (r.doneAt || !ids.has(r.topicId)) continue
    const current = next.get(r.topicId)
    if (!current || r.dueDate < current.dueDate) next.set(r.topicId, r)
  }
  return next
}

/** Cartões vencidos até `todayISO` (de uma matéria ou de todas), sem matérias arquivadas; mais atrasados primeiro. */
export function dueFlashcards(cards: Flashcard[], subjects: Subject[], todayISO: string, subjectId?: string) {
  const byId = new Map(subjects.filter((s) => !s.archived).map((s) => [s.id, s]))
  return cards
    .filter((c) => c.dueDate <= todayISO && (!subjectId || c.subjectId === subjectId) && byId.has(c.subjectId))
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.createdAt.localeCompare(b.createdAt))
    .map((card) => ({ card, subject: byId.get(card.subjectId)! }))
}

/** Blocos por dia e horário de início. */
export function sortBlocks(blocks: ScheduleBlock[]): ScheduleBlock[] {
  return [...blocks].sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start))
}
