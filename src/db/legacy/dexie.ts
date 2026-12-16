import { Dexie, type EntityTable } from 'dexie'
import type { Backup } from '../backup'
import { BACKUP_TABLES } from '../tables'
import type {
  Deadline,
  Flashcard,
  QuestionLog,
  Review,
  ScheduleBlock,
  StudySession,
  Subject,
  Topic,
  Track,
} from '../types'

/** Tabelas que o banco antigo (Dexie) conhecia; `questions` veio depois e nunca esteve nele. */
export const LEGACY_TABLES = BACKUP_TABLES.filter((t) => t !== 'questions')

/** Banco antigo, de antes do login. Só é lido para migrar os dados para a conta. */
export const LEGACY_DB_NAME = 'agenda-estudos'

export const legacyDb = new Dexie(LEGACY_DB_NAME) as Dexie & {
  tracks: EntityTable<Track, 'id'>
  subjects: EntityTable<Subject, 'id'>
  topics: EntityTable<Topic, 'id'>
  deadlines: EntityTable<Deadline, 'id'>
  blocks: EntityTable<ScheduleBlock, 'id'>
  sessions: EntityTable<StudySession, 'id'>
  questionLogs: EntityTable<QuestionLog, 'id'>
  reviews: EntityTable<Review, 'id'>
  flashcards: EntityTable<Flashcard, 'id'>
}

// Mesmo schema da época do Dexie: abrir com versão diferente mudaria o banco dos aparelhos antigos.
legacyDb.version(1).stores({
  tracks: 'id, type',
  subjects: 'id, trackId',
  topics: 'id, subjectId, status, [subjectId+order]',
  deadlines: 'id, subjectId, date',
  blocks: 'id, subjectId, date',
  sessions: 'id, subjectId, startedAt',
  questionLogs: 'id, subjectId, date',
  reviews: 'id, topicId, dueDate',
})

legacyDb.version(2).stores({
  flashcards: 'id, subjectId, topicId, dueDate',
})

/** Dados antigos no formato de backup, ou null se o banco não existe ou está vazio. Nunca cria o banco. */
export async function readLegacyBackup(): Promise<Backup | null> {
  // Abrir o Dexie criaria o banco; checa antes para aparelhos novos não ganharem um banco vazio.
  if (!(await Dexie.exists(LEGACY_DB_NAME))) return null
  const entries = await Promise.all(
    LEGACY_TABLES.map(async (name) => [name, (await legacyDb.table(name).toArray()) as Record<string, unknown>[]] as const),
  )
  if (entries.every(([, rows]) => rows.length === 0)) return null
  return {
    app: 'agenda-estudos',
    version: 1,
    exportedAt: new Date().toISOString(),
    tables: { ...Object.fromEntries(entries), questions: [] } as unknown as Backup['tables'],
  }
}

/** Apaga o banco antigo (fecha a conexão antes, senão a exclusão fica bloqueada). */
export async function deleteLegacyDb(): Promise<void> {
  // disableAutoOpen: false deixa a instância reabrir se o banco for lido de novo depois.
  await legacyDb.delete({ disableAutoOpen: false })
}
