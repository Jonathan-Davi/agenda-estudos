import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { Field, Select } from '@/components/ui/Field'
import { Segmented } from '@/components/ui/Segmented'
import type { Question, Topic } from '@/db/types'
import { drawBattery, matching, type BatteryFilters } from './battery'
import { DIFFICULTY_LABEL } from './labels'
import { topicOptions } from './topicOptions'

interface BatteryDialogProps {
  open: boolean
  subjectId: string
  topics: Topic[]
  questions: Question[]
  onClose: () => void
}

const COUNTS = ['5', '10', '20', 'all'] as const

/** Monta a bateria: filtros, quantidade e sorteio; segue para a página de resolução com os ids. */
export function BatteryDialog({ open, subjectId, topics, questions, onClose }: BatteryDialogProps) {
  const navigate = useNavigate()
  const [filters, setFilters] = useState<BatteryFilters>({ topicId: 'all', difficulty: 'all', which: 'all' })
  const [count, setCount] = useState<(typeof COUNTS)[number]>('10')

  const options = useMemo(() => topicOptions(topics, questions), [topics, questions])
  const pool = useMemo(() => matching(questions, filters), [questions, filters])

  function start() {
    const ids = drawBattery(pool, count === 'all' ? 'all' : Number(count))
    if (ids.length === 0) return
    navigate(`/materias/${subjectId}/questoes`, { state: { ids } })
  }

  return (
    <Dialog open={open} onClose={onClose} title="Resolver questões">
      <Field label="Tópico">
        {(id) => (
          <Select id={id} value={filters.topicId} onChange={(e) => setFilters({ ...filters, topicId: e.target.value })}>
            <option value="all">Todos</option>
            {options.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label} ({o.count})
              </option>
            ))}
          </Select>
        )}
      </Field>
      <Segmented
        label="Dificuldade"
        value={filters.difficulty}
        onChange={(difficulty) => setFilters({ ...filters, difficulty })}
        options={[
          { value: 'all', label: 'Todas' },
          { value: 'easy', label: DIFFICULTY_LABEL.easy },
          { value: 'medium', label: DIFFICULTY_LABEL.medium },
          { value: 'hard', label: DIFFICULTY_LABEL.hard },
        ]}
      />
      <Segmented
        label="Quais questões"
        value={filters.which}
        onChange={(which) => setFilters({ ...filters, which })}
        options={[
          { value: 'all', label: 'Todas' },
          { value: 'wrong', label: 'Que errei' },
          { value: 'unseen', label: 'Nunca fiz' },
        ]}
      />
      <Segmented
        label="Quantidade"
        value={count}
        onChange={setCount}
        options={COUNTS.map((c) => ({ value: c, label: c === 'all' ? 'Todas' : c }))}
      />
      <p className="m-0 text-sm text-muted" aria-live="polite">
        {pool.length === 1 ? '1 questão atende aos filtros' : `${pool.length} questões atendem aos filtros`}
      </p>
      <Button variant="primary" onClick={start} disabled={pool.length === 0}>
        Começar
      </Button>
    </Dialog>
  )
}
