import { useNavigate } from 'react-router'
import { Check, Clock } from 'lucide-react'
import { useDueReviews } from '@/db/hooks'
import { completeReview, postponeReview, reviewNumber } from '@/db/repos'
import { daysUntil } from '@/lib/format'
import { useTimerStore } from '@/stores/timerStore'
import { isIdle } from '@/features/timer/timerMachine'

/** Revisões que vencem hoje ou estão atrasadas. Não aparece quando não há nenhuma. */
export function DueReviews({ todayISO }: { todayISO: string }) {
  const due = useDueReviews(todayISO)
  const navigate = useNavigate()
  const timer = useTimerStore()

  if (!due || due.length === 0) return null

  function study(subjectId: string, topicId: string) {
    if (isIdle(timer.timer) && timer.timer.phase === 'focus') {
      timer.setSubject(subjectId)
      timer.setTopic(topicId)
    }
    navigate('/timer')
  }

  return (
    <section className="flex flex-col gap-2.5" aria-labelledby="revisoes-hoje">
      <div className="flex items-baseline justify-between">
        <h2 id="revisoes-hoje" className="m-0 text-[11px] font-medium tracking-[0.08em] text-muted uppercase">
          Revisões
        </h2>
        <span className="text-[13px] text-muted">
          {due.length} {due.length === 1 ? 'pendente' : 'pendentes'}
        </span>
      </div>

      {due.map(({ review, topic, subject }) => {
        const late = -daysUntil(review.dueDate)
        const n = reviewNumber(review, topic)
        const details = [
          late > 0 ? `Atrasada ${late} ${late === 1 ? 'dia' : 'dias'}` : null,
          n ? `${n}ª revisão` : 'Revisão',
          subject.name,
        ]
          .filter(Boolean)
          .join(' · ')

        return (
          <div key={review.id} className="flex items-center gap-1 rounded-2xl border border-border bg-surface-2 py-1 pr-1 pl-3.5">
            <span className="w-1 self-stretch rounded" style={{ background: subject.color }} aria-hidden="true" />
            <button
              onClick={() => study(subject.id, topic.id)}
              aria-label={`Estudar ${topic.title} no timer`}
              className="flex min-h-12 min-w-0 flex-1 flex-col justify-center gap-0.5 px-2 text-left"
            >
              <span className="w-full truncate text-[15px] font-semibold">{topic.title}</span>
              <span className={`w-full truncate text-xs ${late > 0 ? 'text-[#E8D16F]' : 'text-muted'}`}>{details}</span>
            </button>
            <button
              onClick={() => postponeReview(review.id)}
              aria-label={`Adiar revisão de ${topic.title} para amanhã`}
              title="Adiar para amanhã"
              className="flex size-11 shrink-0 items-center justify-center rounded-xl text-muted hover:bg-surface-3 hover:text-text"
            >
              <Clock size={18} aria-hidden="true" />
            </button>
            <button
              onClick={() => completeReview(review.id)}
              aria-label={`Marcar revisão de ${topic.title} como feita`}
              title="Feita"
              className="flex size-11 shrink-0 items-center justify-center rounded-xl text-success hover:bg-surface-3"
            >
              <Check size={20} strokeWidth={2.5} aria-hidden="true" />
            </button>
          </div>
        )
      })}
    </section>
  )
}
