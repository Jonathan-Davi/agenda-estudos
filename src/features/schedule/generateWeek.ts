import { addDays, differenceInCalendarDays } from 'date-fns'
import type { Deadline, ScheduleBlock, Subject, Topic, Track } from '@/db/types'
import { parseISODate, toISODate } from '@/lib/dates'
import { DAY_KEYS, type Availability } from './availability'

export type ProposedBlock = { subjectId: string; topicId?: string; date: string; start: string; end: string }

export type GenerateInput = {
  /** Segunda-feira da semana, 'YYYY-MM-DD'. */
  weekStart: string
  /** Define o dia de hoje e a próxima meia hora (nada é criado antes disso). */
  now: Date
  availability: Availability
  /** Blocos que já estão na semana; nunca são sobrepostos e contam para a meta. */
  existing: ScheduleBlock[]
  subjects: Subject[]
  tracks: Track[]
  topics: Topic[]
  deadlines: Deadline[]
}

const BLOCK = 50
const BREAK = 10
const MIN_BLOCK = 25

const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5))
const toTime = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`

type Slot = { date: string; start: number; end: number }

/** Espaços livres da semana já fatiados em blocos de 50 min (com 10 de pausa), em ordem cronológica. */
function slotsOf({ weekStart, now, availability, existing }: GenerateInput): Slot[] {
  const today = toISODate(now)
  const nowMin = now.getHours() * 60 + now.getMinutes()
  const firstToday = Math.ceil(nowMin / 30) * 30
  const slots: Slot[] = []
  DAY_KEYS.forEach((key, i) => {
    const date = toISODate(addDays(parseISODate(weekStart), i))
    if (date < today) return
    const busy = existing
      .filter((b) => b.date === date)
      .map((b) => ({ start: toMin(b.start), end: toMin(b.end) }))
      .sort((a, b) => a.start - b.start)
    for (const range of availability[key]) {
      let free = [{ start: toMin(range.start), end: toMin(range.end) }]
      if (date === today) free = free.map((f) => ({ start: Math.max(f.start, firstToday), end: f.end }))
      // Cada bloco que já está na Agenda ganha 10 min de pausa antes e depois.
      for (const b of busy) {
        free = free.flatMap((f) =>
          b.end + BREAK <= f.start || b.start - BREAK >= f.end
            ? [f]
            : [
                { start: f.start, end: b.start - BREAK },
                { start: b.end + BREAK, end: f.end },
              ],
        )
      }
      for (const f of free) {
        let t = f.start
        while (f.end - t >= BLOCK) {
          slots.push({ date, start: t, end: t + BLOCK })
          t += BLOCK + BREAK
        }
        if (f.end - t >= MIN_BLOCK) slots.push({ date, start: t, end: f.end })
      }
    }
  })
  return slots.sort((a, b) => a.date.localeCompare(b.date) || a.start - b.start)
}

/** 2 com prova em até 30 dias, 1,5 em até 60, senão 1. */
function urgencyOf(subject: Subject, input: GenerateInput): number {
  const dates = [
    input.tracks.find((t) => t.id === subject.trackId)?.examDate,
    ...input.deadlines
      .filter((d) => d.subjectId === subject.id && !d.done && (d.kind === 'prova' || d.kind === 'simulado'))
      .map((d) => d.date),
  ].filter((d): d is string => !!d)
  let urgency = 1
  for (const d of dates) {
    const days = differenceInCalendarDays(parseISODate(d), input.now)
    if (days < 0) continue
    if (days <= 30) urgency = Math.max(urgency, 2)
    else if (days <= 60) urgency = Math.max(urgency, 1.5)
  }
  return urgency
}

/**
 * Propõe os blocos da semana: reparte o tempo livre entre as matérias pela meta semanal, com prioridade para
 * provas próximas, e põe em cada bloco o próximo tópico pendente. Mesma entrada, mesma saída.
 */
export function generateWeek(input: GenerateInput): ProposedBlock[] {
  const weekEnd = toISODate(addDays(parseISODate(input.weekStart), 6))
  const active = input.subjects.filter((s) => !s.archived)
  // Tópicos já planejados nesta semana ficam para o fim da fila, para gerar de novo não repetir o mesmo tópico.
  const plannedTopics = new Set(
    input.existing.filter((b) => b.topicId && b.date >= input.weekStart && b.date <= weekEnd).map((b) => b.topicId),
  )
  const pending = new Map(
    active.map((s) => [
      s.id,
      input.topics
        .filter((t) => t.subjectId === s.id && t.status !== 'done')
        .sort(
          (a, b) =>
            Number(plannedTopics.has(a.id)) - Number(plannedTopics.has(b.id)) ||
            (a.status === b.status ? a.order - b.order : a.status === 'doing' ? -1 : 1),
        ),
    ]),
  )
  type Info = { subject: Subject; goal: number; missing: number; urgency: number; pendingCount: number; given: number }
  const info: Info[] = active.map((s) => {
    const planned = input.existing
      .filter((b) => b.subjectId === s.id && b.date >= input.weekStart && b.date <= weekEnd)
      .reduce((sum, b) => sum + toMin(b.end) - toMin(b.start), 0)
    return {
      subject: s,
      goal: s.weeklyGoalMinutes,
      missing: Math.max(0, s.weeklyGoalMinutes - planned),
      urgency: urgencyOf(s, input),
      pendingCount: pending.get(s.id)!.length,
      given: 0,
    }
  })
  const byName = (a: Info, b: Info) =>
    a.subject.name.localeCompare(b.subject.name, 'pt-BR') || a.subject.id.localeCompare(b.subject.id)

  const out: ProposedBlock[] = []
  let previous: { date: string; subjectId: string } | null = null
  for (const slot of slotsOf(input)) {
    const lastToday: string | null = previous !== null && previous.date === slot.date ? previous.subjectId : null
    // Evita a mesma matéria duas vezes seguidas no dia, se houver outra candidata.
    const avoidRepeat = (list: Info[]): Info[] => {
      const others = list.filter((c) => c.subject.id !== lastToday)
      return others.length ? others : list
    }

    let pick: Info
    const withGoal = info.filter((c) => c.goal > 0 && c.missing > 0)
    if (withGoal.length) {
      pick = avoidRepeat(withGoal).sort(
        (a, b) =>
          (b.missing / b.goal) * b.urgency - (a.missing / a.goal) * a.urgency ||
          b.pendingCount - a.pendingCount ||
          byName(a, b),
      )[0]
    } else {
      // Metas cumpridas (ou nenhuma meta): a sobra vai, em rodízio, para as matérias sem meta.
      const noGoal = info.filter((c) => c.goal === 0)
      if (!noGoal.length) break
      pick = avoidRepeat(noGoal).sort((a, b) => a.given - b.given || b.urgency - a.urgency || byName(a, b))[0]
    }

    const minutes = slot.end - slot.start
    pick.missing = Math.max(0, pick.missing - minutes)
    pick.given += minutes
    const topic = pending.get(pick.subject.id)!.shift()
    out.push({
      subjectId: pick.subject.id,
      ...(topic ? { topicId: topic.id } : {}),
      date: slot.date,
      start: toTime(slot.start),
      end: toTime(slot.end),
    })
    previous = { date: slot.date, subjectId: pick.subject.id }
  }
  return out
}
