import { addDays, startOfWeek } from 'date-fns'
import type { QuestionLog, StudySession } from '@/db/types'
import { parseISODate, toISODate } from '@/lib/dates'

const dayOf = (s: StudySession) => toISODate(new Date(s.startedAt))

/** Minutos estudados por dia ('YYYY-MM-DD'). */
export function minutesByDay(sessions: StudySession[]) {
  const map = new Map<string, number>()
  for (const s of sessions) map.set(dayOf(s), (map.get(dayOf(s)) ?? 0) + s.durationMinutes)
  return map
}

/** Os `days` dias terminando em `endISO`, com os minutos de cada um (zero nos dias sem estudo). */
export function dailySeries(sessions: StudySession[], endISO: string, days: number) {
  const byDay = minutesByDay(sessions)
  const end = parseISODate(endISO)
  return Array.from({ length: days }, (_, i) => {
    const date = toISODate(addDays(end, i - days + 1))
    return { date, minutes: byDay.get(date) ?? 0 }
  })
}

/** Minutos por matéria, do maior para o menor. */
export function minutesBySubject(sessions: StudySession[]) {
  const map = new Map<string, number>()
  for (const s of sessions) map.set(s.subjectId, (map.get(s.subjectId) ?? 0) + s.durationMinutes)
  return [...map.entries()].map(([subjectId, minutes]) => ({ subjectId, minutes })).sort((a, b) => b.minutes - a.minutes)
}

export interface HeatCell {
  date: string
  minutes: number
  /** 0 = sem estudo; 1–4 = mais estudo. */
  level: 0 | 1 | 2 | 3 | 4
  future: boolean
}

/** Faixas do mapa de calor, em minutos. */
export const HEAT_LEVELS = [30, 60, 120] as const

export function heatLevel(minutes: number): HeatCell['level'] {
  if (minutes <= 0) return 0
  if (minutes < HEAT_LEVELS[0]) return 1
  if (minutes < HEAT_LEVELS[1]) return 2
  if (minutes < HEAT_LEVELS[2]) return 3
  return 4
}

/**
 * Mapa de calor: `weeks` colunas (semanas de segunda a domingo), a última contendo `todayISO`.
 * Os dias depois de hoje vêm marcados como `future`.
 */
export function heatmap(sessions: StudySession[], todayISO: string, weeks: number): HeatCell[][] {
  const byDay = minutesByDay(sessions)
  const firstMonday = addDays(startOfWeek(parseISODate(todayISO), { weekStartsOn: 1 }), -7 * (weeks - 1))
  return Array.from({ length: weeks }, (_, w) =>
    Array.from({ length: 7 }, (_, d) => {
      const date = toISODate(addDays(firstMonday, w * 7 + d))
      const minutes = byDay.get(date) ?? 0
      return { date, minutes, level: heatLevel(minutes), future: date > todayISO }
    }),
  )
}

/** Dias seguidos com estudo: a maior sequência entre os dias informados. */
export function longestStreak(studiedDays: Iterable<string>) {
  const days = [...new Set(studiedDays)].sort()
  let best = 0
  let run = 0
  let prev: string | undefined
  for (const d of days) {
    run = prev && toISODate(addDays(parseISODate(prev), 1)) === d ? run + 1 : 1
    best = Math.max(best, run)
    prev = d
  }
  return best
}

export interface WeekAccuracy {
  /** Segunda-feira da semana, 'YYYY-MM-DD'. */
  weekStart: string
  total: number
  correct: number
}

/** Questões e acertos por semana, nas `weeks` semanas terminando na de `todayISO`. */
export function weeklyAccuracy(logs: QuestionLog[], todayISO: string, weeks: number): WeekAccuracy[] {
  const lastMonday = startOfWeek(parseISODate(todayISO), { weekStartsOn: 1 })
  const result: WeekAccuracy[] = Array.from({ length: weeks }, (_, i) => ({
    weekStart: toISODate(addDays(lastMonday, -7 * (weeks - 1 - i))),
    total: 0,
    correct: 0,
  }))
  for (const l of logs) {
    const monday = toISODate(startOfWeek(parseISODate(l.date), { weekStartsOn: 1 }))
    const week = result.find((w) => w.weekStart === monday)
    if (week) {
      week.total += l.total
      week.correct += l.correct
    }
  }
  return result
}
