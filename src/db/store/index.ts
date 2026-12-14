import type { DataStore } from './types'

let current: DataStore | null = null
const listeners = new Set<() => void>()

export function setStore(s: DataStore | null): void {
  if (s === current) return
  current = s
  for (const l of [...listeners]) l()
}

/** Avisa quando o store ativo troca (login/logout). Devolve a função de cancelar. */
export function onStoreChange(cb: () => void): () => void {
  listeners.add(cb)
  return () => {
    listeners.delete(cb)
  }
}

/** Store do usuário logado, ou null (nunca lança). */
export function currentStore(): DataStore | null {
  return current
}

export function store(): DataStore {
  if (!current) throw new Error('Sem usuário logado')
  return current
}

export * from './types'
