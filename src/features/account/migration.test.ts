import 'fake-indexeddb/auto' // só a migração lê o Dexie antigo
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Dexie } from 'dexie'
import type { Backup } from '@/db/backup'
import { deleteLegacyDb, legacyDb, readLegacyBackup } from '@/db/legacy/dexie'
import { store } from '@/db/store'
import type { Subject, Track } from '@/db/types'
import { MIGRATION_KEY, discardLegacy, migrateToAccount, migrationRecord, shouldOfferMigration } from './migration'

const track: Track = { id: 't1', name: 'Faculdade', type: 'faculdade', color: '#fff' }
const subjects: Subject[] = ['s1', 's2', 's3'].map((id) => ({
  id,
  trackId: 't1',
  name: `Matéria ${id}`,
  color: '#fff',
  weeklyGoalMinutes: 0,
  archived: false,
}))

const backupCom3Materias: Backup = {
  app: 'agenda-estudos',
  version: 1,
  exportedAt: '2026-12-01T00:00:00.000Z',
  tables: {
    tracks: [track],
    subjects,
    topics: [],
    deadlines: [],
    blocks: [],
    sessions: [],
    questionLogs: [],
    reviews: [],
    flashcards: [],
  } as unknown as Backup['tables'],
}

const exists = () => Dexie.exists('agenda-estudos')

async function seedLegacy() {
  await legacyDb.tracks.add(track)
  await legacyDb.subjects.bulkAdd(subjects)
}

beforeEach(() => {
  // Ambiente node: localStorage em memória.
  const data = new Map<string, string>()
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, String(v)),
    removeItem: (k: string) => void data.delete(k),
  })
})

afterEach(async () => {
  vi.unstubAllGlobals()
  await deleteLegacyDb()
})

describe('shouldOfferMigration', () => {
  it('oferece só sem registro, com dados antigos e conta vazia', () => {
    expect(shouldOfferMigration(null, backupCom3Materias, true)).toBe('offer')
    expect(shouldOfferMigration(null, backupCom3Materias, false)).toBe('account-has-data')
    // Outra conta no mesmo aparelho não recebe a oferta.
    expect(shouldOfferMigration({ status: 'migrated', uid: 'u1' }, backupCom3Materias, true)).toBe('none')
    expect(shouldOfferMigration({ status: 'discarded' }, backupCom3Materias, true)).toBe('none')
    expect(shouldOfferMigration(null, null, true)).toBe('none')
  })
})

describe('migrationRecord', () => {
  it('lê o registro e ignora valor inválido', () => {
    expect(migrationRecord()).toBeNull()
    localStorage.setItem(MIGRATION_KEY, 'lixo')
    expect(migrationRecord()).toBeNull()
    localStorage.setItem(MIGRATION_KEY, JSON.stringify({ status: 'migrated', uid: 'u1' }))
    expect(migrationRecord()).toEqual({ status: 'migrated', uid: 'u1' })
  })
})

describe('readLegacyBackup', () => {
  it('devolve null sem criar o banco quando ele não existe', async () => {
    expect(await exists()).toBe(false)
    expect(await readLegacyBackup()).toBeNull()
    expect(await exists()).toBe(false)
  })

  it('lê os dados antigos no formato de backup', async () => {
    await seedLegacy()
    const b = await readLegacyBackup()
    expect(b?.tables.tracks).toEqual([track])
    expect(b?.tables.subjects).toHaveLength(3)
    expect(b?.tables.flashcards).toEqual([])
  })
})

describe('migrateToAccount', () => {
  it('grava tudo na conta, confirma no servidor e só então apaga o Dexie', async () => {
    await seedLegacy()
    const legacy = (await readLegacyBackup())!
    const confirmServer = vi.fn(async () => {
      // Na hora da confirmação o Dexie ainda existe e a chave ainda não foi gravada.
      expect(await exists()).toBe(true)
      expect(localStorage.getItem(MIGRATION_KEY)).toBeNull()
    })

    await migrateToAccount(legacy, 'u1', confirmServer)

    expect(confirmServer).toHaveBeenCalledOnce()
    expect(await store().list('subjects')).toHaveLength(3)
    expect(await store().get('tracks', 't1')).toEqual(track)
    expect((await store().getSettings()).migratedFromDeviceAt).toEqual(expect.any(String))
    expect(migrationRecord()).toEqual({ status: 'migrated', uid: 'u1' })
    expect(await exists()).toBe(false)
  })

  it('se o servidor não confirmar, mantém o Dexie e não grava a chave', async () => {
    await seedLegacy()
    const legacy = (await readLegacyBackup())!

    await expect(migrateToAccount(legacy, 'u1', () => Promise.reject(new Error('offline')))).rejects.toThrow('offline')

    expect(migrationRecord()).toBeNull()
    expect(await exists()).toBe(true)
    expect(await legacyDb.subjects.count()).toBe(3)
  })
})

describe('migrateToAccount: falha ao apagar o Dexie', () => {
  it('não rejeita depois de gravar o registro (os dados já foram enviados)', async () => {
    await seedLegacy()
    const legacy = (await readLegacyBackup())!
    const del = vi.spyOn(legacyDb, 'delete').mockRejectedValueOnce(new Error('bloqueado'))
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})

    await expect(migrateToAccount(legacy, 'u1', async () => {})).resolves.toBeUndefined()

    expect(migrationRecord()).toEqual({ status: 'migrated', uid: 'u1' })
    expect(log).toHaveBeenCalled()
    del.mockRestore()
    log.mockRestore()
  })
})

describe('discardLegacy', () => {
  it('grava discarded e apaga o Dexie', async () => {
    await seedLegacy()
    await discardLegacy()
    expect(migrationRecord()).toEqual({ status: 'discarded' })
    expect(await exists()).toBe(false)
  })
})
