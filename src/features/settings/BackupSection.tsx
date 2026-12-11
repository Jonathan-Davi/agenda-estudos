import { useRef, useState, type ChangeEvent } from 'react'
import { formatDistanceToNow } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { Download, Upload } from 'lucide-react'
import { buttonClass } from '@/components/ui/Button'
import {
  backupCounts,
  backupFileName,
  exportBackup,
  getLastBackupAt,
  parseBackup,
  restoreBackup,
  setLastBackupAt,
} from '@/db/backup'

interface BackupSectionProps {
  busy: boolean
  isEmpty: boolean
  run: (action: () => Promise<unknown>, done: string) => Promise<void>
}

export function BackupSection({ busy, isEmpty, run }: BackupSectionProps) {
  const fileInput = useRef<HTMLInputElement>(null)
  const [lastBackupAt, setLast] = useState(getLastBackupAt)

  async function handleExport() {
    const backup = await exportBackup()
    const blob = new Blob([JSON.stringify(backup, null, 1)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = backupFileName()
    a.click()
    // Dá tempo do navegador iniciar o download antes de liberar o arquivo.
    setTimeout(() => URL.revokeObjectURL(url), 10_000)
    setLastBackupAt(backup.exportedAt)
    setLast(backup.exportedAt)
  }

  async function handleImport(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = '' // permite escolher o mesmo arquivo de novo
    if (!file) return
    await run(async () => {
      const backup = parseBackup(await file.text())
      const c = backupCounts(backup)
      const when = backup.exportedAt ? new Date(backup.exportedAt).toLocaleString('pt-BR') : 'data desconhecida'
      const ok = window.confirm(
        `Restaurar o backup de ${when}?\n\n` +
          `${c.tracks} trilhas, ${c.subjects} matérias, ${c.topics} tópicos, ${c.sessions} sessões.\n\n` +
          'Os dados atuais deste aparelho serão substituídos.',
      )
      if (!ok) throw new Cancelled()
      await restoreBackup(backup)
    }, 'Backup restaurado.')
  }

  return (
    <section className="rounded-2xl border border-border bg-surface p-4">
      <h2 className="mb-1 font-display text-lg font-semibold">Backup</h2>
      <p className="mb-3 text-sm text-muted">
        Os dados ficam só neste aparelho. Exporte um arquivo de vez em quando e guarde no Drive ou no computador; com ele
        você recupera tudo se trocar de celular ou limpar o navegador.
      </p>
      <div className="flex flex-wrap gap-2">
        <button
          className={buttonClass('primary')}
          disabled={busy || isEmpty}
          onClick={() => run(handleExport, 'Backup exportado.')}
        >
          <Download size={16} aria-hidden="true" /> Exportar backup
        </button>
        <button className={buttonClass('secondary')} disabled={busy} onClick={() => fileInput.current?.click()}>
          <Upload size={16} aria-hidden="true" /> Restaurar backup
        </button>
        <input
          ref={fileInput}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={handleImport}
          aria-label="Arquivo de backup"
        />
      </div>
      <p className="mt-3 text-[13px] text-muted">
        {lastBackupAt
          ? `Último backup exportado ${formatDistanceToNow(new Date(lastBackupAt), { locale: ptBR, addSuffix: true })}.`
          : 'Nenhum backup exportado ainda.'}
      </p>
    </section>
  )
}

/** Usuário desistiu na confirmação: não é erro. */
export class Cancelled extends Error {
  constructor() {
    super('Restauração cancelada.')
  }
}
