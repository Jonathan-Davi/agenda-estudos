import { useLiveQuery } from 'dexie-react-hooks'
import { db } from './schema'

/**
 * Hooks de leitura. Todos reagem a mudanças no banco: quando um repositório grava algo,
 * os componentes que usam estes hooks renderizam de novo sozinhos.
 * Retornam `undefined` enquanto a primeira consulta não termina.
 */

export const useTracks = () => useLiveQuery(() => db.tracks.toArray())

/** `undefined` enquanto carrega, `null` se não existir. */
export const useTrack = (id: string | undefined) =>
  useLiveQuery(async () => (id ? ((await db.tracks.get(id)) ?? null) : null), [id])

/** Matérias em ordem alfabética, sem as arquivadas (a não ser que `includeArchived`). */
export const useSubjects = ({ trackId, includeArchived = false }: { trackId?: string; includeArchived?: boolean } = {}) =>
  useLiveQuery(async () => {
    const all = trackId ? await db.subjects.where('trackId').equals(trackId).toArray() : await db.subjects.toArray()
    return all.filter((s) => includeArchived || !s.archived).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
  }, [trackId, includeArchived])

/** `undefined` enquanto carrega, `null` se não existir. */
export const useSubject = (id: string | undefined) =>
  useLiveQuery(async () => (id ? ((await db.subjects.get(id)) ?? null) : null), [id])

/** Tópicos concluídos e totais de cada matéria, por id da matéria. */
export const useTopicCounts = () =>
  useLiveQuery(async () => {
    const counts: Record<string, { done: number; total: number }> = {}
    await db.topics.each((t) => {
      const c = (counts[t.subjectId] ??= { done: 0, total: 0 })
      c.total++
      if (t.status === 'done') c.done++
    })
    return counts
  })

/** Todas as sessões da matéria, da mais recente para a mais antiga. */
export const useSubjectSessions = (subjectId: string | undefined) =>
  useLiveQuery(
    async () => (subjectId ? (await db.sessions.where('subjectId').equals(subjectId).sortBy('startedAt')).reverse() : []),
    [subjectId],
  )

/** Tópicos da matéria na ordem do edital. */
export const useTopics = (subjectId: string | undefined) =>
  useLiveQuery(
    () =>
      subjectId
        ? db.topics.where('[subjectId+order]').between([subjectId, -Infinity], [subjectId, Infinity]).toArray()
        : [],
    [subjectId],
  )

/** Tópicos por id (para mostrar títulos em blocos e sessões). */
export const useTopicsByIds = (ids: string[]) => {
  const key = [...new Set(ids)].sort().join(',')
  return useLiveQuery(async () => {
    const list = key ? await db.topics.bulkGet(key.split(',')) : []
    return new Map(list.filter((t) => t !== undefined).map((t) => [t.id, t]))
  }, [key])
}

/** Prazos entre duas datas 'YYYY-MM-DD' (inclusive), em ordem de data. */
export const useDeadlines = (from: string, to: string) =>
  useLiveQuery(() => db.deadlines.where('date').between(from, to, true, true).sortBy('date'), [from, to])

/** Blocos de um dia 'YYYY-MM-DD', em ordem de horário. */
export const useBlocks = (date: string) =>
  useLiveQuery(async () => (await db.blocks.where('date').equals(date).toArray()).sort((a, b) => a.start.localeCompare(b.start)), [
    date,
  ])

/** Blocos entre duas datas 'YYYY-MM-DD' (inclusive), ordenados por dia e horário. */
export const useBlocksBetween = (from: string, to: string) =>
  useLiveQuery(
    async () =>
      (await db.blocks.where('date').between(from, to, true, true).toArray()).sort(
        (a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start),
      ),
    [from, to],
  )

/** Sessões que começaram entre dois instantes ISO (inclusive no início, exclusivo no fim). */
export const useSessions = (fromISO: string, toISO: string) =>
  useLiveQuery(() => db.sessions.where('startedAt').between(fromISO, toISO, true, false).toArray(), [fromISO, toISO])

export const useQuestionLogs = (subjectId: string | undefined) =>
  useLiveQuery(() => (subjectId ? db.questionLogs.where('subjectId').equals(subjectId).toArray() : []), [subjectId])

/** Quantidade de registros em cada tabela. */
export const useTableCounts = () =>
  useLiveQuery(async () => {
    const entries = await Promise.all(db.tables.map(async (t) => [t.name, await t.count()] as const))
    return Object.fromEntries(entries) as Record<string, number>
  })
