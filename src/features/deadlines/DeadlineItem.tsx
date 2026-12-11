import { Check } from 'lucide-react'
import { updateDeadline } from '@/db/repos'
import type { Deadline } from '@/db/types'
import { formatDaysUntil, formatShortDate } from '@/lib/format'
import { DEADLINE_KINDS } from './deadlineKinds'

interface DeadlineItemProps {
  deadline: Deadline
  subjectName?: string
  onEdit: () => void
}

/** Linha de prazo: marcar como feito, tipo, título, matéria e quando vence. */
export function DeadlineItem({ deadline: d, subjectName, onEdit }: DeadlineItemProps) {
  const kind = DEADLINE_KINDS[d.kind]
  return (
    <div className={`flex items-center gap-1 rounded-xl border border-border bg-surface pr-3 ${d.done ? 'opacity-50' : ''}`}>
      <button
        onClick={() => updateDeadline(d.id, { done: !d.done })}
        aria-label={d.done ? `${d.title}: feito. Desmarcar` : `Marcar ${d.title} como feito`}
        className="flex size-12 shrink-0 items-center justify-center"
      >
        <span
          className={`flex size-[22px] items-center justify-center rounded-md border-2 ${d.done ? 'border-success bg-success' : 'border-[#3A3F4B]'}`}
        >
          {d.done && <Check size={14} strokeWidth={3} className="text-bg" aria-hidden="true" />}
        </span>
      </button>
      <button onClick={onEdit} className="flex min-h-14 min-w-0 flex-1 flex-col justify-center gap-0.5 py-2 text-left">
        <span className="flex items-center gap-2">
          <span
            className="shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-bold tracking-[0.5px] text-bg uppercase"
            style={{ background: kind.color }}
          >
            {kind.label}
          </span>
          <span className={`truncate text-sm font-medium ${d.done ? 'line-through' : ''}`}>{d.title}</span>
        </span>
        {subjectName && <span className="truncate text-xs text-muted">{subjectName}</span>}
      </button>
      <span className="flex shrink-0 flex-col items-end text-xs">
        <span className="text-text-2">{formatShortDate(d.date)}</span>
        {!d.done && <span className="text-muted">{formatDaysUntil(d.date)}</span>}
      </span>
    </div>
  )
}
