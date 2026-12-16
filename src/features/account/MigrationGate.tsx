import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { AppIcon } from '@/components/ui/AppIcon'
import { buttonClass } from '@/components/ui/Button'
import { FormError } from '@/components/ui/FormError'
import { backupCounts, downloadBackup, type Backup } from '@/db/backup'
import { readLegacyBackup } from '@/db/legacy/dexie'
import { getDb } from '@/lib/firebase'
import { signOutWithConfirm } from './session'
import {
  accountIsEmptyOnServer, discardLegacy, migrateToAccount, migrationRecord, recordClosesOffer, shouldOfferMigration,
} from './migration'
import { serverHasBackup } from './serverCheck'

type State =
  | { kind: 'checking' }
  | { kind: 'none' }
  | { kind: 'offline' }
  | { kind: 'offer'; legacy: Backup; sending: boolean; error: string | null }
  | { kind: 'account-has-data'; legacy: Backup; busy: boolean; error: string | null }

/** Antes do app, oferece levar para a conta os dados que estavam só neste aparelho (Dexie). */
export function MigrationGate({ uid, children }: { uid: string; children: ReactNode }) {
  // Com registro que encerra a oferta, nada a fazer: entra direto, sem ler o Dexie nem a rede.
  const [state, setState] = useState<State>(() =>
    recordClosesOffer(migrationRecord(), uid) ? { kind: 'none' } : { kind: 'checking' },
  )

  const check = useCallback(async (isCancelled: () => boolean = () => false) => {
    const rec = migrationRecord()
    if (recordClosesOffer(rec, uid)) return setState({ kind: 'none' })
    let legacy: Backup | null
    try {
      legacy = await readLegacyBackup()
    } catch (e) {
      // Sem conseguir ler o banco antigo, não bloqueia o app; a oferta volta na próxima abertura.
      console.error('Não foi possível ler os dados antigos do aparelho', e)
      legacy = null
    }
    if (isCancelled()) return
    if (!legacy) return setState({ kind: 'none' })
    // Envio interrompido desta conta é retomado sem perguntar ao servidor se a conta está vazia.
    let empty = false
    try {
      if (rec?.status !== 'sending') empty = await accountIsEmptyOnServer(getDb(), uid)
    } catch (e) {
      console.error(e)
      if (!isCancelled()) setState({ kind: 'offline' })
      return
    }
    if (isCancelled()) return
    const decision = shouldOfferMigration(rec, legacy, empty, uid)
    if (decision === 'none') setState({ kind: 'none' })
    else if (decision === 'offer') setState({ kind: 'offer', legacy, sending: false, error: null })
    else setState({ kind: 'account-has-data', legacy, busy: false, error: null })
  }, [uid])

  useEffect(() => {
    if (state.kind !== 'checking') return
    let cancelled = false
    void check(() => cancelled)
    return () => {
      cancelled = true
    }
    // Só a verificação inicial ("Tentar de novo" chama check direto); check só muda com o uid.
  }, [check])

  if (state.kind === 'none') return <>{children}</>

  if (state.kind === 'checking') {
    return (
      <div role="status" className="flex min-h-dvh flex-col items-center justify-center gap-3 text-sm text-muted">
        <AppIcon size={40} className="animate-pulse" />
        Carregando…
      </div>
    )
  }

  if (state.kind === 'offline') {
    return (
      <Screen>
        <p className="m-0 text-sm text-text-2">Conecte-se à internet para continuar com os dados deste aparelho.</p>
        <button
          className={buttonClass('primary')}
          onClick={() => {
            setState({ kind: 'checking' })
            void check()
          }}
        >
          Tentar de novo
        </button>
        {/* Não grava registro: a oferta volta na próxima abertura. */}
        <button className={buttonClass('ghost')} onClick={() => setState({ kind: 'none' })}>
          Continuar sem os dados antigos por agora
        </button>
      </Screen>
    )
  }

  const summary = describeCounts(state.legacy)
  // Sem gravar registro: a oferta volta na próxima abertura.
  const exits = (
    <Exits disabled={state.kind === 'account-has-data' && state.busy} onLater={() => setState({ kind: 'none' })} />
  )

  if (state.kind === 'offer') {
    const { legacy } = state
    async function send() {
      setState({ kind: 'offer', legacy, sending: true, error: null })
      try {
        // Com tempo limite: sem internet, cai no erro em vez de ficar enviando para sempre.
        await migrateToAccount(legacy, uid, () => serverHasBackup(getDb(), uid, legacy))
        setState({ kind: 'none' })
      } catch (e) {
        console.error(e)
        setState({
          kind: 'offer',
          legacy,
          sending: false,
          error: 'Não foi possível enviar os dados. Os dados continuam neste aparelho; tente de novo.',
        })
      }
    }
    return (
      <Screen>
        <h1 className="m-0 font-display text-xl font-semibold">Encontramos dados neste aparelho</h1>
        <p className="m-0 text-sm text-text-2">{summary}.</p>
        {state.sending ? (
          <p role="status" className="m-0 text-sm text-text-2">
            Enviando… mantenha o app aberto com internet.
          </p>
        ) : (
          <>
            <FormError message={state.error} />
            <button className={buttonClass('primary')} onClick={send}>
              {state.error ? 'Tentar de novo' : 'Enviar para a minha conta'}
            </button>
            <button className={buttonClass('secondary')} onClick={() => downloadBackup(legacy)}>
              Baixar uma cópia antes
            </button>
            {exits}
          </>
        )}
      </Screen>
    )
  }

  const { legacy } = state
  async function discard() {
    if (!window.confirm('Apagar os dados antigos deste aparelho? Baixe uma cópia antes se quiser guardar.')) return
    setState({ kind: 'account-has-data', legacy, busy: true, error: null })
    try {
      await discardLegacy()
      setState({ kind: 'none' })
    } catch (e) {
      console.error(e)
      setState({
        kind: 'account-has-data',
        legacy,
        busy: false,
        error: 'Não foi possível apagar os dados antigos. Tente de novo.',
      })
    }
  }
  return (
    <Screen>
      <h1 className="m-0 font-display text-xl font-semibold">Dados antigos neste aparelho</h1>
      <p className="m-0 text-sm text-text-2">
        Esta conta já tem dados. Os dados guardados neste aparelho ({summary}) não serão misturados com ela. Baixe
        uma cópia se quiser guardar.
      </p>
      <FormError message={state.error} />
      <button className={buttonClass('primary')} disabled={state.busy} onClick={() => downloadBackup(legacy)}>
        Baixar os dados antigos
      </button>
      <button className={buttonClass('danger')} disabled={state.busy} onClick={discard}>
        Descartar
      </button>
      {exits}
    </Screen>
  )
}

