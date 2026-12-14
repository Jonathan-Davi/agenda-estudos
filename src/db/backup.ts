import { store, type WriteOp } from './store'
import { backfillReviews } from './repos/reviews'

import { BACKUP_TABLES } from './tables'

export { BACKUP_TABLES }

type TableName = (typeof BACKUP_TABLES)[number]

export interface Backup {
  app: 'agenda-estudos'
  /** Versão do formato do arquivo. Mude ao alterar o schema e trate as versões antigas em `parseBackup`. */
  version: 1
  exportedAt: string
  tables: Record<TableName, Record<string, unknown>[]>
}

export async function exportBackup(): Promise<Backup> {
  const entries = await Promise.all(
    BACKUP_TABLES.map(async (name) => [name, await store().list<Record<string, unknown>>(name)] as const),
  )
  return {
    app: 'agenda-estudos',
    version: 1,
    exportedAt: new Date().toISOString(),
    tables: Object.fromEntries(entries) as Backup['tables'],
  }
}

/** Operações que apagam todos os documentos das 9 tabelas, menos os ids em `keep` (esses serão regravados). */
export async function deleteAllOps(keep: Partial<Record<TableName, Set<string>>> = {}): Promise<WriteOp[]> {
  const parts = await Promise.all(
    BACKUP_TABLES.map(async (table) => {
      const rows = await store().list<{ id: string }>(table)
      return rows.filter((r) => !keep[table]?.has(r.id)).map((r): WriteOp => ({ type: 'delete', table, id: r.id }))
    }),
  )
  return parts.flat()
}

/**
 * Operações que gravam o backup. Com `replace`, apagam antes o que existe e não está no backup
 * (o que está é sobrescrito pelo `set`); sem `replace`, só acrescentam/sobrescrevem (migração).
 */
export async function backupOps(b: Backup, { replace }: { replace: boolean }): Promise<WriteOp[]> {
  const keep = Object.fromEntries(BACKUP_TABLES.map((t) => [t, new Set(b.tables[t].map((r) => r.id as string))]))
  const ops = replace ? await deleteAllOps(keep) : []
  for (const table of BACKUP_TABLES) {
    for (const value of b.tables[table]) ops.push({ type: 'set', table, value: value as { id: string } & Record<string, unknown> })
  }
  return ops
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

/** Substitui todos os dados da conta pelos do backup. */
export async function restoreBackup(backup: Backup) {
  store().write(await backupOps(backup, { replace: true }))
  // Backup de antes da revisão espaçada: os tópicos concluídos ganham suas revisões.
  await backfillReviews()
}

export const backupCounts = (b: Backup) =>
  Object.fromEntries(BACKUP_TABLES.map((name) => [name, b.tables[name].length])) as Record<TableName, number>

export const backupFileName = (date = new Date()) => {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `agenda-estudos-${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}.json`
}

/** Baixa o backup como arquivo JSON. */
export function downloadBackup(backup: Backup) {
  const blob = new Blob([JSON.stringify(backup, null, 1)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = backupFileName()
  a.click()
  // Dá tempo do navegador iniciar o download antes de liberar o arquivo.
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

const LAST_BACKUP_KEY = 'agenda-estudos:ultimo-backup'
export const getLastBackupAt = () => localStorage.getItem(LAST_BACKUP_KEY)
export const setLastBackupAt = (iso: string) => localStorage.setItem(LAST_BACKUP_KEY, iso)

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}
