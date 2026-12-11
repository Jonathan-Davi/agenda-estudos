import { useState, type FormEvent } from 'react'
import { Dialog } from '@/components/ui/Dialog'
import { FormError } from '@/components/ui/FormError'
import { useSaving } from '@/lib/useSaving'
import { Field, Select, TextInput } from '@/components/ui/Field'
import { Button } from '@/components/ui/Button'
import { useBlocks, useTopics } from '@/db/hooks'
import { blockMinutes, createBlock, deleteBlock, overlapping, updateBlock } from '@/db/repos'
import type { ScheduleBlock } from '@/db/types'
import { formatMinutes } from '@/lib/format'
import { SubjectSelect } from '@/features/subjects/SubjectSelect'

interface BlockFormDialogProps {
  open: boolean
  onClose: () => void
  /** Bloco a editar; sem ele, cria um novo em `date`. */
  block?: ScheduleBlock
  date: string
}

export function BlockFormDialog({ open, onClose, block, date }: BlockFormDialogProps) {
  return (
    <Dialog open={open} onClose={onClose} title={block ? 'Editar bloco' : 'Novo bloco de estudo'}>
      <BlockForm block={block} date={date} onDone={onClose} />
    </Dialog>
  )
}

const REPEAT_OPTIONS = [
  { value: 0, label: 'Não repetir' },
  { value: 3, label: 'Toda semana, por 4 semanas' },
  { value: 7, label: 'Toda semana, por 8 semanas' },
  { value: 11, label: 'Toda semana, por 12 semanas' },
]

function BlockForm({ block, date: initialDate, onDone }: { block?: ScheduleBlock; date: string; onDone: () => void }) {
  const { saving, error: saveError, guard } = useSaving()
  const [subjectId, setSubjectId] = useState(block?.subjectId ?? '')
  const [topicId, setTopicId] = useState(block?.topicId ?? '')
  const [date, setDate] = useState(block?.date ?? initialDate)
  const [start, setStart] = useState(block?.start ?? '08:00')
  const [end, setEnd] = useState(block?.end ?? '09:00')
  const [repeat, setRepeat] = useState(0)
  const [error, setError] = useState<string | null>(null)

  const topics = useTopics(subjectId || undefined)
  const sameDay = useBlocks(date)
  const validTimes = start && end && end > start
  const clashes = validTimes ? overlapping(sameDay ?? [], { start, end }, block?.id) : []

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    const data = { subjectId, topicId: topicId || undefined, date, start, end }
    try {
      if (block) await updateBlock(block.id, data)
      else await createBlock(data, repeat)
      onDone()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível salvar.')
    }
  }

  async function handleDelete() {
    if (!block || !window.confirm('Apagar este bloco?')) return
    await deleteBlock(block.id)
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
            data-autofocus={!block || undefined}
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
            {topics
              ?.filter((t) => t.status !== 'done' || t.id === topicId)
              .map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title}
                </option>
              ))}
          </Select>
        )}
      </Field>

      <Field label="Dia">
        {(id) => <TextInput id={id} type="date" value={date} required onChange={(e) => setDate(e.target.value)} />}
      </Field>

      <div className="grid grid-cols-2 gap-3">
        <Field label="Início">
          {(id) => <TextInput id={id} type="time" value={start} required onChange={(e) => setStart(e.target.value)} />}
        </Field>
        <Field label="Fim">
          {(id) => <TextInput id={id} type="time" value={end} required onChange={(e) => setEnd(e.target.value)} />}
        </Field>
      </div>

      <p className="-mt-2 text-xs text-muted" aria-live="polite">
        {!validTimes && start && end && 'O fim precisa ser depois do início.'}
        {validTimes && `Duração: ${formatMinutes(blockMinutes({ start, end }))}.`}
        {clashes.length > 0 && ` Atenção: choca com outro bloco das ${clashes[0].start} às ${clashes[0].end}.`}
      </p>

      {!block && (
        <Field label="Repetir">
          {(id) => (
            <Select id={id} value={repeat} onChange={(e) => setRepeat(Number(e.target.value))}>
              {REPEAT_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </Select>
          )}
        </Field>
      )}

      {error && (
        <p role="alert" className="m-0 text-sm text-[#ff9aa8]">
          {error}
        </p>
      )}

      <div className="mt-2 flex justify-between gap-2">
        {block ? (
          <Button variant="danger" onClick={guard(handleDelete)}>
            Apagar
          </Button>
        ) : (
          <span />
        )}
        <Button type="submit" variant="primary" disabled={(!subjectId || !validTimes) || saving}>
          {block ? 'Salvar' : 'Adicionar'}
        </Button>
      </div>
      <FormError message={saveError} />
    </form>
  )
}
