import { useMemo, useRef } from 'react'
import { Link, useNavigate } from 'react-router'
import { addDays, endOfDay, format, startOfDay } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { Check, Flame, Play, Settings, Sparkles } from 'lucide-react'
import { PageHeader } from '@/components/ui/PageHeader'
import { PageLoading } from '@/components/ui/PageLoading'
import { Button, buttonClass } from '@/components/ui/Button'
import { useBlocks, useDeadlines, useSessions, useSubjects, useTopicsByIds, useTracks } from '@/db/hooks'
import { blockMinutes } from '@/db/repos'
import { toISODate } from '@/lib/dates'
import { formatMinutes } from '@/lib/format'
import { useNow } from '@/lib/useNow'
import { useTimerStore } from '@/stores/timerStore'
import { displayMs, formatClock, isIdle, isRunning } from '@/features/timer/timerMachine'
import { TrackTag } from '@/features/subjects/TrackTag'
import { DueReviews } from '@/features/reviews/DueReviews'
import { DueFlashcards } from '@/features/flashcards/DueFlashcards'
import { allocateBlocks, computeStreak, currentOrNextBlock, nextEventPerTrack, sessionDay } from './todayStats'

const iconLink =
  'flex size-11 items-center justify-center rounded-xl border border-border bg-surface text-text-2 hover:text-text'

const AssistantLink = () => (
  <Link to="/assistente" aria-label="Assistente" className={iconLink}>
    <Sparkles size={20} aria-hidden="true" />
  </Link>
)

const SettingsLink = () => (
  <Link to="/ajustes" aria-label="Ajustes" className={iconLink}>
    <Settings size={20} aria-hidden="true" />
  </Link>
)

/** Até quantos dias para trás a sequência de estudo é procurada. */
const STREAK_LOOKBACK_DAYS = 120

