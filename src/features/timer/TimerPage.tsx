import { useMemo, useState, type CSSProperties } from 'react'
import { Link } from 'react-router'
import { endOfDay, startOfDay } from 'date-fns'
import { Pause, Play, Plus, RotateCcw, SkipForward, Square } from 'lucide-react'
import type { StudySession } from '@/db/types'
import { QuestionLogDialog } from '@/features/questions/QuestionLogDialog'
import { PageHeader } from '@/components/ui/PageHeader'
import { Segmented } from '@/components/ui/Segmented'
import { Field, Select } from '@/components/ui/Field'
import { buttonClass } from '@/components/ui/Button'
import { useSessions, useSubjects, useTopics } from '@/db/hooks'
import { SubjectSelect } from '@/features/subjects/SubjectSelect'
import { formatMinutes } from '@/lib/format'
import { useNow } from '@/lib/useNow'
import { useTimerStore } from '@/stores/timerStore'
import { askNotificationPermissionOnce } from './alerts'
import { displayMs, elapsedMs, formatClock, isIdle, isRunning, phaseDurationMs, type TimerMode } from './timerMachine'

const RING_R = 108
const RING_C = 2 * Math.PI * RING_R

export function TimerPage() {
  const store = useTimerStore()
  const { timer, settings } = store
  const running = isRunning(timer)
  const now = useNow(running)

  const subjects = useSubjects()
  const subject = subjects?.find((s) => s.id === store.subjectId)
  const topics = useTopics(subject?.id)

  const idle = isIdle(timer)
  const pomodoro = timer.mode === 'pomodoro'
  const shown = displayMs(timer, now, settings)
  const elapsed = elapsedMs(timer, now)
  const color = timer.phase === 'break' ? '#7BC8A4' : (subject?.color ?? '#6D5EE8')
  // Pomodoro: anel esvazia com o tempo restante. Livre: dá uma volta por hora.
  const progress = pomodoro ? shown / phaseDurationMs(timer, settings) : (elapsed % 3_600_000) / 3_600_000
  const phaseLabel = timer.phase === 'break' ? 'Pausa' : running ? 'Foco' : idle ? 'Pronto' : 'Pausado'
  const cycle = (timer.completedFocus % settings.longBreakEvery) + 1
  const canStart = Boolean(subject) || timer.phase === 'break'

  function handleStart() {
    askNotificationPermissionOnce()
    store.start()
  }

  function handleReset() {
    if (elapsed > 60_000 && !window.confirm('Descartar este tempo sem salvar?')) return
    store.reset()
  }

  if (subjects && subjects.length === 0) {
    return (
      <>
        <PageHeader title="Timer" />
        <div className="flex flex-col items-start gap-3 rounded-2xl border border-border bg-surface p-5">
          <p className="m-0 text-sm text-muted">Para registrar o tempo de estudo, crie uma matéria primeiro.</p>
          <Link to="/materias" className={buttonClass('primary')}>
            Ir para Matérias
          </Link>
        </div>
      </>
    )
  }

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Timer" action={pomodoro && <span className="pb-1.5 text-[13px] text-muted">Ciclo {cycle} de {settings.longBreakEvery}</span>} />

      <div className="-mt-5">
        <Segmented<TimerMode>
          label="Modo do timer"
          value={timer.mode}
          onChange={(m) => store.setMode(m)}
          options={[
            { value: 'pomodoro', label: `Pomodoro ${settings.focusMinutes}/${settings.breakMinutes}` },
            { value: 'livre', label: 'Livre' },
          ]}
        />
        {!idle && <p className="m-0 mt-1.5 text-xs text-muted">Para trocar o modo, finalize ou reinicie o timer.</p>}
        {idle && pomodoro && (
          <Link to="/ajustes#timer" className="mt-1 inline-flex min-h-9 items-center text-xs text-muted underline hover:text-text">
            Mudar os tempos do Pomodoro
          </Link>
        )}
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Matéria">
          {(id) => (
            <SubjectSelect
              id={id}
              value={subject?.id ?? ''}
              disabled={!idle}
              onChange={(v) => store.setSubject(v || null)}
            />
          )}
        </Field>
        <Field label="Tópico (opcional)">
          {(id) => (
            <Select
              id={id}
              value={store.topicId ?? ''}
              disabled={!subject}
              onChange={(e) => store.setTopic(e.target.value || null)}
            >
              <option value="">Nenhum</option>
              {topics
                ?.filter((t) => t.status !== 'done' || t.id === store.topicId)
                .map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title}
                  </option>
                ))}
            </Select>
          )}
        </Field>
      </div>

      <div className="relative size-60 self-center" role="timer" aria-label={`${phaseLabel}: ${formatClock(shown, pomodoro)}`}>
        {/* Brilho que "respira" atrás do anel enquanto o timer conta. */}
        {running && (
          <div
            className="absolute inset-4 animate-breathe rounded-full blur-2xl"
            style={{ background: color }}
            aria-hidden="true"
          />
        )}
        <svg width="240" height="240" viewBox="0 0 240 240" className="absolute inset-0 -rotate-90" aria-hidden="true">
          <circle cx="120" cy="120" r={RING_R} fill="none" stroke="#1c1d21" strokeWidth="12" />
          <circle
            // Nova chave a cada troca de fase/modo: o anel pula para o valor novo em vez de animar a volta inteira.
            key={`${timer.mode}-${timer.phase}-${idle}`}
            cx="120"
            cy="120"
            r={RING_R}
            fill="none"
            stroke={color}
            strokeWidth="12"
            strokeLinecap="round"
            strokeDasharray={RING_C}
            strokeDashoffset={RING_C * (1 - progress)}
            style={{ '--ring-c': RING_C } as CSSProperties}
            // Ao abrir a tela ou trocar de fase, o anel se desenha do zero até o ponto atual.
            className="animate-ring-in transition-[stroke-dashoffset] duration-300 ease-linear"
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-1">
          <span className="font-display text-[56px] leading-none font-semibold tracking-tight tabular-nums">
            {formatClock(shown, pomodoro)}
          </span>
          <span className="text-[13px] font-semibold tracking-[0.6px] uppercase" style={{ color: running ? color : '#9AA0AA' }}>
            {phaseLabel}
          </span>
        </div>
      </div>

      <div className="flex items-center justify-center gap-7">
        <button
          aria-label="Reiniciar sem salvar"
          onClick={handleReset}
          disabled={idle}
          className="flex size-13 items-center justify-center rounded-full bg-surface text-text disabled:opacity-30"
        >
          <RotateCcw size={20} aria-hidden="true" />
        </button>
        <button
          aria-label={running ? 'Pausar' : idle ? 'Começar' : 'Retomar'}
          onClick={running ? store.pause : handleStart}
          disabled={!canStart}
          className="flex size-19 items-center justify-center rounded-full bg-accent text-white hover:bg-accent-hover disabled:opacity-30"
        >
          {running ? <Pause size={28} fill="currentColor" aria-hidden="true" /> : <Play size={28} fill="currentColor" className="ml-1" aria-hidden="true" />}
        </button>
        {pomodoro ? (
          <button
            aria-label={timer.phase === 'focus' ? 'Encerrar foco e ir para a pausa' : 'Pular a pausa'}
            onClick={() => store.skip()}
            disabled={idle}
            className="flex size-13 items-center justify-center rounded-full bg-surface text-text disabled:opacity-30"
          >
            <SkipForward size={20} aria-hidden="true" />
          </button>
        ) : (
          <button
            aria-label="Finalizar e salvar"
            onClick={() => store.finish()}
            disabled={idle}
            className="flex size-13 items-center justify-center rounded-full bg-surface text-text disabled:opacity-30"
          >
            <Square size={18} fill="currentColor" aria-hidden="true" />
          </button>
        )}
      </div>

      <p className="-mt-2 min-h-5 text-center text-[13px] text-muted">
        {!subject && timer.phase === 'focus' && 'Escolha a matéria para começar.'}
        {subject && pomodoro && timer.phase === 'focus' && elapsed >= 60_000 && (
          <button className="underline-offset-4 hover:text-text hover:underline" onClick={() => store.finish()}>
            Finalizar agora e salvar {formatMinutes(Math.floor(elapsed / 60_000))}
          </button>
        )}
      </p>

      <TodaySessions />
    </div>
  )
}

