import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { DEFAULT_REMINDER_SETTINGS, pruneSent, type ReminderSettings } from '@/features/reminders/reminders'

interface ReminderStore {
  settings: ReminderSettings
  /** Chaves dos avisos já enviados hoje (para não repetir). */
  sent: string[]
  setSettings: (changes: Partial<ReminderSettings>) => void
  markSent: (keys: string[], todayISO: string) => void
}

export const useReminderStore = create<ReminderStore>()(
  persist(
    (set) => ({
      settings: DEFAULT_REMINDER_SETTINGS,
      sent: [],
      setSettings: (changes) => set((s) => ({ settings: { ...s.settings, ...changes } })),
      markSent: (keys, todayISO) => set((s) => ({ sent: pruneSent([...s.sent, ...keys], todayISO) })),
    }),
    {
      name: 'agenda-estudos:lembretes',
      // Campos novos das configurações recebem o valor padrão.
      merge: (persisted, current) => {
        const p = persisted as Partial<ReminderStore> | undefined
        return { ...current, ...p, settings: { ...DEFAULT_REMINDER_SETTINGS, ...p?.settings } }
      },
    },
  ),
)
