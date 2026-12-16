import type { Question, Topic } from '../../db/types'

/** Tópicos que têm questões, com a contagem, na ordem dos tópicos. */
export function topicOptions(topics: Topic[], questions: Question[]): { value: string; label: string; count: number }[] {
  const counts = new Map<string, number>()
  for (const q of questions) if (q.topicId) counts.set(q.topicId, (counts.get(q.topicId) ?? 0) + 1)
  return topics.filter((t) => counts.has(t.id)).map((t) => ({ value: t.id, label: t.title, count: counts.get(t.id)! }))
}
