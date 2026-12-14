import 'fake-indexeddb/auto' // só a migração lê o Dexie antigo
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Dexie } from 'dexie'
import type { Backup } from '@/db/backup'
import { deleteLegacyDb, legacyDb, readLegacyBackup } from '@/db/legacy/dexie'
import { setStore, store, type DataStore } from '@/db/store'
import { createMemoryStore } from '@/db/store/memoryStore'
import type { Subject, Track } from '@/db/types'
import { DEFAULT_SETTINGS } from '@/features/timer/timerMachine'
import { useTimerStore } from '@/stores/timerStore'
import {
  MIGRATION_KEY, discardLegacy, migrateToAccount, migrationRecord, recordClosesOffer, shouldOfferMigration,
} from './migration'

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
  useTimerStore.setState({ settings: DEFAULT_SETTINGS })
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
    expect(shouldOfferMigration(null, backupCom3Materias, true, 'u1')).toBe('offer')
    expect(shouldOfferMigration(null, backupCom3Materias, false, 'u1')).toBe('account-has-data')
    // Outra conta no mesmo aparelho não recebe a oferta.
    expect(shouldOfferMigration({ status: 'migrated', uid: 'u1' }, backupCom3Materias, true, 'u2')).toBe('none')
    expect(shouldOfferMigration({ status: 'migrated', uid: 'u1' }, backupCom3Materias, true, 'u1')).toBe('none')
    expect(shouldOfferMigration({ status: 'discarded' }, backupCom3Materias, true, 'u1')).toBe('none')
    expect(shouldOfferMigration(null, null, true, 'u1')).toBe('none')
  })

  it('envio interrompido: retoma para a mesma conta, mesmo com dados nela; outra conta não recebe', () => {
    const sending = { status: 'sending', uid: 'u1' } as const
    expect(shouldOfferMigration(sending, backupCom3Materias, false, 'u1')).toBe('offer')
    expect(shouldOfferMigration(sending, backupCom3Materias, true, 'u1')).toBe('offer')
    expect(shouldOfferMigration(sending, backupCom3Materias, true, 'u2')).toBe('none')
    expect(shouldOfferMigration(sending, null, true, 'u1')).toBe('none')
  })
})

describe('recordClosesOffer', () => {
  it('só o envio interrompido da mesma conta deixa a oferta aberta', () => {
    expect(recordClosesOffer(null, 'u1')).toBe(false)
    expect(recordClosesOffer({ status: 'sending', uid: 'u1' }, 'u1')).toBe(false)
    expect(recordClosesOffer({ status: 'sending', uid: 'u1' }, 'u2')).toBe(true)
    expect(recordClosesOffer({ status: 'migrated', uid: 'u1' }, 'u1')).toBe(true)
    expect(recordClosesOffer({ status: 'discarded' }, 'u1')).toBe(true)
  })
})

