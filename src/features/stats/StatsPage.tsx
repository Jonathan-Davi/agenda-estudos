import { useMemo, useState } from 'react'
import { addDays, endOfDay, startOfDay, startOfWeek } from 'date-fns'
import { PageHeader } from '@/components/ui/PageHeader'
import { PageLoading } from '@/components/ui/PageLoading'
import { Segmented } from '@/components/ui/Segmented'
import { useQuestionLogsBetween, useSessions, useSubjects } from '@/db/hooks'
import { parseISODate, toISODate } from '@/lib/dates'
import { formatMinutes, percent } from '@/lib/format'
import { AccuracyBars, DailyBars, Heatmap, SubjectBars } from './charts'
import { dailySeries, heatmap, longestStreak, minutesByDay, minutesBySubject, weeklyAccuracy } from './statsCalc'

type Period = '7' | '30'

/** Semanas mostradas no mapa de calor e no gráfico de acertos. */
const HEATMAP_WEEKS = 17
const ACCURACY_WEEKS = 8

export function StatsPage() {
  const [period, setPeriod] = useState<Period>('7')
  const todayISO = toISODate(new Date())
  const days = Number(period)

  // Busca uma vez o intervalo maior (o do mapa de calor) e recorta o resto daí.
  const [from, to] = useMemo(() => {
    const firstMonday = startOfWeek(addDays(parseISODate(todayISO), -7 * (HEATMAP_WEEKS - 1)), { weekStartsOn: 1 })
    return [startOfDay(firstMonday).toISOString(), endOfDay(parseISODate(todayISO)).toISOString()]
  }, [todayISO])
  const logsFrom = useMemo(
    () => toISODate(addDays(startOfWeek(parseISODate(todayISO), { weekStartsOn: 1 }), -7 * (ACCURACY_WEEKS - 1))),
    [todayISO],
  )

  const sessions = useSessions(from, to)
  const subjects = useSubjects({ includeArchived: true })
  const logs = useQuestionLogsBetween(logsFrom, todayISO)

  const header = (
    <PageHeader title="Estatísticas" />
  )
  if (!sessions || !subjects || !logs) {
    return (
      <>
        {header}
        <PageLoading />
      </>
    )
  }

  const periodStart = toISODate(addDays(parseISODate(todayISO), -(days - 1)))
  const inPeriod = sessions.filter((s) => toISODate(new Date(s.startedAt)) >= periodStart)
  const periodLogs = logs.filter((l) => l.date >= periodStart)
  const total = inPeriod.reduce((sum, s) => sum + s.durationMinutes, 0)
  const studiedDays = new Set(inPeriod.map((s) => toISODate(new Date(s.startedAt)))).size
  const q = periodLogs.reduce((acc, l) => ({ total: acc.total + l.total, correct: acc.correct + l.correct }), { total: 0, correct: 0 })
  const subjectById = new Map(subjects.map((s) => [s.id, s]))

  return (
    <div className="flex flex-col gap-4">
      {header}
      <div className="-mt-3">
        <Segmented<Period>
          label="Período"
          value={period}
          onChange={setPeriod}
          options={[
            { value: '7', label: 'Últimos 7 dias' },
            { value: '30', label: 'Últimos 30 dias' },
          ]}
        />
      </div>

      <div className="grid grid-cols-3 gap-2">
        <Tile label="Tempo total" value={formatMinutes(total)} />
        <Tile label="Frequência" value={`${studiedDays} de ${days}`} sub="dias" />
        <Tile
          label="Acertos"
          value={q.total ? `${percent(q.correct, q.total)}%` : '–'}
          sub={q.total ? `${q.total} questões` : 'sem questões'}
        />
      </div>

      <DailyBars days={dailySeries(sessions, todayISO, days)} />
      <SubjectBars rows={minutesBySubject(inPeriod)} subjects={subjectById} showGoals={period === '7'} />
      <Heatmap weeks={heatmap(sessions, todayISO, HEATMAP_WEEKS)} longest={longestStreak(minutesByDay(sessions).keys())} />
      <AccuracyBars weeks={weeklyAccuracy(logs, todayISO, ACCURACY_WEEKS)} />
    </div>
  )
}

function Tile({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5 rounded-2xl border border-border bg-surface px-2.5 py-3">
      <span className="truncate text-xs text-muted">{label}</span>
      <span className="font-display text-[22px] leading-tight font-semibold tabular-nums">{value}</span>
      {sub && <span className="truncate text-xs text-muted">{sub}</span>}
    </div>
  )
}
