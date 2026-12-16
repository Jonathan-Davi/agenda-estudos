import type { Question } from '@/db/types'

export const KIND_LABEL: Record<Question['kind'], string> = {
  choice: 'Múltipla escolha',
  open: 'Aberta',
}

export const DIFFICULTY_LABEL: Record<Question['difficulty'], string> = {
  easy: 'Fácil',
  medium: 'Médio',
  hard: 'Difícil',
}
