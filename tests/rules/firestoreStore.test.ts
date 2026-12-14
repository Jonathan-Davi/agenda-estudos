import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { deleteApp, initializeApp, type FirebaseApp } from 'firebase/app'
import {
  connectFirestoreEmulator, disableNetwork, enableNetwork, initializeFirestore, memoryLocalCache,
  memoryLruGarbageCollector, waitForPendingWrites, type Firestore,
} from 'firebase/firestore'
import { initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing'
import { createFirestoreStore } from '@/db/store/firestoreStore'
import { runStoreContract } from '@/db/store/contract'

// As regras têm teste próprio (firestore.rules.test.ts); aqui o foco é o comportamento do store,
// então o emulador roda com regras abertas e um cliente com as mesmas opções de produção.
let env: RulesTestEnvironment
let app: FirebaseApp
let db: Firestore

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-agenda-estudos',
    firestore: { rules: 'rules_version = "2"; service cloud.firestore { match /{d=**} { allow read, write: if true; } }' },
  })
  app = initializeApp({ projectId: 'demo-agenda-estudos' }, 'store-test')
  db = initializeFirestore(app, {
    // LRU: o cache não descarta documentos já confirmados, como o cache persistente de produção.
    localCache: memoryLocalCache({ garbageCollector: memoryLruGarbageCollector() }),
    ignoreUndefinedProperties: true,
  })
  connectFirestoreEmulator(db, '127.0.0.1', 8080)
})
afterAll(async () => {
  await deleteApp(app)
  await env.cleanup()
})

runStoreContract('firestore', async () => {
  await env.clearFirestore()
  return createFirestoreStore(db, 'u1')
}, () => waitForPendingWrites(db))

describe('leituras offline', () => {
  it('get/list/getSettings resolvem rápido a partir do cache com a rede desligada', async () => {
    await env.clearFirestore()
    const s = createFirestoreStore(db, 'u2')
    s.write([{ type: 'set', table: 'tracks', value: { id: 'a' } }])
    s.saveSettings({ timer: { focusMinutes: 1, breakMinutes: 1, longBreakMinutes: 1, longBreakEvery: 1 } })
    await waitForPendingWrites(db)
    s.watch('tracks', [], () => {}) // mantém o documento no cache
    await s.list('tracks')
    await disableNetwork(db)
    try {
      const t0 = Date.now()
      expect(await s.get('tracks', 'a')).toEqual({ id: 'a' })
      expect(await s.get('tracks', 'nada')).toBeUndefined()
      expect(await s.list('tracks')).toEqual([{ id: 'a' }])
      expect((await s.getSettings()).timer?.focusMinutes).toBe(1)
      expect(Date.now() - t0).toBeLessThan(1500)
    } finally {
      await enableNetwork(db)
    }
  })
})
