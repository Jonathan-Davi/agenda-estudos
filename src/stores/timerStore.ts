import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { saveSession } from '@/db/repos'
import { currentStore } from '@/db/store'
import {
  DEFAULT_SETTINGS,
  finish,
  initialTimerState,
  pause,
  reset,
  setMode,
  skip,
  start,
  tick,
  type TimerMode,
  type TimerSettings,
  type TimerState,
  type Transition,
} from '@/features/timer/timerMachine'
import { notifyPhaseEnd } from '@/features/timer/alerts'

interface TimerStore {
  timer: TimerState
  settings: TimerSettings
  subjectId: string | null
  topicId: string | null
  setSubject: (subjectId: string | null) => void
  setTopic: (topicId: string | null) => void
  setMode: (mode: TimerMode) => void
  setSettings: (patch: Partial<TimerSettings>) => void
  start: () => void
  pause: () => void
  skip: () => Promise<void>
  finish: () => Promise<void>
  reset: () => void
  clearForSignOut: () => void
  tick: () => Promise<void>
}

/**
 * Estado do timer, salvo no localStorage: continua contando ao trocar de tela, recarregar ou fechar o app.
 * As regras ficam em timerMachine.ts; aqui só se aplica a transição e se salva a sessão produzida.
 */
export const useTimerStore = create<TimerStore>()(
  persist(
    (set, get) => {
      async function apply(t: Transition) {
        const { subjectId, topicId } = get()
        set({ timer: t.state })
        if (t.phaseEnded) notifyPhaseEnd(t.phaseEnded)
        // A matéria pode ter sido apagada com o timer rodando; nesse caso não há onde salvar.
        const db = currentStore()
        if (t.finished && subjectId && db && (await db.get('subjects', subjectId))) {
          await saveSession(
            { subjectId, topicId: topicId ?? undefined, ...t.finished },
            `timer-${t.finished.startedAt}`,
          )
        }
      }

      return {
        timer: initialTimerState(),
        settings: DEFAULT_SETTINGS,
        subjectId: null,
        topicId: null,
        setSubject: (subjectId) => set({ subjectId, topicId: null }),
        setTopic: (topicId) => set({ topicId }),
        setMode: (mode) => set({ timer: setMode(get().timer, mode) }),
        setSettings: (patch) => set({ settings: { ...get().settings, ...patch } }),
        start: () => set({ timer: start(get().timer, Date.now()) }),
        pause: () => set({ timer: pause(get().timer, Date.now()) }),
        skip: () => apply(skip(get().timer, Date.now(), get().settings)),
        finish: () => apply(finish(get().timer, Date.now())),
        reset: () => set({ timer: reset(get().timer) }),
        // Ao sair da conta, nada da pessoa anterior (ciclos, matéria) pode sobrar para a próxima.
        clearForSignOut: () => set({ timer: initialTimerState(), subjectId: null, topicId: null }),
        tick: async () => {
          const t = tick(get().timer, Date.now(), get().settings)
          if (t.state !== get().timer) await apply(t)
        },
      }
    },
    {
      name: 'agenda-estudos:timer',
      version: 1,
      partialize: ({ timer, settings, subjectId, topicId }) => ({ timer, settings, subjectId, topicId }),
    },
  ),
)