describe('migrationRecord', () => {
  it('lê o registro e ignora valor inválido', () => {
    expect(migrationRecord()).toBeNull()
    localStorage.setItem(MIGRATION_KEY, 'lixo')
    expect(migrationRecord()).toBeNull()
    localStorage.setItem(MIGRATION_KEY, JSON.stringify({ status: 'migrated', uid: 'u1' }))
    expect(migrationRecord()).toEqual({ status: 'migrated', uid: 'u1' })
    localStorage.setItem(MIGRATION_KEY, JSON.stringify({ status: 'sending', uid: 'u1' }))
    expect(migrationRecord()).toEqual({ status: 'sending', uid: 'u1' })
    localStorage.setItem(MIGRATION_KEY, JSON.stringify({ status: 'sending' }))
    expect(migrationRecord()).toBeNull()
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

/** Store em memória cujas gravações só são aplicadas depois (como o Firestore), e o flush espera. */
function delayedStore(): DataStore & { inner: DataStore } {
  const inner = createMemoryStore()
  let queue = Promise.resolve()
  return {
    ...inner,
    inner,
    write(ops) {
      queue = queue.then(() => new Promise((r) => setTimeout(r, 5))).then(() => inner.write(ops))
    },
    flush: () => queue,
  }
}

describe('migrateToAccount', () => {
  it('grava tudo na conta, confirma no servidor e só então apaga o Dexie', async () => {
    await seedLegacy()
    const legacy = (await readLegacyBackup())!
    const verify = vi.fn(async () => {
      // Na hora da conferência o Dexie ainda existe e o registro ainda é de envio em andamento.
      expect(await exists()).toBe(true)
      expect(migrationRecord()).toEqual({ status: 'sending', uid: 'u1' })
    })

    await migrateToAccount(legacy, 'u1', verify)

    expect(verify).toHaveBeenCalledOnce()
    expect(await store().list('subjects')).toHaveLength(3)
    expect(await store().get('tracks', 't1')).toEqual(track)
    expect((await store().getSettings()).migratedFromDeviceAt).toEqual(expect.any(String))
    expect(migrationRecord()).toEqual({ status: 'migrated', uid: 'u1' })
    expect(await exists()).toBe(false)
  })

  it('espera o flush: os dados já estão no servidor antes da conferência e de apagar o Dexie', async () => {
    const s = delayedStore()
    setStore(s)
    await seedLegacy()
    const legacy = (await readLegacyBackup())!
    const verify = vi.fn(async () => {
      expect(await s.inner.list('subjects')).toHaveLength(3)
      expect(await s.inner.get('tracks', 't1')).toEqual(track)
    })

    await migrateToAccount(legacy, 'u1', verify)

    expect(verify).toHaveBeenCalledOnce()
    expect(await exists()).toBe(false)
  })

  it('se o flush rejeitar, mantém o Dexie e não marca como migrado', async () => {
    setStore({ ...createMemoryStore(), flush: () => Promise.reject(new Error('lote recusado')) })
    await seedLegacy()
    const legacy = (await readLegacyBackup())!
    const verify = vi.fn(async () => {})

    await expect(migrateToAccount(legacy, 'u1', verify)).rejects.toThrow('lote recusado')

    expect(verify).not.toHaveBeenCalled()
    expect(migrationRecord()).toEqual({ status: 'sending', uid: 'u1' })
    expect(await exists()).toBe(true)
    expect(await legacyDb.subjects.count()).toBe(3)
  })

  it('se o servidor tiver menos documentos que o aparelho, mantém o Dexie e não marca como migrado', async () => {
    await seedLegacy()
    const legacy = (await readLegacyBackup())!

    await expect(
      migrateToAccount(legacy, 'u1', () => Promise.reject(new Error('faltam documentos'))),
    ).rejects.toThrow('faltam documentos')

    expect(migrationRecord()).toEqual({ status: 'sending', uid: 'u1' })
    expect(await exists()).toBe(true)
    expect(await legacyDb.subjects.count()).toBe(3)
  })

  it('desiste depois do tempo limite sem apagar nada (o envio é retomado depois)', async () => {
    setStore({ ...createMemoryStore(), flush: () => new Promise<void>(() => {}) })
    await seedLegacy()
    const legacy = (await readLegacyBackup())!

    await expect(migrateToAccount(legacy, 'u1', async () => {}, 20)).rejects.toThrow()

    expect(migrationRecord()).toEqual({ status: 'sending', uid: 'u1' })
    expect(await exists()).toBe(true)
  })

  it('leva junto os tempos do Pomodoro personalizados neste aparelho', async () => {
    const timer = { ...DEFAULT_SETTINGS, focusMinutes: 37 }
    useTimerStore.setState({ settings: timer })
    await seedLegacy()
    await migrateToAccount((await readLegacyBackup())!, 'u1', async () => {})
    expect((await store().getSettings()).timer).toEqual(timer)
  })

  it('tempos do Pomodoro no padrão não são enviados', async () => {
    await seedLegacy()
    await migrateToAccount((await readLegacyBackup())!, 'u1', async () => {})
    expect((await store().getSettings()).timer).toBeUndefined()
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
