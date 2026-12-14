import { collection, getCountFromServer, type Firestore } from 'firebase/firestore'
import { backupCounts, type Backup } from '@/db/backup'

/**
 * Confere no servidor (não no cache) que cada tabela da conta tem pelo menos tantos documentos
 * quanto o backup do aparelho. Rejeita se faltar algum ou se estiver sem internet.
 */
export async function serverHasBackup(db: Firestore, uid: string, legacy: Backup): Promise<void> {
  const tables = Object.entries(backupCounts(legacy)).filter(([, n]) => n > 0)
  const short = await Promise.all(
    tables.map(async ([table, n]) => {
      const snap = await getCountFromServer(collection(db, 'users', uid, table))
      return snap.data().count < n ? table : null
    }),
  )
  const missing = short.filter((t) => t !== null)
  if (missing.length) throw new Error(`Faltam documentos na conta: ${missing.join(', ')}`)
}
