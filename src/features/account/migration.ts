import { collection, getDocsFromServer, limit, query, type Firestore } from 'firebase/firestore'
import { backupOps, type Backup } from '@/db/backup'
import { deleteLegacyDb } from '@/db/legacy/dexie'
import { backfillReviews } from '@/db/repos'
import { store } from '@/db/store'

export type MigrationRecord = { status: 'migrated'; uid: string } | { status: 'discarded' }

/** Registro, por aparelho, de que os dados antigos já foram enviados para uma conta ou descartados. */
export const MIGRATION_KEY = 'agenda-estudos:migracao'

export function migrationRecord(): MigrationRecord | null {
  try {
    const rec = JSON.parse(localStorage.getItem(MIGRATION_KEY) ?? 'null') as MigrationRecord | null
    if (rec?.status === 'discarded' || (rec?.status === 'migrated' && typeof rec.uid === 'string')) return rec
  } catch {
    // Valor corrompido conta como sem registro.
  }
  return null
}

/** Qualquer registro encerra a oferta: outra pessoa no mesmo aparelho não recebe os dados da anterior. */
export function shouldOfferMigration(
  rec: MigrationRecord | null,
  legacy: Backup | null,
  accountEmpty: boolean,
): 'offer' | 'account-has-data' | 'none' {
  if (rec || !legacy) return 'none'
  return accountEmpty ? 'offer' : 'account-has-data'
}

/**
 * Conta vazia segundo o servidor. Não usa o store: as leituras dele caem no cache local,
 * e um aparelho novo veria uma conta cheia como vazia. Lança se estiver sem internet.
 */
export async function accountIsEmptyOnServer(db: Firestore, uid: string): Promise<boolean> {
  const [tracks, subjects] = await Promise.all(
    (['tracks', 'subjects'] as const).map((t) => getDocsFromServer(query(collection(db, 'users', uid, t), limit(1)))),
  )
  return tracks.empty && subjects.empty
}

/**
 * Envia os dados antigos para a conta. O Dexie só é apagado depois de o servidor confirmar;
 * se `confirmServer` falhar, nada é registrado e a oferta volta.
 */
export async function migrateToAccount(legacy: Backup, uid: string, confirmServer: () => Promise<void>): Promise<void> {
  store().write(await backupOps(legacy, { replace: false }))
  store().saveSettings({ migratedFromDeviceAt: new Date().toISOString() })
  await confirmServer()
  localStorage.setItem(MIGRATION_KEY, JSON.stringify({ status: 'migrated', uid } satisfies MigrationRecord))
  // Os dados já estão na conta: falhar ao apagar o banco antigo não desfaz a migração (com o registro, ele só fica parado).
  await deleteLegacyDb().catch((e) => console.error('Não foi possível apagar os dados antigos do aparelho', e))
  // Tópicos concluídos que vieram do aparelho ganham suas revisões (o backfill do login rodou antes).
  await backfillReviews().catch((e) => console.error('Não foi possível criar as revisões antigas', e))
}

/** Descarta os dados antigos. A confirmação com a pessoa fica na tela. */
export async function discardLegacy(): Promise<void> {
  localStorage.setItem(MIGRATION_KEY, JSON.stringify({ status: 'discarded' } satisfies MigrationRecord))
  await deleteLegacyDb()
}
