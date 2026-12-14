import { BACKUP_TABLES } from '@/db/tables'
import { REMOVE, type DataStore, type Filter, type TableName, type UserSettings, type WriteOp } from './types'

type Row = Record<string, unknown>
const BATCH = 500

function matches(row: Row, filters: Filter[]): boolean {
  return filters.every(([field, op, value]) => {
    const v = row[field] as never
    switch (op) {
      case '==': return v === value
      case '<': return v < (value as never)
      case '<=': return v <= (value as never)
      case '>': return v > (value as never)
      case '>=': return v >= (value as never)
      case 'in': return (value as unknown[]).includes(v)
    }
  })
}

/** Remove campos undefined, como o Firestore com ignoreUndefinedProperties. */
function clean(row: Row): Row {
  return Object.fromEntries(Object.entries(row).filter(([, v]) => v !== undefined))
}

/** Implementação em memória, usada nos testes. Notifica os observadores de forma síncrona. */
export function createMemoryStore(): DataStore & { writesFlushed: number } {
  const tables = new Map<TableName, Map<string, Row>>(BACKUP_TABLES.map((t) => [t, new Map()]))
  const watchers = new Map<() => void, TableName>()
  let settings: UserSettings = {}
  const settingsWatchers = new Set<(s: UserSettings) => void>()

  const query = (table: TableName, filters: Filter[] = []) =>
    [...tables.get(table)!.values()].filter((r) => matches(r, filters)).map((r) => structuredClone(r))

  const apply = (op: WriteOp) => {
    const t = tables.get(op.table)!
    if (op.type === 'set') t.set(op.value.id, clean(structuredClone(op.value)))
    else if (op.type === 'delete') t.delete(op.id)
    else {
      const cur = t.get(op.id)
      if (!cur) return // como o Firestore, atualizar documento inexistente não cria nada
      const next = { ...cur }
      for (const [k, v] of Object.entries(op.changes)) {
        if (v === REMOVE || v === undefined) delete next[k]
        else next[k] = structuredClone(v)
      }
      t.set(op.id, next)
    }
  }

  const store = {
    writesFlushed: 0,
    async get<T>(table: TableName, id: string) {
      const r = tables.get(table)!.get(id)
      return r ? (structuredClone(r) as T) : undefined
    },
    async list<T>(table: TableName, filters: Filter[] = []) {
      return query(table, filters) as T[]
    },
    watch<T>(table: TableName, filters: Filter[], onChange: (rows: T[]) => void) {
      const fire = () => onChange(query(table, filters) as T[])
      watchers.set(fire, table)
      fire()
      return () => { watchers.delete(fire) }
    },
    write(ops: WriteOp[]) {
      for (let i = 0; i < ops.length; i += BATCH) {
        ops.slice(i, i + BATCH).forEach(apply)
        store.writesFlushed++
      }
      const touched = new Set(ops.map((o) => o.table))
      // Um observador que lança não pode impedir os demais.
      for (const [f, t] of [...watchers]) {
        if (!touched.has(t)) continue
        try { f() } catch (e) { console.error(e) }
      }
    },
    // Tudo é aplicado na hora: não há o que esperar.
    async flush() {},
    async getSettings() {
      return structuredClone(settings)
    },
    watchSettings(onChange: (s: UserSettings) => void) {
      settingsWatchers.add(onChange)
      onChange(structuredClone(settings))
      return () => { settingsWatchers.delete(onChange) }
    },
    saveSettings(changes: Partial<UserSettings>) {
      settings = { ...settings, ...structuredClone(changes) }
      for (const f of [...settingsWatchers]) {
        try { f(structuredClone(settings)) } catch (e) { console.error(e) }
      }
    },
  }
  return store
}
