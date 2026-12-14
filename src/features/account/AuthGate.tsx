import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { onAuthStateChanged, type User } from 'firebase/auth'
import { AppIcon } from '@/components/ui/AppIcon'
import { backfillReviews } from '@/db/repos'
import { setStore } from '@/db/store'
import { createFirestoreStore } from '@/db/store/firestoreStore'
import { auth, finishPendingCacheClear, getDb } from '@/lib/firebase'
import { LoginPage } from './LoginPage'

const UserContext = createContext<User | null>(null)

/** Usuário logado. Só vale dentro do AuthGate (que só renderiza os filhos com usuário). */
export function useCurrentUser(): User {
  const user = useContext(UserContext)
  if (!user) throw new Error('useCurrentUser fora do AuthGate')
  return user
}

/** Dono do ciclo de vida do store: login liga o Firestore do usuário, logout desliga. */
export function AuthGate({ children }: { children: ReactNode }) {
  // undefined = ainda não sabemos; null = sem usuário.
  const [user, setUser] = useState<User | null | undefined>(undefined)
  const backfilledUid = useRef<string | null>(null)

  useEffect(
    () =>
      onAuthStateChanged(auth, async (u) => {
        // O store precisa estar pronto antes de os filhos renderizarem.
        if (u) {
          // Termina a limpeza de cache que uma saída anterior não conseguiu fazer.
          await finishPendingCacheClear()
          setStore(createFirestoreStore(getDb(), u.uid))
          if (backfilledUid.current !== u.uid) {
            backfilledUid.current = u.uid
            // Tópicos concluídos antes da revisão espaçada (ou vindos de backup antigo) ganham suas revisões.
            backfillReviews().catch((e) => console.error('Não foi possível criar as revisões antigas', e))
          }
        } else {
          setStore(null)
          backfilledUid.current = null
        }
        setUser(u)
      }),
    [],
  )

  if (user === undefined) {
    return (
      <div role="status" className="flex min-h-dvh flex-col items-center justify-center gap-3 text-sm text-muted">
        <AppIcon size={40} className="animate-pulse" />
        Carregando…
      </div>
    )
  }
  if (!user) return <LoginPage />

  // A migração dos dados antigos (Task 7) envolve os filhos aqui.
  return <UserContext.Provider value={user}>{children}</UserContext.Provider>
}
