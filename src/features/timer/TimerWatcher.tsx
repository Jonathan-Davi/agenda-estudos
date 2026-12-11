import { useEffect } from 'react'
import { useTimerStore } from '@/stores/timerStore'
import { displayMs, formatClock, isRunning } from './timerMachine'

const BASE_TITLE = 'Agenda de Estudos'

/**
 * Fica montado no layout, em todas as telas: encerra fases do pomodoro na hora certa
 * (mesmo fora da tela do Timer) e mostra o tempo no título da aba.
 */
export function TimerWatcher() {
  useEffect(() => {
    const check = () => {
      const store = useTimerStore.getState()
      store.tick()
      const { timer, settings } = useTimerStore.getState()
      document.title = isRunning(timer)
        ? `${formatClock(displayMs(timer, Date.now(), settings), timer.mode === 'pomodoro')} · ${timer.phase === 'focus' ? 'Foco' : 'Pausa'}`
        : BASE_TITLE
    }
    check()
    const id = setInterval(check, 1000)
    document.addEventListener('visibilitychange', check)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', check)
      document.title = BASE_TITLE
    }
  }, [])
  return null
}
