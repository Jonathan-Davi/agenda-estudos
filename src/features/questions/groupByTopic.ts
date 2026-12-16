import type { Question, Topic } from '@/db/types'

export interface QuestionGroup {
  /** null = questões sem tópico (ou de tópico apagado). */
  topicId: string | null
  title: string
  questions: Question[]
}

/** Agrupa as questões por tópico na ordem dos tópicos; "Sem tópico" vem por último. Grupos vazios não aparecem. */
export function groupByTopic(questions: Question[], topics: Topic[]): QuestionGroup[] {
  const known = new Set(topics.map((t) => t.id))
  const groups: QuestionGroup[] = [...topics]
    .sort((a, b) => a.order - b.order)
    .map((t) => ({ topicId: t.id, title: t.title, questions: questions.filter((q) => q.topicId === t.id) }))
    .filter((g) => g.questions.length > 0)
  const loose = questions.filter((q) => !q.topicId || !known.has(q.topicId))
  if (loose.length > 0) groups.push({ topicId: null, title: 'Sem tópico', questions: loose })
  return groups
}
