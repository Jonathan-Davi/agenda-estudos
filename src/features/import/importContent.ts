import { db, newId } from '@/db/schema'
import type { Flashcard, Subject, Topic, Track } from '@/db/types'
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
  /** Tópicos e cartões que já existiam (mesmo nome/pergunta) e foram pulados. */
  skipped: number
}

/**
 * Acrescenta o conteúdo do arquivo ao banco. Trilha, matéria e tópico com o mesmo nome dos existentes
 * (sem diferença de maiúsculas e acentos) são reaproveitados; cartão com a mesma pergunta na matéria é pulado.
 * Com `dryRun`, só calcula o resumo para mostrar antes de confirmar. Tudo ou nada: se falhar, nada muda.
 */
export function importContent(content: ParsedContent, { dryRun = false } = {}): Promise<ImportSummary> {
  const mode = dryRun ? 'r' : 'rw'
  return db.transaction(mode, db.tracks, db.subjects, db.topics, db.flashcards, async () => {
    const summary: ImportSummary = { newTracks: 0, newSubjects: 0, existingSubjects: 0, newTopics: 0, newCards: 0, skipped: 0 }
    const now = new Date()
    const tracks = await db.tracks.toArray()
    const subjects = await db.subjects.toArray()

    const add = {
      tracks: [] as Track[],
      subjects: [] as Subject[],
      topics: [] as Topic[],
      cards: [] as Flashcard[],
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
        if (subject) {
          summary.existingSubjects++
          topics = await db.topics.where('subjectId').equals(subject.id).toArray()
          cards = await db.flashcards.where('subjectId').equals(subject.id).toArray()
        } else {
          // Cor: a primeira da paleta que ainda não está em uso na trilha.
          const used = new Set(inTrack.map((x) => x.color))
          const color = s.color ?? SUBJECT_COLORS.find((c) => !used.has(c)) ?? SUBJECT_COLORS[inTrack.length % SUBJECT_COLORS.length]
          subject = { id: newId(), trackId: track.id, name: s.name, color, weeklyGoalMinutes: s.weeklyGoalMinutes ?? 0, archived: false }
          subjects.push(subject)
          add.subjects.push(subject)
          summary.newSubjects++
        }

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
      }
    }

    if (!dryRun) {
      await db.tracks.bulkAdd(add.tracks)
      await db.subjects.bulkAdd(add.subjects)
      await db.topics.bulkAdd(add.topics)
      await db.flashcards.bulkAdd(add.cards)
    }
    return summary
  })
}
