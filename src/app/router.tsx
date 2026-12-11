import { createBrowserRouter } from 'react-router'
import { AppLayout } from './AppLayout'
import { TodayPage } from '@/features/today/TodayPage'
import { SchedulePage } from '@/features/schedule/SchedulePage'
import { SubjectsPage } from '@/features/subjects/SubjectsPage'
import { TimerPage } from '@/features/timer/TimerPage'
import { StatsPage } from '@/features/stats/StatsPage'
import { SettingsPage } from '@/features/settings/SettingsPage'

export const router = createBrowserRouter([
  {
    element: <AppLayout />,
    children: [
      { index: true, element: <TodayPage /> },
      { path: 'agenda', element: <SchedulePage /> },
      { path: 'materias', element: <SubjectsPage /> },
      { path: 'timer', element: <TimerPage /> },
      { path: 'stats', element: <StatsPage /> },
      { path: 'ajustes', element: <SettingsPage /> },
    ],
  },
])
