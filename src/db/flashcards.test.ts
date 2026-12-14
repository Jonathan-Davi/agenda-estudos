import { describe, expect, it } from 'vitest'
import { store } from './store'
import type { Flashcard } from './types'
import {
  createFlashcard,
  createSubject,
  createTopic,
  createTrack,
  deleteSubject,
  deleteTopic,
  nextSchedule,
  parseCardLines,
  rateFlashcard,
} from './repos'

const fresh = { intervalDays: 0, ease: 2.5, reps: 0, lapses: 0 }

describe('nextSchedule', () => {
  it('cartão novo: errei volta hoje, lembrei amanhã, fácil em 3 dias', () => {
    expect(nextSchedule(fresh, 'again')).toEqual(fresh)
    expect(nextSchedule(fresh, 'good')).toEqual({ ...fresh, intervalDays: 1, reps: 1 })
    expect(nextSchedule(fresh, 'easy')).toEqual({ ...fresh, intervalDays: 3, reps: 1, ease: 2.65 })
  })

  it('cartão já sabido: lembrei multiplica o intervalo, fácil salta mais', () => {
    const card = { intervalDays: 4, ease: 2.5, reps: 2, lapses: 0 }
    expect(nextSchedule(card, 'good').intervalDays).toBe(10)
    expect(nextSchedule(card, 'easy').intervalDays).toBe(13)
    // Intervalo de 1 dia ainda cresce ao menos 1 dia com lembrei.
    expect(nextSchedule({ ...card, intervalDays: 1, ease: 1.3 }, 'good').intervalDays).toBe(2)
  })

  it('errar um cartão sabido conta lapso, baixa o multiplicador e volta hoje', () => {
    const card = { intervalDays: 10, ease: 1.4, reps: 3, lapses: 1 }
    expect(nextSchedule(card, 'again')).toEqual({ intervalDays: 0, ease: 1.3, reps: 3, lapses: 2 })
  })

  it('não passa de um ano', () => {
    expect(nextSchedule({ intervalDays: 300, ease: 2.5, reps: 9, lapses: 0 }, 'good').intervalDays).toBe(365)
  })
})

describe('parseCardLines', () => {
  it('separa frente e verso por ponto e vírgula ou tabulação', () => {
    const text = 'Capital do Brasil ; Brasília\nLIMPE\tPrincípios do art. 37\n\nsem separador\nA;B;C'
    expect(parseCardLines(text)).toEqual({
      cards: [
        { front: 'Capital do Brasil', back: 'Brasília' },
        { front: 'LIMPE', back: 'Princípios do art. 37' },
        { front: 'A', back: 'B;C' },
      ],
      skipped: 1,
    })
  })
})

describe('cartões no banco', () => {
  async function setup() {
    const trackId = await createTrack({ name: 'TRT', type: 'concurso', color: '#fff' })
    const subjectId = await createSubject({ trackId, name: 'Português', color: '#fff', weeklyGoalMinutes: 0 })
    const topicId = await createTopic(subjectId, 'Crase')
    return { subjectId, topicId }
  }

  it('cartão novo vence hoje e a resposta agenda a próxima vez', async () => {
    const { subjectId } = await setup()
    const now = new Date(2026, 11, 11, 10)
    const id = await createFlashcard({ subjectId, front: ' Frente ', back: 'Verso' }, now)
    expect(await store().get<Flashcard>('flashcards', id)).toMatchObject({ front: 'Frente', dueDate: '2026-12-11', intervalDays: 0 })
    await rateFlashcard(id, 'easy', now)
    expect(await store().get<Flashcard>('flashcards', id)).toMatchObject({ dueDate: '2026-12-14', intervalDays: 3, reps: 1 })
  })

  it('apagar o tópico mantém o cartão; apagar a matéria apaga', async () => {
    const { subjectId, topicId } = await setup()
    const id = await createFlashcard({ subjectId, topicId, front: 'a', back: 'b' })
    await deleteTopic(topicId)
    const card = await store().get<Flashcard>('flashcards', id)
    expect(card).toBeDefined()
    expect(card?.topicId).toBeUndefined()
    await deleteSubject(subjectId)
    expect(await store().list('flashcards')).toHaveLength(0)
  })
})