function TodaySessions() {
  const [from, to] = useMemo(() => [startOfDay(new Date()).toISOString(), endOfDay(new Date()).toISOString()], [])
  const sessions = useSessions(from, to)
  const subjects = useSubjects({ includeArchived: true })
  const [questionsFor, setQuestionsFor] = useState<StudySession | null>(null)
  if (!sessions || sessions.length === 0) return null
  const byId = new Map(subjects?.map((s) => [s.id, s]))
  const total = sessions.reduce((sum, s) => sum + s.durationMinutes, 0)

  return (
    <section className="flex flex-col gap-2">
      <div className="flex justify-between text-[13px] text-muted">
        <span>Sessões de hoje</span>
        <span>{formatMinutes(total)} no total</span>
      </div>
      {[...sessions].reverse().map((s) => {
        const subj = byId.get(s.subjectId)
        return (
          <div key={s.id} className="flex items-center gap-3 rounded-xl border border-border bg-surface-2 py-1 pr-1 pl-3">
            <span className="size-2 rounded-full" style={{ background: subj?.color ?? '#9AA0AA' }} aria-hidden="true" />
            <span className="flex-1 truncate text-sm">{subj?.name ?? 'Matéria apagada'}</span>
            <span className="text-[13px] text-muted">{formatMinutes(s.durationMinutes)}</span>
            {subj && (
              <button
                onClick={() => setQuestionsFor(s)}
                aria-label={`Registrar questões de ${subj.name}`}
                className="flex h-11 items-center gap-1 rounded-lg px-2.5 text-[13px] text-muted hover:bg-surface-3 hover:text-text"
              >
                <Plus size={14} aria-hidden="true" /> questões
              </button>
            )}
          </div>
        )
      })}
      <QuestionLogDialog
        open={questionsFor !== null}
        subjectId={questionsFor?.subjectId}
        topicId={questionsFor?.topicId}
        onClose={() => setQuestionsFor(null)}
      />
    </section>
  )
}
