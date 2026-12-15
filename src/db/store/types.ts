import type { BACKUP_TABLES } from '@/db/tables'
import type { TimerSettings } from '@/features/timer/timerMachine'
import type { Availability } from '@/features/schedule/availability'

export type TableName = (typeof BACKUP_TABLES)[number]
export type FilterOp = '==' | '<' | '<=' | '>' | '>=' | 'in'
export type Filter = readonly [field: string, op: FilterOp, value: unknown]

/** Em `update()`: apaga o campo em vez de gravar um valor. */
export const REMOVE: unique symbol = Symbol('REMOVE')

export type WriteOp =
  | { type: 'set'; table: TableName; value: { id: string } & Record<string, unknown> }
  | { type: 'update'; table: TableName; id: string; changes: Record<string, unknown> }
  | { type: 'delete'; table: TableName; id: string }

export interface UserSettings {
  timer?: TimerSettings
  /** Horários livres de cada dia da semana, usados pelo gerador da semana. */
  availability?: Availability
  /** Quando os dados antigos do aparelho foram enviados para a conta. */
  migratedFromDeviceAt?: string
}

export interface DataStore {
  get<T>(table: TableName, id: string): Promise<T | undefined>
  list<T>(table: TableName, filters?: Filter[]): Promise<T[]>
  watch<T>(table: TableName, filters: Filter[], onChange: (rows: T[]) => void): () => void
  /** Aplica na hora (cache local) e devolve sem esperar o servidor. Divide em lotes de 500. */
  write(ops: WriteOp[]): void
  /**
   * Espera o servidor confirmar tudo o que já foi passado a write/saveSettings.
   * Rejeita se alguma dessas gravações falhou (cada falha é entregue a um único flush).
   */
  flush(): Promise<void>
  getSettings(): Promise<UserSettings>
  watchSettings(onChange: (s: UserSettings) => void): () => void
  saveSettings(changes: Partial<UserSettings>): void
}
