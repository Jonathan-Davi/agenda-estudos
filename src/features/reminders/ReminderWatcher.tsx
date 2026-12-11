import { useEffect, useRef } from 'react'
import { addDays } from 'date-fns'
import { useBlocks, useDeadlines, useDueFlashcards, useDueReviews, useSubjects, useTopicsByIds } from '@/db/hooks'
import { toISODate } from '@/lib/dates'
import { useNow } from '@/lib/useNow'
import { useReminderStore } from '@/stores/reminderStore'
import { dueReminders, type ReminderInput } from './reminders'
import { showNotification } from './notify'

/** De quanto em quanto tempo confere se há aviso para mandar. */
const CHECK_MS = 30_000

/**
 * Fica montado no layout. Enquanto o app está aberto (ou em segundo plano, se o sistema deixar),
 * confere a agenda e manda os lembretes na hora certa.
 */
export function ReminderWatcher() {
  const enabled = useReminderStore((s) => s.settings.enabled)
  return enabled ? <Watcher /> : null
}

function Watcher() {
  const now = useNow(true, CHECK_MS)
  const todayISO = toISODate(new Date(now))
  const tomorrowISO = toISODate(addDays(new Date(now), 1))

  const blocks = useBlocks(todayISO)
  const deadlines = useDeadlines(todayISO, tomorrowISO)
  const reviews = useDueReviews(todayISO)
  const cards = useDueFlashcards(todayISO)
  const subjects = useSubjects({ includeArchived: true })
  const topics = useTopicsByIds((blocks ?? []).flatMap((b) => (b.topicId ? [b.topicId] : [])))

  // Dados mais recentes para o conferidor, que roda fora do ciclo de renderização.
  const data = useRef<Omit<ReminderInput, 'now' | 'settings' | 'sent'> | null>(null)
  data.current =
    blocks && deadlines && reviews && cards && subjects && topics
      ? {
          blocks,
          deadlines: deadlines.filter((d) => !d.done),
          reviewsDue: reviews.length,
          cardsDue: cards.length,
          subjects: new Map(subjects.map((s) => [s.id, s])),
          topics,
        }
      : null

  useEffect(() => {
    const check = () => {
      if (!data.current) return
      const { settings, sent, markSent } = useReminderStore.getState()
      const date = new Date()
      const due = dueReminders({ ...data.current, now: date, settings, sent: new Set(sent) })
      if (due.length === 0) return
      // Marca antes de mostrar: se duas abas conferirem juntas, só uma avisa.
      markSent(
        due.map((r) => r.key),
        toISODate(date),
      )
      for (const r of due) if (r.title) void showNotification(r.title, r.body, { tag: r.key, url: r.url })
    }
    check()
    const id = setInterval(check, CHECK_MS)
    document.addEventListener('visibilitychange', check)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', check)
    }
    // Confere de novo quando os dados mudam (ex.: um bloco novo para daqui a pouco).
  }, [blocks, deadlines, reviews, cards])

  return null
}
