import { currentStore } from '@/db/store'
import type { TimerSettings } from '@/features/timer/timerMachine'
import { useTimerStore } from '@/stores/timerStore'

const FIELDS = ['focusMinutes', 'breakMinutes', 'longBreakMinutes', 'longBreakEvery'] as const

function isValid(t: unknown): t is TimerSettings {
  if (!t || typeof t !== 'object') return false
  return FIELDS.every((k) => {
    const v = (t as Record<string, unknown>)[k]
    return typeof v === 'number' && Number.isFinite(v) && v > 0
  })
}

/**
 * Traz os tempos do Pomodoro da conta para o timer. Sem valor salvo (ou inválido) não faz nada:
 * nunca troca os tempos locais por padrões nem envia nada sozinho. Devolve a função que para de ouvir.
 */
export function syncTimerSettings(): () => void {
  const db = currentStore()
  if (!db) return () => {}
  return db.watchSettings((s) => {
    if (isValid(s.timer)) useTimerStore.getState().applyRemoteSettings(s.timer)
  })
}
