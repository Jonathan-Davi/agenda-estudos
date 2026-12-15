import { describe, expect, it } from 'vitest'
import { store } from '@/db/store'
import { EMPTY_AVAILABILITY, hasAvailability, sanitizeAvailability, saveAvailability } from './availability'

describe('horários livres', () => {
  it('sem valor salvo vira a semana vazia', () => {
    expect(sanitizeAvailability(undefined)).toEqual(EMPTY_AVAILABILITY)
    expect(sanitizeAvailability('lixo')).toEqual(EMPTY_AVAILABILITY)
  })

  it('descarta faixas com fim antes do início ou formato errado', () => {
    expect(sanitizeAvailability({ '0': [{ start: '22:00', end: '19:00' }] })['0']).toEqual([])
    expect(sanitizeAvailability({ '0': [{ start: '7h', end: '09:00' }] })['0']).toEqual([])
    expect(sanitizeAvailability({ '0': [{ start: '25:00', end: '26:00' }] })['0']).toEqual([])
  })

  it('ordena e junta faixas que se encostam', () => {
    const a = sanitizeAvailability({
      '2': [
        { start: '20:00', end: '22:00' },
        { start: '19:00', end: '20:30' },
        { start: '08:00', end: '09:00' },
      ],
    })
    expect(a['2']).toEqual([
      { start: '08:00', end: '09:00' },
      { start: '19:00', end: '22:00' },
    ])
  })

  it('sabe se há algum horário cadastrado', () => {
    expect(hasAvailability(EMPTY_AVAILABILITY)).toBe(false)
    expect(hasAvailability({ ...EMPTY_AVAILABILITY, '5': [{ start: '09:00', end: '12:00' }] })).toBe(true)
  })

  it('salva na conta já limpo', async () => {
    const raw = { ...EMPTY_AVAILABILITY, '0': [{ start: '20:00', end: '22:00' }, { start: '19:00', end: '20:00' }] }
    saveAvailability(raw)
    expect((await store().getSettings()).availability).toEqual(sanitizeAvailability(raw))
  })
})
