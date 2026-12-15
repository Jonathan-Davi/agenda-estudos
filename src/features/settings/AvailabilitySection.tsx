import { useState } from 'react'
import { Plus, X } from 'lucide-react'
import { Select } from '@/components/ui/Field'
import {
  DAY_KEYS,
  rangeError,
  timeOptions,
  saveAvailability,
  useAvailability,
  type Availability,
  type DayKey,
  type TimeRange,
} from '@/features/schedule/availability'

const DAY_NAMES: Record<DayKey, string> = {
  '0': 'Segunda',
  '1': 'Terça',
  '2': 'Quarta',
  '3': 'Quinta',
  '4': 'Sexta',
  '5': 'Sábado',
  '6': 'Domingo',
}

const NEW_RANGE: TimeRange = { start: '19:00', end: '21:00' }


/** Horários livres de cada dia, usados pelo botão Gerar semana da Agenda. */
export function AvailabilitySection() {
  const saved = useAvailability()
  // O que está salvo só preenche a tela ao abrir. Depois disso vale o rascunho local: se cada aviso de "salvo"
  // trocasse a tela, um aviso atrasado desfaria a mudança seguinte. Faixa incompleta (fim antes do início)
  // fica só no rascunho até ser corrigida.
  const [edited, setEdited] = useState<Availability>()
  const draft = edited ?? saved

  function change(day: DayKey, ranges: TimeRange[]) {
    if (!draft) return
    const next = { ...draft, [day]: ranges }
    setEdited(next)
    // Salva sempre: faixas incompletas ficam só na tela (saveAvailability já as descarta), o resto não se perde.
    saveAvailability(next)
  }

  return (
    <section id="horarios" className="flex scroll-mt-4 flex-col gap-3 rounded-2xl border border-border bg-surface p-4">
      <div className="flex flex-col gap-1">
        <h2 className="m-0 font-display text-lg font-semibold">Horários para estudar</h2>
        <p className="m-0 text-sm text-muted">
          Os horários livres de cada dia. O gerador da semana usa só esses horários.
        </p>
      </div>
      {!draft && <p className="m-0 text-sm text-muted">Carregando…</p>}
      {draft && (
        <ul className="m-0 flex list-none flex-col gap-3 p-0">
          {DAY_KEYS.map((day) => {
            const ranges = draft[day]
            return (
              <li key={day} className="flex flex-col gap-2 border-t border-border pt-3 first:border-t-0 first:pt-0">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium">{DAY_NAMES[day]}</span>
                  <button
                    type="button"
                    onClick={() => change(day, [...ranges, ranges.length ? nextRange(ranges) : NEW_RANGE])}
                    className="inline-flex min-h-11 items-center gap-1 text-[13px] text-muted hover:text-text"
                  >
                    <Plus size={14} aria-hidden="true" /> horário
                  </button>
                </div>
                {ranges.length === 0 && <span className="text-[13px] text-muted">Sem horário livre.</span>}
                {ranges.map((r, i) => {
                  const update = (patch: Partial<TimeRange>) =>
                    change(
                      day,
                      ranges.map((x, j) => (j === i ? { ...x, ...patch } : x)),
                    )
                  return (
                    <div key={i} className="flex flex-col gap-1">
                      <div className="flex items-center gap-2">
                        <Select
                          aria-label={`${DAY_NAMES[day]}: início`}
                          value={r.start}
                          onChange={(e) => update({ start: e.target.value })}
                        >
                          {timeOptions(r.start).map((t) => (
                            <option key={t} value={t}>
                              {t}
                            </option>
                          ))}
                        </Select>
                        <span className="text-muted">até</span>
                        <Select
                          aria-label={`${DAY_NAMES[day]}: fim`}
                          value={r.end}
                          onChange={(e) => update({ end: e.target.value })}
                        >
                          {timeOptions(r.end).map((t) => (
                            <option key={t} value={t}>
                              {t}
                            </option>
                          ))}
                        </Select>
                        <button
                          type="button"
                          aria-label={`Remover horário de ${DAY_NAMES[day]}`}
                          onClick={() =>
                            change(
                              day,
                              ranges.filter((_, j) => j !== i),
                            )
                          }
                          className="flex size-11 shrink-0 items-center justify-center rounded-xl text-muted hover:bg-surface-3 hover:text-text"
                        >
                          <X size={16} aria-hidden="true" />
                        </button>
                      </div>
                      {rangeError(r) && <span className="text-xs text-[#ff9aa8]">{rangeError(r)}</span>}
                    </div>
                  )
                })}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

/** Sugere uma faixa nova depois da última do dia. */
function nextRange(ranges: TimeRange[]): TimeRange {
  const last = ranges[ranges.length - 1].end
  const h = Math.min(Number(last.slice(0, 2)) + 1, 22)
  const pad = (n: number) => String(n).padStart(2, '0')
  return { start: `${pad(h)}:00`, end: `${pad(h + 1)}:00` }
}
