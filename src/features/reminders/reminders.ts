import { addDays, format } from 'date-fns'
import { blockMinutes } from '@/db/repos'
import type { Deadline, ScheduleBlock, Subject, Topic } from '@/db/types'
import { parseISODate, toISODate } from '@/lib/dates'
import { formatMinutes } from '@/lib/format'

export interface ReminderSettings {
  enabled: boolean
  /** Minutos de antecedência do aviso de bloco; `null` desliga os avisos de bloco. */
  blockLeadMinutes: number | null
  /** Horário do resumo do dia ('HH:mm'); `null` desliga o resumo. */
  summaryTime: string | null
}

export const DEFAULT_REMINDER_SETTINGS: ReminderSettings = {
  enabled: false,
  blockLeadMinutes: 10,
  summaryTime: '08:00',
}

export interface Reminder {
  /** Identifica o aviso para não repetir (inclui a data). */
  key: string
  title: string
  body: string
  /** Tela que abre ao tocar na notificação. */
  url: string
}

export interface ReminderInput {
  now: Date
  settings: ReminderSettings
  /** Blocos de hoje. */
  blocks: ScheduleBlock[]
  /** Prazos não feitos de hoje e amanhã. */
  deadlines: Deadline[]
  /** Quantas revisões estão pendentes hoje (incluindo atrasadas). */
  reviewsDue: number
  /** Quantos cartões estão para estudar hoje (incluindo atrasados). */
  cardsDue?: number
  subjects: Map<string, Subject>
  topics: Map<string, Topic>
  /** Chaves dos avisos já enviados. */
  sent: Set<string>
}

/** Depois que o bloco começa, ainda avisa por este tempo (o app pode ter sido aberto atrasado). */
const BLOCK_GRACE_MINUTES = 5

const minutesOfDay = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5))

/** Avisos que devem sair agora e ainda não foram enviados. */
export function dueReminders(input: ReminderInput): Reminder[] {
  const { now, settings, sent } = input
  if (!settings.enabled) return []
  const todayISO = toISODate(now)
  const nowMin = now.getHours() * 60 + now.getMinutes()
  const out: Reminder[] = []

  if (settings.blockLeadMinutes !== null) {
    for (const b of [...input.blocks].sort((a, c) => a.start.localeCompare(c.start))) {
      if (b.date !== todayISO) continue
      const start = minutesOfDay(b.start)
      const key = `bloco:${b.id}:${b.date}`
      if (sent.has(key) || nowMin < start - settings.blockLeadMinutes || nowMin >= start + BLOCK_GRACE_MINUTES) continue
      const subject = input.subjects.get(b.subjectId)?.name ?? 'Estudo'
      const topic = b.topicId ? input.topics.get(b.topicId)?.title : undefined
      const minutesLeft = start - nowMin
      out.push({
        key,
        title: minutesLeft > 0 ? `Em ${minutesLeft} min: ${subject}` : `Hora de estudar ${subject}`,
        body: [`${b.start} – ${b.end}`, topic].filter(Boolean).join(' · '),
        url: '/',
      })
    }
  }

  const summaryKey = `resumo:${todayISO}`
  if (settings.summaryTime !== null && !sent.has(summaryKey) && nowMin >= minutesOfDay(settings.summaryTime)) {
    const summary = dailySummary(input, todayISO)
    // Sem nada para o dia, não manda nada (mas também não tenta de novo).
    out.push(summary ?? { key: summaryKey, title: '', body: '', url: '/' })
  }

  return out
}

function dailySummary(input: ReminderInput, todayISO: string): Reminder | null {
  const tomorrowISO = toISODate(addDays(parseISODate(todayISO), 1))
  const lines: string[] = []

  const blocks = input.blocks.filter((b) => b.date === todayISO)
  if (blocks.length) {
    const total = blocks.reduce((s, b) => s + blockMinutes(b), 0)
    lines.push(`${blocks.length} ${blocks.length === 1 ? 'bloco planejado' : 'blocos planejados'} (${formatMinutes(total)})`)
  }
  if (input.reviewsDue) lines.push(`${input.reviewsDue} ${input.reviewsDue === 1 ? 'revisão' : 'revisões'}`)
  if (input.cardsDue) lines.push(`${input.cardsDue} ${input.cardsDue === 1 ? 'cartão' : 'cartões'}`)
  for (const d of input.deadlines.filter((d) => !d.done).sort((a, b) => a.date.localeCompare(b.date))) {
    if (d.date === todayISO) lines.push(`Hoje: ${d.title}`)
    else if (d.date === tomorrowISO) lines.push(`Amanhã: ${d.title}`)
  }
  if (lines.length === 0) return null

  return {
    key: `resumo:${todayISO}`,
    title: `Seu dia de estudos · ${format(parseISODate(todayISO), 'dd/MM')}`,
    body: lines.join('\n'),
    url: '/',
  }
}

/** Mantém só as chaves de hoje (as antigas não servem mais para nada). */
export function pruneSent(sent: string[], todayISO: string) {
  return sent.filter((k) => k.endsWith(todayISO))
}
