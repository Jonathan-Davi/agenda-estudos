import { useMemo, useRef, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router'
import { Check, X } from 'lucide-react'
import { Button, buttonClass } from '@/components/ui/Button'
import { TextArea } from '@/components/ui/Field'
import { PageLoading } from '@/components/ui/PageLoading'
import { useQuestions, useTopics } from '@/db/hooks'
import { answerQuestion, type BatteryLog } from '@/db/repos'
import type { Question } from '@/db/types'
import { toISODate } from '@/lib/dates'
import { percent } from '@/lib/format'
import { summarize, type BatteryAnswer } from './battery'
import { DIFFICULTY_LABEL } from './labels'

/** Resolve uma bateria, uma questão por vez. Os ids vêm da navegação (history.state): sem eles volta para a matéria; recarregar com eles reinicia a bateria. */
export function SolvePage() {
  const { id } = useParams()
  const location = useLocation()
  const ids = (location.state as { ids?: string[] } | null)?.ids
  const questions = useQuestions(id)
  const topics = useTopics(id)

  if (!ids || ids.length === 0) return <Navigate to={`/materias/${id}?aba=questoes`} replace />
  if (questions === undefined || topics === undefined) return <PageLoading />
  return <Solve key={location.key} subjectId={id!} ids={ids} questions={questions} topicTitle={new Map(topics.map((t) => [t.id, t.title]))} />
}

interface SolveProps {
  subjectId: string
  ids: string[]
  questions: Question[]
  topicTitle: Map<string, string>
}

function Solve({ subjectId, ids, questions, topicTitle }: SolveProps) {
  const navigate = useNavigate()
  const [todayISO] = useState(() => toISODate(new Date()))
  const [pos, setPos] = useState(0)
  const [answers, setAnswers] = useState<BatteryAnswer[]>([])
  const [finished, setFinished] = useState(false)
  // Um registro de aproveitamento por tópico (chave '' = sem tópico).
  const logs = useRef(new Map<string, BatteryLog>())

  // Resposta já dada à questão atual (mostra o feedback) e escolha pendente.
  const [picked, setPicked] = useState<number | null>(null)
  const [revealed, setRevealed] = useState(false)
  const [draft, setDraft] = useState('')
  const [result, setResult] = useState<boolean | null>(null)

  const byId = useMemo(() => new Map(questions.map((q) => [q.id, q])), [questions])
  // Pula ids de questões apagadas no meio da bateria (outro aparelho, via sync).
  let at = pos
  while (at < ids.length && !byId.has(ids[at])) at++
  const current = at < ids.length ? byId.get(ids[at]) : undefined
  const existing = ids.filter((i) => byId.has(i))
  const backTo = `/materias/${subjectId}?aba=questoes`

  function record(q: Question, correct: boolean) {
    if (result !== null) return // já respondida: evita registro duplo
    const key = q.topicId ?? ''
    const log = answerQuestion(q, correct, logs.current.get(key), todayISO)
    logs.current.set(key, log)
    setAnswers((a) => [...a, { questionId: q.id, topicId: q.topicId, correct }])
    setResult(correct)
  }

  function next() {
    setPos(at + 1)
    setPicked(null)
    setRevealed(false)
    setDraft('')
    setResult(null)
    if (at + 1 >= ids.length) setFinished(true)
  }

  if (finished || !current) {
    const s = summarize(answers)
    const wrong = s.wrongIds.map((i) => byId.get(i)).filter((q): q is Question => !!q)
    return (
      <div className="flex flex-col gap-4">
        <h1 className="m-0 font-display text-xl font-bold tracking-tight">Resumo da bateria</h1>
        {s.total === 0 ? (
          <p className="m-0 rounded-3xl border border-border bg-surface p-5 text-text-2">Nenhuma questão respondida.</p>
        ) : (
          <div className="rounded-3xl border border-border bg-surface p-5">
            <p className="m-0 font-display text-3xl font-semibold">
              {s.correct}/{s.total}
              <span className="ml-2 text-base font-normal text-muted">{percent(s.correct, s.total)}% de acerto</span>
            </p>
          </div>
        )}
        {s.byTopic.length > 0 && (
          <section className="flex flex-col gap-1.5">
            <h2 className="m-0 text-[13px] font-medium text-muted">Por tópico</h2>
            {s.byTopic.map((t) => (
              <div key={t.topicId ?? 'none'} className="flex items-center gap-3 rounded-xl border border-border bg-surface-2 px-3.5 py-3 text-sm">
                <span className="min-w-0 flex-1 truncate">{(t.topicId && topicTitle.get(t.topicId)) || 'Sem tópico'}</span>
                <span className="font-semibold tabular-nums">
                  {t.correct}/{t.total}
                </span>
              </div>
            ))}
          </section>
        )}
        {wrong.length > 0 && (
          <section className="flex flex-col gap-1.5">
            <h2 className="m-0 text-[13px] font-medium text-muted">Questões erradas</h2>
            {wrong.map((q) => (
              <p key={q.id} className="m-0 line-clamp-2 rounded-xl border border-border bg-surface-2 px-3.5 py-3 text-sm whitespace-pre-wrap">
                {q.statement}
              </p>
            ))}
          </section>
        )}
        <div className="flex flex-wrap gap-2">
          {wrong.length > 0 && (
            <Button
              variant="primary"
              onClick={() => navigate(`/materias/${subjectId}/questoes`, { state: { ids: wrong.map((q) => q.id) }, replace: true })}
            >
              Refazer as erradas
            </Button>
          )}
          <Link to={backTo} replace className={buttonClass('secondary')}>
            Voltar para a matéria
          </Link>
        </div>
      </div>
    )
  }

  const topic = current.topicId ? topicTitle.get(current.topicId) : undefined
  const isChoice = current.kind === 'choice'
  const answered = result !== null

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <p className="m-0 min-w-0 flex-1 truncate text-[13px] text-muted">
          {[topic, DIFFICULTY_LABEL[current.difficulty]].filter(Boolean).join(' · ')}
        </p>
        <span className="shrink-0 text-[13px] text-muted tabular-nums">
          {Math.min(answered ? answers.length : answers.length + 1, existing.length)}/{existing.length}
        </span>
        <Button onClick={() => setFinished(true)}>Encerrar</Button>
      </div>

      <article className="rounded-3xl border border-border bg-surface p-5">
        <p className="m-0 text-[17px] leading-snug font-medium whitespace-pre-wrap">{current.statement}</p>
      </article>

      {isChoice ? (
        <div className="flex flex-col gap-2" role="radiogroup" aria-label="Alternativas">
          {(current.options ?? []).map((opt, i) => {
            const isCorrect = i === current.correctIndex
            const style = answered
              ? isCorrect
                ? 'border-success bg-[#1f3a2e]'
                : i === picked
                  ? 'border-[#ff9aa8] bg-[#3a1d23]'
                  : 'border-border bg-surface-2 opacity-70'
              : i === picked
                ? 'border-accent bg-surface-3'
                : 'border-border bg-surface-2 hover:bg-surface-3'
            return (
              <button
                key={i}
                type="button"
                role="radio"
                aria-checked={picked === i}
                disabled={answered}
                onClick={() => setPicked(i)}
                className={`flex min-h-12 items-start gap-3 rounded-2xl border px-3.5 py-3 text-left text-[15px] ${style}`}
              >
                <span className="font-semibold">{String.fromCharCode(65 + i)}</span>
                <span className="min-w-0 flex-1 whitespace-pre-wrap">{opt}</span>
                {answered && isCorrect && <Check size={18} className="shrink-0 text-success" aria-label="Certa" />}
                {answered && !isCorrect && i === picked && <X size={18} className="shrink-0 text-[#ff9aa8]" aria-label="Errada" />}
              </button>
            )
          })}
        </div>
      ) : (
        <>
          {!revealed && (
            <TextArea
              rows={4}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Sua resposta (opcional)"
              aria-label="Sua resposta"
            />
          )}
          {revealed && (
            <div className="flex flex-col gap-2 rounded-3xl border border-hero-border bg-hero p-5">
              <span className="text-xs text-muted">Resposta esperada</span>
              <p className="m-0 whitespace-pre-wrap">{current.answer}</p>
            </div>
          )}
        </>
      )}

      {(isChoice ? answered : revealed) && current.explanation && (
        <div className="flex flex-col gap-1 rounded-2xl border border-border bg-surface-2 p-4">
          <span className="text-xs text-muted">Resolução</span>
          <p className="m-0 text-[15px] whitespace-pre-wrap">{current.explanation}</p>
        </div>
      )}

      {isChoice && !answered && (
        <Button
          variant="primary"
          className="min-h-14"
          disabled={picked === null}
          onClick={() => record(current, picked === current.correctIndex)}
        >
          Responder
        </Button>
      )}
      {!isChoice && !revealed && (
        <Button variant="primary" className="min-h-14" onClick={() => setRevealed(true)}>
          Ver resposta
        </Button>
      )}
      {!isChoice && revealed && !answered && (
        <div className="grid grid-cols-2 gap-2">
          <Button variant="danger" className="min-h-14" onClick={() => record(current, false)}>
            Errei
          </Button>
          <Button variant="primary" className="min-h-14" onClick={() => record(current, true)}>
            Acertei
          </Button>
        </div>
      )}
      {answered && (
        <Button variant="primary" className="min-h-14" onClick={next}>
          {at + 1 >= ids.length ? 'Ver resumo' : 'Próxima'}
        </Button>
      )}
    </div>
  )
}
