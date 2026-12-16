export type TrackType = 'faculdade' | 'concurso'
export type TopicStatus = 'todo' | 'doing' | 'done'
export type DeadlineKind = 'prova' | 'trabalho' | 'entrega' | 'simulado'
export type SessionType = 'pomodoro' | 'livre'

/** Datas no formato ISO: 'YYYY-MM-DD' para dias, ISO completo para instantes. Horários em 'HH:mm'. */

export interface Track {
  id: string
  name: string
  type: TrackType
  color: string
  examDate?: string
}

export interface Subject {
  id: string
  trackId: string
  name: string
  color: string
  weeklyGoalMinutes: number
  archived: boolean
}

export interface Topic {
  id: string
  subjectId: string
  title: string
  status: TopicStatus
  order: number
  completedAt?: string
}

export interface Deadline {
  id: string
  subjectId: string
  kind: DeadlineKind
  title: string
  date: string
  done: boolean
}

export interface ScheduleBlock {
  id: string
  subjectId: string
  topicId?: string
  date: string
  start: string
  end: string
}

export interface StudySession {
  id: string
  subjectId: string
  topicId?: string
  startedAt: string
  durationMinutes: number
  type: SessionType
}

export interface QuestionLog {
  id: string
  subjectId: string
  topicId?: string
  date: string
  total: number
  correct: number
}

export interface Review {
  id: string
  topicId: string
  dueDate: string
  doneAt?: string
}

/**
 * Cartão de pergunta e resposta, com repetição espaçada: cada vez que é estudado,
 * a resposta (errei / lembrei / fácil) decide quantos dias até ele voltar.
 */
export interface Flashcard {
  id: string
  subjectId: string
  topicId?: string
  front: string
  back: string
  createdAt: string
  /** Dia em que o cartão volta para estudo ('YYYY-MM-DD'). */
  dueDate: string
  /** Intervalo atual em dias; 0 enquanto o cartão é novo ou acabou de ser errado. */
  intervalDays: number
  /** Multiplicador do intervalo: cai quando você erra, sobe quando acha fácil. */
  ease: number
  /** Quantas vezes você lembrou (lembrei ou fácil). */
  reps: number
  /** Quantas vezes errou um cartão que já sabia. */
  lapses: number
  lastReviewedAt?: string
}

export type QuestionKind = 'choice' | 'open'
export type Difficulty = 'easy' | 'medium' | 'hard'

/** Questão do banco da matéria: múltipla escolha (alternativas + certa) ou aberta (resposta de referência). */
export interface Question {
  id: string
  subjectId: string
  topicId?: string
  kind: QuestionKind
  difficulty: Difficulty
  statement: string
  /** Só em múltipla escolha: de 2 a 5 alternativas. */
  options?: string[]
  /** Só em múltipla escolha: posição da alternativa certa. */
  correctIndex?: number
  /** Só em aberta: resposta de referência. */
  answer?: string
  explanation?: string
  createdAt: string
  /** Resultado da última vez que foi resolvida. */
  lastResult?: 'correct' | 'wrong'
  lastAnsweredAt?: string
}
