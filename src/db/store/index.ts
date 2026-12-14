import type { DataStore } from './types'

let current: DataStore | null = null

export function setStore(s: DataStore | null): void {
  current = s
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
