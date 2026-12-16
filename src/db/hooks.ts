import { useMemo } from 'react'
import { dueFlashcards, dueReviews, nextReviews, sortBlocks, topicCounts } from './derive'
import type { Filter } from './store'
import { BACKUP_TABLES } from './tables'
import type { Deadline, Flashcard, Question, QuestionLog, Review, ScheduleBlock, StudySession, Subject, Topic, Track } from './types'
import { useWatch } from './useWatch'

/**
 * Hooks de leitura. Todos reagem a mudanças no banco: quando um repositório grava algo,
 * os componentes que usam estes hooks renderizam de novo sozinhos.
 * Retornam `undefined` enquanto a primeira consulta não termina.
 *
 * Ao Firestore vai só um filtro de um campo (assim não precisa de índice composto);
 * ordenação e condições extras são feitas aqui, no cliente.
 */

/** Limite de valores do filtro `in` no Firestore. */
const IN_LIMIT = 30

/** `in` para até 30 ids; acima disso, sem filtro (a tabela toda) e o corte é feito no cliente. */
function inFilter(field: string, ids: string[]): Filter[] | null {
  if (ids.length === 0) return null
  return ids.length <= IN_LIMIT ? [[field, 'in', ids]] : []
}

/** Primeira linha (ou `null` se não existir); `undefined` enquanto carrega. */
function first<T>(rows: T[] | undefined): T | null | undefined {
  return rows && (rows[0] ?? null)
}

export const useTracks = () => useWatch<Track>('tracks', [], [])

/** `undefined` enquanto carrega, `null` se não existir. */
export const useTrack = (id: string | undefined) => {
  const rows = useWatch<Track>('tracks', id ? [['id', '==', id]] : null, [id])
  return first(rows)
}

/** Matérias em ordem alfabética, sem as arquivadas (a não ser que `includeArchived`). */
export const useSubjects = ({ trackId, includeArchived = false }: { trackId?: string; includeArchived?: boolean } = {}) => {
  const rows = useWatch<Subject>('subjects', trackId ? [['trackId', '==', trackId]] : [], [trackId])
  return useMemo(
    () => rows?.filter((s) => includeArchived || !s.archived).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')),
    [rows, includeArchived],
  )
}

/** `undefined` enquanto carrega, `null` se não existir. */
export const useSubject = (id: string | undefined) => {
  const rows = useWatch<Subject>('subjects', id ? [['id', '==', id]] : null, [id])
  return first(rows)
}

/** Tópicos concluídos e totais de cada matéria, por id da matéria. */
export const useTopicCounts = () => {
  const topics = useWatch<Topic>('topics', [], [])
  return useMemo(() => topics && topicCounts(topics), [topics])
}

/** Todas as sessões da matéria, da mais recente para a mais antiga. */
export const useSubjectSessions = (subjectId: string | undefined) => {
  const rows = useWatch<StudySession>('sessions', subjectId ? [['subjectId', '==', subjectId]] : null, [subjectId])
  return useMemo(() => rows && [...rows].sort((a, b) => b.startedAt.localeCompare(a.startedAt)), [rows])
}

/** Tópicos da matéria na ordem do edital. */
export const useTopics = (subjectId: string | undefined) => {
  const rows = useWatch<Topic>('topics', subjectId ? [['subjectId', '==', subjectId]] : null, [subjectId])
  return useMemo(() => rows && [...rows].sort((a, b) => a.order - b.order), [rows])
}

/** Tópicos por id (para mostrar títulos em blocos e sessões). */
export const useTopicsByIds = (ids: string[]) => {
  const key = [...new Set(ids)].sort().join(',')
  const rows = useWatch<Topic>('topics', inFilter('id', key ? key.split(',') : []), [key])
  return useMemo(() => {
    if (!rows) return undefined
    const wanted = new Set(key ? key.split(',') : [])
    return new Map(rows.filter((t) => wanted.has(t.id)).map((t) => [t.id, t]))
  }, [rows, key])
}

/** Prazos entre duas datas 'YYYY-MM-DD' (inclusive), em ordem de data. */
export const useDeadlines = (from: string, to: string) => {
  const rows = useWatch<Deadline>('deadlines', [['date', '>=', from], ['date', '<=', to]], [from, to])
  return useMemo(() => rows && [...rows].sort((a, b) => a.date.localeCompare(b.date)), [rows])
}

/** Blocos de um dia 'YYYY-MM-DD', em ordem de horário. */
export const useBlocks = (date: string) => {
  const rows = useWatch<ScheduleBlock>('blocks', [['date', '==', date]], [date])
  return useMemo(() => rows && sortBlocks(rows), [rows])
}

/** Blocos entre duas datas 'YYYY-MM-DD' (inclusive), ordenados por dia e horário. */
export const useBlocksBetween = (from: string, to: string) => {
  const rows = useWatch<ScheduleBlock>('blocks', [['date', '>=', from], ['date', '<=', to]], [from, to])
  return useMemo(() => rows && sortBlocks(rows), [rows])
}

