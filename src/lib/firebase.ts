import { initializeApp } from 'firebase/app'
import { connectAuthEmulator, getAuth } from 'firebase/auth'
import {
  clearIndexedDbPersistence,
  connectFirestoreEmulator,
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

// Só para testar localmente com os emuladores (npm run emulators); nunca num build de produção.
const useEmulator = import.meta.env.DEV && import.meta.env.VITE_FIREBASE_EMULATOR === 'true'

export const auth = getAuth(firebaseApp)
if (useEmulator) connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })

let db: Firestore | null = null

/** Inicializa o Firestore sob demanda (nunca na importação), uma única vez. */
export function getDb(): Firestore {
  if (!db) {
    db = initializeFirestore(firebaseApp, {
      localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
      ignoreUndefinedProperties: true,
    })
    // A instância é recriada após resetDb, então conecta a cada criação.
    if (useEmulator) connectFirestoreEmulator(db, '127.0.0.1', 8080)
  }
  return db
}

const CLEAR_FLAG = 'agenda:limpar-cache'

/** Marca que o cache do Firestore não pôde ser apagado ao sair (ex.: outra aba aberta). */
export function flagCacheClear(): void {
  localStorage.setItem(CLEAR_FLAG, '1')
}

/**
 * Se a saída anterior não conseguiu apagar o cache, tenta agora, antes de o app usar o Firestore.
 * Assíncrono de propósito: getDb() continua síncrono. Devolve false se ainda não deu.
 */
export function finishPendingCacheClear(): Promise<boolean> {
  // Uma única execução por carregamento (o StrictMode roda o efeito duas vezes em dev).
  pendingClear ??= doPendingClear()
  return pendingClear
}

let pendingClear: Promise<boolean> | null = null

async function doPendingClear(): Promise<boolean> {
  try {
    if (!localStorage.getItem(CLEAR_FLAG)) return true
    const old = getDb()
    db = null
    await terminate(old)
    await clearIndexedDbPersistence(old)
    localStorage.removeItem(CLEAR_FLAG)
    return true
  } catch (e) {
    console.error(e)
    return false
  }
}

/** Encerra o Firestore e apaga o cache local (ao trocar de conta). A próxima getDb() recria. */
export async function resetDb(): Promise<void> {
  if (!db) return
  const old = db
  db = null
  await terminate(old)
  await clearIndexedDbPersistence(old)
}
