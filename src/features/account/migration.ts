import { collection, getDocsFromServer, limit, query, type Firestore } from 'firebase/firestore'
import { backupOps, type Backup } from '@/db/backup'
import { deleteLegacyDb } from '@/db/legacy/dexie'
import { backfillReviews } from '@/db/repos'
import { store } from '@/db/store'
import { DEFAULT_SETTINGS, type TimerSettings } from '@/features/timer/timerMachine'
import { withTimeout } from '@/lib/timeout'
import { useTimerStore } from '@/stores/timerStore'

export type MigrationRecord =
  | { status: 'sending'; uid: string }
  | { status: 'migrated'; uid: string }
  | { status: 'discarded' }

/** Registro, por aparelho, de que os dados antigos já foram enviados para uma conta ou descartados. */
export const MIGRATION_KEY = 'agenda-estudos:migracao'

export function migrationRecord(): MigrationRecord | null {
  try {
    const rec = JSON.parse(localStorage.getItem(MIGRATION_KEY) ?? 'null') as MigrationRecord | null
    if (rec?.status === 'discarded') return rec
    if ((rec?.status === 'migrated' || rec?.status === 'sending') && typeof rec.uid === 'string') return rec
  } catch {
    // Valor corrompido conta como sem registro.
  }
  return null
}

/**
 * Registro que encerra a oferta para esta conta. Só um envio interrompido da mesma conta a mantém
 * (é retomado); qualquer outro, inclusive o envio de outra pessoa, encerra: ela não recebe os dados da anterior.
 */
export function recordClosesOffer(rec: MigrationRecord | null, uid: string): boolean {
  return rec !== null && !(rec.status === 'sending' && rec.uid === uid)
}

export function shouldOfferMigration(
  rec: MigrationRecord | null,
  legacy: Backup | null,
  accountEmpty: boolean,
  uid: string,
): 'offer' | 'account-has-data' | 'none' {
  if (recordClosesOffer(rec, uid) || !legacy) return 'none'
  // Envio interrompido: a conta já tem parte dos dados; reenviar é seguro (mesmos ids).
  if (rec?.status === 'sending') return 'offer'
  return accountEmpty ? 'offer' : 'account-has-data'
}

/**
 * Conta vazia segundo o servidor. Não usa o store: as leituras dele caem no cache local,
 * e um aparelho novo veria uma conta cheia como vazia. Lança se estiver sem internet.
 */
export async function accountIsEmptyOnServer(db: Firestore, uid: string): Promise<boolean> {
  // Rede ruim às vezes não falha, só demora: depois de 3 s conta como sem internet.
  const [tracks, subjects] = await withTimeout(
    Promise.all(
      (['tracks', 'subjects'] as const).map((t) => getDocsFromServer(query(collection(db, 'users', uid, t), limit(1)))),
    ),
    3000,
  )
  return tracks.empty && subjects.empty
}

const sameTimer = (a: TimerSettings, b: TimerSettings) =>
  (Object.keys(DEFAULT_SETTINGS) as (keyof TimerSettings)[]).every((k) => a[k] === b[k])

/**
 * Envia os dados antigos para a conta. O Dexie só é apagado depois de o servidor confirmar as gravações
 * (flush) e de `verifyServer` conferir que estão lá. Se algo falhar ou passar de `timeoutMs`, o registro
 * fica como envio em andamento e a oferta volta (para a mesma conta).
 */
export async function migrateToAccount(
  legacy: Backup,
  uid: string,
  verifyServer: () => Promise<void>,
  timeoutMs = 60_000,
): Promise<void> {
  localStorage.setItem(MIGRATION_KEY, JSON.stringify({ status: 'sending', uid } satisfies MigrationRecord))
  await withTimeout(
    (async () => {
      store().write(await backupOps(legacy, { replace: false }))
      // Tempos do Pomodoro que só existiam neste aparelho vão junto (no padrão, não há o que levar).
      const timer = useTimerStore.getState().settings
      store().saveSettings({
        migratedFromDeviceAt: new Date().toISOString(),
        ...(sameTimer(timer, DEFAULT_SETTINGS) ? {} : { timer }),
      })
      await store().flush()
      await verifyServer()
    })(),
    timeoutMs,
  )
  localStorage.setItem(MIGRATION_KEY, JSON.stringify({ status: 'migrated', uid } satisfies MigrationRecord))
  // Os dados já estão na conta: falhar ao apagar o banco antigo não desfaz a migração (com o registro, ele só fica parado).
  await deleteLegacyDb().catch((e) => console.error('Não foi possível apagar os dados antigos do aparelho', e))
  // Tópicos concluídos que vieram do aparelho ganham suas revisões.
  await backfillReviews().catch((e) => console.error('Não foi possível criar as revisões antigas', e))
}

/** Descarta os dados antigos. A confirmação com a pessoa fica na tela. */
export async function discardLegacy(): Promise<void> {
  localStorage.setItem(MIGRATION_KEY, JSON.stringify({ status: 'discarded' } satisfies MigrationRecord))
  await deleteLegacyDb()
}
