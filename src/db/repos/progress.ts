import { newId } from '../schema'
import { store } from '../store'
import type { QuestionLog, StudySession } from '../types'

export type SessionInput = Omit<StudySession, 'id'>
export type QuestionLogInput = Omit<QuestionLog, 'id'>

/**
 * Salva uma sessão. Com `id` fixo, salvar de novo substitui em vez de duplicar
 * (o timer usa isso: se duas abas encerrarem o mesmo foco, fica uma sessão só).
 */
export async function saveSession(input: SessionInput, id: string = newId()) {
  store().write([{ type: 'set', table: 'sessions', value: { ...input, id } }])
  return id
}

export function deleteSession(id: string) {
  store().write([{ type: 'delete', table: 'sessions', id }])
}

export async function logQuestions(input: QuestionLogInput) {
  if (input.total <= 0 || input.correct < 0 || input.correct > input.total) {
    throw new Error('Número de acertos precisa estar entre 0 e o total de questões.')
  }
  const id = newId()
  store().write([{ type: 'set', table: 'questionLogs', value: { ...input, id } }])
  return id
}

export function deleteQuestionLog(id: string) {
  store().write([{ type: 'delete', table: 'questionLogs', id }])
}
