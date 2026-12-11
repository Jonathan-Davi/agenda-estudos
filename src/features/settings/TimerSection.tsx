import { Field, Select } from '@/components/ui/Field'
import { useTimerStore } from '@/stores/timerStore'
import { DEFAULT_SETTINGS, type TimerSettings } from '@/features/timer/timerMachine'
import { formatMinutes } from '@/lib/format'

const OPTIONS: Record<keyof TimerSettings, number[]> = {
  focusMinutes: [15, 20, 25, 30, 35, 40, 45, 50, 60, 75, 90],
  breakMinutes: [3, 5, 10, 15, 20],
  longBreakMinutes: [10, 15, 20, 25, 30, 45],
  longBreakEvery: [2, 3, 4, 5, 6],
}

const FIELDS: { key: keyof TimerSettings; label: string; format: (n: number) => string }[] = [
  { key: 'focusMinutes', label: 'Foco', format: formatMinutes },
  { key: 'breakMinutes', label: 'Pausa', format: formatMinutes },
  { key: 'longBreakMinutes', label: 'Pausa longa', format: formatMinutes },
  { key: 'longBreakEvery', label: 'Pausa longa a cada', format: (n) => `${n} focos` },
]

/** Durações do Pomodoro. Valem já para a fase em andamento. */
export function TimerSection() {
  const settings = useTimerStore((s) => s.settings)
  const setSettings = useTimerStore((s) => s.setSettings)
  const isDefault = (Object.keys(DEFAULT_SETTINGS) as (keyof TimerSettings)[]).every(
    (k) => settings[k] === DEFAULT_SETTINGS[k],
  )

  return (
    <section id="timer" className="flex scroll-mt-4 flex-col gap-3 rounded-2xl border border-border bg-surface p-4">
      <div className="flex flex-col gap-1">
        <h2 className="m-0 font-display text-lg font-semibold">Pomodoro</h2>
        <p className="m-0 text-sm text-muted">Tempos do modo Pomodoro do timer.</p>
      </div>
      <div className="grid grid-cols-2 gap-3">
        {FIELDS.map(({ key, label, format }) => {
          // Mantém na lista um valor salvo que não está entre as opções.
          const values = OPTIONS[key].includes(settings[key])
            ? OPTIONS[key]
            : [...OPTIONS[key], settings[key]].sort((a, b) => a - b)
          return (
            <Field key={key} label={label}>
              {(id) => (
                <Select id={id} value={settings[key]} onChange={(e) => setSettings({ [key]: Number(e.target.value) })}>
                  {values.map((v) => (
                    <option key={v} value={v}>
                      {format(v)}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
          )
        })}
      </div>
      {!isDefault && (
        <button
          className="self-start text-[13px] text-muted underline hover:text-text"
          onClick={() => setSettings(DEFAULT_SETTINGS)}
        >
          Voltar ao padrão (25/5, pausa longa de 15 min a cada 4)
        </button>
      )}
    </section>
  )
}
