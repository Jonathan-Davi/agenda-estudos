import { newId } from '../ids'
import { REMOVE, store, type WriteOp } from '../store'
import type { Flashcard, Question, Topic, TopicStatus } from '../types'
import { clearPendingReviews, scheduleReviews } from './reviews'
import { listIn, serialized } from './util'

async function nextOrder(subjectId: string) {
  const topics = await store().list<Topic>('topics', [['subjectId', '==', subjectId]])
  return topics.reduce((max, t) => Math.max(max, t.order), -1) + 1
}

export function createTopic(subjectId: string, title: string) {
  return serialized(async () => {
    const id = newId()
    const order = await nextOrder(subjectId)
    store().write([{ type: 'set', table: 'topics', value: { id, subjectId, title: title.trim(), status: 'todo', order } }])
    return id
  })
}

export function renameTopic(id: string, title: string) {
  store().write([{ type: 'update', table: 'topics', id, changes: { title: title.trim() } }])
}

/** Monta as operações da mudança de status (vazio se nada muda). */
async function statusOps(topic: Topic, status: TopicStatus): Promise<WriteOp[]> {
  if (topic.status === status) return []
  const now = new Date()
  const ops: WriteOp[] = [
    {
      type: 'update',
      table: 'topics',
      id: topic.id,
      changes: { status, completedAt: status === 'done' ? now.toISOString() : REMOVE },
    },
  ]
  if (status === 'done') ops.push(...(await scheduleReviews(topic.id, now)))
  else if (topic.status === 'done') ops.push(...(await clearPendingReviews(topic.id)))
  return ops
}

/**
 * Muda o status e registra (ou limpa) a data de conclusão.
 * Ao concluir, agenda as revisões espaçadas; ao reabrir, cancela as que estavam pendentes.
 */
export function setTopicStatus(id: string, status: TopicStatus) {
  return serialized(async () => {
    const topic = await store().get<Topic>('topics', id)
    if (!topic) return
    const ops = await statusOps(topic, status)
    if (ops.length) store().write(ops)
  })
}

const NEXT_STATUS: Record<TopicStatus, TopicStatus> = { todo: 'doing', doing: 'done', done: 'todo' }

/**
 * Avança o status (a estudar → estudando → concluído → a estudar) a partir do valor salvo,
 * e não do que está na tela: dois toques rápidos avançam duas vezes.
 */
export function cycleTopicStatus(id: string) {
  return serialized(async () => {
    const topic = await store().get<Topic>('topics', id)
    if (!topic) return
    const ops = await statusOps(topic, NEXT_STATUS[topic.status])
    if (ops.length) store().write(ops)
  })
}

/** Apaga o tópico e as revisões dele. Os cartões e as questões continuam na matéria, sem tópico. */
export async function deleteTopic(id: string) {
  const [reviews, cards, questions] = await Promise.all([
    listIn<{ id: string }>('reviews', 'topicId', [id]),
    store().list<Flashcard>('flashcards', [['topicId', '==', id]]),
    store().list<Question>('questions', [['topicId', '==', id]]),
  ])
  store().write([
    ...reviews.map((r): WriteOp => ({ type: 'delete', table: 'reviews', id: r.id })),
    ...cards.map((c): WriteOp => ({ type: 'update', table: 'flashcards', id: c.id, changes: { topicId: REMOVE } })),
    ...questions.map((q): WriteOp => ({ type: 'update', table: 'questions', id: q.id, changes: { topicId: REMOVE } })),
    { type: 'delete', table: 'topics', id },
  ])
}

/** Separa o texto colado do edital em tópicos: uma linha por tópico, ignorando linhas vazias. */
export function parseSyllabus(text: string) {
  return text
    .split(/\r?\n/)
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter((line) => line.length > 0)
}

/** Adiciona os tópicos do edital ao fim da lista da matéria. Retorna quantos foram criados. */
export function importSyllabus(subjectId: string, text: string) {
  const titles = parseSyllabus(text)
  return serialized(async () => {
    const start = await nextOrder(subjectId)
    store().write(
      titles.map((title, i): WriteOp => ({
        type: 'set',
        table: 'topics',
        value: { id: newId(), subjectId, title, status: 'todo', order: start + i },
      })),
    )
    return titles.length
  })
}
