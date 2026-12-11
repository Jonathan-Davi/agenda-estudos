import { describe, expect, it } from 'vitest'
import {
  DEFAULT_SETTINGS as S,
  displayMs,
  finish,
  formatClock,
  initialTimerState,
  pause,
  reset,
  setMode,
  skip,
  start,
  tick,
} from './timerMachine'

const MIN = 60_000
const T0 = Date.UTC(2026, 11, 11, 11, 0, 0)

describe('pomodoro', () => {
  it('conta 25 minutos e desconta o tempo pausado', () => {
    let s = start(initialTimerState(), T0)
    expect(displayMs(s, T0 + 5 * MIN, S)).toBe(20 * MIN)
    s = pause(s, T0 + 5 * MIN)
    // 10 minutos parado não contam
    expect(displayMs(s, T0 + 15 * MIN, S)).toBe(20 * MIN)
    s = start(s, T0 + 15 * MIN)
    expect(displayMs(s, T0 + 16 * MIN, S)).toBe(19 * MIN)
    expect(s.focusStartedAt).toBe(new Date(T0).toISOString())
  })

  it('ao fim do foco salva a sessão e começa a pausa', () => {
    const s = start(initialTimerState(), T0)
    expect(tick(s, T0 + 24 * MIN, S).finished).toBeUndefined()
    const t = tick(s, T0 + 25 * MIN, S)
    expect(t.finished).toEqual({ startedAt: new Date(T0).toISOString(), durationMinutes: 25, type: 'pomodoro' })
    expect(t.phaseEnded).toBe('focus')
    expect(t.state.phase).toBe('break')
    expect(displayMs(t.state, T0 + 26 * MIN, S)).toBe(4 * MIN)
  })

  it('ao fim da pausa volta para o foco parado', () => {
    const inBreak = tick(start(initialTimerState(), T0), T0 + 25 * MIN, S).state
    const t = tick(inBreak, T0 + 30 * MIN, S)
    expect(t.phaseEnded).toBe('break')
    expect(t.state).toMatchObject({ phase: 'focus', resumedAt: null, accumulatedMs: 0, completedFocus: 1 })
  })

  it('a quarta pausa é longa', () => {
    const s = { ...start(initialTimerState(), T0), completedFocus: 3 }
    const t = tick(s, T0 + 25 * MIN, S)
    expect(displayMs(t.state, T0 + 25 * MIN, S)).toBe(15 * MIN)
  })

  it('reaberto depois de muito tempo: salva o foco e não fica preso na pausa', () => {
    const s = start(initialTimerState(), T0)
    const t = tick(s, T0 + 3 * 60 * MIN, S)
    expect(t.finished?.durationMinutes).toBe(25)
    expect(t.state).toMatchObject({ phase: 'focus', resumedAt: null, completedFocus: 1 })
  })

  it('reaberto no meio da pausa: a pausa já descontou o tempo passado', () => {
    const t = tick(start(initialTimerState(), T0), T0 + 27 * MIN, S)
    expect(t.state.phase).toBe('break')
    expect(displayMs(t.state, T0 + 27 * MIN, S)).toBe(3 * MIN)
  })

  it('pular o foco salva o tempo feito até ali', () => {
    const t = skip(start(initialTimerState(), T0), T0 + 12 * MIN, S)
    expect(t.finished?.durationMinutes).toBe(12)
    expect(t.state.phase).toBe('break')
  })
})

describe('modo livre', () => {
  it('conta para cima e nunca encerra sozinho', () => {
    const s = start(initialTimerState('livre'), T0)
    expect(displayMs(s, T0 + 90 * MIN, S)).toBe(90 * MIN)
    expect(tick(s, T0 + 90 * MIN, S).state).toBe(s)
  })

  it('finalizar salva a sessão do tipo livre', () => {
    const t = finish(start(initialTimerState('livre'), T0), T0 + 42 * MIN + 20_000)
    expect(t.finished).toEqual({ startedAt: new Date(T0).toISOString(), durationMinutes: 42, type: 'livre' })
    expect(t.state.resumedAt).toBeNull()
  })
})

describe('regras gerais', () => {
  it('menos de 1 minuto não vira sessão', () => {
    expect(finish(start(initialTimerState(), T0), T0 + 50_000).finished).toBeUndefined()
  })

  it('reiniciar descarta sem salvar e mantém o ciclo', () => {
    const s = { ...start(initialTimerState(), T0), completedFocus: 2 }
    expect(reset(s)).toMatchObject({ resumedAt: null, accumulatedMs: 0, focusStartedAt: null, completedFocus: 2 })
  })

  it('só troca o modo com o timer parado e zerado', () => {
    const running = start(initialTimerState(), T0)
    expect(setMode(running, 'livre').mode).toBe('pomodoro')
    expect(setMode(initialTimerState(), 'livre').mode).toBe('livre')
  })
})

describe('formatClock', () => {
  it('formata contagens regressivas e progressivas', () => {
    expect(formatClock(1_122_000, true)).toBe('18:42')
    expect(formatClock(500, true)).toBe('00:01')
    expect(formatClock(500, false)).toBe('00:00')
    expect(formatClock(3_909_000, false)).toBe('1:05:09')
  })
})
