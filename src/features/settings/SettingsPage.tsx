import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router'
import { ChevronLeft } from 'lucide-react'
import { PageHeader } from '@/components/ui/PageHeader'
import { useTableCounts } from '@/db/hooks'
import { clearAllData, seedExampleData } from '@/db/seed'
import { requestPersistentStorage } from '@/db/persist'
import { AccountSection } from '@/features/account/AccountSection'
import { BackupSection } from './BackupSection'
import { ImportSection } from '@/features/import/ImportSection'
import { ReminderSection } from './ReminderSection'
import { TimerSection } from './TimerSection'
import { AvailabilitySection } from './AvailabilitySection'
import { AboutSection } from './AboutSection'

const TABLE_LABELS: Record<string, string> = {
  tracks: 'Trilhas',
  subjects: 'Matérias',
  topics: 'Tópicos',
  deadlines: 'Prazos',
  blocks: 'Blocos na agenda',
  sessions: 'Sessões de estudo',
  questionLogs: 'Registros de questões',
  reviews: 'Revisões',
  flashcards: 'Cartões',
  questions: 'Questões',
}

export function SettingsPage() {
  const counts = useTableCounts()
  const [persisted, setPersisted] = useState<boolean | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)

  useEffect(() => {
    navigator.storage?.persisted?.().then(setPersisted)
  }, [])

  // Link vindo de outra tela (ex.: Timer → /ajustes#timer) rola até a seção.
  const { hash } = useLocation()
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView({ block: 'start' })
  }, [hash])

  const isEmpty = counts !== undefined && Object.values(counts).every((n) => n === 0)

  async function run(action: () => Promise<unknown>, done: string) {
    setBusy(true)
    setMessage(null)
    try {
      await action()
      setMessage(done)
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Algo deu errado.')
    } finally {
      setBusy(false)
    }
  }

  function handleClear() {
    if (!window.confirm('Apagar todos os dados? Isso não pode ser desfeito.')) return
    run(clearAllData, 'Todos os dados foram apagados.')
  }

  return (
    <>
      <Link to="/" className="mb-4 inline-flex min-h-11 items-center gap-1 text-sm text-muted hover:text-text">
        <ChevronLeft size={18} aria-hidden="true" /> Hoje
      </Link>
      <PageHeader title="Ajustes" />

      <div className="flex flex-col gap-4">
        <AccountSection />

        <section className="rounded-2xl border border-border bg-surface p-4">
          <h2 className="mb-3 font-display text-lg font-semibold">Seus dados</h2>
          <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1.5 text-sm">
            {Object.entries(TABLE_LABELS).map(([table, label]) => (
              <div key={table} className="contents">
                <dt className="text-text-2">{label}</dt>
                <dd className="text-right font-medium tabular-nums">{counts?.[table] ?? '–'}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-4 text-[13px] text-muted">
            {persisted === null && 'Verificando armazenamento…'}
            {persisted === true && 'Armazenamento persistente ativo: o navegador não vai apagar esses dados sozinho.'}
            {persisted === false && (
              <>
                O navegador ainda pode apagar esses dados se faltar espaço. Instalar o app costuma resolver.{' '}
                <button
                  className="underline hover:text-text"
                  onClick={async () => setPersisted(await requestPersistentStorage())}
                >
                  Pedir de novo
                </button>
              </>
            )}
          </p>
        </section>

        <section className="rounded-2xl border border-border bg-surface p-4">
          <h2 className="mb-1 font-display text-lg font-semibold">Dados de exemplo</h2>
          <p className="mb-3 text-sm text-muted">
            Carrega duas trilhas (faculdade e concurso) com matérias, tópicos, agenda e histórico, para testar o app.
          </p>
          <button
            className="min-h-11 rounded-xl bg-accent px-4 text-sm font-semibold text-white hover:bg-accent-hover disabled:opacity-40"
            disabled={busy || !isEmpty}
            onClick={() => run(seedExampleData, 'Dados de exemplo carregados.')}
          >
            Carregar dados de exemplo
          </button>
          {!isEmpty && counts !== undefined && (
            <p className="mt-2 text-[13px] text-muted">Disponível só com o app vazio.</p>
          )}
        </section>

        <TimerSection />

        <AvailabilitySection />

        <ReminderSection />

        <BackupSection busy={busy} isEmpty={isEmpty} run={run} />

        <ImportSection busy={busy} run={run} />

        <AboutSection />

        <section className="rounded-2xl border border-[#5a2a33] p-4">
          <h2 className="mb-1 font-display text-lg font-semibold">Apagar tudo</h2>
          <p className="mb-3 text-sm text-muted">Remove trilhas, matérias, histórico e agenda da sua conta, em todos os aparelhos.</p>
          <button
            className="min-h-11 rounded-xl bg-[#3a1d23] px-4 text-sm font-semibold text-[#ff9aa8] disabled:opacity-40"
            disabled={busy || isEmpty}
            onClick={handleClear}
          >
            Apagar todos os dados
          </button>
        </section>

        {message && (
          <p role="status" className="text-sm text-text-2">
            {message}
          </p>
        )}
      </div>
    </>
  )
}
