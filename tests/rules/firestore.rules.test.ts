import { readFileSync } from 'node:fs'
import { afterAll, beforeAll, describe, it } from 'vitest'
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing'
import { deleteDoc, doc, getDoc, setDoc, updateDoc } from 'firebase/firestore'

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

  it('outro usuário não atualiza nem apaga users/{uid}/subjects/x', async () => {
    await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), 'users/ana/subjects/x'), { id: 'x' }))
    const db = env.authenticatedContext('bia').firestore()
    await assertFails(updateDoc(doc(db, 'users/ana/subjects/x'), { id: 'y' }))
    await assertFails(deleteDoc(doc(db, 'users/ana/subjects/x')))
  })

  it('outro usuário não lê o documento users/{uid} nem users/{uid}/topics/y', async () => {
    const db = env.authenticatedContext('bia').firestore()
    await assertFails(getDoc(doc(db, 'users/ana')))
    await assertFails(getDoc(doc(db, 'users/ana/topics/y')))
  })

  it('dono grava e lê caminho aninhado users/{uid}/topics/y', async () => {
    const db = env.authenticatedContext('ana').firestore()
    await assertSucceeds(setDoc(doc(db, 'users/ana/topics/y'), { id: 'y' }))
    await assertSucceeds(getDoc(doc(db, 'users/ana/topics/y')))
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
