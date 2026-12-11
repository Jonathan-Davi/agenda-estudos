import type { DeadlineKind } from '@/db/types'

export const DEADLINE_KINDS: Record<DeadlineKind, { label: string; color: string }> = {
  prova: { label: 'Prova', color: '#E07A8B' },
  trabalho: { label: 'Trabalho', color: '#A58BEB' },
  entrega: { label: 'Entrega', color: '#5EC4C9' },
  simulado: { label: 'Simulado', color: '#F2A65A' },
}

export const DEADLINE_KIND_ORDER: DeadlineKind[] = ['prova', 'trabalho', 'entrega', 'simulado']
