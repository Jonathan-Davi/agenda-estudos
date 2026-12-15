import { describe, expect, it } from 'vitest'
import { store } from '@/db/store'
import { EMPTY_AVAILABILITY, hasAvailability, rangeError, timeOptions, sanitizeAvailability, saveAvailability } from './availability'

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

  it('explica o que há de errado numa faixa', () => {
    expect(rangeError({ start: '19:00', end: '22:00' })).toBeNull()
    expect(rangeError({ start: '', end: '22:00' })).toBe('Preencha o início e o fim.')
    expect(rangeError({ start: '22:00', end: '19:00' })).toBe('O fim precisa ser depois do início.')
  })

  it('faixa inválida num dia não impede salvar os outros dias', async () => {
    saveAvailability({ ...EMPTY_AVAILABILITY, '0': [{ start: '', end: '22:00' }], '1': [{ start: '19:00', end: '21:00' }] })
    const saved = (await store().getSettings()).availability!
    expect(saved['0']).toEqual([])
    expect(saved['1']).toEqual([{ start: '19:00', end: '21:00' }])
  })

  it('lista de horários de 15 em 15 minutos, mantendo um horário salvo fora da lista', () => {
    const list = timeOptions()
    expect(list).toHaveLength(96)
    expect(list.slice(0, 3)).toEqual(['00:00', '00:15', '00:30'])
    expect(list.at(-1)).toBe('23:45')
    const withOdd = timeOptions('19:10')
    expect(withOdd).toHaveLength(97)
    expect(withOdd.slice(76, 79)).toEqual(['19:00', '19:10', '19:15'])
    expect(timeOptions('')).toHaveLength(96)
  })
})
