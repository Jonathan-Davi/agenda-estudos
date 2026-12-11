import { db, newId } from '../schema'
import type { Subject } from '../types'

export type SubjectInput = Omit<Subject, 'id' | 'archived'> & { archived?: boolean }

export async function createSubject(input: SubjectInput) {
  const id = newId()
  await db.subjects.add({ archived: false, ...input, id })
  return id
}

export function updateSubject(id: string, changes: Partial<Omit<Subject, 'id'>>) {
  return db.subjects.update(id, changes)
}

/** Esconde a matéria das listas sem perder o histórico de sessões e questões. */
export function archiveSubject(id: string, archived = true) {
  return db.subjects.update(id, { archived })
}

/** Apaga a matéria e todo o histórico dela (tópicos, prazos, blocos, sessões, questões, revisões, cartões). */
export function deleteSubject(id: string) {
  return db.transaction('rw', db.tables, () => deleteSubjectsCascade([id]))
}

/** Precisa rodar dentro de uma transação que inclua todas as tabelas. */
export async function deleteSubjectsCascade(subjectIds: string[]) {
  if (subjectIds.length === 0) return
  const topicIds = await db.topics.where('subjectId').anyOf(subjectIds).primaryKeys()
  await db.reviews.where('topicId').anyOf(topicIds).delete()
  await Promise.all([
    db.topics.where('subjectId').anyOf(subjectIds).delete(),
    db.deadlines.where('subjectId').anyOf(subjectIds).delete(),
    db.blocks.where('subjectId').anyOf(subjectIds).delete(),
    db.sessions.where('subjectId').anyOf(subjectIds).delete(),
    db.questionLogs.where('subjectId').anyOf(subjectIds).delete(),
    db.flashcards.where('subjectId').anyOf(subjectIds).delete(),
  ])
  await db.subjects.bulkDelete(subjectIds)
}
