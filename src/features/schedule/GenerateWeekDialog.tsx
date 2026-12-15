import { useMemo, useState } from 'react'
import { addDays, format } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { X } from 'lucide-react'
import { Dialog } from '@/components/ui/Dialog'
import { Button } from '@/components/ui/Button'
import { Select } from '@/components/ui/Field'
import { useBlocksBetween, useDeadlines, useSubjects, useTracks } from '@/db/hooks'
import { useWatch } from '@/db/useWatch'
import { applyProposedBlocks, blockMinutes } from '@/db/repos'
import type { Topic } from '@/db/types'
import { parseISODate, toISODate } from '@/lib/dates'
import { formatMinutes } from '@/lib/format'
import type { Availability } from './availability'
import { generateWeek, type ProposedBlock } from './generateWeek'

/** Prazos até essa distância contam para a prioridade das matérias. */
const DEADLINE_DAYS = 60

interface Props {
  open: boolean
  onClose: () => void
  /** Segunda-feira da semana exibida na Agenda, 'YYYY-MM-DD'. */
  weekStart: string
  availability: Availability
}

/** Prévia da semana gerada: dá para trocar a matéria ou tirar blocos antes de aplicar. */
export function GenerateWeekDialog({ open, onClose, weekStart, availability }: Props) {
  return (
    <Dialog open={open} onClose={onClose} title="Gerar semana">
      <Preview onClose={onClose} weekStart={weekStart} availability={availability} />
    </Dialog>
  )
}

