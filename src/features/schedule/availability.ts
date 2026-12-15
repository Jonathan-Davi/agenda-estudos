import { useEffect, useState, useSyncExternalStore } from 'react'
import { currentStore, onStoreChange } from '@/db/store'

/** Faixa de horário, 'HH:mm' com zero à esquerda. */
export type TimeRange = { start: string; end: string }
export type DayKey = '0' | '1' | '2' | '3' | '4' | '5' | '6'
/** Horários livres de cada dia da semana; '0' é segunda e '6' é domingo. */
export type Availability = Record<DayKey, TimeRange[]>

export const DAY_KEYS: DayKey[] = ['0', '1', '2', '3', '4', '5', '6']

export const EMPTY_AVAILABILITY: Availability = { '0': [], '1': [], '2': [], '3': [], '4': [], '5': [], '6': [] }

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/

function isRange(r: unknown): r is TimeRange {
  if (!r || typeof r !== 'object') return false
  const { start, end } = r as Record<string, unknown>
  return typeof start === 'string' && typeof end === 'string' && TIME.test(start) && TIME.test(end) && start < end
}

/** Limpa o que vem da nuvem ou da tela: tira faixas inválidas, ordena e junta as que se encostam. */
export function sanitizeAvailability(raw: unknown): Availability {
  const src = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  const out = { ...EMPTY_AVAILABILITY }
  for (const key of DAY_KEYS) {
    const list = Array.isArray(src[key]) ? (src[key] as unknown[]).filter(isRange) : []
    const sorted = list.map((r) => ({ start: r.start, end: r.end })).sort((a, b) => a.start.localeCompare(b.start))
    const merged: TimeRange[] = []
    for (const r of sorted) {
      const last = merged[merged.length - 1]
      if (last && r.start <= last.end) {
        if (r.end > last.end) last.end = r.end
      } else merged.push(r)
    }
    out[key] = merged
  }
  return out
}

const STEPS = Array.from({ length: 96 }, (_, i) => {
  const m = i * 15
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
})

/** Horários da lista de escolha, de 15 em 15 minutos; um horário salvo fora da lista entra no lugar certo. */
export function timeOptions(current?: string): string[] {
  if (!current || !TIME.test(current) || STEPS.includes(current)) return STEPS
  return [...STEPS, current].sort()
}

/** Mensagem para mostrar sob uma faixa da tela de Ajustes; `null` se a faixa está certa. */
export function rangeError(r: TimeRange): string | null {
  if (!TIME.test(r.start) || !TIME.test(r.end)) return 'Preencha o início e o fim.'
  if (r.end <= r.start) return 'O fim precisa ser depois do início.'
  return null
}

export function hasAvailability(a: Availability): boolean {
  return DAY_KEYS.some((k) => a[k].length > 0)
}

export function saveAvailability(a: Availability): void {
  currentStore()?.saveSettings({ availability: sanitizeAvailability(a) })
}

/** Horários livres da conta, sempre atualizados; `undefined` enquanto carrega ou sem usuário. */
export function useAvailability(): Availability | undefined {
  const db = useSyncExternalStore(onStoreChange, currentStore)
  const [state, setState] = useState<{ db: typeof db; value: Availability } | null>(null)
  useEffect(() => {
    if (!db) return
    return db.watchSettings((s) => setState({ db, value: sanitizeAvailability(s.availability) }))
  }, [db])
  return state && state.db === db ? state.value : undefined
}