/** Sessões que começaram entre dois instantes ISO (inclusive no início, exclusivo no fim). */
export const useSessions = (fromISO: string, toISO: string) =>
  useWatch<StudySession>('sessions', [['startedAt', '>=', fromISO], ['startedAt', '<', toISO]], [fromISO, toISO])

export const useQuestionLogs = (subjectId: string | undefined) =>
  useWatch<QuestionLog>('questionLogs', subjectId ? [['subjectId', '==', subjectId]] : null, [subjectId])

/** Questões da matéria, da mais antiga para a mais nova. */
export const useQuestions = (subjectId: string | undefined) => {
  const rows = useWatch<Question>('questions', subjectId ? [['subjectId', '==', subjectId]] : null, [subjectId])
  return useMemo(() => rows && [...rows].sort((a, b) => a.createdAt.localeCompare(b.createdAt)), [rows])
}

/** Quantidade de registros em cada tabela. */
export const useTableCounts = () => {
  // BACKUP_TABLES é constante, então a ordem e a quantidade de chamadas nunca mudam.
  const lists = BACKUP_TABLES.map((t) => useWatch<unknown>(t, [], []))
  /* eslint-enable react-hooks/rules-of-hooks */
  return useMemo(
    () =>
      lists.some((l) => !l)
        ? undefined
        : (Object.fromEntries(BACKUP_TABLES.map((t, i) => [t, lists[i]!.length])) as Record<string, number>),
    lists,
  )
}

/**
 * Revisões pendentes que vencem até `todayISO` (inclusive as atrasadas), com o tópico e a matéria.
 * Ignora as de tópicos ou matérias apagados e de matérias arquivadas.
 */
export const useDueReviews = (todayISO: string) => {
  const reviews = useWatch<Review>('reviews', [['dueDate', '<=', todayISO]], [todayISO])
  // Só os tópicos dessas revisões (em `in`, ou a tabela toda se forem mais de 30).
  const topicKey = useMemo(
    () => (reviews ? [...new Set(reviews.filter((r) => !r.doneAt).map((r) => r.topicId))].sort().join(',') : ''),
    [reviews],
  )
  const topics = useWatch<Topic>('topics', reviews ? inFilter('id', topicKey ? topicKey.split(',') : []) : null, [topicKey, !!reviews])
  const subjects = useWatch<Subject>('subjects', [], [])
  return useMemo(
    () => (reviews && topics && subjects ? dueReviews(reviews, topics, subjects, todayISO) : undefined),
    [reviews, topics, subjects, todayISO],
  )
}

/** Próxima revisão pendente de cada tópico da matéria, por id do tópico. */
export const useNextReviews = (subjectId: string | undefined) => {
  const topics = useWatch<Topic>('topics', subjectId ? [['subjectId', '==', subjectId]] : null, [subjectId])
  const topicIds = useMemo(() => topics?.map((t) => t.id).sort() ?? [], [topics])
  const key = topicIds.join(',')
  // Mais de 30 tópicos: observa todas as revisões e filtra no cliente.
  const reviews = useWatch<Review>('reviews', topics ? inFilter('topicId', topicIds) : null, [key, !!topics])
  return useMemo(() => {
    if (!subjectId) return new Map<string, Review>()
    return topics && reviews ? nextReviews(reviews, topicIds) : undefined
  }, [subjectId, topics, reviews, topicIds])
}

/** Registros de questões entre duas datas 'YYYY-MM-DD' (inclusive), de todas as matérias. */
export const useQuestionLogsBetween = (from: string, to: string) =>
  useWatch<QuestionLog>('questionLogs', [['date', '>=', from], ['date', '<=', to]], [from, to])

/** Cartões da matéria, do mais novo para o mais antigo. */
export const useFlashcards = (subjectId: string | undefined) => {
  const rows = useWatch<Flashcard>('flashcards', subjectId ? [['subjectId', '==', subjectId]] : null, [subjectId])
  return useMemo(() => rows && [...rows].sort((a, b) => b.createdAt.localeCompare(a.createdAt)), [rows])
}

/**
 * Cartões para estudar até `todayISO` (inclusive os atrasados), de uma matéria ou de todas,
 * com a matéria de cada um. Ignora matérias arquivadas. Os mais atrasados vêm primeiro.
 */
export const useDueFlashcards = (todayISO: string, subjectId?: string) => {
  const cards = useWatch<Flashcard>('flashcards', [['dueDate', '<=', todayISO]], [todayISO])
  const subjects = useWatch<Subject>('subjects', [], [])
  return useMemo(
    () => (cards && subjects ? dueFlashcards(cards, subjects, todayISO, subjectId) : undefined),
    [cards, subjects, todayISO, subjectId],
  )
}
