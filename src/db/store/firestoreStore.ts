import {
  collection, deleteField, doc, getDoc, getDocFromCache, getDocs, getDocsFromCache, onSnapshot,
  query, setDoc, where, writeBatch, type Firestore, type QueryConstraint,
} from 'firebase/firestore'
import { readWithFallback } from './readFallback'
import { REMOVE, type DataStore, type Filter, type TableName, type UserSettings, type WriteOp } from './types'

const BATCH = 500

/** Falha de gravação em segundo plano: loga e avisa o ErrorBanner. */
export function reportWriteError(e: unknown): void {
  console.error(e)
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('store-error', { detail: e }))
}

const constraints = (filters: Filter[]): QueryConstraint[] => filters.map(([f, op, v]) => where(f, op, v))

export function createFirestoreStore(db: Firestore, uid: string): DataStore {
  const col = (table: TableName) => collection(db, 'users', uid, table)
  const ref = (table: TableName, id: string) => doc(db, 'users', uid, table, id)
  const userRef = doc(db, 'users', uid)

  // Gravações são preparadas em fila: updates precisam checar o cache antes (sem esperar o servidor)
  // e a ordem entre chamadas de write() não pode mudar.
  let queue: Promise<void> = Promise.resolve()

  // Gravações ainda não confirmadas (ou que falharam e nenhum flush viu), para o flush esperar.
  const pending = new Set<Promise<unknown>>()
  function track(p: Promise<unknown>) {
    pending.add(p)
    p.then(() => pending.delete(p), () => {})
  }

  /** update de documento inexistente rejeitaria o lote inteiro no Firestore: aqui é ignorado. */
  async function resolveOps(ops: WriteOp[]): Promise<WriteOp[]> {
    const known = new Map<string, boolean>() // chave tabela/id -> existe (considerando ops anteriores)
    const out: WriteOp[] = []
    for (const op of ops) {
      const key = op.type === 'set' ? `${op.table}/${op.value.id}` : `${op.table}/${op.id}`
      if (op.type === 'set') known.set(key, true)
      else if (op.type === 'delete') known.set(key, false)
      else {
        let exists = known.get(key)
        if (exists === undefined) {
          // Só o cache: documento fora dele (nunca lido neste aparelho) é tratado como inexistente.
          exists = await getDocFromCache(ref(op.table, op.id)).then((s) => s.exists(), () => false)
          known.set(key, exists)
        }
        if (!exists) continue
      }
      out.push(op)
    }
    return out
  }

  function commit(ops: WriteOp[]) {
    for (let i = 0; i < ops.length; i += BATCH) {
      const batch = writeBatch(db)
      for (const op of ops.slice(i, i + BATCH)) {
        if (op.type === 'set') batch.set(ref(op.table, op.value.id), op.value)
        else if (op.type === 'delete') batch.delete(ref(op.table, op.id))
        else {
          const changes = Object.fromEntries(
            Object.entries(op.changes).map(([k, v]) => [k, v === REMOVE || v === undefined ? deleteField() : v]),
          )
          batch.update(ref(op.table, op.id), changes)
        }
      }
      // Sem await: offline a promessa só resolve quando o servidor confirma.
      const p = batch.commit()
      track(p)
      p.catch(reportWriteError)
    }
  }

  const store: DataStore = {
    async get<T>(table: TableName, id: string) {
      await queue
      const r = ref(table, id)
      // Miss no cache = não existe neste aparelho.
      const snap = await readWithFallback(() => getDoc(r), () => getDocFromCache(r).catch(() => null))
      return snap?.exists() ? (snap.data() as T) : undefined
    },
    async list<T>(table: TableName, filters: Filter[] = []) {
      await queue
      const q = query(col(table), ...constraints(filters))
      const snap = await readWithFallback(() => getDocs(q), () => getDocsFromCache(q))
      return snap.docs.map((d) => d.data() as T)
    },
    watch<T>(table: TableName, filters: Filter[], onChange: (rows: T[]) => void) {
      return onSnapshot(
        query(col(table), ...constraints(filters)),
        { includeMetadataChanges: false },
        (snap) => onChange(snap.docs.map((d) => d.data() as T)),
        reportWriteError,
      )
    },
    write(ops: WriteOp[]) {
      const step = queue.then(() => resolveOps(ops)).then(commit)
      track(step)
      queue = step.catch(reportWriteError)
    },
    async flush() {
      await queue // cada write já entregou seus lotes ao Firestore
      const waiting = [...pending]
      const results = await Promise.allSettled(waiting)
      for (const p of waiting) pending.delete(p)
      const failed = results.find((r) => r.status === 'rejected')
      if (failed) throw failed.reason
    },
    async getSettings() {
      await queue
      const snap = await readWithFallback(() => getDoc(userRef), () => getDocFromCache(userRef).catch(() => null))
      return ((snap?.data()?.settings as UserSettings | undefined) ?? {})
    },
    watchSettings(onChange: (s: UserSettings) => void) {
      return onSnapshot(
        userRef,
        { includeMetadataChanges: false },
        (snap) => onChange((snap.data()?.settings as UserSettings | undefined) ?? {}),
        reportWriteError,
      )
    },
    saveSettings(changes: Partial<UserSettings>) {
      // mergeFields: cada chave de topo é substituída inteira (igual à memória); as demais ficam.
      const keys = Object.keys(changes) as (keyof UserSettings)[]
      const p = setDoc(userRef, { settings: changes }, { mergeFields: keys.map((k) => `settings.${k}`) })
      track(p)
      p.catch(reportWriteError)
    },
  }
  return store
}

