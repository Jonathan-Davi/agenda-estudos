import { describe, expect, it } from 'vitest'
import type { QuestionLog, StudySession } from '@/db/types'
import { dailySeries, heatLevel, heatmap, longestStreak, minutesBySubject, weeklyAccuracy } from './statsCalc'

const session = (subjectId: string, day: string, durationMinutes: number): StudySession => ({
  id: `${subjectId}-${day}-${durationMinutes}`,
  subjectId,
  // Meio-dia local: o dia não muda com o fuso.
  startedAt: new Date(`${day}T12:00:00`).toISOString(),
  durationMinutes,
  type: 'pomodoro',
})

describe('estatísticas de tempo', () => {
  const sessions = [session('calc', '2026-12-09', 50), session('port', '2026-12-09', 25), session('calc', '2026-12-11', 30)]

  it('série diária inclui os dias sem estudo', () => {
    expect(dailySeries(sessions, '2026-12-11', 4)).toEqual([
      { date: '2026-12-08', minutes: 0 },
      { date: '2026-12-09', minutes: 75 },
      { date: '2026-12-10', minutes: 0 },
      { date: '2026-12-11', minutes: 30 },
    ])
  })

  it('minutos por matéria, do maior para o menor', () => {
    expect(minutesBySubject(sessions)).toEqual([
      { subjectId: 'calc', minutes: 80 },
      { subjectId: 'port', minutes: 25 },
    ])
  })

  it('maior sequência de dias seguidos', () => {
    expect(longestStreak(['2026-11-29', '2026-11-30', '2026-12-01', '2026-12-03', '2026-12-04'])).toBe(3)
    expect(longestStreak([])).toBe(0)
  })
})

describe('mapa de calor', () => {
  it('faixas de intensidade', () => {
    expect([0, 10, 30, 59, 60, 119, 120, 300].map(heatLevel)).toEqual([0, 1, 2, 2, 3, 3, 4, 4])
  })

  it('colunas são semanas de segunda a domingo, a última com hoje', () => {
    // 2026-12-11 é sexta-feira.
    const grid = heatmap([session('calc', '2026-12-09', 75)], '2026-12-11', 2)
    expect(grid).toHaveLength(2)
    expect(grid[0][0].date).toBe('2026-11-30')
    expect(grid[1][0].date).toBe('2026-12-07')
    expect(grid[1][2]).toMatchObject({ date: '2026-12-09', minutes: 75, level: 3, future: false })
    expect(grid[1][5]).toMatchObject({ date: '2026-12-12', future: true })
  })
})

describe('acertos por semana', () => {
  const log = (date: string, total: number, correct: number): QuestionLog => ({
    id: date + total,
    subjectId: 's',
    date,
    total,
    correct,
  })

  it('soma por semana e mantém semanas vazias', () => {
    const weeks = weeklyAccuracy(
      [log('2026-12-07', 10, 6), log('2026-12-11', 10, 9), log('2026-11-25', 20, 10), log('2026-10-01', 5, 5)],
      '2026-12-11',
      3,
    )
    expect(weeks).toEqual([
      { weekStart: '2026-11-23', total: 20, correct: 10 },
      { weekStart: '2026-11-30', total: 0, correct: 0 },
      { weekStart: '2026-12-07', total: 20, correct: 15 },
    ])
  })
})