const TABLE_LABELS: Record<keyof ReturnType<typeof backupCounts>, [string, string]> = {
  tracks: ['trilha', 'trilhas'],
  subjects: ['matéria', 'matérias'],
  topics: ['tópico', 'tópicos'],
  deadlines: ['prazo', 'prazos'],
  blocks: ['bloco do cronograma', 'blocos do cronograma'],
  sessions: ['sessão de estudo', 'sessões de estudo'],
  questionLogs: ['registro de questões', 'registros de questões'],
  reviews: ['revisão', 'revisões'],
  flashcards: ['flashcard', 'flashcards'],
  questions: ['questão', 'questões'],
}

/** "1 trilha, 3 matérias, …" só com as tabelas que têm algo. */
function describeCounts(legacy: Backup): string {
  return Object.entries(backupCounts(legacy))
    .filter(([, n]) => n > 0)
    .map(([table, n]) => `${n} ${TABLE_LABELS[table as keyof typeof TABLE_LABELS][n === 1 ? 0 : 1]}`)
    .join(', ')
}

/** Saídas que não mexem nos dados: entrar no app sem decidir agora, ou sair da conta. */
function Exits({ disabled, onLater }: { disabled: boolean; onLater: () => void }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSignOut() {
    setBusy(true)
    setError(null)
    try {
      await signOutWithConfirm()
    } catch (e) {
      console.error(e)
      setError('Não foi possível sair agora. Tente de novo.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <button className={buttonClass('ghost')} disabled={disabled || busy} onClick={onLater}>
        Agora não
      </button>
      <button
        className="text-sm text-muted underline underline-offset-4 hover:text-text disabled:opacity-40"
        disabled={disabled || busy}
        onClick={handleSignOut}
      >
        Sair da conta
      </button>
      <FormError message={error} />
    </>
  )
}

function Screen({ children }: { children: ReactNode }) {
  return (
    <main className="flex min-h-dvh items-center justify-center px-4 py-8">
      <div className="flex w-full max-w-sm flex-col items-center gap-4 rounded-2xl border border-border bg-surface p-6 text-center">
        <AppIcon size={48} />
        {children}
      </div>
    </main>
  )
}
