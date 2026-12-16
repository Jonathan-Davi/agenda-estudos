import { createBrowserRouter } from 'react-router'
import { AppLayout } from './AppLayout'
import { AppError } from './AppError'
import { TodayPage } from '@/features/today/TodayPage'
import { SchedulePage } from '@/features/schedule/SchedulePage'
import { SubjectsPage } from '@/features/subjects/SubjectsPage'
import { SubjectDetailPage } from '@/features/subjects/SubjectDetailPage'
import { TimerPage } from '@/features/timer/TimerPage'
import { StatsPage } from '@/features/stats/StatsPage'
import { SettingsPage } from '@/features/settings/SettingsPage'
import { StudyPage } from '@/features/flashcards/StudyPage'
import { SolvePage } from '@/features/questions/SolvePage'
import { AssistantPage } from '@/features/assistant/AssistantPage'

export const router = createBrowserRouter([
  {
    element: <AppLayout />,
    errorElement: <AppError />,
    children: [
      { index: true, element: <TodayPage /> },
      { path: 'agenda', element: <SchedulePage /> },
      { path: 'materias', element: <SubjectsPage /> },
      { path: 'materias/:id', element: <SubjectDetailPage /> },
      { path: 'materias/:id/questoes', element: <SolvePage /> },
      { path: 'timer', element: <TimerPage /> },
      { path: 'stats', element: <StatsPage /> },
      { path: 'ajustes', element: <SettingsPage /> },
      { path: 'cartoes', element: <StudyPage /> },
      { path: 'assistente', element: <AssistantPage /> },
    ],
  },
])
