import { useLiveQuery } from 'dexie-react-hooks'
import { db } from './schema'

/**
 * Hooks de leitura. Todos reagem a mudanças no banco: quando um repositório grava algo,
 * os componentes que usam estes hooks renderizam de novo sozinhos.
 * Retornam `undefined` enquanto a primeira consulta não termina.
 */

export const useTracks = () => useLiveQuery(() => db.tracks.toArray())

export const useTrack = (id: string | undefined) =>
  useLiveQuery(() => (id ? db.tracks.get(id) : undefined), [id])

/** Matérias ativas (não arquivadas), em ordem alfabética. Filtra por trilha se `trackId` for passado. */
export const useSubjects = (trackId?: string) =>
  useLiveQuery(async () => {
    const all = trackId ? await db.subjects.where('trackId').equals(trackId).toArray() : await db.subjects.toArray()
    return all.filter((s) => !s.archived).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
  }, [trackId])

export const useSubject = (id: string | undefined) =>
  useLiveQuery(() => (id ? db.subjects.get(id) : undefined), [id])

/** Tópicos da matéria na ordem do edital. */
export const useTopics = (subjectId: string | undefined) =>
  useLiveQuery(
    () =>
      subjectId
        ? db.topics.where('[subjectId+order]').between([subjectId, -Infinity], [subjectId, Infinity]).toArray()
        : [],
    [subjectId],
  )

/** Prazos entre duas datas 'YYYY-MM-DD' (inclusive), em ordem de data. */
export const useDeadlines = (from: string, to: string) =>
  useLiveQuery(() => db.deadlines.where('date').between(from, to, true, true).sortBy('date'), [from, to])

/** Blocos de um dia 'YYYY-MM-DD', em ordem de horário. */
export const useBlocks = (date: string) =>
  useLiveQuery(async () => (await db.blocks.where('date').equals(date).toArray()).sort((a, b) => a.start.localeCompare(b.start)), [
    date,
  ])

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
