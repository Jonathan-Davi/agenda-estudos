import { db, newId } from '../schema'
import type { Topic, TopicStatus } from '../types'
import { clearPendingReviews, scheduleReviews } from './reviews'

async function nextOrder(subjectId: string) {
  const last = await db.topics
    .where('[subjectId+order]')
    .between([subjectId, -Infinity], [subjectId, Infinity])
    .last()
  return last ? last.order + 1 : 0
}

export async function createTopic(subjectId: string, title: string) {
  const id = newId()
  await db.transaction('rw', db.topics, async () => {
    await db.topics.add({ id, subjectId, title: title.trim(), status: 'todo', order: await nextOrder(subjectId) })
  })
  return id
}

export function renameTopic(id: string, title: string) {
  return db.topics.update(id, { title: title.trim() })
}

/**
 * Muda o status e registra (ou limpa) a data de conclusão.
 * Ao concluir, agenda as revisões espaçadas; ao reabrir, cancela as que estavam pendentes.
 */
export function setTopicStatus(id: string, status: TopicStatus) {
  return db.transaction('rw', db.topics, db.reviews, async () => {
    const topic = await db.topics.get(id)
    if (!topic || topic.status === status) return
    const now = new Date()
    await db.topics.update(id, { status, completedAt: status === 'done' ? now.toISOString() : undefined })
    if (status === 'done') await scheduleReviews(id, now)
    else if (topic.status === 'done') await clearPendingReviews(id)
  })
}

const NEXT_STATUS: Record<TopicStatus, TopicStatus> = { todo: 'doing', doing: 'done', done: 'todo' }

/**
 * Avança o status (a estudar → estudando → concluído → a estudar) a partir do valor salvo,
 * e não do que está na tela: dois toques rápidos avançam duas vezes.
 */
export function cycleTopicStatus(id: string) {
  return db.transaction('rw', db.topics, db.reviews, async () => {
    const topic = await db.topics.get(id)
    if (topic) await setTopicStatus(id, NEXT_STATUS[topic.status])
  })
}

/** Apaga o tópico e as revisões dele. Os cartões continuam na matéria, sem tópico. */
export function deleteTopic(id: string) {
  return db.transaction('rw', db.topics, db.reviews, db.flashcards, async () => {
    await db.reviews.where('topicId').equals(id).delete()
    await db.flashcards.where('topicId').equals(id).modify((c) => {
      delete c.topicId
    })
    await db.topics.delete(id)
  })
}

/** Separa o texto colado do edital em tópicos: uma linha por tópico, ignorando linhas vazias. */
export function parseSyllabus(text: string) {
  return text
    .split(/\r?\n/)
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter((line) => line.length > 0)
}

/** Adiciona os tópicos do edital ao fim da lista da matéria. Retorna quantos foram criados. */
export async function importSyllabus(subjectId: string, text: string) {
  const titles = parseSyllabus(text)
  await db.transaction('rw', db.topics, async () => {
    const start = await nextOrder(subjectId)
    const topics: Topic[] = titles.map((title, i) => ({
      id: newId(),
      subjectId,
      title,
      status: 'todo',
      order: start + i,
    }))
    await db.topics.bulkAdd(topics)
  })
  return titles.length
}
