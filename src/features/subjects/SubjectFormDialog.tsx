import { useState, type FormEvent } from 'react'
import { Dialog } from '@/components/ui/Dialog'
import { FormError } from '@/components/ui/FormError'
import { useSaving } from '@/lib/useSaving'
import { Field, Select, TextInput } from '@/components/ui/Field'
import { ColorPicker } from '@/components/ui/ColorPicker'
import { Button } from '@/components/ui/Button'
import { SUBJECT_COLORS } from '@/lib/colors'
import { useTracks } from '@/db/hooks'
import { archiveSubject, createSubject, deleteSubject, updateSubject } from '@/db/repos'
import type { Subject } from '@/db/types'

interface SubjectFormDialogProps {
  open: boolean
  onClose: () => void
  /** Matéria a editar. Sem ela, o formulário cria uma nova. */
  subject?: Subject
  /** Trilha já escolhida ao criar a partir de uma trilha. */
  defaultTrackId?: string
  /** Chamado depois de criar (com o id novo) ou apagar (sem id). */
  onCreated?: (id: string) => void
  onDeleted?: () => void
}

export function SubjectFormDialog({ open, onClose, subject, ...rest }: SubjectFormDialogProps) {
  return (
    <Dialog open={open} onClose={onClose} title={subject ? 'Editar matéria' : 'Nova matéria'}>
      <SubjectForm subject={subject} onDone={onClose} {...rest} />
    </Dialog>
  )
}

interface SubjectFormProps extends Omit<SubjectFormDialogProps, 'open' | 'onClose'> {
  onDone: () => void
}

function SubjectForm({ subject, defaultTrackId, onCreated, onDeleted, onDone }: SubjectFormProps) {
  const { saving, error: saveError, guard } = useSaving()
  const tracks = useTracks()
  const [trackId, setTrackId] = useState(subject?.trackId ?? defaultTrackId ?? '')
  const [name, setName] = useState(subject?.name ?? '')
  const [color, setColor] = useState(subject?.color ?? SUBJECT_COLORS[0])
  const [goalHours, setGoalHours] = useState(subject ? String(subject.weeklyGoalMinutes / 60) : '')

  const selectedTrack = trackId || tracks?.[0]?.id || ''

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    const hours = Number(goalHours.replace(',', '.'))
    const data = {
      trackId: selectedTrack,
      name: name.trim(),
      color,
      weeklyGoalMinutes: Number.isFinite(hours) && hours > 0 ? Math.round(hours * 60) : 0,
    }
    if (subject) {
      await updateSubject(subject.id, data)
      onDone()
    } else {
      const id = await createSubject(data)
      onDone()
      onCreated?.(id)
    }
  }

  async function handleArchive() {
    if (!subject) return
    await archiveSubject(subject.id, !subject.archived)
    onDone()
  }

  async function handleDelete() {
    if (!subject) return
    const ok = window.confirm(
      `Apagar "${subject.name}"? Tópicos, prazos, agenda, sessões e questões dela também serão apagados. Para guardar o histórico, use Arquivar. Isso não pode ser desfeito.`,
    )
    if (!ok) return
    await deleteSubject(subject.id)
    onDone()
    onDeleted?.()
  }

  if (tracks && tracks.length === 0) {
    return <p className="text-sm text-muted">Crie uma trilha antes de adicionar matérias.</p>
  }

  return (
    <form onSubmit={guard(handleSubmit)} className="flex flex-col gap-4">
      <Field label="Nome">
        {(id) => (
          <TextInput
            id={id}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ex.: Direito Constitucional"
            required
            data-autofocus={!subject || undefined}
          />
        )}
      </Field>

      <Field label="Trilha">
        {(id) => (
          <Select id={id} value={selectedTrack} onChange={(e) => setTrackId(e.target.value)}>
            {tracks?.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </Select>
        )}
      </Field>

      <ColorPicker label="Cor" colors={SUBJECT_COLORS} value={color} onChange={setColor} />

      <Field label="Meta semanal (horas)" hint="Opcional. Ex.: 6 ou 1,5">
        {(id) => (
          <TextInput
            id={id}
            inputMode="decimal"
            value={goalHours}
            onChange={(e) => setGoalHours(e.target.value)}
            placeholder="0"
          />
        )}
      </Field>

      <div className="mt-2 flex flex-col-reverse gap-2 sm:flex-row sm:justify-between">
        {subject ? (
          <div className="flex flex-col-reverse gap-2 sm:flex-row">
            <Button variant="danger" onClick={guard(handleDelete)}>
              Apagar
            </Button>
            <Button variant="ghost" onClick={guard(handleArchive)}>
              {subject.archived ? 'Desarquivar' : 'Arquivar'}
            </Button>
          </div>
        ) : (
          <span />
        )}
        <Button type="submit" variant="primary" disabled={(!name.trim() || !selectedTrack) || saving}>
          {subject ? 'Salvar' : 'Criar matéria'}
        </Button>
      </div>
      <FormError message={saveError} />
    </form>
  )
}
