import { signOut } from 'firebase/auth'
import { waitForPendingWrites } from 'firebase/firestore'
import { auth, flagCacheClear, getDb, resetDb } from '@/lib/firebase'
import { setStore } from '@/db/store'
import { useTimerStore } from '@/stores/timerStore'

const PENDING_WRITES_TIMEOUT_MS = 5000

/**
 * Sai da conta só se tudo já subiu para a nuvem. Offline, ou se a espera estourar,
 * devolve 'pending-writes' sem sair: sair apaga o cache local e perderia o que não subiu.
 */
export async function signOutAndClear(): Promise<'ok' | 'pending-writes'> {
  if (!navigator.onLine) return 'pending-writes'
  const synced = await Promise.race([
    waitForPendingWrites(getDb()).then(() => true, () => false),
    new Promise<boolean>((resolve) => setTimeout(() => resolve(false), PENDING_WRITES_TIMEOUT_MS)),
  ])
  if (!synced) return 'pending-writes'
  await forceSignOut()
  return 'ok'
}

/** Sai de qualquer jeito e limpa tudo do aparelho (cache do Firestore e timer em andamento). */
export async function forceSignOut(): Promise<void> {
  try {
    await signOut(auth)
    useTimerStore.getState().clearForSignOut()
    setStore(null)
    await resetDb()
  } catch (e) {
    // Com outra aba aberta o Firestore não deixa apagar o cache: tenta de novo no próximo carregamento.
    console.error(e)
    flagCacheClear()
  } finally {
    location.assign('/')
  }
}
