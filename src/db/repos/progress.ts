import { db, newId } from '../schema'
import type { QuestionLog, StudySession } from '../types'

export type SessionInput = Omit<StudySession, 'id'>
export type QuestionLogInput = Omit<QuestionLog, 'id'>

/**
 * Salva uma sessão. Com `id` fixo, salvar de novo substitui em vez de duplicar
 * (o timer usa isso: se duas abas encerrarem o mesmo foco, fica uma sessão só).
 */
export async function saveSession(input: SessionInput, id: string = newId()) {
  await db.sessions.put({ ...input, id })
  return id
}

export function deleteSession(id: string) {
  return db.sessions.delete(id)
}

export async function logQuestions(input: QuestionLogInput) {
  if (input.total <= 0 || input.correct < 0 || input.correct > input.total) {
    throw new Error('Número de acertos precisa estar entre 0 e o total de questões.')
  }
  const id = newId()
  await db.questionLogs.add({ ...input, id })
  return id
}

export function deleteQuestionLog(id: string) {
  return db.questionLogs.delete(id)
}
