import type { TopicStatus } from '@/db/types'

export const STATUS_LABEL: Record<TopicStatus, string> = {
  todo: 'A estudar',
  doing: 'Estudando',
  done: 'Concluído',
}

/** Só para o texto do botão; quem avança o status de verdade é cycleTopicStatus. */
export const NEXT_STATUS: Record<TopicStatus, TopicStatus> = { todo: 'doing', doing: 'done', done: 'todo' }
