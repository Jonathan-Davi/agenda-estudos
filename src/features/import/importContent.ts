import { newId } from '@/db/ids'
import { store, type WriteOp } from '@/db/store'
import type { Flashcard, Question, Subject, Topic, Track } from '@/db/types'
import { SUBJECT_COLORS, TRACK_COLORS } from '@/lib/colors'
import { toISODate } from '@/lib/dates'
import { normalize, type ParsedContent } from './contentFile'

export interface ImportSummary {
  newTracks: number
  newSubjects: number
  /** Matérias que já existiam e vão receber conteúdo novo. */
  existingSubjects: number
  newTopics: number
  newCards: number
  newQuestions: number
  /** Tópicos, cartões e questões que já existiam (mesmo nome/pergunta/enunciado) e foram pulados. */
  skipped: number
  /** Ids das matérias criadas ou reaproveitadas, na ordem do conteúdo (sem repetição). */
  subjectIds: string[]
}

/**
 * Acrescenta o conteúdo do arquivo ao banco. Trilha, matéria e tópico com o mesmo nome dos existentes
 * (sem diferença de maiúsculas e acentos) são reaproveitados; cartão com a mesma pergunta na matéria é pulado.
 * Com `dryRun`, só calcula o resumo para mostrar antes de confirmar. A gravação é um único `write`.
 */
export async function importContent(content: ParsedContent, { dryRun = false } = {}): Promise<ImportSummary> {
  const summary: ImportSummary = { newTracks: 0, newSubjects: 0, existingSubjects: 0, newTopics: 0, newCards: 0, newQuestions: 0, skipped: 0, subjectIds: [] }
  const now = new Date()
  const tracks = await store().list<Track>('tracks')
  const subjects = await store().list<Subject>('subjects')

  const add = {
    tracks: [] as Track[],
    subjects: [] as Subject[],
    topics: [] as Topic[],
    cards: [] as Flashcard[],
    questions: [] as Question[],
  }

  for (const t of content.tracks) {
    let track = tracks.find((x) => normalize(x.name) === normalize(t.name))
    if (!track) {
      track = { id: newId(), name: t.name, type: t.type, color: TRACK_COLORS[t.type] }
      tracks.push(track)
      add.tracks.push(track)
      summary.newTracks++
    }

    for (const s of t.subjects) {
      const inTrack = subjects.filter((x) => x.trackId === track.id)
      let subject = inTrack.find((x) => normalize(x.name) === normalize(s.name))
      let topics: Topic[] = []
      let cards: Flashcard[] = []
      let questions: Question[] = []
      if (subject) {
        summary.existingSubjects++
        topics = await store().list<Topic>('topics', [['subjectId', '==', subject.id]])
        cards = await store().list<Flashcard>('flashcards', [['subjectId', '==', subject.id]])
        questions = await store().list<Question>('questions', [['subjectId', '==', subject.id]])
      } else {
        // Cor: a primeira da paleta que ainda não está em uso na trilha.
        const used = new Set(inTrack.map((x) => x.color))
        const color = s.color ?? SUBJECT_COLORS.find((c) => !used.has(c)) ?? SUBJECT_COLORS[inTrack.length % SUBJECT_COLORS.length]
        subject = { id: newId(), trackId: track.id, name: s.name, color, weeklyGoalMinutes: s.weeklyGoalMinutes ?? 0, archived: false }
        subjects.push(subject)
        add.subjects.push(subject)
        summary.newSubjects++
      }

      if (!summary.subjectIds.includes(subject.id)) summary.subjectIds.push(subject.id)

      let order = topics.reduce((max, x) => Math.max(max, x.order), -1) + 1
      for (const title of s.topics) {
        if (topics.some((x) => normalize(x.title) === normalize(title))) {
          summary.skipped++
          continue
        }
        const topic: Topic = { id: newId(), subjectId: subject.id, title, status: 'todo', order: order++ }
        topics.push(topic)
        add.topics.push(topic)
        summary.newTopics++
      }

      for (const c of s.cards) {
        if (cards.some((x) => normalize(x.front) === normalize(c.front))) {
          summary.skipped++
          continue
        }
        const topicId = c.topic ? topics.find((x) => normalize(x.title) === normalize(c.topic!))?.id : undefined
        const card: Flashcard = {
          id: newId(),
          subjectId: subject.id,
          topicId,
          front: c.front,
          back: c.back,
          createdAt: now.toISOString(),
          dueDate: toISODate(now),
          intervalDays: 0,
          ease: 2.5,
          reps: 0,
          lapses: 0,
        }
        cards.push(card)
        add.cards.push(card)
        summary.newCards++
      }

      for (const q of s.questions) {
        if (questions.some((x) => normalize(x.statement) === normalize(q.statement))) {
          summary.skipped++
          continue
        }
        const { topic, ...rest } = q
        const topicId = topic ? topics.find((x) => normalize(x.title) === normalize(topic))?.id : undefined
        // Um milissegundo a mais por questão: o banco ordena por createdAt, então a ordem do arquivo se mantém.
        const createdAt = new Date(now.getTime() + add.questions.length).toISOString()
        const question: Question = { ...rest, id: newId(), subjectId: subject.id, topicId, createdAt }
        if (!topicId) delete question.topicId
        questions.push(question)
        add.questions.push(question)
        summary.newQuestions++
      }
    }
  }

  if (!dryRun) {
    const ops: WriteOp[] = []
    const set = (table: 'tracks' | 'subjects' | 'topics' | 'flashcards' | 'questions', rows: { id: string }[]) =>
      rows.forEach((value) => ops.push({ type: 'set', table, value: value as { id: string } & Record<string, unknown> }))
    set('tracks', add.tracks)
    set('subjects', add.subjects)
    set('topics', add.topics)
    set('flashcards', add.cards)
    set('questions', add.questions)
    if (ops.length) store().write(ops)
  }
  return summary
}
