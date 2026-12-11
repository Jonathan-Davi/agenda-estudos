import type { QuestionLog } from '@/db/types'

export interface TopicAccuracy {
  /** `null` agrupa os registros sem tópico. */
  topicId: string | null
  total: number
  correct: number
  rate: number
}

/** Acertos somados por tópico, do pior aproveitamento para o melhor (onde focar primeiro). */
export function accuracyByTopic(logs: QuestionLog[]): TopicAccuracy[] {
  const map = new Map<string | null, { total: number; correct: number }>()
  for (const l of logs) {
    const key = l.topicId ?? null
    const acc = map.get(key) ?? { total: 0, correct: 0 }
    acc.total += l.total
    acc.correct += l.correct
    map.set(key, acc)
  }
  return [...map.entries()]
    .map(([topicId, { total, correct }]) => ({ topicId, total, correct, rate: total ? correct / total : 0 }))
    .sort((a, b) => a.rate - b.rate || b.total - a.total)
}
