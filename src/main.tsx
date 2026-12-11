import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from 'react-router'
import { router } from '@/app/router'
import { requestPersistentStorage } from '@/db/persist'
import { backfillReviews } from '@/db/repos'
import './index.css'

requestPersistentStorage()
// Tópicos concluídos antes da revisão espaçada (ou vindos de backup antigo) ganham suas revisões.
backfillReviews().catch((e) => console.error('Não foi possível criar as revisões antigas', e))

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
)
