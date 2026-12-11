import { useState, type ReactNode } from 'react'
import { format } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import type { Subject } from '@/db/types'
import { parseISODate } from '@/lib/dates'
import { formatMinutes, percent } from '@/lib/format'
import type { HeatCell, WeekAccuracy } from './statsCalc'
import { HEAT_LEVELS } from './statsCalc'

/** Cor única das séries de uma só medida (tempo por dia, acertos). */
const SERIES = '#A99CFF'
/** Escala do mapa de calor: um só tom, do mais fraco ao mais forte (validada contra o fundo escuro). */
export const HEAT_COLORS = ['#2C303A', '#365A4B', '#467D65', '#5EA383', '#86D3AE'] as const

const shortDay = (iso: string) => format(parseISODate(iso), 'EEEEEE, d MMM', { locale: ptBR })

/** Cartão de seção com título e uma linha de leitura (valor do item tocado ou resumo). */
export function ChartCard({ title, readout, children }: { title: string; readout?: ReactNode; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3 rounded-2xl border border-border bg-surface p-4">
      <div className="flex flex-col gap-0.5">
        <h2 className="m-0 font-display text-base font-semibold">{title}</h2>
        {readout !== undefined && (
          <span className="min-h-[18px] text-[13px] text-text-2 tabular-nums" aria-live="polite">
            {readout}
          </span>
        )}
      </div>
      {children}
    </section>
  )
}

/** Hover no desktop e toque no celular selecionam o mesmo item. */
function useSelection() {
  const [selected, setSelected] = useState<number | null>(null)
  const bind = (i: number) => ({
    onMouseEnter: () => setSelected(i),
    onMouseLeave: () => setSelected(null),
    onFocus: () => setSelected(i),
    onBlur: () => setSelected(null),
    // Não alterna: no celular o toque já dispara o "mouseenter" antes do clique.
    onClick: () => setSelected(i),
  })
  return { selected, bind }
}

/** Barras verticais com o tempo de cada dia. */
export function DailyBars({ days }: { days: { date: string; minutes: number }[] }) {
  const { selected, bind } = useSelection()
  const max = Math.max(60, ...days.map((d) => d.minutes))
  const total = days.reduce((s, d) => s + d.minutes, 0)
  const studied = days.filter((d) => d.minutes > 0).length
  const few = days.length <= 7
  const sel = selected !== null ? days[selected] : null

  return (
    <ChartCard
      title="Por dia"
      readout={
        sel
          ? `${shortDay(sel.date)} · ${sel.minutes ? formatMinutes(sel.minutes) : 'sem estudo'}`
          : studied
            ? `média ${formatMinutes(Math.round(total / studied))} nos dias com estudo`
            : 'nenhum estudo no período'
      }
    >
      <div className="flex h-32 items-end gap-[2px]" role="list" aria-label="Tempo estudado por dia">
        {days.map((d, i) => (
          <button
            key={d.date}
            role="listitem"
            aria-label={`${shortDay(d.date)}: ${d.minutes ? formatMinutes(d.minutes) : 'sem estudo'}`}
            className="flex h-full min-w-0 flex-1 items-end"
            {...bind(i)}
          >
            <span
              className="w-full rounded-t-[4px] transition-opacity"
              style={{
                height: d.minutes ? `${Math.max(4, (d.minutes / max) * 100)}%` : '2px',
                background: d.minutes ? SERIES : '#2C303A',
                opacity: selected === null || selected === i ? 1 : 0.45,
              }}
            />
          </button>
        ))}
      </div>
      <div className="flex gap-[2px] text-[11px] text-muted" aria-hidden="true">
        {days.map((d, i) => (
          <span key={d.date} className="min-w-0 flex-1 text-center">
            {few
              ? format(parseISODate(d.date), 'EEEEEE', { locale: ptBR })
              : (days.length - 1 - i) % 7 === 0
                ? format(parseISODate(d.date), 'd/M')
                : ''}
          </span>
        ))}
      </div>
    </ChartCard>
  )
}

