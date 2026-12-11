import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { ChevronLeft, Pencil } from 'lucide-react'
import { buttonClass } from '@/components/ui/Button'
import { PageLoading } from '@/components/ui/PageLoading'
import { useDueFlashcards, useSubject, useTopics } from '@/db/hooks'
import { nextSchedule, rateFlashcard, type CardRating } from '@/db/repos'
import { toISODate } from '@/lib/dates'
import { FlashcardDialog } from './FlashcardDialog'
import { formatInterval } from './format'

const RATINGS: { value: CardRating; label: string; key: string; className: string }[] = [
  { value: 'again', label: 'Errei', key: '1', className: 'bg-[#3a1d23] text-[#ff9aa8] hover:bg-[#4a232b]' },
  { value: 'good', label: 'Lembrei', key: '2', className: 'bg-surface-3 text-text hover:bg-[#363b47]' },
  { value: 'easy', label: 'Fácil', key: '3', className: 'bg-[#1f3a2e] text-success hover:bg-[#25463a]' },
]

/**
 * Estudo dos cartões do dia (de uma matéria com ?materia=id, ou de todas).
 * A fila é montada ao abrir; cartão errado vai para o fim da fila e volta na mesma sessão.
 */
export function StudyPage() {
  const [params] = useSearchParams()
  const subjectId = params.get('materia') ?? undefined
  const [todayISO] = useState(() => toISODate(new Date()))
  const due = useDueFlashcards(todayISO, subjectId)
  const filterSubject = useSubject(subjectId)

  const [queue, setQueue] = useState<string[] | null>(null)
  const [revealed, setRevealed] = useState(false)
  const [result, setResult] = useState({ remembered: 0, missed: 0 })
  const [editing, setEditing] = useState(false)

  const byId = useMemo(() => new Map((due ?? []).map((d) => [d.card.id, d])), [due])

  // Monta a fila uma vez, com os cartões que estavam para hoje ao abrir a tela.
  useEffect(() => {
    if (queue === null && due) setQueue(due.map((d) => d.card.id))
  }, [due, queue])

  // Cartão apagado (pelo botão de editar) sai da fila.
  useEffect(() => {
    if (queue && due && queue.length > 0 && !byId.has(queue[0])) setQueue(queue.filter((id) => byId.has(id)))
  }, [queue, due, byId])

  const current = queue && queue.length > 0 ? byId.get(queue[0]) : undefined
  const topics = useTopics(current?.subject.id)
  const rated = result.remembered + result.missed

  function rate(rating: CardRating) {
    if (!current || !queue) return
    rateFlashcard(current.card.id, rating)
    const [id, ...rest] = queue
    setQueue(rating === 'again' ? [...rest, id] : rest)
    setResult((r) => (rating === 'again' ? { ...r, missed: r.missed + 1 } : { ...r, remembered: r.remembered + 1 }))
    setRevealed(false)
  }

  // Teclado: espaço mostra a resposta; 1, 2 e 3 respondem.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (editing || !current || e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return
      if (!revealed && (e.key === ' ' || e.key === 'Enter')) {
        e.preventDefault()
        setRevealed(true)
      } else if (revealed) {
        const r = RATINGS.find((x) => x.key === e.key)
        if (r) rate(r.value)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const backTo = subjectId ? `/materias/${subjectId}?aba=cartoes` : '/'
  const title = subjectId ? (filterSubject?.name ?? 'Cartões') : 'Cartões de hoje'

  if (queue === null || (subjectId && filterSubject === undefined)) return <PageLoading />

  const total = result.remembered + (queue?.length ?? 0)

  const cardHeader = current && (
    <div className="flex items-center gap-2 text-[13px] text-muted">
      <span className="size-2.5 shrink-0 rounded-[3px]" style={{ background: current.subject.color }} aria-hidden="true" />
      <span className="min-w-0 flex-1 truncate">
        {[current.subject.name, current.card.topicId && topics?.find((t) => t.id === current.card.topicId)?.title]
          .filter(Boolean)
          .join(' · ')}
      </span>
      <button
        onClick={(e) => {
          e.stopPropagation()
          setEditing(true)
        }}
        aria-label="Editar cartão"
        className="-my-2 -mr-2 flex size-10 items-center justify-center rounded-xl hover:bg-surface-3 hover:text-text"
      >
        <Pencil size={16} aria-hidden="true" />
      </button>
    </div>
  )

  return (
    <div className="flex min-h-[calc(100dvh-10rem)] flex-col gap-4">
      <div className="flex items-center gap-3">
        <Link to={backTo} aria-label="Voltar" className={buttonClass('secondary', 'w-11 shrink-0 px-0')}>
          <ChevronLeft size={18} aria-hidden="true" />
        </Link>
        <h1 className="m-0 min-w-0 flex-1 truncate font-display text-xl font-bold tracking-tight">{title}</h1>
        {current && (
          <span className="shrink-0 text-[13px] text-muted tabular-nums">
            {result.remembered + 1} de {total}
          </span>
        )}
      </div>

      {current ? (
        <>
          <div className="h-1 overflow-hidden rounded-full bg-surface-3" aria-hidden="true">
            <div className="h-full rounded-full bg-success transition-all" style={{ width: `${(result.remembered / total) * 100}%` }} />
          </div>

          {/* Cartão que vira: a frente mostra a pergunta; o verso, pergunta e resposta. Nova chave a cada
              resposta, para o próximo cartão (ou o mesmo, se errou) entrar do zero e já de frente. */}
          <div key={`${current.card.id}-${rated}`} className="flip-scene flex flex-1 animate-card-in flex-col">
            <div className={`flip-card grid flex-1 ${revealed ? 'flipped' : ''}`}>
              <article
                aria-hidden={revealed}
                onClick={() => setRevealed(true)}
                className="flip-face flex cursor-pointer flex-col gap-4 rounded-3xl border border-border bg-surface p-5 [grid-area:1/1]"
              >
                {cardHeader}
                <p className="m-0 text-xl leading-snug font-semibold whitespace-pre-wrap">{current.card.front}</p>
                <span className="mt-auto text-center text-xs text-muted">Toque no cartão para ver a resposta</span>
              </article>
              <article
                aria-hidden={!revealed}
                className="flip-face flip-back flex flex-col gap-4 rounded-3xl border border-hero-border bg-hero p-5 [grid-area:1/1]"
              >
                {cardHeader}
                <p className="m-0 text-[15px] leading-snug whitespace-pre-wrap text-muted">{current.card.front}</p>
                <hr className="m-0 border-hero-border" />
                <p className="m-0 text-lg leading-relaxed font-medium whitespace-pre-wrap" aria-live="polite">
                  {revealed ? current.card.back : ''}
                </p>
              </article>
            </div>
          </div>

          {revealed ? (
            <div className="grid animate-card-in grid-cols-3 gap-2 [animation-delay:200ms]">
              {RATINGS.map((r) => (
                <button
                  key={r.value}
                  onClick={() => rate(r.value)}
                  className={`flex min-h-14 flex-col items-center justify-center rounded-2xl px-2 font-semibold transition-colors ${r.className}`}
                >
                  <span className="text-[15px]">{r.label}</span>
                  <span className="text-xs font-normal opacity-80">{formatInterval(nextSchedule(current.card, r.value).intervalDays)}</span>
                </button>
              ))}
            </div>
          ) : (
            <button onClick={() => setRevealed(true)} className={buttonClass('primary', 'min-h-14 rounded-2xl text-[15px]')}>
              Mostrar resposta
            </button>
          )}
        </>
      ) : (
        <div className="flex flex-col items-start gap-3 rounded-3xl border border-border bg-surface p-5">
          {result.remembered + result.missed === 0 ? (
            <p className="m-0 text-text-2">Nenhum cartão para estudar hoje.</p>
          ) : (
            <>
              <p className="m-0 font-display text-xl font-semibold">Pronto por hoje!</p>
              <p className="m-0 text-text-2">
                {result.remembered === 1 ? '1 cartão estudado' : `${result.remembered} cartões estudados`}
                {result.missed > 0 && `, com ${result.missed} ${result.missed === 1 ? 'erro' : 'erros'} no caminho`}. Eles
                voltam nos próximos dias, conforme você respondeu.
              </p>
            </>
          )}
          <Link to={backTo} className={buttonClass('secondary')}>
            Voltar
          </Link>
        </div>
      )}

      {current && (
        <FlashcardDialog
          open={editing}
          subjectId={current.subject.id}
          topics={topics ?? []}
          card={editing ? current.card : null}
          onClose={() => setEditing(false)}
        />
      )}
    </div>
  )
}
