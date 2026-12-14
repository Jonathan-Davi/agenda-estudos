import { addDays } from 'date-fns'
import { newId } from '../schema'
import { REMOVE, store, type WriteOp } from '../store'
import { serialized } from './util'
import type { Flashcard } from '../types'
import { toISODate } from '@/lib/dates'

export type CardRating = 'again' | 'good' | 'easy'

type Schedule = Pick<Flashcard, 'intervalDays' | 'ease' | 'reps' | 'lapses'>

const START_EASE = 2.5
const MIN_EASE = 1.3
const MAX_INTERVAL = 365

/**
 * Próximo intervalo (em dias) e novos parâmetros do cartão para cada resposta, numa versão
 * simplificada do SM-2 (o algoritmo do Anki):
 * - Errei: o cartão volta hoje mesmo (intervalo 0). Se você já sabia, conta um lapso e o multiplicador cai.
 * - Lembrei: amanhã, se era novo ou errado; senão, o intervalo multiplicado.
 * - Fácil: 3 dias, se era novo ou errado; senão, um salto maior, e o multiplicador sobe.
 */
export function nextSchedule(card: Schedule, rating: CardRating): Schedule {
  const learning = card.intervalDays === 0
  if (rating === 'again') {
    return learning
      ? { ...card, intervalDays: 0 }
      : { ...card, intervalDays: 0, lapses: card.lapses + 1, ease: Math.max(MIN_EASE, round2(card.ease - 0.2)) }
  }
  if (rating === 'good') {
    const days = learning ? 1 : Math.max(card.intervalDays + 1, Math.round(card.intervalDays * card.ease))
    return { ...card, intervalDays: Math.min(MAX_INTERVAL, days), reps: card.reps + 1 }
  }
  const days = learning ? 3 : Math.max(card.intervalDays + 2, Math.round(card.intervalDays * card.ease * 1.3))
  return { ...card, intervalDays: Math.min(MAX_INTERVAL, days), reps: card.reps + 1, ease: round2(card.ease + 0.15) }
}

const round2 = (n: number) => Math.round(n * 100) / 100

export interface FlashcardInput {
  subjectId: string
  topicId?: string
  front: string
  back: string
}

function newCard(input: FlashcardInput, now: Date) {
  return {
    id: newId(),
    subjectId: input.subjectId,
    topicId: input.topicId || undefined,
    front: input.front.trim(),
    back: input.back.trim(),
    createdAt: now.toISOString(),
    dueDate: toISODate(now),
    intervalDays: 0,
    ease: START_EASE,
    reps: 0,
    lapses: 0,
  }
}

/** Cartão novo já entra para estudo hoje. */
export async function createFlashcard(input: FlashcardInput, now = new Date()) {
  const card = newCard(input, now)
  store().write([{ type: 'set', table: 'flashcards', value: card }])
  return card.id
}

export function updateFlashcard(id: string, input: Omit<FlashcardInput, 'subjectId'>) {
  store().write([
    {
      type: 'update',
      table: 'flashcards',
      id,
      // Sem tópico: apaga o campo (valor undefined seria ignorado pelo Firestore e deixaria o antigo).
      changes: { topicId: input.topicId || REMOVE, front: input.front.trim(), back: input.back.trim() },
    },
  ])
}

export function deleteFlashcard(id: string) {
  store().write([{ type: 'delete', table: 'flashcards', id }])
}

/** Registra a resposta e agenda a próxima vez. Lê o cartão salvo: dois toques não contam duas vezes a mesma base. */
export function rateFlashcard(id: string, rating: CardRating, now = new Date()) {
  return serialized(async () => {
    const card = await store().get<Flashcard>('flashcards', id)
    if (!card) return
    const next = nextSchedule(card, rating)
    store().write([
      {
        type: 'update',
        table: 'flashcards',
        id,
        changes: { ...next, dueDate: toISODate(addDays(now, next.intervalDays)), lastReviewedAt: now.toISOString() },
      },
    ])
  })
}

/**
 * Cartões criados de uma vez a partir de texto colado: um por linha, frente e verso separados
 * por " ; " (ou tabulação, como sai de uma planilha). Linhas sem separador são ignoradas.
 */
export function parseCardLines(text: string) {
  const cards: { front: string; back: string }[] = []
  let skipped = 0
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim()
    if (!line) continue
    const match = line.match(/^(.*?)(?:\t| ; |;)(.*)$/)
    const front = match?.[1].trim()
    const back = match?.[2].trim()
    if (front && back) cards.push({ front, back })
    else skipped++
  }
  return { cards, skipped }
}

export async function createFlashcards(subjectId: string, cards: { front: string; back: string }[], topicId?: string) {
  const now = new Date()
  store().write(
    cards.map((c): WriteOp => ({ type: 'set', table: 'flashcards', value: newCard({ subjectId, topicId, ...c }, now) })),
  )
}
