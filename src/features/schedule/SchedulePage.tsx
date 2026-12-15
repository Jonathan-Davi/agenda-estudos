import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { addDays, addWeeks, format, isSameMonth, startOfWeek } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { ChevronLeft, ChevronRight, Play, Plus, Wand2 } from 'lucide-react'
import { PageHeader } from '@/components/ui/PageHeader'
import { Button } from '@/components/ui/Button'
import { useBlocksBetween, useDeadlines, useSubjects, useTopicsByIds } from '@/db/hooks'
import { blockMinutes } from '@/db/repos'
import type { Deadline, ScheduleBlock } from '@/db/types'
import { parseISODate, toISODate } from '@/lib/dates'
import { formatMinutes } from '@/lib/format'
import { isIdle } from '@/features/timer/timerMachine'
import { useTimerStore } from '@/stores/timerStore'
import { DeadlineItem } from '@/features/deadlines/DeadlineItem'
import { DeadlineFormDialog } from '@/features/deadlines/DeadlineFormDialog'
import { BlockFormDialog } from './BlockFormDialog'
import { GenerateWeekDialog } from './GenerateWeekDialog'
import { hasAvailability, useAvailability } from './availability'

/** Quantos dias à frente a lista de próximos prazos alcança. */
const UPCOMING_DAYS = 30

