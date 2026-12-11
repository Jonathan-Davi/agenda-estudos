import { describe, expect, it } from 'vitest'
import type { Deadline, ScheduleBlock, StudySession, Subject, Track } from '@/db/types'
import { isoDaysFromToday } from '@/lib/dates'
import { allocateBlocks, computeStreak, currentOrNextBlock, nextEventPerTrack } from './todayStats'

describe('computeStreak', () => {
  const days = new Set(['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10'])

  it('conta os dias seguidos até hoje', () => {
    expect(computeStreak(new Set([...days, '2026-12-11']), '2026-12-11')).toBe(5)
  })

  it('sem estudo hoje ainda, mantém a sequência até ontem', () => {
    expect(computeStreak(days, '2026-12-11')).toBe(4)
  })

  it('um dia sem estudo quebra a sequência', () => {
    expect(computeStreak(days, '2026-12-12')).toBe(0)
    expect(computeStreak(new Set(['2026-12-05', '2026-12-07']), '2026-12-07')).toBe(1)
  })

  it('atravessa a virada do mês', () => {
    expect(computeStreak(new Set(['2026-11-30', '2026-12-01']), '2026-12-01')).toBe(2)
  })
})

const block = (id: string, subjectId: string, start: string, end: string): ScheduleBlock => ({
  id,
  subjectId,
  date: '2026-12-11',
  start,
  end,
})
const session = (subjectId: string, durationMinutes: number): StudySession => ({
  id: `${subjectId}-${durationMinutes}`,
  subjectId,
  startedAt: '2026-12-11T12:00:00.000Z',
  durationMinutes,
  type: 'pomodoro',
})

describe('allocateBlocks', () => {
  it('distribui o tempo da matéria pelos blocos dela, em ordem', () => {
    const blocks = [block('tarde', 'calc', '14:00', '15:00'), block('manha', 'calc', '08:00', '09:00'), block('port', 'port', '10:00', '11:00')]
    const result = allocateBlocks(blocks, [session('calc', 50), session('calc', 30)])
    expect(result.map((r) => [r.block.id, r.studied, r.done])).toEqual([
      ['manha', 60, true],
      ['port', 0, false],
      ['tarde', 20, false],
    ])
  })

  it('80% da duração já conta como feito', () => {
    const [r] = allocateBlocks([block('b', 'calc', '08:00', '09:00')], [session('calc', 48)])
    expect(r.done).toBe(true)
  })

  it('o próximo bloco é o primeiro não feito que ainda não acabou', () => {
    const progress = allocateBlocks(
      [block('a', 'x', '08:00', '09:00'), block('b', 'y', '10:00', '11:00'), block('c', 'z', '14:00', '15:00')],
      [session('x', 60)],
    )
    expect(currentOrNextBlock(progress, '10:30')?.id).toBe('b')
    expect(currentOrNextBlock(progress, '11:30')?.id).toBe('c')
    expect(currentOrNextBlock(progress, '16:00')).toBeUndefined()
  })
})

describe('nextEventPerTrack', () => {
  const today = isoDaysFromToday(0)
  const trt: Track = { id: 'trt', name: 'Concurso TRT', type: 'concurso', color: '', examDate: isoDaysFromToday(87) }
  const facul: Track = { id: 'fac', name: 'Faculdade', type: 'faculdade', color: '' }
  const subjects: Subject[] = [
    { id: 'const', trackId: 'trt', name: 'Constitucional', color: '', weeklyGoalMinutes: 0, archived: false },
    { id: 'calc', trackId: 'fac', name: 'Cálculo', color: '', weeklyGoalMinutes: 0, archived: false },
  ]
  const deadline = (id: string, subjectId: string, days: number, done = false): Deadline => ({
    id,
    subjectId,
    kind: 'prova',
    title: id,
    date: isoDaysFromToday(days),
    done,
  })

  it('pega o evento mais próximo de cada trilha e ordena pelo mais urgente', () => {
    const events = nextEventPerTrack(
      [trt, facul],
      subjects,
      [deadline('P2', 'calc', 5), deadline('P3', 'calc', 20), deadline('Simulado', 'const', 100)],
      today,
    )
    expect(events.map((e) => [e.track.id, e.title, e.days])).toEqual([
      ['fac', 'P2', 5],
      ['trt', 'Data da prova', 87],
    ])
  })

  it('ignora prazos feitos ou que já passaram, e trilhas sem nada pela frente', () => {
    const events = nextEventPerTrack(
      [{ ...trt, examDate: undefined }, facul],
      subjects,
      [deadline('feito', 'calc', 3, true), deadline('passou', 'calc', -2)],
      today,
    )
    expect(events).toEqual([])
  })
})
