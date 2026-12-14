import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { waitForPendingWrites } from 'firebase/firestore'
import { AppIcon } from '@/components/ui/AppIcon'
import { buttonClass } from '@/components/ui/Button'
import { FormError } from '@/components/ui/FormError'
import { backupCounts, downloadBackup, type Backup } from '@/db/backup'
import { readLegacyBackup } from '@/db/legacy/dexie'
import { getDb } from '@/lib/firebase'
import { accountIsEmptyOnServer, discardLegacy, migrateToAccount, migrationRecord, shouldOfferMigration } from './migration'

type State =
  | { kind: 'checking' }
  | { kind: 'none' }
  | { kind: 'offline' }
  | { kind: 'offer'; legacy: Backup; sending: boolean; error: string | null }
  | { kind: 'account-has-data'; legacy: Backup; busy: boolean; error: string | null }

/** Antes do app, oferece levar para a conta os dados que estavam só neste aparelho (Dexie). */
export function MigrationGate({ uid, children }: { uid: string; children: ReactNode }) {
  // Com registro de migração, nada a fazer: entra direto, sem ler o Dexie nem a rede.
  const [state, setState] = useState<State>(() => (migrationRecord() ? { kind: 'none' } : { kind: 'checking' }))

  const check = useCallback(async (isCancelled: () => boolean = () => false) => {
    const rec = migrationRecord()
    if (rec) return setState({ kind: 'none' })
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
    let empty: boolean
    try {
      empty = await accountIsEmptyOnServer(getDb(), uid)
    } catch (e) {
      console.error(e)
      if (!isCancelled()) setState({ kind: 'offline' })
      return
    }
    if (isCancelled()) return
    const decision = shouldOfferMigration(rec, legacy, empty)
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

  const c = backupCounts(state.legacy)
  const summary = `${c.tracks} trilhas, ${c.subjects} matérias, ${c.topics} tópicos, ${c.sessions} sessões`

  if (state.kind === 'offer') {
    const { legacy } = state
    async function send() {
      setState({ kind: 'offer', legacy, sending: true, error: null })
      try {
        await migrateToAccount(legacy, uid, () => waitForPendingWrites(getDb()))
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
        Esta conta já tem dados, então os deste aparelho não foram enviados para ela ({summary}). Baixe uma
        cópia se quiser guardar.
      </p>
      <FormError message={state.error} />
      <button className={buttonClass('primary')} disabled={state.busy} onClick={() => downloadBackup(legacy)}>
        Baixar os dados antigos
      </button>
      <button className={buttonClass('danger')} disabled={state.busy} onClick={discard}>
        Descartar
      </button>
    </Screen>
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
