import type { Difficulty, Question } from '../../db/types'

export interface BatteryFilters {
  topicId: string | 'all'
  difficulty: Difficulty | 'all'
  which: 'all' | 'wrong' | 'unseen'
}

export interface BatteryAnswer {
  questionId: string
  topicId?: string
  correct: boolean
}

/** Questões que passam pelos filtros: erradas = última vez errou; nunca feitas = sem resultado. */
export function matching(questions: Question[], f: BatteryFilters): Question[] {
  return questions.filter(
    (q) =>
      (f.topicId === 'all' || q.topicId === f.topicId) &&
      (f.difficulty === 'all' || q.difficulty === f.difficulty) &&
      (f.which === 'all' || (f.which === 'wrong' ? q.lastResult === 'wrong' : !q.lastResult)),
  )
}

/** Sorteia (Fisher–Yates) até `count` ids, sem repetir. */
export function drawBattery(pool: Question[], count: number | 'all', random: () => number = Math.random): string[] {
  const ids = pool.map((q) => q.id)
  for (let i = ids.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[ids[i], ids[j]] = [ids[j], ids[i]]
  }
  return count === 'all' ? ids : ids.slice(0, count)
}

/** Questões na ordem dos ids; pula as que foram apagadas no meio da bateria. */
export function resolveBattery(ids: string[], questions: Question[]): Question[] {
  const byId = new Map(questions.map((q) => [q.id, q]))
  return ids.flatMap((id) => {
    const q = byId.get(id)
    return q ? [q] : []
  })
}

export function summarize(answers: BatteryAnswer[]): {
  total: number
  correct: number
  byTopic: { topicId: string | null; total: number; correct: number }[]
  wrongIds: string[]
} {
  const byTopic = new Map<string | null, { topicId: string | null; total: number; correct: number }>()
  for (const a of answers) {
    const key = a.topicId ?? null
    const row = byTopic.get(key) ?? { topicId: key, total: 0, correct: 0 }
    row.total++
    if (a.correct) row.correct++
    byTopic.set(key, row)
  }
  return {
    total: answers.length,
    correct: answers.filter((a) => a.correct).length,
    byTopic: [...byTopic.values()],
    wrongIds: answers.filter((a) => !a.correct).map((a) => a.questionId),
  }
}