/** Uma linha por matéria, com o nome escrito: a cor só acompanha, não identifica sozinha. */
export function SubjectBars({
  rows,
  subjects,
  showGoals,
}: {
  rows: { subjectId: string; minutes: number }[]
  subjects: Map<string, Subject>
  showGoals: boolean
}) {
  const max = Math.max(...rows.map((r) => r.minutes), ...(showGoals ? rows.map((r) => subjects.get(r.subjectId)?.weeklyGoalMinutes ?? 0) : []))

  return (
    <ChartCard title="Por matéria" readout={showGoals ? 'barra fina = meta semanal' : undefined}>
      {rows.length === 0 ? (
        <p className="m-0 text-sm text-muted">Nenhuma sessão no período.</p>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-3 p-0">
          {rows.map(({ subjectId, minutes }) => {
            const s = subjects.get(subjectId)
            const goal = showGoals ? (s?.weeklyGoalMinutes ?? 0) : 0
            return (
              <li key={subjectId} className="flex flex-col gap-1.5">
                <div className="flex items-baseline gap-2 text-sm">
                  <span className="size-2.5 shrink-0 rounded-[3px]" style={{ background: s?.color ?? '#9AA0AA' }} aria-hidden="true" />
                  <span className="min-w-0 flex-1 truncate">{s?.name ?? 'Matéria apagada'}</span>
                  <span className="shrink-0 font-semibold tabular-nums">{formatMinutes(minutes)}</span>
                  {goal > 0 && <span className="shrink-0 text-xs text-muted tabular-nums">de {formatMinutes(goal)}</span>}
                </div>
                <div className="relative h-2 rounded-full bg-surface-3" aria-hidden="true">
                  <div
                    className="h-full rounded-full"
                    style={{ width: `${(minutes / max) * 100}%`, background: s?.color ?? '#9AA0AA' }}
                  />
                  {goal > 0 && (
                    <div
                      className="absolute -top-1 h-4 w-[2px] rounded bg-text"
                      style={{ left: `calc(${(goal / max) * 100}% - 1px)` }}
                      title={`Meta: ${formatMinutes(goal)}`}
                    />
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </ChartCard>
  )
}

const WEEKDAY_LABELS = ['S', 'T', 'Q', 'Q', 'S', 'S', 'D']

/** Mapa de calor: colunas são semanas, linhas são os dias (segunda a domingo). */
export function Heatmap({ weeks, longest }: { weeks: HeatCell[][]; longest: number }) {
  const cells = weeks.flat()
  const { selected, bind } = useSelection()
  const sel = selected !== null ? cells[selected] : null
  const studied = cells.filter((c) => c.minutes > 0).length

  return (
    <ChartCard
      title="Constância"
      readout={
        sel
          ? `${shortDay(sel.date)} · ${sel.minutes ? formatMinutes(sel.minutes) : 'sem estudo'}`
          : `${studied} dias com estudo · maior sequência ${longest}`
      }
    >
      <div
        className="grid gap-[3px]"
        style={{ gridTemplateColumns: `repeat(${weeks.length + 1}, minmax(0, 1fr))` }}
      >
        {/* Primeira coluna: iniciais dos dias, do mesmo tamanho das células para ficarem alinhadas. */}
        <div className="flex flex-col gap-[3px]" aria-hidden="true">
          <span className="h-[13px]" />
          {WEEKDAY_LABELS.map((l, i) => (
            <span key={i} className="flex aspect-square items-center text-[10px] leading-none text-muted">
              {i % 2 === 0 ? l : ''}
            </span>
          ))}
        </div>
        {weeks.map((week, w) => {
          const first = parseISODate(week[0].date)
          const monthStarts = w === 0 || first.getDate() <= 7
          return (
            <div key={week[0].date} className="flex min-w-0 flex-col gap-[3px]">
              <span className="h-[13px] overflow-visible text-[10px] leading-none whitespace-nowrap text-muted" aria-hidden="true">
                {monthStarts && w < weeks.length - 1 ? format(first, 'MMM', { locale: ptBR }) : ''}
              </span>
              {week.map((c, d) => {
                const index = w * 7 + d
                if (c.future) return <span key={c.date} className="aspect-square" />
                return (
                  <button
                    key={c.date}
                    aria-label={`${shortDay(c.date)}: ${c.minutes ? formatMinutes(c.minutes) : 'sem estudo'}`}
                    className="aspect-square rounded-[3px] outline-offset-1"
                    style={{
                      background: HEAT_COLORS[c.level],
                      boxShadow: selected === index ? '0 0 0 2px #ECEDEF' : undefined,
                    }}
                    {...bind(index)}
                  />
                )
              })}
            </div>
          )
        })}
      </div>
      <div className="flex items-center justify-end gap-1.5 text-[11px] text-muted">
        <span>menos</span>
        {HEAT_COLORS.map((c, i) => (
          <span
            key={c}
            className="size-3 rounded-[3px]"
            style={{ background: c }}
            title={i === 0 ? 'sem estudo' : `até ${['30 min', '1h', '2h', 'mais de 2h'][i - 1]}`}
          />
        ))}
        <span>mais</span>
        <span className="sr-only">
          Faixas: até {HEAT_LEVELS[0]} minutos, até {HEAT_LEVELS[1]} minutos, até {HEAT_LEVELS[2] / 60} horas, mais de{' '}
          {HEAT_LEVELS[2] / 60} horas.
        </span>
      </div>
    </ChartCard>
  )
}

/** Aproveitamento por semana. Semanas sem questões ficam vazias (não contam como 0%). */
export function AccuracyBars({ weeks }: { weeks: WeekAccuracy[] }) {
  const { selected, bind } = useSelection()
  const sel = selected !== null ? weeks[selected] : null
  const withData = weeks.filter((w) => w.total > 0)
  const last = withData.at(-1)
  const label = (w: WeekAccuracy) => `semana de ${format(parseISODate(w.weekStart), 'd MMM', { locale: ptBR })}`

  return (
    <ChartCard
      title="Acertos por semana"
      readout={
        sel
          ? sel.total
            ? `${label(sel)} · ${sel.correct}/${sel.total} · ${percent(sel.correct, sel.total)}%`
            : `${label(sel)} · sem questões`
          : last
            ? `última: ${percent(last.correct, last.total)}% (${last.total} questões)`
            : undefined
      }
    >
      {withData.length === 0 ? (
        <p className="m-0 text-sm text-muted">Registre questões para acompanhar a evolução.</p>
      ) : (
        <>
          <div className="relative h-28">
            {[50, 100].map((g) => (
              <div key={g} className="absolute inset-x-0 border-t border-border" style={{ bottom: `${g}%` }} aria-hidden="true">
                <span className="absolute -top-2 right-0 bg-surface pl-1 text-[10px] leading-none text-muted">{g}%</span>
              </div>
            ))}
            <div className="relative flex h-full items-end gap-[2px] pr-8" role="list" aria-label="Aproveitamento por semana">
              {weeks.map((w, i) => {
                const p = w.total ? percent(w.correct, w.total) : 0
                return (
                  <button
                    key={w.weekStart}
                    role="listitem"
                    aria-label={w.total ? `${label(w)}: ${p}% de ${w.total} questões` : `${label(w)}: sem questões`}
                    className="flex h-full min-w-0 flex-1 items-end"
                    {...bind(i)}
                  >
                    {w.total > 0 && (
                      <span
                        className="w-full rounded-t-[4px] transition-opacity"
                        style={{ height: `${Math.max(3, p)}%`, background: SERIES, opacity: selected === null || selected === i ? 1 : 0.45 }}
                      />
                    )}
                  </button>
                )
              })}
            </div>
          </div>
          <div className="flex gap-[2px] pr-8 text-[11px] text-muted" aria-hidden="true">
            {weeks.map((w, i) => (
              <span key={w.weekStart} className="min-w-0 flex-1 text-center">
                {i % 2 === weeks.length % 2 ? format(parseISODate(w.weekStart), 'd/M') : ''}
              </span>
            ))}
          </div>
        </>
      )}
    </ChartCard>
  )
}
