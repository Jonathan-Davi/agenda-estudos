import { useState } from 'react'
import { Play, Plus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { deleteQuestionLog } from '@/db/repos'
import type { Question, QuestionLog, Topic } from '@/db/types'
import { formatShortDate, percent } from '@/lib/format'
import { accuracyByTopic } from './questionStats'
import { QuestionBank } from './QuestionBank'
import { QuestionDialog } from './QuestionDialog'

interface QuestionsPanelProps {
  logs: QuestionLog[]
  topics: Topic[]
  questions: Question[]
  subjectId: string
  onRegister: () => void
  /** Abre a bateria de questões. */
  onSolve: () => void
}

/** Aba Questões da matéria: aproveitamento por tópico e histórico de registros. */
export function QuestionsPanel({ logs, topics, questions, subjectId, onRegister, onSolve }: QuestionsPanelProps) {
  const [creating, setCreating] = useState(false)
  const topicTitle = new Map(topics.map((t) => [t.id, t.title]))
  const byTopic = accuracyByTopic(logs)
  const history = [...logs].sort((a, b) => b.date.localeCompare(a.date))

  async function handleDelete(l: QuestionLog) {
    if (!window.confirm(`Apagar o registro de ${l.correct}/${l.total} questões de ${formatShortDate(l.date)}?`)) return
    await deleteQuestionLog(l.id)
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap gap-2">
        <Button variant="primary" onClick={onSolve} disabled={questions.length === 0}>
          <Play size={16} aria-hidden="true" /> Resolver questões
        </Button>
        <Button onClick={() => setCreating(true)}>
          <Plus size={16} aria-hidden="true" /> Nova questão
        </Button>
      </div>

      <Button onClick={onRegister} className="self-start">
        <Plus size={16} aria-hidden="true" /> Registrar questões
      </Button>

      {logs.length === 0 ? (
        <p className="m-0 rounded-xl border border-border bg-surface-2 p-4 text-sm text-muted">
          Nenhuma questão registrada. Depois de resolver uma lista, registre quantas fez e quantas acertou para acompanhar o
          aproveitamento por tópico.
        </p>
      ) : (
        <>
          {byTopic.length > 1 || byTopic[0]?.topicId !== null ? (
            <section className="flex flex-col gap-2">
              <h3 className="m-0 text-[13px] font-medium text-muted">Por tópico (pior aproveitamento primeiro)</h3>
              {byTopic.map((a) => {
                const p = percent(a.correct, a.total)
                return (
                  <div key={a.topicId ?? 'sem-topico'} className="flex flex-col gap-1.5 rounded-xl border border-border bg-surface-2 px-3.5 py-3">
                    <div className="flex items-baseline gap-3 text-sm">
                      <span className="min-w-0 flex-1 truncate">
                        {a.topicId ? (topicTitle.get(a.topicId) ?? 'Tópico apagado') : 'Sem tópico'}
                      </span>
                      <span className="text-xs text-muted tabular-nums">
                        {a.correct}/{a.total}
                      </span>
                      <span className="w-10 text-right font-semibold tabular-nums">{p}%</span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-surface-3" aria-hidden="true">
                      <div className="h-full rounded-full" style={{ width: `${p}%`, background: rateColor(p) }} />
                    </div>
                  </div>
                )
              })}
            </section>
          ) : null}

          <section className="flex flex-col gap-1.5">
            <h3 className="m-0 mb-0.5 text-[13px] font-medium text-muted">Histórico</h3>
            {history.map((l) => (
              <div key={l.id} className="flex items-center gap-3 rounded-xl border border-border bg-surface-2 py-1 pr-1 pl-3.5 text-sm">
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="text-text-2">{formatShortDate(l.date)}</span>
                  {l.topicId && <span className="truncate text-xs text-muted">{topicTitle.get(l.topicId) ?? 'Tópico apagado'}</span>}
                </span>
                <span className="text-muted tabular-nums">
                  {l.correct}/{l.total}
                </span>
                <span className="w-10 text-right font-semibold tabular-nums">{percent(l.correct, l.total)}%</span>
                <button
                  aria-label={`Apagar registro de ${formatShortDate(l.date)}`}
                  onClick={() => handleDelete(l)}
                  className="flex size-11 items-center justify-center rounded-lg text-muted hover:bg-surface-3 hover:text-[#ff9aa8]"
                >
                  <Trash2 size={16} aria-hidden="true" />
                </button>
              </div>
            ))}
          </section>
        </>
      )}

      <QuestionBank subjectId={subjectId} questions={questions} topics={topics} />
      <QuestionDialog open={creating} subjectId={subjectId} topics={topics} onClose={() => setCreating(false)} />
    </div>
  )
}

/** Abaixo de 60%: atenção; até 75%: razoável; acima: bom. Cores com contraste no fundo escuro. */
function rateColor(p: number) {
  if (p < 60) return '#E07A8B'
  if (p < 75) return '#E8D16F'
  return '#7BC8A4'
}