export function TodayPage() {
  const navigate = useNavigate()
  const now = useNow(true, 30_000)
  const todayISO = toISODate(new Date(now))
  const [lookbackFrom, dayEnd] = useMemo(
    () => [startOfDay(addDays(new Date(), -STREAK_LOOKBACK_DAYS)).toISOString(), endOfDay(new Date()).toISOString()],
    // Recalcula quando o dia muda (app aberto na virada da meia-noite).
    [todayISO],
  )

  const tracks = useTracks()
  const subjects = useSubjects({ includeArchived: true })
  const sessions = useSessions(lookbackFrom, dayEnd)
  const blocks = useBlocks(todayISO)
  const deadlines = useDeadlines(todayISO, '9999-12-31')
  const topics = useTopicsByIds((blocks ?? []).flatMap((b) => (b.topicId ? [b.topicId] : [])))
  const timer = useTimerStore()
  // Blocos já feitos quando a tela abriu: esses não animam o check.
  const doneAtOpen = useRef<Set<string> | null>(null)

  // "Sexta, 11 de dezembro": sem o "-feira", para caber numa linha em maiúsculas.
  const dateLabel = format(new Date(now), "EEEE, d 'de' MMMM", { locale: ptBR }).replace('-feira', '')
  const header = (
    <PageHeader
      title="Hoje"
      subtitle={dateLabel.charAt(0).toUpperCase() + dateLabel.slice(1)}
      action={
        <div className="flex items-center gap-2">
          <AssistantLink />
          <SettingsLink />
        </div>
      }
    />
  )

  if (!tracks || !subjects || !sessions || !blocks || !deadlines) {
    return (
      <>
        {header}
        <PageLoading />
      </>
    )
  }

  if (tracks.length === 0) {
    return (
      <>
        {header}
        <div className="flex flex-col items-start gap-3 rounded-2xl border border-border bg-surface p-5">
          <h2 className="m-0 font-display text-lg font-semibold">Bem-vindo à sua agenda de estudos</h2>
          <p className="m-0 text-sm text-muted">
            Comece cadastrando uma trilha (o semestre ou o concurso) e as matérias dela. Depois, planeje a semana na
            Agenda e use o Timer para registrar o tempo.
          </p>
          <div className="flex flex-wrap gap-2">
            <Link to="/materias" className={buttonClass('primary')}>
              Criar trilha
            </Link>
            <Link to="/ajustes" className={buttonClass('ghost')}>
              Ver com dados de exemplo
            </Link>
          </div>
        </div>
      </>
    )
  }

  const subjectById = new Map(subjects.map((s) => [s.id, s]))
  const todaySessions = sessions.filter((s) => sessionDay(s) === todayISO)
  const streak = computeStreak(new Set(sessions.map(sessionDay)), todayISO)
  const events = nextEventPerTrack(tracks, subjects, deadlines, todayISO)
  const progress = allocateBlocks(blocks, todaySessions)
  const nowHHmm = format(new Date(now), 'HH:mm')
  const nextBlock = currentOrNextBlock(progress, nowHHmm)
  doneAtOpen.current ??= new Set(progress.filter((p) => p.done).map((p) => p.block.id))

  const studiedTotal = todaySessions.reduce((sum, s) => sum + s.durationMinutes, 0)
  const plannedTotal = progress.reduce((sum, p) => sum + blockMinutes(p.block), 0)
  const bySubject = [...groupMinutes(todaySessions)].sort((a, b) => b[1] - a[1])
  const barTotal = Math.max(studiedTotal, plannedTotal)

  const timerActive = !isIdle(timer.timer) || timer.timer.phase === 'break'

  function handleStudy() {
    if (!timerActive && nextBlock) {
      timer.setSubject(nextBlock.subjectId)
      timer.setTopic(nextBlock.topicId ?? null)
    }
    navigate('/timer')
  }

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Hoje"
        subtitle={dateLabel.charAt(0).toUpperCase() + dateLabel.slice(1)}
        action={
          <div className="flex items-center gap-2">
            {streak > 0 && (
              <span
                role="img"
                aria-label={`${streak} ${streak === 1 ? 'dia' : 'dias seguidos'} de estudo`}
                title="Dias seguidos de estudo"
                className="flex h-11 items-center gap-1.5 rounded-full border border-border bg-surface px-3 text-[13px] font-semibold whitespace-nowrap"
              >
                <Flame size={16} className="text-concurso" aria-hidden="true" />
                {streak} {streak === 1 ? 'dia' : 'dias'}
              </span>
            )}
            <AssistantLink />
            <SettingsLink />
          </div>
        }
      />

      {events.length > 0 && (
        <div className="-mt-1 grid grid-cols-2 gap-2.5">
          {events.slice(0, 4).map((e) => (
            <div key={e.track.id} className="flex min-w-0 flex-col gap-1 rounded-2xl border border-border bg-surface px-3.5 py-3">
              <div className="truncate leading-tight">
                <TrackTag type={e.track.type}>{e.track.name}</TrackTag>
              </div>
              <span className="truncate text-[13px] text-text-2">{e.title}</span>
              <span className="font-display text-2xl font-semibold">
                {e.days === 0 ? 'hoje' : e.days === 1 ? 'amanhã' : `${e.days} dias`}
              </span>
            </div>
          ))}
        </div>
      )}

      <section
        className="flex flex-col gap-3 rounded-2xl border border-hero-border bg-hero p-4"
        aria-label="Tempo estudado hoje"
      >
        <div className="flex items-end justify-between gap-3">
          <div className="flex flex-col gap-0.5">
            <span className="text-[13px] text-text-2">Estudado hoje</span>
            <span className="flex items-baseline gap-1.5">
              <strong className="font-display text-[34px] leading-none font-semibold tracking-[-0.04em]">
                {formatMinutes(studiedTotal)}
              </strong>
              {plannedTotal > 0 && <span className="text-sm text-muted">de {formatMinutes(plannedTotal)}</span>}
            </span>
          </div>
          {plannedTotal > 0 && (
            <span className="pb-1 text-[13px] font-medium text-accent-text tabular-nums">
              {Math.min(100, Math.round((studiedTotal / plannedTotal) * 100))}%
            </span>
          )}
        </div>
        <div className="flex h-1.5 gap-0.5 overflow-hidden rounded-full bg-hero-track" aria-hidden="true">
          {barTotal > 0 &&
            bySubject.map(([id, min]) => (
              <div key={id} style={{ width: `${(min / barTotal) * 100}%`, background: subjectById.get(id)?.color }} />
            ))}
        </div>
        {bySubject.length > 0 ? (
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
            {bySubject.map(([id, min]) => (
              <span key={id} className="flex items-center gap-1.5">
                <span className="size-2 rounded-[2px]" style={{ background: subjectById.get(id)?.color }} />
                {subjectById.get(id)?.name ?? 'Matéria apagada'} {formatMinutes(min)}
              </span>
            ))}
          </div>
        ) : (
          <span className="text-xs text-muted">Nenhuma sessão ainda hoje.</span>
        )}
      </section>

      <button onClick={handleStudy} className={buttonClass('primary', 'h-14 rounded-2xl text-base')}>
        <Play size={18} fill="currentColor" aria-hidden="true" />
        {timerActive ? (
          <span>
            Voltar ao timer
            {isRunning(timer.timer) && (
              <span className="ml-2 tabular-nums opacity-70">
                {formatClock(displayMs(timer.timer, now, timer.settings), timer.timer.mode === 'pomodoro')}
              </span>
            )}
          </span>
        ) : nextBlock ? (
          `Estudar ${subjectById.get(nextBlock.subjectId)?.name ?? ''}`
        ) : (
          'Começar a estudar'
        )}
      </button>

      <DueReviews todayISO={todayISO} />

      <DueFlashcards todayISO={todayISO} />

      <section className="flex flex-col gap-2.5">
        <div className="flex items-baseline justify-between">
          <h2 className="m-0 text-[11px] font-medium tracking-[0.08em] text-muted uppercase">Planejado para hoje</h2>
          <Link to="/agenda" className="text-[13px] text-muted hover:text-text">
            Ver agenda
          </Link>
        </div>

        {progress.length === 0 ? (
          <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-surface-2 p-4">
            <span className="text-sm text-muted">Nenhum bloco planejado para hoje.</span>
            <Button onClick={() => navigate('/agenda')}>Planejar</Button>
          </div>
        ) : (
          progress.map(({ block: b, done, studied }) => {
            const subj = subjectById.get(b.subjectId)
            const isNow = b.start <= nowHHmm && nowHHmm < b.end
            return (
              <div
                key={b.id}
                className={`flex items-center gap-3 rounded-2xl border border-border bg-surface-2 px-3.5 py-3 ${done ? 'opacity-60' : ''}`}
              >
                <span className="w-1 self-stretch rounded" style={{ background: subj?.color ?? '#9AA0AA' }} aria-hidden="true" />
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="text-xs text-muted">
                    <span className="font-mono text-[11px]">
                      {b.start} – {b.end}
                    </span>
                    {isNow && !done && <span className="ml-2 font-semibold text-accent-text">agora</span>}
                    {!done && studied > 0 && ` · ${formatMinutes(studied)} feitos`}
                  </span>
                  <span className="truncate text-[15px] font-semibold">{subj?.name ?? 'Matéria apagada'}</span>
                  {b.topicId && topics?.get(b.topicId) && (
                    <span className="truncate text-[13px] text-text-2">{topics.get(b.topicId)?.title}</span>
                  )}
                </div>
                {done && <DoneCheck animate={!doneAtOpen.current?.has(b.id)} />}
              </div>
            )
          })
        )}
      </section>
    </div>
  )
}

function groupMinutes(sessions: { subjectId: string; durationMinutes: number }[]) {
  const map = new Map<string, number>()
  for (const s of sessions) map.set(s.subjectId, (map.get(s.subjectId) ?? 0) + s.durationMinutes)
  return map
}

/** Check de bloco feito; anima quando o bloco é concluído com a tela aberta. */
function DoneCheck({ animate }: { animate: boolean }) {
  const justDone = animate
  return (
    <span
      className={`flex size-6 items-center justify-center rounded-full bg-success ${justDone ? 'animate-pop' : ''}`}
      role="img"
      aria-label="Feito"
    >
      <Check size={15} strokeWidth={3} className={`text-bg ${justDone ? 'check-draw' : ''}`} aria-hidden="true" />
    </span>
  )
}
