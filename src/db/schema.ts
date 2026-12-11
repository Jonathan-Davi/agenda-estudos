import { Dexie, type EntityTable } from 'dexie'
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
} from './types'

export const db = new Dexie('agenda-estudos') as Dexie & {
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

// Só os campos usados em consultas entram no índice. Ao mudar o schema, crie db.version(2) em vez de editar esta.
db.version(1).stores({
  tracks: 'id, type',
  subjects: 'id, trackId',
  topics: 'id, subjectId, status, [subjectId+order]',
  deadlines: 'id, subjectId, date',
  blocks: 'id, subjectId, date',
  sessions: 'id, subjectId, startedAt',
  questionLogs: 'id, subjectId, date',
  reviews: 'id, topicId, dueDate',
})

db.version(2).stores({
  flashcards: 'id, subjectId, topicId, dueDate',
})

export const newId = () => crypto.randomUUID()
