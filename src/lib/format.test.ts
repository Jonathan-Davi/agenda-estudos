import { describe, expect, it } from 'vitest'
import { formatDaysUntil, formatMinutes, formatShortDate, percent } from './format'
import { isoDaysFromToday } from './dates'

describe('formatMinutes', () => {
  it.each([
    [0, '0 min'],
    [45, '45 min'],
    [60, '1h'],
    [65, '1h05'],
    [250, '4h10'],
  ])('%i → %s', (min, text) => expect(formatMinutes(min)).toBe(text))
})

describe('formatDaysUntil', () => {
  it.each([
    [0, 'hoje'],
    [1, 'amanhã'],
    [-1, 'ontem'],
    [5, 'em 5 dias'],
    [-3, 'há 3 dias'],
  ])('%i dias → %s', (days, text) => expect(formatDaysUntil(isoDaysFromToday(days))).toBe(text))
})

describe('formatShortDate', () => {
  it('usa o dia da semana abreviado', () => expect(formatShortDate('2026-12-13')).toBe('dom, 13 dez'))
})

describe('percent', () => {
  it('arredonda e trata total zero', () => {
    expect(percent(11, 26)).toBe(42)
    expect(percent(0, 0)).toBe(0)
  })
})