function Preview({ onClose, weekStart, availability }: Omit<Props, 'open'>) {
  const weekEnd = toISODate(addDays(parseISODate(weekStart), 6))
  const [now] = useState(() => new Date())
  const todayISO = toISODate(now)

  const existing = useBlocksBetween(weekStart, weekEnd)
  const subjects = useSubjects()
  const tracks = useTracks()
  const topics = useWatch<Topic>('topics', [], [])
  const deadlines = useDeadlines(todayISO, toISODate(addDays(now, DEADLINE_DAYS)))
  const ready = existing && subjects && tracks && topics && deadlines

  const generated = useMemo(
    () =>
      ready
        ? generateWeek({
            weekStart,
            now,
            availability,
            existing,
            subjects,
            tracks,
            topics,
            deadlines,
          })
        : undefined,
    [ready, weekStart, now, availability, existing, subjects, tracks, topics, deadlines],
  )

  // Enquanto o usuário não mexe, a prévia acompanha os dados; depois da primeira troca, fica a versão dele.
  const [edited, setEdited] = useState<ProposedBlock[] | null>(null)
  const blocks = edited ?? generated

  if (!ready || !blocks) return <p className="m-0 text-sm text-muted">Montando a semana…</p>

  const subjectById = new Map(subjects.map((s) => [s.id, s]))
  const topicById = new Map(topics.map((t) => [t.id, t]))
  const change = (next: ProposedBlock[]) => setEdited(next)

  if (subjects.length === 0) {
    return <EmptyState onClose={onClose} text="Cadastre matérias antes de gerar a semana." />
  }

  if (blocks.length === 0) {
    const plannedBy = (id: string) =>
      existing.filter((b) => b.subjectId === id).reduce((sum, b) => sum + blockMinutes(b), 0)
    const goalsCovered = subjects.every((s) => s.weeklyGoalMinutes > 0 && plannedBy(s.id) >= s.weeklyGoalMinutes)
    return (
      <EmptyState
        onClose={onClose}
        text={
          edited
            ? 'Você tirou todos os blocos.'
            : goalsCovered
              ? 'As metas desta semana já estão cobertas.'
              : 'Não sobrou horário livre nesta semana.'
        }
      />
    )
  }

  // Resumo por matéria: o que já estava na Agenda mais o que a prévia propõe, contra a meta.
  const summary = subjects
    .map((s) => {
      const planned = existing.filter((b) => b.subjectId === s.id).reduce((sum, b) => sum + blockMinutes(b), 0)
      const proposed = blocks.filter((b) => b.subjectId === s.id).reduce((sum, b) => sum + blockMinutes(b), 0)
      return { subject: s, total: planned + proposed, proposed }
    })
    .filter((r) => r.proposed > 0 || r.subject.weeklyGoalMinutes > 0)

  const days = [...new Set(blocks.map((b) => b.date))].sort()

  return (
    <>
      <ul className="m-0 flex list-none flex-col gap-1.5 rounded-xl bg-surface-2 p-3" aria-label="Tempo por matéria">
        {summary.map(({ subject, total }) => (
          <li key={subject.id} className="flex items-center justify-between gap-3 text-[13px]">
            <span className="flex min-w-0 items-center gap-2">
              <span className="size-2 shrink-0 rounded-full" style={{ background: subject.color }} />
              <span className="truncate">{subject.name}</span>
            </span>
            <span className="shrink-0 text-muted">
              {formatMinutes(total)}
              {subject.weeklyGoalMinutes > 0 && ` de ${formatMinutes(subject.weeklyGoalMinutes)}`}
            </span>
          </li>
        ))}
      </ul>

      <div className="-mx-1 flex max-h-[45dvh] flex-col gap-4 overflow-y-auto px-1">
        {days.map((date) => {
          const dayName = format(parseISODate(date), 'EEEE', { locale: ptBR })
          return (
            <section key={date} className="flex flex-col gap-1.5">
              <h3 className="m-0 text-sm font-semibold first-letter:uppercase">
                {format(parseISODate(date), "EEEE, d 'de' MMMM", {
                  locale: ptBR,
                })}
              </h3>
              {blocks.map((b, i) => {
                if (b.date !== date) return null
                const subject = subjectById.get(b.subjectId)
                const topic = b.topicId ? topicById.get(b.topicId) : undefined
                return (
                  <div
                    key={`${b.date}-${b.start}`}
                    className="flex items-center gap-2 rounded-xl border border-border p-2"
                  >
                    <span className="w-[86px] shrink-0 text-[13px] text-text-2 tabular-nums">
                      {b.start}–{b.end}
                    </span>
                    <span
                      className="size-2 shrink-0 rounded-full"
                      style={{ background: subject?.color ?? '#9AA0AA' }}
                    />
                    <div className="flex min-w-0 flex-1 flex-col">
                      <Select
                        aria-label={`Matéria de ${dayName} às ${b.start}`}
                        value={b.subjectId}
                        onChange={(e) =>
                          change(
                            blocks.map((x, j) =>
                              j === i
                                ? {
                                    ...x,
                                    subjectId: e.target.value,
                                    topicId: undefined,
                                  }
                                : x,
                            ),
                          )
                        }
                        className="h-9 text-sm"
                      >
                        {subjects.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      </Select>
                      {topic && <span className="truncate px-1 pt-1 text-xs text-muted">{topic.title}</span>}
                    </div>
                    <button
                      type="button"
                      aria-label={`Tirar o bloco de ${dayName} às ${b.start}`}
                      onClick={() => change(blocks.filter((_, j) => j !== i))}
                      className="flex size-11 shrink-0 items-center justify-center rounded-xl text-muted hover:bg-surface-3 hover:text-text"
                    >
                      <X size={16} aria-hidden="true" />
                    </button>
                  </div>
                )
              })}
            </section>
          )
        })}
      </div>

      <p className="m-0 text-xs text-muted">Os blocos que já estão na Agenda continuam como estão.</p>
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={onClose}>
          Cancelar
        </Button>
        <Button
          variant="primary"
          onClick={() => {
            applyProposedBlocks(blocks.map(({ topicId, ...b }) => (topicId ? { ...b, topicId } : b)))
            onClose()
          }}
        >
          Aplicar ({blocks.length} {blocks.length === 1 ? 'bloco' : 'blocos'})
        </Button>
      </div>
    </>
  )
}

function EmptyState({ text, onClose }: { text: string; onClose: () => void }) {
  return (
    <>
      <p className="m-0 rounded-xl border border-border bg-surface-2 p-4 text-sm text-muted">{text}</p>
      <div className="flex justify-end">
        <Button onClick={onClose}>Fechar</Button>
      </div>
    </>
  )
}
