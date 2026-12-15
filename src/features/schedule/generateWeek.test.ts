import { describe, expect, it } from 'vitest'
import type { Deadline, ScheduleBlock, Subject, Topic, Track } from '@/db/types'
import { EMPTY_AVAILABILITY, type Availability, type TimeRange } from './availability'
import { generateWeek, type GenerateInput } from './generateWeek'

// Segunda, 14/12/2026, 08:00.
const MONDAY_8H = new Date(2026, 11, 14, 8, 0)
const WEEK = '2026-12-14'

const track = (over: Partial<Track> = {}): Track => ({ id: 't1', name: 'Faculdade', type: 'faculdade', color: '#fff', ...over })
const subject = (id: string, weeklyGoalMinutes: number, over: Partial<Subject> = {}): Subject => ({
  id,
  trackId: 't1',
  name: id,
  color: '#fff',
  weeklyGoalMinutes,
  archived: false,
  ...over,
})
const topic = (id: string, subjectId: string, order: number, status: Topic['status'] = 'todo'): Topic => ({
  id,
  subjectId,
  title: id,
  status,
  order,
})
const avail = (day: keyof Availability, ...ranges: TimeRange[]): Availability => ({ ...EMPTY_AVAILABILITY, [day]: ranges })
const r = (start: string, end: string) => ({ start, end })

function input(over: Partial<GenerateInput>): GenerateInput {
  return {
    weekStart: WEEK,
    now: MONDAY_8H,
    availability: EMPTY_AVAILABILITY,
    existing: [],
    subjects: [subject('A', 0)],
    tracks: [track()],
    topics: [],
    deadlines: [],
    ...over,
  }
}

const times = (blocks: { date: string; start: string; end: string }[]) => blocks.map((b) => `${b.date} ${b.start}-${b.end}`)

