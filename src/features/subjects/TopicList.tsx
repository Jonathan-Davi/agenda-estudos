import { useState, type FormEvent } from 'react'
import { Check, FileDown, Plus } from 'lucide-react'
import { createTopic, cycleTopicStatus } from '@/db/repos'
import type { Topic, TopicStatus } from '@/db/types'
import { TopicEditDialog } from './TopicEditDialog'
import { ImportSyllabusDialog } from './ImportSyllabusDialog'
import { NEXT_STATUS, STATUS_LABEL } from './topicStatus'
import { useNextReviews } from '@/db/hooks'
import { daysUntil } from '@/lib/format'
import { FormError } from '@/components/ui/FormError'
import { useSaving } from '@/lib/useSaving'
import { useBecameTrue } from '@/lib/useBecameTrue'

interface TopicListProps {
  subjectId: string
  color: string
  topics: Topic[]
}

export function TopicList({ subjectId, color, topics }: TopicListProps) {
  const [newTitle, setNewTitle] = useState('')
  const [editing, setEditing] = useState<Topic | null>(null)
  const [importing, setImporting] = useState(false)
  const { saving, error: saveError, guard } = useSaving()
  const nextReviews = useNextReviews(subjectId)

  async function handleAdd(e: FormEvent) {
    e.preventDefault()
    if (!newTitle.trim()) return
    await createTopic(subjectId, newTitle)
    setNewTitle('')
  }

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between pb-1">
        <span className="text-[13px] text-muted">Conteúdo programático</span>
        <button
          onClick={() => setImporting(true)}
          className="flex min-h-11 items-center gap-1.5 text-[13px] font-semibold text-text hover:text-white"
        >
          <FileDown size={16} aria-hidden="true" /> Importar do edital
        </button>
      </div>

      {topics.length === 0 && (
        <p className="rounded-xl border border-border bg-surface-2 p-4 text-sm text-muted">
          Nenhum tópico ainda. Adicione abaixo ou cole o conteúdo do edital em "Importar do edital".
        </p>
      )}

      {topics.map((t) => (
        <div key={t.id} className="flex items-center gap-1 rounded-xl border border-border bg-surface-2 pr-3">
          <button
            onClick={() => cycleTopicStatus(t.id)}
            aria-label={`${t.title}: ${STATUS_LABEL[t.status]}. Mudar para ${STATUS_LABEL[NEXT_STATUS[t.status]]}`}
            className="flex size-12 shrink-0 items-center justify-center"
          >
            <StatusDot status={t.status} color={color} />
          </button>
          <button
            onClick={() => setEditing(t)}
            className={`min-h-12 min-w-0 flex-1 truncate text-left text-sm ${t.status === 'done' ? 'text-muted' : 'text-text'}`}
          >
            {t.title}
          </button>
          {t.status === 'doing' && (
            <span className="shrink-0 text-[11px] font-semibold" style={{ color }}>
              Estudando
            </span>
          )}
          {t.status === 'done' && nextReviews?.get(t.id) && (
            <ReviewLabel dueDate={nextReviews.get(t.id)!.dueDate} />
          )}
        </div>
      ))}

      <form onSubmit={guard(handleAdd)} className="mt-1 flex gap-2">
        <label htmlFor="new-topic" className="sr-only">
          Novo tópico
        </label>
        <input
          id="new-topic"
          value={newTitle}
          onChange={(e) => setNewTitle(e.target.value)}
          placeholder="Adicionar tópico"
          className="h-11 min-w-0 flex-1 rounded-xl border border-dashed border-border bg-transparent px-3 text-sm text-text placeholder:text-muted focus:border-muted focus:outline-none"
        />
        <button
          type="submit"
          aria-label="Adicionar tópico"
          disabled={!newTitle.trim() || saving}
          className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-surface-3 text-text disabled:opacity-40"
        >
          <Plus size={18} aria-hidden="true" />
        </button>
      </form>
      <FormError message={saveError} />

      <TopicEditDialog topic={editing} onClose={() => setEditing(null)} />
      <ImportSyllabusDialog open={importing} subjectId={subjectId} onClose={() => setImporting(false)} />
    </div>
  )
}

function StatusDot({ status, color }: { status: TopicStatus; color: string }) {
  const justDone = useBecameTrue(status === 'done')
  if (status === 'done') {
    return (
      <span className={`flex size-[22px] items-center justify-center rounded-full bg-success ${justDone ? 'animate-pop' : ''}`}>
        <Check size={14} strokeWidth={3} className={`text-bg ${justDone ? 'check-draw' : ''}`} aria-hidden="true" />
      </span>
    )
  }
  return (
    <span
      className="size-[22px] rounded-full border-2"
      style={status === 'doing' ? { borderColor: color } : { borderColor: '#3A3F4B' }}
    />
  )
}

/** "revisar hoje", "revisar em 6 dias" ou "revisão atrasada". */
function ReviewLabel({ dueDate }: { dueDate: string }) {
  const days = daysUntil(dueDate)
  const text = days < 0 ? 'revisão atrasada' : days === 0 ? 'revisar hoje' : days === 1 ? 'revisar amanhã' : `revisar em ${days} dias`
  return (
    <span className={`shrink-0 text-[11px] ${days <= 0 ? 'font-semibold text-[#E8D16F]' : 'text-muted'}`}>{text}</span>
  )
}
