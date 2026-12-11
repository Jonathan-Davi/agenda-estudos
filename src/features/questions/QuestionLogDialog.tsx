import { useState, type FormEvent } from 'react'
import { Dialog } from '@/components/ui/Dialog'
import { FormError } from '@/components/ui/FormError'
import { useSaving } from '@/lib/useSaving'
import { Field, Select, TextInput } from '@/components/ui/Field'
import { Button } from '@/components/ui/Button'
import { useTopics } from '@/db/hooks'
import { logQuestions } from '@/db/repos'
import { toISODate } from '@/lib/dates'
import { percent } from '@/lib/format'
import { SubjectSelect } from '@/features/subjects/SubjectSelect'

interface QuestionLogDialogProps {
  open: boolean
  onClose: () => void
  /** Matéria já escolhida (ao abrir pela tela da matéria ou pelo Timer). */
  subjectId?: string
  topicId?: string
}

export function QuestionLogDialog({ open, onClose, subjectId, topicId }: QuestionLogDialogProps) {
  return (
    <Dialog open={open} onClose={onClose} title="Registrar questões">
      <QuestionLogForm initialSubjectId={subjectId} initialTopicId={topicId} onDone={onClose} />
    </Dialog>
  )
}

function QuestionLogForm({
  initialSubjectId,
  initialTopicId,
  onDone,
}: {
  initialSubjectId?: string
  initialTopicId?: string
  onDone: () => void
}) {
  const { saving, error: saveError, guard } = useSaving()
  const [subjectId, setSubjectId] = useState(initialSubjectId ?? '')
  const [topicId, setTopicId] = useState(initialTopicId ?? '')
  const [date, setDate] = useState(toISODate(new Date()))
  const [total, setTotal] = useState('')
  const [correct, setCorrect] = useState('')
  const topics = useTopics(subjectId || undefined)

  const t = Number(total)
  const c = Number(correct)
  const filled = total !== '' && correct !== ''
  const valid = filled && Number.isInteger(t) && Number.isInteger(c) && t > 0 && c >= 0 && c <= t

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!valid) return
    await logQuestions({ subjectId, topicId: topicId || undefined, date, total: t, correct: c })
    onDone()
  }

  return (
    <form onSubmit={guard(handleSubmit)} className="flex flex-col gap-4">
      <Field label="Matéria">
        {(id) => (
          <SubjectSelect
            id={id}
            value={subjectId}
            required
            onChange={(v) => {
              setSubjectId(v)
              setTopicId('')
            }}
          />
        )}
      </Field>

      <Field label="Tópico (opcional)">
        {(id) => (
          <Select id={id} value={topicId} disabled={!subjectId} onChange={(e) => setTopicId(e.target.value)}>
            <option value="">Nenhum</option>
            {topics?.map((tp) => (
              <option key={tp.id} value={tp.id}>
                {tp.title}
              </option>
            ))}
          </Select>
        )}
      </Field>

      <div className="grid grid-cols-2 gap-3">
        <Field label="Questões feitas">
          {(id) => (
            <TextInput
              id={id}
              type="number"
              inputMode="numeric"
              min={1}
              value={total}
              onChange={(e) => setTotal(e.target.value)}
              required
              data-autofocus
            />
          )}
        </Field>
        <Field label="Acertos">
          {(id) => (
            <TextInput
              id={id}
              type="number"
              inputMode="numeric"
              min={0}
              max={t || undefined}
              value={correct}
              onChange={(e) => setCorrect(e.target.value)}
              required
            />
          )}
        </Field>
      </div>

      <p className="-mt-2 min-h-5 text-sm" aria-live="polite">
        {filled && !valid && <span className="text-[#ff9aa8]">Os acertos precisam estar entre 0 e o total de questões.</span>}
        {valid && (
          <span className="text-text-2">
            Aproveitamento: <strong className="text-text">{percent(c, t)}%</strong> ({t - c} {t - c === 1 ? 'erro' : 'erros'})
          </span>
        )}
      </p>

      <Field label="Data">
        {(id) => <TextInput id={id} type="date" value={date} required onChange={(e) => setDate(e.target.value)} />}
      </Field>

      <Button type="submit" variant="primary" className="mt-2 self-end" disabled={(!subjectId || !valid) || saving}>
        Registrar
      </Button>
      <FormError message={saveError} />
    </form>
  )
}