export function SchedulePage() {
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const todayISO = toISODate(new Date())
  const selectedISO = params.get('dia') ?? todayISO
  const selected = parseISODate(selectedISO)
  const weekStart = startOfWeek(selected, { weekStartsOn: 1 })
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i))
  const fromISO = toISODate(days[0])
  const toISO = toISODate(days[6])
  const upcomingTo = [toISO, toISODate(addDays(new Date(), UPCOMING_DAYS))].sort()[1]

  const blocks = useBlocksBetween(fromISO, toISO)
  const deadlines = useDeadlines(fromISO < todayISO ? fromISO : todayISO, upcomingTo)
  const subjects = useSubjects({ includeArchived: true })
  const topics = useTopicsByIds((blocks ?? []).flatMap((b) => (b.topicId ? [b.topicId] : [])))
  const subjectById = new Map(subjects?.map((s) => [s.id, s]))

  const [blockDialog, setBlockDialog] = useState<{ open: boolean; block?: ScheduleBlock }>({ open: false })
  const [deadlineDialog, setDeadlineDialog] = useState<{ open: boolean; deadline?: Deadline }>({ open: false })
  const [generating, setGenerating] = useState(false)
  const availability = useAvailability()

  /** Sem horários livres cadastrados, leva para Ajustes; com eles, abre a prévia da semana exibida. */
  function generateWeek() {
    if (!availability) return
    if (!hasAvailability(availability)) navigate('/ajustes#horarios')
    else setGenerating(true)
  }

  const selectDay = (iso: string) => setParams(iso === todayISO ? {} : { dia: iso }, { replace: true })
  const dayBlocks = (blocks ?? []).filter((b) => b.date === selectedISO)
  const dayDeadlines = (deadlines ?? []).filter((d) => d.date === selectedISO)
  const plannedMinutes = dayBlocks.reduce((sum, b) => sum + blockMinutes(b), 0)
  // Prazos que aparecem na lista: os da semana exibida e os próximos não feitos.
  const listedDeadlines = (deadlines ?? []).filter((d) => (d.date >= fromISO && d.date <= toISO) || (!d.done && d.date >= todayISO))

  const weekLabel = isSameMonth(days[0], days[6])
    ? `${format(days[0], 'd')} a ${format(days[6], "d 'de' MMMM", { locale: ptBR })}`
    : `${format(days[0], "d 'de' MMM", { locale: ptBR })} a ${format(days[6], "d 'de' MMM", { locale: ptBR })}`

  function studyNow(b: ScheduleBlock) {
    const timer = useTimerStore.getState()
    if (isIdle(timer.timer) && timer.timer.phase === 'focus') {
      timer.setSubject(b.subjectId)
      timer.setTopic(b.topicId ?? null)
    }
    navigate('/timer')
  }

  return (
    <>
      <PageHeader
        title="Agenda"
        subtitle={`Semana de ${weekLabel}`}
        action={
          <div className="flex gap-2">
            <button
              aria-label="Gerar semana"
              title="Gerar semana"
              onClick={generateWeek}
              disabled={!availability}
              className="flex size-11 items-center justify-center rounded-xl border border-border bg-surface hover:bg-surface-3 disabled:opacity-40"
            >
              <Wand2 size={18} aria-hidden="true" />
            </button>
            <button
              aria-label="Semana anterior"
              onClick={() => selectDay(toISODate(addWeeks(selected, -1)))}
              className="flex size-11 items-center justify-center rounded-xl border border-border bg-surface hover:bg-surface-3"
            >
              <ChevronLeft size={18} aria-hidden="true" />
            </button>
            <button
              aria-label="Próxima semana"
              onClick={() => selectDay(toISODate(addWeeks(selected, 1)))}
              className="flex size-11 items-center justify-center rounded-xl border border-border bg-surface hover:bg-surface-3"
            >
              <ChevronRight size={18} aria-hidden="true" />
            </button>
          </div>
        }
      />

      <div className="grid grid-cols-7 gap-1.5" role="group" aria-label="Dias da semana">
        {days.map((day) => {
          const iso = toISODate(day)
          const isSelected = iso === selectedISO
          const isToday = iso === todayISO
          const colors = [...new Set((blocks ?? []).filter((b) => b.date === iso).map((b) => subjectById.get(b.subjectId)?.color))]
            .filter(Boolean)
            .slice(0, 3)
          const hasDeadline = (deadlines ?? []).some((d) => d.date === iso && !d.done)
          return (
            <button
              key={iso}
              onClick={() => selectDay(iso)}
              aria-pressed={isSelected}
              aria-label={`${format(day, "EEEE, d 'de' MMMM", { locale: ptBR })}${isToday ? ', hoje' : ''}${hasDeadline ? ', tem prazo' : ''}`}
              className={`flex flex-col items-center gap-1 rounded-xl py-2 transition-colors ${
                isSelected ? 'bg-accent text-white' : 'bg-surface text-text hover:bg-surface-3'
              }`}
            >
              <span className={`text-[11px] font-medium ${isToday && !isSelected ? 'text-concurso' : ''}`}>
                {format(day, 'EEEEEE', { locale: ptBR })}
              </span>
              <span className="font-display text-lg leading-none font-semibold">{format(day, 'd')}</span>
              <span className="flex h-1.5 items-center gap-0.5">
                {colors.map((c) => (
                  <span key={c} className="size-1.5 rounded-full" style={{ background: c }} />
                ))}
                {hasDeadline && <span className={`h-1.5 w-1.5 rotate-45 ${isSelected ? 'bg-white' : 'bg-text'}`} />}
              </span>
            </button>
          )
        })}
      </div>

      <section className="mt-6 flex flex-col gap-2">
        <div className="flex items-baseline justify-between">
          <h2 className="m-0 font-display text-lg font-semibold first-letter:uppercase">
            {selectedISO === todayISO ? 'Hoje' : format(selected, "EEEE, d 'de' MMMM", { locale: ptBR })}
          </h2>
          {plannedMinutes > 0 && <span className="text-[13px] text-muted">{formatMinutes(plannedMinutes)} planejadas</span>}
        </div>

        {dayDeadlines.map((d) => (
          <DeadlineItem
            key={d.id}
            deadline={d}
            subjectName={subjectById.get(d.subjectId)?.name}
            onEdit={() => setDeadlineDialog({ open: true, deadline: d })}
          />
        ))}

        {dayBlocks.length === 0 && dayDeadlines.length === 0 && (
          <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-surface-2 p-4">
            <span className="text-sm text-muted">Nada planejado para este dia.</span>
            <Button onClick={() => setBlockDialog({ open: true })}>
              <Plus size={16} aria-hidden="true" /> Bloco
            </Button>
          </div>
        )}

        {dayBlocks.map((b) => {
          const subj = subjectById.get(b.subjectId)
          const color = subj?.color ?? '#9AA0AA'
          return (
            <div key={b.id} className="flex gap-3">
              <span className="w-11 shrink-0 pt-3 text-right text-xs text-muted tabular-nums">{b.start}</span>
              <div
                className="flex min-w-0 flex-1 items-center rounded-xl border"
                style={{ background: `${color}22`, borderColor: color }}
              >
                <button
                  onClick={() => setBlockDialog({ open: true, block: b })}
                  className="flex min-w-0 flex-1 flex-col gap-0.5 px-3 py-2.5 text-left"
                >
                  <span className="truncate text-sm font-semibold">{subj?.name ?? 'Matéria apagada'}</span>
                  <span className="truncate text-xs text-text-2">
                    {[b.topicId && topics?.get(b.topicId)?.title, `${b.start}–${b.end}`, formatMinutes(blockMinutes(b))]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </button>
                <button
                  aria-label={`Estudar ${subj?.name ?? ''} agora`}
                  onClick={() => studyNow(b)}
                  className="mr-1 flex size-11 shrink-0 items-center justify-center rounded-lg text-text-2 hover:bg-white/10 hover:text-text"
                >
                  <Play size={18} fill="currentColor" aria-hidden="true" />
                </button>
              </div>
            </div>
          )
        })}
      </section>

      <section className="mt-8 flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <h2 className="m-0 font-display text-lg font-semibold">Próximos prazos</h2>
          <Button variant="ghost" onClick={() => setDeadlineDialog({ open: true })}>
            <Plus size={16} aria-hidden="true" /> Prazo
          </Button>
        </div>
        {listedDeadlines.length === 0 ? (
          <p className="m-0 rounded-xl border border-border bg-surface-2 p-4 text-sm text-muted">
            Nenhuma prova, trabalho ou entrega nos próximos {UPCOMING_DAYS} dias.
          </p>
        ) : (
          listedDeadlines.map((d) => (
            <DeadlineItem
              key={d.id}
              deadline={d}
              subjectName={subjectById.get(d.subjectId)?.name}
              onEdit={() => setDeadlineDialog({ open: true, deadline: d })}
            />
          ))
        )}
      </section>

      {/* Espaço para o botão flutuante não cobrir o último prazo. */}
      <div className="h-16" aria-hidden="true" />

      <button
        aria-label="Adicionar bloco de estudo"
        onClick={() => setBlockDialog({ open: true })}
        className="fixed right-5 bottom-24 z-10 flex size-14 items-center justify-center rounded-2xl bg-accent text-white shadow-[0_8px_24px_rgba(0,0,0,0.5)] hover:bg-accent-hover md:bottom-8"
      >
        <Plus size={24} strokeWidth={2.4} aria-hidden="true" />
      </button>

      <BlockFormDialog
        open={blockDialog.open}
        block={blockDialog.block}
        date={selectedISO}
        onClose={() => setBlockDialog({ open: false })}
      />
      <DeadlineFormDialog
        open={deadlineDialog.open}
        deadline={deadlineDialog.deadline}
        date={selectedISO}
        onClose={() => setDeadlineDialog({ open: false })}
      />
      {availability && (
        <GenerateWeekDialog
          open={generating}
          onClose={() => setGenerating(false)}
          weekStart={fromISO}
          availability={availability}
        />
      )}
    </>
  )
}
