import { newId } from '../ids'
import { store, type WriteOp } from '../store'
import type { Subject } from '../types'
import { listIn } from './util'

export type SubjectInput = Omit<Subject, 'id' | 'archived'> & { archived?: boolean }

export async function createSubject(input: SubjectInput) {
  const id = newId()
  store().write([{ type: 'set', table: 'subjects', value: { archived: false, ...input, id } }])
  return id
}

export function updateSubject(id: string, changes: Partial<Omit<Subject, 'id'>>) {
  store().write([{ type: 'update', table: 'subjects', id, changes }])
}

/** Esconde a matéria das listas sem perder o histórico de sessões e questões. */
export function archiveSubject(id: string, archived = true) {
  store().write([{ type: 'update', table: 'subjects', id, changes: { archived } }])
}

/** Apaga a matéria e todo o histórico dela (tópicos, prazos, blocos, sessões, questões, revisões, cartões). */
export async function deleteSubject(id: string) {
  store().write(await deleteSubjectsCascade([id]))
}

const BY_SUBJECT = ['topics', 'deadlines', 'blocks', 'sessions', 'questionLogs', 'flashcards', 'questions'] as const

/** Monta as operações de apagar as matérias e tudo delas (lendo do cache); quem chama grava num só `write`. */
export async function deleteSubjectsCascade(subjectIds: string[]): Promise<WriteOp[]> {
  if (subjectIds.length === 0) return []
  const rows = await Promise.all(BY_SUBJECT.map((table) => listIn<{ id: string }>(table, 'subjectId', subjectIds)))
  const topicIds = rows[BY_SUBJECT.indexOf('topics')].map((t) => t.id)
  const reviews = await listIn<{ id: string }>('reviews', 'topicId', topicIds)
  const ops: WriteOp[] = []
  BY_SUBJECT.forEach((table, i) => rows[i].forEach((r) => ops.push({ type: 'delete', table, id: r.id })))
  reviews.forEach((r) => ops.push({ type: 'delete', table: 'reviews', id: r.id }))
  subjectIds.forEach((id) => ops.push({ type: 'delete', table: 'subjects', id }))
  return ops
}
