import { describe, expect, it } from 'vitest'
import type { Deadline, ScheduleBlock, Subject } from '@/db/types'
import { DEFAULT_REMINDER_SETTINGS, dueReminders, pruneSent, type ReminderInput } from './reminders'

const TODAY = '2026-12-11'
const at = (hhmm: string) => new Date(`${TODAY}T${hhmm}:00`)
const block = (id: string, start: string, end: string, date = TODAY): ScheduleBlock => ({ id, subjectId: 'calc', date, start, end })
const subjects = new Map<string, Subject>([
  ['calc', { id: 'calc', trackId: 't', name: 'Cálculo II', color: '', weeklyGoalMinutes: 0, archived: false }],
])

const input = (over: Partial<ReminderInput>): ReminderInput => ({
  now: at('07:00'),
  settings: { ...DEFAULT_REMINDER_SETTINGS, enabled: true, summaryTime: null },
  blocks: [],
  deadlines: [],
  reviewsDue: 0,
  subjects,
  topics: new Map(),
  sent: new Set(),
  ...over,
})

describe('aviso de bloco', () => {
  const blocks = [block('b1', '14:00', '15:30')]

  it('avisa com a antecedência configurada', () => {
    expect(dueReminders(input({ blocks, now: at('13:49') }))).toEqual([])
    const [r] = dueReminders(input({ blocks, now: at('13:50') }))
    expect(r).toMatchObject({ key: `bloco:b1:${TODAY}`, title: 'Em 10 min: Cálculo II', body: '14:00 – 15:30' })
  })

  it('ainda avisa logo depois de começar, mas não muito depois', () => {
    expect(dueReminders(input({ blocks, now: at('14:03') }))[0].title).toBe('Hora de estudar Cálculo II')
    expect(dueReminders(input({ blocks, now: at('14:06') }))).toEqual([])
  })

  it('não repete um aviso já enviado e ignora blocos de outros dias', () => {
    expect(dueReminders(input({ blocks, now: at('13:55'), sent: new Set([`bloco:b1:${TODAY}`]) }))).toEqual([])
    expect(dueReminders(input({ blocks: [block('b2', '14:00', '15:00', '2026-12-12')], now: at('13:55') }))).toEqual([])
  })

  it('nada sai com os lembretes desligados', () => {
    expect(
      dueReminders(input({ blocks, now: at('13:55'), settings: { ...DEFAULT_REMINDER_SETTINGS, enabled: false } })),
    ).toEqual([])
  })
})

describe('resumo do dia', () => {
  const settings = { ...DEFAULT_REMINDER_SETTINGS, enabled: true, blockLeadMinutes: null, summaryTime: '08:00' }
  const deadline = (title: string, date: string, done = false): Deadline => ({
    id: title,
    subjectId: 'calc',
    kind: 'prova',
    title,
    date,
    done,
  })

  it('sai a partir do horário, com blocos, revisões, cartões e prazos de hoje e amanhã', () => {
    const base = {
      settings,
      blocks: [block('b1', '08:30', '09:15'), block('b2', '14:00', '15:30')],
      reviewsDue: 2,
      cardsDue: 1,
      deadlines: [deadline('P2 de Cálculo', '2026-12-12'), deadline('Lista 3', TODAY), deadline('Feito', TODAY, true)],
    }
    expect(dueReminders(input({ ...base, now: at('07:59') }))).toEqual([])
    const [r] = dueReminders(input({ ...base, now: at('08:00') }))
    expect(r.key).toBe(`resumo:${TODAY}`)
    expect(r.body).toBe('2 blocos planejados (2h15)\n2 revisões\n1 cartão\nHoje: Lista 3\nAmanhã: P2 de Cálculo')
  })

  it('dia vazio: marca como resolvido sem mostrar nada', () => {
    const [r] = dueReminders(input({ settings, now: at('09:00') }))
    expect(r).toEqual({ key: `resumo:${TODAY}`, title: '', body: '', url: '/' })
  })
})

it('pruneSent mantém só as chaves de hoje', () => {
  expect(pruneSent([`bloco:a:2026-12-10`, `bloco:b:${TODAY}`, `resumo:${TODAY}`], TODAY)).toEqual([
    `bloco:b:${TODAY}`,
    `resumo:${TODAY}`,
  ])
})
