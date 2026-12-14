import { afterAll, beforeAll } from 'vitest'
import { deleteApp, initializeApp, type FirebaseApp } from 'firebase/app'
import { connectFirestoreEmulator, initializeFirestore, type Firestore } from 'firebase/firestore'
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
  db = initializeFirestore(app, { ignoreUndefinedProperties: true })
  connectFirestoreEmulator(db, '127.0.0.1', 8080)
})
afterAll(async () => {
  await deleteApp(app)
  await env.cleanup()
})

runStoreContract('firestore', async () => {
  await env.clearFirestore()
  return createFirestoreStore(db, 'u1')
})
