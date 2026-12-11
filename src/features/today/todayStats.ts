import { addDays } from 'date-fns'
import { blockMinutes } from '@/db/repos'
import type { Deadline, ScheduleBlock, StudySession, Subject, Track } from '@/db/types'
import { parseISODate, toISODate } from '@/lib/dates'
import { daysUntil } from '@/lib/format'

/** Dia local ('YYYY-MM-DD') em que a sessão começou. */
export const sessionDay = (s: StudySession) => toISODate(new Date(s.startedAt))

/**
 * Dias seguidos com estudo, terminando hoje. Se ainda não estudou hoje, a sequência
 * de ontem continua valendo (só quebra quando o dia termina sem estudo).
 */
export function computeStreak(studiedDays: Set<string>, todayISO: string) {
  let day = parseISODate(todayISO)
  if (!studiedDays.has(todayISO)) day = addDays(day, -1)
  let streak = 0
  while (studiedDays.has(toISODate(day))) {
    streak++
    day = addDays(day, -1)
  }
  return streak
}

export interface BlockProgress {
  block: ScheduleBlock
  /** Minutos estudados atribuídos a este bloco. */
  studied: number
  done: boolean
}

/**
 * Distribui o tempo estudado hoje em cada matéria pelos blocos dela, em ordem de horário.
 * Um bloco conta como feito quando recebe ao menos 80% da duração planejada.
 */
export function allocateBlocks(blocks: ScheduleBlock[], sessions: StudySession[]): BlockProgress[] {
  const remaining = new Map<string, number>()
  for (const s of sessions) remaining.set(s.subjectId, (remaining.get(s.subjectId) ?? 0) + s.durationMinutes)

  return [...blocks]
    .sort((a, b) => a.start.localeCompare(b.start))
    .map((block) => {
      const planned = blockMinutes(block)
      const available = remaining.get(block.subjectId) ?? 0
      const studied = Math.min(planned, available)
      remaining.set(block.subjectId, available - studied)
      return { block, studied, done: studied >= planned * 0.8 }
    })
}

export interface UpcomingEvent {
  track: Track
  title: string
  date: string
  days: number
}

/**
 * Para cada trilha, o evento mais próximo ainda por vir: a data da prova/fim do semestre
 * ou um prazo não feito de uma das matérias dela.
 */
export function nextEventPerTrack(
  tracks: Track[],
  subjects: Subject[],
  deadlines: Deadline[],
  todayISO: string,
): UpcomingEvent[] {
  const trackOfSubject = new Map(subjects.map((s) => [s.id, s.trackId]))
  const events: UpcomingEvent[] = []
  for (const track of tracks) {
    const candidates: { title: string; date: string }[] = deadlines
      .filter((d) => !d.done && d.date >= todayISO && trackOfSubject.get(d.subjectId) === track.id)
      .map((d) => ({ title: d.title, date: d.date }))
    if (track.examDate && track.examDate >= todayISO) {
      candidates.push({ title: track.type === 'concurso' ? 'Data da prova' : 'Fim do semestre', date: track.examDate })
    }
    const next = candidates.sort((a, b) => a.date.localeCompare(b.date))[0]
    if (next) events.push({ track, ...next, days: daysUntil(next.date) })
  }
  return events.sort((a, b) => a.days - b.days)
}

/** Bloco em andamento agora ou o próximo de hoje que ainda não foi feito. */
export function currentOrNextBlock(progress: BlockProgress[], nowHHmm: string) {
  return progress.find((p) => !p.done && p.block.end > nowHHmm)?.block
}
