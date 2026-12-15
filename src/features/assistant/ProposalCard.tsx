import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { Check, RotateCcw } from 'lucide-react'
import { buttonClass } from '@/components/ui/Button'
import { FormError } from '@/components/ui/FormError'
import { createProposal, previewProposal, summaryText, type PreviewResult } from './chat'
import type { StoredProposal } from './history'

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

interface ProposalCardProps {
  proposal: StoredProposal
  onCreated: (created: NonNullable<StoredProposal['created']>) => void
  onDiscard: () => void
  /** Proposta inválida: refaz a última pergunta. Só vem na última mensagem da conversa. */
  onRetry?: () => void
  retryDisabled?: boolean
}

/** Cartão de uma proposta da IA: prévia com os dados de agora, Criar (uma única vez) e Descartar. */
export function ProposalCard({ proposal, onCreated, onDiscard, onRetry, retryDisabled }: ProposalCardProps) {
  const { created } = proposal
  const [preview, setPreview] = useState<PreviewResult | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // Trava síncrona: dois toques rápidos chegam antes de `busy` re-renderizar o botão.
  const creating = useRef(false)

  useEffect(() => {
    if (created) return
    let cancelled = false
    previewProposal(proposal.content).then(
      (r) => !cancelled && setPreview(r),
      () => !cancelled && setPreview({ ok: false, reason: 'não foi possível ler seus dados agora' }),
    )
    return () => {
      cancelled = true
    }
  }, [proposal.content, created])

  async function handleCreate() {
    if (creating.current || created) return
    creating.current = true
    setBusy(true)
    setError(null)
    try {
      const r = await createProposal(proposal.content)
      if (r.ok) onCreated(r.created)
      else setPreview(r)
    } catch {
      setError('Não consegui criar agora. Tente de novo.')
      creating.current = false
    } finally {
      setBusy(false)
    }
  }

  const box = 'flex flex-col gap-3 rounded-2xl border border-hero-border bg-hero p-3.5'

  if (created) {
    const [firstSubject] = created.subjectIds
    return (
      <div className={box}>
        <p className="m-0 flex items-center gap-2 text-sm font-semibold">
          <Check size={16} className="text-success" aria-hidden="true" />
          Criado: {plural(created.newTopics, 'tópico', 'tópicos')} e {plural(created.newCards, 'cartão', 'cartões')}
        </p>
        {firstSubject && (
          <div className="flex flex-wrap gap-2">
            <Link to={`/materias/${firstSubject}`} className={buttonClass('secondary')}>
              Abrir matéria
            </Link>
            {created.subjectIds.length > 1 && (
              <Link to="/materias" className={buttonClass('ghost')}>
                Ver todas
              </Link>
            )}
          </div>
        )}
      </div>
    )
  }

  if (!preview) {
    return (
      <div role="status" className={`${box} text-sm text-muted`}>
        Conferindo a proposta…
      </div>
    )
  }

  if (!preview.ok) {
    return (
      <div className="flex flex-col items-start gap-2">
        <p role="alert" className="m-0 rounded-2xl border border-border bg-surface-2 px-3.5 py-2.5 text-sm text-text-2">
          Não consegui montar essa proposta: {preview.reason}
        </p>
        {onRetry && (
          <button className={buttonClass('ghost')} disabled={retryDisabled} onClick={onRetry}>
            <RotateCcw size={16} aria-hidden="true" /> Tentar de novo
          </button>
        )}
      </div>
    )
  }

  const { content, summary } = preview
  const nothingNew = summary.newTracks + summary.newSubjects + summary.newTopics + summary.newCards === 0

  return (
    <div className={box}>
      <div className="flex flex-col gap-1">
        {proposal.summary && <p className="m-0 text-sm text-text-2">{proposal.summary}</p>}
        <p className="m-0 text-sm font-semibold">{summaryText(summary)}</p>
      </div>

      <details className="text-[13px] text-text-2">
        <summary className="cursor-pointer text-muted">Ver a lista completa</summary>
        <ul className="m-0 mt-2 flex list-none flex-col gap-2 p-0">
          {content.tracks.map((t, ti) => (
            <li key={ti}>
              <span className="font-semibold text-text">
                {t.name} <span className="font-normal text-muted">({t.type})</span>
              </span>
              <ul className="m-0 mt-1 flex flex-col gap-1.5 pl-4">
                {t.subjects.map((s, si) => (
                  <li key={si}>
                    <span className="font-medium text-text">{s.name}</span>
                    {s.topics.length > 0 && (
                      <ul className="m-0 mt-0.5 pl-4">
                        {s.topics.map((title, i) => (
                          <li key={i}>{title}</li>
                        ))}
                      </ul>
                    )}
                    {s.cards.length > 0 && (
                      <ul className="m-0 mt-0.5 pl-4">
                        {s.cards.map((c, i) => (
                          <li key={i}>
                            {c.front} <span className="text-muted">— {c.back}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      </details>

      <FormError message={error} />

      <div className="flex flex-wrap gap-2">
        {!nothingNew && (
          <button className={buttonClass('primary')} disabled={busy} onClick={handleCreate}>
            {busy ? 'Criando…' : 'Criar'}
          </button>
        )}
        <button className={buttonClass('secondary')} disabled={busy} onClick={onDiscard}>
          Descartar
        </button>
      </div>
    </div>
  )
}
