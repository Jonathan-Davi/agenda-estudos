import { useState } from 'react'
import { Check, ChevronRight, X } from 'lucide-react'
import type { Question, Topic } from '@/db/types'
import { DIFFICULTY_LABEL, KIND_LABEL } from './labels'
import { groupByTopic } from './groupByTopic'
import { QuestionDialog } from './QuestionDialog'

interface Props {
  subjectId: string
  questions: Question[]
  topics: Topic[]
}

/** Banco de questões da matéria: grupos por tópico (recolhidos); tocar numa linha abre a edição. */
export function QuestionBank({ subjectId, questions, topics }: Props) {
  const [editing, setEditing] = useState<Question | null>(null)
  const groups = groupByTopic(questions, topics)

  return (
    <section className="flex flex-col gap-2">
      <h3 className="m-0 text-[13px] font-medium text-muted">Banco de questões</h3>
      {groups.length === 0 ? (
        <p className="m-0 rounded-xl border border-border bg-surface-2 p-4 text-sm text-muted">
          Nenhuma questão no banco. Crie uma em “Nova questão” para resolvê-las em baterias.
        </p>
      ) : (
        groups.map((g) => (
          <details key={g.topicId ?? 'sem-topico'} className="group rounded-xl border border-border bg-surface-2">
            <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 px-3.5 py-2 text-sm [&::-webkit-details-marker]:hidden">
              <ChevronRight size={16} aria-hidden="true" className="shrink-0 text-muted transition-transform group-open:rotate-90" />
              <span className="min-w-0 flex-1 truncate">{g.title}</span>
              <span className="text-xs text-muted tabular-nums">{g.questions.length}</span>
            </summary>
            <ul className="m-0 flex list-none flex-col gap-1 p-1.5 pt-0">
              {g.questions.map((q) => (
                <li key={q.id}>
                  <button
                    onClick={() => setEditing(q)}
                    className="flex w-full flex-col gap-1 rounded-lg bg-surface px-3 py-2.5 text-left hover:bg-surface-3"
                  >
                    <span className="line-clamp-2 text-sm whitespace-pre-wrap">{q.statement}</span>
                    <span className="flex items-center gap-2 text-[11px] text-muted">
                      <span>{KIND_LABEL[q.kind]}</span>
                      <span>·</span>
                      <span>{DIFFICULTY_LABEL[q.difficulty]}</span>
                      {q.lastResult === 'correct' && (
                        <Check size={14} aria-label="Acertou na última vez" className="ml-auto text-success" />
                      )}
                      {q.lastResult === 'wrong' && (
                        <X size={14} aria-label="Errou na última vez" className="ml-auto text-[#E07A8B]" />
                      )}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </details>
        ))
      )}
      <QuestionDialog open={editing !== null} subjectId={subjectId} topics={topics} question={editing} onClose={() => setEditing(null)} />
    </section>
  )
}
