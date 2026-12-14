import { useEffect, useState, useSyncExternalStore } from 'react'
import { currentStore, onStoreChange, type DataStore, type Filter, type TableName } from './store'

interface Snapshot<T> {
  store: DataStore
  deps: unknown[]
  rows: T[]
}

const sameDeps = (a: unknown[], b: unknown[]) => a.length === b.length && a.every((v, i) => Object.is(v, b[i]))

/**
 * Observa uma tabela e devolve as linhas, atualizadas a cada mudança.
 * `undefined` enquanto carrega (ou sem usuário logado); `filters = null` não consulta e devolve `[]`.
 * Reassina quando `deps` muda ou quando o store troca (login/logout).
 */
export function useWatch<T>(table: TableName, filters: Filter[] | null, deps: unknown[]): T[] | undefined {
  const store = useSyncExternalStore(onStoreChange, currentStore)
  const [snap, setSnap] = useState<Snapshot<T> | null>(null)
  const active = !!store && filters !== null

  useEffect(() => {
    if (!store || filters === null) return
    return store.watch<T>(table, filters, (rows) => setSnap({ store, deps, rows }))
    // `filters` e `deps` descrevem a mesma consulta: só `deps` (e o store) decidem reassinar.
  }, [store, table, ...deps])

  if (!store) return undefined
  if (!active) return EMPTY as T[]
  // Dados de uma consulta ou store anterior não valem: evita mostrar linhas velhas por um render.
  return snap && snap.store === store && sameDeps(snap.deps, deps) ? snap.rows : undefined
}

const EMPTY: never[] = []
