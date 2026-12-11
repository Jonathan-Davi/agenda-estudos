import { useState, type FormEvent } from 'react'
import { Dialog } from '@/components/ui/Dialog'
import { FormError } from '@/components/ui/FormError'
import { useSaving } from '@/lib/useSaving'
import { Field, TextInput } from '@/components/ui/Field'
import { Segmented } from '@/components/ui/Segmented'
import { Button } from '@/components/ui/Button'
import { TRACK_COLORS } from '@/lib/colors'
import { createTrack, deleteTrack, updateTrack } from '@/db/repos'
import type { Track, TrackType } from '@/db/types'

interface TrackFormDialogProps {
  open: boolean
  onClose: () => void
  /** Trilha a editar. Sem ela, o formulário cria uma nova. */
  track?: Track
}

export function TrackFormDialog({ open, onClose, track }: TrackFormDialogProps) {
  return (
    <Dialog open={open} onClose={onClose} title={track ? 'Editar trilha' : 'Nova trilha'}>
      <TrackForm track={track} onDone={onClose} />
    </Dialog>
  )
}

function TrackForm({ track, onDone }: { track?: Track; onDone: () => void }) {
  const { saving, error: saveError, guard } = useSaving()
  const [name, setName] = useState(track?.name ?? '')
  const [type, setType] = useState<TrackType>(track?.type ?? 'faculdade')
  const [examDate, setExamDate] = useState(track?.examDate ?? '')

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    const data = { name: name.trim(), type, color: TRACK_COLORS[type], examDate: examDate || undefined }
    if (track) await updateTrack(track.id, data)
    else await createTrack(data)
    onDone()
  }

  async function handleDelete() {
    if (!track) return
    const ok = window.confirm(
      `Apagar a trilha "${track.name}"? Todas as matérias dela e o histórico de estudo delas também serão apagados. Isso não pode ser desfeito.`,
    )
    if (!ok) return
    await deleteTrack(track.id)
    onDone()
  }

  return (
    <form onSubmit={guard(handleSubmit)} className="flex flex-col gap-4">
      <Field label="Nome">
        {(id) => (
          <TextInput
            id={id}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={type === 'concurso' ? 'Ex.: Concurso TRT' : 'Ex.: Faculdade – 5º semestre'}
            required
            data-autofocus
          />
        )}
      </Field>

      <div className="flex flex-col gap-1.5">
        <span className="text-[13px] font-medium text-text-2">Tipo</span>
        <Segmented
          label="Tipo de trilha"
          value={type}
          onChange={setType}
          options={[
            { value: 'faculdade', label: 'Faculdade' },
            { value: 'concurso', label: 'Concurso' },
          ]}
        />
      </div>

      <Field
        label={type === 'concurso' ? 'Data da prova' : 'Fim do semestre'}
        hint="Opcional. Aparece como contagem regressiva."
      >
        {(id) => <TextInput id={id} type="date" value={examDate} onChange={(e) => setExamDate(e.target.value)} />}
      </Field>

      <div className="mt-2 flex flex-col-reverse gap-2 sm:flex-row sm:justify-between">
        {track ? (
          <Button variant="danger" onClick={guard(handleDelete)}>
            Apagar trilha
          </Button>
        ) : (
          <span />
        )}
        <Button type="submit" variant="primary" disabled={(!name.trim()) || saving}>
          {track ? 'Salvar' : 'Criar trilha'}
        </Button>
      </div>
      <FormError message={saveError} />
    </form>
  )
}
