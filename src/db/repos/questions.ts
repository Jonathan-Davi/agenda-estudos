import { newId } from '../ids'
import { REMOVE, store } from '../store'
import type { Question, QuestionLog } from '../types'

export type QuestionInput = Omit<Question, 'id' | 'createdAt' | 'lastResult' | 'lastAnsweredAt'>

export const MIN_OPTIONS = 2
export const MAX_OPTIONS = 5

/** Mensagem de erro em português, ou null se a questão pode ser salva. */
export function validateQuestion(input: QuestionInput): string | null {
  if (!input.statement.trim()) return 'Escreva o enunciado.'
  if (input.kind === 'open') {
    return input.answer?.trim() ? null : 'Escreva a resposta.'
  }
  const options = input.options ?? []
  if (options.length < MIN_OPTIONS) return `Informe ao menos ${MIN_OPTIONS} alternativas.`
  if (options.length > MAX_OPTIONS) return `Use no máximo ${MAX_OPTIONS} alternativas.`
  if (options.some((o) => !o.trim())) return 'Preencha todas as alternativas.'
  const c = input.correctIndex
  if (c === undefined || !Number.isInteger(c) || c < 0 || c >= options.length) return 'Marque a alternativa certa.'
  return null
}

/** Tira espaços das pontas e remove os campos que não pertencem ao tipo. */
export function normalizeQuestionInput(input: QuestionInput): QuestionInput {
  const out: QuestionInput = {
    subjectId: input.subjectId,
    topicId: input.topicId || undefined,
    kind: input.kind,
    difficulty: input.difficulty,
    statement: input.statement.trim(),
  }
  if (input.kind === 'choice') {
    out.options = (input.options ?? []).map((o) => o.trim())
    out.correctIndex = input.correctIndex
  } else {
    out.answer = (input.answer ?? '').trim()
  }
  const explanation = input.explanation?.trim()
  if (explanation) out.explanation = explanation
  return out
}

export function createQuestion(input: QuestionInput): string {
  const error = validateQuestion(input)
  if (error) throw new Error(error)
  const id = newId()
  const value = { ...normalizeQuestionInput(input), id, createdAt: new Date().toISOString() }
  store().write([{ type: 'set', table: 'questions', value }])
  return id
}

/** Edita o conteúdo; o último resultado (`lastResult`) fica como estava. */
export function updateQuestion(id: string, input: QuestionInput): void {
  const error = validateQuestion(input)
  if (error) throw new Error(error)
  const q = normalizeQuestionInput(input)
  store().write([
    {
      type: 'update',
      table: 'questions',
      id,
      // Campos que não valem para o tipo ou ficaram vazios são apagados (undefined seria ignorado pelo Firestore).
      changes: {
        topicId: q.topicId ?? REMOVE,
        kind: q.kind,
        difficulty: q.difficulty,
        statement: q.statement,
        options: q.options ?? REMOVE,
        correctIndex: q.correctIndex ?? REMOVE,
        answer: q.answer ?? REMOVE,
        explanation: q.explanation ?? REMOVE,
      },
    },
  ])
}

export function deleteQuestion(id: string): void {
  store().write([{ type: 'delete', table: 'questions', id }])
}

/** Acumulado de uma bateria para um tópico (um registro de aproveitamento por tópico). */
export interface BatteryLog {
  id: string
  total: number
  correct: number
}

/** Registra uma resposta: atualiza a questão e soma no registro do dia, tudo num só `write`. */
export function answerQuestion(q: Question, correct: boolean, log: BatteryLog | undefined, todayISO: string): BatteryLog {
  const next: BatteryLog = {
    id: log?.id ?? newId(),
    total: (log?.total ?? 0) + 1,
    correct: (log?.correct ?? 0) + (correct ? 1 : 0),
  }
  const value: QuestionLog & Record<string, unknown> = { ...next, subjectId: q.subjectId, date: todayISO }
  // Sem tópico, a chave fica de fora (undefined não é aceito pelo Firestore).
  if (q.topicId) value.topicId = q.topicId
  store().write([
    {
      type: 'update',
      table: 'questions',
      id: q.id,
      changes: { lastResult: correct ? 'correct' : 'wrong', lastAnsweredAt: new Date().toISOString() },
    },
    { type: 'set', table: 'questionLogs', value },
  ])
  return next
}
