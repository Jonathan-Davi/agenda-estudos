import { useState, type FormEvent } from 'react'
import { Dialog } from '@/components/ui/Dialog'
import { FormError } from '@/components/ui/FormError'
import { useSaving } from '@/lib/useSaving'
import { Field, TextInput } from '@/components/ui/Field'
import { Segmented } from '@/components/ui/Segmented'
import { Button } from '@/components/ui/Button'
import { createDeadline, deleteDeadline, updateDeadline } from '@/db/repos'
import type { Deadline, DeadlineKind } from '@/db/types'
import { SubjectSelect } from '@/features/subjects/SubjectSelect'
import { DEADLINE_KIND_ORDER, DEADLINE_KINDS } from './deadlineKinds'

interface DeadlineFormDialogProps {
  open: boolean
  onClose: () => void
  deadline?: Deadline
  /** Data sugerida ao criar. */
  date: string
}

export function DeadlineFormDialog({ open, onClose, deadline, date }: DeadlineFormDialogProps) {
  return (
    <Dialog open={open} onClose={onClose} title={deadline ? 'Editar prazo' : 'Novo prazo'}>
      <DeadlineForm deadline={deadline} date={date} onDone={onClose} />
    </Dialog>
  )
}

function DeadlineForm({ deadline, date: initialDate, onDone }: { deadline?: Deadline; date: string; onDone: () => void }) {
  const { saving, error: saveError, guard } = useSaving()
  const [kind, setKind] = useState<DeadlineKind>(deadline?.kind ?? 'prova')
  const [title, setTitle] = useState(deadline?.title ?? '')
  const [subjectId, setSubjectId] = useState(deadline?.subjectId ?? '')
  const [date, setDate] = useState(deadline?.date ?? initialDate)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    const data = { kind, title: title.trim(), subjectId, date }
    if (deadline) await updateDeadline(deadline.id, data)
    else await createDeadline(data)
    onDone()
  }

  async function handleDelete() {
    if (!deadline || !window.confirm(`Apagar "${deadline.title}"?`)) return
    await deleteDeadline(deadline.id)
    onDone()
  }

  return (
    <form onSubmit={guard(handleSubmit)} className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <span className="text-[13px] font-medium text-text-2">Tipo</span>
        <Segmented
          label="Tipo de prazo"
          value={kind}
          onChange={setKind}
          options={DEADLINE_KIND_ORDER.map((k) => ({ value: k, label: DEADLINE_KINDS[k].label }))}
        />
      </div>

      <Field label="Título">
        {(id) => (
          <TextInput
            id={id}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Ex.: P2 de Cálculo II"
            required
            data-autofocus={!deadline || undefined}
          />
        )}
      </Field>

      <Field label="Matéria">{(id) => <SubjectSelect id={id} value={subjectId} required onChange={setSubjectId} />}</Field>

      <Field label="Data">
        {(id) => <TextInput id={id} type="date" value={date} required onChange={(e) => setDate(e.target.value)} />}
      </Field>

      <div className="mt-2 flex justify-between gap-2">
        {deadline ? (
          <Button variant="danger" onClick={guard(handleDelete)}>
            Apagar
          </Button>
        ) : (
          <span />
        )}
        <Button type="submit" variant="primary" disabled={(!title.trim() || !subjectId || !date) || saving}>
          {deadline ? 'Salvar' : 'Adicionar'}
        </Button>
      </div>
      <FormError message={saveError} />
    </form>
  )
}
