import { db } from './schema'
import { backfillReviews } from './repos/reviews'

/** Tabelas incluídas no backup, na ordem em que são gravadas. */
export const BACKUP_TABLES = [
  'tracks',
  'subjects',
  'topics',
  'deadlines',
  'blocks',
  'sessions',
  'questionLogs',
  'reviews',
  'flashcards',
] as const

type TableName = (typeof BACKUP_TABLES)[number]

export interface Backup {
  app: 'agenda-estudos'
  /** Versão do formato do arquivo. Mude ao alterar o schema e trate as versões antigas em `parseBackup`. */
  version: 1
  exportedAt: string
  tables: Record<TableName, Record<string, unknown>[]>
}

export async function exportBackup(): Promise<Backup> {
  return db.transaction('r', db.tables, async () => {
    const entries = await Promise.all(BACKUP_TABLES.map(async (name) => [name, await db.table(name).toArray()] as const))
    return {
      app: 'agenda-estudos',
      version: 1,
      exportedAt: new Date().toISOString(),
      tables: Object.fromEntries(entries) as Backup['tables'],
    }
  })
}

/** Lê o texto de um arquivo de backup. Lança um erro com mensagem amigável se o arquivo não servir. */
export function parseBackup(text: string): Backup {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    throw new Error('O arquivo não é um JSON válido.')
  }
  if (!isObject(data) || data.app !== 'agenda-estudos') {
    throw new Error('Este arquivo não é um backup da Agenda de Estudos.')
  }
  if (data.version !== 1) {
    throw new Error('Este backup foi feito por uma versão mais nova do app. Atualize o app e tente de novo.')
  }
  if (!isObject(data.tables)) throw new Error('O backup está incompleto.')
  const tables = data.tables
  for (const name of BACKUP_TABLES) {
    const rows = tables[name] ?? []
    if (!Array.isArray(rows) || !rows.every((r) => isObject(r) && typeof r.id === 'string' && r.id !== '')) {
      throw new Error(`O backup está corrompido (tabela "${name}").`)
    }
    tables[name] = rows
  }
  return data as unknown as Backup
}

/** Substitui todos os dados do aparelho pelos do backup. Tudo ou nada: se falhar, nada muda. */
export async function restoreBackup(backup: Backup) {
  await db.transaction('rw', db.tables, async () => {
    for (const name of BACKUP_TABLES) await db.table(name).clear()
    for (const name of BACKUP_TABLES) await db.table(name).bulkAdd(backup.tables[name])
  })
  // Backup de antes da revisão espaçada: os tópicos concluídos ganham suas revisões.
  await backfillReviews()
}

export const backupCounts = (b: Backup) =>
  Object.fromEntries(BACKUP_TABLES.map((name) => [name, b.tables[name].length])) as Record<TableName, number>

export const backupFileName = (date = new Date()) => {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `agenda-estudos-${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}.json`
}

const LAST_BACKUP_KEY = 'agenda-estudos:ultimo-backup'
export const getLastBackupAt = () => localStorage.getItem(LAST_BACKUP_KEY)
export const setLastBackupAt = (iso: string) => localStorage.setItem(LAST_BACKUP_KEY, iso)

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}
