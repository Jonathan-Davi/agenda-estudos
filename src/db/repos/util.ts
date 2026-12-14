import { store, type TableName } from '../store'

/** Limite de valores do filtro `in` no Firestore. */
const IN_LIMIT = 30

/** Linhas cujo `field` está entre `values`, em várias consultas quando passa do limite do `in`. */
export async function listIn<T>(table: TableName, field: string, values: string[]): Promise<T[]> {
  const chunks: string[][] = []
  for (let i = 0; i < values.length; i += IN_LIMIT) chunks.push(values.slice(i, i + IN_LIMIT))
  const parts = await Promise.all(chunks.map((c) => store().list<T>(table, [[field, 'in', c]])))
  return parts.flat()
}

let queue: Promise<unknown> = Promise.resolve()

/**
 * Roda ler-e-gravar em fila. Sem transações, dois toques seguidos leriam o mesmo valor antigo;
 * em fila, o segundo já enxerga a gravação local do primeiro.
 */
export function serialized<T>(fn: () => Promise<T>): Promise<T> {
  const run = queue.then(fn, fn)
  queue = run.catch(() => undefined)
  return run
}
