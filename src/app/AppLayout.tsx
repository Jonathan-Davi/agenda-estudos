import { NavLink, Outlet } from 'react-router'
import { BookOpen, CalendarDays, ChartColumn, House, Timer, type LucideIcon } from 'lucide-react'
import { UpdatePrompt } from './UpdatePrompt'
import { ErrorBanner } from './ErrorBanner'
import { TimerWatcher } from '@/features/timer/TimerWatcher'
import { ReminderWatcher } from '@/features/reminders/ReminderWatcher'

const NAV: { to: string; label: string; icon: LucideIcon }[] = [
  { to: '/', label: 'Hoje', icon: House },
  { to: '/agenda', label: 'Agenda', icon: CalendarDays },
  { to: '/materias', label: 'Matérias', icon: BookOpen },
  { to: '/timer', label: 'Timer', icon: Timer },
  { to: '/stats', label: 'Stats', icon: ChartColumn },
]

export function AppLayout() {
  return (
    <div className="min-h-dvh md:flex">
      <nav
        aria-label="Navegação principal"
        className="fixed inset-x-0 bottom-0 z-10 grid grid-cols-5 border-t border-border bg-nav px-2 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:sticky md:top-0 md:flex md:h-dvh md:w-56 md:flex-col md:gap-1 md:border-t-0 md:border-r md:p-4"
      >
        <span className="mb-6 hidden px-3 font-display text-lg font-bold md:block">Agenda de Estudos</span>
        {NAV.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            className={({ isActive }) =>
              `flex min-h-11 flex-col items-center justify-center gap-1 rounded-xl text-[11px] md:flex-row md:justify-start md:gap-3 md:px-3 md:text-sm ${
                isActive ? 'font-semibold text-text md:bg-surface' : 'text-muted hover:text-text'
              }`
            }
          >
            <Icon size={22} strokeWidth={2} aria-hidden="true" />
            {label}
          </NavLink>
        ))}
      </nav>

      <main className="mx-auto w-full max-w-2xl px-5 pt-7 pb-28 md:pb-10">
        <Outlet />
      </main>

      <UpdatePrompt />
      <ErrorBanner />
      <TimerWatcher />
      <ReminderWatcher />
    </div>
  )
}
