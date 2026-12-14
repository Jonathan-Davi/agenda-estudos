import { readFileSync } from 'node:fs'
import { afterAll, beforeAll, describe, it } from 'vitest'
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing'
import { doc, getDoc, setDoc } from 'firebase/firestore'

let env: RulesTestEnvironment

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-agenda-estudos',
    firestore: { rules: readFileSync('firestore.rules', 'utf8') },
  })
})
afterAll(() => env.cleanup())

describe('regras do Firestore', () => {
  it('dono lê e grava users/{uid}/subjects/x', async () => {
    const db = env.authenticatedContext('ana').firestore()
    await assertSucceeds(setDoc(doc(db, 'users/ana/subjects/x'), { id: 'x' }))
    await assertSucceeds(getDoc(doc(db, 'users/ana/subjects/x')))
    await assertSucceeds(setDoc(doc(db, 'users/ana'), { settings: {} }))
  })

  it('outro usuário não lê nem grava users/{uid}/...', async () => {
    const db = env.authenticatedContext('bia').firestore()
    await assertFails(getDoc(doc(db, 'users/ana/subjects/x')))
    await assertFails(setDoc(doc(db, 'users/ana/subjects/x'), { id: 'x' }))
  })

  it('sem login não lê nada', async () => {
    const db = env.unauthenticatedContext().firestore()
    await assertFails(getDoc(doc(db, 'users/ana/subjects/x')))
    await assertFails(getDoc(doc(db, 'users/ana')))
  })

  it('nada fora de users/ é permitido', async () => {
    const db = env.authenticatedContext('ana').firestore()
    await assertFails(getDoc(doc(db, 'qualquer/doc')))
    await assertFails(setDoc(doc(db, 'qualquer/doc'), { a: 1 }))
  })
})
