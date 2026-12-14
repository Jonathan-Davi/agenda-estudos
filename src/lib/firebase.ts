import { initializeApp } from 'firebase/app'
import { getAuth } from 'firebase/auth'
import {
  clearIndexedDbPersistence,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  terminate,
  type Firestore,
} from 'firebase/firestore'

export const firebaseApp = initializeApp({
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
})

export const auth = getAuth(firebaseApp)

let db: Firestore | null = null

/** Inicializa o Firestore sob demanda (nunca na importação), uma única vez. */
export function getDb(): Firestore {
  db ??= initializeFirestore(firebaseApp, {
    localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
    ignoreUndefinedProperties: true,
  })
  return db
}

/** Encerra o Firestore e apaga o cache local (ao trocar de conta). A próxima getDb() recria. */
export async function resetDb(): Promise<void> {
  if (!db) return
  const old = db
  db = null
  await terminate(old)
  await clearIndexedDbPersistence(old)
}
