import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from 'react-router'
import { router } from '@/app/router'
import { requestPersistentStorage } from '@/db/persist'
import { AuthGate } from '@/features/account/AuthGate'
import './index.css'

requestPersistentStorage()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AuthGate>
      <RouterProvider router={router} />
    </AuthGate>
  </StrictMode>,
)
