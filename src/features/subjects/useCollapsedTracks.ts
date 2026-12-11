import { useCallback, useState } from 'react'

const KEY = 'agenda-estudos:trilhas-recolhidas'

function load(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []
  } catch {
    return []
  }
}

/** Trilhas recolhidas na tela Matérias. Fica salvo no aparelho, então a tela abre do jeito que você deixou. */
export function useCollapsedTracks() {
  const [collapsed, setCollapsed] = useState(load)

  const save = useCallback((ids: string[]) => {
    setCollapsed(ids)
    localStorage.setItem(KEY, JSON.stringify(ids))
  }, [])

  const toggle = (id: string) => save(collapsed.includes(id) ? collapsed.filter((x) => x !== id) : [...collapsed, id])

  return { isCollapsed: (id: string) => collapsed.includes(id), toggle, setAll: save }
}