describe('generateWeek', () => {
  it('fatia 19:00–22:00 em blocos de 50 min com 10 de pausa', () => {
    const out = generateWeek(input({ availability: avail('0', r('19:00', '22:00')) }))
    expect(times(out)).toEqual(['2026-12-14 19:00-19:50', '2026-12-14 20:00-20:50', '2026-12-14 21:00-21:50'])
  })

  it('sobra de 25 min vira bloco menor; menos que isso é descartada', () => {
    expect(times(generateWeek(input({ availability: avail('0', r('19:00', '20:25')) })))).toEqual([
      '2026-12-14 19:00-19:50',
      '2026-12-14 20:00-20:25',
    ])
    expect(times(generateWeek(input({ availability: avail('0', r('19:00', '20:20')) })))).toEqual([
      '2026-12-14 19:00-19:50',
    ])
  })

  it('não sobrepõe bloco feito à mão', () => {
    const existing: ScheduleBlock[] = [{ id: 'x', subjectId: 'A', date: WEEK, start: '20:00', end: '21:00' }]
    const out = generateWeek(input({ availability: avail('0', r('19:00', '22:00')), existing }))
    expect(times(out)).toEqual(['2026-12-14 19:00-19:50', '2026-12-14 21:10-22:00'])
  })

  it('deixa 10 min de pausa antes e depois de blocos que já estão na Agenda', () => {
    const existing: ScheduleBlock[] = [
      { id: 'x', subjectId: 'A', date: WEEK, start: '19:00', end: '19:50' },
      { id: 'y', subjectId: 'A', date: WEEK, start: '21:00', end: '21:50' },
    ]
    const out = generateWeek(input({ availability: avail('0', r('19:00', '22:00')), existing }))
    expect(times(out)).toEqual(['2026-12-14 20:00-20:50'])
  })

  it('pausa também quando o bloco existente só encosta no horário livre', () => {
    const existing: ScheduleBlock[] = [{ id: 'x', subjectId: 'A', date: WEEK, start: '18:00', end: '19:00' }]
    const out = generateWeek(input({ availability: avail('0', r('19:00', '20:00')), existing }))
    expect(times(out)).toEqual(['2026-12-14 19:10-20:00'])
  })

  it('tópicos já planejados na semana ficam para depois dos outros', () => {
    const existing: ScheduleBlock[] = [
      { id: 'x', subjectId: 'A', topicId: 't1', date: '2026-12-16', start: '10:00', end: '10:30' },
    ]
    const out = generateWeek(
      input({
        subjects: [subject('A', 130)],
        existing,
        topics: [topic('t1', 'A', 1), topic('t2', 'A', 2)],
        availability: avail('0', r('08:30', '18:00')),
      }),
    )
    expect(out.map((b) => b.topicId)).toEqual(['t2', 't1'])
  })

  it('ignora dias passados e, hoje, começa na próxima meia hora', () => {
    const tuesday2040 = new Date(2026, 11, 15, 20, 40)
    const availability = { ...avail('0', r('19:00', '22:00')), '1': [r('19:00', '22:00')] }
    const out = generateWeek(input({ now: tuesday2040, availability }))
    expect(times(out)).toEqual(['2026-12-15 21:00-21:50'])
  })

  it('respeita a meta: matéria com meta de 100 min recebe 2 blocos e para', () => {
    const out = generateWeek(input({ subjects: [subject('A', 100)], availability: avail('0', r('08:30', '18:00')) }))
    expect(out).toHaveLength(2)
  })

  it('desconta o que já está planejado na semana', () => {
    const existing: ScheduleBlock[] = [{ id: 'x', subjectId: 'A', date: '2026-12-16', start: '10:00', end: '10:50' }]
    const out = generateWeek(input({ subjects: [subject('A', 100)], existing, availability: avail('0', r('08:30', '18:00')) }))
    expect(out).toHaveLength(1)
  })

  it('prova em até 30 dias ganha prioridade quando falta tempo', () => {
    const out = generateWeek(
      input({
        subjects: [subject('A', 100), subject('B', 100, { trackId: 't2' })],
        tracks: [track(), track({ id: 't2', type: 'concurso', examDate: '2027-01-03' })],
        availability: avail('0', r('19:00', '19:50')),
      }),
    )
    expect(out.map((b) => b.subjectId)).toEqual(['B'])
  })

  it('prazo de prova da matéria também conta como urgência', () => {
    const deadlines: Deadline[] = [
      { id: 'd', subjectId: 'A', kind: 'prova', title: 'P1', date: '2026-12-20', done: false },
    ]
    const out = generateWeek(
      input({
        subjects: [subject('A', 100), subject('B', 100)],
        deadlines,
        availability: avail('0', r('19:00', '19:50')),
      }),
    )
    expect(out.map((b) => b.subjectId)).toEqual(['A'])
  })

  it('não repete a mesma matéria seguida no mesmo dia se outra precisa', () => {
    const out = generateWeek(
      input({ subjects: [subject('A', 500), subject('B', 100)], availability: avail('0', r('19:00', '22:00')) }),
    )
    expect(out.map((b) => b.subjectId)).toEqual(['A', 'B', 'A'])
  })

  it('sem metas divide por igual entre as matérias ativas', () => {
    const out = generateWeek(
      input({ subjects: [subject('A', 0), subject('B', 0)], availability: avail('0', r('08:00', '12:00')) }),
    )
    const count = (id: string) => out.filter((b) => b.subjectId === id).length
    expect(out).toHaveLength(4)
    expect(count('A')).toBe(2)
    expect(count('B')).toBe(2)
  })

  it('depois das metas cumpridas, a sobra vai só para matérias sem meta', () => {
    const out = generateWeek(
      input({ subjects: [subject('A', 50), subject('B', 0)], availability: avail('0', r('19:00', '22:00')) }),
    )
    expect(out.map((b) => b.subjectId)).toEqual(['A', 'B', 'B'])
    const onlyGoal = generateWeek(input({ subjects: [subject('A', 50)], availability: avail('0', r('19:00', '22:00')) }))
    expect(onlyGoal).toHaveLength(1)
  })

  it('arquivada nunca entra; sem tópico pendente gera bloco sem topicId', () => {
    const out = generateWeek(
      input({
        subjects: [subject('A', 100, { archived: true }), subject('B', 50)],
        topics: [topic('feito', 'B', 0, 'done')],
        availability: avail('0', r('19:00', '22:00')),
      }),
    )
    expect(out).toHaveLength(1)
    expect(out[0].subjectId).toBe('B')
    expect(out[0].topicId).toBeUndefined()
  })

  it('tópicos avançam: estudando primeiro, depois a estudar pela ordem', () => {
    const out = generateWeek(
      input({
        subjects: [subject('A', 150)],
        topics: [topic('t3', 'A', 3), topic('t1', 'A', 1), topic('t9', 'A', 9, 'doing'), topic('t0', 'A', 0, 'done')],
        availability: avail('0', r('08:30', '18:00')),
      }),
    )
    expect(out.map((b) => b.topicId)).toEqual(['t9', 't1', 't3'])
  })

  it('é determinístico', () => {
    const args = input({
      subjects: [subject('A', 200), subject('B', 200), subject('C', 0)],
      availability: { ...avail('0', r('19:00', '22:00')), '5': [r('09:00', '12:00')] },
    })
    expect(generateWeek(args)).toEqual(generateWeek(args))
  })
})
