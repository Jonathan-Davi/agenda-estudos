import { useState } from 'react'
import { Link } from 'react-router'
import { Layers, Plus } from 'lucide-react'
import { buttonClass } from '@/components/ui/Button'
import { useFlashcards } from '@/db/hooks'
import type { Flashcard, Topic } from '@/db/types'
import { toISODate } from '@/lib/dates'
import { FlashcardDialog } from './FlashcardDialog'
import { dueLabel } from './format'

/** Aba "Cartões" da matéria: resumo, botão de estudar e a lista para editar. */
export function FlashcardsPanel({ subjectId, topics }: { subjectId: string; topics: Topic[] }) {
  const cards = useFlashcards(subjectId)
  const [creating, setCreating] = useState(false)
  const [editing, setEditing] = useState<Flashcard | null>(null)

  if (!cards) return null
  const todayISO = toISODate(new Date())
  const due = cards.filter((c) => c.dueDate <= todayISO).length
  const topicTitle = new Map(topics.map((t) => [t.id, t.title]))

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="mr-auto text-sm text-muted">
          {cards.length === 0
            ? 'Nenhum cartão ainda.'
            : `${cards.length} ${cards.length === 1 ? 'cartão' : 'cartões'} · ${due} para hoje`}
        </span>
        <button onClick={() => setCreating(true)} className={buttonClass('secondary')}>
          <Plus size={16} aria-hidden="true" /> Novo cartão
        </button>
        {due > 0 && (
          <Link to={`/cartoes?materia=${subjectId}`} className={buttonClass('primary')}>
            <Layers size={16} aria-hidden="true" /> Estudar {due}
          </Link>
        )}
      </div>

      {cards.length === 0 ? (
        <p className="rounded-xl border border-border bg-surface-2 p-4 text-sm text-muted">
          Cartões são perguntas e respostas para memorizar (prazos, artigos de lei, fórmulas). Você estuda os do dia e,
          conforme acerta, eles voltam em intervalos cada vez maiores.
        </p>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
          {cards.map((c) => (
            <li key={c.id}>
              <button
                onClick={() => setEditing(c)}
                className="flex w-full flex-col gap-0.5 rounded-xl border border-border bg-surface-2 px-3.5 py-3 text-left hover:bg-surface-3"
              >
                <span className="line-clamp-2 text-[15px] font-medium">{c.front}</span>
                <span className="line-clamp-1 text-[13px] text-muted">{c.back}</span>
                <span className="mt-1 text-xs text-muted">
                  {[dueLabel(c.dueDate), c.topicId && topicTitle.get(c.topicId)].filter(Boolean).join(' · ')}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      <FlashcardDialog open={creating} subjectId={subjectId} topics={topics} onClose={() => setCreating(false)} />
      <FlashcardDialog
        open={editing !== null}
        subjectId={subjectId}
        topics={topics}
        card={editing}
        onClose={() => setEditing(null)}
      />
    </div>
  )
}
