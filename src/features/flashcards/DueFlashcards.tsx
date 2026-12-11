import { Link } from 'react-router'
import { ChevronRight, Layers } from 'lucide-react'
import { useDueFlashcards } from '@/db/hooks'

/** Atalho na tela Hoje para os cartões do dia. Não aparece quando não há nenhum. */
export function DueFlashcards({ todayISO }: { todayISO: string }) {
  const due = useDueFlashcards(todayISO)
  if (!due || due.length === 0) return null

  const subjects = [...new Map(due.map((d) => [d.subject.id, d.subject])).values()]
  const names = subjects.map((s) => s.name)
  const detail = names.length <= 2 ? names.join(' e ') : `${names.slice(0, 2).join(', ')} e mais ${names.length - 2}`

  return (
    <Link
      to="/cartoes"
      className="flex items-center gap-3 rounded-2xl border border-border bg-surface-2 py-2.5 pr-2 pl-3.5 hover:bg-surface-3"
      aria-label={`Estudar ${due.length} ${due.length === 1 ? 'cartão' : 'cartões'} de hoje`}
    >
      <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-surface-3 text-text-2" aria-hidden="true">
        <Layers size={18} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-[15px] font-semibold">
          {due.length} {due.length === 1 ? 'cartão' : 'cartões'} para hoje
        </span>
        <span className="flex items-center gap-1.5 truncate text-xs text-muted">
          <span className="flex shrink-0 gap-0.5" aria-hidden="true">
            {subjects.slice(0, 4).map((s) => (
              <span key={s.id} className="size-2 rounded-[2px]" style={{ background: s.color }} />
            ))}
          </span>
          <span className="truncate">{detail}</span>
        </span>
      </span>
      <ChevronRight size={18} className="shrink-0 text-muted" aria-hidden="true" />
    </Link>
  )
}
